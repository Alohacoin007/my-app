// Alpexa — D12: place_bet must re-price every leg from the SERVER lines (live_games),
// IGNORING client-submitted odds. Mirrors the algorithm in
// supabase/sql/place_bet_server_odds.sql. Proves a modified client can't inflate odds.
'use strict';
let pass = true;
const ok = (n, c) => { if (!c) pass = false; console.log(`  ${c ? '✅' : '❌'} ${n}`); };

const HAIRCUT = 0.25; // must match sports-live.html + sports-settle + place_bet
const decOf = (am) => (am > 0 ? 1 + am / 100 : 1 + 100 / (-am));

// SERVER snapshot (live_games.data): each game has gid + ml/spread/total arrays.
const GAMES = [
  { gid: 'NBA_1', ml: [{ sel: 'LAL ML', am: -140 }, { sel: 'BOS ML', am: 120 }],
    spread: [{ sel: 'LAL -3.5', am: -110 }, { sel: 'BOS +3.5', am: -110 }],
    total: [{ sel: 'Over 220.5', am: -110 }, { sel: 'Under 220.5', am: -110 }] },
  { gid: 'NBA_2', ml: [{ sel: 'GSW ML', am: -200 }, { sel: 'DEN ML', am: 170 }] },
  // ⚽ SOCCER = 1X2 (Home/Draw/Away): the app sends market='1X2'; live_games keys the
  // array as `threeWay`. place_bet must MAP '1X2' → 'threeWay' (the bug this catches:
  // an unmapped '1X2' rejects EVERY soccer bet at "market not offered").
  { gid: 'SOC_1', threeWay: [{ sel: 'Argentina ML', am: -283 }, { sel: 'Draw', am: 400 }, { sel: 'Egypt ML', am: 1075 }] },
  // ⚽ 2026-09-18 실측 모양 (Brentford v Chelsea): sports-games 가 옛 클라 호환용 2-way `ml` 을 1X2 홈/원정 가격
  // **그대로** 남긴다(합 76.7%). sports-settle 은 ml 을 Draw-No-Bet 으로 채점 → 양쪽 베팅 = 무손실 차익. 게이트가 막아야 한다.
  { gid: 'SOC_2', oddsReal: true, ml: [{ sel: 'Brentford ML', am: 166 }, { sel: 'Chelsea ML', am: 156 }],
    threeWay: [{ sel: 'Brentford ML', am: 166 }, { sel: 'Draw', am: 275 }, { sel: 'Chelsea ML', am: 156 }] },
  // NO real line (The Odds API had no odds for this game): sports-games left the
  // fabricated -140/120 placeholder and flags oddsReal:false. place_bet MUST reject
  // any leg here — the house won't honor a made-up line (regulated-book doctrine).
  { gid: 'MLB_PH', oddsReal: false, ml: [{ sel: 'Reds ML', am: -140 }, { sel: 'Phillies ML', am: 120 }] },
  // ⛳ GOLF = OUTRIGHT (tournament winner): app sends market='Outright'; live_games keys
  // the array as `outright`. One tournament, many players, sel = player name.
  { gid: 'GOLF_401', oddsReal: true, outright: [
    { sel: 'Scottie Scheffler', am: 450 }, { sel: 'Rory McIlroy', am: 700 }, { sel: 'Jon Rahm', am: 1400 } ] },
  // Golf tournament whose outright board hasn't loaded (no real prices) → locked.
  { gid: 'GOLF_402', oddsReal: false, outright: [] },
  // LIVE golf: bettable only while the board is FRESH (oddsTs ≤ 15 min) — a stale in-play
  // outright price is arbitrage against the house. Pre-tournament boards need no stamp.
  { gid: 'GOLF_403', oddsReal: true, live: true, oddsTs: new Date(Date.now() - 2 * 60000).toISOString(),
    outright: [{ sel: 'Scottie Scheffler', am: 250 }] },
  { gid: 'GOLF_404', oddsReal: true, live: true, oddsTs: new Date(Date.now() - 40 * 60000).toISOString(),
    outright: [{ sel: 'Rory McIlroy', am: 400 }] },
];

// The app sends the market LABEL ('Moneyline'/'Spread'/'Total'/'1X2'), but live_games
// keys the arrays as ml/spread/total/threeWay — place_bet must MAP label → key (the bug
// this catches). Matched case-insensitively (mirrors the SQL's lower(v_mk)).
const MK = { moneyline: 'ml', spread: 'spread', total: 'total', '1x2': 'threeWay', outright: 'outright' };
// server line lookup; returns null if the selection isn't offered (→ reject, fail-safe)
function serverAm(games, gid, marketLabel, sel) {
  const key = MK[String(marketLabel).toLowerCase()]; if (!key) return null;   // props/unknown label → reject
  const g = games.find((x) => x.gid === gid); if (!g) return null;
  const arr = g[key]; if (!Array.isArray(arr)) return null;
  const e = arr.find((x) => x.sel === sel); return e ? e.am : null;
}
// re-price: ignore client am entirely; combine SERVER decimals; SGP haircut if one game
function reprice(legs, games, stake) {
  let combo = 1, gid0 = null, allSame = true;
  const outrightGids = [];   // ⛳ one winner pick per tournament (mirrors the SQL guard)
  for (const l of legs) {
    if (String(l.market).toLowerCase() === 'outright') {
      if (outrightGids.includes(l.gid)) return { ok: false, error: 'only one winner pick per tournament' };
      outrightGids.push(l.gid);
    }
    // GATE: reject any leg from a game with no real line (oddsReal:false). Mirrors the
    // place_bet SQL guard — a fabricated placeholder line is never bettable.
    const gm = games.find((x) => x.gid === l.gid);
    // ⛳ IN-PLAY FRESHNESS GATE (mirrors the SQL): a LIVE tournament's outright leg is
    // accepted only when its board carries an oddsTs within 15 min. Fail-closed.
    if (String(l.market).toLowerCase() === 'outright' && gm && gm.live === true) {
      const ts = Date.parse(gm.oddsTs || '');
      if (isNaN(ts) || Date.now() - ts > 15 * 60000) return { ok: false, error: 'odds updating' };
    }
    if (gm && gm.oddsReal === false) return { ok: false, error: 'odds unavailable' };
    // ⚽ SOCCER GATE (mirrors the SQL, 2026-09-21 배포): a game that carries a 3-way 1X2 board offers NO 2-way ml.
    if (String(l.market).toLowerCase() === 'moneyline' && gm && Array.isArray(gm.threeWay) && gm.threeWay.length === 3)
      return { ok: false, error: 'use 1X2 for soccer' };
    // 📏 MARKET PRICE GATE (mirrors the SQL, 2026-12-07 사장님 "5번 승인"): 마켓 전체를 보고 |am| ≥ 10000 또는 암시확률 합 < 100% 면 거절.
    //    outright 제외. 진짜 SQL 실행 증명은 tests/place-bet-market-guard.test.js (PGlite).
    { const key = MK[String(l.market).toLowerCase()], arr = gm && key && key !== 'outright' && Array.isArray(gm[key]) ? gm[key] : null;
      if (arr) { const imp = (a) => (a > 0 ? 100 / (a + 100) : a < 0 ? -a / (-a + 100) : 0);
        if (Math.max(...arr.map((x) => Math.abs(+x.am || 0))) >= 10000) return { ok: false, error: 'market temporarily unavailable' };
        if (Math.round(arr.reduce((t, x) => t + imp(+x.am || 0), 0) * 1e6) / 1e6 < 1) return { ok: false, error: 'market temporarily unavailable' }; } }
    const sam = serverAm(games, l.gid, l.market, l.sel);
    if (sam === null) return { ok: false, error: 'line not offered' };  // FAIL SAFE
    combo *= decOf(sam);
    if (gid0 === null) gid0 = l.gid; else if (gid0 !== l.gid) allSame = false;
  }
  if (legs.length >= 2 && allSame) combo = 1 + (combo - 1) * (1 - HAIRCUT);
  return { ok: true, potential: Math.round(stake * combo * 100) / 100 };
}

console.log('\n=== RED: client inflates odds → server ignores them ===');
{
  // attacker sends LAL ML at +100000 instead of the real -140
  const cheat = [{ gid: 'NBA_1', market: 'Moneyline', sel: 'LAL ML', am: 100000 }];
  const r = reprice(cheat, GAMES, 20);
  ok('re-priced from SERVER -140, not client +100000', r.ok && r.potential === Math.round(20 * decOf(-140) * 100) / 100);
  ok('payout is ~$34.3 not $20,020', r.potential < 40);
}

console.log('\n=== GREEN: honest single + parlay price correctly ===');
{
  const single = [{ gid: 'NBA_1', market: 'Moneyline', sel: 'BOS ML', am: 120 }];
  ok('single BOS ML +120 on $20 → $44', reprice(single, GAMES, 20).potential === 44);
  const parlay = [{ gid: 'NBA_1', market: 'Moneyline', sel: 'LAL ML', am: -140 },
                  { gid: 'NBA_2', market: 'Moneyline', sel: 'GSW ML', am: -200 }];
  const exp = Math.round(20 * decOf(-140) * decOf(-200) * 100) / 100;   // different games → no haircut
  ok('2-game parlay uses product (no haircut)', reprice(parlay, GAMES, 20).potential === exp);
}

console.log('\n=== SGP haircut + fail-safe ===');
{
  const sgp = [{ gid: 'NBA_1', market: 'Moneyline', sel: 'LAL ML', am: -140 },
               { gid: 'NBA_1', market: 'Total', sel: 'Over 220.5', am: -110 }];
  const raw = decOf(-140) * decOf(-110);
  const exp = Math.round(20 * (1 + (raw - 1) * (1 - HAIRCUT)) * 100) / 100;
  ok('same-game SGP gets the 25% haircut', reprice(sgp, GAMES, 20).potential === exp);
  ok('unknown selection → REJECT (fail safe)', reprice([{ gid: 'NBA_1', market: 'Moneyline', sel: 'FAKE ML', am: -110 }], GAMES, 20).ok === false);
  ok('unknown game → REJECT', reprice([{ gid: 'NBA_9', market: 'Moneyline', sel: 'LAL ML', am: -110 }], GAMES, 20).ok === false);
  ok('prop market (not in live_games) → REJECT', reprice([{ gid: 'NBA_1', market: 'prop_pts', sel: 'X 25+', am: -110 }], GAMES, 20).ok === false);
}

console.log('\n=== SOCCER 1X2 (regression: unmapped market rejected every soccer bet) ===');
{
  // A team pick (Argentina ML −283) must price from the SERVER threeWay line.
  const teamPick = [{ gid: 'SOC_1', market: '1X2', sel: 'Argentina ML', am: -283 }];
  ok('soccer team pick accepted + priced from server', reprice(teamPick, GAMES, 20).potential === Math.round(20 * decOf(-283) * 100) / 100);
  // The Draw outcome (its own bettable selection) must also price.
  const drawPick = [{ gid: 'SOC_1', market: '1X2', sel: 'Draw', am: 400 }];
  ok('soccer Draw pick accepted + priced from server', reprice(drawPick, GAMES, 20).potential === Math.round(20 * decOf(400) * 100) / 100);
  // A soccer selection not on the board still fails safe.
  ok('unknown soccer selection → REJECT', reprice([{ gid: 'SOC_1', market: '1X2', sel: 'FAKE ML', am: -110 }], GAMES, 20).ok === false);
}

console.log('\n=== NO-LINE GAME (oddsReal:false) → not bettable (2026-07-08) ===');
{
  // RED (the bug): before the gate, a placeholder game priced like any other — the house
  // would honor the fabricated -140 line. Prove it now REJECTS.
  const phBet = [{ gid: 'MLB_PH', market: 'Moneyline', sel: 'Reds ML', am: -140 }];
  ok('single leg on a no-line game → REJECT (odds unavailable)', reprice(phBet, GAMES, 20).ok === false);
  // must also reject when hidden inside a parlay with real legs (can't launder it in)
  const mixed = [{ gid: 'NBA_1', market: 'Moneyline', sel: 'BOS ML', am: 120 },
                 { gid: 'MLB_PH', market: 'Moneyline', sel: 'Phillies ML', am: 120 }];
  ok('parlay containing a no-line leg → REJECT', reprice(mixed, GAMES, 20).ok === false);
  // GREEN: the SAME matchup, once real odds load (oddsReal:true), prices normally.
  const REALGAMES = GAMES.map((g) => g.gid === 'MLB_PH' ? { ...g, oddsReal: true } : g);
  ok('same game with real odds loaded → accepted + priced', reprice(phBet, REALGAMES, 20).potential === Math.round(20 * decOf(-140) * 100) / 100);
}

console.log('\n=== ⛳ GOLF OUTRIGHT (tournament winner) — 2026-07-16 ===');
{
  // GREEN: a winner pick prices from the SERVER outright board, client am ignored.
  const win = [{ gid: 'GOLF_401', market: 'Outright', sel: 'Scottie Scheffler', am: 100000 }];
  ok('winner pick re-priced from SERVER +450, not client +100000',
     reprice(win, GAMES, 20).potential === Math.round(20 * decOf(450) * 100) / 100);
  // A player not on the priced board (missed the top-N cut / not offered) fails safe.
  ok('unlisted player → REJECT (line not offered)',
     reprice([{ gid: 'GOLF_401', market: 'Outright', sel: 'Unknown Player', am: 5000 }], GAMES, 20).ok === false);
  // Locked tournament (no real outright prices yet) → unbettable, same NO-LINE gate.
  ok('tournament without real prices (oddsReal:false) → REJECT',
     reprice([{ gid: 'GOLF_402', market: 'Outright', sel: 'Anyone', am: 500 }], GAMES, 20).ok === false);
  // Two winners in ONE tournament can't both win — books reject the combo; so do we.
  const both = [{ gid: 'GOLF_401', market: 'Outright', sel: 'Scottie Scheffler', am: 450 },
                { gid: 'GOLF_401', market: 'Outright', sel: 'Rory McIlroy', am: 700 }];
  ok('two winner picks in one tournament → REJECT', reprice(both, GAMES, 20).ok === false);
  // Cross-sport parlay (golf winner × NBA ml) is legitimate → product, no haircut.
  const cross = [{ gid: 'GOLF_401', market: 'Outright', sel: 'Rory McIlroy', am: 700 },
                 { gid: 'NBA_2', market: 'Moneyline', sel: 'GSW ML', am: -200 }];
  ok('golf × NBA parlay priced (product, no haircut)',
     reprice(cross, GAMES, 20).potential === Math.round(20 * decOf(700) * decOf(-200) * 100) / 100);
  // IN-PLAY freshness: live tournament + fresh board (2 min) prices; stale (40 min) locks.
  ok('LIVE tournament + FRESH board (2 min) → accepted',
     reprice([{ gid: 'GOLF_403', market: 'Outright', sel: 'Scottie Scheffler', am: 250 }], GAMES, 20).potential === Math.round(20 * decOf(250) * 100) / 100);
  ok('LIVE tournament + STALE board (40 min) → REJECT (fail-closed)',
     reprice([{ gid: 'GOLF_404', market: 'Outright', sel: 'Rory McIlroy', am: 400 }], GAMES, 20).ok === false);
  ok('LIVE tournament + MISSING oddsTs → REJECT (fail-closed)',
     reprice([{ gid: 'GOLF_403', market: 'Outright', sel: 'Scottie Scheffler', am: 250 }],
             GAMES.map((g) => g.gid === 'GOLF_403' ? { ...g, oddsTs: undefined } : g), 20).ok === false);
  // Pre-tournament board (GOLF_401, not live) needs NO freshness stamp — prices are static.
  ok('PRE-tournament board without oddsTs → accepted',
     reprice([{ gid: 'GOLF_401', market: 'Outright', sel: 'Jon Rahm', am: 1400 }], GAMES, 20).potential === Math.round(20 * decOf(1400) * 100) / 100);
}

console.log('\n=== ⚽ SOCCER GATE: 2-way ml on a 1X2 game → REJECT (2026-09-18 발견 · 09-21 배포) ===');
{
  const fs = require('fs'), path = require('path');
  const home = [{ gid: 'SOC_2', market: 'Moneyline', sel: 'Brentford ML', am: 166 }];
  const away = [{ gid: 'SOC_2', market: 'Moneyline', sel: 'Chelsea ML', am: 156 }];
  const rh = reprice(home, GAMES, 100), ra = reprice(away, GAMES, 100);
  ok('soccer Moneyline home leg → REJECT (use 1X2 for soccer)', rh.ok === false && /1X2/.test(rh.error));
  ok('soccer Moneyline away leg → REJECT', ra.ok === false);
  // the arbitrage this closes: both sides on ml = +$66 / +$56 / $0(draw refund) — never a loss
  const dnbHome = 100 * decOf(166) - 200, dnbAway = 100 * decOf(156) - 200;
  ok('(증거) 게이트 없으면 양쪽 100달러 = 홈승 +' + dnbHome.toFixed(0) + ' · 원정승 +' + dnbAway.toFixed(0) + ' · 무승부 0 → 손실 경로 없음', dnbHome > 0 && dnbAway > 0);
  ok('same game via 1X2 (team pick) → accepted + priced from threeWay',
     reprice([{ gid: 'SOC_2', market: '1X2', sel: 'Brentford ML', am: 166 }], GAMES, 100).potential === Math.round(100 * decOf(166) * 100) / 100);
  ok('same game via 1X2 (Draw) → accepted', reprice([{ gid: 'SOC_2', market: '1X2', sel: 'Draw', am: 275 }], GAMES, 100).ok === true);
  ok('non-soccer Moneyline (no threeWay) still accepted', reprice([{ gid: 'NBA_1', market: 'Moneyline', sel: 'LAL ML', am: -140 }], GAMES, 20).ok === true);
  ok('parlay: soccer ml leg poisons the whole ticket → REJECT',
     reprice([{ gid: 'NBA_1', market: 'Moneyline', sel: 'LAL ML', am: -140 }, ...home], GAMES, 20).ok === false);
  // SOURCE PIN — the SQL that is deployed must carry the gate, placed BEFORE the market-array read
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'sql', 'place_bet_server_odds.sql'), 'utf8');
  const gi = sql.indexOf("if v_key = 'ml' and jsonb_typeof(v_game->'threeWay') = 'array'");
  const ri = sql.indexOf("jsonb_typeof(v_game->v_key) is distinct from 'array'");
  ok('SQL 핀: place_bet 에 SOCCER GATE 존재 (ml + threeWay 3개 → 거절)', gi > 0 && /jsonb_array_length\(v_game->'threeWay'\) = 3/.test(sql) && /'use 1X2 for soccer'/.test(sql));
  ok('SQL 핀: 게이트가 시장 배열 읽기보다 앞에 있다 (가격을 읽기 전에 거절)', gi > 0 && ri > gi);
  ok('SQL 핀: 게이트는 가격을 만들거나 고치지 않는다 (return 거절만)', /and jsonb_array_length\(v_game->'threeWay'\) = 3 then\s*\n\s*return jsonb_build_object\('ok',false/.test(sql));
}

console.log('\n' + (pass ? '🟢 place_bet re-prices from server lines (client odds can\'t inflate)' : '🔴 odds exploit open') + '\n');
process.exit(pass ? 0 : 1);
