-- Alpexa — 금·은 매일 휴식시간(뉴욕 17:00~18:02) 거래 차단 (사장님 승인 후 SQL Editor 에서 직접 실행)
-- ============================================================================
-- 왜: 금·은 시세는 일~목 뉴욕 17:00 에 멈추고 18:01 에 다시 나온다(2026-12-09~23 1분봉 실측, 전일 동일). 그 한 시간 동안
--     prices.updated_at 은 계속 새로 찍혀 신선도 검사를 통과하고, 휴장 관문은 자산군(FX) 단위라 "열림" → 멈춘 가격으로 체결된다.
-- 불변식: **시세가 멈춘 시간에는 고객이 그 종목을 열 수도 닫을 수도 없다.**
-- 무엇을 바꾸나: ① fx_symbol_open 신설 = fx_market_open + 귀금속 휴식.
--     ② 고객 주문 4곳(fx_open · fx_close · fx_close_partial · fx_pending_fill)이 휴장을 묻는 **한 줄만** 새 함수로 바꾼다.
--        지금 운영 중인 본문을 읽어 그 자리에서 바꾸므로 다른 줄은 한 글자도 안 바뀐다. 그 줄이 정확히 1개가 아니면 전체 취소.
--     손절·익절·강제청산 엔진은 원래 이 관문을 안 거친다 — 무변경. 돈 이동 0. 몇 번 실행해도 같다.
-- 되돌리기: fx_symbol_open 본문에서 귀금속 if 한 줄을 지우고 다시 만든다 (= 지금과 같은 판정).
-- ============================================================================

begin;

create or replace function public.fx_symbol_open(p_symbol text, p_cls text, p_at timestamptz default now())
returns boolean language plpgsql stable as $$
declare
  v_et  timestamp := p_at at time zone 'America/New_York';   -- 뉴욕 벽시계 (DST 자동 반영)
  v_min int := extract(hour from v_et)*60 + extract(minute from v_et);
begin
  if not public.fx_market_open(p_cls, p_at) then return false; end if;   -- 주말·성탄·신정·주식 시간은 지금 규칙 그대로
  -- 금·은 등 귀금속: 매일 17:00~18:02 ET 쉰다 (통화쌍은 이 시간에도 움직인다)
  if upper(coalesce(p_cls,'')) = 'FX' and p_symbol ~ '^X(AU|AG|PT|PD)' and v_min >= 17*60 and v_min < 18*60+2 then return false; end if;
  return true;
end;
$$;

do $do$
declare r record; d text; n int;
begin
  for r in select * from (values
    ('public.fx_open(text,text,text,numeric,numeric,numeric,numeric)', 'public.fx_market_open(v_cls)',        'public.fx_symbol_open(p_symbol, v_cls)'),
    ('public.fx_close(text)',                                          'public.fx_market_open(v_cls, now())', 'public.fx_symbol_open(v_sym, v_cls)'),
    ('public.fx_close_partial(text,numeric,text)',                     'public.fx_market_open(v_cls, now())', 'public.fx_symbol_open(v_sym, v_cls)'),
    ('public.fx_pending_fill(integer)',                                'public.fx_market_open(r.cls)',        'public.fx_symbol_open(r.symbol, r.cls)')
  ) t(sig, was, want) loop
    d := pg_get_functiondef(r.sig::regprocedure);
    if position(r.want in d) > 0 then continue; end if;      -- 이미 바뀜 (다시 실행한 경우)
    n := (length(d) - length(replace(d, r.was, ''))) / length(r.was);
    if n <> 1 then raise exception '% : 휴장 관문 줄이 %개 (1개여야 함) — 아무것도 바꾸지 않고 중단', r.sig, n; end if;
    execute replace(d, r.was, r.want);
  end loop;
end $do$;

commit;

-- ── 확인: 순서대로 true, false, false, true, true, 4 ──
select public.fx_symbol_open('XAUUSD','FX', timestamptz '2026-12-28 21:59:00+00') as gold_1659,
       public.fx_symbol_open('XAUUSD','FX', timestamptz '2026-12-28 22:30:00+00') as gold_1730,
       public.fx_symbol_open('XAGUSD','FX', timestamptz '2026-12-28 23:01:00+00') as silver_1801,
       public.fx_symbol_open('XAUUSD','FX', timestamptz '2026-12-28 23:02:00+00') as gold_1802,
       public.fx_symbol_open('EURUSD','FX', timestamptz '2026-12-28 22:30:00+00') as eurusd_1730,
       (select count(*) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
         where s.nspname = 'public' and p.proname in ('fx_open','fx_close','fx_close_partial','fx_pending_fill')
           and p.prosrc like '%public.fx_symbol_open(%') as gates_switched;
