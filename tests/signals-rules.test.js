#!/usr/bin/env node
// Alpexa — Alpi 신호 엔진 규칙 v0 증명 (2026-11-30 사장님 "신호 엔진 진행해")
// 규칙 = supabase/functions/signal-engine/rules.js (서버 엔진과 이 테스트가 **같은 파일**을 쓴다 — 진실 한 곳).
//
//   판단: 마감된 일봉 20개 미만 → 신호 없음(Warming up)
//         종가 > 20일 평균 && 5일 전보다 오름 → BUY · 종가 < 20일 평균 && 5일 전보다 내림 → SELL · 그 외 WAIT
//   채점: 신호를 **기록한 시각 이후에 시작한** 첫 마감 일봉의 종가와 비교 (늦게 기록돼도 이미 본 움직임으로는 채점 불가)
//         BUY: 올랐으면 RIGHT · SELL: 내렸으면 RIGHT · 같으면 FLAT · WAIT 는 SKIP(채점 안 함)
//   마감 안 된 봉(오늘 진행 중)은 판단에도 채점에도 쓰지 않는다.
// 실행: node tests/signals-rules.test.js   (verify 게이트 자동 포함)
'use strict';
const path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + JSON.stringify(x) : ''}`); };

(async () => {
  let R;
  try { R = await import(path.join(__dirname, '..', 'supabase', 'functions', 'signal-engine', 'rules.js')); }
  catch (e) { ok('규칙 파일(signal-engine/rules.js)을 불러온다', false, e.message); console.log(`\n🔴 signals-rules — ${pass} pass, ${fail} fail`); process.exit(1); }

  const DAY = 86400e3, T0 = Date.UTC(2026, 9, 1);           // 2026-10-01 00:00 UTC
  // 크립토 모양 일봉: open = 그날 00:00 UTC, close = 다음날 00:00 UTC
  const bars = (closes, start = T0) => closes.map((c, i) => ({ open: start + i * DAY, close: start + (i + 1) * DAY, c }));
  const up = Array.from({ length: 25 }, (_, i) => 100 + i);              // 꾸준히 오름
  const down = Array.from({ length: 25 }, (_, i) => 200 - i);            // 꾸준히 내림
  const flat = Array.from({ length: 25 }, () => 100);                     // 제자리 (종가 = 평균)

  // ── 판단 ──
  ok('일봉 19개 = 신호 없음 (Warming up)', R.decide(up.slice(0, 19)).warming === true && R.decide(up.slice(0, 19)).side === null);
  const b = R.decide(up);
  ok('꾸준히 오름 → BUY (종가 > 20일 평균 · 5일 전보다 오름)', b.side === 'BUY' && b.price === 124 && b.ma20 === 114.5 && b.mom5 === 5, b);
  ok('BUY 이유는 쉬운 한 줄', /above its 20-day average/i.test(b.reason) && /rising/i.test(b.reason), b.reason);
  const s = R.decide(down);
  ok('꾸준히 내림 → SELL', s.side === 'SELL' && s.price === 176, s);
  ok('제자리(종가 = 20일 평균) → WAIT', R.decide(flat).side === 'WAIT', R.decide(flat));
  const mixed = up.slice(0, 24).concat([117]);   // 평균(114.15) 위지만 5일 전(119)보다 내림
  ok('평균 위 + 5일 전보다 내림 = 엇갈림 → WAIT', R.decide(mixed).side === 'WAIT' && R.decide(mixed).ma20 === 114.15 && R.decide(mixed).mom5 === -2, R.decide(mixed));
  const dip = up.slice(0, 24).concat([110]);     // 평균(113.8) 아래 + 5일 전(119)보다 내림 = 진짜 SELL
  ok('평균 아래로 떨어지고 5일 전보다 내림 → SELL (급락 감지)', R.decide(dip).side === 'SELL', R.decide(dip));
  ok('숫자가 아닌 값이 끼면 판단하지 않는다 (가짜 신호 금지)', R.decide(up.slice(0, 24).concat([NaN])).side === null);
  ok('부동소수 오차로 흔들리지 않는다 (0.1 단위 FX 가격)', R.decide(up.map((x) => x / 1000 + 0.1)).side === 'BUY');

  // ── 마감된 봉만 ──
  const bs = bars(up);
  const now = bs[24].close - 3600e3;              // 마지막 봉이 아직 진행 중
  const done = R.completedBars(bs, now);
  ok('진행 중인 오늘 봉은 뺀다 (마감된 24개만)', done.length === 24 && done[23].c === 123, done.length);

  // ── 채점 ──
  ok('채점: BUY 뒤 오르면 RIGHT · 내리면 WRONG · 같으면 FLAT', R.grade('BUY', 100, 101) === 'RIGHT' && R.grade('BUY', 100, 99) === 'WRONG' && R.grade('BUY', 100, 100) === 'FLAT');
  ok('채점: SELL 뒤 내리면 RIGHT · 오르면 WRONG', R.grade('SELL', 100, 99) === 'RIGHT' && R.grade('SELL', 100, 101) === 'WRONG');
  ok('채점: WAIT 은 SKIP (점수에 안 셈)', R.grade('WAIT', 100, 120) === 'SKIP');

  // ── 채점에 쓸 봉 = 기록 시각 이후에 시작한 첫 마감 봉 ──
  const call = bs[20];                                   // 10-21 봉으로 판단
  const onTime = call.close + 5 * 60e3;                  // 마감 5분 뒤 기록
  const exitA = R.pickExitBar(bs, onTime, bs[24].close + 1);
  ok('제때 기록: 바로 다음 날 봉 다음 봉으로 채점 — 다음 날 봉은 기록 전에 이미 열렸으므로 제외', exitA && exitA.open === bs[22].open, exitA);
  const exactly = R.pickExitBar(bs, call.close, bs[24].close + 1);
  ok('봉 마감과 같은 순간 기록 → 그 다음 봉(바로 다음 날)으로 채점', exactly && exactly.open === bs[21].open, exactly);
  const late = call.close + 30 * 3600e3;                 // 30시간 늦게 기록 (다음 날 움직임을 이미 봄)
  const exitB = R.pickExitBar(bs, late, bs[24].close + 1);
  ok('늦게 기록: 이미 본 움직임(다음 날)으로는 채점하지 않는다', exitB && exitB.open >= late, exitB);
  const pending = R.pickExitBar(bs, bs[23].open + 1, bs[24].close - 1);
  ok('채점할 봉이 아직 마감 전이면 채점 보류 (null)', pending === null, pending);

  // ── 종목 목록 ──
  const syms = R.INSTRUMENTS.map((i) => i.symbol);
  ok('종목 9개 = 주식 NVDA·SPCX·ANT · 크립토 BTC·ETH·SOL · 포렉스 EURUSD·USDJPY·XAUUSD',
    JSON.stringify(syms) === JSON.stringify(['NVDA', 'SPCX', 'ANT', 'BTC', 'ETH', 'SOL', 'EURUSD', 'USDJPY', 'XAUUSD']), syms);
  ok('방은 stocks·crypto·forex 셋뿐 · 종목마다 데이터 출처가 있다', R.INSTRUMENTS.every((i) => ['stocks', 'crypto', 'forex'].includes(i.room) && i.source && i.ticker));
  ok('규칙 버전이 기록된다 (나중에 AI 로 바꿔도 어떤 규칙의 신호인지 남는다)', /^v0/.test(R.RULE_VERSION));

  console.log(`\n${fail ? '🔴' : '🟢'} signals-rules — ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
