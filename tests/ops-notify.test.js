#!/usr/bin/env node
// 운영 알림 (신규 가입 · 입금 신청 · 출금 신청 → 운영자 메일) — 2026-12-01 사장님 "신규가입자 알림 출금 입금 알림을 … 으로 보내".
// 불변식:
//   ① 알림은 손님 흐름을 절대 막지 않는다 — 알림 호출이 터져도 players / requests INSERT 는 그대로 된다.
//   ② 알리는 것은 딱 셋: 진짜 가입 · 대기 중인 입금 신청 · 대기 중인 출금 신청. 이체·관리자가 넣은 행은 알리지 않는다.
//   ③ 돈 이동 0 — SQL 은 NEW 를 고치지 않고 다른 테이블에 쓰지 않는다. Edge 는 DB 에 닿지 않는다(메일만).
//   ④ 받는 사람은 운영자 한 명 — 호출 내용(payload)으로 수신자를 바꿀 수 없다. 관문 = CRON_SECRET (fail-closed).
//   ⑤ 같은 건 두 번 = 메일 한 통 (Idempotency-Key = ops-<kind>-<행 id>).
// SQL 은 **진짜 Postgres(PGlite)** 에서 실제 파일을 실행해 본다 (pg_net 자리는 호출을 기록하는 대역).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const R = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const edge = R('supabase/functions/ops-notify/index.ts'), sql = R('supabase/sql/ops_notify.sql'), cfg = R('supabase/config.toml');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*(\/\/|--).*$/gm, '').replace(/\s(\/\/|--) .*$/gm, '');

(async () => {
  // ── 내용(순수 함수) ──
  const F = await import('file://' + path.join(ROOT, 'supabase/functions/ops-notify/format.js'));
  const d = F.build({ kind: 'deposit', id: 'R-123', name: 'Kim Min', cust_id: 'P-1234', acct_no: 'FX-555', server: 'FX', amount: 10000, asset: 'USD', network: 'bank', at: '2026-12-01T22:15:00Z' });
  ok('입금: 제목에 금액·이름·고객번호 · 본문에 계좌·방법 · 라스베가스 시간', d && d.subject === 'Deposit request · $10,000.00 · Kim Min · P-1234' && /FX-555 · FX/.test(d.html) && /Dec 1, 2:15 PM \(Las Vegas\)/.test(d.html), d && d.subject);
  const w = F.build({ kind: 'withdraw', id: 'R-9', name: 'Lee', cust_id: 'P-2', amount: 2500.5, network: 'wallet', address: '0xSECRET-BANK-DETAILS' });
  ok('출금: 제목 "Withdrawal request" · 계좌/지갑 주소는 메일에 넣지 않는다', w && /^Withdrawal request · \$2,500\.50 · Lee · P-2$/.test(w.subject) && !/SECRET-BANK/.test(w.html));
  const s = F.build({ kind: 'signup', id: '42', name: 'Park', cust_id: 'P-7', email: 'p@example.com', country: 'KR' });
  ok('가입: 제목 "New signup" · 이메일·국가', s && s.subject === 'New signup · Park · P-7' && /p@example\.com/.test(s.html) && /KR/.test(s.html));
  ok('같은 건 = 같은 키 (멱등) · 종류/행이 다르면 다른 키', d.key === 'ops-deposit-R-123' && F.build({ kind: 'deposit', id: 'R-123', amount: 1 }).key === d.key && w.key !== d.key && s.key === 'ops-signup-42');
  ok('모르는 종류 · 빈 id 는 보내지 않는다 (transfer · bonus · 없음)', F.build({ kind: 'transfer', id: '1' }) === null && F.build({ kind: 'deposit', id: '' }) === null && F.build(null) === null && F.build({ kind: 'bonus', id: 'x' }) === null);
  const x = F.build({ kind: 'deposit', id: 'a b/../c', name: '<img src=x onerror=1>\r\nBcc: evil@example.com', cust_id: 'P"1', amount: 'NaN' });
  ok('손님이 넣은 글자는 무해하게: HTML 이스케이프 · 제목 줄바꿈 제거(헤더 주입 불가) · 키는 안전한 글자만 · 금액이 숫자가 아니면 —', !/<img/.test(x.html) && /&lt;img/.test(x.html) && !/[\r\n]/.test(x.subject) && /^ops-deposit-[A-Za-z0-9_.-]+$/.test(x.key) && /· — ·/.test(x.subject), x.subject);

  // ── Edge: 메일만 · 관문 · 수신자 고정 ──
  const ec = code(edge);
  ok('Edge 는 DB 에 닿지 않는다 (Supabase 클라이언트·REST·service key 없음) — 메일만 보낸다', !/createClient|rest\/v1|SERVICE_ROLE|SUPABASE_URL/.test(ec) && (ec.match(/fetch\(/g) || []).length === 1 && /https:\/\/api\.resend\.com\/emails/.test(ec));
  ok('관문 fail-closed: CRON_SECRET 없으면 503 · 토큰 틀리면 403 · 검사가 발송보다 먼저', /if \(!SECRET\) return json\([^)]*, 503\)/.test(ec) && /if \(token !== SECRET\) return json\([^)]*, 403\)/.test(ec) && ec.indexOf('token !== SECRET') < ec.indexOf('api.resend.com'));
  ok('받는 사람 = 환경 설정의 운영자 한 명 · payload 로 못 바꾼다 · 주소를 코드에 적지 않는다', /to: \[TO\]/.test(ec) && /Deno\.env\.get\("OPS_NOTIFY_EMAIL"\) \|\| Deno\.env\.get\("ALERT_EMAIL"\) \|\| ""/.test(ec) && !/p\.(to|email_to|recipient)/.test(ec) && !/[A-Za-z0-9._%+-]+@gmail\.com/.test(edge + sql + R('supabase/functions/ops-notify/format.js')));
  ok('받는 주소가 없으면 보내지 않는다 (503) · 멱등 키를 Resend 에 넘긴다', /recipient not configured/.test(ec) && /"Idempotency-Key": m\.key/.test(ec));
  ok('config.toml: ops-notify verify_jwt = false (트리거는 로그인 토큰 없이 부른다 — 관문은 CRON_SECRET) · 자동 배포 허용목록에는 없다', /\[functions\.ops-notify\][^\[]*verify_jwt\s*=\s*false/.test(cfg) && !/ops-notify/.test(R('.github/workflows/deploy-edge.yml')));

  // ── SQL 정적 ──
  const sc = code(sql);
  ok('SQL: AFTER INSERT 트리거 2개(players · requests) · 새 이름 — 기존 트리거를 지우거나 바꾸지 않는다', (sc.match(/create trigger/g) || []).length === 2 && /after insert on public\.players/.test(sc) && /after insert on public\.requests/.test(sc) && (sc.match(/drop trigger if exists (\w+)/g) || []).every((t) => /trg_ops_notify_/.test(t)));
  ok('SQL: 돈·상태에 쓰지 않는다 (insert/update/delete 문 0 · NEW 대입 0)', !/\b(insert into|update\s+\w|delete from)\b/i.test(sc) && !/NEW\.\w+\s*:=/.test(sc));
  ok('SQL: 두 함수 모두 예외를 삼킨다 (알림 실패가 가입·신청을 막지 못한다) · 출금 주소는 보내지 않는다', (sc.match(/exception when others then\s+return NEW;/g) || []).length === 2 && !/NEW\.address/.test(sc));
  ok('SQL: 시크릿은 자리표시자 — 실제 값이 리포에 없다', (sql.match(/token=<CRON_SECRET>/g) || []).length === 2 && !/token=[0-9a-f]{16,}/i.test(sql));

  // ── SQL 을 진짜 Postgres 에서 실행 ──
  const tryLoad = (base) => { try { return require(require.resolve('@electric-sql/pglite', { paths: [base] })).PGlite; } catch (_) { return null; } };
  const cache = path.join(os.tmpdir(), 'alpexa-pglite');
  let PGlite = tryLoad(ROOT) || tryLoad(cache);
  if (!PGlite) { try { fs.mkdirSync(cache, { recursive: true }); cp.execSync('npm install @electric-sql/pglite@0.6 --no-save --no-audit --no-fund', { cwd: cache, stdio: 'ignore', timeout: 120000 }); } catch (_) {} PGlite = tryLoad(cache); }
  if (!PGlite) {
    if (process.env.CI) ok('PGlite 를 불러올 수 있다 (CI 에서는 증명 없이 통과 금지)', false);
    else console.log('  ⏭️  ⚠️ SQL 실행 증명 생략 — PGlite 없음 (로컬). CI 에서는 실행된다.');
  } else {
    const db = new PGlite();
    const q = async (t, a) => (await db.query(t, a)).rows;
    await db.exec(`
      create schema net;
      create table net.calls(n serial primary key, url text, body jsonb);
      create table net.mode(boom boolean); insert into net.mode values (false);
      create function net.http_post(url text, headers jsonb, body jsonb) returns bigint language plpgsql as $f$
      begin if (select boom from net.mode) then raise exception 'pg_net is down'; end if;
        insert into net.calls(url, body) values (url, body); return 1; end;$f$;
      create table public.players(id bigserial primary key, cust_id text, name text, email text, auth_id uuid, country text);
      create table public.requests(local_id text primary key, cust_id text, name text, acct_no text, server text, type text, amount numeric, asset text, network text, address text, status text default 'pending');
    `);
    await db.exec(sql.replace(/create extension if not exists pg_net;/, ''));   // 대역이 그 자리를 채운다
    const trg = await q(`select tgname from pg_trigger where tgname like 'trg_ops_notify_%' order by 1`);
    ok('실제 파일이 그대로 실행된다 · 트리거 2개 설치 · 다시 실행해도 된다(재실행 안전)', trg.length === 2 && (await db.exec(sql.replace(/create extension if not exists pg_net;/, '')), true), trg);

    await q(`insert into players(cust_id,name,email,auth_id,country) values ('P-1','Kim','k@example.com','11111111-1111-1111-1111-111111111111','KR')`);
    await q(`insert into players(cust_id,name,email,auth_id) values ('P-SYS','system row',null,null)`);
    await q(`insert into requests(local_id,cust_id,name,acct_no,server,type,amount,asset,network,address) values ('R-1','P-1','Kim','FX-1','FX','deposit',10000,'USD','bank','')`);
    await q(`insert into requests(local_id,cust_id,name,acct_no,server,type,amount,asset,network,address) values ('R-2','P-1','Kim','FX-1','FX','withdraw',500,'USD','bank','SECRET BANK ACCT 123')`);
    await q(`insert into requests(local_id,cust_id,name,acct_no,server,type,amount,status) values ('R-3','P-1','Kim','FX-1','FX','transfer',50,'pending')`);
    await q(`insert into requests(local_id,cust_id,name,acct_no,server,type,amount,status) values ('R-4','P-1','Kim','CR-1','crypto','deposit',99,'approved')`);
    const calls = await q(`select body from net.calls order by n`), kinds = calls.map((c) => c.body.kind + ':' + c.body.id);
    ok('알리는 것은 딱 셋: 진짜 가입 1 · 입금 신청 1 · 출금 신청 1 (시스템 행 · 이체 · 관리자가 넣은 승인 완료 행은 조용)', kinds.length === 3 && kinds[0].startsWith('signup:') && kinds[1] === 'deposit:R-1' && kinds[2] === 'withdraw:R-2', kinds);
    ok('보내는 내용: 금액·이름·고객번호·계좌·방법 — 출금 계좌 정보는 보내지 않는다', calls[1].body.amount == 10000 && calls[1].body.name === 'Kim' && calls[1].body.cust_id === 'P-1' && calls[1].body.acct_no === 'FX-1' && !/SECRET BANK/.test(JSON.stringify(calls[2].body)), calls[2].body);
    const built = calls.map((c) => F.build(c.body));
    ok('트리거가 보낸 내용으로 메일이 만들어진다 (가입 · 입금 · 출금 제목)', built.every(Boolean) && /^New signup · Kim · P-1$/.test(built[0].subject) && /^Deposit request · \$10,000\.00/.test(built[1].subject) && /^Withdrawal request · \$500\.00/.test(built[2].subject), built.map((b) => b && b.subject));
    const before = await q(`select local_id, amount, status, type from requests order by local_id`);
    ok('트리거는 신청 행을 바꾸지 않는다 (금액·상태·종류 그대로)', before.length === 4 && before[0].amount == 10000 && before[0].status === 'pending' && before[3].status === 'approved', before);

    // ① 핵심: 알림이 터져도 손님 흐름은 그대로
    await q(`update net.mode set boom = true`);
    let err = '';
    try {
      await q(`insert into players(cust_id,name,email,auth_id) values ('P-2','Lee','l@example.com','22222222-2222-2222-2222-222222222222')`);
      await q(`insert into requests(local_id,cust_id,name,acct_no,server,type,amount) values ('R-5','P-2','Lee','FX-2','FX','deposit',7000)`);
      await q(`insert into requests(local_id,cust_id,name,acct_no,server,type,amount) values ('R-6','P-2','Lee','FX-2','FX','withdraw',100)`);
    } catch (e) { err = String(e.message); }
    const n = await q(`select (select count(*) from players)::int as p, (select count(*) from requests)::int as r, (select count(*) from net.calls)::int as c`);
    ok('알림 호출이 터져도(pg_net 장애) 가입·입금 신청·출금 신청은 그대로 저장된다 — 손님은 아무것도 모른다', err === '' && n[0].p === 3 && n[0].r === 6 && n[0].c === 3, { err, n: n[0] });
    await db.close();
  }
  console.log(`\n${fail ? '🔴' : '🟢'} ops-notify — ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('🔴 ops-notify crashed:', e && e.message); process.exit(1); });
