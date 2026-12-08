#!/usr/bin/env node
// FX 스프레드가 호가 한 건에 튀지 않는다 (2026-12-07 사장님 "스프레드가 갑자기 3으로 튀는 현상이 보여 · 이거 잡을 수 있어?" → "스프레드 수정 진행해").
//
// 원인: prices.spr_pts(FX · 핍)를 쓰는 두 서버 함수(fx-stream · fx-prices)가 Polygon 의 **가장 최근 호가 한 건**의
//   (ask−bid)를 그대로 적었다. Polygon 호가는 여러 은행이 번갈아 보내서, 스프레드 넓은 은행의 호가가 한 건 끼면
//   그 순간 그것이 우리 스프레드가 된다. 이 값은 화면만이 아니라 **청산가**(fx_close v_half)에 그대로 들어간다 = 돈.
//   실측(운영 prices · 2026-12-07 · 아래 고정 자료): GBPUSD 평소 0.8 → 3.0 · AUDUSD/USDCHF 0.4~0.6 → 4.0 · EURUSD 0.5 ↔ 0.1.
//
// 불변식: **FX 스프레드 = 최근 호가들의 중앙값.** 호가 한 건이 그대로 체결 스프레드가 되지 않는다.
//   · 한두 건짜리 튐(위·아래 모두)은 기록되지 않는다.
//   · 실제로 벌어진 스프레드(뉴스 · 장 시작)는 따라간다 — 창의 절반이 바뀌면 값이 바뀐다.
//   · 콜드 스타트: DB 의 직전 스프레드를 이어받는다(표본 2건으로 깔기) → 첫 호가부터 쓰고, 직전 값에서 튀지 않는다.
//   · 그것도 못 읽어 표본이 3건 미만이면 그 종목은 그 순간 **쓰지 않는다**. 추측한 스프레드를 적지 않는다.
//   · prices 에 쓰는 줄의 모양(symbol · mid · spr_pts …)은 그대로 — spr_pts 없는 줄을 만들지 않는다
//     (운영 prices.spr_pts 가 비워 둘 수 있는 칸인지 확인되지 않았다. 확인 안 된 가정은 배포하지 않는다).
//   · 단위(핍 · 0.1 정밀도) · pip() · mid · 워터마크 · 청산 SQL · 화면은 그대로.
// 쓰는 곳 2곳이 같은 식을 쓴다: 아래 블록이 두 파일에서 글자 하나까지 같아야 한다.
'use strict';
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '..');
const R = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const stream = R('supabase/functions/fx-stream/index.ts'), prices = R('supabase/functions/fx-prices/index.ts');
const FIX = JSON.parse(R('tests/fixtures/fx-spread-live-2026-12-07.json'));
const med = (a) => { const s = [...a].sort((p, q) => p - q), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const SY = Object.keys(FIX.series).filter((s) => FIX.series[s].length >= 60);

// ── 0) [전] 운영 자료 그대로: 호가 한 건의 스프레드를 그대로 쓰면 튄다 (옛 동작 = 받은 값을 그대로 기록) ──
const spiky = SY.filter((s) => Math.max(...FIX.series[s]) >= 2 * med(FIX.series[s]) + 0.5);
console.log('  ℹ️  고정 자료(' + FIX.captured_at.slice(0, 16) + 'Z · ' + FIX.seconds + '초): ' + SY.map((s) => s + ' 중앙 ' + med(FIX.series[s]) + ' 최대 ' + Math.max(...FIX.series[s])).join(' · '));
ok('[전] 운영 자료에서 스프레드가 평소의 2배 넘게 튀는 종목이 있다 (그대로 기록하던 옛 동작)', spiky.length >= 1, spiky);

// ── 1) 두 파일의 블록이 같다 ──
const block = (s) => { const a = s.indexOf('/* ══ SPREAD-SMOOTH'), b = s.indexOf('/* ══ /SPREAD-SMOOTH ══ */'); return a < 0 || b < a ? '' : s.slice(a, b); };
const bs = block(stream), bp = block(prices);
ok('fx-stream · fx-prices 에 SPREAD-SMOOTH 블록이 있고 글자 하나까지 같다', bs.length > 200 && bs === bp, [bs.length, bp.length]);

// ── 2) 실제 블록을 꺼내 실행 ──
let mk = null;
if (bs) { try { const js = bs.replace(/: (Record<[^>]+>|Promise<void>|number \| null|number\[\]|string\[\]|number|string)/g, '');
  mk = () => new Function(js + '\nreturn sprSmooth;')(); mk(); } catch (e) { ok('블록이 실행된다', false, String(e.message).slice(0, 160)); mk = null; } }
if (mk) {
  const run = (seq, cap) => { const f = mk(); return seq.map((v) => f('X', v, cap)); };
  // 표본 3건 미만 = 쓰지 않는다
  { const o = run([0.6, 3.0, 0.5, 0.6], 15);
    ok('표본 3건 미만이면 null (호출한 쪽은 그 종목을 그 순간 쓰지 않는다)', o[0] === null && o[1] === null && o[2] !== null, o); }
  // 한 건짜리 튐 (위 · 아래)
  { const seq = []; for (let i = 0; i < 60; i++) seq.push(i === 20 ? 3.0 : i === 40 ? 0.1 : (i % 2 ? 0.6 : 0.5));
    for (const cap of [15, 5]) { const o = run(seq, cap).filter((v) => v != null);
      ok(`한 건짜리 튐(3.0)·꺼짐(0.1)은 기록되지 않는다 (창 ${cap})`, Math.max(...o) <= 0.6 && Math.min(...o) >= 0.5, [Math.min(...o), Math.max(...o)]); } }
  // 연속 두 건 튐도 창 5 에서 안 튄다
  { const seq = [0.6, 0.5, 0.6, 0.5, 0.6, 3.0, 3.2, 0.5, 0.6, 0.5], o = run(seq, 5).filter((v) => v != null);
    ok('연속 두 건 튐도 기록되지 않는다 (창 5)', Math.max(...o) <= 0.6, o); }
  // 실제로 벌어지면 따라간다 · 돌아오면 돌아온다
  { const seq = [...Array(20).fill(0.6), ...Array(20).fill(2.5), ...Array(20).fill(0.6)];
    const o15 = run(seq, 15), o5 = run(seq, 5);
    const reach = (o) => o.findIndex((v, i) => i >= 20 && v === 2.5) - 20, back = (o) => o.findIndex((v, i) => i >= 40 && v === 0.6) - 40;
    ok('실제로 벌어진 스프레드는 따라간다: 창 15 는 8건 안에 · 창 5 는 3건 안에 2.5', reach(o15) >= 0 && reach(o15) <= 8 && reach(o5) >= 0 && reach(o5) <= 3, [reach(o15), reach(o5)]);
    ok('좁아지면 같은 속도로 돌아온다', back(o15) >= 0 && back(o15) <= 8 && back(o5) >= 0 && back(o5) <= 3, [back(o15), back(o5)]); }
  // 종목끼리 섞이지 않는다 · 0.1 정밀도 · 이상한 값은 표본에서 뺀다
  { const f = mk(); ['A', 'A', 'A'].forEach((s) => f(s, 0.6, 15)); const b = [f('B', 9, 15), f('B', 9, 15), f('B', 9, 15)];
    ok('종목별로 따로 센다 (A 의 표본이 B 에 섞이지 않는다)', b[0] === null && b[2] === 9 && f('A', 0.6, 15) === 0.6, b); }
  { const o = run([0.5, 0.6, 0.6, 0.7], 15);
    ok('짝수 표본 = 가운데 두 값의 평균 · 0.1 핍으로 반올림', o[3] === 0.6 && run([0.5, 0.6, 0.7, 0.8], 15)[3] === 0.7, o); }
  { const f = mk(); const o = [f('X', NaN, 15), f('X', -1, 15), f('X', Infinity, 15), f('X', 0.6, 15), f('X', 0.6, 15), f('X', 0.6, 15)];
    ok('NaN · 음수 · 무한대는 표본에 넣지 않는다', o[0] === null && o[1] === null && o[2] === null && o[4] === null && o[5] === 0.6, o); }
  // ── 3) [후] 운영 자료에 적용: 튐이 사라지고 평소 값은 그대로 ──
  for (const cap of [15, 5]) {
    const res = SY.map((s) => { const raw = FIX.series[s], o = run(raw, cap).filter((v) => v != null); return { s, rawMed: med(raw), rawMax: Math.max(...raw), max: Math.max(...o), min: Math.min(...o), med: med(o) }; });
    const stillSpiky = res.filter((r) => r.max >= 2 * r.rawMed + 0.5);
    ok(`[후] 같은 운영 자료에 적용하면 2배 넘게 튀는 종목이 없다 (창 ${cap})`, stillSpiky.length === 0, stillSpiky);
    ok(`[후] 평소 스프레드(중앙값)는 그대로 — 0.15핍 이내 (창 ${cap})`, res.every((r) => Math.abs(r.med - r.rawMed) <= 0.15), res.map((r) => [r.s, r.rawMed, r.med]));
    if (cap === 15) console.log('  ℹ️  적용 후(창 15): ' + res.map((r) => r.s + ' ' + r.min + '~' + r.max + ' (전 최대 ' + r.rawMax + ')').join(' · '));
  }
}

// ── 4) 두 함수가 그 식을 쓰는 방식 ──
ok('fx-stream: 모든 호가를 표본에 넣는다 (1초 쓰기 제한보다 먼저) · 창 15', /const sprS = sprSmooth\(sym, Math\.max\(0, Math\.round\(\(a - b\) \/ pip\(sym\) \* 10\) \/ 10\), 15\);\s*if \(lastWrite\[sym\] && now - lastWrite\[sym\] < PER_SYMBOL_MS\) continue;\s*if \(sprS == null\) continue;/.test(stream));
ok('fx-stream: 쓰는 값은 중앙값 · 호가 한 건의 스프레드를 그대로 쓰는 줄은 없다 · 줄 모양 그대로', /upsert\(\[\{ symbol: sym, mid, spr_pts: sprS, tick_hi: wmHi\[sym\], tick_lo: wmLo\[sym\] \} as any\]\);/.test(stream) && !/const spr = Math\.max\(0, Math\.round\(\(a - b\)/.test(stream));
ok('fx-stream: mid · 고저 워터마크 · 초단위 스위프는 그대로', /const midRaw = Math\.round\(\(\(a \+ b\) \/ 2\) \* 1e6\) \/ 1e6;/.test(stream) && /delete wmHi\[sym\]; delete wmLo\[sym\];/.test(stream) && /sweep\(\);/.test(stream));
ok('fx-prices: 같은 식 · 창 5 · 표본이 모자라면 그 종목은 다음 스냅샷에', /spr = sprSmooth\(sym, Math\.max\(0, Math\.round\(\(ask - bid\) \/ pip\(sym\) \* 10\) \/ 10\), 5\);\s*if \(spr == null\) \{ warming\+\+; continue; \}/.test(prices) && !/spr = Math\.max\(0, Math\.round\(\(ask - bid\)/.test(prices));
ok('fx-prices: 호가 없는 스냅샷은 알고 있는 스프레드를 유지한다 (본 적 없을 때만 예전처럼 0)', /spr = sprKnown\(sym\) \?\? 0;/.test(prices) && !/mid = last; spr = 0;/.test(prices));
ok('두 함수 모두 시작할 때 DB 의 직전 스프레드를 이어받는다 · 올리는 곳은 각각 1곳 그대로', [stream, prices].every((x) => /await seedSpreads\(SB_URL, SB_KEY, WANT\);/.test(x) && (x.match(/rest\/v1\/prices\?on_conflict=symbol/g) || []).length === 1));
ok('단위 불변: 두 함수의 pip() 는 그대로 (JPY 0.01 · XAU 0.01 · XAG 0.001 · 그 외 0.0001)', [stream, prices].every((s) => /if \(sym\.endsWith\("JPY"\)\) return 0\.01;\s*if \(sym === "XAUUSD"\) return 0\.01;\s*if \(sym === "XAGUSD"\) return 0\.001;\s*return 0\.0001;/.test(s)));
ok('청산 SQL 은 그대로 (prices.spr_pts 를 핍으로 읽는다 — 이 수정은 쓰는 쪽만 바꾼다)', /select coalesce\(spr_pts,0\) into v_spr from public\.prices where symbol = v_sym limit 1;/.test(R('supabase/sql/fx_close.sql')));


// ── 5) 실제 함수를 통째로 실행 (Deno · fetch · WebSocket 만 가짜) — 무엇을 DB 에 쓰는지 본다 ──
const strip = require('node:module').stripTypeScriptTypes;
(async () => {
  if (typeof strip !== 'function') { console.log('  ⏭️  함수 통째 실행 생략 (이 Node 에 stripTypeScriptTypes 없음)'); return; }
  const prevWarn = process.emitWarning; process.emitWarning = () => {};   // 실험 기능 경고는 출력에서 뺀다
  const ENV = { CRON_SECRET: 'T', POLYGON_KEY: 'K', SUPABASE_URL: 'http://sb', SUPABASE_SERVICE_ROLE_KEY: 'S' };
  const load = (src, extra) => { let handler = null; const posts = [];
    const fetchStub = async (u, o) => { u = String(u);
      if (/rest\/v1\/prices\?on_conflict=symbol/.test(u)) { posts.push(JSON.parse(o.body)); return { ok: true, text: async () => '' }; }
      if (extra && extra.fetch) { const r = await extra.fetch(u); if (r) return r; }
      return { ok: true, json: async () => ({}), text: async () => '' }; };
    new Function('Deno', 'fetch', 'WebSocket', 'Date', strip(src))({ env: { get: (k) => ENV[k] }, serve: (h) => { handler = h; } }, fetchStub, extra && extra.WebSocket, (extra && extra.Date) || Date);
    return { call: () => handler(new Request('http://fn/?token=T')), posts }; };
  try {
    const SEED = (rows, okFlag) => async (u) => /rest\/v1\/prices\?select=symbol,spr_pts/.test(u) ? { ok: okFlag !== false, json: async () => rows } : null;
    const SNAP = (get) => async (u) => /api\.polygon\.io\/v2\/snapshot/.test(u) ? { ok: true, json: async () => ({ tickers: get() }) } : null;
    const both = (...fs) => async (u) => { for (const f of fs) { const r = await f(u); if (r) return r; } return null; };
    const shape = (rows, keys) => rows.every((r) => Object.keys(r).sort().join() === keys);
    // fx-prices ① 직전 스프레드(0.6)를 이어받은 콜드 스타트: 3초마다 스냅샷 0.6 → 3.0(튐) → 0.5 → 0.6 → 3.0(튐) · USDKRW 는 호가 없이 종가만
    { const quotes = [[1.0800, 1.08006], [1.0800, 1.0803], [1.0800, 1.08005], [1.0800, 1.08006], [1.0800, 1.0803]]; let i = 0;
      const fn = load(prices, { fetch: both(SEED([{ symbol: 'EURUSD', spr_pts: 0.6 }, { symbol: 'USDKRW', spr_pts: 4 }]), SNAP(() => [{ ticker: 'C:EURUSD', lastQuote: { b: quotes[i][0], a: quotes[i][1] } }, { ticker: 'C:USDKRW', day: { c: 1400.5 } }, { ticker: 'C:USDMXN', day: { c: 20.1 } }])) });
      const outs = [];
      for (i = 0; i < quotes.length; i++) { const r = await fn.call(); outs.push(await r.json()); }
      const all = fn.posts.flat(), eur = all.filter((r) => r.symbol === 'EURUSD'), krw = all.filter((r) => r.symbol === 'USDKRW'), mxn = all.filter((r) => r.symbol === 'USDMXN');
      ok('fx-prices 실행: 첫 스냅샷부터 쓴다 · 튀는 스냅샷(3.0)을 받은 순간에도 0.6 (옛 코드는 3.0 을 썼다)', eur.length === 5 && eur.every((r) => r.spr_pts === 0.6) && eur[0].mid > 1.08, eur.map((r) => r.spr_pts));
      ok('fx-prices 실행: 호가 없는 종목은 가격만 갱신하고 알고 있는 스프레드(4)를 유지 · 본 적 없는 종목은 예전처럼 0', krw.length === 5 && krw.every((r) => r.spr_pts === 4 && r.mid === 1400.5) && mxn.every((r) => r.spr_pts === 0), [krw[0], mxn[0]]);
      ok('fx-prices 실행: 쓰는 줄 모양은 예전 그대로 (mid · spr_pts · symbol) · 스냅샷마다 올리기 1번', shape(all, 'mid,spr_pts,symbol') && fn.posts.length === 5 && outs.every((o) => o.ok && o.wrote === 3 && o.warming === 0), [fn.posts.length, outs[0]]); }
    // fx-prices ② 직전 스프레드를 못 읽은 콜드 스타트: 표본 3건이 될 때까지 그 종목을 쓰지 않는다
    { const quotes = [[1.0800, 1.08006], [1.0800, 1.0803], [1.0800, 1.08005], [1.0800, 1.08006]]; let i = 0;
      const fn = load(prices, { fetch: both(SEED([], false), SNAP(() => [{ ticker: 'C:EURUSD', lastQuote: { b: quotes[i][0], a: quotes[i][1] } }])) });
      const outs = []; for (i = 0; i < quotes.length; i++) { const r = await fn.call(); outs.push(await r.json()); }
      const all = fn.posts.flat();
      ok('fx-prices 실행: 직전 값도 못 읽었으면 처음 두 번은 쓰지 않고(오류 아님 · warming 1) 세 번째부터 중앙값 0.6', all.length === 2 && all.every((r) => r.spr_pts === 0.6) && outs[0].ok && outs[0].wrote === 0 && outs[0].warming === 1 && outs[2].wrote === 1 && shape(all, 'mid,spr_pts,symbol'), [outs.map((o) => [o.ok, o.wrote, o.warming]), all]); }
    // fx-stream ① 직전 스프레드(0.6)를 이어받음: 쓰기는 종목당 1초에 한 번 · 표본은 전부
    const streamRun = async (seedRows, seedOk, script) => { let now = 1000, sock = null; const FakeDate = { now: () => now };
      class WS { constructor() { sock = this; this.sent = []; } send(m) { this.sent.push(m); } close() {} }
      const fn = load(stream, { WebSocket: WS, Date: FakeDate, fetch: SEED(seedRows, seedOk) });
      const p = fn.call(); await new Promise((z) => setTimeout(z, 10));
      sock.onopen(); sock.onmessage({ data: JSON.stringify([{ ev: 'status', status: 'auth_success' }]) });
      // 호가 사이에 한 박자 쉰다 — 2026-12-08 부터 앞 쓰기가 끝나야 같은 종목을 다시 쓴다(tests/fx-stream-backpressure.test.js). 실제로도 호가는 동시에 오지 않는다.
      for (const [t, sprPips] of script) { now = t; sock.onmessage({ data: JSON.stringify([{ ev: 'C', p: 'EUR/USD', b: 1.08, a: +(1.08 + sprPips * 0.0001).toFixed(6) }]) }); await new Promise((z) => setTimeout(z, 0)); }
      await new Promise((z) => setTimeout(z, 10)); now = 58_500; /* 놓는 시각(:59.0) 직전 — 닫히면 다시 붙지 않고 끝난다 (tests/fx-stream-hold.test.js) */ sock.onclose(); const out = await (await p).json();
      return { rows: fn.posts.flat(), sent: sock.sent, out }; };
    { const r = await streamRun([{ symbol: 'EURUSD', spr_pts: 0.6 }], true, [[1000, 3.0], [1100, 0.5], [1200, 0.6], [2100, 0.5], [3200, 3.0]]);
      ok('fx-stream 실행: 인증 뒤 구독 · 쓰기 3번 (1초 제한 그대로)', r.sent.length === 2 && /subscribe/.test(r.sent[1]) && r.rows.length === 3 && r.out.ok, [r.sent.length, r.rows.length, r.out]);
      ok('fx-stream 실행: **첫 호가가 튀는 호가(3.0)여도** 0.6 · 튀는 호가를 쓰는 순간(3번째)에도 0.6 (옛 코드는 3.0 을 썼다)', r.rows.every((x) => x.spr_pts === 0.6), r.rows.map((x) => x.spr_pts));
      ok('fx-stream 실행: 쓰는 줄 모양은 예전 그대로 · 건너뛴 호가의 고저는 다음 쓰기에 실린다 (워터마크)', shape(r.rows, 'mid,spr_pts,symbol,tick_hi,tick_lo') && r.rows[1].tick_hi > r.rows[1].mid, r.rows[1]); }
    // fx-stream ② 직전 스프레드를 못 읽음: 표본 3건이 되는 호가부터 쓴다 (그 전 호가의 고저는 버리지 않는다)
    { const r = await streamRun([], false, [[1000, 0.6], [1100, 3.0], [1200, 0.5], [2300, 0.6]]);
      ok('fx-stream 실행: 직전 값도 못 읽었으면 3번째 호가부터 쓴다 — 첫 쓰기 0.6 · 그 전 호가의 고저 포함', r.rows.length === 2 && r.rows[0].spr_pts === 0.6 && r.rows[1].spr_pts === 0.6 && r.rows[0].tick_hi > r.rows[0].mid && shape(r.rows, 'mid,spr_pts,symbol,tick_hi,tick_lo'), r.rows); }
  } catch (e) { fail++; console.log('  ❌ 함수 통째 실행 오류  ↳ ' + String(e && e.stack || e).slice(0, 400)); }
  process.emitWarning = prevWarn;
})().then(() => {
  console.log(`\n${fail ? '🔴' : '🟢'} fx-spread-smooth: ${pass} pass / ${fail} fail`);
  process.exit(fail ? 1 : 0);
});
