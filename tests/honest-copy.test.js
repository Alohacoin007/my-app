#!/usr/bin/env node
// 사이트 문구 = 사실만 (2026-12-05 사장님 "화면 정리 진행해" — 월가 펀드매니저 시점 감사 결과).
// 근거가 저장소에 없는 주장, 실제와 다른 숫자, 없는 기능을 가리키는 버튼은 손님 화면에 나오면 안 된다.
//   (상패 · 랜딩 계좌 등급 Standard/Raw ECN/Pro · 홈 #trust 구역 문구는 사장님 결정으로 유지 — 2026-12-05 "상패 빼지마 · 프로 십만불 그대로 둬 · 전에 있던걸로 돌려놔". 여기서 감시하지 않는다.)
//   · 은행 분리 보관 · 독립 감사 · No dealing desk(B-Book)
//   · IB $8 / 매주 자동 지급(실제 $5 · 요청 후 승인) · 출금 24시간(실제 1~3영업일) · 60초 가입(실제 5단계)
//   · 데모(없음)
//   · 자동 입금(실제 운영자 확인) · FX 출금 이메일 OTP(크립토 출금에만 있음) · 서류 업로드 페이지(없음)
//   · 마이너스 잔고 보호는 2026-12-25 근거가 생겨 목록에서 뺐다 (서버 정산 트리거 = fx_negative_balance.sql) — 이제 반대 말(입금액을 넘을 수 있다)이 틀린 말이다.
// 다시 넣으려면 근거(코드·계약·인증서)를 먼저 만들고 이 목록에서 뺀다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const PAGES = ['fx.html', 'markets.html', 'about.html', 'support.html', 'ib.html', 'fund.html', 'signals.html'];
const BANNED = [
  [/segregated/i, '은행 분리 보관'],
  [/independently audited/i, '독립 감사'],
  [/losses (can|may) exceed your (deposit|initial)|lose more than (your|you) (initial )?(deposit|invest)[a-z]*(?! ?[^.]{0,40}never)/i, '손실이 입금액을 넘는다 (정책과 반대)'],
  [/no dealing desk/i, 'No dealing desk'],
  [/\$8\b|\$8<i>/, 'IB $8'],
  [/paid weekly|paid <b>weekly|settle automatically every week|>Weekly</i, '매주 자동 지급'],
  [/within 24 hours/i, '출금 24시간'],
  [/60 seconds|takes about a minute/i, '60초 가입'],
  [/Try demo|risk&#8209;free with a demo/i, '데모'],
  [/credit automatically/i, '자동 입금'],
  [/sets your account tier/i, '입금액으로 등급'],
  [/Upload the documents from your account page/i, '없는 업로드 화면'],
  [/you&rsquo;ll confirm it with an <b>email OTP/i, 'FX 출금 이메일 OTP'],
];
let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('  ✅ ' + name); } else { fail++; console.log('  ❌ ' + name + (info ? '  ↳ ' + info : '')); } };
for (const f of PAGES) {
  let s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (f === 'fx.html') s = s.replace(/<section class="state" id="trust">[\s\S]*?<\/section>/, '');   // 사장님 결정으로 유지된 구역
  const hits = BANNED.filter(([re]) => re.test(s)).map(([, n]) => n);
  ok(f + ': 근거 없는·틀린 문구 없음', hits.length === 0, hits.join(' · '));
}
const sup = fs.readFileSync(path.join(ROOT, 'support.html'), 'utf8'), ib = fs.readFileSync(path.join(ROOT, 'ib.html'), 'utf8');
// 2026-12-27: 출금 확인 글의 금액 = 서버(guard_crypto_withdraw_security)의 숫자. "새 주소면 코드 필요" 라는 틀린 글이 있었다 (결함-로그)
const wsql = fs.readFileSync(path.join(ROOT, 'supabase/sql/crypto_withdraw_2fa_allowlist.sql'), 'utf8'), usd = (k) => '$' + Number((wsql.match(new RegExp(k + '\\s+constant numeric := (\\d+)')) || [])[1]).toLocaleString('en-US');
ok('도움말의 출금 확인 규칙 = 서버 규칙 (금액 두 개 · 24시간) · "새 주소면 코드" 라는 옛 글이 없다', sup.includes('Crypto withdrawals of <b>' + usd('c_2fa_threshold') + ' or more</b> need a second check: a one-time code (OTP) from your email or authenticator app.') && sup.includes('At <b>' + usd('c_wl_threshold') + ' or more</b>, the wallet address must also have been on your approved list for at least 24 hours.') && /active_at\s+timestamptz not null default \(now\(\) \+ interval '24 hours'\)/.test(wsql) && !/to a new address require/.test(sup));
ok('support: 출금 1–3영업일 (앱과 같은 숫자)', /1&ndash;3 business days|1–3 business days/.test(sup));
ok('support·ib: IB $5 per lot (실제 설정값)', /\$5 per lot/.test(sup) && /<b>\$5<\/b><span>per lot<\/span>/.test(ib));
ok('fx-app: 출금 안내도 1–3영업일 (같은 숫자 유지)', /1–3 business days|1&ndash;3 business days/.test(fs.readFileSync(path.join(ROOT, 'fx-app.html'), 'utf8')));
ok('"입금액까지만" 약속의 근거가 저장소에 있다 (서버 정산 트리거가 마이너스를 0 으로)', /'nbp-' \|\| NEW\.id/.test(fs.readFileSync(path.join(ROOT, 'supabase/sql/fx_negative_balance.sql'), 'utf8')));
ok('support · 홈이 같은 말을 한다', /never more than that/.test(sup) && /You can never lose more than you deposit\./.test(fs.readFileSync(path.join(ROOT, 'fx.html'), 'utf8')));
console.log(`\n${fail ? '🔴' : '🟢'} honest-copy: ${pass} pass / ${fail} fail`);
process.exit(fail ? 1 : 0);
