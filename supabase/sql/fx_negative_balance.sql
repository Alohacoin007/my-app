-- Alpexa — FX 마이너스 잔고 보호 (사장님 정책 2026-12-25 "입금액까지만 잃음" · 승인 후 SQL Editor 에서 직접 실행)
-- ============================================================================
-- 왜: 홈은 "마이너스가 되면 자동으로 0 으로" 라고 약속하는데 서버에 그 코드가 없었다(운영 본문 2026-12-25 확인).
--     강제청산은 1분마다 돌아서, 가격이 한 번에 크게 뛰면 청산 손실이 잔고보다 커져 마이너스로 남는다.
-- 불변식: **열린 FX 포지션이 없는 계좌의 잔고는 0 아래로 남지 않는다.** (balance = 오프닝 + Σledger + Σfx정산 은 그대로)
-- 무엇을 바꾸나: FX 청산 전 경로(fx_close · fx_close_partial · fx_sltp · fx_stopout)가 지나는 정산 트리거 함수 하나.
--     ① 손익 반영 줄은 그대로. ② 반영 뒤 잔고가 마이너스이고 열린 포지션이 0개면 모자란 만큼을 ledger 1행으로 채운다
--        (kind 'nbp' · ref 'nbp-<정산 id>' = 정산 하나에 최대 1번). 비용은 회사 부담.
--     다른 포지션이 열려 있으면 채우지 않는다 — 이익 중인 포지션이 남았는데 채우면 손님이 돈을 더 받는다.
--     채우기가 실패해도 청산은 그대로 끝난다(경고만 남김) — 강제청산이 이것 때문에 멈추면 안 된다.
-- 실행 자체는 돈을 움직이지 않는다. 몇 번 실행해도 같다. 되돌리기: 아래 함수에서 "마이너스 잔고 보호" 블록만 지우고 다시 만든다.
-- ============================================================================

begin;

do $do$
declare v_bad text;
begin
  -- 사전 점검: 하나라도 예상과 다르면 아무것도 바꾸지 않고 멈춘다
  if position('update accounts set balance = round((coalesce(balance,0) + NEW.pnl)::numeric, 2)' in pg_get_functiondef('public.apply_settlement_to_balance()'::regprocedure)) = 0
     and position('returning balance into v_bal' in pg_get_functiondef('public.apply_settlement_to_balance()'::regprocedure)) = 0 then
    raise exception '정산 트리거 본문이 확인했던 것과 다름 — 중단';
  end if;
  select string_agg(conname, ', ') into v_bad from pg_constraint
   where conrelid = 'public.ledger'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%' and pg_get_constraintdef(oid) not like '%nbp%';
  if v_bad is not null then raise exception 'ledger.kind 제약이 nbp 를 막음: % — 중단', v_bad; end if;
  select string_agg(column_name, ', ') into v_bad from information_schema.columns
   where table_schema = 'public' and table_name = 'ledger' and is_nullable = 'NO' and column_default is null and is_identity = 'NO'
     and column_name not in ('acct_no','cust_id','server','kind','amount','ref');
  if v_bad is not null then raise exception 'ledger 에 모르는 필수 칸: % — 중단', v_bad; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'settlements' and column_name = 'id') then
    raise exception 'settlements.id 없음 — 중단'; end if;
end $do$;

create or replace function public.apply_settlement_to_balance()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare v_bal numeric;
begin
  -- FX 거래 청산 손익만 서버측에서 잔고에 반영 (크립토/스포츠는 다음 단계)
  if NEW.server = 'fx' and NEW.acct_no is not null and NEW.acct_no <> '' and NEW.pnl is not null then
    update accounts set balance = round((coalesce(balance,0) + NEW.pnl)::numeric, 2)
    where acct_no = NEW.acct_no
    returning balance into v_bal;      -- 계좌 행 잠금 아래에서 읽은 새 잔고 (동시 청산은 여기서 줄을 선다)

    -- 마이너스 잔고 보호: 열린 FX 포지션이 하나도 없을 때만 모자란 만큼 채운다
    if v_bal < 0 and not exists (select 1 from positions where acct_no = NEW.acct_no and server = 'fx' and status = 'open') then
      begin
        insert into ledger(acct_no, cust_id, server, kind, amount, ref)
          values (NEW.acct_no, NEW.cust_id, 'fx', 'nbp', -v_bal, 'nbp-' || NEW.id);
      exception when others then
        raise warning 'NBP 실패 % (잔고 %): %', NEW.acct_no, v_bal, sqlerrm;
      end;
    end if;
  end if;
  return NEW;
end $function$;

commit;

-- ── 확인: 순서대로 true, 1, 0 ──
select position('마이너스 잔고 보호' in pg_get_functiondef('public.apply_settlement_to_balance()'::regprocedure)) > 0 as nbp_on,
       (select count(*) from pg_trigger where tgrelid = 'public.settlements'::regclass and not tgisinternal and tgenabled <> 'D' and tgfoid = 'public.apply_settlement_to_balance()'::regprocedure) as settle_triggers,
       (select count(*) from public.accounts where server = 'fx' and balance < 0) as negative_now;
