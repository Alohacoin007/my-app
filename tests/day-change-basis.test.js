#!/usr/bin/env node
// 변동 % 기준 통일 (2026-12-26 사장님 "앱도 맞춰줘") — 표시 전용 · 돈 0.
//
// 무슨 일이었나: 터미널 로그인 화면은 전일 종가 대비, 모바일 앱은 당일 시가 대비라 같은 종목이 +0.15% 와 −0.84% 로 달리 보였다.
// 불변식: **두 화면의 변동 % = 현재가 ÷ 전일 종가 − 1.** FX 일요일 밤 짧은 봉은 월요일에 합친다 · 24시간 도는 크립토는 합치지 않는다.
// 같은 일봉을 두 파일의 실제 함수에 넣어 같은 전일 종가가 나오는지 본다.
'use strict';
const fs = require('fs'), path = require('path'), REPO = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + x : ''}`); };
const app = fs.readFileSync(path.join(REPO, 'fx-app.html'), 'utf8'), login = fs.readFileSync(path.join(REPO, 'assets/login-quotes.js'), 'utf8');
const grab = (src, name) => { const i = src.search(new RegExp('(async )?function ' + name + '\\(')); if (i < 0) return ''; let d = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && !--d) return src.slice(i, k + 1); } return ''; };
const load = (src, name) => { try { return new Function(grab(src, name) + '\nreturn ' + name + ';')(); } catch (_) { return null; } };
const prevOf = load(app, 'prevCloseOf'), fold = load(login, 'fold');
const D = (d, o, h, l, c) => ({ t: Date.UTC(2026, 11, d), o, h, l, c });
const STOCK = [D(22, 151.1, 152.6, 146.95, 150.35), D(23, 153.94, 159.9, 152.01, 154.91), D(24, 156.47, 157.2, 154.9, 155.15)];      // SPACEX 실제 일봉
const MON = [D(17, 1, 2, .5, 1.1), D(18, 1.1, 1.2, 1, 1.15), D(20, 1.15, 1.17, 1.14, 1.16), D(21, 1.16, 1.18, 1.15, 1.17)], SUN = MON.slice(0, 3);
ok('앱에 전일 종가 함수가 있다', !!prevOf); ok('로그인 화면의 일봉 함수를 꺼냈다', !!fold);
if (prevOf && fold) {
  ok('주식: 전일 종가 154.91 → 155.15 는 +0.15% (예전엔 시가 156.47 대비 −0.84%)', prevOf(STOCK, false) === 154.91 && ((155.15 / prevOf(STOCK, false) - 1) * 100).toFixed(2) === '0.15', prevOf(STOCK, false));
  ok('FX 월요일: 전일 = 금요일 종가 (일요일 두 시간짜리 봉이 아니다)', prevOf(MON, true) === 1.15, prevOf(MON, true));
  ok('FX 일요일 밤: 전일 = 금요일 종가', prevOf(SUN, true) === 1.15, prevOf(SUN, true));
  ok('크립토: 일요일도 하루 — 월요일의 전일 = 일요일 종가', prevOf(MON, false) === 1.16, prevOf(MON, false));
  ok('봉이 모자라거나 비면 값을 지어내지 않는다', prevOf([], true) === null && prevOf([STOCK[0]], false) === null && prevOf([D(23, 1, 1, 1, NaN), STOCK[2]], false) === null);
  for (const [n, rows, fx] of [['주식', STOCK, false], ['FX 월요일', MON, true], ['FX 일요일', SUN, true]]) ok(`앱 = 로그인 화면 (${n})`, prevOf(rows, fx) === fold(rows, fx).prev, prevOf(rows, fx) + ' vs ' + fold(rows, fx).prev);
}
ok('홈 첫 화면에는 변동 % 가 없다 (2026-12-26 시안 C) — 다시 넣으면 로그인 화면과 같은 fold 를 써야 한다', ((h) => !/전일 종가|day high|>Change</i.test(h) || grab(h, 'fold').replace(/\s+/g, ' ') === grab(login, 'fold').replace(/\s+/g, ' '))(fs.readFileSync(path.join(REPO, 'fx.html'), 'utf8')));
ok('앱에 당일 시가 기준이 남아 있지 않다', !/dayOpen/i.test(app));
ok('앱의 변동 % 두 곳(종목 화면 · 종목 고르기)이 모두 전일 종가를 읽는다', (app.match(/\(S\.prevClose\[sym\]\|\|\{\}\)\.v/g) || []).length === 2);
// 받아 오는 길: 주식은 로그인 화면과 같은 서버 일봉 → 안 되면 앱의 기존 출처
(async () => {
  const run = async (cls, edgeOk) => { const S = { prevClose: {} }, urls = [], calls = [];
    const f = new Function('S', 'clsOf', 'fetch', 'fetchCandles', 'render', 'STOCK_FN_URL', grab(app, 'prevCloseOf') + '\n' + grab(app, 'pullPrevClose') + '\nreturn pullPrevClose;')(S, () => cls,
      async (u) => { urls.push(String(u)); return { json: async () => edgeOk ? { ok: true, candles: STOCK } : { ok: false } }; }, async (...a) => { calls.push(a); return cls === 'FX' ? MON : STOCK; }, () => {}, 'https://x/stock-prices');
    await f('AAA'); return { v: S.prevClose.AAA.v, urls, calls }; };
  try {
    const a = await run('STOCK', true), b = await run('STOCK', false), c = await run('FX', true), d = await run('CRYPTO', true);
    ok('주식 = 서버 일봉(stock-prices)', a.v === 154.91 && a.urls.length === 1 && /stock-prices\?candles=AAA&tf=D1/.test(a.urls[0]) && a.calls.length === 0, JSON.stringify(a));
    ok('주식: 서버가 못 주면 기존 출처로', b.v === 154.91 && b.calls.length === 1, JSON.stringify(b));
    ok('FX · 크립토 = 기존 출처 · 크립토만 일요일을 합치지 않는다', c.v === 1.15 && c.urls.length === 0 && d.v === 154.91 && d.urls.length === 0, JSON.stringify([c, d]));
  } catch (e) { ok('받아 오는 길', false, String(e.message)); }
  console.log(`\n${fail ? '🔴' : '🟢'} day-change-basis — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
})();
