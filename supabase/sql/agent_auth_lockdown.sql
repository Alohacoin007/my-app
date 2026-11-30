-- Alpexa — IB 포털 잠금 (2/2) — ⚠️ 새 agent.html · signup.html · manager-mobile.html 이 **라이브인 뒤에만** 실행
-- ============================================================================
-- 전제: agent_auth.sql(1/2) 실행 완료 + 새 포털이 agent_login/agent_dashboard RPC 로 동작 중.
-- 이걸 먼저 돌리면 옛 포털(브라우저 PIN 비교)은 로그인이 막힌다 — 그게 이 파일의 목적이다.
--
-- 하는 일:
--   ① 평문 PIN 제거 — 해시만 남긴다. 이후 관리자가 PIN 을 넣으면 트리거가 해시로 바꾸고 평문은 비운다.
--   ② 공개 읽기 잠금 — agents · agent_payouts 는 관리자만 읽는다. agent_links 는 관리자 + 그 고객 본인.
--   ③ 출금 직접 쓰기 잠금 — 포털은 agent_request_payout RPC 로만 (IB 코드는 세션에서만 나온다).
--   ④ 수수료 계산 함수의 공개 실행 회수 — 아무 IB 코드로 남의 수수료를 조회하지 못하게.
-- 남는 것(별도 승인 2단계): settlements 공개 읽기 — 고객 앱 여러 곳이 읽어서 범위가 크다.
-- 증명: tests/agent-auth.test.js (PGlite 위에서 이 파일을 그대로 실행). 몇 번 돌려도 같다.
-- ============================================================================

-- ① 평문 PIN 제거 (해시 먼저 채우고 → 평문 비움)
update public.agents set pin_hash = crypt(btrim(pin::text), gen_salt('bf'))
 where pin is not null and btrim(pin::text) <> ''
   and (pin_hash is null or crypt(btrim(pin::text), pin_hash) <> pin_hash);
alter table public.agents alter column pin drop not null;
update public.agents set pin = null where pin is not null;

create or replace function public.agent_hash_pin()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if NEW.pin is not null and btrim(NEW.pin::text) <> '' then
    NEW.pin_hash := crypt(btrim(NEW.pin::text), gen_salt('bf'));
  end if;
  NEW.pin := null;                     -- 평문은 저장하지 않는다 (관리자 화면은 새 PIN 을 만들 때 한 번만 보여 준다)
  return NEW;
end;$$;

-- ② · ③ 정책 (rls_money_lockdown.sql 의 열린 SELECT/INSERT 를 교체)
drop policy if exists agents_sel on public.agents;
create policy agents_sel on public.agents for select using ( public.is_admin() );

drop policy if exists agent_links_sel on public.agent_links;
create policy agent_links_sel on public.agent_links for select using ( public.is_admin() or public.owns_cust(cust_id) );

drop policy if exists agent_payouts_sel on public.agent_payouts;
create policy agent_payouts_sel on public.agent_payouts for select using ( public.is_admin() );
drop policy if exists agent_payouts_ins on public.agent_payouts;
create policy agent_payouts_ins on public.agent_payouts for insert with check ( public.is_admin() );

-- ④
revoke execute on function public.agent_commission_for(text) from public, anon, authenticated;
revoke execute on function public.agent_available_for(text)  from public, anon, authenticated;
