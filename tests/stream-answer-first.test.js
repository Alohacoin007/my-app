#!/usr/bin/env node
// 실시간 시세 펌프(fx-stream · stock-stream)는 호출에 **바로 답하고** 일은 뒤에서 한다
// (2026-12-07 사장님 "7.6초 멈추는 원인 찾아줘" → 운영 조회로 확인).
//
// 무슨 일이었나: pg_cron 은 `net.http_get` 으로 요청을 **줄에 넣기만** 하고, 실제로 내보내는 것은 pg_net 전송 담당이다.
//   전송 담당은 요청을 묶음으로 처리하고 **묶음에서 가장 느린 요청이 끝날 때까지** 다음 묶음을 시작하지 않는다.
//   두 펌프는 50초 동안 응답하지 않으므로 매분 정각의 묶음이 타임아웃(5.0초)까지 붙잡힌다
//   → 그 사이에 줄 선 3초 요청(fx-prices · crypto-price)이 못 나간다 → FX·크립토 가격이 매분 정각 직후 5.5~7.5초 멈춘다.
//   운영 증거(2026-12-07): cron.job_run_details — 3초 잡은 빠짐없이 3.0~3.3초 간격으로 시작.
//                         net._http_response — 매분 :00.1~:00.9 에 "Timeout of 5000 ms reached" 1~5건(한 번은 연달아 2묶음 = 10초).
//                         prices — BTC :59.6 → :07.2 · :01.6 → :07.1 · :59.4 → :06.4 (매분).
// 불변식: **크론이 부르는 함수는 전송 담당의 타임아웃보다 훨씬 빨리 답한다.** 오래 걸리는 일은 EdgeRuntime.waitUntil 로 뒤에서.
//   · 인증(CRON_SECRET · token)과 환경 검사는 답하기 전에 끝낸다 — 실패는 그대로 503/401/500.
//   · 시세 쓰기 · 스프레드 중앙값 · 워터마크 · 스위프 · 50초 유지 시간은 그대로 (언제 답하느냐만 바뀐다).
//   · EdgeRuntime 이 없는 환경에서는 예전처럼 끝까지 기다렸다가 답한다(동작 보존).
// 실제 함수를 통째로 실행한다 (Deno · fetch · WebSocket · EdgeRuntime 만 가짜 · 네트워크 0).
'use strict';
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '..');
const R = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const FN = {
  'fx-stream': { src: R('supabase/functions/fx-stream/index.ts'), key: 'POLYGON_KEY',
    open: (s) => { s.onopen(); s.onmessage({ data: JSON.stringify([{ ev: 'status', status: 'auth_success' }]) }); },
    quote: (s) => s.onmessage({ data: JSON.stringify([{ ev: 'C', p: 'EUR/USD', b: 1.08, a: 1.08006 }]) }), sym: 'EURUSD' },
  'stock-stream': { src: R('supabase/functions/stock-stream/index.ts'), key: 'FINNHUB_KEY',
    open: (s) => { s.onopen(); },
    quote: (s) => s.onmessage({ data: JSON.stringify({ type: 'trade', data: [{ s: 'AAPL', p: 345.12 }] }) }), sym: 'AAPL' },
};
const strip = require('node:module').stripTypeScriptTypes;
const sleep = (ms) => new Promise((z) => setTimeout(z, ms));

for (const [name, f] of Object.entries(FN)) {
  ok(`${name}: 답하기 전에 인증·환경 검사 → 그다음 EdgeRuntime.waitUntil 로 넘기고 202`, /if \(rt && typeof rt\.waitUntil === "function"\) \{\s*rt\.waitUntil\(run\(\)\.catch\(/.test(f.src) && /return json\(\{ ok: true, started: true \}, 202\);/.test(f.src)
    && f.src.indexOf('return json({ ok: false, error: "unauthorized" }, 401);') < f.src.indexOf('rt.waitUntil(') && f.src.indexOf('const run = async () => {') > f.src.indexOf('"Supabase env missing"'));
  // fx-stream 의 유지 시간은 2026-12-07 부터 "다음 분 정각 1초 전까지" (tests/fx-stream-hold.test.js) — stock-stream 은 50초 그대로
  ok(`${name}: 연결 유지 시간(${name === 'fx-stream' ? '분 경계 1초 전까지' : '50초'}) · 종목당 1초 쓰기 제한은 그대로`,
    (name === 'fx-stream' ? /const HANDOFF_MS = 1_000;/.test(f.src) && /function holdUntil\(/.test(f.src) : /const HOLD_MS = 50_000;/.test(f.src)) && /const PER_SYMBOL_MS = 1_000;/.test(f.src));
}

(async () => {
  if (typeof strip !== 'function') { console.log('  ⏭️  함수 통째 실행 생략 (이 Node 에 stripTypeScriptTypes 없음)'); return; }
  const prevWarn = process.emitWarning; process.emitWarning = () => {};
  const load = (f, env) => { let handler = null, sock = null, socks = 0; const posts = [];
    const ENV = Object.assign({ CRON_SECRET: 'T', SUPABASE_URL: 'http://sb', SUPABASE_SERVICE_ROLE_KEY: 'S', [f.key]: 'K' }, env || {});
    const fetchStub = async (u, o) => { u = String(u);
      if (/rest\/v1\/prices\?on_conflict=symbol/.test(u)) { posts.push(...JSON.parse(o.body)); return { ok: true, text: async () => '' }; }
      if (/rest\/v1\/prices\?select=symbol,spr_pts/.test(u)) return { ok: true, json: async () => [{ symbol: 'EURUSD', spr_pts: 0.6 }] };
      return { ok: true, json: async () => ({}), text: async () => '' }; };
    class WS { constructor() { sock = this; socks++; this.sent = []; } send(m) { this.sent.push(m); } close() { if (this.onclose) this.onclose(); } }
    const logs = []; const con = { log: (m) => logs.push(String(m)) };
    // fx-stream 은 "다음 분 정각 1초 전"까지 붙잡고 끊기면 다시 붙는다(tests/fx-stream-hold.test.js). 여기서는 시계를 놓는 시각 5.5초 전(:53.5)에
    // 맞춰 둔다 — 연결은 하지만(남은 5.5초 ≥ 5초) 닫히면 다시 붙지 않고 끝난다. 흐르는 시간은 진짜 시계 그대로(쓰기 제한 1초 계산용).
    const t0 = Date.now(), base = Math.floor(t0 / 60000) * 60000 + 53500, Clock = { now: () => base + (Date.now() - t0) };
    new Function('Deno', 'fetch', 'WebSocket', 'console', 'Date', strip(f.src))({ env: { get: (k) => ENV[k] }, serve: (h) => { handler = h; } }, fetchStub, WS, con, Clock);
    return { call: (q) => handler(new Request('http://fn/' + (q == null ? '?token=T' : q))), posts, logs, sock: () => sock, socks: () => socks }; };
  const race = (p, ms) => Promise.race([p.then((r) => ({ r })), sleep(ms).then(() => ({ timeout: true }))]);
  try {
    for (const [name, f] of Object.entries(FN)) {
      // ① EdgeRuntime 이 있을 때: 바로 202 · 일은 뒤에서 계속
      { const waits = []; globalThis.EdgeRuntime = { waitUntil: (p) => { waits.push(p); } };
        const fn = load(f); const t0 = Date.now(); const got = await race(fn.call(), 400); const ms = Date.now() - t0;
        const body = got.r ? await got.r.json() : null;
        ok(`${name} 실행: 연결이 열려 있는 동안에도 0.4초 안에 답한다 (202 · started)`, !!got.r && got.r.status === 202 && body.ok === true && body.started === true, got.timeout ? '답이 오지 않음 — 펌프가 끝날 때까지 기다린다' : [got.r && got.r.status, body, ms]);
        ok(`${name} 실행: 뒤에서 할 일을 EdgeRuntime.waitUntil 에 정확히 1번 넘긴다`, waits.length === 1 && typeof waits[0].then === 'function', waits.length);
        await sleep(20); const s = fn.sock();
        if (s) { f.open(s); f.quote(s); await sleep(20); }
        ok(`${name} 실행: 답한 뒤에도 시세를 쓴다`, fn.posts.some((r) => r.symbol === f.sym && r.mid > 0), fn.posts);
        let settled = false; if (waits[0]) waits[0].then(() => { settled = true; });
        await sleep(20); const before = settled; if (s) s.close(); await sleep(30);
        ok(`${name} 실행: 뒤 작업은 연결이 닫힐 때 끝난다 (그 전에는 끝나지 않는다) · 끝날 때 로그 한 줄`, before === false && settled === true && fn.logs.some((l) => /done — frames:\d+ wrote:\d+/.test(l)), [before, settled, fn.logs.slice(-2)]);
        delete globalThis.EdgeRuntime; }
      // ② 인증 실패: 바로 거절 · 뒤 작업도 연결도 시작하지 않는다
      { const waits = []; globalThis.EdgeRuntime = { waitUntil: (p) => { waits.push(p); } };
        const fn = load(f); const r = await fn.call('?token=WRONG'); await sleep(20);
        const fn2 = load(f, { CRON_SECRET: '' }); const r2 = await fn2.call(); await sleep(20);
        ok(`${name} 실행: 토큰이 틀리면 401 · 비밀값이 없으면 503 — 뒤 작업 0 · 연결 0`, r.status === 401 && r2.status === 503 && waits.length === 0 && fn.socks() === 0 && fn2.socks() === 0, [r.status, r2.status, waits.length, fn.socks()]);
        delete globalThis.EdgeRuntime; }
      // ③ EdgeRuntime 이 없을 때: 예전처럼 끝까지 기다렸다가 결과를 답한다
      { const fn = load(f); const p = fn.call(); const early = await race(p, 150);
        const s = fn.sock(); if (s) { f.open(s); f.quote(s); await sleep(20); s.close(); }
        const done = await race(p, 500); const body = done.r ? await done.r.json() : null;
        ok(`${name} 실행: EdgeRuntime 이 없으면 예전 동작 — 연결이 닫힌 뒤에 200 + frames/wrote`, early.timeout === true && !!done.r && done.r.status === 200 && body.ok === true && body.frames >= 1 && body.wrote >= 1, [early.timeout, done.r && done.r.status, body]); }
    }
  } catch (e) { fail++; console.log('  ❌ 함수 통째 실행 오류  ↳ ' + String(e && e.stack || e).slice(0, 400)); }
  delete globalThis.EdgeRuntime; process.emitWarning = prevWarn;
})().then(() => { console.log(`\n${fail ? '🔴' : '🟢'} stream-answer-first: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); });
