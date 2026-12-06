#!/usr/bin/env node
// 백오피스 Players: 고객을 펼치면 고객 ID 가 보인다 (2026-12-06 사장님 "고객아이디가 안보여").
// Agents 화면의 "Linked customers" 칸은 고객 ID 로 연결하는데, 고객 화면 어디에도 ID 가 표시되지 않았다(이름이 없을 때만 대신 보였다).
// 계약: 펼친 고객 카드 첫 줄 = "ID <고객 ID> · 이메일 · joined …" · ID 는 esc() 를 거친다(표시 전용 — 쓰기 0).
const fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '..', 'manager-mobile.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
ok('펼친 고객 카드에 고객 ID (esc 경유) — 이메일 · 가입일 앞', /'<div class="req-meta" style="margin-top:6px">ID <b style="user-select:all">'\+esc\(cid\)\+'<\/b>'\+\(p\.email\?\(' · '\+esc\(p\.email\)\):''\)\+\(joined\?\(' · joined '\+esc\(joined\)\):''\)\+'<\/div>'/.test(s));
ok('Agents 연결 칸 안내가 고객 ID 를 어디서 보는지 알려 준다', /placeholder="Customer ID \(Players → open a customer\)"/.test(s));
// 고객 ID ≠ 에이전트 ID — 같은 사람이라도 (2026-12-06 사장님 "고객 아이디가 에이젼트 아이디랑 동일하면 안돼 · 같은 사람이라도").
// 두 번호는 만드는 곳과 머리글자가 다르다: 고객 = 가입 화면 'P-' · 에이전트 = 백오피스 'AG-'. 머리글자를 바꾸거나 하나로 합치면 여기서 걸린다.
const su = fs.readFileSync(path.join(__dirname, '..', 'signup.html'), 'utf8');
ok('고객 ID 는 P- 로 시작 (가입 화면) · 에이전트 코드는 AG- 로 시작 (백오피스) — 같은 번호가 될 수 없다', /var cust='P-'\+Math\.floor\(1000\+Math\.random\(\)\*9000\)/.test(su) && /var code='AG-'\+Math\.floor\(1000\+Math\.random\(\)\*9000\)/.test(s) && !/var code='P-'/.test(s) && !/var cust='AG-'/.test(su));
console.log(`\n${fail ? '🔴' : '🟢'} manager-custid: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0);
