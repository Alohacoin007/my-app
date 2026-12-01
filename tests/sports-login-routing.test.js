#!/usr/bin/env node
// REGRESSION (2026-07-15) — login DEVICE routing for the Sports server must mirror FX:
//   · Desktop (PC) → sports-dashboard.html  (the widget dashboard = "컴퓨터용")
//   · Mobile        → sports-live.html       (the phone app)
// FX already does this (webtrade.html on PC / trading.html on mobile). Sports used to
// ALWAYS land on sports-live.html unless a dashboard return-token was present — so a PC
// user picking Sports got the phone app. This test freezes the parallel routing.
//
// Contract is expressed as a runnable fxDest(): we lift the function body out of login.html
// and evaluate it under a faked navigator, so the test exercises the REAL routing code.
'use strict';
const fs = require('fs');
const path = require('path');
const lg = fs.readFileSync(path.join(__dirname, '..', 'login.html'), 'utf8');
let fail = 0;
const bad = (m) => { console.error('🔴 ' + m); fail++; };

// 1) Extract the real fxDest(server) source from login.html.
const m = lg.match(/function fxDest\(server\)\{[\s\S]*?\n\}/);
if (!m) { bad('fxDest(server) not found in login.html'); console.error('\n🔴 FAIL'); process.exit(1); }
const src = m[0];

// 2) Evaluate it under a controllable fake navigator + sessionStorage (per case).
function makeFxDest(ua, token, acctType) {
  const store = { 'alpexa.dest2': token || '' };
  const sandbox = {
    navigator: { userAgent: ua },
    sessionStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      removeItem: (k) => { delete store[k]; },
      setItem: (k, v) => { store[k] = v; }
    }
  };
  // eslint-disable-next-line no-new-func
  const localStorage = { getItem: (k) => (k === 'alpexa.acctType' && acctType ? acctType : null) };
  const factory = new Function('navigator', 'sessionStorage', 'localStorage', src + '\nreturn fxDest;');
  return factory(sandbox.navigator, sandbox.sessionStorage, localStorage);
}
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Mobile/15E148';

function eq(label, got, want) {
  if (got !== want) bad(label + ' → got "' + got + '", want "' + want + '"');
}

// 계약 변경 (2026-12-01 사장님 "전부 fx 플랫폼으로 · 로그인도 무조건 fx 로 진입"):
// 3) 서버 번호가 무엇이든(예전에 저장된 Crypto=1 · Sports=2 포함) 착지는 항상 FX — PC = webtrade · 폰 = fx-app.
for (const srv of [0, 1, 2, 3]) {
  eq('PC + server ' + srv + ' = FX 터미널',  makeFxDest(PC)(srv), 'webtrade.html');
  eq('폰 + server ' + srv + ' = FX 앱',       makeFxDest(PHONE)(srv), 'fx-app.html');
}

// 4) 앱 안에서 넘어온 복귀 토큰(폐쇄 허용목록)만 그 화면으로 돌려보낸다 — "소프트웨어 안에서 변경은 가능".
eq('token sports-dashboard → 스포츠 대시보드', makeFxDest(PHONE, 'sports-dashboard')(0), 'sports-dashboard.html');
eq('token sports-live → 스포츠 앱',            makeFxDest(PC, 'sports-live')(0), 'sports-live.html');
eq('token crypto-dashboard → 크립토 대시보드', makeFxDest(PC, 'crypto-dashboard')(0), 'crypto-dashboard.html');
eq('모르는 토큰은 무시 → FX',                  makeFxDest(PC, 'https://evil.example')(0), 'webtrade.html');

// 5) 토큰은 1회용 — 소비 뒤에는 FX 로.
{
  const f = makeFxDest(PHONE, 'sports-dashboard');
  f(2);                                  // consume
  eq('토큰 1회용: 소비 후 FX 복귀', f(2), 'fx-app.html');
}

// 6) Alpha Fund 투자자 (2026-12-01 사장님 시안 승인): 가입 때 Alpha Fund 를 고른 손님 = 심플한 투자자 화면. Self Trading · 예전 손님(값 없음) = 종전대로 FX.
eq('Alpha 투자자 PC → alpha.html',   makeFxDest(PC, '', 'fund')(0), 'alpha.html');
eq('Alpha 투자자 폰 → alpha.html',   makeFxDest(PHONE, '', 'fund')(0), 'alpha.html');
eq('Self Trading PC → webtrade',     makeFxDest(PC, '', 'self')(0), 'webtrade.html');
eq('Self Trading 폰 → fx-app',       makeFxDest(PHONE, '', 'self')(0), 'fx-app.html');
eq('모르는 값은 무시 → FX',          makeFxDest(PC, '', 'https://evil.example')(0), 'webtrade.html');
eq('복귀 토큰 alpha → alpha.html',   makeFxDest(PC, 'alpha')(0), 'alpha.html');
eq('Alpha 투자자가 앱 안에서 거래 화면으로 넘어온 복귀 토큰(fx-rh)은 존중', makeFxDest(PHONE, 'fx-rh', 'fund')(0), 'fx-app.html');

if (fail) { console.error('\n🔴 FAIL — sports 로그인 라우팅 ' + fail + '건'); process.exit(1); }
console.log('🟢 PASS: 로그인 라우팅 — 항상 FX (PC=webtrade / 폰=fx-app) + 앱 안 복귀 토큰만 예외 · 1회용.');
