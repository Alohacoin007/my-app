#!/usr/bin/env node
// fx-stream 은 DB 가 느려지면 **쓰기를 쌓지 않는다** (역압 · 2026-12-08 — 2026-12-07 22:25~ 베가스 Supabase 전체 무응답 뒤).
//
// 무슨 일이었나: upsert() · sweep() 을 기다리지 않고 "1초에 한 번"이라는 시간 간격으로만 조절했다.
//   DB 가 답을 안 하면 20종목 × 매초 쓰기 + 매초 스위프가 **끝나지 않은 채 계속 쌓인다**(상한 없음 · 시간 제한 없음).
//   느려진 DB 에 요청을 더 얹어 회복을 막는 구조다. (이것이 그날 무응답의 원인이었는지는 검증 전 — 그래도 구조 결함은 사실이다.)
// 불변식: **끝나지 않은 DB 요청 수에 상한이 있다.**
//   · 종목마다 쓰기는 한 번에 하나(전체 최대 20건 = 종목 수) · 스위프는 한 번에 하나.
//   · 모든 요청은 4초(스위프 8초) 안에 끝나지 않으면 끊는다. 실패·시간 초과가 나면 5초 쉰다(그동안 새 요청 0).
//   · 건너뛴 동안의 고가·저가는 버리지 않는다 — 다음에 쓰는 줄의 tick_hi / tick_lo 에 들어간다.
//   · DB 가 정상이면 동작은 예전과 같다(종목당 1초에 한 번).
// 실제 함수를 통째로 실행한다 — Deno · fetch · WebSocket · 시계만 가짜. 네트워크 0 · 실제 대기 0.
'use strict';
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(path.resolve(__dirname, '..'), 'supabase/functions/fx-stream/index.ts'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const strip = require('node:module').stripTypeScriptTypes;
const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
const MIN0 = Date.UTC(2026, 11, 8, 15, 30, 0);
const SYMS = ['EUR/USD', 'GBP/USD', 'USD/JPY', 'AUD/USD', 'USD/CHF', 'USD/CAD', 'NZD/USD', 'EUR/JPY', 'EUR/GBP', 'GBP/JPY', 'EUR/AUD', 'AUD/JPY', 'CHF/JPY', 'EUR/CHF', 'USD/KRW', 'USD/CNH', 'USD/SGD', 'USD/MXN', 'XAU/USD', 'XAG/USD'];

function boot(mode) {   // mode.db: 'ok' | 'hang' | 'fail' — 바꿔 가며 쓴다
  let now = MIN0 + 400, seq = 0, handler = null; const timers = new Map(), socks = [], logs = [], calls = { write: [], sweep: [] }; let open = 0, peak = 0, aborted = 0;
  const st = (fn, ms) => { const id = ++seq; timers.set(id, { at: now + (ms || 0), fn }); return id; }, ct = (id) => { timers.delete(id); };
  const track = (kind, body, o) => { open++; peak = Math.max(peak, open); const rec = { at: now - MIN0, body, done: false }; calls[kind].push(rec);
    return new Promise((res, rej) => { const fin = (f) => { if (rec.done) return; rec.done = true; open--; f(); };
      if (o && o.signal) o.signal.addEventListener('abort', () => fin(() => { aborted++; rej(new Error('aborted')); }));
      if (mode.db === 'ok') fin(() => res({ ok: true, status: 201, text: async () => '', json: async () => ({}) }));
      else if (mode.db === 'fail') fin(() => res({ ok: false, status: 503, text: async () => '', json: async () => ({}) }));
      /* hang: 끝나지 않는다 (시간 제한이 끊어 줄 때까지) */ }); };
  const fetchStub = (u, o) => { u = String(u);
    if (/rest\/v1\/prices\?on_conflict=symbol/.test(u)) return track('write', JSON.parse(o.body), o);
    if (/rpc\/fx_sweep_all/.test(u)) return track('sweep', null, o);
    if (/rest\/v1\/prices\?select=symbol,spr_pts/.test(u)) return Promise.resolve({ ok: true, json: async () => SYMS.map((s) => ({ symbol: s.replace('/', ''), spr_pts: 0.6 })) });
    return Promise.resolve({ ok: true, json: async () => ({}), text: async () => '' }); };
  class WS { constructor() { this.sent = []; this.closedAt = null; socks.push(this); } send(m) { this.sent.push(m); } close() { if (this.closedAt != null) return; this.closedAt = now - MIN0; if (this.onclose) this.onclose(); } }
  const ENV = { CRON_SECRET: 'T', SUPABASE_URL: 'http://sb', SUPABASE_SERVICE_ROLE_KEY: 'S', POLYGON_KEY: 'K' };
  new Function('Deno', 'fetch', 'WebSocket', 'console', 'Date', 'setTimeout', 'clearTimeout', strip(SRC))(
    { env: { get: (k) => ENV[k] }, serve: (h) => { handler = h; } }, fetchStub, WS, { log: (m) => logs.push(String(m)) }, { now: () => now }, st, ct);
  const to = async (ms) => { const target = MIN0 + ms;
    for (;;) { await flush(); let next = null; for (const [id, t] of timers) if (t.at <= target && (!next || t.at < next.t.at)) next = { id, t };
      if (!next) break; timers.delete(next.id); now = Math.max(now, next.t.at); next.t.fn(); }
    now = target; await flush(); };
  // 한 번에 20종목 호가 (가격은 초마다 조금씩)
  const burst = (k) => socks[socks.length - 1].onmessage({ data: JSON.stringify(SYMS.map((p, i) => ({ ev: 'C', p, b: 1 + i * 0.01 + k * 0.0001, a: 1 + i * 0.01 + k * 0.0001 + 0.00006 }))) });
  const run = handler(new Request('http://fn/?token=T'));
  return { to, burst, calls, logs, run, socks, open: () => open, peak: () => peak, aborted: () => aborted, start: async () => { await to(900); const s = socks[0]; s.onopen(); s.onmessage({ data: JSON.stringify([{ ev: 'status', status: 'auth_success' }]) }); } };
}

(async () => {
  ok('소스: 쓰기·스위프에 상한과 시간 제한이 있다 (BACKPRESSURE 구역)', /BACKPRESSURE/.test(SRC) && /const MAX_INFLIGHT = WANT\.length;/.test(SRC) && /const WRITE_TIMEOUT_MS = 4_000;/.test(SRC) && /const COOLDOWN_MS = 5_000;/.test(SRC));
  if (typeof strip !== 'function') console.log('  ⏭️  함수 통째 실행 생략 (이 Node 에 stripTypeScriptTypes 없음)');
  else {
    const prevWarn = process.emitWarning; process.emitWarning = () => {}; delete globalThis.EdgeRuntime;
    try {
      // ① DB 가 답을 안 한다(30초) — 요청이 쌓이지 않는다
      { const mode = { db: 'hang' }, f = boot(mode); await f.start();
        for (let k = 0; k < 30; k++) { await f.to(1_000 + k * 1_000); f.burst(k); }
        await f.to(31_000);
        ok('① DB 가 30초 동안 무응답 — 동시에 열려 있던 요청은 최대 21건(종목당 쓰기 1 + 스위프 1) · 예전엔 630건이 쌓였다', f.peak() <= 21, { peak: f.peak(), writes: f.calls.write.length, sweeps: f.calls.sweep.length });
        ok('① 30초 동안 보낸 쓰기 요청은 80건 이하 (매초 20건씩 600건이 아니다)', f.calls.write.length <= 80, f.calls.write.length);
        ok('① 답 없는 요청은 시간 제한으로 끊는다 (열린 채 남는 요청 ≤ 21)', f.aborted() >= 20 && f.open() <= 21, { aborted: f.aborted(), open: f.open() });
        const gaps = f.calls.write.map((c) => c.at); let cool = true;
        for (let i = 1; i < gaps.length; i++) if (gaps[i] !== gaps[i - 1] && gaps[i] - gaps[i - 1] < 4_000 && gaps[i] - gaps[i - 1] > 0 && gaps[i - 1] > 1_000) cool = false;
        ok('① 시간 초과 뒤에는 5초 쉬고 다시 시도한다 (쉬는 동안 새 쓰기 0)', cool && new Set(gaps).size >= 2, [...new Set(gaps)]);
        // DB 회복 → 다시 정상
        mode.db = 'ok'; const before = f.calls.write.length; let hi = 0;
        for (let k = 31; k < 45; k++) { await f.to(k * 1_000); f.burst(k); }
        await f.to(45_500);
        const after = f.calls.write.slice(before);
        const lastSecs = [41_000, 42_000, 43_000, 44_000].map((t) => after.filter((c) => c.at === t).length);
        ok('① DB 가 돌아오면 10초 안에 쓰기가 다시 흐른다 — 마지막 4초는 매초 20종목 전부', lastSecs.every((n) => n === 20), { total: after.length, lastSecs });
        const firstEur = after.find((c) => c.body[0].symbol === 'EURUSD');
        ok('① 멈춘 동안의 고가·저가는 버리지 않는다 — 회복 뒤 첫 줄의 tick_lo 가 멈추기 전 가격까지 내려간다', !!firstEur && firstEur.body[0].tick_lo < firstEur.body[0].mid - 0.0005 && firstEur.body[0].tick_hi >= firstEur.body[0].mid, firstEur && firstEur.body[0]);
        await f.to(59_500); await f.run;
        ok('① 로그에 건너뛴 횟수 · 실패 횟수', f.logs.some((l) => /skipped:\d+/.test(l) && /fails:[1-9]/.test(l)), f.logs); }

      // ② DB 가 정상 — 예전과 같다
      { const f = boot({ db: 'ok' }); await f.start();
        for (let k = 0; k < 10; k++) { await f.to(1_000 + k * 1_000); f.burst(k); }
        await f.to(11_000);
        const per = {}; f.calls.write.forEach((c) => { per[c.body[0].symbol] = (per[c.body[0].symbol] || 0) + 1; });
        ok('② 정상일 때: 20종목 모두 초당 1번씩 쓴다 (10초 → 종목당 10건)', Object.keys(per).length === 20 && Object.values(per).every((n) => n === 10), per);
        ok('② 정상일 때: 스위프도 초당 1번 · 줄 모양 그대로', f.calls.sweep.length === 10 && Object.keys(f.calls.write[0].body[0]).sort().join() === 'mid,spr_pts,symbol,tick_hi,tick_lo', [f.calls.sweep.length, f.calls.write[0].body[0]]);
        await f.to(59_500); const r = await f.run; const body = await r.json();
        ok('② 결과 200 · wrote 200 · 건너뜀 0 · 실패 0', r.status === 200 && body.wrote === 200 && f.logs.some((l) => /skipped:0 fails:0/.test(l)), [body, f.logs]); }

      // ③ DB 가 오류(503)를 바로 돌려준다 — 두드리지 않는다
      { const f = boot({ db: 'fail' }); await f.start();
        for (let k = 0; k < 20; k++) { await f.to(1_000 + k * 1_000); f.burst(k); }
        await f.to(21_000);
        ok('③ DB 가 503 을 돌려주면 5초씩 쉰다 — 20초 동안 쓰기 시도는 100건 이하(400건이 아니다)', f.calls.write.length <= 100 && f.calls.write.length >= 20, f.calls.write.length);
        await f.to(59_500); const r = await f.run; const body = await r.json();
        ok('③ 한 줄도 못 썼다고 정직하게 보고 (wrote 0)', body.wrote === 0, body); }
    } catch (e) { ok('함수 실행 중 오류 없음', false, String(e && e.stack || e).slice(0, 400)); }
    process.emitWarning = prevWarn;
  }
  console.log(`\n${fail ? '🔴' : '🟢'} fx-stream-backpressure: ${pass} pass / ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
