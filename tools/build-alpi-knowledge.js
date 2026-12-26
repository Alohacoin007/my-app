#!/usr/bin/env node
// Alpexa-FX — "Ask Alpi" 챗봇의 지식 자료 만들기 (2026-12-10 사장님 "쳇봇 삽입해")
// ============================================================================
// 왜: 챗봇이 답할 수 있는 사실은 **사이트에 이미 적힌 것뿐**이어야 한다 (지어내기 금지).
//   그래서 지식 자료를 손으로 쓰지 않고 사이트 페이지에서 뽑는다:
//     · support.html 의 도움말 글(ART) 전부
//     · fx.html(홈) 의 계좌 종류·숫자 — 아래 HOME 의 문장마다 "홈에 실제로 있어야 하는 글자(needles)"를 적어 두고 대조한다
//     · 상담 메일 주소·응답 시간 = support.html
//   결과를 supabase/functions/alpi-chat/index.ts 의 KNOWLEDGE 구역에 써 넣는다(함수는 파일 하나 — 사장님이 대시보드에 붙여 넣기 쉽게).
// 페이지 글을 바꾸면: node tools/build-alpi-knowledge.js  → 함수 다시 배포. (tests/alpi-chat-knowledge.test.js 가 어긋나면 🔴)
// 실행: node tools/build-alpi-knowledge.js          (써 넣기)
//       node tools/build-alpi-knowledge.js --check  (대조만 · 다르면 exit 1)
// ============================================================================
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), FN = path.join(ROOT, 'supabase/functions/alpi-chat/index.ts');
const ENT = { '&rsquo;': '’', '&lsquo;': '‘', '&ldquo;': '“', '&rdquo;': '”', '&mdash;': '—', '&ndash;': '–', '&harr;': '↔', '&amp;': '&', '&middot;': '·', '&nbsp;': ' ', '&#8209;': '-', '&rarr;': '→', '&larr;': '←' };
const text = (h) => String(h).replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<\/(p|div|h\d|li|section)>/g, ' ').replace(/<[^>]+>/g, '')
  .replace(/&[a-z]+;|&#\d+;/g, (m) => (m in ENT ? ENT[m] : m)).replace(/\s+/g, ' ').trim();

// 홈(fx.html)에서 가져오는 사실 — [챗봇이 읽을 문장, 홈에 실제로 있어야 하는 글자들]
const HOME = [
  ['One account holds FX, stocks and crypto, filled at the market.', ['asset classes', 'One account, one platform', 'on the same account and the same platform as FX.', 'Your orders are filled at the market']],
  ['Headline numbers: spreads from 0.0 pips, leverage up to 500:1, minimum deposit $5,000.', ['0.0', 'Spreads from', '500:1', 'Leverage up to', '$5,000', 'Minimum deposit']],
  ['Standard account: minimum deposit $5,000, spreads from 0.8 pips, no commission, all three asset classes.', ['Standard', '$5,000', '0.8 pips', 'Commission', 'None', 'All three asset classes']],
  ['Raw ECN account: raw spreads from 0.0 pips, commission $3.50 per lot, priority execution, priority support 24/5.', ['Raw ECN', '0.0 pips', '$3.50 per lot', 'Priority', 'Priority, 24/5']],
  ['Pro account: minimum deposit $100,000, deepest liquidity tier, custom leverage, a dedicated manager, VPS & API tools.', ['Pro', '$100,000', 'Deepest tier', 'Custom', 'Dedicated', 'VPS & API']],
  ['Negative balance protection: “You can never lose more than you deposit. Negative balance protection resets any negative equity to zero — automatically, on every account.”', ['You can never lose more than you deposit.', 'Negative balance protection resets any negative equity to zero — automatically, on every account.']],
  ['Alpi signals: every day Alpi looks at stocks, crypto and forex and says one thing for each: Buy, Sell or Wait. It writes every call down before the price moves — wrong calls included. The calls and the full record are on the signals page. Not financial advice.', ['Every day Alpi looks at stocks, crypto and forex and says one thing for each: Buy, Sell or Wait.', 'It writes every call down before the price moves — wrong calls included.', 'Not financial advice.']],
];
function build() {
  const sup = fs.readFileSync(path.join(ROOT, 'support.html'), 'utf8'), home = text(fs.readFileSync(path.join(ROOT, 'fx.html'), 'utf8')), problems = [];
  for (const [line, needles] of HOME) for (const n of needles) if (!home.includes(n)) problems.push(`fx.html 에 "${n}" 가 없다 → 지식 문장 "${line.slice(0, 50)}…" 을 홈에 맞게 고칠 것`);
  const m = sup.match(/var ART=\{([\s\S]*?)\n\s*\};/); if (!m) problems.push('support.html 에서 ART(도움말 글)를 못 찾았다');
  const ART = m ? new Function('return {' + m[1] + '}')() : {};
  const mail = (sup.match(/mailto:([^"'?]+)/) || [])[1] || '', hours = (text(sup).match(/Our team answers [^.]*\./) || [''])[0];
  if (!/^[^\s@]+@[^\s@]+\.[a-z]+$/.test(mail)) problems.push('support.html 에서 상담 메일 주소를 못 찾았다'); if (!hours) problems.push('support.html 에서 응답 시간 문장을 못 찾았다');
  const out = ['== Accounts and Alpi (from the home page) ==', ...HOME.map(([l]) => '- ' + l), '', '== Help articles (from the support page) ==',
    ...Object.keys(ART).map((k) => `[${ART[k].t}] ${text(ART[k].b)}`), '', '== Contact ==', `Email support: ${mail}. ${hours}`].join('\n');
  return { knowledge: out, mail, problems, articles: Object.keys(ART).length };
}
const BEGIN = '// <KNOWLEDGE:BEGIN> — 생성된 구역: 손으로 고치지 말 것 (node tools/build-alpi-knowledge.js)', END = '// <KNOWLEDGE:END>';
function block(r) { return `${BEGIN}\nconst SUPPORT_EMAIL = ${JSON.stringify(r.mail)};\nconst KNOWLEDGE = ${JSON.stringify(r.knowledge)};\n${END}`; }
module.exports = { build, block, BEGIN, END, FN, text };
if (require.main === module) {
  const r = build(); if (r.problems.length) { console.error('🔴 ' + r.problems.join('\n🔴 ')); process.exit(1); }
  const src = fs.readFileSync(FN, 'utf8'), i = src.indexOf(BEGIN), j = src.indexOf(END); if (i < 0 || j < 0) { console.error('🔴 index.ts 에 KNOWLEDGE 구역 표시가 없다'); process.exit(1); }
  const next = src.slice(0, i) + block(r) + src.slice(j + END.length);
  if (process.argv.includes('--check')) { if (next !== src) { console.error('🔴 지식 자료가 사이트 글과 다르다 → node tools/build-alpi-knowledge.js'); process.exit(1); } console.log(`🟢 지식 자료 = 사이트 글 (도움말 ${r.articles}개 · ${r.knowledge.length}자)`); }
  else { fs.writeFileSync(FN, next); console.log(`지식 자료 갱신: 도움말 ${r.articles}개 · ${r.knowledge.length}자 · 상담 메일 ${r.mail}`); }
}
