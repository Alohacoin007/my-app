#!/usr/bin/env node
// 백오피스 관리자 로그인 카드의 "Forgot password?" (2026-12-06 사장님 "여기 로그인이 안되니 잘 고쳐줘").
// 계약: 이메일을 넣고 누르면 Supabase 재설정 메일을 보낸다 · 돌아올 주소 = 같은 사이트의 login.html (새 비밀번호 화면이 거기 있다)
//       · 이메일이 비면 보내지 않는다 · 비밀번호를 화면/저장소 어디에도 남기지 않는다.
const fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '..', 'manager-mobile.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
ok('로그인 카드에 Forgot password? 버튼', /id="adminForgot"[^>]*>Forgot password\?<\/button>/.test(s));
ok('버튼 → adminForgot()', /getElementById\('adminForgot'\)\)g\.onclick=function\(\)\{adminForgot\(\);\}/.test(s));
const fn = (s.match(/function adminForgot\(\)\{[\s\S]*?\n  \}/) || [''])[0];
ok('이메일 없으면 안 보낸다 · resetPasswordForEmail(email, { redirectTo: …login.html })', /if\(!email\)\{ toast\('Enter the admin email first',true\); return; \}/.test(fn) && /resetPasswordForEmail\(email,\{redirectTo:location\.origin\+location\.pathname\.replace\(\/\[\^\\\/\]\*\$\/,'login\.html'\)\}\)/.test(fn));
ok('성공·실패를 알려 준다 (메일함 확인 안내)', /Reset email sent/.test(fn) && /Could not send/.test(fn));
// 실제로 실행해 본다: 스텁 db 로 호출 인자 확인
const calls = [], toasts = [];
const sandbox = { location: { origin: 'https://alpexa-sports.com', pathname: '/manager-mobile.html' }, toast: (m, e) => toasts.push([m, !!e]),
  val: (id) => (id === 'adminEmail' ? ' Boss@Example.com ' : ''), AlpexaSync: { db: { auth: { resetPasswordForEmail: (e, o) => { calls.push([e, o]); return Promise.resolve({ error: null }); } } } } };
try { new Function(...Object.keys(sandbox), fn + '\nadminForgot();')(...Object.values(sandbox)); } catch (e) { ok('함수 실행', false, e.message); }
setTimeout(() => {
  ok('실행: 이메일 다듬어서 1회 호출 · 돌아올 주소 = https://alpexa-sports.com/login.html', calls.length === 1 && calls[0][0] === 'Boss@Example.com' && calls[0][1].redirectTo === 'https://alpexa-sports.com/login.html', JSON.stringify(calls));
  ok('실행: 보냈다는 안내가 뜬다', toasts.some((t) => /Reset email sent/.test(t[0]) && !t[1]), JSON.stringify(toasts));
  console.log(`\n${fail ? '🔴' : '🟢'} manager-forgot: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0);
}, 50);
