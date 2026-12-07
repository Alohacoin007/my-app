-- Alpexa — 미국 증시 휴장일·조기폐장일에 2027년분 추가 (2026-12-07 사장님 "2번 빼고 전부 실행해" · 마무리 목록 7번)
-- ============================================================================
-- 왜: 주식 세션 관문 fx_market_open 이 읽는 휴일 목록이 2027-01-01 에서 끝난다. 그대로 두면 2027-01-18(MLK)부터
--     **장은 닫혔는데 우리는 열려 있다** — 전날 종가에 멈춘 가격으로 주문이 체결된다(정지가 차익거래).
-- 무엇을 바꾸나: 날짜 목록을 가진 **두 함수만** 다시 만든다. fx_market_open · fx_open · fx_close · 대기주문 엔진은 건드리지 않는다
--     (그들이 이 두 함수를 부른다 — 인자·반환·immutable 그대로). 돈 이동 0. 몇 번 돌려도 같다.
-- 불변식(그대로): 주식은 뉴욕 정규장이 열려 있을 때만 거래된다 — 휴장일 닫힘 · 조기폐장일은 13:00 ET 까지.
-- 출처: NYSE 공식 "Holidays & Trading Hours" (2026 · 2027 · 2028 일정).
--   2027 휴장: 1/1 · 1/18(MLK) · 2/15 · 3/26(성금요일) · 5/31 · 6/18(준틴스 관측) · 7/5(독립기념일 관측) · 9/6 · 11/25 · 12/24(성탄절 관측)
--   2027 조기폐장(13:00 ET): 11/26. (12/24 는 관측 휴장이라 조기폐장이 아니다.)
-- 화면 사본 3곳(webtrade · trading · terminal)도 같은 목록으로 이미 배포돼 있다 — 한쪽만 바꾸면 화면은 열렸다는데 서버가 거절한다.
-- 증명: tests/us-holidays-2027.test.js. 다음 연장: 2027년 12월 초에 2028년분(같은 방식).
-- ============================================================================

create or replace function public.fx_is_us_holiday(p_day date)
returns boolean language sql immutable as $$
  select p_day in (
    date '2026-01-01', date '2026-01-19', date '2026-02-16', date '2026-04-03', date '2026-05-25',
    date '2026-06-19', date '2026-07-03', date '2026-09-07', date '2026-11-26', date '2026-12-25',
    date '2027-01-01', date '2027-01-18', date '2027-02-15', date '2027-03-26', date '2027-05-31',
    date '2027-06-18', date '2027-07-05', date '2027-09-06', date '2027-11-25', date '2027-12-24'
  );
$$;

create or replace function public.fx_is_us_half_day(p_day date)
returns boolean language sql immutable as $$
  select p_day in (date '2026-11-27', date '2026-12-24', date '2027-11-26');
$$;

-- ── 확인 (기대값을 옆에 적었다) ──
select public.fx_is_us_holiday(date '2027-01-18')  as mlk_2027_closed,          -- true
       public.fx_is_us_holiday(date '2027-01-19')  as next_day_open,            -- false
       public.fx_is_us_half_day(date '2027-11-26') as day_after_thanksgiving,   -- true
       public.fx_market_open('STOCK', timestamptz '2027-01-18 16:00:00+00') as stock_open_on_mlk,     -- false
       public.fx_market_open('STOCK', timestamptz '2027-01-19 16:00:00+00') as stock_open_next_day;   -- true
