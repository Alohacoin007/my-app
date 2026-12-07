#!/usr/bin/env node
// REGRESSION (webtrade) — 원클릭 패널의 틱 색 장치는 **없다** (2026-12-07 사장님 시안 승인 "B안 + 색 2로 진행해").
//
// 역사: v1 = 틱마다 숫자 색을 160ms 깜빡임 → v2(2026-07-13) = 패널 전체가 마지막 틱을 따라 파랑/빨강(MT5 방향 스킨).
// v2 는 내릴 때 BUY 칸까지 빨갛게 보여 사장님이 "색깔도 좀 이상해"라고 했다 → 색 2: SELL 항상 빨강 · BUY 항상 파랑.
// 그래서 이제 지키는 것은 "장치가 하나도 없다"이다 — 되살아나면 두 색 규칙이 겹친다.
//   [1] 패널을 칠하는 CSS(.obox.tick-up/down)도, 칠하는 코드(paint · oboxEl)도 없다
//   [2] v1 숫자 깜빡임도 없다
//   [3] 가격 구독은 그대로 하나(화면 숫자 갱신) — 틱 비교용 상태를 따로 두지 않는다
//   [4] Market Watch 표의 틱 색(다른 기능)은 그대로
// 고정 색·크기 계약: tests/webtrade-oneclick-size.test.js
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'webtrade.html'), 'utf8');
let fail = 0;
const bad = (m) => { console.error('🔴 ' + m); fail++; };

if (/\.obox\.tick-(up|down)/.test(src)) bad('[1] 방향 스킨 CSS(.obox.tick-up/down)가 되살아났다');
if (/const paint=\(el,dir\)|paint\(oboxEl|oboxEl/.test(src)) bad('[1] 패널을 칠하는 코드(paint · oboxEl)가 되살아났다');
if (/\.oc-price\.tick-up \.bf|\.oc-price\.tick-down \.bf|const flash=\(el,dir\)|flash\(sellPx|flash\(buyPx/.test(src)) bad('[2] v1 숫자 깜빡임이 되살아났다');
const ob = (src.match(/function OrderBox\(\{ symbol \}\)\{[\s\S]*?\n\}\n/) || [''])[0];
if (!ob) bad('OrderBox 를 찾지 못했다');
if (ob && (ob.match(/priceStore\.subscribe\(/g) || []).length !== 1) bad('[3] OrderBox 의 가격 구독은 정확히 하나여야 한다');
if (ob && /prevBid/.test(ob)) bad('[3] 틱 비교용 상태(prevBid)가 남아 있다');
if (ob && !/const sellCls = 'oc-sell';/.test(ob) || ob && !/const buyCls  = 'oc-buy';/.test(ob)) bad('SELL/BUY 칸은 고정 클래스(oc-sell · oc-buy)를 쓴다');
if (!/\.mwt td\.tick-up,\.mwt td\.text-up\{color:#00ff00 !important/.test(src) || !/\.mwt td\.tick-down,\.mwt td\.text-down\{color:#ff3b30 !important/.test(src)) bad('[4] Market Watch 표의 틱 색이 사라졌다');

if (fail) { console.error(`\n🔴 FAIL — ${fail} one-click colour problem(s).`); process.exit(1); }
console.log('🟢 PASS: 원클릭 패널에 틱 색 장치 없음 (SELL 빨강 · BUY 파랑 고정) — 방향 스킨 · 숫자 깜빡임 0, 가격 구독 1개, Market Watch 틱 색 유지.');
