#!/usr/bin/env node
// 주식 차트 실봉 (2026-12-19 사장님 "fx 웹트레이더 주식 챠트가 이상하게 움직일때가 있어" → "진행해").
// 원인: 웹트레이더 주식 과거 봉이 합성(가짜)이었다 — 장 닫힌 밤·주말에도 봉이 움직이고 실제 하루 흐름과 달랐다
//       (AAPL M15 400봉 중 296봉이 장 밖 시간, 그중 268봉이 움직임 · 금요일 실제 327→338 인데 합성은 336~338).
// 계약 (stock-prices Edge 의 ?candles= 갈래 — 실제 파일을 Node 에서 가짜 Deno·가짜 fetch 로 통째로 돌린다):
//   · 과거 봉 = Yahoo 정규장 실봉(includePrePost=false). 현재 봉은 그대로 실시간 피드(Finnhub WS) — 이 갈래는 과거만 준다.
//   · 크론 토큰 없이 부를 수 있다(읽기 전용 시세) → CRON 관문보다 앞. 대신: 우리 종목 목록에 있는 것만 · DB 쓰기 0 · Finnhub 키 안 씀.
//   · 봉 시각은 차트의 칸(TF 초)에 맞춘다 — 클라 라이브 봉(floor(now/TF)*TF)과 이음새가 맞게. H1 은 30분봉 2개를 합친다.
//   · 빈 값(null) 봉은 버린다 · 같은 칸 중복은 합친다(O 처음 · H 최대 · L 최소 · C 마지막) · 시각은 오름차순.
//   · 같은 요청은 잠깐 기억한다(Yahoo 를 손님 수만큼 두드리지 않게) · Yahoo 실패 = 502 (클라는 합성으로 폴백).
'use strict';
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const SRC = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/stock-prices/index.ts'), 'utf8');

// ── 정적: 갈래 위치·관문 ──
const iC = SRC.indexOf('url.searchParams.get("candles")'), iG = SRC.indexOf('CRON_SECRET not configured');
ok('?candles= 갈래가 있다', iC > 0);
ok('갈래가 CRON 관문보다 앞 (손님 브라우저가 토큰 없이 부른다)', iC > 0 && iG > 0 && iC < iG);
const branch = iC > 0 ? SRC.slice(iC, iG) : '';
ok('갈래 안에서 DB 를 쓰지 않는다 (rest/v1 · SUPABASE 키 없음)', branch && !/rest\/v1|SUPABASE_/.test(branch));
ok('갈래 안에서 Finnhub 키를 쓰지 않는다 (무료 한도 60/분 보호)', branch && !/FINNHUB_KEY|finnhub\.io/.test(branch));

// ── 행위: 파일을 통째로 실행 ──
const strip = require('node:module').stripTypeScriptTypes;
if (typeof strip !== 'function') { console.log('  ⏭️  통째 실행 생략 (이 Node 에 stripTypeScriptTypes 없음)'); finish(); return; }

const D = 86400, OPEN = 14 * 3600 + 30 * 60;                    // 14:30 UTC = 09:30 ET (겨울)
const DAY0 = Math.floor(Date.UTC(2026, 11, 14) / 1000);         // 월요일
function yahoo(interval, days) {   // Yahoo v8 chart 모양 그대로 (정규장 09:30~16:00 ET)
  const step = { '1m': 60, '5m': 300, '15m': 900, '30m': 1800, '60m': 3600, '1d': D, '1wk': 7 * D }[interval];
  const ts = [], o = [], h = [], l = [], c = [];
  let px = 300;
  for (let d = 0; d < days; d++) {
    const base = DAY0 + d * D;
    const slots = step >= D ? [base + 14 * 3600 + 30 * 60] : Array.from({ length: Math.ceil(6.5 * 3600 / step) }, (_, k) => base + OPEN + k * step);
    for (const t of slots) { const op = px; px = +(px + Math.sin(t) * 0.8).toFixed(2);
      ts.push(t); o.push(op); h.push(Math.max(op, px) + 0.3); l.push(Math.min(op, px) - 0.3); c.push(px); }
  }
  return { chart: { result: [{ meta: { symbol: 'AAPL' }, timestamp: ts, indicators: { quote: [{ open: o, high: h, low: l, close: c, volume: ts.map(() => 1000) }] } }], error: null } };
}
function load(yahooFn) {
  const st = { urls: [] };
  let handler = null;
  const Deno = { env: { get: (k) => ({ CRON_SECRET: 's3cret', FINNHUB_KEY: 'fk', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'srk' })[k] }, serve: (h) => { handler = h; } };
  const fetch_ = async (u, init) => { u = String(u); st.urls.push(u);
    if (/query1\.finance\.yahoo\.com/.test(u)) return yahooFn(u, init);
    throw new Error('unexpected fetch ' + u); };
  const js = strip(SRC, { mode: 'strip' });
  new Function('Deno', 'fetch', 'console', js)(Deno, fetch_, { log() {}, error() {} });
  return { handler, st };
}
const okJson = (body) => ({ ok: true, status: 200, json: async () => body });
const q = (s) => new Request('https://x.supabase.co/functions/v1/stock-prices' + s);
const param = (u, k) => new URL(u).searchParams.get(k);

(async () => {
  let f = load((u) => okJson(yahoo(param(u, 'interval'), param(u, 'interval') === '1d' ? 300 : 20)));
  let r = await f.handler(q('?candles=AAPL&tf=M15&n=500')), j = await r.json();
  const y = f.st.urls[0] || '';
  ok('M15 → Yahoo 15m · 60d · 정규장만(includePrePost=false) · 토큰 없이 200', r.status === 200 && j.ok === true && param(y, 'interval') === '15m' && param(y, 'range') === '60d' && param(y, 'includePrePost') === 'false', r.status + ' ' + y);
  ok('봉 모양 {t(ms),o,h,l,c} · 오름차순 · 전부 정규장 시간 안', Array.isArray(j.candles) && j.candles.length > 160 &&
    j.candles.every((b, i) => b.t % 1000 === 0 && b.h >= Math.max(b.o, b.c) && b.l <= Math.min(b.o, b.c) && (i === 0 || b.t > j.candles[i - 1].t)) &&
    j.candles.every((b) => { const s = (b.t / 1000) % D; return s >= OPEN && s < OPEN + 6.5 * 3600; }), JSON.stringify((j.candles || [])[0]));
  ok('n 개로 자른다 (최근 것 남김)', j.candles.length === Math.min(500, 20 * 26));

  r = await f.handler(q('?candles=AAPL&tf=H1')); j = await r.json();
  const yH = f.st.urls[f.st.urls.length - 1];
  const first = j.candles && j.candles[0];
  // 첫날 14:30 30분봉 → 14:00 칸(홀로), 15:00·15:30 → 15:00 칸 … 정각에 맞춘다 (클라 라이브 봉 floor 와 이음새 일치)
  const raw = yahoo('30m', 20).chart.result[0].indicators.quote[0];
  ok('H1 = 30분봉 2개를 정각 칸으로 합친다 (O 처음 · H 최대 · L 최소 · C 마지막)', param(yH, 'interval') === '30m' && first && first.t === (DAY0 + 14 * 3600) * 1000 &&
    first.o === raw.open[0] && first.c === raw.close[0] && j.candles[1].t === (DAY0 + 15 * 3600) * 1000 && j.candles[1].o === raw.open[1] && j.candles[1].c === raw.close[2] &&
    j.candles[1].h === Math.max(raw.high[1], raw.high[2]) && j.candles[1].l === Math.min(raw.low[1], raw.low[2]), JSON.stringify(j.candles && j.candles.slice(0, 2)));
  ok('모든 봉 시각이 TF 칸(3600초)의 배수', j.candles.every((b) => (b.t / 1000) % 3600 === 0));

  r = await f.handler(q('?candles=AAPL&tf=D1')); j = await r.json();
  ok('D1 → 1d · 10y · 시각은 UTC 자정 칸', param(f.st.urls[f.st.urls.length - 1], 'interval') === '1d' && param(f.st.urls[f.st.urls.length - 1], 'range') === '10y' && j.candles.every((b) => (b.t / 1000) % D === 0));
  ok('M1 → 1m · 5d', (await (await f.handler(q('?candles=AAPL&tf=M1'))).json()).ok && param(f.st.urls[f.st.urls.length - 1], 'interval') === '1m' && param(f.st.urls[f.st.urls.length - 1], 'range') === '5d');

  // 빈 값·중복 (Yahoo 는 장중 빈 칸을 null 로, 일봉 끝을 오늘 시각으로 한 번 더 준다)
  f = load(() => { const b = yahoo('1d', 200); const r0 = b.chart.result[0], qq = r0.indicators.quote[0];
    qq.close[5] = null; qq.open[6] = null;
    r0.timestamp.push(r0.timestamp[r0.timestamp.length - 1] + 3 * 3600); ['open', 'high', 'low', 'close'].forEach((k) => qq[k].push(qq[k][qq[k].length - 1] + (k === 'high' ? 1 : 0)));
    return okJson(b); });
  r = await f.handler(q('?candles=AAPL&tf=D1')); j = await r.json();
  ok('null 봉은 버리고 같은 날 중복은 하나로 합친다 (H 는 최대)', j.candles.length === 198 && j.candles[j.candles.length - 1].h === yahoo('1d', 200).chart.result[0].indicators.quote[0].high[199] + 1, j.candles.length);

  // 종목 가드 · 티커 매핑 · 실패 · 캐시
  f = load((u) => okJson(yahoo('15m', 20)));
  r = await f.handler(q('?candles=EVIL&tf=M15'));
  ok('목록에 없는 종목 → 400 · Yahoo 호출 0', r.status === 400 && f.st.urls.length === 0, r.status);
  r = await f.handler(q('?candles=SPACEX&tf=M15'));
  ok('SPACEX 는 실제 티커 SPCX 로 받는다', r.status === 200 && /\/chart\/SPCX\?/.test(f.st.urls[0] || ''), f.st.urls[0]);
  const n0 = f.st.urls.length; await f.handler(q('?candles=SPACEX&tf=M15'));
  ok('같은 요청은 잠깐 기억 → Yahoo 다시 안 부른다', f.st.urls.length === n0);
  f = load(() => ({ ok: false, status: 429, json: async () => ({}) }));
  r = await f.handler(q('?candles=AAPL&tf=M15')); j = await r.json();
  ok('Yahoo 실패 → 502 ok:false (클라는 합성으로 폴백)', r.status === 502 && j.ok === false);
  f = load(() => okJson({ chart: { result: null, error: { code: 'Not Found' } } }));
  r = await f.handler(q('?candles=AAPL&tf=M15'));
  ok('빈 결과 → 502', r.status === 502);
  // 크론 경로는 그대로 관문 뒤
  r = await f.handler(q('?symbol=AAPL'));
  ok('크론 경로(시세 쓰기)는 여전히 토큰 필요 → 401', r.status === 401);
  finish();
})().catch((e) => { ok('실행 중 예외 없음', false, e.stack); finish(); });

function finish() {
  if (fail) { console.error(`\n🔴 FAIL — 주식 실봉 ${fail}건 (통과 ${pass})`); process.exit(1); }
  console.log(`\n🟢 PASS — 주식 실봉 ${pass}건: Yahoo 정규장 과거 봉 · TF 칸 정렬 · 종목 가드 · 캐시 · 실패 시 502(합성 폴백)`);
}
