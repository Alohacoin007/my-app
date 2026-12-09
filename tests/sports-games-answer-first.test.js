#!/usr/bin/env node
// sports-games 는 크론 호출에 **바로 답하고** 경기 목록 갱신은 뒤에서 한다 (2026-12-08 사장님 "비트코인 7초 고치는 거 진행해").
//
// 무슨 일이었나: pg_cron → net.http_* 는 요청을 줄에 넣기만 하고, 전송 담당(pg_net)이 요청을 **묶음**으로 보낸다.
//   묶음에서 가장 느린 요청이 끝나야(최대 5초) 다음 묶음이 나간다. 매분 정각 묶음에 든 sports-games 가 2~6초 걸려서,
//   뒤에 줄 선 3초 시세 요청(crypto-price · fx-prices)이 밀렸다 → 비트코인 가격이 분 경계마다 5~8초 비었다.
//   실측(2026-12-08 07:31~07:37 베가스, 분 경계 7번): 경기 목록이 2초 안에 끝난 분 3.6~4.5초 · 5.7초 걸린 분 5.6초 · 정산이 같이 돈 분 6.9초.
//   (2026-12-07 에 fx-stream · stock-stream 에서 고친 것과 같은 클래스.)
// 불변식: **크론이 부르는 함수는 전송 담당의 타임아웃보다 훨씬 빨리 답한다.**
//   · 인증(CRON_SECRET · token)과 환경 검사는 답하기 전에 끝낸다 — 실패는 그대로 503/401/500.
//   · 경기 목록을 만드는 일(ESPN · 배당 붙이기 · 붕괴 가드 · live_games 쓰기)은 **한 글자도 바꾸지 않고** 뒤에서 그대로 돈다.
//   · 사람이 결과를 보려면 `&wait=1` — 예전처럼 끝까지 기다렸다가 games/diag 를 답한다. EdgeRuntime 이 없어도 예전 동작.
//   · 뒤에서 돌았는지(bg) · 얼마나 걸렸는지(ms)를 live_games 의 diag 행에 남긴다 — 운영에서 DB 만 읽고 확인할 수 있게.
// 실제 함수를 통째로 실행한다 (Deno · fetch · EdgeRuntime 만 가짜 · 네트워크 0).
'use strict';
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(path.resolve(__dirname, '..'), 'supabase/functions/sports-games/index.ts'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const strip = require('node:module').stripTypeScriptTypes;
const sleep = (ms) => new Promise((z) => setTimeout(z, ms));

ok('소스: 인증·환경 검사 → 그다음에 뒤로 넘긴다 (401 · 500 이 waitUntil 보다 앞)', SRC.indexOf('return json({ ok: false, error: "unauthorized" }, 401);') > 0
  && SRC.indexOf('return json({ ok: false, error: "unauthorized" }, 401);') < SRC.indexOf('rt.waitUntil(') && SRC.indexOf('"Supabase env missing"') < SRC.indexOf('rt.waitUntil('));
ok('소스: 붕괴 가드는 여전히 live_games 를 쓰기 전에 본다 (순서 그대로)', SRC.indexOf('collapse-guard: refused to overwrite a healthy feed') > 0 && SRC.indexOf('collapse-guard: refused to overwrite a healthy feed') < SRC.indexOf('body: JSON.stringify({ id: "all", data: games'));

(async () => {
  if (typeof strip !== 'function') { console.log('  ⏭️  함수 통째 실행 생략 (이 Node 에 stripTypeScriptTypes 없음)'); return; }
  const prevWarn = process.emitWarning; process.emitWarning = () => {};
  // 상류(ESPN · Odds 표)는 전부 "빈 목록"으로, 일부러 느리게(각 120ms) 답한다 → 함수 전체가 1초 가까이 걸린다
  const load = (env, slowMs) => { let handler = null; const writes = [], logs = [];
    const ENV = Object.assign({ CRON_SECRET: 'T', SUPABASE_URL: 'http://sb', SUPABASE_SERVICE_ROLE_KEY: 'S' }, env || {});
    const fetchStub = async (u, o) => { u = String(u); await sleep(slowMs == null ? 120 : slowMs);
      if (o && o.method === 'POST' && /rest\/v1\/live_games\?on_conflict=id/.test(u)) { const b = JSON.parse(o.body); writes.push({ id: b.id, n: Array.isArray(b.data) ? b.data.length : null, first: Array.isArray(b.data) ? b.data[0] : null }); return { ok: true, status: 201, text: async () => '', json: async () => ({}) }; }
      if (/^http:\/\/sb\//.test(u)) return { ok: true, status: 200, json: async () => [], text: async () => '[]' };
      return { ok: true, status: 200, json: async () => ({ events: [] }), text: async () => '{"events":[]}' }; };
    new Function('Deno', 'fetch', 'console', strip(SRC).replace(/^export\s+/gm, ''))({ env: { get: (k) => ENV[k] }, serve: (h) => { handler = h; } }, fetchStub, { log: (m) => logs.push(String(m)), warn() {}, error() {} });
    return { call: (q) => handler(new Request('http://fn/' + (q == null ? '?token=T' : q), { method: 'POST' })), writes, logs }; };
  const race = (p, ms) => Promise.race([p.then((r) => ({ r })), sleep(ms).then(() => ({ timeout: true }))]);
  try {
    // ① 크론 호출(EdgeRuntime 있음): 바로 202 · 일은 뒤에서 끝까지
    { const waits = []; globalThis.EdgeRuntime = { waitUntil: (p) => { waits.push(p); } };
      const fn = load(); const t0 = Date.now(); const got = await race(fn.call(), 80); const ms = Date.now() - t0;
      const body = got.r ? await got.r.json() : null;
      ok('① 상류가 느려도 80ms 안에 답한다 (202 · started)', !!got.r && got.r.status === 202 && body.ok === true && body.started === true, got.timeout ? '답이 오지 않음 — 목록을 다 만들 때까지 기다린다' : [got.r && got.r.status, body, ms]);
      ok('① 뒤에서 할 일을 EdgeRuntime.waitUntil 에 정확히 1번 넘긴다 · 답한 순간에는 아직 아무것도 안 썼다', waits.length === 1 && typeof (waits[0] || {}).then === 'function' && fn.writes.length === 0, [waits.length, fn.writes.length]);
      if (waits[0]) await race(waits[0], 8000);
      const diag = fn.writes.find((w) => w.id === 'diag'), all = fn.writes.find((w) => w.id === 'all');
      ok('① 뒤 작업이 끝까지 돈다: diag 행 → all 행 순서로 쓴다', !!diag && !!all && fn.writes.findIndex((w) => w.id === 'diag') < fn.writes.findIndex((w) => w.id === 'all'), fn.writes.map((w) => w.id));
      ok('① diag 행에 "뒤에서 돌았다(bg:true)"와 걸린 시간(ms)을 남긴다', !!diag && diag.first && diag.first.bg === true && typeof diag.first.ms === 'number' && diag.first.ms >= 100 && diag.first.guard === 'ok', diag && diag.first);
      delete globalThis.EdgeRuntime; }
    // ② 인증 실패 · 설정 누락: 바로 거절 — 뒤 작업 0 · 쓰기 0
    { const waits = []; globalThis.EdgeRuntime = { waitUntil: (p) => { waits.push(p); } };
      const fn = load(); const r = await fn.call('?token=WRONG'); const fn2 = load({ CRON_SECRET: '' }); const r2 = await fn2.call(); const fn3 = load({ SUPABASE_SERVICE_ROLE_KEY: '' }); const r3 = await fn3.call(); await sleep(60);
      ok('② 토큰 틀림 401 · 비밀값 없음 503 · 환경 누락 500 — 뒤 작업 0 · 쓰기 0', r.status === 401 && r2.status === 503 && r3.status === 500 && waits.length === 0 && fn.writes.length + fn2.writes.length + fn3.writes.length === 0, [r.status, r2.status, r3.status, waits.length]);
      delete globalThis.EdgeRuntime; }
    // ③ 사람이 부를 때(&wait=1): 예전처럼 끝까지 기다렸다가 결과를 답한다
    { const waits = []; globalThis.EdgeRuntime = { waitUntil: (p) => { waits.push(p); } };
      const fn = load(); const p = fn.call('?token=T&wait=1'); const early = await race(p, 80); const done = await race(p, 8000); const body = done.r ? await done.r.json() : null;
      const diag = fn.writes.find((w) => w.id === 'diag');
      ok('③ &wait=1: 바로 답하지 않고 끝난 뒤 200 + games · diag (뒤로 넘기지 않음 · diag 에 bg:false)', early.timeout === true && !!done.r && done.r.status === 200 && body.ok === true && body.games === 0 && Array.isArray(body.diag) && waits.length === 0 && !!diag && diag.first.bg === false, [early.timeout, done.r && done.r.status, body && Object.keys(body), waits.length, diag && diag.first]);
      delete globalThis.EdgeRuntime; }
    // ④ EdgeRuntime 이 없는 환경: 예전 동작 그대로
    { const fn = load(); const p = fn.call(); const early = await race(p, 80); const done = await race(p, 8000); const body = done.r ? await done.r.json() : null;
      ok('④ EdgeRuntime 이 없으면 예전 동작 — 끝난 뒤 200 + games', early.timeout === true && !!done.r && done.r.status === 200 && body.ok === true && fn.writes.some((w) => w.id === 'all'), [early.timeout, done.r && done.r.status, body && Object.keys(body)]); }
    // ⑤ 뒤 작업이 실패해도(상류 예외) 함수가 죽지 않고 로그를 남긴다
    { const waits = []; globalThis.EdgeRuntime = { waitUntil: (p) => { waits.push(p); } };
      const fn = load(); const r = await fn.call(); let threw = false; if (waits[0]) await waits[0].catch(() => { threw = true; });
      ok('⑤ 뒤로 넘긴 약속은 거절되지 않는다 (예외는 안에서 잡아 로그로)', r.status === 202 && threw === false, threw);
      delete globalThis.EdgeRuntime; }
  } catch (e) { fail++; console.log('  ❌ 함수 통째 실행 오류  ↳ ' + String(e && e.stack || e).slice(0, 400)); }
  delete globalThis.EdgeRuntime; process.emitWarning = prevWarn;
})().then(() => { console.log(`\n${fail ? '🔴' : '🟢'} sports-games-answer-first: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); });
