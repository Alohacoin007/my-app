#!/usr/bin/env node
// Alpexa — IB 포털 고객 연결 "요청 → 관리자 승인" 증명 (2026-12-06 사장님 "권장안으로 진행해")
// ============================================================================
// 진짜 Postgres(PGlite · pgcrypto) 위에 운영과 같은 정책 + agent_payout_guard.sql + agent_auth.sql + agent_auth_lockdown.sql 을
// 올린 뒤 supabase/sql/agent_link_requests.sql 을 **글자 그대로** 실행한다.
//
//   RED  (이 파일 전): IB 포털에서 연결 요청을 넣을 길이 없다 · 관리자가 한 고객을 두 IB 에 100%씩 연결할 수 있다(커미션 2번).
//   GREEN: IB 는 요청만(agent_links 직접 쓰기 불가) · 승인은 관리자만 · 한 고객 IB 몫 합 ≤ 100% (어느 길이든) ·
//          같은 요청 2번 = 1번 · 승인 2번 = 1번 · 번호 찍기 상한(대기 10건) · 내 요청만 보인다.
//
// 불변식: 한 고객에 연결된 IB 몫의 합 ≤ 100%.   실행: node tests/agent-link-requests.test.js (verify 게이트 자동 포함)
// ============================================================================
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const SQL = (f) => fs.readFileSync(path.join(ROOT, 'supabase', 'sql', f), 'utf8');

function loadPglite() {
  const tryLoad = (base) => { try {
    const m = require(require.resolve('@electric-sql/pglite', { paths: [base] }));
    const c = require(require.resolve('@electric-sql/pglite/contrib/pgcrypto', { paths: [base] }));
    return { PGlite: m.PGlite, pgcrypto: c.pgcrypto }; } catch (_) { return null; } };
  const cache = path.join(os.tmpdir(), 'alpexa-pglite');
  let got = tryLoad(ROOT) || tryLoad(cache);
  if (got) return got;
  try { fs.mkdirSync(cache, { recursive: true }); cp.execSync('npm install @electric-sql/pglite@0.6 --no-save --no-audit --no-fund', { cwd: cache, stdio: 'ignore', timeout: 120000 }); } catch (_) {}
  return tryLoad(cache);
}

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };

// 운영 스키마 중 이 기능이 쓰는 칸만 + Supabase 기본 권한 + 지금 정책 (tests/agent-auth.test.js 와 같은 바탕).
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
create policy agents_sel on public.agents for select using ( true );
create policy agents_write on public.agents for all to authenticated using ( public.is_admin() ) with check ( public.is_admin() );
create policy agent_links_sel on public.agent_links for select using ( true );
create policy agent_links_ins on public.agent_links for insert to authenticated with check ( public.is_admin() or public.owns_cust(cust_id) );
create policy agent_links_upd on public.agent_links for update using ( public.is_admin() ) with check ( public.is_admin() );
create policy agent_links_del on public.agent_links for delete using ( public.is_admin() );
create policy agent_payouts_sel on public.agent_payouts for select using ( true );
create policy agent_payouts_ins on public.agent_payouts for insert with check ( true );
create policy agent_payouts_upd on public.agent_payouts for update using ( public.is_admin() ) with check ( public.is_admin() );
create policy settlements_sel on public.settlements for select using ( true );
create policy players_sel on public.players for select using ( true );
`;
const SEED = `
insert into public.agents(code,name,email,pin,fx_per_lot,crypto_fee_pct,sports_net_pct) values
  ('AG-1001','Alice','alice@x.com','1234',5,20,30), ('AG-2002','Bob','bob@x.com','9876',5,20,30);
insert into public.players(cust_id,name) values ('P-1','Cara'),('P-5','Finn'),('P-6','Gus'),('P-9','Eve');
insert into public.agent_links(agent_code,cust_id,share) values ('AG-1001','P-1',100),('AG-2002','P-9',100);
`;
const tryq = async (db, sql, p) => { try { return { ok: true, r: await db.query(sql, p) }; } catch (e) { return { ok: false, e: e.message }; } };
const one = async (db, sql, p) => (await db.query(sql, p)).rows[0];
async function asRole(db, role, settings, fn) { await db.exec(`set role ${role}`); for (const [k, v] of Object.entries(settings || {})) await db.exec(`set ${k} = '${v}'`);
  try { return await fn(); } finally { await db.exec('reset role'); for (const k of Object.keys(settings || {})) await db.exec(`reset ${k}`); } }
const asAnon = (db, fn) => asRole(db, 'anon', {}, fn);
const asAdmin = (db, fn) => asRole(db, 'authenticated', { 'app.admin': '1' }, fn);
const asCust = (db, cust, fn) => asRole(db, 'authenticated', { 'app.cust': cust }, fn);

(async () => {
  const L = loadPglite();
  if (!L) { const ci = !!process.env.CI;
    console.log(`  ${ci ? '❌' : '⚠️ '} PGlite 를 불러오지 못함 — 연결 요청 증명을 돌리지 못했다${ci ? ' (CI: 증명 없이 통과 금지)' : ' (로컬 SKIP)'}`);
    console.log(`\n${ci ? '🔴' : '⚪'} agent-link-requests — 실행 안 됨`); process.exit(ci ? 1 : 0); }
  const db = new L.PGlite({ extensions: { pgcrypto: L.pgcrypto } });
  await db.exec(BASE); await db.exec(SQL('agent_payout_guard.sql')); await db.exec(SEED);
  await db.exec(SQL('agent_auth.sql')); await db.exec(SQL('agent_auth_lockdown.sql'));

  console.log('── RED: 이 파일 전 ──');
  {
    const none = await tryq(db, "select public.agent_request_link(gen_random_uuid(),'P-5')");
    ok('[전] IB 포털에서 연결 요청을 넣을 길이 없다 (함수 없음)', !none.ok && /does not exist/.test(none.e), none);
    const dbl = await asAdmin(db, () => tryq(db, "insert into public.agent_links(agent_code,cust_id,share) values ('AG-1001','P-9',100)"));
    ok('[전] 관리자가 한 고객(P-9, 이미 Bob 100%)을 Alice 에게도 100% 연결할 수 있다 = 커미션 2번 (이게 구멍)', dbl.ok, dbl.e);
    await db.exec("delete from public.agent_links where agent_code='AG-1001' and cust_id='P-9'");   // 원래대로
  }

  console.log('── GREEN: agent_link_requests.sql 실행 ──');
  await db.exec(SQL('agent_link_requests.sql'));
  await db.exec(SQL('agent_link_requests.sql'));   // 멱등
  const tA = (await asAnon(db, () => one(db, "select public.agent_login('AG-1001','1234') as j"))).j.token;
  const tB = (await asAnon(db, () => one(db, "select public.agent_login('AG-2002','9876') as j"))).j.token;
  const req = (tok, cust) => asAnon(db, () => one(db, 'select public.agent_request_link($1::uuid,$2) as j', [tok, cust])).then((r) => r.j);
  const decide = (id, ap, sh, note) => asAdmin(db, () => one(db, 'select public.agent_link_decide($1,$2,$3,$4) as j', [id, ap, sh == null ? 100 : sh, note || null])).then((r) => r.j);
  const links = async (cust) => (await db.query('select agent_code, share from public.agent_links where cust_id=$1 order by agent_code', [cust])).rows;

  {
    const twice = await one(db, "select count(*)::int n from pg_trigger where tgname='trg_agent_links_share_guard'");
    ok('SQL 을 두 번 돌려도 트리거 하나 (멱등)', twice.n === 1);
    const noSess = await req('00000000-0000-0000-0000-000000000000', 'P-5');
    ok('세션 없이 요청 → 거절 (session)', noSess.ok === false && noSess.error === 'session', noSess);
    ok('형식이 아닌 값 → 거절', (await req(tA, "x'; drop table agents;--")).ok === false);
    const nf = await req(tA, 'P-777');
    ok('없는 고객 → 거절', nf.ok === false && /No customer/.test(nf.error), nf);
    const mineAlready = await req(tA, 'P-1');
    ok('이미 내게 연결된 고객 → 거절', mineAlready.ok === false && /already linked to you/.test(mineAlready.error), mineAlready);

    const r1 = await req(tA, 'p-5');   // 소문자 입력
    const r2 = await req(tA, 'P-5');
    const rows = (await db.query("select id, agent_code, cust_id, status from public.agent_link_requests where cust_id='P-5'")).rows;
    ok('요청 접수: 소문자도 받아 서버의 고객 ID 로 저장 · 같은 요청 2번 = 1줄 (멱등)', r1.ok === true && !r1.duplicate && r2.ok === true && r2.duplicate === true && rows.length === 1 && rows[0].agent_code === 'AG-1001' && rows[0].cust_id === 'P-5' && rows[0].status === 'pending', { r1, r2, rows });
    ok('요청만으로는 연결되지 않는다 (agent_links 변화 0)', (await links('P-5')).length === 0);

    const direct = await asAnon(db, () => tryq(db, "insert into public.agent_links(agent_code,cust_id,share) values ('AG-1001','P-6',100)"));
    ok('IB(공개 키)는 agent_links 에 직접 쓰지 못한다', !direct.ok, direct);
    const directReq = await asAnon(db, () => tryq(db, "insert into public.agent_link_requests(agent_code,cust_id,status) values ('AG-1001','P-6','approved')"));
    ok('IB(공개 키)는 요청 테이블에도 직접 쓰지 못한다 (승인 위조 불가)', !directReq.ok, directReq);
    const peek = await asAnon(db, () => tryq(db, 'select * from public.agent_link_requests'));
    ok('공개 키로 요청 목록을 읽지 못한다', !peek.ok || peek.r.rows.length === 0, peek);
    const custPeek = await asCust(db, 'P-5', () => tryq(db, 'select * from public.agent_link_requests'));
    ok('손님 로그인으로도 요청 목록이 안 보인다 (관리자만)', custPeek.ok && custPeek.r.rows.length === 0, custPeek);

    await req(tB, 'P-6');
    const mineA = (await asAnon(db, () => one(db, 'select public.agent_link_requests_mine($1::uuid) as j', [tA]))).j;
    ok('내 요청 목록: 내 것만 (Alice 는 P-5 만 · Bob 의 P-6 은 안 보인다) · 고객 이름 없음', mineA.ok && mineA.requests.length === 1 && mineA.requests[0].cust_id === 'P-5' && !('name' in mineA.requests[0]), mineA);

    const id5 = rows[0].id;
    const notAdmin = await asAnon(db, () => tryq(db, 'select public.agent_link_decide($1,true,100,null) as j', [id5]));
    ok('공개 키는 승인 함수를 실행하지 못한다', !notAdmin.ok, notAdmin);
    const custDecide = await asCust(db, 'P-5', () => one(db, 'select public.agent_link_decide($1,true,100,null) as j', [id5]));
    ok('손님 로그인으로 승인 → not admin', custDecide.j.ok === false && custDecide.j.error === 'not admin', custDecide.j);
    ok('거절돼도 연결 0', (await links('P-5')).length === 0);

    const ap = await decide(id5, true, 100);
    const ap2 = await decide(id5, true, 100);
    ok('관리자 승인 → agent_links 1줄 (Alice · P-5 · 100%) · 승인 2번 = 1번', ap.ok && ap.status === 'approved' && ap2.ok && ap2.duplicate === true && JSON.stringify(await links('P-5')) === JSON.stringify([{ agent_code: 'AG-1001', share: '100' }]), { ap, ap2, l: await links('P-5') });
    const dash = (await asAnon(db, () => one(db, 'select public.agent_dashboard($1::uuid, null) as j', [tA]))).j;
    ok('승인 뒤 IB 대시보드의 고객 목록에 나온다', dash.ok && dash.customers.some((c) => c.cust_id === 'P-5'), dash.customers);

    // 불변식: 한 고객 IB 몫 합 ≤ 100%
    await req(tA, 'P-9');   // P-9 는 Bob 100%
    const id9 = (await one(db, "select id from public.agent_link_requests where agent_code='AG-1001' and cust_id='P-9' and status='pending'")).id;
    const over = await decide(id9, true, 100);
    ok('불변식: Bob 이 100% 가진 P-9 를 Alice 에게 100% 로 승인 → 거절 (합 200%)', over.ok === false && /exceed 100/.test(over.error) && (await links('P-9')).length === 1, over);
    const still = await one(db, 'select status from public.agent_link_requests where id=$1', [id9]);
    ok('거절된 승인은 요청을 pending 으로 둔다 (다시 결정 가능)', still.status === 'pending', still);
    const rej = await decide(id9, false, null, 'belongs to another IB');
    const mine2 = (await asAnon(db, () => one(db, 'select public.agent_link_requests_mine($1::uuid) as j', [tA]))).j;
    ok('관리자 거절 → 상태 rejected + 사유가 IB 에게 보인다 · 연결 0', rej.ok && rej.status === 'rejected' && mine2.requests.some((x) => x.cust_id === 'P-9' && x.status === 'rejected' && x.note === 'belongs to another IB') && (await links('P-9')).length === 1, { rej, mine2 });

    const adminDbl = await asAdmin(db, () => tryq(db, "insert into public.agent_links(agent_code,cust_id,share) values ('AG-1001','P-9',100)"));
    ok('불변식(백오피스 Link 길): 관리자가 직접 두 번째 IB 를 100% 로 넣어도 거절', !adminDbl.ok && /exceed 100/.test(adminDbl.e), adminDbl);
    const upd = await asAdmin(db, () => tryq(db, "update public.agent_links set share=50 where agent_code='AG-2002' and cust_id='P-9'"));
    const half = await asAdmin(db, () => tryq(db, "insert into public.agent_links(agent_code,cust_id,share) values ('AG-1001','P-9',50)"));
    ok('50% + 50% 는 된다 (합 100%)', upd.ok && half.ok && (await links('P-9')).length === 2, { upd, half });
    const bump = await asAdmin(db, () => tryq(db, "update public.agent_links set share=60 where agent_code='AG-1001' and cust_id='P-9'"));
    ok('불변식(수정 길): 50 → 60 으로 올리면 거절 (합 110%)', !bump.ok && /exceed 100/.test(bump.e), bump);
    const bad = await asAdmin(db, () => tryq(db, "insert into public.agent_links(agent_code,cust_id,share) values ('AG-1001','P-6',0)"));
    ok('몫 0% · 음수 · 100% 초과는 거절', !bad.ok, bad);
    const signup = await asCust(db, 'P-6', () => tryq(db, "insert into public.agent_links(agent_code,cust_id,share) values ('AG-2002','P-6',100)"));
    ok('가입 추천 코드 길은 그대로 된다 (손님 본인 · 첫 연결 100%)', signup.ok, signup.e);
    const tot = (await db.query('select cust_id, sum(s)::int t from (select cust_id, agent_code, max(coalesce(share,100)) s from public.agent_links group by 1,2) x group by 1 having sum(s) > 100')).rows;
    ok('끝난 뒤 몫 합이 100% 를 넘는 고객 0', tot.length === 0, tot);

    // 번호 찍기 상한
    await db.exec("insert into public.players(cust_id,name) select 'P-'||g, 'n'||g from generate_series(100,125) g");
    let accepted = 0, capped = null;
    for (let g = 100; g <= 125; g++) { const r = await req(tB, 'P-' + g); if (r.ok) accepted++; else { capped = r; break; } }
    ok('번호 찍기 상한: 대기 10건을 넘으면 더 못 넣는다 (Bob: 기존 대기 1 + 9건)', accepted === 9 && capped && /waiting for review/.test(capped.error), { accepted, capped });
  }
  console.log(`\n${fail ? '🔴' : '🟢'} agent-link-requests: ${pass} pass / ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('🔴 agent-link-requests crashed:', e.message); process.exit(1); });
