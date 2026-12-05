// 셀프 트레이딩 최소 입금 = $5,000 (2026-12-01 사장님 "셀프 트레이딩을 기본 오천불로").
// 등급: Standard $5,000 · Pro $100,000. 사이트 어디에도 옛 최소($100 · $10,000)가 Standard/첫 입금으로 남으면 안 된다.
// 펀드(Alpha) 최소는 여기서 다루지 않는다 — 서버 pamm_funds.min_join 이 유일한 출처이고 화면은 그 값을 읽기만 한다.
const fs = require('fs'), path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  ✅ ' + name); } else { fail++; console.log('  ❌ ' + name + (info ? '  ↳ ' + info : '')); } };
const fx = R('fx.html'), about = R('about.html'), support = R('support.html');
const MIN = '$5,000';
ok('fx.html 메타 설명: accounts from $5,000', fx.includes('accounts from ' + MIN + '.'));
ok('fx.html 제원 줄: Minimum deposit $5,000', fx.includes('<div class="spec"><b>' + MIN + '</b><span>Minimum deposit</span></div>'));
ok('fx.html 계좌 최소 입금 $5,000 (2026-12-05 등급 → 실제 계좌 하나)', /<h3>Deposit<\/h3><div class="from">\$5,000<\/div><div class="from-l">Minimum deposit/.test(fx));
ok('fx.html 없는 등급(Pro · Raw ECN) 표기 없음 — 서버에 등급 로직 없음', !/<h3>Pro<\/h3>|Raw ECN/.test(fx));
ok('support: 계좌 시작 금액 $5,000', support.includes('Accounts start from <b>' + MIN + '</b>'));
ok('support: 첫 입금 최소 $5,000', support.includes('The minimum first deposit is <b>' + MIN + '</b>'));
ok('about: 첫 계좌·첫 입금 문구 $5,000', about.includes('opening your first ' + MIN + ' account') && about.includes('From a first ' + MIN + ' deposit'));
const stale = [];
for (const [f, s] of [['fx.html', fx], ['about.html', about], ['support.html', support]]) {
  const m = s.match(/(first \$(100|10,000)\b(?!,)|start from <b>\$(100|10,000)<\/b>|minimum first deposit is <b>\$(100|10,000)<\/b>|accounts from \$(100|10,000)\b(?!,)|<h3>Standard<\/h3><div class="from">\$(100|10,000)<)/g);
  if (m) stale.push(f + ': ' + m.join(' | '));
}
ok('옛 최소($100 · $10,000)가 Standard/첫 입금 문구로 남지 않음', stale.length === 0, stale.join(' ; '));
console.log(`\n${fail ? '🔴' : '🟢'} account-minimum: ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
