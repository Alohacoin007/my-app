#!/usr/bin/env node
// Alpexa — Alpi 신호 기록 장치 증명 (2026-11-30 사장님 "신호 엔진 진행해")
// 진짜 Postgres(PGlite) 위에 supabase/sql/signals.sql 을 **글자 그대로** 실행하고, 약속을 공격한다.
//
// INVARIANT: 한 종목에 하루 신호는 하나. 결과가 나오기 전에 한 번만 기록되고, 그 뒤로는 수정·삭제 불가.
//   채점은 딱 한 번 · 결과는 가격으로 **서버가 계산한 것과 같아야** 하고 · 채점 봉은 기록 시각 이후에 시작한 봉.
//   손님(anon/authenticated)은 읽기만. 쓰기는 서버(엔진)만.
// 실행: node tests/signals-sql.test.js   (verify 게이트 자동 포함 · PGlite 못 불러오면 CI 🔴 / 로컬 SKIP)
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const SQLF = path.join(ROOT, 'supabase', 'sql', 'signals.sql');

function loadPglite() {
  const tryLoad = (base) => { try { return require(require.resolve('@electric-sql/pglite', { paths: [base] })).PGlite; } catch (_) { return null; } };
  const cache = path.join(os.tmpdir(), 'alpexa-pglite');
  let P = tryLoad(ROOT) || tryLoad(cache); if (P) return P;
  try { fs.mkdirSync(cache, { recursive: true }); cp.execSync('npm install @electric-sql/pglite@0.6 --no-save --no-audit --no-fund', { cwd: cache, stdio: 'ignore', timeout: 120000 }); } catch (_) {}
  return tryLoad(cache);
}
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const tryq = async (db, sql, p) => { try { return { ok: true, r: await db.query(sql, p) }; } catch (e) { return { ok: false, e: e.message }; } };
const asRole = async (db, role, fn) => { await db.exec('set role ' + role); try { return await fn(); } finally { await db.exec('reset role'); } };

(async () => {
  const PGlite = loadPglite();
  if (!PGlite) { const ci = !!process.env.CI; console.log(`  ${ci ? '❌' : '⚠️ '} PGlite 를 불러오지 못함 — 신호 기록 증명을 못 돌렸다`); console.log(`\n${ci ? '🔴' : '⚪'} signals-sql — 실행 안 됨`); process.exit(ci ? 1 : 0); }
  if (!fs.existsSync(SQLF)) { ok('supabase/sql/signals.sql 이 있다', false, 'missing'); console.log(`\n🔴 signals-sql — ${pass} pass, ${fail} fail`); process.exit(1); }

  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; grant usage on schema public to anon, authenticated;`);
  await db.exec(fs.readFileSync(SQLF, 'utf8'));
  await db.exec(fs.readFileSync(SQLF, 'utf8'));     // 멱등: 두 번 돌려도 같아야
  // Supabase 기본 권한 흉내 (이 파일이 회수해야 하는 것)
  const ins = (sym, bar, side, price, extra = '') => tryq(db, `insert into public.signals(symbol,room,bar_date,side,price,ma20,mom5,reason,rule_version${extra ? ',' + extra.split('=')[0] : ''})
      values ($1,'crypto',$2,$3,$4,100,1,'test reason','v0-ma20-mom5'${extra ? ',' + extra.split('=')[1] : ''}) returning *`, [sym, bar, side, price]);

  // ── 기록 ──
  const a = await ins('BTC', '2026-11-27', 'BUY', 100);
  ok('서버(엔진)는 신호를 기록할 수 있다', a.ok && a.r.rows[0].id, a.e);
  const dup = await ins('BTC', '2026-11-27', 'SELL', 100);
  ok('같은 종목·같은 날 두 번째 신호는 저장 불가 (하루 하나)', !dup.ok, dup.e);
  const future = await ins('ETH', '2099-01-01', 'BUY', 100);
  ok('아직 오지 않은 날짜의 신호는 저장 불가', !future.ok, future.e);
  const graded = await ins('SOL', '2026-11-27', 'BUY', 100, "outcome='RIGHT'");
  ok('기록할 때 결과를 미리 넣을 수 없다 (결과는 나중에 채점으로만)', !graded.ok, graded.e);
  const back = await tryq(db, `insert into public.signals(symbol,room,bar_date,side,price,reason,rule_version,created_at) values ('ETH','crypto','2026-11-20','BUY',100,'r','v0',now() - interval '10 days') returning created_at`);
  ok('기록 시각을 과거로 위조할 수 없다 (created_at = 서버의 지금)', back.ok && Date.now() - new Date(back.r.rows[0].created_at).getTime() < 60e3, back);
  const badSide = await ins('SOL', '2026-11-26', 'MAYBE', 100);
  ok('BUY·SELL·WAIT 밖의 신호는 저장 불가', !badSide.ok);
  const badRoom = await tryq(db, `insert into public.signals(symbol,room,bar_date,side,price,reason,rule_version) values ('X','casino','2026-11-20','BUY',100,'r','v0')`);
  ok('방은 stocks·crypto·forex 만', !badRoom.ok);
  const badPx = await ins('SOL', '2026-11-25', 'BUY', 0);
  ok('가격 0 이하는 저장 불가 (가짜 가격 금지)', !badPx.ok);

  // ── 수정·삭제 불가 ──
  const id = a.r.rows[0].id, created = new Date(a.r.rows[0].created_at).getTime();
  const edit = await tryq(db, `update public.signals set side='SELL' where id=$1`, [id]);
  ok('기록된 신호의 방향을 바꿀 수 없다', !edit.ok, edit.e);
  const editPx = await tryq(db, `update public.signals set price=99 where id=$1`, [id]);
  ok('기록된 신호의 가격을 바꿀 수 없다', !editPx.ok, editPx.e);
  const del = await tryq(db, `delete from public.signals where id=$1`, [id]);
  ok('신호를 지울 수 없다 (서버도 못 지움)', !del.ok, del.e);

  // ── 채점 ──
  const exitOpen = (ms) => new Date(created + ms).toISOString();
  const early = await tryq(db, `update public.signals set exit_price=105, exit_bar_open=$2, exit_bar_date='2026-11-28', outcome='RIGHT' where id=$1`, [id, exitOpen(-3600e3)]);
  ok('기록 전에 이미 시작한 봉으로는 채점 불가 (이미 본 움직임 금지)', !early.ok, early.e);
  const lie = await tryq(db, `update public.signals set exit_price=95, exit_bar_open=$2, exit_bar_date='2026-11-29', outcome='RIGHT' where id=$1`, [id, exitOpen(3600e3)]);
  ok('결과를 거짓으로 적을 수 없다 (BUY 100 → 95 인데 RIGHT ✗)', !lie.ok, lie.e);
  const good = await tryq(db, `update public.signals set exit_price=95, exit_bar_open=$2, exit_bar_date='2026-11-29', outcome='WRONG' where id=$1 returning graded_at`, [id, exitOpen(3600e3)]);
  ok('맞는 채점은 들어간다 (BUY 100 → 95 = WRONG · 틀린 것도 기록)', good.ok && good.r.rows[0].graded_at, good.e);
  const regrade = await tryq(db, `update public.signals set exit_price=110, outcome='RIGHT' where id=$1`, [id]);
  ok('한 번 채점한 신호는 다시 채점할 수 없다', !regrade.ok, regrade.e);
  const w = await ins('ETH', '2026-11-27', 'WAIT', 100);
  const wg = await tryq(db, `update public.signals set exit_price=130, exit_bar_open=$2, exit_bar_date='2026-11-29', outcome='SKIP' where id=$1`, [w.r.rows[0].id, new Date(Date.now() + 1000).toISOString()]);
  const wr = await tryq(db, `update public.signals set exit_price=130, exit_bar_open=$2, exit_bar_date='2026-11-29', outcome='RIGHT' where id=$1`, [w.r.rows[0].id, new Date(Date.now() + 1000).toISOString()]);
  ok('WAIT 은 SKIP 으로만 마감 (점수에 안 셈)', wg.ok && !wr.ok, { wg: wg.e, wr: wr.e });

  // ── 손님은 읽기만 ──
  for (const role of ['anon', 'authenticated']) {
    const rd = await asRole(db, role, () => tryq(db, 'select symbol, side, outcome from public.signals'));
    const wr2 = await asRole(db, role, () => tryq(db, `insert into public.signals(symbol,room,bar_date,side,price,reason,rule_version) values ('NVDA','stocks','2026-11-26','BUY',1,'r','v0')`));
    const up2 = await asRole(db, role, () => tryq(db, `update public.signals set outcome='RIGHT' where symbol='BTC'`));
    ok(`${role}: 읽기 O · 쓰기/수정 X`, rd.ok && rd.r.rows.length >= 2 && !wr2.ok && !up2.ok, { rd: rd.e, wr: wr2.ok, up: up2.ok });
  }
  const cnt = await db.query("select count(*)::int n from pg_trigger where tgrelid = 'public.signals'::regclass and not tgisinternal");
  ok('SQL 을 두 번 돌려도 트리거가 겹치지 않는다 (멱등)', cnt.rows[0].n === 2, cnt.rows[0]);

  console.log(`\n${fail ? '🔴' : '🟢'} signals-sql — ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  ❌ 실행 오류: ' + e.message); console.log('\n🔴 signals-sql'); process.exit(1); });
