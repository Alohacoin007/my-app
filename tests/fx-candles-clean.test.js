#!/usr/bin/env node
// FX 차트 과거 봉이 깨끗한가 — fx-prices Edge 의 ?candles= 갈래 (2026-12-25 사장님 "시세차트 건강한지 확인해봐")
// ① 칸 맞춤: Polygon 은 분 단위 묶음을 `from` 시각부터 센다. from = "지금 − N" 이면 M15 봉이 :02·:17·:32 에 시작하고(운영 실측:
//    M5·M15·M30 전 봉이 칸 밖) 새로고침한 분마다 봉 모양이 달라진다. 계약: 어느 분에 불러도 봉 시각 % TF = 0.
// ② 불량 꼬리: 은행 한 곳의 엉뚱한 호가가 고가/저가로 남는다(AUDUSD 0.70 → 저가 0.658). 계약: 그 꼬리만 몸통 끝으로 자른다.
//    진짜 급변(종가가 따라갔거나 주변도 크게 흔들린 날)은 한 글자도 바꾸지 않는다. 시가·종가는 언제나 그대로.
// 파일을 통째로 Node 에서 가짜 Deno·가짜 Polygon 으로 돌린다. 네트워크 0 · 돈 0.
'use strict';
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const finish = () => { console.log(`\n${fail ? '🔴' : '🟢'} fx-candles-clean — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };
const SRC = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/fx-prices/index.ts'), 'utf8');
const strip = require('node:module').stripTypeScriptTypes;
if (typeof strip !== 'function') { console.log('  ⏭️  통째 실행 생략 (이 Node 에 stripTypeScriptTypes 없음)'); finish(); }

function load(nowMs, rows) {
  let handler = null; const urls = [];
  const Deno = { env: { get: (k) => ({ POLYGON_KEY: 'pk', CRON_SECRET: 's' })[k] }, serve: (h) => { handler = h; } };
  const FakeDate = class extends Date { static now() { return nowMs; } };
  const fetch_ = async (u) => { u = String(u); urls.push(u);
    const m = u.match(/\/range\/(\d+)\/(\w+)\/(\d+)\/(\d+)\?/); if (!m) throw new Error('unexpected fetch ' + u);
    return { ok: true, status: 200, json: async () => ({ results: rows(+m[1] * ({ minute: 60e3, hour: 3600e3, day: 86400e3, week: 604800e3 })[m[2]], +m[3], +m[4], m[2]) }) }; };
  new Function('Deno', 'fetch', 'Date', 'console', strip(SRC, { mode: 'strip' }))(Deno, fetch_, FakeDate, { log() {}, error() {} });
  return { urls, get: async (qs) => (await handler(new Request('https://x.supabase.co/functions/v1/fx-prices' + qs))).json() };
}
(async () => {
  // 가짜 Polygon: 운영과 같이 분 단위 칸을 from 부터 센다 (시간·일 단위는 정각 — 운영 실측에서 H1·H4 는 맞았다)
  const flat = (step, from, to, span) => { const a = span === 'minute' ? from : Math.ceil(from / step) * step, out = []; let t = a + Math.floor((to - a) / step) * step;
    for (let i = 0; i < 400 && t >= a; i++, t -= step) out.push({ t, o: 1.1, h: 1.1002, l: 1.0998, c: 1.1, v: 5 }); return out; };
  const T = { M1: 60, M5: 300, M15: 900, M30: 1800, H1: 3600, H4: 14400 };
  for (const [tf, sec] of Object.entries(T)) {
    const off = [];
    for (const at of ['2026-12-23T10:16:23.417Z', '2026-12-23T10:17:59.001Z', '2026-12-23T23:59:01.500Z']) {
      const j = await load(Date.parse(at), flat).get(`?candles=EURUSD&tf=${tf}&n=200`);
      if (!j.ok || j.candles.length !== 200) off.push(at + ' 봉 ' + (j.candles || []).length);
      else if (j.candles.some((c) => c.t % (sec * 1000))) off.push(at + ' → ' + new Date(j.candles[199].t).toISOString().slice(11, 19));
    }
    ok(`① ${tf}: 어느 분에 불러도 모든 봉이 ${tf} 칸에서 시작한다`, !off.length, off.join(' | '));
  }
  // ② 값은 전부 운영 봉에서 가져왔다. around = 그 무렵 봉 하나의 평소 고저폭.
  const NOW = Date.parse('2026-12-23T10:00:00Z');
  const one = async (tf, around, prev, bar) => { const rows = (step, from, to) => { const out = [], end = Math.floor(to / step) * step;
      for (let i = 0; i < 300; i++) { const p = i > 150 ? prev : bar[3], x = i === 150 ? { o: bar[0], h: bar[1], l: bar[2], c: bar[3] } : { o: p, h: p * (1 + around / 2), l: p * (1 - around / 2), c: p }; out.push({ t: end - i * step, v: 1, ...x }); } return out; };
    const j = await load(NOW, rows).get(`?candles=EURUSD&tf=${tf}&n=300`); const c = j.candles[149]; return [c.o, c.h, c.l, c.c]; };
  const eq = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  const BAD = [
    ['AUDUSD M15 09-23 저가 0.65856', 'M15', .0008, .70256, [.7036, .7047, .65856, .7039], [.7036, .7047, .7036, .7039]],
    ['NZDUSD D1 2024-12-25 저가 0.42161', 'D1', .009, .5642, [.5643, .5659, .42161, .56496], [.5643, .5659, .5643, .56496]],
    ['EURGBP D1 2022-12-17 고가 0.9704', 'D1', .006, .8731, [.8732, .9704, .87035, .8718], [.8732, .8732, .87035, .8718]],
    ['USDCNH H1 2025-11-28 저가 6.67419', 'H1', .0008, 7.07226, [7.07217, 7.07924, 6.67419, 7.07076], [7.07217, 7.07924, 7.07076, 7.07076]],
  ];
  for (const [n, tf, a, prev, bar, want] of BAD) { const got = await one(tf, a, prev, bar); ok(`② 불량 꼬리만 자른다 — ${n} (시가·종가·반대쪽 꼬리는 그대로)`, eq(got, want), JSON.stringify(got)); }
  const REAL = [
    ['브렉시트 GBPUSD 2016-06-24', .0089, 1.4558, [1.45578, 1.4652, 1.32263, 1.36599]],
    ['파운드 급락 GBPUSD 2016-10-06', .0078, 1.2752, [1.27521, 1.27541, 1.19048, 1.23874]],
    ['프랑 쇼크 EURCHF 2015-01-15', .0021, 1.2009, [1.20087, 1.20099, .96503, .9935]],
    ['엔 급변 AUDJPY 2019-01-02', .0081, 76.865, [76.865, 76.954, 70.582, 74.305]],
    ['금 XAUUSD 2020-03-16', .0142, 1557.85, [1557.85, 1560.58, 1451.08, 1507.07]],
    ['은 폭락 XAGUSD 2026-01-30', .059, 117.6082, [117.6082, 118.4496, 49.4027, 85.1152]],
  ];
  for (const [n, a, prev, bar] of REAL) { const got = await one('D1', a, prev, bar); ok(`② 진짜 급변은 한 글자도 안 바꾼다 — ${n}`, eq(got, bar), JSON.stringify(got)); }
  finish();
})().catch((e) => { console.error('❌ fx-candles-clean crashed: ' + e.message); process.exit(1); });
