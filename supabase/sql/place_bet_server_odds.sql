-- Alpexa — place_bet (2026-12-07: 📏 MARKET PRICE GATE 추가 — 합 100% 미만 · ±10000 이상 마켓 거절 / 2026-09-21: ⚽ SOCCER GATE)
-- D12 FIX: place_bet re-prices every leg from
-- the SERVER lines (live_games), ignoring client-submitted odds. This closes the
-- money-printing hole where a modified client could send inflated leg odds and be
-- paid on them (sports-settle pays stake × Π(meta.legs[].am), and meta came from
-- the client). After this, meta.legs[].am is SERVER-stamped, so settlement is safe.
--
-- Algorithm proven in tests/place-bet-odds.test.js (re-price, SGP haircut, fail-safe).
--
-- ⚠️ DEPLOY CAREFULLY — this is the core bet path. A wrong JSON field would reject
--    all bets. Test plan (run on a real session BEFORE trusting it):
--      1) place a normal single → succeeds, payout matches the displayed line.
--      2) place a 2-leg same-game (SGP) → payout reflects the 25% haircut.
--      3) call place_bet directly with meta.legs[].am inflated (e.g. 100000) →
--         the stored potential + meta.legs[].am must be the SERVER odds, NOT 100000.
--      4) a selection not currently offered → rejected ('line not offered').
--    Keep the OLD place_bet handy to roll back if any legit bet is wrongly rejected.
--
-- Assumptions (verified in the app/feed code, re-confirm against live data):
--   • live_games row id='all', data = jsonb array; each game has gid + ml/spread/total
--     arrays of {sel, am, ln}. The app renders from this SAME row, so leg.sel == the
--     server entry's sel and leg.market ∈ ('ml','spread','total').
--   • Player props are NOT in live_games → rejected here (can't be server-validated).
--     If props go live for real money, add their server odds source and allow-list them.
--   • SGP_HAIRCUT must match sports-live.html + sports-settle (0.25).
-- ============================================================================

create or replace function public.place_bet(
  p_acct text, p_stake numeric, p_potential numeric, p_symbol text, p_local_id text,
  p_meta jsonb, p_game text default '', p_pick text default '', p_odds numeric default 0, p_size integer default 1
) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_player uuid; v_cust text; v_bal numeric;
  v_games jsonb; v_legs jsonb; v_leg jsonb; v_game jsonb;
  v_gid text; v_mk text; v_key text; v_sel text; v_srv_am numeric; v_dec numeric;
  v_combo numeric := 1; v_nlegs int := 0; v_gid0 text; v_all_same boolean := true;
  v_new_legs jsonb := '[]'::jsonb; v_potential numeric;
  v_outright_gids text[] := '{}';   -- ⛳ one winner pick per tournament (industry standard)
  v_margin numeric := 0;            -- 하우스 마진 (pricing.spread_mult 0~15% — 앱 dec()과 락스텝)
  c_haircut constant numeric := 0.25;
  c_max_liab constant numeric := 25000;   -- max house exposure (payout − stake) per bet
  v_mkt_sum numeric; v_mkt_max numeric;   -- 📏 MARKET PRICE GATE: 그 마켓의 암시확률 합 · 가장 큰 |am|
  c_min_mkt_sum constant numeric := 1;    -- 암시확률 합의 하한 (1 = 100%). 이보다 작으면 양쪽에 걸어 무조건 이기는 마켓이다.
  c_max_abs_am constant numeric := 10000; -- 한 선택지의 |am| 상한 (이 값 **이상**이면 거절: −10000 / +10000 포함)
begin
  -- 1) ownership
  select player_id into v_player from accounts where acct_no=p_acct and server='sports';
  if v_player is null then return jsonb_build_object('ok',false,'error','account not found'); end if;
  if not exists(select 1 from players where id=v_player and auth_id=auth.uid()) then
    return jsonb_build_object('ok',false,'error','not your account'); end if;
  select cust_id into v_cust from players where id=v_player;

  -- 2) idempotency
  if exists(select 1 from positions where cust_id=v_cust and server='sports' and local_id=p_local_id) then
    return jsonb_build_object('ok',true,'duplicate',true); end if;

  -- 3) basic stake
  if p_stake is null or p_stake <= 0 then return jsonb_build_object('ok',false,'error','bad stake'); end if;

  -- 3b) SERVER-SIDE HALT GATE (Phase 3, 2026-07-24): trading_halt was client-checked only —
  --     a modified client could bet through a halt. The switch is flipped by
  --     sbdesk_set_control / back office; reject here so the halt actually holds.
  if exists (select 1 from controls where key='trading_halt' and val='1') then
    return jsonb_build_object('ok',false,'error','betting is paused'); end if;

  -- 3c) HOUSE MARGIN (2026-07-27): 데스크 마진 노브가 화면에만 적용되고 서버 접수는
  --     원가로 지급되던 구멍 폐쇄. 앱 dec()와 동일 공식 d' = 1+(d-1)*(1-m) 을 leg별 적용.
  begin
    select greatest(0, least(15, coalesce(max(spread_mult), 0))) / 100.0
      into v_margin from pricing where server = 'sports';
  exception when others then v_margin := 0; end;
  v_margin := coalesce(v_margin, 0);

  -- 4) RE-PRICE from the server lines (client odds ignored). Fail safe: any leg that
  --    can't be matched to a current server line aborts the whole bet.
  select data into v_games from live_games where id='all';
  if v_games is null then return jsonb_build_object('ok',false,'error','odds unavailable'); end if;
  v_legs := coalesce(p_meta->'legs','[]'::jsonb);
  if jsonb_typeof(v_legs) <> 'array' or jsonb_array_length(v_legs) < 1 then
    return jsonb_build_object('ok',false,'error','no legs'); end if;

  for v_leg in select value from jsonb_array_elements(v_legs) loop
    v_gid := v_leg->>'gid'; v_mk := v_leg->>'market'; v_sel := v_leg->>'sel';
    -- The app sends the market LABEL ('Moneyline'/'Spread'/'Total'); live_games keys the
    -- arrays as ml/spread/total. Map it. Anything else (player props, etc.) → reject:
    -- props aren't in live_games so they can't be server-validated.
    v_key := case lower(coalesce(v_mk,''))
               when 'moneyline' then 'ml'
               when 'spread'    then 'spread'
               when 'total'     then 'total'
               when '1x2'       then 'threeWay'   -- ⚽ soccer 1X2 → live_games `threeWay` array (Home/Draw/Away)
               when 'outright'  then 'outright'   -- ⛳ golf tournament winner → live_games `outright` array
               else null end;
    if v_key is null then return jsonb_build_object('ok',false,'error','market not offered: '||coalesce(v_mk,'?')); end if;
    -- ⛳ Two outright winners in ONE tournament can't both win → real books reject the
    -- parlay outright rather than sell a guaranteed-loss combo. So do we.
    if v_key = 'outright' then
      if v_gid = any(v_outright_gids) then
        return jsonb_build_object('ok',false,'error','only one winner pick per tournament');
      end if;
      v_outright_gids := v_outright_gids || v_gid;
    end if;
    select g.value into v_game from jsonb_array_elements(v_games) g where g.value->>'gid' = v_gid limit 1;
    if v_game is null then return jsonb_build_object('ok',false,'error','game not available'); end if;
    -- PER-GAME LOCK GATE (Phase 3): desk 🔒 (sbdesk_set_game_lock) — any locked leg rejects the bet.
    if exists (select 1 from game_locks where gid = v_gid) then
      return jsonb_build_object('ok',false,'error','game locked by risk desk'); end if;
    -- ⛳ IN-PLAY FRESHNESS GATE: during a live tournament the outright board moves with
    -- every hole — accepting a stale board price is arbitrage against the house. A live
    -- outright leg needs an oddsTs stamped within 15 min (sports-odds polls live golf
    -- every 5). If polling stalls, live golf betting locks ITSELF (fail-closed).
    -- Pre-tournament boards are static → no freshness requirement.
    if v_key = 'outright' and coalesce((v_game->>'live')::boolean, false) then
      if (v_game->>'oddsTs') is null
         or now() - ((v_game->>'oddsTs')::timestamptz) > interval '15 minutes' then
        return jsonb_build_object('ok',false,'error','odds updating — try again shortly');
      end if;
    end if;
    -- NO-LINE GATE: sports-games flags oddsReal:false when The Odds API had no line and we
    -- left a fabricated -140/120 placeholder. Never accept a bet on a made-up line (the
    -- house would otherwise honor it). Missing flag = real (backward-compat pre-deploy).
    if coalesce((v_game->>'oddsReal')::boolean, true) = false then
      return jsonb_build_object('ok',false,'error','odds unavailable for this game'); end if;
    -- ⚽ SOCCER GATE (2026-09-18 아침 점검 발견): 1X2 보드(threeWay 3개)가 있는 경기의 2-way `ml` 은
    --    sports-games 가 옛 클라 호환용으로 남긴 표시 배열이고, 값이 1X2 의 홈/원정 가격 **그대로**(합 ~77%).
    --    sports-settle 은 `ml` leg 를 Draw-No-Bet(무승부=환불)으로 채점하므로 양쪽 베팅 = 어떤 결과든 무손실 차익.
    --    축구에서 베팅 가능한 시장은 1X2 만. 가격을 고치지 않고 **거절만** 한다(오즈 불변식: 라인 생성·수정 금지).
    --    핀: tests/place-bet-odds.test.js "SOC gid + Moneyline → use 1X2 for soccer".
    if v_key = 'ml' and jsonb_typeof(v_game->'threeWay') = 'array'
       and jsonb_array_length(v_game->'threeWay') = 3 then
      return jsonb_build_object('ok',false,'error','use 1X2 for soccer'); end if;
    if jsonb_typeof(v_game->v_key) is distinct from 'array' then
      return jsonb_build_object('ok',false,'error','market not available for this game'); end if;
    -- 📏 MARKET PRICE GATE (2026-12-07 사장님 "5번 승인"): leg 의 **마켓 전체**(양쪽 · 1X2 는 셋)를 서버 보드에서 보고
    --    ① 한 선택지라도 |am| ≥ 10000 이면 거절 (−100000/+12000 · −50000/+7000 같은 극단 배당)
    --    ② 암시확률 합 < 100% 면 거절 — sports-games 가 선택지별 **최고가를 서로 다른 북에서** 골라 가끔 합이 100% 아래로
    --       내려간다(2026-11-24 Feyenoord–Porto 98.1% · 2026-12-07 NHL +275/−273 99.9%). 양쪽에 나눠 걸면 손님이 무조건 이긴다.
    --    가격을 고치지 않는다 — **거절만** 한다(오즈 불변식: 라인 생성·수정 금지). 판단은 서버 가격으로만(클라 배당 무시 그대로).
    --    합은 소수 6자리로 반올림해 비교(정확히 100.0% 인 마켓이 나눗셈 끝자리 때문에 떨어지지 않게).
    --    골프 우승자(outright)는 제외: 선택지가 수십 개라 +10000 이상이 정상이고 합은 늘 100% 를 크게 넘는다.
    --    증명: tests/place-bet-market-guard.test.js (PGlite 위에서 이 파일을 그대로 실행).
    if v_key <> 'outright' then
      select coalesce(sum(case when q.a > 0 then 100.0 / (q.a + 100.0) when q.a < 0 then (-q.a) / ((-q.a) + 100.0) else 0 end), 0),
             coalesce(max(abs(q.a)), 0)
        into v_mkt_sum, v_mkt_max
        from (select (e.value->>'am')::numeric as a from jsonb_array_elements(v_game->v_key) e) q;
      if v_mkt_max >= c_max_abs_am then
        return jsonb_build_object('ok',false,'error','market temporarily unavailable','code','MKT_EXTREME'); end if;
      if round(v_mkt_sum, 6) < c_min_mkt_sum then
        return jsonb_build_object('ok',false,'error','market temporarily unavailable','code','MKT_SUM'); end if;
    end if;
    select (e.value->>'am')::numeric into v_srv_am
      from jsonb_array_elements(v_game->v_key) e where e.value->>'sel' = v_sel limit 1;
    if v_srv_am is null or v_srv_am = 0 then
      return jsonb_build_object('ok',false,'error','line not offered'); end if;
    v_dec := case when v_srv_am > 0 then 1 + v_srv_am/100.0 else 1 + 100.0/(-v_srv_am) end;
    v_dec := 1 + (v_dec - 1) * (1 - v_margin);   -- 마진 적용 (앱 dec() 락스텝)
    v_combo := v_combo * v_dec; v_nlegs := v_nlegs + 1;
    if v_gid0 is null then v_gid0 := v_gid; elsif v_gid0 <> v_gid then v_all_same := false; end if;
    -- stamp SERVER odds AND the server-priced decimal into the stored leg (overwrite client
    -- am/am0/dec0). ⚠️ dec0 도장이 핵심(2026-07-27 발견): sports-settle의 decOf()는 dec0를
    -- 우선 신뢰하는데 종전엔 클라이언트가 보낸 dec0가 그대로 저장돼 — 조작 클라가 dec0를
    -- 부풀리면 정산이 부풀린 배율로 지급하는 구멍이었다. 서버가 덮어쓰면 구조적으로 불가.
    -- 🧾 정산 2차 출처 키 (2026-09-16 사장님 승인 "정산 스코어 이중 출처"): live_games 행의 oid(The Odds
    --    API 이벤트 id)·hn·an(그쪽 팀 이름)을 **서버 값으로** leg 에 도장한다. 클라가 보낸 oid 는 여기서
    --    덮어써져 사라진다 — 클라가 다른 경기의 id 를 넣어 다른 스코어로 채점받는 길을 구조적으로 막는다.
    --    live_games 에 값이 없으면(골프·옛 행) null 로 남고, sports-settle 은 그 leg 를 ESPN 전용으로 본다.
    v_new_legs := v_new_legs || jsonb_build_array(v_leg || jsonb_build_object(
      'am', v_srv_am, 'am0', v_srv_am, 'dec0', round(v_dec, 6),
      'oid', v_game->>'oid', 'hn', v_game->>'hn', 'an', v_game->>'an'));
  end loop;

  -- SGP correlation haircut when all legs share one game (matches app + settle)
  if v_nlegs >= 2 and v_all_same then v_combo := 1 + (v_combo - 1) * (1 - c_haircut); end if;
  v_potential := round(p_stake * v_combo, 2);

  -- 4b) MAX LIABILITY guard — cap the house's exposure per bet (payout − stake = the
  --     profit the book pays if the bet wins). Blocks oversized action (e.g. a $100k
  --     single at -140 = ~$71k liability) that would put the book on the hook for more
  --     than c_max_liab. Change the constant above to adjust the ceiling.
  if (v_potential - p_stake) > c_max_liab then
    return jsonb_build_object('ok',false,'error',
      'Bet exceeds the maximum liability of $'||to_char(c_max_liab,'FM999,999')||' per bet. Please reduce your stake.');
  end if;

  -- 5) balance
  select balance into v_bal from accounts where acct_no=p_acct and server='sports';
  if coalesce(v_bal,0) < p_stake then return jsonb_build_object('ok',false,'error','insufficient balance'); end if;

  -- 6) debit + record with SERVER-stamped meta + SERVER-computed potential
  insert into ledger(acct_no,cust_id,server,kind,amount,ref)
    values (p_acct,v_cust,'sports','bet',-p_stake,'betstake-'||p_local_id);
  insert into positions(cust_id,acct_no,server,kind,local_id,symbol,side,stake,potential,status,game,pick,odds,size,meta)
    values (v_cust,p_acct,'sports','bet',p_local_id,p_symbol,'',p_stake,v_potential,'open',p_game,p_pick,
            p_odds, p_size, jsonb_set(p_meta,'{legs}',v_new_legs));
  return jsonb_build_object('ok',true,'potential',v_potential,'legs',v_nlegs);
end;$function$;
