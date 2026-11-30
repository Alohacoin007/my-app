#!/usr/bin/env node
// Alpexa — 정산 영구 고아 차단 (2026-11-30 사장님 "미청산 1건 원인 확인" → "고칠 방법 진행해")
// ============================================================================
// 사고: synbet-1795126035161 (테스트 봇 · $1 · NCAAB NC State @ Murray St · 11-19) 가 10일째 미정산 (감사 C1).
//   ① 그 경기는 ESPN 기본 대학농구 목록에 없었다 (gid 가 NCAAB_o… = Odds 에서만 온 경기) — ESPN 대학농구 기본
//      scoreboard 는 일부 경기만 준다. 1부 전체는 groups=50 (+limit) 를 붙여야 나온다.
//   ② Odds 결과 조회는 daysFrom=3 까지 · ESPN 캐치업은 최근 7일(k=6..0) 뿐 → 7일 안에 못 잡힌 베팅은 **영원히** 정산 불가.
// 고침 (데이터 입력만 — 채점·지급·선점(claim)·void 규칙은 그대로):
//   A. NCAAB ESPN 조회에 groups=50&limit=400
//   B. 아직 열린 leg 의 킥오프 날(과 전날)이 캐치업 창 밖이면(7~30일) 그 날도 조회 → 늦어도 결국 실제 결과로 정산
// 불변식: leg 는 그 경기의 **실제 최종 결과**로만 채점된다. 추가로 받는 날짜는 결과 증거만 더하고 void 증거는 더하지 않는다
//   (void 는 여전히 킥오프 6일 안 · 그 날과 전날을 다 본 경우만 — PROVABLE_MS 는 6일 그대로).
// 실행: node tests/settle-orphan.test.js   (verify 게이트 자동 포함)
'use strict';
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'sports-settle', 'index.ts'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + JSON.stringify(x) : ''}`); };

// A. NCAAB 1부 전체
const ncaab = (SRC.match(/\{\s*lg:\s*"NCAAB"[^}]*\}/) || [''])[0];
ok('A. NCAAB ESPN 조회 = 1부 전체 (groups=50 · limit) — 기본 목록은 일부 경기만 준다', /groups=50/.test(ncaab) && /limit=\d{3}/.test(ncaab), ncaab);
ok('A. 리그별 추가 쿼리가 scoreboard 주소에 실제로 붙는다', /scoreboard\?dates=\$\{dayStr\}\$\{L\.qs \|\| ""\}/.test(SRC));

// B. 영구 고아 차단 — 순수 함수 추출
const fnSrc = (SRC.match(/function extraEspnDays\([\s\S]*?\n\}\n/) || [''])[0];
ok('B. extraEspnDays(positions, now) 순수 함수가 있다', !!fnSrc);
let extraEspnDays = null;
try {
  const js = fnSrc.replace(/\(positions: any\[\], now: number\): Record<string, string\[\]>/, '(positions, now)').replace(/: Record<string, Set<string>>/g, '').replace(/: string/g, '').replace(/: number/g, '').replace(/: any/g, '');
  extraEspnDays = new Function('CATCHUP_DAYS', 'ORPHAN_MAX_DAYS', js + '\nreturn extraEspnDays;')(7, 30);
} catch (e) { ok('B. extraEspnDays 를 실행할 수 있다', false, e.message); }
if (extraEspnDays) {
  const NOW = Date.UTC(2026, 10, 30, 4, 30);
  const leg = (lg, kt, extra = {}) => ({ meta: { legs: [{ lg, gid: lg + '_x', kt, market: 'Moneyline', ...extra }] } });
  const r = extraEspnDays([leg('NCAAB', '2026-11-19T23:00:00Z')], NOW);
  ok('B. 10일 전 열린 NCAAB leg → 그 날과 전날(11-19 · 11-18)을 추가 조회', JSON.stringify(r) === JSON.stringify({ NCAAB: ['20261118', '20261119'] }), r);
  ok('B. 캐치업 창(7일) 안의 leg 는 추가 조회 없음 (원래대로 받는다)', JSON.stringify(extraEspnDays([leg('NBA', '2026-11-26T01:00:00Z')], NOW)) === '{}');
  ok('B. 30일 넘은 leg 는 추가 조회 없음 (호출 수 상한 · 그 뒤는 사람이 본다 — C1 이 계속 빨강)', JSON.stringify(extraEspnDays([leg('NBA', '2026-10-01T01:00:00Z')], NOW)) === '{}');
  ok('B. 아웃라이트(골프 우승자)·킥오프 정보 없는 leg 는 건너뛴다', JSON.stringify(extraEspnDays([leg('GOLF', '2026-11-10T00:00:00Z', { market: 'Outright' }), leg('NHL', '')], NOW)) === '{}');
  const multi = extraEspnDays([leg('SOC', '2026-11-15T20:00:00Z'), leg('SOC', '2026-11-15T22:00:00Z'), leg('NHL', '2026-11-12T00:30:00Z')], NOW);
  ok('B. 같은 날은 한 번만 · 리그별로 모은다', JSON.stringify(multi) === JSON.stringify({ SOC: ['20261114', '20261115'], NHL: ['20261111', '20261112'] }), multi);
  ok('B. 열린 베팅이 없으면 추가 호출 0 (평상시 비용 그대로)', JSON.stringify(extraEspnDays([], NOW)) === '{}');
}
ok('B. 열린 베팅을 ESPN 조회 **전에** 읽고, 그 날짜를 리그 조회에 넘긴다',
  SRC.indexOf('/rest/v1/positions?server=eq.sports&status=eq.open') < SRC.indexOf('LEAGUES.map((L) => fetchLeagueResults(') && /fetchLeagueResults\(L, results, cov, off, idx, extra\[L\.lg\] \|\| \[\]\)/.test(SRC));

// 불변식: void 규칙과 지급 경로는 그대로
ok('불변식: void 증명창 PROVABLE_MS = 6일 그대로 (추가 날짜는 void 증거가 되지 않는다)', /const PROVABLE_MS = 6 \* 86400000;/.test(SRC));
ok('불변식: void 는 여전히 "킥오프 6일 안" 일 때만 (age < PROVABLE_MS)', /if \(!\(age > VOID_AFTER_MS && age < PROVABLE_MS\)\) return "pending";/.test(SRC));

console.log(`\n${fail ? '🔴' : '🟢'} settle-orphan — ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
