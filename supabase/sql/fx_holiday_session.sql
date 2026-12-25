-- Alpexa — FX 성탄·신정 휴장 (사장님 승인 후 SQL Editor 에서 직접 실행)
-- ============================================================================
-- 왜: FX 휴장 규칙이 주말뿐이다. 성탄·신정에는 시세가 멈추는데(2026-12-24 실측: 뉴욕 13:08 이 마지막) 서버는 "열림" 이고,
--     prices.updated_at 은 계속 새로 찍혀 120초 신선도 검사도 통과한다 → 멈춘 가격으로 열기·닫기가 체결된다(정지가 차익거래).
-- 불변식: **시세가 멈춘 시간에는 고객이 FX 를 열 수도 닫을 수도 없다.**
-- 규칙: 12-24 · 12-31 은 13:00 ET 에 닫고, 12-25 · 01-01 은 18:00 ET 에 연다 (뉴욕시각 · 매년 자동 · 주말 규칙은 그대로 함께 적용).
--     근거 = 우리 시세 실봉: 2025 성탄 · 2026 신정 · 2026 성탄 전부 13시대에 끊김. 재개는 통화쌍 16시대부터 드문드문, 금·은 18:00.
-- 무엇을 바꾸나: fx_market_open **하나**. 이 함수를 부르는 fx_open · fx_close · fx_close_partial · 대기주문 체결이 자동으로 따른다.
--     인자·반환·stable 그대로. 돈 이동 0. 몇 번 실행해도 같다. 크립토·주식 규칙 무변경.
-- 되돌리기: 아래 "성탄·신정" 세 줄(주석 포함)을 지우고 다시 실행.
-- ============================================================================

create or replace function public.fx_market_open(p_cls text, p_at timestamptz default now())
returns boolean language plpgsql stable as $$
declare
  v_et  timestamp := p_at at time zone 'America/New_York';   -- 뉴욕 벽시계 (DST 자동 반영)
  v_day date := v_et::date;
  v_dow int := extract(dow from v_et);                       -- 0=일 … 6=토
  v_min int := extract(hour from v_et)*60 + extract(minute from v_et);
begin
  if upper(coalesce(p_cls,'')) = 'CRYPTO' then
    return true;                                             -- 24/7
  elsif upper(p_cls) = 'FX' then
    -- 성탄·신정: 전날 13:00 ET ~ 당일 18:00 ET 휴장 (2026-12-25 · 근거와 배포본 = fx_holiday_session.sql)
    if to_char(v_et,'MM-DD') in ('12-24','12-31') and v_min >= 13*60 then return false; end if;
    if to_char(v_et,'MM-DD') in ('12-25','01-01') and v_min <  18*60 then return false; end if;
    if v_dow = 6 then return false; end if;                  -- 토 휴장
    if v_dow = 0 then return v_min >= 17*60; end if;         -- 일 17:00 ET 개장
    if v_dow = 5 then return v_min <  17*60; end if;         -- 금 17:00 ET 폐장
    return true;                                             -- 월–목
  else                                                       -- STOCK / INDEX
    if v_dow = 0 or v_dow = 6 then return false; end if;
    if public.fx_is_us_holiday(v_day) then return false; end if;
    return v_min >= 9*60+30
       and v_min <  (case when public.fx_is_us_half_day(v_day) then 13*60 else 16*60 end);
  end if;
end;
$$;

-- ── 확인 (기대값을 옆에 적었다) ──
select public.fx_market_open('FX', timestamptz '2026-12-31 17:59:00+00') as eve_before_1pm,     -- true  (뉴욕 12:59)
       public.fx_market_open('FX', timestamptz '2026-12-31 18:00:00+00') as eve_after_1pm,      -- false (뉴욕 13:00)
       public.fx_market_open('FX', timestamptz '2027-01-01 15:00:00+00') as new_year_day,       -- false
       public.fx_market_open('FX', timestamptz '2027-01-03 22:00:00+00') as sunday_reopen,      -- true  (일 17:00)
       public.fx_market_open('FX', timestamptz '2027-01-05 15:00:00+00') as normal_tuesday,     -- true
       public.fx_market_open('CRYPTO', timestamptz '2027-01-01 15:00:00+00') as crypto_always;  -- true
