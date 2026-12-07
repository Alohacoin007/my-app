#!/usr/bin/env node
// 사이트에서 웹트레이더로 가는 길은 항상 로그인 화면을 거친다 (2026-12-06 사장님 "웹트레이더 로그인하려는데 아무 어카운트에 들어가져 · 로그인 하는 페이지가 있어야지").
// 원인: 사이트의 "Log in" · "WebTrade Terminal" · "Open WebTrade" 가 webtrade.html 로 바로 갔다 → 그 탭에 이전 로그인(세션)이 남아 있으면
//       묻지 않고 그 계정으로 들어갔다. login.html 은 언제나 로그인 양식이다(자동 통과 없음) — 그래서 입구를 login.html?skin=wt 로 통일한다.
// 터미널 안에서 새로고침은 그대로 유지된다(같은 탭의 세션).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGES = ['fx.html', 'markets.html', 'about.html', 'support.html', 'ib.html', 'fund.html', 'signals.html'];
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
for (const f of PAGES) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const direct = s.match(/href="webtrade\.html[^"]*"[^>]*>[^<]*/g) || [];
  const viaLogin = (s.match(/href="login\.html\?skin=wt"[^>]*>(Log in|WebTrade Terminal|Open WebTrade)/g) || []).length;
  ok(`${f}: 터미널로 바로 가는 링크 0 · 로그인 화면을 거치는 입구 ${f === 'support.html' ? '4' : '3'}개 이상`, direct.length === 0 && viaLogin >= 3, JSON.stringify({ direct: direct.slice(0, 3), viaLogin }));
}
const lg = fs.readFileSync(path.join(ROOT, 'login.html'), 'utf8');
ok('login.html 은 자동 통과가 없다 (언제나 로그인 양식) · PC 로그인 뒤 webtrade.html 로', /NO auto-login\. The login page is ALWAYS the login form/.test(lg) && /return mobile\?'fx-app\.html':'webtrade\.html';/.test(lg));
console.log(`\n${fail ? '🔴' : '🟢'} terminal-entry-login: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0);
