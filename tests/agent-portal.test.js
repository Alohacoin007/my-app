#!/usr/bin/env node
// Alpexa — IB 포털 화면 계약 (2026-11-30 사장님 "보안부터 진행해")
// 서버 쪽 증명은 tests/agent-auth.test.js (PGlite). 이 파일은 화면이 그 서버 길**만** 쓰는지 본다.
//   · agent.html: 테이블 직접 읽기/쓰기 0 · RPC 6개만(agent_login · agent_dashboard · agent_request_payout · agent_logout · agent_request_link · agent_link_requests_mine)
//                 · 브라우저 PIN 비교 0 · 옛 CODE|PIN 세션 저장 0 · 세션 토큰은 sessionStorage(탭별)
//                 · 출금 신청은 버튼 한 번마다 새 키(p_ref) + busy 잠금 (더블클릭 = 1건)
//   · signup.html: 추천 코드 확인 = agent_ref_valid RPC (agents 공개 읽기에 기대지 않음)
//   · manager-mobile.html: PIN 은 해시만 저장되므로 평문 PIN 을 화면에 보이지 않는다
// 실행: node tests/agent-portal.test.js   (verify 게이트 자동 포함)
'use strict';
const fs = require('fs'), path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + JSON.stringify(x) : ''}`); };

const agent = R('agent.html');
const js = (agent.match(/<script>[\s\S]*?<\/script>/g) || []).join('\n');
const tables = js.match(/\.from\(\s*['"][a-z_]+['"]\s*\)/g) || [];
ok('agent.html: 테이블 직접 읽기/쓰기 0 (.from(…) 없음)', tables.length === 0, tables);
const rpcs = [...new Set((js.match(/\.rpc\(\s*['"]([a-z_]+)['"]/g) || []).map((s) => s.match(/['"]([a-z_]+)['"]/)[1]))].sort();
// 2026-12-06 (사장님 "아이비 포털에서도 고객아이디를 넣으면 링크되도록" → 권장안): 고객 연결 **요청** RPC 2개 추가 — 요청만 넣고 읽는다(연결은 관리자 승인). 계약: tests/agent-link-ui.test.js
ok('agent.html: RPC 는 로그인·대시보드·출금 신청·로그아웃 + 고객 연결 요청 2개(agent_request_link · agent_link_requests_mine)만', JSON.stringify(rpcs) === JSON.stringify(['agent_dashboard', 'agent_link_requests_mine', 'agent_login', 'agent_logout', 'agent_request_link', 'agent_request_payout']), rpcs);
ok('agent.html: 브라우저에서 PIN 을 비교하지 않는다 (a.pin · String(…pin) 없음)', !/\.pin\b|String\([^)]*pin/.test(js));
ok('agent.html: 옛 CODE|PIN 세션 저장값을 만들지 않고 지운다', !/setItem\(\s*['"]alpexa\.agent['"]/.test(js) && /removeItem\(\s*['"]alpexa\.agent['"]\)/.test(js));
ok('agent.html: 세션 토큰은 sessionStorage (탭별) · localStorage 안 씀', /sessionStorage\.setItem\(KEY/.test(js) && !/localStorage/.test(js));
ok('agent.html: 출금 신청 = 버튼마다 새 키(p_ref) + busy 잠금', /p_ref:\s*ref/.test(js) && /const ref = 'AP-'/.test(js) && /if \(busy\) return;[\s\S]{0,200}const amt/.test(js));
ok('agent.html: 서버 값을 글자로만 넣는다 (innerHTML 없음 — 이름 등 XSS 차단)', !/innerHTML/.test(js));
ok('agent.html: 사이트 컨셉 (site.css · Inter) · 보안 문구 주석', /assets\/site\.css\?v=\d+/.test(agent) && /family=Inter/.test(agent) && /서버 RPC 만/.test(agent));

// 2026-11-30 사장님 스크린샷: 저장된 이메일/PIN 을 브라우저가 자동완성하면 칸을 하늘색(흰 바탕)으로 칠한다 → 사이트 컨셉 깨짐.
// login.html 과 같은 방법으로 덮는다: 로그인 칸 = 잉크 바탕·흰 글자 · 출금 칸(종이 구역) = 종이 바탕·잉크 글자.
const css = (agent.match(/<style>[\s\S]*?<\/style>/g) || []).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel) => ((css.match(/[^{}]+\{[^}]*\}/g) || []).find((r) => r.slice(0, r.indexOf('{')).trim().startsWith(sel)) || '');
const loginAF = rule('.fld input:-webkit-autofill'), payAF = rule('.wd .fld input:-webkit-autofill');
ok('agent.html: 브라우저 자동완성 색(하늘색)을 덮는다 — 로그인 칸 잉크 바탕·흰 글자',
  /-webkit-text-fill-color:#fff/.test(loginAF) && /0 0 0 1000px var\(--ink\) inset/.test(loginAF), loginAF.slice(0, 120));
ok('agent.html: 출금 칸(종이 구역)은 종이 바탕·잉크 글자로 덮는다',
  /-webkit-text-fill-color:var\(--ink\)/.test(payAF) && /0 0 0 1000px var\(--paper\) inset/.test(payAF), payAF.slice(0, 120));

const signup = R('signup.html');
const refBlock = (signup.match(/var rc=\(data\.refCode[\s\S]{0,1400}?record_referral/) || [''])[0];
ok('signup.html: 추천 코드 확인 = agent_ref_valid RPC', /rpc\(\s*'agent_ref_valid'/.test(refBlock), refBlock.slice(0, 160));

const mgr = R('manager-mobile.html');
ok('manager-mobile.html: IB 목록에 평문 PIN 을 보이지 않는다 (해시 유무만)', !/PIN '\+\(a\.pin\b/.test(mgr) && /a\.pin_hash/.test(mgr));

console.log(`\n${fail ? '🔴' : '🟢'} agent-portal — ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
