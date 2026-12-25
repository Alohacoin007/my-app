#!/usr/bin/env node
// FX 마이너스 잔고 보호 (사장님 정책 2026-12-25 "입금액까지만 잃음").
// 불변식: 열린 FX 포지션이 없는 계좌의 잔고는 0 아래로 남지 않는다 · balance = 오프닝 + Σledger + Σfx정산 은 그대로.
//   ① 배포본 SQL 의 모양 고정  ② 규칙의 JS 미러로 사고 시나리오(옛 규칙 = 마이너스, 새 규칙 = 0)  ③ FX 정산을 넣는 길은 전부 이 트리거를 지난다
const fs = require('fs'), path = require('path'); const ROOT = path.join(__dirname, '..'), R = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const F = 'supabase/sql/fx_negative_balance.sql', sql = fs.existsSync(path.join(ROOT, F)) ? R(F) : '';
const body = (sql.match(/create or replace function public\.apply_settlement_to_balance\(\)[\s\S]*?end \$function\$;/) || [''])[0];
ok('손익 반영 줄은 옛 운영 본문과 같다 (fx 만 · 반올림 2자리)', /if NEW\.server = 'fx' and NEW\.acct_no is not null and NEW\.acct_no <> '' and NEW\.pnl is not null then\s+update accounts set balance = round\(\(coalesce\(balance,0\) \+ NEW\.pnl\)::numeric, 2\)\s+where acct_no = NEW\.acct_no\s+returning balance into v_bal;/.test(body));
ok('열린 FX 포지션이 하나도 없을 때만 채운다 (이익 포지션이 남았는데 채우면 손님이 더 받는다)', /if v_bal < 0 and not exists \(select 1 from positions where acct_no = NEW\.acct_no and server = 'fx' and status = 'open'\) then/.test(body));
ok("채우기 = ledger 1행 · 정확히 모자란 만큼 · ref 'nbp-<정산 id>' (정산 하나에 최대 1번)", /insert into ledger\(acct_no, cust_id, server, kind, amount, ref\)\s+values \(NEW\.acct_no, NEW\.cust_id, 'fx', 'nbp', -v_bal, 'nbp-' \|\| NEW\.id\);/.test(body) && (body.match(/insert into ledger/g) || []).length === 1);
ok('잔고를 손으로 0 으로 덮어쓰지 않는다 (장부에 흔적이 남아야 한다)', body.length > 0 && !/set balance = 0|balance\s*:=\s*0|greatest\(0/.test(body));
ok('채우기가 실패해도 청산은 끝난다 (강제청산이 멈추지 않는다)', /exception when others then\s+raise warning/.test(body));
ok('사전 점검이 실패하면 아무것도 안 바꾼다 (한 트랜잭션)', /begin;[\s\S]*raise exception[\s\S]*create or replace function[\s\S]*commit;/.test(sql));
const NOW = fs.readdirSync(path.join(ROOT, 'supabase/sql')).filter((f) => /\.sql$/.test(f));
const paths = NOW.filter((f) => /insert into (public\.)?settlements[\s\S]{0,260}'fx', 'fx_close'/.test(R('supabase/sql/' + f)));
ok('FX 청산 경로 4종이 전부 settlements 로 간다 (전체 · 부분 · 손절익절 · 강제청산) = 이 트리거 한 곳', ['fx_close.sql', 'fx_close_partial.sql', 'fx_modify.sql', 'fx_stopout.sql'].every((f) => paths.includes(f)), paths.join());
ok('다른 파일이 옛 정산 함수를 되살리지 않는다', NOW.filter((f) => /create or replace function public\.apply_settlement_to_balance/i.test(R('supabase/sql/' + f))).join() === 'fx_negative_balance.sql');
// ② 미러
const run = (nbp, dep, closes) => { let bal = dep, led = dep, set = 0, paid = 0, open = closes.length; for (const p of closes) { open--; set += p; bal = +(bal + p).toFixed(2); if (nbp && bal < 0 && open === 0) { paid = -bal; led += paid; bal = 0; } } return { bal, paid, tie: Math.abs(bal - (led + set)) < 0.005 }; };
ok('급락 청산(-2002, 입금 1000): 옛 규칙 -1002 → 새 규칙 0 · 장부 일치', run(false, 1000, [-2002]).bal === -1002 && run(true, 1000, [-2002]).bal === 0 && run(true, 1000, [-2002]).tie);
ok('손실 먼저, 이익 나중(-2002, +2398): 채우지 않고 1396 (회사 돈 0)', run(true, 1000, [-2002, 2398]).bal === 1396 && run(true, 1000, [-2002, 2398]).paid === 0);
ok('평범한 손실은 그대로 (1000 - 100.5 = 899.5 · 회사 돈 0)', run(true, 1000, [-100.5]).bal === 899.5 && run(true, 1000, [-100.5]).paid === 0);
console.log(`\n${fail ? '🔴' : '🟢'} fx-negative-balance: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0);
