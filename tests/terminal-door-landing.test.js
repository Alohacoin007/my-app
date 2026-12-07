#!/usr/bin/env node
// 터미널 문으로 들어온 PC 손님은 터미널로 간다 (2026-12-07 사장님 "컴퓨터에서 로그인하는데 알파 펀드로 넘어가").
//
// 무슨 일이었나: 사이트의 Log in · WebTrade Terminal 은 전부 login.html?skin=wt (터미널 로그인 화면)로 간다.
//   그런데 착지 규칙(fxDest)은 문을 보지 않고 계좌 종류만 봤다 → 가입 때 Alpha Fund 로 표시된 계정은
//   터미널 로그인 화면에서 로그인해도 투자자 화면(alpha.html)으로 넘어갔다.
// 규칙: **문이 계좌 종류보다 먼저다.** PC 에서 터미널 문(skin=wt)으로 들어오면 webtrade.html.
//   · 고정 토큰(skin=wt) → 고정 페이지 — URL 이 목적지를 고르지는 못한다(오픈 리다이렉트 0 유지).
//   · My Account 문(login.html · ?switch=1)은 종전대로 계좌 종류를 따른다 (투자자 → alpha.html).
//   · 폰은 종전대로 (4차트 터미널은 폰에서 쓸 수 없다).
//   · 앱 안 복귀 토큰(alpexa.dest2)은 여전히 맨 먼저.
// 계좌 종류는 화면 선택일 뿐 — 돈·권한 아님.
'use strict';
const fs = require('fs'), path = require('path');
const lg = fs.readFileSync(path.join(__dirname, '..', 'login.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + x : ''}`); };
const m = lg.match(/function fxDest\(server\)\{[\s\S]*?\n\}/);
if (!m) { console.log('  ❌ fxDest 없음'); process.exit(1); }
function dest(ua, search, acctType, token) {
  const store = { 'alpexa.dest2': token || '' };
  const ss = { getItem: (k) => (k in store ? store[k] : null), removeItem: (k) => { delete store[k]; }, setItem: (k, v) => { store[k] = v; } };
  const ls = { getItem: (k) => (k === 'alpexa.acctType' && acctType ? acctType : null) };
  return new Function('navigator', 'sessionStorage', 'localStorage', 'location', m[0] + '\nreturn fxDest;')({ userAgent: ua }, ss, ls, { search: search || '' })(0);
}
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Mobile/15E148';
const eq = (n, got, want) => ok(n + ' → ' + want, got === want, '실제 ' + got);

eq('PC · 터미널 문(skin=wt) · Alpha Fund 로 표시된 계정', dest(PC, '?skin=wt', 'fund'), 'webtrade.html');
eq('PC · 터미널 문 · 다른 파라미터와 섞여도', dest(PC, '?theme=legend&skin=wt', 'fund'), 'webtrade.html');
eq('PC · 터미널 문 · Self Trading', dest(PC, '?skin=wt', 'self'), 'webtrade.html');
eq('PC · My Account 문(?switch=1) · Alpha 투자자 = 종전대로 투자자 화면', dest(PC, '?switch=1', 'fund'), 'alpha.html');
eq('PC · 문 표시 없음 · Alpha 투자자 = 종전대로 투자자 화면', dest(PC, '', 'fund'), 'alpha.html');
eq('폰 · 터미널 문 · Alpha 투자자 = 종전대로 (폰에는 터미널을 띄우지 않는다)', dest(PHONE, '?skin=wt', 'fund'), 'alpha.html');
eq('폰 · 터미널 문 · Self Trading = 모바일 앱', dest(PHONE, '?skin=wt', 'self'), 'fx-app.html');
eq('앱 안 복귀 토큰(alpha)은 문보다 먼저', dest(PC, '?skin=wt', 'fund', 'alpha'), 'alpha.html');
eq('비슷한 값은 문이 아니다 (skin=wtx)', dest(PC, '?skin=wtx', 'fund'), 'alpha.html');
eq('URL 이 목적지를 고르지는 못한다 (skin=https://evil.example)', dest(PC, '?skin=https://evil.example', 'self'), 'webtrade.html');
ok('목적지는 여전히 고정 문자열뿐 — fxDest 안에서 location 값을 그대로 돌려주지 않는다', !/return\s+[^'\n;]*location/.test(m[0]));
ok('dest= 덮어쓰기는 여전히 없다', !/get\('dest'\)/.test(lg));

console.log(`\n${fail ? '🔴' : '🟢'} terminal-door-landing: ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
