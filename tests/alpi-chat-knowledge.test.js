#!/usr/bin/env node
// "Ask Alpi" 챗봇이 아는 것 = 사이트에 적힌 것 (2026-12-10). 지식 자료(supabase/functions/alpi-chat/index.ts 의 KNOWLEDGE)는
// tools/build-alpi-knowledge.js 가 support.html · fx.html 에서 뽑는다. 사이트 글을 바꾸고 다시 뽑지 않으면 챗봇이 옛 숫자를 말한다 → 여기서 🔴.
const fs = require('fs'), path = require('path');
const { build, block, BEGIN, END, FN } = require('../tools/build-alpi-knowledge.js');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const r = build(), src = fs.readFileSync(FN, 'utf8'), i = src.indexOf(BEGIN), j = src.indexOf(END);
ok('홈에서 가져온 문장마다 그 글자가 홈(fx.html)에 실제로 있다 · 도움말 글과 상담 메일을 support.html 에서 찾았다', r.problems.length === 0, r.problems.join(' | '));
ok('함수 안의 지식 자료가 지금 사이트 글과 같다 (다르면: node tools/build-alpi-knowledge.js)', i > 0 && j > i && src.slice(i, j + END.length) === block(r));
ok('도움말 18개 전부 + 계좌 3종 + 상담 연락처가 들어 있다', r.articles === 18 && ['Standard account', 'Raw ECN account', 'Pro account', '[Withdrawal processing times]', '[Become an IB]', 'Email support: '].every((s) => r.knowledge.includes(s)), String(r.articles));
ok('태그·스크립트가 섞이지 않았다 (글자만)', !/<[a-z/][^>]*>|&[a-z]+;/i.test(r.knowledge), (r.knowledge.match(/<[a-z/][^>]*>|&[a-z]+;/i) || [''])[0]);
ok('바뀌는 숫자(알피 성적·시세)는 넣지 않는다 — 신호 페이지로 안내만', !/\d+ right|\d+ wrong/.test(r.knowledge) && /full record are on the signals page/.test(r.knowledge));
console.log(`\n${fail ? '🔴' : '🟢'} alpi-chat-knowledge: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0);
