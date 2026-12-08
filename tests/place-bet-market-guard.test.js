#!/usr/bin/env node
// place_bet — 마켓 가격 관문 (2026-12-07 사장님 "5번 승인"):
//   ① 암시확률 합이 100% 미만인 마켓은 받지 않는다  ② 어느 한쪽 배당이 ±10000 이상인 마켓은 받지 않는다.
//
// 무슨 일이었나: sports-games 는 승패(ml)·1X2 의 각 선택지를 **서로 다른 북의 최고가**로 고른다. 그래서 가끔
//   합이 100% 미만인 마켓이 나온다(2026-11-24 Feyenoord–Porto 98.1% · 2026-12-07 NHL +275/−273 99.9%) —
//   양쪽에 나눠 걸면 손님이 무조건 이긴다. 피드의 가드는 95% 라 95~100% 는 통과했다.
//   또 −100000/+12000 · −50000/+7000 같은 극단 배당도 그대로 받았다.
// 불변식: **place_bet 은 "합 ≥ 100% 이고 모든 선택지가 ±10000 안"인 마켓의 leg 만 받는다.** (승패 · 스프레드 · 토탈 · 1X2)
//   · 가격을 고치지 않는다 — 거절만 한다(오즈 불변식: 라인 생성·수정 금지).
//   · 골프 우승자(outright)는 제외: 선택지가 수십 개라 +10000 이상이 정상이고, 합은 늘 100% 를 크게 넘는다.
//   · 판단은 **서버 가격(live_games)** 으로만 — 클라가 보낸 배당은 여전히 무시.
//   · 묶음(팔레이)은 leg 하나라도 걸리면 전체 거절. 거절되면 돈은 한 푼도 움직이지 않는다.
// 진짜 Postgres(PGlite) 위에서 supabase/sql/place_bet_server_odds.sql 을 **그대로** 실행한다.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const SQLF = fs.readFileSync(path.join(ROOT, 'supabase', 'sql', 'place_bet_server_odds.sql'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
function loadPglite() {
  const tryLoad = (base) => { try { return require(require.resolve('@electric-sql/pglite', { paths: [base] })).PGlite; } catch (_) { return null; } };
  const cache = path.join(os.tmpdir(), 'alpexa-pglite');
  let got = tryLoad(ROOT) || tryLoad(cache);
  if (got) return got;
  try { fs.mkdirSync(cache, { recursive: true }); cp.execSync('npm install @electric-sql/pglite@0.6 --no-save --no-audit --no-fund', { cwd: cache, stdio: 'ignore', timeout: 120000 }); } catch (_) {}
  return tryLoad(cache);
}
const BASE = `
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
create table players (id uuid primary key, auth_id uuid, cust_id text);
create table accounts (acct_no text primary key, server text, player_id uuid, balance numeric default 0);
create table positions (id bigserial primary key, cust_id text, acct_no text, server text, kind text, local_id text, symbol text, side text,
  stake numeric, potential numeric, status text, game text, pick text, odds numeric, size int, meta jsonb);
create table ledger (id bigserial primary key, acct_no text, cust_id text, server text, kind text, amount numeric, ref text unique);
create table controls (key text primary key, val text);
create table pricing (server text primary key, spread_mult numeric);
create table live_games (id text primary key, data jsonb);
create table game_locks (gid text primary key);
insert into players values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'P-1001');
insert into accounts values ('SP-1', 'sports', '11111111-1111-1111-1111-111111111111', 1000);
`;
// 서버 보드 — 실제로 본 모양들
const GAMES = [
  { gid: 'OK_ML', oddsReal: true, ml: [{ sel: 'A ML', am: -140 }, { sel: 'B ML', am: 120 }],
    spread: [{ sel: 'A -3.5', am: -110 }, { sel: 'B +3.5', am: -110 }], total: [{ sel: 'Over 220.5', am: -110 }, { sel: 'Under 220.5', am: -110 }] },
  { gid: 'OK_2', oddsReal: true, ml: [{ sel: 'C ML', am: -200 }, { sel: 'D ML', am: 170 }] },
  { gid: 'FAIR', oddsReal: true, ml: [{ sel: 'E ML', am: -233 }, { sel: 'F ML', am: 233 }] },                      // 정확히 100.0% — 경계
  { gid: 'NHL_999', oddsReal: true, ml: [{ sel: 'G ML', am: 275 }, { sel: 'H ML', am: -273 }] },                   // 2026-12-07 아침 점검 실측: 99.9%
  { gid: 'SOC_981', oddsReal: true, threeWay: [{ sel: 'Feyenoord ML', am: 230 }, { sel: 'Draw', am: 360 }, { sel: 'Porto ML', am: 117 }] },   // 2026-11-24 실측: 98.1%
  { gid: 'SOC_OK', oddsReal: true, threeWay: [{ sel: 'Argentina ML', am: -283 }, { sel: 'Draw', am: 400 }, { sel: 'Egypt ML', am: 1075 }] },
  { gid: 'X_100K', oddsReal: true, ml: [{ sel: 'I ML', am: -100000 }, { sel: 'J ML', am: 12000 }] },                // 실측 100.7%
  { gid: 'X_50K', oddsReal: true, ml: [{ sel: 'K ML', am: -50000 }, { sel: 'L ML', am: 7000 }] },                   // 실측 101.2%
  { gid: 'X_10K', oddsReal: true, ml: [{ sel: 'M ML', am: -10000 }, { sel: 'N ML', am: 4000 }] },                   // 경계: 정확히 10000 → 거절
  { gid: 'X_9K', oddsReal: true, ml: [{ sel: 'O ML', am: -9000 }, { sel: 'P ML', am: 3300 }] },                     // 9000 → 통과
  { gid: 'MIX', oddsReal: true, ml: [{ sel: 'Q ML', am: -20000 }, { sel: 'R ML', am: 5000 }],                       // 승패는 극단, 스프레드는 정상
    spread: [{ sel: 'Q -24.5', am: -110 }, { sel: 'R +24.5', am: -110 }] },
  { gid: 'SP_BAD', oddsReal: true, spread: [{ sel: 'S -3.5', am: 105 }, { sel: 'T +3.5', am: 105 }] },              // 스프레드 합 97.6%
  { gid: 'ONE', oddsReal: true, ml: [{ sel: 'U ML', am: -150 }] },                                                   // 한쪽만 있는 마켓
  { gid: 'GOLF_1', oddsReal: true, outright: [{ sel: 'Scottie Scheffler', am: 450 }, { sel: 'Longshot Larry', am: 50000 }] },   // 골프: +50000 정상 · 합 18%
];

(async () => {
  const PGlite = loadPglite();
  if (!PGlite) { console.log('  ⏭️  PGlite 를 불러오지 못했다 — 실행 생략'); console.log(`\n${fail ? '🔴' : '🟢'} place-bet-market-guard: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); }
  const db = new PGlite();
  try {
    await db.exec(BASE);
    await db.exec(SQLF);
    await db.query(`insert into live_games values ('all', $1::jsonb)`, [JSON.stringify(GAMES)]);
    await db.exec(`select set_config('app.uid', '22222222-2222-2222-2222-222222222222', false)`);
    let seq = 0;
    const bet = async (legs, stake) => { const id = 'b' + (++seq);
      const r = await db.query(`select place_bet('SP-1', $1, 0, 'x', $2, $3::jsonb) as r`, [stake || 10, id, JSON.stringify({ legs })]); return Object.assign({ id }, r.rows[0].r); };
    const L = (gid, market, sel, am) => ({ gid, market, sel, am: am == null ? 100 : am });
    const money = async () => { const a = await db.query(`select balance from accounts where acct_no='SP-1'`), l = await db.query(`select count(*)::int n, coalesce(sum(amount),0)::float s from ledger`), p = await db.query(`select count(*)::int n from positions`);
      return { n: l.rows[0].n, s: l.rows[0].s, pos: p.rows[0].n }; };

    // ── 정상 마켓은 그대로 받는다 (회귀 없음) ──
    const a1 = await bet([L('OK_ML', 'Moneyline', 'B ML')], 20);
    ok('정상 승패 −140/+120 (103.8%) → 접수 · 지급액 = 서버 가격 ($20 × 2.2 = $44)', a1.ok === true && +a1.potential === 44, a1);
    const a2 = await bet([L('OK_ML', 'Spread', 'A -3.5')]), a3 = await bet([L('OK_ML', 'Total', 'Over 220.5')]), a4 = await bet([L('SOC_OK', '1X2', 'Draw')]);
    ok('정상 스프레드 · 토탈 · 1X2 → 접수', a2.ok === true && a3.ok === true && a4.ok === true, [a2, a3, a4]);
    const a5 = await bet([L('FAIR', 'Moneyline', 'F ML')]);
    ok('합이 정확히 100.0% (−233/+233) → 접수 (경계는 통과)', a5.ok === true, a5);
    const a6 = await bet([L('X_9K', 'Moneyline', 'P ML')]);
    ok('−9000/+3300 → 접수 (±10000 안)', a6.ok === true, a6);
    const a7 = await bet([L('GOLF_1', 'Outright', 'Longshot Larry')]);
    ok('골프 우승자 +50000 → 접수 (outright 는 이 관문 제외)', a7.ok === true, a7);
    const before = await money();

    // ── ① 합 100% 미만 ──
    const b1 = await bet([L('NHL_999', 'Moneyline', 'G ML')]), b2 = await bet([L('NHL_999', 'Moneyline', 'H ML')]);
    ok('승패 +275/−273 (99.9%) → 양쪽 다 거절', b1.ok === false && b2.ok === false && b1.code === 'MKT_SUM' && b2.code === 'MKT_SUM', [b1, b2]);
    const b3 = await bet([L('SOC_981', '1X2', 'Draw')]), b4 = await bet([L('SOC_981', '1X2', 'Porto ML')]);
    ok('1X2 +230/+360/+117 (98.1%) → 세 선택지 어느 것도 거절', b3.ok === false && b4.ok === false && b3.code === 'MKT_SUM', [b3, b4]);
    const b5 = await bet([L('SP_BAD', 'Spread', 'S -3.5')]);
    ok('스프레드 +105/+105 (97.6%) → 거절', b5.ok === false && b5.code === 'MKT_SUM', b5);
    const b6 = await bet([L('ONE', 'Moneyline', 'U ML')]);
    ok('한쪽만 있는 마켓(합 60%) → 거절', b6.ok === false && b6.code === 'MKT_SUM', b6);

    // ── ② 극단 배당 ──
    const c1 = await bet([L('X_100K', 'Moneyline', 'J ML')]), c2 = await bet([L('X_100K', 'Moneyline', 'I ML')]);
    ok('−100000/+12000 → 양쪽 다 거절', c1.ok === false && c2.ok === false && c1.code === 'MKT_EXTREME' && c2.code === 'MKT_EXTREME', [c1, c2]);
    const c3 = await bet([L('X_50K', 'Moneyline', 'L ML')]);
    ok('−50000/+7000 → 거절 (한쪽만 ±10000 을 넘어도 마켓 전체)', c3.ok === false && c3.code === 'MKT_EXTREME', c3);
    const c4 = await bet([L('X_10K', 'Moneyline', 'N ML')]);
    ok('−10000/+4000 → 거절 (정확히 10000 은 거절)', c4.ok === false && c4.code === 'MKT_EXTREME', c4);
    const c5 = await bet([L('MIX', 'Moneyline', 'R ML')]), c6 = await bet([L('MIX', 'Spread', 'R +24.5')]);
    ok('같은 경기라도 마켓별로 본다: 승패(−20000)는 거절 · 스프레드(−110/−110)는 접수', c5.ok === false && c5.code === 'MKT_EXTREME' && c6.ok === true, [c5, c6]);

    // ── 묶음 · 조작 클라 · 돈 ──
    const d1 = await bet([L('OK_ML', 'Moneyline', 'A ML'), L('NHL_999', 'Moneyline', 'G ML')]);
    ok('묶음에 걸리는 leg 가 하나라도 있으면 전체 거절', d1.ok === false && d1.code === 'MKT_SUM', d1);
    const d2 = await bet([L('NHL_999', 'Moneyline', 'G ML', -500)]);
    ok('클라가 보낸 배당과 무관 — 서버 보드로만 판단', d2.ok === false && d2.code === 'MKT_SUM', d2);
    const after = await money();
    ok('거절된 베팅은 돈을 한 푼도 움직이지 않는다 (원장 · 포지션 · 잔고: 접수된 스프레드 1건만 늘었다)', after.n === before.n + 1 && after.pos === before.pos + 1 && Math.abs(after.s - (before.s - 10)) < 1e-9, [before, after]);
    const msg = [b1, c1].map((x) => x.error);
    ok('손님에게 보이는 말은 한 가지 — 이유 구분은 code 로', msg.every((m) => m === 'market temporarily unavailable'), msg);
    const dup = await db.query(`select place_bet('SP-1', 20, 0, 'x', $1, $2::jsonb) as r`, [a1.id, JSON.stringify({ legs: [L('OK_ML', 'Moneyline', 'B ML')] })]);
    ok('같은 주문 2번 = 1번 (멱등은 그대로)', dup.rows[0].r.ok === true && dup.rows[0].r.duplicate === true && (await money()).n === after.n, dup.rows[0].r);
    ok('소스: 관문은 가격을 만들거나 고치지 않는다 — 거절만 · 기준값은 상수 두 개', /c_max_abs_am constant numeric := 10000;/.test(SQLF) && /c_min_mkt_sum constant numeric := 1;/.test(SQLF) && /'code','MKT_SUM'/.test(SQLF) && /'code','MKT_EXTREME'/.test(SQLF));
  } catch (e) { fail++; console.log('  ❌ 실행 오류  ↳ ' + String(e && e.message || e).slice(0, 400)); }
  console.log(`\n${fail ? '🔴' : '🟢'} place-bet-market-guard: ${pass} pass / ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
