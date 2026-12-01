-- Alpexa — 운영 알림: 신규 가입 · 입금 신청 · 출금 신청이 생기면 운영자 메일로 알린다.
-- 2026-12-01 사장님 "신규가입자 알림 출금 입금 알림을 … 으로 보내".
-- ============================================================================
-- 무엇: AFTER INSERT 트리거 2개가 Edge 함수 ops-notify 를 비동기(pg_net)로 부른다. 그 함수는 메일만 보낸다.
-- 돈: 이동 0 · 잔고/원장/requests 값 변경 0. 이 파일은 행을 **읽어서 알릴 뿐**이다(NEW 를 고치지 않는다).
-- 손님 흐름: 영향 0. 호출은 비동기이고 모든 예외를 삼킨다 → 알림이 죽어도 가입·신청은 그대로 된다.
-- 기존 트리거(환영 메일 trg_welcome_email · 출금 가드 trg_guard_withdraw 등)는 건드리지 않는다 — 이름이 다른 새 트리거.
-- 중복: 같은 행으로 두 번 불려도 메일은 한 통 (Resend Idempotency-Key = ops-<kind>-<행 id>).
--
-- 실행 전:
--   1) 함수 배포:  supabase functions deploy ops-notify   (대시보드에서 Verify JWT = OFF)
--   2) Secrets:  OPS_NOTIFY_EMAIL = 받는 주소.  RESEND_API_KEY · CRON_SECRET 은 기존 것 그대로.
--   3) 아래 <CRON_SECRET> 두 곳을 실제 CRON_SECRET 값으로 바꾼다 (cron_secure.sql · send_welcome.sql 과 같은 값).
-- 그다음 이 파일 전체를 SQL Editor 에서 실행 (재실행 안전).
-- 끄기:  drop trigger if exists trg_ops_notify_signup on public.players;
--        drop trigger if exists trg_ops_notify_request on public.requests;
-- ============================================================================

create extension if not exists pg_net;

-- ① 신규 가입 (환영 메일과 같은 조건: 진짜 셀프 가입만 — auth 사용자 + 이메일이 있는 행)
create or replace function public.ops_notify_signup()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if NEW.auth_id is null or NEW.email is null or length(trim(NEW.email)) = 0 then
    return NEW;
  end if;
  perform net.http_post(
    url:='https://grxnbgtfnaayeluenvqh.supabase.co/functions/v1/ops-notify?token=<CRON_SECRET>',
    headers:='{"Content-Type":"application/json","Authorization":"Bearer sb_publishable_ow1DihBdAAvNtnb1H0Kojw_7vbeMKFu"}'::jsonb,
    body:=jsonb_build_object('kind','signup','id',NEW.id::text,'name',coalesce(NEW.name,''),'cust_id',coalesce(NEW.cust_id,''),
                             'email',NEW.email,'country',coalesce(to_jsonb(NEW)->>'country',''),'at',now())
  );
  return NEW;
exception when others then
  return NEW;   -- 알림 실패가 가입을 막으면 안 된다
end;$$;

drop trigger if exists trg_ops_notify_signup on public.players;
create trigger trg_ops_notify_signup
  after insert on public.players
  for each row execute function public.ops_notify_signup();

-- ② 입금 · 출금 신청 (손님이 넣은 대기 중 신청만. 이체·관리자가 넣은 승인 완료 행은 알리지 않는다)
create or replace function public.ops_notify_request()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if NEW.type not in ('deposit','withdraw') or coalesce(NEW.status,'pending') <> 'pending' then
    return NEW;
  end if;
  perform net.http_post(
    url:='https://grxnbgtfnaayeluenvqh.supabase.co/functions/v1/ops-notify?token=<CRON_SECRET>',
    headers:='{"Content-Type":"application/json","Authorization":"Bearer sb_publishable_ow1DihBdAAvNtnb1H0Kojw_7vbeMKFu"}'::jsonb,
    body:=jsonb_build_object('kind',NEW.type,'id',coalesce(NEW.local_id, to_jsonb(NEW)->>'id'),'name',coalesce(NEW.name,''),'cust_id',coalesce(NEW.cust_id,''),
                             'acct_no',coalesce(NEW.acct_no,''),'server',coalesce(NEW.server,''),'amount',NEW.amount,'asset',coalesce(NEW.asset,''),
                             'network',coalesce(NEW.network,''),'at',now())
    -- 출금 계좌/지갑 주소(address)는 일부러 보내지 않는다 — 은행 정보를 메일함에 남기지 않는다.
  );
  return NEW;
exception when others then
  return NEW;   -- 알림 실패가 신청을 막으면 안 된다
end;$$;

drop trigger if exists trg_ops_notify_request on public.requests;
create trigger trg_ops_notify_request
  after insert on public.requests
  for each row execute function public.ops_notify_request();

-- 확인: 트리거 2개가 보이면 된다.
select tgname, tgrelid::regclass as on_table from pg_trigger where tgname like 'trg_ops_notify_%' order by 1;
