-- Alpexa — IB 포털: 고객 연결 "요청" → 관리자 승인 (2026-12-06 사장님 "아이비 포털에서도 고객아이디를 넣으면 링크되도록" → "권장안으로 진행해")
-- ============================================================================
-- 왜 요청·승인인가: 고객 ID 는 P-#### (경우의 수 9,000). IB 가 넣는 즉시 연결되면 번호를 찍어 남의 고객을 가져갈 수 있다.
-- 그래서 IB 는 **요청만** 넣고, agent_links(커미션 귀속 = 돈)에 쓰는 것은 관리자 승인 RPC 하나뿐이다.
--
-- agent_links 를 쓰는 곳 (이 파일 이후):
--   ① 가입 화면 추천 코드 — 손님 본인 cust_id 만 (rls_money_lockdown.sql agent_links_ins)
--   ② 백오피스 Agents 화면 Link / ✕ — 관리자
--   ③ agent_link_decide() — 관리자가 IB 요청을 승인할 때 (이 파일 · 새로 추가되는 유일한 길)
--   IB 포털은 agent_links 에 쓰지 못한다 — agent_link_requests 에 pending 한 줄만.
--
-- 불변식: **한 고객에 연결된 IB 몫(share)의 합 ≤ 100%.**
--   · agent_links 트리거가 어느 길로 들어오든 지킨다 (②에서 두 IB 에 100%씩 연결 = 커미션 2번 지급 — 지금은 막는 것이 없다).
--   · 이미 있는 행은 건드리지 않는다. 맨 아래 확인 쿼리가 기존 위반을 보여 준다(있으면 Agents 화면에서 정리).
--
-- 전제: agent_auth.sql 실행 완료(agent_sessions · agent_from_token). 재실행 안전(멱등). 돈 이동 0.
-- 증명: tests/agent-link-requests.test.js (PGlite 위에서 이 파일을 그대로 실행).
-- ============================================================================

-- ① 요청 테이블 — 손님·IB 는 직접 못 읽고 못 쓴다 (RPC 만). 관리자는 읽기만(결정은 RPC).
create table if not exists public.agent_link_requests (
  id         bigserial primary key,
  agent_code text not null,
  cust_id    text not null,
  status     text not null default 'pending' check (status in ('pending','approved','rejected')),
  note       text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
-- 같은 IB · 같은 고객의 대기 요청은 한 줄 (같은 요청 2번 = 1번)
create unique index if not exists agent_link_requests_one_pending
  on public.agent_link_requests(agent_code, cust_id) where status = 'pending';
create index if not exists agent_link_requests_agent on public.agent_link_requests(agent_code, created_at desc);
alter table public.agent_link_requests enable row level security;
revoke all on public.agent_link_requests from anon, authenticated;
grant select on public.agent_link_requests to authenticated;
drop policy if exists agent_link_requests_admin_sel on public.agent_link_requests;
create policy agent_link_requests_admin_sel on public.agent_link_requests for select using ( public.is_admin() );

-- ② 불변식 트리거: 한 고객의 IB 몫 합 ≤ 100% (다른 IB 들의 몫 + 새 몫). 같은 IB 의 행은 자기 몫으로 한 번만 센다.
create or replace function public.agent_links_share_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_other numeric; v_new numeric := coalesce(NEW.share, 100);
begin
  if v_new <= 0 or v_new > 100 then
    raise exception 'IB share must be between 0 and 100 (got %)', v_new using errcode = 'check_violation';
  end if;
  select coalesce(sum(s), 0) into v_other from (
    select max(coalesce(share, 100)) as s from public.agent_links
     where cust_id = NEW.cust_id and agent_code <> NEW.agent_code
       and (TG_OP = 'INSERT' or id <> NEW.id)
     group by agent_code) x;
  if v_other + v_new > 100 then
    raise exception 'Customer %: other IBs already hold % of 100 — adding % would exceed 100%%', NEW.cust_id, v_other, v_new
      using errcode = 'check_violation';
  end if;
  return NEW;
end;$$;
drop trigger if exists trg_agent_links_share_guard on public.agent_links;
create trigger trg_agent_links_share_guard
  before insert or update of share, cust_id, agent_code on public.agent_links
  for each row execute function public.agent_links_share_guard();

-- ③ IB 포털: 연결 요청. IB 코드는 세션에서만 나온다. 대기 10건 · 24시간 20건 상한 (번호 찍기 방지).
create or replace function public.agent_request_link(p_token uuid, p_cust text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c text := public.agent_from_token(p_token); v_in text := upper(btrim(coalesce(p_cust, ''))); v_cust text;
begin
  if c is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if v_in !~ '^[A-Z]{1,4}-[0-9]{1,10}$' then
    return jsonb_build_object('ok', false, 'error', 'Enter the customer ID (looks like P-1234).');
  end if;
  if (select count(*) from public.agent_link_requests where agent_code = c and status = 'pending') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'You have 10 requests waiting for review. Please wait for a decision.');
  end if;
  if (select count(*) from public.agent_link_requests where agent_code = c and created_at > now() - interval '24 hours') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'Daily request limit reached. Try again tomorrow.');
  end if;
  select cust_id into v_cust from public.players where upper(cust_id) = v_in limit 1;
  if v_cust is null then
    return jsonb_build_object('ok', false, 'error', 'No customer with that ID. Check it and try again.');
  end if;
  if exists (select 1 from public.agent_links where agent_code = c and cust_id = v_cust) then
    return jsonb_build_object('ok', false, 'error', 'This customer is already linked to you.');
  end if;
  if exists (select 1 from public.agent_link_requests where agent_code = c and cust_id = v_cust and status = 'pending') then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  begin
    insert into public.agent_link_requests(agent_code, cust_id) values (c, v_cust);
  exception when unique_violation then return jsonb_build_object('ok', true, 'duplicate', true);
  end;
  return jsonb_build_object('ok', true);
end;$$;

-- ④ IB 포털: 내 요청 목록 (내 것만 · 고객 이름은 주지 않는다 — 승인 전에는 ID 만).
create or replace function public.agent_link_requests_mine(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c text := public.agent_from_token(p_token);
begin
  if c is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  return jsonb_build_object('ok', true, 'requests', coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select cust_id, status, note, created_at, decided_at from public.agent_link_requests
       where agent_code = c order by created_at desc limit 30) x), '[]'::jsonb));
end;$$;

-- ⑤ 관리자: 승인 / 거절. 승인만 agent_links 에 쓴다(불변식은 ② 트리거가 지킨다). 두 번 눌러도 한 번.
create or replace function public.agent_link_decide(p_id bigint, p_approve boolean, p_share numeric default 100, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r public.agent_link_requests%rowtype; v_share numeric := coalesce(p_share, 100);
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'error', 'not admin'); end if;
  select * into r from public.agent_link_requests where id = p_id for update;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'request not found'); end if;
  if r.status <> 'pending' then return jsonb_build_object('ok', true, 'duplicate', true, 'status', r.status); end if;
  if not coalesce(p_approve, false) then
    update public.agent_link_requests set status = 'rejected', note = nullif(btrim(coalesce(p_note, '')), ''), decided_at = now() where id = p_id;
    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;
  if v_share <= 0 or v_share > 100 then return jsonb_build_object('ok', false, 'error', 'share must be between 0 and 100'); end if;
  if not exists (select 1 from public.agents where code = r.agent_code and coalesce(status, 'active') = 'active') then
    return jsonb_build_object('ok', false, 'error', 'IB is not active');
  end if;
  if not exists (select 1 from public.players where cust_id = r.cust_id) then
    return jsonb_build_object('ok', false, 'error', 'customer no longer exists');
  end if;
  if not exists (select 1 from public.agent_links where agent_code = r.agent_code and cust_id = r.cust_id) then
    begin
      insert into public.agent_links(agent_code, cust_id, share) values (r.agent_code, r.cust_id, v_share);
    exception when check_violation then
      return jsonb_build_object('ok', false, 'error', SQLERRM);
    end;
  end if;
  update public.agent_link_requests set status = 'approved', decided_at = now() where id = p_id;
  return jsonb_build_object('ok', true, 'status', 'approved', 'agent', r.agent_code, 'cust', r.cust_id, 'share', v_share);
end;$$;

-- ── 실행 권한 ─────────────────────────────────────────────────────────────────
revoke all on function public.agent_links_share_guard()                       from public, anon, authenticated;
revoke all on function public.agent_request_link(uuid, text)                  from public;
revoke all on function public.agent_link_requests_mine(uuid)                  from public;
revoke all on function public.agent_link_decide(bigint, boolean, numeric, text) from public, anon;
grant execute on function public.agent_request_link(uuid, text)               to anon, authenticated;
grant execute on function public.agent_link_requests_mine(uuid)               to anon, authenticated;
grant execute on function public.agent_link_decide(bigint, boolean, numeric, text) to authenticated;   -- 안에서 is_admin() 검사

-- ── 확인 (기대: 위반 0행) — 지금 이미 몫 합이 100% 를 넘는 고객. 있으면 백오피스 Agents 화면에서 정리.
select cust_id, sum(s) as total_share, count(*) as ibs from (
  select cust_id, agent_code, max(coalesce(share, 100)) as s from public.agent_links group by cust_id, agent_code) x
 group by cust_id having sum(s) > 100;
