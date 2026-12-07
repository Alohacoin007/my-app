#!/usr/bin/env node
// 2027년 미국 증시 휴장일·조기폐장일 (2026-12-07 사장님 "2번 빼고 전부 실행해" — 마무리 목록 7번).
//
// 무슨 문제인가: 주식 세션 관문(서버 fx_market_open)과 화면 사본 3곳의 휴일 목록이 2027-01-01 에서 끝난다.
//   그대로 두면 2027-01-18(MLK)부터 **장은 닫혔는데 우리는 열려 있다** — 전날 종가에 멈춘 가격으로 주문이 체결된다
//   = 세션 관문이 막으려던 정지가 차익거래. (반대로 조기폐장일 13:00~16:00 ET 세 시간도 같은 구멍.)
// 불변식(그대로): **주식은 뉴욕 정규장이 열려 있을 때만 거래된다** — 휴장일 닫힘 · 조기폐장일은 13:00 ET 까지.
// 출처: NYSE 공식 "Holidays & Trading Hours" (2026·2027·2028 일정 · ICE 보도자료와 일치).
//   2027 휴장 10일: 1/1 · 1/18 · 2/15 · 3/26(성금요일) · 5/31 · 6/18(준틴스 관측) · 7/5(독립기념일 관측) · 9/6 · 11/25 · 12/24(성탄절 관측)
//   2027 조기폐장 1일: 11/26 (추수감사절 다음날 · 13:00 ET). 12/24 는 금요일 관측 휴장이라 조기폐장이 아니다.
// 쓰는 곳 4곳이 같은 목록이어야 한다: 서버 SQL(us_holidays_2027.sql · 사장님 실행) · webtrade · trading · terminal.
// 규칙 기반 달력(tests/nyse-calendar.js — 날짜를 적지 않고 NYSE 규정으로 계산)과도 2027년 평일 전부 대조한다.
'use strict';
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '..');
const R = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const NYSE_2027 = ['2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'];
const NYSE_2027_HALF = ['2027-11-26'];
const NYSE_2026 = ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25'];
const NYSE_2026_HALF = ['2026-11-27', '2026-12-24'];
const WANT_H = NYSE_2026.concat(NYSE_2027).sort(), WANT_HALF = NYSE_2026_HALF.concat(NYSE_2027_HALF).sort();
const dates = (s) => (s.match(/20\d\d-\d\d-\d\d/g) || []).sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── 1) 화면 사본 3곳 ──
for (const [f, hRe, halfRe] of [
  ['webtrade.html', /const US_MARKET_HOLIDAYS = new Set\(\[([\s\S]*?)\]\);/, /const US_HALF_DAYS = new Set\(\[([\s\S]*?)\]\);/],
  ['trading.html', /const TR_US_HOLIDAYS=new Set\(\[([\s\S]*?)\]\);/, /const TR_US_HALF_DAYS=new Set\(\[([\s\S]*?)\]\);/],
  ['terminal.html', /const FX_US_HOLIDAYS=new Set\(\[([\s\S]*?)\]\);/, /const FX_US_HALF_DAYS=new Set\(\[([\s\S]*?)\]\);/]]) {
  const s = R(f), h = dates((s.match(hRe) || [, ''])[1]), half = dates((s.match(halfRe) || [, ''])[1]);
  ok(`${f}: 휴장일 = NYSE 2026 + 2027 (20일)`, same(h, WANT_H), h.filter((d) => !WANT_H.includes(d)).concat(WANT_H.filter((d) => !h.includes(d)).map((d) => '빠짐 ' + d)));
  ok(`${f}: 조기폐장일 = 2026-11-27 · 2026-12-24 · 2027-11-26`, same(half, WANT_HALF), half);
}

// ── 2) 서버 SQL (사장님 실행용 새 파일 + 저장소의 원본 정의) ──
const fnDates = (sql, name) => dates((sql.match(new RegExp('create or replace function public\\.' + name + '\\(p_day date\\)[\\s\\S]*?\\$\\$;')) || [''])[0]);
let newSql = ''; try { newSql = R('supabase/sql/us_holidays_2027.sql'); } catch (e) {}
ok('us_holidays_2027.sql 이 있다 (사장님 실행용 · 두 함수만 다시 만든다)', /create or replace function public\.fx_is_us_holiday\(p_day date\)/.test(newSql) && /create or replace function public\.fx_is_us_half_day\(p_day date\)/.test(newSql) && !/create or replace function public\.fx_open\(/.test(newSql) && !/create or replace function public\.fx_market_open\(/.test(newSql));
ok('us_holidays_2027.sql: 휴장일 20일 · 조기폐장 3일', same(fnDates(newSql, 'fx_is_us_holiday'), WANT_H) && same(fnDates(newSql, 'fx_is_us_half_day'), WANT_HALF), [fnDates(newSql, 'fx_is_us_holiday').length, fnDates(newSql, 'fx_is_us_half_day')]);
ok('us_holidays_2027.sql: 함수 모양(인자 · 반환 · immutable)은 원본과 같다 — 부르는 쪽(fx_market_open)을 건드리지 않는다', (newSql.match(/returns boolean language sql immutable as \$\$/g) || []).length === 2);
const orig = R('supabase/sql/fx_open_session.sql');
ok('저장소 원본(fx_open_session.sql)의 목록도 같다 — 두 파일이 다른 달력을 말하지 않는다', same(fnDates(orig, 'fx_is_us_holiday'), WANT_H) && same(fnDates(orig, 'fx_is_us_half_day'), WANT_HALF), [fnDates(orig, 'fx_is_us_holiday').length, fnDates(orig, 'fx_is_us_half_day')]);

// ── 3) 규칙 기반 달력과 2027년 전체 대조 ──
const cal = require('./nyse-calendar');
{ const closedWeekdays = [], halfDays = [];
  for (let d = new Date(Date.UTC(2027, 0, 1)); d.getUTCFullYear() === 2027; d = new Date(d.getTime() + 86400000)) {
    const dow = d.getUTCDay(); if (dow === 0 || dow === 6) continue; const ymd = d.toISOString().slice(0, 10);
    const noon = cal.nyseSession(new Date(ymd + 'T16:30:00Z')), late = cal.nyseSession(new Date(ymd + 'T19:30:00Z'));   // 11:30 ET(EST) · 14:30 ET — 서머타임이어도 둘 다 정규장 안
    if (!noon.open) closedWeekdays.push(ymd); else if (!late.open) halfDays.push(ymd); }
  ok('규칙 기반 달력(NYSE 규정으로 계산)의 2027년 평일 휴장일 = 공식 목록 10일', same(closedWeekdays, NYSE_2027), closedWeekdays);
  ok('규칙 기반 달력의 2027년 조기폐장일 = 11/26 하루', same(halfDays, NYSE_2027_HALF), halfDays); }

// ── 4) 실제 화면 함수로: 2027 휴장일에 주식이 닫혀 있다 (지금 구멍의 재현) ──
{ const wt = R('webtrade.html'); const a = wt.indexOf('/* ══ SESSION-CALENDAR'), b = wt.indexOf('/* ══ /SESSION-CALENDAR ══ */');
  let marketOpen = null; try { marketOpen = new Function('catOf', wt.slice(a, b) + '\nreturn marketOpen;')((sym) => sym === 'AAPL' ? 'Stocks' : 'Forex'); } catch (e) { ok('webtrade 세션 블록 실행', false, String(e.message).slice(0, 160)); }
  if (marketOpen) {
    const stock = (iso) => marketOpen('AAPL', new Date(iso));
    ok('2027-01-18(MLK · 월) 11:00 ET — 주식 닫힘', stock('2027-01-18T16:00:00Z') === false);
    ok('2027-03-26(성금요일) · 07-05(독립기념일 관측) · 12-24(성탄절 관측) — 주식 닫힘', [stock('2027-03-26T15:00:00Z'), stock('2027-07-05T15:00:00Z'), stock('2027-12-24T16:00:00Z')].every((v) => v === false));
    ok('2027-11-26(추수감사절 다음날): 12:30 ET 열림 · 13:30 ET 닫힘', stock('2027-11-26T17:30:00Z') === true && stock('2027-11-26T18:30:00Z') === false);
    ok('평일은 그대로 열린다: 2027-01-19(화) 11:00 ET · 2027-12-23(목) 11:00 ET', stock('2027-01-19T16:00:00Z') === true && stock('2027-12-23T16:00:00Z') === true);
    ok('2026 은 그대로: 12-25 닫힘 · 12-24 13:30 ET 닫힘 · 12-23 열림', stock('2026-12-25T16:00:00Z') === false && stock('2026-12-24T18:30:00Z') === false && stock('2026-12-23T16:00:00Z') === true); } }

console.log(`\n${fail ? '🔴' : '🟢'} us-holidays-2027: ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
