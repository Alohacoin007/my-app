#!/usr/bin/env node
// Alpexa — Alpi 신호 엔진 2단계 증명 (2026-11-30 사장님 "2단계 진행해")
// supabase/functions/signal-engine/engine.js (순수 함수) = 데이터 읽기 + "이번 실행에 무엇을 쓸지" 계획.
// index.ts 는 그 계획을 가져와 DB 에 쓰기만 한다 (얇은 접착제) — 판단은 전부 여기서 시험한다.
//   · Binance 일봉 / Yahoo 일봉을 같은 모양 {open, close, c} 로 · 진행 중인 봉 · 빈 값(null) 은 버린다
//   · 마감된 최신 봉으로 신호 1개 (이미 그 날 신호가 있으면 안 쓴다 = 멱등) · 20봉 미만 = Warming up
//   · 데이터가 낡았으면(최신 마감봉이 5일보다 오래) 신호를 내지 않는다 (가짜 "오늘" 신호 금지)
//   · 미채점 신호는 "기록 후 시작한 첫 마감봉" 으로 채점 · 아직이면 다음 실행으로 미룬다
// 실행: node tests/signals-engine.test.js   (verify 게이트 자동 포함)
'use strict';
const path = require('path');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + JSON.stringify(x) : ''}`); };

(async () => {
  let E, R;
  try {
    E = await import(path.join(__dirname, '..', 'supabase', 'functions', 'signal-engine', 'engine.js'));
    R = await import(path.join(__dirname, '..', 'supabase', 'functions', 'signal-engine', 'rules.js'));
  } catch (e) { ok('엔진 파일(signal-engine/engine.js)을 불러온다', false, e.message); console.log(`\n🔴 signals-engine — ${pass} pass, ${fail} fail`); process.exit(1); }

  const DAY = 86400e3, H = 3600e3, T0 = Date.UTC(2026, 9, 20);   // 2026-10-20 00:00 UTC
  const iso = (ms) => new Date(ms).toISOString();

  // ── Binance 일봉 (실제 응답 모양: [openTime,"o","h","l","c","v",closeTime,...]) ──
  const kl = Array.from({ length: 30 }, (_, i) => [T0 + i * DAY, '1', '1', '1', String(100 + i), '9', T0 + (i + 1) * DAY - 1, '0', 0, '0', '0', '0']);
  const bnow = T0 + 29 * DAY + 5 * H;                              // 마지막 봉(29번째)은 진행 중
  const bb = E.parseBinance(kl);
  ok('Binance: 30봉 → {open, close, c} · close = closeTime+1 (다음 봉 시작과 같음)', bb.length === 30 && bb[0].close === T0 + DAY && bb[0].c === 100, bb[0]);
  ok('Binance: 이상한 응답(오류 객체)은 빈 배열', E.parseBinance({ code: -1121, msg: 'Invalid symbol.' }).length === 0);

  // ── Yahoo 일봉 (실제 응답 모양: chart.result[0].timestamp[] · indicators.quote[0].close[] · meta.currentTradingPeriod) ──
  const open0 = Date.UTC(2026, 9, 20, 13, 30) / 1000;              // 미국 장 시작 13:30 UTC
  const ts = Array.from({ length: 25 }, (_, i) => open0 + i * 86400);
  const closes = ts.map((_, i) => (i === 7 ? null : 200 + i));      // 하루 빈 값
  const lastOpen = ts[24] * 1000, lastEnd = lastOpen + 6.5 * H;
  const yj = { chart: { result: [{ meta: { currentTradingPeriod: { regular: { start: ts[24], end: ts[24] + 6.5 * 3600 } } }, timestamp: ts, indicators: { quote: [{ close: closes }] } }] } };
  const during = E.parseYahoo(yj, lastOpen + 2 * H);
  ok('Yahoo: 빈 값(null) 봉은 버린다 (24봉)', during.length === 24, during.length);
  ok('Yahoo: 지난 봉의 close = 다음 봉 시작', during[0].close === ts[1] * 1000);
  ok('Yahoo: 장중이면 오늘 봉은 마감 전 (close = 장 마감 시각 > 지금)', during[23].close === lastEnd && R.completedBars(during, lastOpen + 2 * H).length === 23);
  const after = E.parseYahoo(yj, lastEnd + 10 * 60e3);
  ok('Yahoo: 장 마감 후면 오늘 봉도 마감', R.completedBars(after, lastEnd + 10 * 60e3).length === 24);
  ok('Yahoo: 오류 응답은 빈 배열', E.parseYahoo({ chart: { result: null, error: { code: 'Not Found' } } }, 0).length === 0);

  // ── 2026-11-30 첫 실전에서 잡힌 버그: Yahoo 가 응답마다 마지막 봉을 다르게 줘서(월요일 봉 있음/없음) USDJPY 신호가 14초 간격으로 2개
  //    (11-26 → 11-27). 원인 = 오늘 장 밖의 마지막 봉을 '마감 전'으로 봤다. 금요일 봉(오늘 장 밖 · 시작 24시간+ 지남)은 마감이다.
  const fri = Date.UTC(2026, 10, 27) / 1000, thu = fri - 86400, monStart = Date.UTC(2026, 10, 30) / 1000;
  const fx = { chart: { result: [{ meta: { currentTradingPeriod: { regular: { start: monStart, end: monStart + 86340 } } }, timestamp: [thu, fri], indicators: { quote: [{ close: [159.2, 159.3] }] } }] } };
  const mon = Date.UTC(2026, 10, 30, 4, 20);
  ok('Yahoo: 오늘 장 밖의 마지막 봉이 시작한 지 24시간 넘었으면 마감 (응답에 월요일 봉이 없어도 금요일 봉 = 마감)',
    R.completedBars(E.parseYahoo(fx, mon), mon).length === 2, E.parseYahoo(fx, mon));
  const fresh24 = { chart: { result: [{ meta: { currentTradingPeriod: { regular: { start: monStart, end: monStart + 86340 } } }, timestamp: [thu, fri], indicators: { quote: [{ close: [1, 2] }] } }] } };
  ok('Yahoo: 오늘 장 밖이라도 시작한 지 24시간 안 됐으면 아직 마감 전', R.completedBars(E.parseYahoo(fresh24, fri * 1000 + 20 * 3600e3), fri * 1000 + 20 * 3600e3).length === 1);

  // ── 계획 ──
  const inst = R.INSTRUMENTS.find((i) => i.symbol === 'BTC');
  const p1 = E.plan(inst, bb, bnow, { called: new Set(), ungraded: [] });
  ok('계획: 마감된 최신 봉(29봉째 = 10-19+28일)으로 신호 1개', p1.call && p1.call.bar_date === '2026-11-17' && p1.call.symbol === 'BTC' && p1.call.room === 'crypto', p1.call);
  ok('계획: 꾸준히 오른 데이터 → BUY · 가격 = 마지막 마감 종가 128', p1.call.side === 'BUY' && p1.call.price === 128, p1.call);
  ok('계획: 규칙 버전·이유가 같이 기록된다', p1.call.rule_version === R.RULE_VERSION && p1.call.reason.length > 10);
  const p2 = E.plan(inst, bb, bnow, { called: new Set(['2026-11-17']), ungraded: [] });
  ok('계획: 그 날 신호가 이미 있으면 다시 안 쓴다 (한 시간마다 돌아도 하루 하나)', p2.call === null && !p2.warming, p2);
  const back = E.plan(inst, bb, bnow, { called: new Set(['2026-11-18']), ungraded: [] });
  ok('계획: 그 종목의 가장 최근 신호보다 오래된(또는 같은) 봉으로는 신호 안 냄 — 신호는 시간 순으로만 (USDJPY 11-26 뒤 11-27 / 그 반대 방지)', back.call === null, back.call);
  const p3 = E.plan(inst, bb.slice(0, 15), T0 + 15 * DAY, { called: new Set(), ungraded: [] });
  ok('계획: 마감봉 20개 미만 → 신호 없음 + warming', p3.call === null && p3.warming === true, p3);
  const p4 = E.plan(inst, bb, T0 + 40 * DAY, { called: new Set(), ungraded: [] });
  ok('계획: 데이터가 낡았으면(최신 마감봉 > 5일 전) 신호 안 냄', p4.call === null && p4.stale === true, p4);
  ok('계획: 데이터가 없으면 신호 없음 (오류로 표시)', E.plan(inst, [], bnow, { called: new Set(), ungraded: [] }).call === null);

  // ── 채점 계획 ──
  const created = bb[25].close + 10 * 60e3;                          // 26번째 봉 마감 10분 뒤 기록
  const sig = { id: 7, side: 'BUY', price: 125, bar_date: '2026-11-13', created_at: iso(created) };
  const g1 = E.plan(inst, bb, bnow, { called: new Set(['2026-11-17']), ungraded: [sig] });
  ok('채점: 기록 후 시작한 첫 마감봉(27번째 다음날 봉) 종가로 RIGHT', g1.grades.length === 1 && g1.grades[0].id === 7 && g1.grades[0].exit_price === 127 && g1.grades[0].outcome === 'RIGHT' && g1.grades[0].exit_bar_open === iso(bb[27].open), g1.grades);
  ok('채점: exit_bar_date = 그 봉의 날짜', g1.grades[0].exit_bar_date === '2026-11-16', g1.grades[0]);
  const fresh = { id: 8, side: 'SELL', price: 128, bar_date: '2026-11-17', created_at: iso(bb[28].close + 60e3) };
  const g2 = E.plan(inst, bb, bnow, { called: new Set(['2026-11-17']), ungraded: [fresh] });
  ok('채점: 채점할 봉이 아직 마감 전이면 미룬다 (다음 실행에)', g2.grades.length === 0, g2.grades);
  const waitSig = { id: 9, side: 'WAIT', price: 120, bar_date: '2026-11-09', created_at: iso(bb[21].close + 60e3) };
  const g3 = E.plan(inst, bb, bnow, { called: new Set(['2026-11-17']), ungraded: [waitSig] });
  ok('채점: WAIT 은 SKIP 으로 마감', g3.grades[0] && g3.grades[0].outcome === 'SKIP', g3.grades);
  const late = { id: 10, side: 'BUY', price: 110, bar_date: '2026-10-29', created_at: iso(bb[11].close + 30 * H) };
  const g4 = E.plan(inst, bb, bnow, { called: new Set(['2026-11-17']), ungraded: [late] });
  ok('채점: 늦게 기록된 신호는 기록 이후 시작한 봉으로만 (이미 본 다음 날 움직임 제외)', g4.grades[0] && new Date(g4.grades[0].exit_bar_open).getTime() >= new Date(late.created_at).getTime(), g4.grades);

  console.log(`\n${fail ? '🔴' : '🟢'} signals-engine — ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
