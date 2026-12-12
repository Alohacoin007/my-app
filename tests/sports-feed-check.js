#!/usr/bin/env node
// Alpexa — sports feed morning check (run me, don't wait for a customer).
//
// Reads the LIVE `live_games` feed (the exact row the app renders) and verifies the
// ROLLING NEXT-7-DAYS window: on Jul 8 it checks Jul 8→15, on Jul 9 it checks Jul 9→16.
// Per league it reports game counts, how many of the 7 days are covered, and — the part
// that bit us — whether ODDS came in (REAL vs PLACEHOLDER vs MISSING), plus TBD/bracket
// teams and structurally-broken entries.
//
// FAILS (exit 1, so the daily workflow emails the owner) only on REAL problems:
//   empty/stale feed · broken entries · 🚨 a fabricated line that is STILL BETTABLE
//   (oddsReal not false → the app would offer it and place_bet would honor a made-up
//   line). That last one is the money invariant added 2026-07-08.
// A fabricated line on a game FLAGGED oddsReal:false is fine — the app locks it and
// place_bet rejects it, so it's just ⚠️ 잠금 (we can't force the provider to post a
// line; we only must never OFFER a fake one). TBD/far-future placeholders = ⚠️ only.
// (This means a provider gap no longer cries wolf daily — only a LEAKING gate does.)
//
//   node tests/sports-feed-check.js
// Exit: 0 = healthy / warnings only / network unavailable · 1 = real problems.

const URL = 'https://grxnbgtfnaayeluenvqh.supabase.co';
const KEY = 'sb_publishable_ow1DihBdAAvNtnb1H0Kojw_7vbeMKFu';

const NOW = Date.now();
const GRACE = 6 * 3600e3;                 // count a game "in window" from 6h ago (just-started)
const WIN_END = NOW + 7 * 86400e3;        // rolling +7 days
const IMMINENT = NOW + 2 * 86400e3;       // next 48h — odds MUST be real by now
const ymd = (t) => new Date(t).toISOString().slice(0, 10);

function oddsStatus(g) {
  // ⛳ GOLF = outright(우승자) 마켓 — ml/spread/total이 원래 없다. 실보드는 outright 배열
  // + oddsReal:true (sports-games가 원자적으로 세팅). 빈 보드는 잠금(MISSING) — 가짜 없음.
  if (g.lg === 'GOLF') {
    const oc = g.outright || [];
    if (g.oddsReal === true && oc.length >= 2) return 'REAL';
    return 'MISSING';
  }
  if (g.lg === 'SOC') {
    const tw = g.threeWay || [];
    if (tw.length < 3) return 'MISSING';
    // oddsReal is the server's authoritative bettability flag. sports-games sets it true ONLY
    // together with a real overlay 3-way line (index.ts:174 — atomic with g.threeWay=core.threeWay,
    // and oddsToCore only yields threeWay when H/Draw/A are all real). So a flagged-real game IS
    // real even when its Draw price coincidentally equals +230 — the exact value mkCore uses for an
    // *unflagged* placeholder Draw (real example: France–Spain Draw +230). Don't call it a fake on
    // the draw value alone. Only classify the sentinel as a placeholder when NOT flagged real.
    if (g.oddsReal === true) return 'REAL';
    if (+tw[1].am === 230) return 'PLACEHOLDER';           // mkCore stub Draw on an un-flagged game
    return 'REAL';
  }
  const ml = g.ml || [];
  if (ml.length < 2) return 'MISSING';
  const a = +ml[0].am, b = +ml[1].am;
  const mlSentinel = (a === -140 && b === 120) || (a === 120 && b === -140);
  // 서버가 실배당(oddsReal:true)이라 한 경기는 옛 가짜 라인의 **완전한 지문**(ml -140/120 +
  // spread ±3.5 둘 다 -110 + total 45.5 둘 다 -110)이 전부 맞을 때만 가짜로 본다 — daily-selfcheck
  // 와 같은 규칙. 2026-09-26 Rangers@Red Wings 실북 -140/+120(Bovada 그대로, DK -142/+120)이
  // ml 두 숫자만으로 🚨샘 오탐. SOC +230 과 같은 클래스(위 주석).
  if (g.oddsReal === true) return mlSentinel && fullFakePrint(g) ? 'PLACEHOLDER' : 'REAL';
  if (mlSentinel) return 'PLACEHOLDER';
  return 'REAL';
}
function fullFakePrint(g) {
  const am = (x) => +((x || {}).am);
  const pair = (arr, v, j) => Array.isArray(arr) && arr.length >= 2 &&
    Math.abs(Math.abs(parseFloat(String(arr[0].ln).replace(/[^\d.]/g, ''))) - v) < 1e-9 &&
    am(arr[0]) === j && am(arr[1]) === j;
  return pair(g.spread, 3.5, -110) && pair(g.total, 45.5, -110);
}
function isTBD(g) {
  const s = ((g.home && g.home.nm) || '') + ' ' + ((g.away && g.away.nm) || '');
  return /\b(?:rd\d|qf|sf|r16|w\d|l\d)\b|winner|loser|to be determined|\btbd\b/i.test(s);
}
function structOK(g) {
  // A no-line game (oddsReal:false) is INTENTIONALLY empty — locked, not broken. Only a
  // game that CLAIMS a real line must carry full, well-formed markets.
  if (g.oddsReal === false) return true;
  if (g.lg === 'GOLF') return (g.outright || []).length >= 2;   // ⛳ 우승자 보드만 있으면 정상
  if (g.lg === 'SOC') return (g.threeWay || []).length >= 3 || (g.ml || []).length >= 2;
  return (g.spread || []).length >= 2 && (g.total || []).length >= 2 && (g.ml || []).length >= 2;
}
// 스프레드/토탈은 상호보완 쌍이어야 한다 (결함-로그 #26, 2026-08-08). 크로스북 mismatch =
//   런라인 둘다 -1.5 / 토탈 Over 9.5·Under 9 같은 malformed 마켓. 실배당 팀스포츠만 대상.
function pairOK(g) {
  if (g.oddsReal === false || g.lg === 'GOLF' || g.lg === 'SOC') return true;
  const sp = g.spread || [];
  if (sp.length === 2) {
    const p = sp.map((o) => parseFloat(String(o.ln).replace('+', '')));
    if (!p.some(isNaN) && Math.abs(p[0] + p[1]) > 0.01) return false;   // 비상보 런라인
  }
  const tt = g.total || [];
  if (tt.length === 2) {
    const b = tt.map((o) => parseFloat(String(o.ln).replace(/[^0-9.]/g, '')));
    if (!b.some(isNaN) && Math.abs(b[0] - b[1]) > 0.01) return false;   // 토탈 기준 불일치
  }
  return true;
}

async function fetchFeed() {
  const r = await fetch(`${URL}/rest/v1/live_games?id=eq.all&select=data,updated_at`, {
    headers: { apikey: KEY, Authorization: 'Bearer ' + KEY },
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const rows = await r.json();
  return (rows && rows[0]) || null;
}
// Robust team match (mirrors sports-games): strip club suffixes, significant-token subset.
const _norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b(fc|sc|cf|afc|ac|sd|cd)\b/g, ' ').replace(/\s+/g, ' ').trim();
const _sig = (s) => _norm(s).split(' ').filter((t) => t.length > 2);
function teamMatch(a, b) { const A = _sig(a), B = _sig(b); if (!A.length || !B.length) return false; const [x, y] = A.length <= B.length ? [A, B] : [B, A]; return x.every((t) => y.includes(t)); }
// A game is imminent-broken if it kicks off ≤48h out but has no real odds.
function countImminentBad(all) {
  return all.filter((g) => {
    const t = Date.parse(g.iso || ''); if (isNaN(t) || t > IMMINENT || t < NOW - GRACE) return false;
    return oddsStatus(g) !== 'REAL';
  }).length;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  let row;
  try { row = await fetchFeed(); }
  catch (e) { console.log('⏭  SKIP — Supabase 접근 불가 (' + e.message + '). 네트워크 열린 곳에서 실행.'); process.exit(0); }

  // TRANSIENT FILTER: odds arrive ~1 min before the next games-feed write, so a single
  // read can briefly catch imminent games at placeholder. If we see that, wait one cron
  // cycle and re-read — only a PERSISTENT gap is a real problem (daily job won't false-alarm).
  if (row && countImminentBad((row.data) || []) > 0) {
    console.log('  … 임박 배당 공백 감지 → 65초 후 재확인(일시적 blip 필터)');
    await sleep(65000);
    try { const row2 = await fetchFeed(); if (row2) row = row2; } catch (_e) { /* keep first */ }
  }

  const all = (row && row.data) || [];
  const ageMin = row && row.updated_at ? Math.round((Date.now() - new Date(row.updated_at).getTime()) / 60000) : null;

  console.log('── 스포츠 피드 아침 점검 ──────────────────────────────');
  console.log(`  점검 창(rolling 7일): ${ymd(NOW)} → ${ymd(WIN_END)}  ·  live_games ${all.length}개 · ${ageMin == null ? '?' : ageMin + '분 전'} 갱신`);

  const fails = [];
  if (!all.length) { console.log('  🔴 live_games 비어있음 — 전 종목 경기 없음.'); process.exit(1); }
  if (ageMin != null && ageMin > 15) fails.push('피드 STALE(>15분) — sports-games 크론 확인');

  // window = games kicking off within [now-6h, +7d]
  // LIVE 경기는 시작 시각과 무관하게 항상 창에 포함 — ⛳ 골프처럼 며칠짜리 이벤트는
  // 시작 후 6h grace를 금방 벗어나 감시에서 사라졌다(디 오픈 2일차부터 미집계 버그).
  const win = all.filter((g) => { if (g.live) return true; const t = Date.parse(g.iso || ''); return isNaN(t) ? true : (t >= NOW - GRACE && t <= WIN_END); });

  const byLg = {};
  for (const g of win) {
    const lg = g.lg || '?';
    const s = (byLg[lg] = byLg[lg] || { n: 0, real: 0, ph: 0, miss: 0, tbd: 0, bad: 0, days: new Set(), locked: 0, leak: 0, immBad: 0, pair: 0 });
    s.n++;
    const o = oddsStatus(g);
    if (o === 'REAL') s.real++; else if (o === 'PLACEHOLDER') s.ph++; else s.miss++;
    // A fabricated line (no real odds) is only OK if the game is FLAGGED unbettable
    // (oddsReal:false → the app locks it, place_bet rejects it). A fake line that is
    // still bettable (oddsReal missing/true) = the safety gate is LEAKING = hard fail.
    if (o !== 'REAL') { if (g.oddsReal === false) s.locked++; else s.leak++; }
    if (isTBD(g)) s.tbd++;
    if (!structOK(g)) { s.bad++; }
    if (!pairOK(g)) { s.pair++; }
    const t = Date.parse(g.iso || ''); if (!isNaN(t)) s.days.add(ymd(t));
    // imminent (≤48h) game still lacking a real line — informational once it's locked
    // (we can't force the provider to post a line; we just must not offer a fake one).
    if (!isNaN(t) && t <= IMMINENT && o !== 'REAL') s.immBad++;
  }

  console.log('\n  종목   경기  요일  실배당 가짜 잠금 🚨샘 없음 TBD broken  임박무배당');
  for (const lg of Object.keys(byLg).sort()) {
    const s = byLg[lg];
    const warn = [];
    if (s.ph || s.miss) warn.push(`가짜${s.ph + s.miss}`);
    // THE money invariant: a fabricated line that is still bettable. Hard fail.
    if (s.leak) { warn.push(`🚨샘${s.leak}`); fails.push(`${lg}: 가짜 라인인데 베팅 가능 ${s.leak}건 — oddsReal 미설정(sports-games 배포/플래그 확인). 하우스가 가짜 라인 honor 위험`); }
    if (s.locked) warn.push(`잠금${s.locked}`);
    if (s.tbd) warn.push(`TBD${s.tbd}`);
    if (s.bad) { warn.push(`broken${s.bad}`); fails.push(`${lg}: broken 항목 ${s.bad}`); }
    if (s.pair) { warn.push(`페어링${s.pair}`); fails.push(`${lg}: 스프레드/토탈 비상보 라인 ${s.pair}건 — 크로스북 mismatch(결함#26). sports-games bestPair 배포 확인`); }
    if (s.immBad) warn.push(`임박무배당${s.immBad}${s.leak ? '' : '(잠금)'}`);   // info once locked
    console.log(
      `  ${lg.padEnd(6)} ${String(s.n).padStart(4)} ${String(s.days.size).padStart(4)}일 ${String(s.real).padStart(5)} ${String(s.ph).padStart(4)} ${String(s.locked).padStart(4)} ${String(s.leak).padStart(4)} ${String(s.miss).padStart(4)} ${String(s.tbd).padStart(3)} ${String(s.bad).padStart(6)} ${String(s.immBad).padStart(8)}` +
      (s.leak ? '   🚨 ' + warn.join(' ') : warn.length ? '   ⚠️ ' + warn.join(' ') : '   ✅')
    );
  }

  // ── C7 · 오즈 테이블 신선도 + 잠금 경기 근본원인 (회수가능 vs 프로바이더에 없음) ──
  let odds = null;
  try {
    const r = await fetch(`${URL}/rest/v1/sports_odds?select=sport,updated_at,data`, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
    if (r.ok) odds = await r.json();
  } catch (_e) { /* network — skip the extra report */ }
  if (odds) {
    // 신선도 기준은 폴링 주기별 (2026-07-27 폴링 다이어트 재계약 — 유휴 리그 30분 주기가
    // 정상이 됐으므로 팀 스포츠 임계 15→35분. 안 올리면 오프시즌 리그가 매번 가짜 스테일
    // 경보를 낸다 = 무시당하는 알람. 임박·라이브 리그 실중단은 daily-selfcheck 쿼터/피드
    // 게이트 + place_bet 골프 신선도 게이트가 잡는다):
    //   팀 스포츠 30분 주기 → 35분 / ⛳ 골프 outright 30분(대기) → 70분 / 카탈로그 일 1회 → 26시간.
    const thrOf = (s) => s === '__sports_list' ? 26 * 3600e3 : /^golf/.test(s) ? 70 * 60000 : 35 * 60000;
    const stale = odds.filter((o) => o.updated_at && (NOW - new Date(o.updated_at).getTime()) > thrOf(o.sport));
    const nLg = odds.filter((o) => o.sport !== '__sports_list').length;
    console.log('\n  오즈 테이블(C7): ' + nLg + '개 리그' + (stale.length ? '  ⚠️ 스테일: ' + stale.map((o) => o.sport).join(', ') + ' — sports-odds 크론 확인' : '  ✅ 전부 신선'));
    // ── ⛳ 골프/여자골프(LPGA) 키 감시 (사용자 요청 2026-07-16) — 프로바이더 카탈로그에
    // 새 골프 키나 여자 대회 키가 생기면 알림(비실패). 카탈로그 행은 sports-odds가 일 1회 적재.
    const cat = odds.find((o) => o.sport === '__sports_list');
    if (cat && Array.isArray(cat.data)) {
      const KNOWN_GOLF = ['golf_masters_tournament_winner', 'golf_pga_championship_winner',
        'golf_the_open_championship_winner', 'golf_us_open_winner'];
      // 기준선(2026-07-16 카탈로그 실측): 여자 대회 키는 축구·크리켓뿐, 골프 없음.
      // 매일 같은 키를 "신규"로 울리면 무시당한다(오탐 poka-yoke) — 기준선 밖 diff만 알림.
      const KNOWN_WOMENS = ['cricket_icc_world_cup_womens', 'cricket_t20_world_cup_womens',
        'cricket_the_hundred_womens',   // 2026-07-27 등장 — 크리켓(LPGA 아님), 확장 대상 아님
        'aussierules_aflw',             // 2026-08-14 등장 — 호주풋볼 여자리그(LPGA 아님), 확장 대상 아님
        'soccer_fifa_world_cup_womens', 'soccer_germany_bundesliga_women', 'soccer_uefa_champs_league_women'];
      const golfKeys = cat.data.filter((s) => /^golf/.test(s.key || '')).map((s) => s.key);
      const newGolf = golfKeys.filter((k) => !KNOWN_GOLF.includes(k));
      const womens = cat.data.filter((s) => /lpga|women/i.test((s.key || '') + ' ' + (s.title || '') + ' ' + (s.group || ''))).map((s) => s.key);
      const newWomens = womens.filter((k) => !KNOWN_WOMENS.includes(k));
      const fresh = [...new Set([...newGolf, ...newWomens])];
      if (fresh.length) console.log('  📣 신규 배당 키 감지: ' + fresh.join(', ') + ' — ⛳ 확장 검토 대상(여자골프 백로그). 반복 알림이면 KNOWN_* 기준선에 등록.');
      else console.log('  골프 키 감시: 신규 골프/여자(LPGA) 키 없음 (골프 ' + golfKeys.length + ' · 여자키 기준선 ' + womens.length + '/' + KNOWN_WOMENS.length + ')');
    } else {
      console.log('  골프 키 감시: 카탈로그(__sports_list) 미적재 — sports-odds 최신 버전 배포 후 하루 내 적재됨');
    }
    const bySport = {}; odds.forEach((o) => { if (o.sport !== '__sports_list') bySport[o.sport] = Array.isArray(o.data) ? o.data : []; });
    // NFL은 정규시즌+프리시즌 두 키 (2026-08-14) — 한쪽만 보면 잠금 원인을 오분류한다.
    const OK = { NFL: ['americanfootball_nfl', 'americanfootball_nfl_preseason'], NBA: 'basketball_nba', MLB: 'baseball_mlb', NHL: 'icehockey_nhl' };
    const poolOf = (lg) => [].concat(OK[lg] || []).flatMap((k) => bySport[k] || []);
    const socAll = Object.keys(bySport).filter((k) => k.indexOf('soccer_') === 0).flatMap((k) => bySport[k]);
    const cls = {};
    for (const g of win) {
      if (g.oddsReal !== false) continue;
      const c = (cls[g.lg || '?'] = cls[g.lg || '?'] || { rec: 0, abs: 0, grd: 0 });
      // 서버가 매칭 시에만 찍는 oid 가 있으면 = 이미 붙었는데 경기 중·오버라운드 가드로 잠근 것(설계) → "회수가능" 오탐 아님.
      // (2026-12-12 실측: EPL 경기 중 2건이 "회수가능" 으로 울렸다 — odds-crosscheck 2026-10-24 와 같은 클래스, 이번엔 feed-check 쪽)
      if (g.oid) { c.grd++; continue; }
      const pool = g.lg === 'SOC' ? socAll : poolOf(g.lg);
      const gt = Date.parse(g.iso || '');
      const hit = pool.find((e) => {
        const ok = (teamMatch(e.home_team, g.home && g.home.nm) && teamMatch(e.away_team, g.away && g.away.nm)) ||
                   (teamMatch(e.home_team, g.away && g.away.nm) && teamMatch(e.away_team, g.home && g.home.nm));
        if (!ok) return false;
        const et = Date.parse(e.commence_time || '');
        return (isNaN(gt) || isNaN(et)) ? true : Math.abs(et - gt) <= 6 * 3600e3;
      });
      if (hit && (hit.bookmakers || []).length) c.rec++; else c.abs++;
    }
    if (Object.keys(cls).length) {
      console.log('  잠금 분류: ' + Object.keys(cls).sort().map((lg) => `${lg} ${cls[lg].rec + cls[lg].abs + cls[lg].grd}(회수${cls[lg].rec}/없음${cls[lg].abs}${cls[lg].grd ? '/가드' + cls[lg].grd : ''})`).join(' · '));
      const recTotal = Object.values(cls).reduce((a, c) => a + c.rec, 0);
      if (recTotal) console.log(`     ⚠️ 회수가능 ${recTotal}건 — 프로바이더에 실배당 있는데 안 붙음(매칭/접미사 or sports-games 미배포). 잠긴 경기가 열릴 수 있음.`);
    }
  }

  console.log('');
  if (fails.length) { console.log('  🔴 문제 ' + fails.length + '건:'); fails.forEach((f) => console.log('     - ' + f)); process.exit(1); }
  console.log('  🟢 이상 없음 — 가짜 라인은 전부 잠김(베팅 불가). 프로바이더 공백은 정상 범주.');
  process.exit(0);
}
main();
