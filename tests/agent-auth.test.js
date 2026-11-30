#!/usr/bin/env node
// Alpexa — IB 포털 서버 로그인 증명 (2026-11-30 사장님 "보안부터 진행해")
// ============================================================================
// 진짜 Postgres(PGlite · pgcrypto) 위에 운영과 같은 정책(rls_money_lockdown.sql 의 agents/agent_links/
// agent_payouts 부분) + 실제 agent_payout_guard.sql 을 올린 뒤, 우리 SQL 파일을 **글자 그대로** 실행한다.
//
//   RED  (지금 운영 상태): 공개 키(anon)로 ① 모든 IB 의 PIN 조회 ② PIN 없이 남의 이름으로 출금 신청
//                         ③ 남의 출금 주소 조회 — 전부 된다.
//   1/2  agent_auth.sql 만: 옛 포털이 아직 돈다(배포 순서 안전) + 새 RPC 로그인 동작.
//   GREEN agent_auth_lockdown.sql 까지: ①②③ 막힘 · PIN 은 해시만 · 5번 틀리면 잠금 · 내 데이터만 ·
//        평생 수수료 == agent_commission_for · 출금 신청 멱등 · 한도 초과 거절 · 가입 화면 추천코드 확인.
//
// 실행: node tests/agent-auth.test.js   (verify 게이트 자동 포함)
// PGlite 를 못 불러오면: CI 에서는 🔴(증명 없이 통과 금지), 로컬은 크게 SKIP 표시.
// ============================================================================
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const SQL = (f) => fs.readFileSync(path.join(ROOT, 'supabase', 'sql', f), 'utf8');

function loadPglite() {
  const tryLoad = (base) => {
    try {
      const m = require(require.resolve('@electric-sql/pglite', { paths: [base] }));
      const c = require(require.resolve('@electric-sql/pglite/contrib/pgcrypto', { paths: [base] }));
      return { PGlite: m.PGlite, pgcrypto: c.pgcrypto };
    } catch (_) { return null; }
  };
  const cache = path.join(os.tmpdir(), 'alpexa-pglite');
  let got = tryLoad(ROOT) || tryLoad(cache);
  if (got) return got;
  try { fs.mkdirSync(cache, { recursive: true }); cp.execSync('npm install @electric-sql/pglite@0.6 --no-save --no-audit --no-fund', { cwd: cache, stdio: 'ignore', timeout: 120000 }); } catch (_) {}
  return tryLoad(cache);
}

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };

// 운영 스키마 중 이 기능이 쓰는 칸만 (코드가 실제로 읽고 쓰는 칸) + Supabase 기본 권한 + 지금 정책.
const BASE = `
create extension if not exists pgcrypto;
create role anon; create role authenticated;
grant usage on schema public to anon, authenticated;
create function public.is_admin() returns boolean language sql stable as $$ select coalesce(current_setting('app.admin', true),'') = '1' $$;
create function public.owns_cust(c text) returns boolean language sql stable as $$ select coalesce(current_setting('app.cust', true),'') = c $$;
create table public.agents (code text primary key, name text, email text, pin text not null, status text default 'active',
  fx_per_lot numeric, crypto_fee_pct numeric, sports_net_pct numeric, created_at timestamptz default now());
create table public.agent_links (id bigserial primary key, agent_code text, cust_id text, share numeric, created_at timestamptz default now());
create table public.agent_payouts (id bigserial primary key, agent_code text, amount numeric, method text, dest text,
  status text default 'pending', txid text, decided_at timestamptz, created_at timestamptz default now());
create table public.settlements (id bigserial primary key, cust_id text, server text, kind text, symbol text, stake numeric, pnl numeric, created_at timestamptz default now());
create table public.players (cust_id text primary key, name text, created_at timestamptz default now());
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
alter table public.agents enable row level security; alter table public.agent_links enable row level security;
alter table public.agent_payouts enable row level security; alter table public.settlements enable row level security;
alter table public.players enable row level security;
-- 지금 운영 정책 (rls_money_lockdown.sql 그대로 + settlements/players 공개 읽기 가정)
create policy agents_sel on public.agents for select using ( true );
create policy agents_write on public.agents for all to authenticated using ( public.is_admin() ) with check ( public.is_admin() );
create policy agent_links_sel on public.agent_links for select using ( true );
create policy agent_links_ins on public.agent_links for insert to authenticated with check ( public.is_admin() or public.owns_cust(cust_id) );
create policy agent_payouts_sel on public.agent_payouts for select using ( true );
create policy agent_payouts_ins on public.agent_payouts for insert with check ( true );
create policy agent_payouts_upd on public.agent_payouts for update using ( public.is_admin() ) with check ( public.is_admin() );
create policy settlements_sel on public.settlements for select using ( true );
create policy players_sel on public.players for select using ( true );
`;
const SEED = `
insert into public.agents(code,name,email,pin,fx_per_lot,crypto_fee_pct,sports_net_pct) values
  ('AG-1001','Alice','alice@x.com','1234',5,20,30), ('AG-2002','Bob','bob@x.com','9876',2,10,10);
insert into public.players(cust_id,name) values ('P-1','Cara'),('P-2','Dan'),('P-9','Eve');
insert into public.agent_links(agent_code,cust_id,share) values ('AG-1001','P-1',100),('AG-1001','P-2',50),('AG-2002','P-9',100);
insert into public.settlements(cust_id,server,kind,symbol,stake,pnl,created_at) values
  ('P-1','fx','fx_close','EURUSD',10,0, now() - interval '40 days'),
  ('P-1','fx','fx_close','EURUSD',20,0, now() - interval '2 days'),
  ('P-2','fx','fx_close','USDJPY',10,0, now() - interval '1 days'),
  ('P-1','crypto','crypto_fee','BTC',50,0, now() - interval '1 days'),
  ('P-2','sports','bet_lost','NBA',0,-100, now() - interval '3 days'),
  ('P-9','fx','fx_close','EURUSD',1000,0, now() - interval '1 days');
`;
// Alice 평생: fx (10+20)*1 + 10*0.5 = 35 lots ×$5 = 175 · crypto 50×20% = 10 · sports 100×0.5=50 ×30% = 15 → 200.00

async function asAnon(db, fn) { await db.exec('set role anon'); try { return await fn(); } finally { await db.exec('reset role'); } }
async function tryq(db, sql, p) { try { return { ok: true, r: await db.query(sql, p) }; } catch (e) { return { ok: false, e: e.message }; } }
const rpc = async (db, sql, p) => (await db.query(sql, p)).rows[0];

async function freshDb(L) { const db = new L.PGlite({ extensions: { pgcrypto: L.pgcrypto } }); await db.exec(BASE); await db.exec(SQL('agent_payout_guard.sql')); await db.exec(SEED); return db; }

(async () => {
  const L = loadPglite();
  if (!L) {
    const ci = !!process.env.CI;
    console.log(`  ${ci ? '❌' : '⚠️ '} PGlite 를 불러오지 못함 — 서버 로그인 증명을 돌리지 못했다${ci ? ' (CI: 증명 없이 통과 금지)' : ' (로컬 SKIP — 네트워크가 되는 곳에서 다시 돌릴 것)'}`);
    console.log(`\n${ci ? '🔴' : '⚪'} agent-auth — 실행 안 됨`); process.exit(ci ? 1 : 0);
  }

  // ── RED: 지금 운영 상태 ──
  console.log('── RED: 지금 운영 상태 (공개 키 = anon) ──');
  {
    const db = await freshDb(L);
    const pins = await asAnon(db, () => tryq(db, 'select code, pin from public.agents'));
    ok('[현재] anon 이 모든 IB 의 PIN 을 읽을 수 있다 (이게 구멍)', pins.ok && pins.r.rows.length === 2 && pins.r.rows.some((x) => x.pin === '1234'), pins);
    const forged = await asAnon(db, () => tryq(db, "insert into public.agent_payouts(agent_code,amount,method,dest) values ('AG-1001',60,'crypto','0xATTACKER')"));
    ok('[현재] anon 이 PIN 없이 남(AG-1001)의 이름으로 출금 신청을 넣을 수 있다 (이게 구멍)', forged.ok, forged.e);
    const dests = await asAnon(db, () => tryq(db, 'select agent_code, dest from public.agent_payouts'));
    ok('[현재] anon 이 남의 출금 주소를 읽을 수 있다 (이게 구멍)', dests.ok && dests.r.rows.length >= 1, dests);
  }

  // ── 1/2: agent_auth.sql 만 (배포 순서 안전) ──
  console.log('── 1/2: agent_auth.sql 만 실행 (새 화면 배포 전) ──');
  const db = await freshDb(L);
  await db.exec(SQL('agent_auth.sql'));
  await db.exec(SQL('agent_auth.sql'));   // 멱등: 두 번 돌려도 같아야
  {
    const old = await asAnon(db, () => tryq(db, "select pin from public.agents where code='AG-1001'"));
    ok('옛 포털이 아직 돈다 — 1/2 단계에서는 평문 PIN 을 지우지 않는다 (배포 순서 안전)', old.ok && old.r.rows[0] && old.r.rows[0].pin === '1234', old);
    const h = await db.query("select pin_hash from public.agents where code='AG-1001'");
    ok('기존 IB 의 PIN 해시가 채워졌다 (bcrypt)', /^\$2[aby]\$/.test(h.rows[0].pin_hash || ''), h.rows[0]);
    const lg = await asAnon(db, () => rpc(db, "select public.agent_login('AG-1001','1234') as j"));
    ok('새 RPC 로그인이 1/2 단계에서 이미 동작한다', lg.j.ok === true && /^[0-9a-f-]{36}$/.test(lg.j.token), lg.j);
    const twice = await db.query("select count(*)::int n from pg_trigger where tgname='trg_agent_hash_pin'");
    ok('SQL 을 두 번 돌려도 트리거·칸이 하나씩 (멱등)', twice.rows[0].n === 1);
  }

  // ── GREEN: lockdown 까지 ──
  console.log('── GREEN: agent_auth_lockdown.sql 까지 실행 ──');
  await db.exec(SQL('agent_auth_lockdown.sql'));
  await db.exec(SQL('agent_auth_lockdown.sql'));
  {
    const pins = await asAnon(db, () => tryq(db, 'select code, pin, pin_hash from public.agents'));
    ok('① anon 이 IB 목록·PIN·해시를 못 읽는다 (0줄)', pins.ok && pins.r.rows.length === 0, pins);
    const raw = await db.query('select count(*)::int n from public.agents where pin is not null');
    ok('① 평문 PIN 이 DB 에 하나도 없다 (해시만)', raw.rows[0].n === 0, raw.rows[0]);
    const forged = await asAnon(db, () => tryq(db, "insert into public.agent_payouts(agent_code,amount,method,dest) values ('AG-1001',60,'crypto','0xATTACKER')"));
    ok('② anon 이 남의 이름으로 출금 신청을 직접 넣을 수 없다', !forged.ok, forged);
    const dests = await asAnon(db, () => tryq(db, 'select dest from public.agent_payouts'));
    ok('③ anon 이 출금 주소를 못 읽는다 (0줄)', dests.ok && dests.r.rows.length === 0, dests);
    const links = await asAnon(db, () => tryq(db, 'select * from public.agent_links'));
    ok('anon 이 IB–고객 연결을 못 읽는다 (0줄)', links.ok && links.r.rows.length === 0, links);
    const comm = await asAnon(db, () => tryq(db, "select public.agent_commission_for('AG-2002')"));
    ok('④ anon 이 아무 코드로 남의 수수료를 조회할 수 없다 (실행 권한 회수)', !comm.ok, comm);
    const helper = await asAnon(db, () => tryq(db, "select public.agent_from_token('00000000-0000-0000-0000-000000000000')"));
    ok('내부 도우미(agent_from_token)는 손님이 직접 못 부른다', !helper.ok, helper);
  }
  {
    // 로그인
    const bad = await asAnon(db, () => rpc(db, "select public.agent_login('AG-1001','0000') as j"));
    const ghost = await asAnon(db, () => rpc(db, "select public.agent_login('AG-9999','0000') as j"));
    ok('틀린 PIN · 없는 코드 = 같은 답("invalid") — 코드가 있는지 알려주지 않는다', bad.j.error === 'invalid' && ghost.j.error === 'invalid' && !bad.j.token, { bad: bad.j, ghost: ghost.j });
    const byMail = await asAnon(db, () => rpc(db, "select public.agent_login('ALICE@x.com','1234') as j"));
    ok('이메일(대소문자 무관)로도 로그인된다', byMail.j.ok === true && byMail.j.agent.code === 'AG-1001', byMail.j);
    const tries = [];
    for (let i = 0; i < 5; i++) tries.push((await asAnon(db, () => rpc(db, "select public.agent_login('AG-2002','1111') as j"))).j.error);
    ok('틀린 PIN 1~4번째 = invalid, 5번째 = 잠금 시작', JSON.stringify(tries.slice(0, 4)) === '["invalid","invalid","invalid","invalid"]' && tries[4] === 'invalid', tries);
    const locked = await asAnon(db, () => rpc(db, "select public.agent_login('AG-2002','9876') as j"));
    ok('5번 틀리면 15분 잠금 — 그 뒤엔 맞는 PIN 도 거절', locked.j.error === 'locked', locked.j);
    await db.query("update public.agent_login_attempts set locked_until = now() - interval '1 second' where key='ag-2002'");
    const after = await asAnon(db, () => rpc(db, "select public.agent_login('AG-2002','9876') as j"));
    ok('잠금 시간이 지나면 맞는 PIN 으로 다시 들어간다', after.j.ok === true, after.j);
    const att = await asAnon(db, () => tryq(db, 'select * from public.agent_login_attempts'));
    const ses = await asAnon(db, () => tryq(db, 'select * from public.agent_sessions'));
    ok('세션·실패기록 테이블은 손님이 직접 못 읽는다', !att.ok && !ses.ok, { att: att.e, ses: ses.e });

    // 대시보드
    const A = (await asAnon(db, () => rpc(db, "select public.agent_login('AG-1001','1234') as j"))).j.token;
    const B = (await asAnon(db, () => rpc(db, "select public.agent_login('AG-2002','9876') as j"))).j.token;
    const d = (await asAnon(db, () => rpc(db, 'select public.agent_dashboard($1, null) as j', [A]))).j;
    const custs = d.customers.map((c) => c.cust_id).sort();
    ok('대시보드 = 내 고객만 (Alice: P-1·P-2 · Bob 의 P-9 없음)', d.ok && JSON.stringify(custs) === '["P-1","P-2"]', custs);
    ok('대시보드 거래 목록에 남의 고객 거래가 없다', d.trades.length > 0 && d.trades.every((t) => t.cust_id !== 'P-9'), d.trades.map((t) => t.cust_id));
    ok('대시보드에 PIN·해시가 없다', !/pin/i.test(JSON.stringify(d.agent)), d.agent);
    const truth = (await db.query("select public.agent_commission_for('AG-1001') as v")).rows[0].v;
    ok('평생 수수료 = 서버 공식(agent_commission_for) 그대로 = $200.00 (진실은 한 곳)', +d.lifetime.total === +truth && +truth === 200, { dash: d.lifetime.total, truth });
    ok('상품별 나눔이 합계와 맞다 (FX 175 · 크립토 10 · 스포츠 15)', +d.lifetime.c_fx === 175 && +d.lifetime.c_crypto === 10 && +d.lifetime.c_sports === 15, d.lifetime);
    const d7 = (await asAnon(db, () => rpc(db, "select public.agent_dashboard($1, now() - interval '7 days') as j", [A]))).j;
    ok('기간 필터: 최근 7일은 40일 전 거래를 뺀다 (FX 25 lots → $125 · 합계 $150)', +d7.period.c_fx === 125 && +d7.period.total === 150, d7.period);
    const dB = (await asAnon(db, () => rpc(db, 'select public.agent_dashboard($1, null) as j', [B]))).j;
    ok('Bob 의 토큰으로는 Bob 데이터만', dB.agent.code === 'AG-2002' && dB.customers.length === 1 && dB.customers[0].cust_id === 'P-9');
    const noTok = (await asAnon(db, () => rpc(db, "select public.agent_dashboard('00000000-0000-0000-0000-000000000000', null) as j"))).j;
    ok('가짜 토큰 = 아무것도 안 준다', noTok.ok === false && noTok.error === 'session', noTok);

    // 출금 신청
    const req = (amt, ref, m = 'crypto', dest = '0x' + 'a'.repeat(40)) => asAnon(db, () => rpc(db, 'select public.agent_request_payout($1,$2,$3,$4,$5) as j', [A, amt, m, dest, ref]));
    const r1 = (await req(60, 'R-1')).j, r2 = (await req(60, 'R-1')).j;
    const n1 = (await db.query("select count(*)::int n, max(agent_code) c, max(status) s from public.agent_payouts where client_ref='R-1'")).rows[0];
    ok('출금 신청: 같은 버튼 두 번 = 한 줄 (멱등) · 코드는 세션에서(AG-1001) · pending', r1.ok && r2.ok && r2.duplicate && n1.n === 1 && n1.c === 'AG-1001' && n1.s === 'pending', { r1, r2, n1 });
    const tooBig = (await req(500, 'R-2')).j;
    ok('출금 신청: 번 수수료보다 많으면 서버가 거절 (기존 가드 그대로)', tooBig.ok === false && /exceeds/i.test(tooBig.error), tooBig);
    const small = (await req(20, 'R-3')).j;
    ok('출금 신청: $50 미만 거절', small.ok === false && /Minimum/i.test(small.error), small);
    const badAddr = (await req(60, 'R-4', 'crypto', '0xNOPE')).j;
    ok('출금 신청: 잘못된 USDT 주소 거절', badAddr.ok === false, badAddr);
    const out = (await asAnon(db, () => rpc(db, 'select public.agent_logout($1) as j', [A]))).j;
    const afterOut = (await asAnon(db, () => rpc(db, 'select public.agent_dashboard($1, null) as j', [A]))).j;
    ok('로그아웃하면 그 토큰은 끝', out.ok && afterOut.ok === false, afterOut);
    await db.query("update public.agent_sessions set expires_at = now() - interval '1 second' where agent_code='AG-2002'");
    const expired = (await asAnon(db, () => rpc(db, 'select public.agent_dashboard($1, null) as j', [B]))).j;
    ok('만료된 세션은 거절', expired.ok === false, expired);

    // 가입 화면 추천 코드
    const v1 = (await asAnon(db, () => rpc(db, "select public.agent_ref_valid('ag-1001') as v"))).v;
    const v2 = (await asAnon(db, () => rpc(db, "select public.agent_ref_valid('AG-9999') as v"))).v;
    ok('가입 화면: 추천 코드 있음/없음만 알려준다 (대소문자 무관)', v1 === true && v2 === false, { v1, v2 });

    // 백오피스 (관리자)
    await db.exec("set app.admin = '1'");
    await db.query("insert into public.agents(code,name,email,pin) values ('AG-3003','Cy','cy@x.com','5555')");
    await db.query("update public.agents set pin='7777' where code='AG-1001'");
    const adm = await db.query("select code, pin, pin_hash from public.agents where code in ('AG-3003','AG-1001') order by code");
    await db.exec("reset app.admin");
    ok('백오피스가 PIN 을 넣으면 해시만 저장 (평문 칸은 비움) — 백오피스 코드 변경 없이', adm.rows.every((x) => x.pin === null && /^\$2/.test(x.pin_hash)), adm.rows);
    const newPin = (await asAnon(db, () => rpc(db, "select public.agent_login('AG-1001','7777') as j"))).j;
    const oldPin = (await asAnon(db, () => rpc(db, "select public.agent_login('AG-1001','1234') as j"))).j;
    ok('PIN 재설정 후: 새 PIN 만 통한다', newPin.ok === true && oldPin.ok === false, { newPin, oldPin });
  }

  console.log(`\n${fail ? '🔴' : '🟢'} agent-auth — ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  ❌ 실행 오류: ' + e.message); console.log('\n🔴 agent-auth'); process.exit(1); });
