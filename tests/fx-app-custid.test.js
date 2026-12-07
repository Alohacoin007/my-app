#!/usr/bin/env node
// 모바일 FX 앱 Account 화면에 고객 ID 가 보인다 (2026-12-07 사장님 "모바일 앱에도 고객 아이디 넣어줘").
// 왜: IB 포털의 "고객 연결 요청"은 고객 ID(P-####)로 넣는다. 그런데 모바일 손님은 자기 ID 를 볼 곳이 없었다
//     (백오피스 Players · Alpha 투자자 화면에만 있었다) → IB 가 물어도 답할 수 없다.
// 계약: Account 화면 프로필(이름 · FX 계좌번호) 바로 아래에 "Customer ID P-####" 한 줄. 표시 전용(서버 호출 0 · 저장 0).
//       ID 는 로그인 때 받은 신원 표(alpexa.me.custId)에서 읽고 esc() 를 거친다. ID 가 없으면 줄을 내지 않는다(빈 "—" 금지).
//       고객 ID(P-) 와 FX 계좌번호 · IB 코드(AG-)는 서로 다른 번호다 — 섞어 쓰지 않는다 (CLAUDE.md IB 규칙).
'use strict';
const fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '..', 'fx-app.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + String(x).slice(0, 300) : ''}`); };
const m = s.match(/function screenAccount\(\)\{[\s\S]*?\n\}/);
if (!m) { console.log('  ❌ screenAccount 없음'); process.exit(1); }
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const run = (me) => new Function('me', 'esc', 'fxAcct', 'LEVERAGE_FX', 'srow', 'I', 'pammMine', 'fmtMoney', 'S', m[0] + '\nreturn screenAccount();')(
  () => me, esc, () => (me && me.accts && me.accts.fx) || '', 500, (ic, t) => '<div class="srow">' + t + '</div>', {}, () => null, (v) => '$' + v, { theme: 'light', pamm: [], oneClick: false });
const prof = (h) => (h.match(/<div class="prof">[\s\S]*?<div class="acts">/) || [''])[0];

const a = prof(run({ name: 'Maria Santos', email: 'm@x.com', custId: 'P-4821', accts: { fx: '50012345' } }));
ok('프로필에 "Customer ID P-4821"', /Customer ID\s*<span[^>]*>P-4821<\/span>/.test(a), a);
ok('FX 계좌번호 줄은 그대로 (50012345 · FX · 1:500)', /50012345 <b>FX · 1:500<\/b>/.test(a), a);
ok('고객 ID 는 길게 눌러 통째로 선택된다 (user-select:all)', /user-select:all[^>]*>P-4821/.test(a), a);
const b = prof(run({ name: 'No Id', email: 'n@x.com', accts: { fx: '50000001' } }));
ok('ID 가 없으면 줄을 내지 않는다 (빈 칸 · — 없음)', !/Customer ID/.test(b), b);
const c = prof(run({ name: 'X', custId: 'P-1<img src=x onerror=1>', accts: { fx: '5' } }));
ok('ID 는 글자로만 (esc 경유)', /P-1&lt;img/.test(c) && !/<img/.test(c), c);
ok('표시 전용: screenAccount 안에 서버 호출 · 저장 없음', !/\.rpc\(|\.from\(|localStorage\.setItem|sessionStorage\.setItem/.test(m[0]));
console.log(`\n${fail ? '🔴' : '🟢'} fx-app-custid: ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
