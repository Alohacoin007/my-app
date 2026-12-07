#!/usr/bin/env node
// fx-stream 은 실시간 연결을 **다음 분 정각 1초 전까지** 붙잡고, 중간에 끊기면 다시 붙는다
// (2026-12-07 마무리 목록 9번 · 사장님 "2번 빼고 전부 실행해").
//
// 무슨 일이었나: 연결을 "시작부터 50초"만 붙잡았다. 크론은 1분마다 부르므로 매분 :51 ~ 다음 분 :01 의 약 10초는
//   실시간 연결이 없고 3초 폴백(fx-prices)만 돈다 — FX 가격이 매분 한 번씩 1초 간격에서 3초 간격으로 느려진다.
//   또 연결이 분 중간에 끊기면 그 분의 나머지는 통째로 폴백이었다(다시 붙는 코드가 없었다).
// 불변식: **실시간 연결이 없는 구간은 분 경계의 넘겨주기 시간뿐이다.**
//   · 놓는 시각 = 다음 분 정각 − 1초 (다음 호출은 정각 뒤에 온다 → 두 연결이 겹치지 않는다: Polygon 은 동시 연결 1개).
//   · 끊기면 1초 뒤 다시 연결 — 남은 시간이 5초 이상일 때만, 한 호출에서 최대 6번.
//   · 인증 실패는 다시 시도하지 않는다. 늦게 불려 남은 시간이 5초 미만이면 연결하지 않는다(폴백이 맡는다).
//   · 쓰는 줄 모양 · 스프레드 중앙값 · 종목당 1초 쓰기 제한 · 바로-답하기는 그대로.
// 실제 함수를 통째로 실행한다 — Deno · fetch · WebSocket · 시계(Date · setTimeout)만 가짜. 네트워크 0 · 실제 대기 0.
'use strict';
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '..');
const SRC = fs.readFileSync(path.join(REPO, 'supabase/functions/fx-stream/index.ts'), 'utf8');
const STOCK = fs.readFileSync(path.join(REPO, 'supabase/functions/stock-stream/index.ts'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const strip = require('node:module').stripTypeScriptTypes;
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const MIN0 = Date.UTC(2026, 11, 7, 15, 30, 0);   // 어느 분의 정각

function boot(startMs) {
  let now = MIN0 + startMs, seq = 0, handler = null; const timers = new Map(), socks = [], posts = [], logs = [];
  const FakeDate = { now: () => now };
  const st = (fn, ms) => { const id = ++seq; timers.set(id, { at: now + (ms || 0), fn }); return id; };
  const ct = (id) => { timers.delete(id); };
  const fetchStub = async (u, o) => { u = String(u);
    if (/rest\/v1\/prices\?on_conflict=symbol/.test(u)) { JSON.parse(o.body).forEach((r) => posts.push(Object.assign({ at: now - MIN0 }, r))); return { ok: true, text: async () => '' }; }
    if (/rest\/v1\/prices\?select=symbol,spr_pts/.test(u)) return { ok: true, json: async () => [{ symbol: 'EURUSD', spr_pts: 0.6 }] };
    return { ok: true, json: async () => ({}), text: async () => '' }; };
  class WS { constructor() { this.sent = []; this.openedAt = now - MIN0; this.closedAt = null; socks.push(this); }
    send(m) { this.sent.push(m); }
    close() { if (this.closedAt != null) return; this.closedAt = now - MIN0; if (this.onclose) this.onclose(); } }
  const ENV = { CRON_SECRET: 'T', SUPABASE_URL: 'http://sb', SUPABASE_SERVICE_ROLE_KEY: 'S', POLYGON_KEY: 'K' };
  new Function('Deno', 'fetch', 'WebSocket', 'console', 'Date', 'setTimeout', 'clearTimeout', strip(SRC))(
    { env: { get: (k) => ENV[k] }, serve: (h) => { handler = h; } }, fetchStub, WS, { log: (m) => logs.push(String(m)) }, FakeDate, st, ct);
  // 가짜 시계를 목표 시각(그 분의 ms)까지 돌린다 — 그 사이에 걸린 타이머를 순서대로 실행
  const to = async (ms) => { const target = MIN0 + ms;
    for (;;) { await flush(); let next = null;
      for (const [id, t] of timers) if (t.at <= target && (!next || t.at < next.t.at)) next = { id, t };
      if (!next) break; timers.delete(next.id); now = Math.max(now, next.t.at); next.t.fn(); }
    now = target; await flush(); };
  const auth = (s) => { s.onopen(); s.onmessage({ data: JSON.stringify([{ ev: 'status', status: 'auth_success' }]) }); };
  const quote = (s, b) => s.onmessage({ data: JSON.stringify([{ ev: 'C', p: 'EUR/USD', b: b, a: +(b + 0.00006).toFixed(5) }]) });
  let done = false; const run = handler(new Request('http://fn/?token=T')).then((r) => { done = true; return r; });
  return { to, socks, posts, logs, auth, quote, run, isDone: () => done };
}

(async () => {
  ok('유지 시간을 "시작부터 50초"로 세지 않는다 — 분 경계 기준', !/setTimeout\(done, HOLD_MS\)/.test(SRC) && /function holdUntil\(/.test(SRC));
  ok('stock-stream 은 이번에 건드리지 않았다 (50초 그대로 — 한 번에 하나)', /const HOLD_MS = 50_000;/.test(STOCK) && /setTimeout\(done, HOLD_MS\)/.test(STOCK));
  ok('쓰는 줄 모양 그대로 (symbol · mid · spr_pts · tick_hi · tick_lo) · 종목당 1초 제한 그대로',
    /upsert\(\[\{ symbol: sym, mid, spr_pts: sprS, tick_hi: wmHi\[sym\], tick_lo: wmLo\[sym\] \} as any\]\)/.test(SRC) && /const PER_SYMBOL_MS = 1_000;/.test(SRC));
  if (typeof strip !== 'function') { console.log('  ⏭️  함수 통째 실행 생략 (이 Node 에 stripTypeScriptTypes 없음)'); }
  else {
    const prevWarn = process.emitWarning; process.emitWarning = () => {};
    delete globalThis.EdgeRuntime;   // 끝까지 기다렸다 답하는 경로로 돌린다(결과 본문을 본다)
    try {
      // ① 정각 0.4초 뒤에 불림 → :59.0 까지 붙잡는다
      { const f = boot(400); await f.to(900); const s = f.socks[0]; f.auth(s);
        f.quote(s, 1.08000); f.quote(s, 1.08001); f.quote(s, 1.08002); await f.to(49_000);
        ok('① 연결 1개 · 인증 뒤 20종목 구독', f.socks.length === 1 && s.sent.length === 2 && /"subscribe"/.test(s.sent[1]) && s.sent[1].split('C.').length - 1 === 20, s.sent.length);
        await f.to(55_000); f.quote(s, 1.08010);
        ok('① 시작 54.6초 뒤(:55)에도 연결이 살아 있고 호가가 기록된다 — 예전엔 :50.4 에 끊겼다', s.closedAt == null && f.posts.some((p) => p.at === 55_000 && p.symbol === 'EURUSD' && p.mid === 1.08013), { closedAt: s.closedAt, posts: f.posts.map((p) => p.at) });
        await f.to(58_900);
        ok('① :58.9 — 아직 붙잡고 있다', s.closedAt == null, s.closedAt);
        await f.to(59_100); const r = await f.run; const body = await r.json();
        ok('① :59.0 에 놓는다 (다음 분 정각 1초 전) · 다시 붙지 않는다', s.closedAt === 59_000 && f.socks.length === 1, { closedAt: s.closedAt, socks: f.socks.length });
        ok('① 결과 200 · ok · 기록 건수 보고', r.status === 200 && body.ok === true && body.wrote === f.posts.length && body.wrote >= 2, body);
        ok('① 로그에 붙잡은 시간·연결 횟수', f.logs.some((l) => /fx-stream done/.test(l) && /connects:1/.test(l)), f.logs); }

      // ② 분 중간에 끊김 → 1초 뒤 다시 연결해서 계속 기록
      { const f = boot(400); await f.to(900); f.auth(f.socks[0]); f.quote(f.socks[0], 1.08000); f.quote(f.socks[0], 1.08001); f.quote(f.socks[0], 1.08002);
        await f.to(20_000); f.socks[0].close();           // 거래소 쪽에서 끊김
        await f.to(20_900);
        ok('② 끊긴 직후 0.9초 — 아직 다시 붙지 않았다', f.socks.length === 1, f.socks.length);
        await f.to(21_100);
        ok('② 1초 뒤 다시 연결한다', f.socks.length === 2 && f.socks[1].openedAt === 21_000, f.socks.map((s) => s.openedAt));
        f.auth(f.socks[1]); await f.to(30_000); f.quote(f.socks[1], 1.08020);
        ok('② 새 연결도 인증·구독 · 호가 기록이 이어진다', f.socks[1].sent.length === 2 && f.posts.some((p) => p.at === 30_000 && p.mid === 1.08023), f.posts.map((p) => [p.at, p.mid]));
        ok('② 스프레드 표본은 이어진다(끊겨도 0 으로 돌아가지 않음)', f.posts.every((p) => p.spr_pts === 0.6), f.posts.map((p) => p.spr_pts));
        await f.to(59_100); await f.run;
        ok('② 두 번째 연결도 :59.0 에 놓는다 · 연결은 2번뿐', f.socks[1].closedAt === 59_000 && f.socks.length === 2 && f.logs.some((l) => /connects:2/.test(l)), { c: f.socks[1].closedAt, n: f.socks.length }); }

      // ③ Polygon "동시 연결 초과" — 인증 전에 끊긴다 → 다시 시도, 하지만 최대 6번
      { const f = boot(400); let t = 900;
        for (let i = 0; i < 8; i++) { await f.to(t); const s = f.socks[f.socks.length - 1];
          if (s.closedAt == null) { s.onopen(); s.onmessage({ data: JSON.stringify([{ ev: 'status', status: 'max_connections', message: 'Maximum number of websocket connections exceeded.' }]) }); s.close(); }
          t += 1_100; }
        await f.to(59_100); const r = await f.run; const body = await r.json();
        ok('③ 계속 거절당해도 한 호출에서 최대 6번만 연결한다 (끝없는 재시도 금지)', f.socks.length === 6, f.socks.length);
        ok('③ 한 줄도 못 썼다고 정직하게 보고 (wrote 0)', body.wrote === 0 && f.posts.length === 0, body); }

      // ④ 인증 실패 → 다시 시도하지 않는다
      { const f = boot(400); await f.to(900); const s = f.socks[0]; s.onopen();
        s.onmessage({ data: JSON.stringify([{ ev: 'status', status: 'auth_failed', message: 'bad key' }]) });
        await f.to(59_100); const r = await f.run; const body = await r.json();
        ok('④ 인증 실패는 다시 시도하지 않는다 · 502 · 이유 보고', f.socks.length === 1 && r.status === 502 && body.ok === false && /bad key/.test(body.error), { n: f.socks.length, body }); }

      // ⑤ 늦게 불림(남은 시간 5초 미만) → 연결하지 않는다
      { const f = boot(56_500); await f.to(59_500); const r = await f.run; const body = await r.json();
        ok('⑤ :56.5 에 불리면 연결하지 않는다 (폴백이 맡는다) · 로그에 이유', f.socks.length === 0 && body.ok === true && body.wrote === 0 && f.logs.some((l) => /connects:0/.test(l)), { n: f.socks.length, logs: f.logs }); }

      // ⑥ 끝나기 직전에 끊김 → 다시 붙지 않는다(다음 호출과 겹치지 않게)
      { const f = boot(400); await f.to(900); f.auth(f.socks[0]); await f.to(56_000); f.socks[0].close(); await f.to(59_500); await f.run;
        ok('⑥ :56 에 끊기면 다시 붙지 않는다 (남은 시간 3초 < 5초)', f.socks.length === 1, f.socks.length); }

      // ⑦ :00.9 에 불려도 놓는 시각은 같은 :59.0 — 다음 호출과 겹치지 않는다
      { const f = boot(900); await f.to(1_500); f.auth(f.socks[0]); await f.to(59_100); await f.run;
        ok('⑦ 불린 시각이 달라도 놓는 시각은 :59.0', f.socks[0].closedAt === 59_000, f.socks[0].closedAt); }
    } catch (e) { ok('함수 실행 중 오류 없음', false, String(e && e.stack || e).slice(0, 400)); }
    process.emitWarning = prevWarn;
  }
  console.log(`\n${fail ? '🔴' : '🟢'} fx-stream-hold: ${pass} pass / ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
