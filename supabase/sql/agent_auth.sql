-- Alpexa — IB(에이전트) 포털: 서버 로그인 · 세션 · 내 데이터만 (1/2: 추가만 — 지금 돌려도 기존 포털 안 깨짐)
-- ============================================================================
-- 2026-11-30 사장님 "보안부터 진행해" (변경표·불변식 승인).
--
-- 문제 (rls_money_lockdown.sql 의 "구조적 약점, 백로그"):
--   agent.html 이 공개 키(anon)로 agents 를 통째로 읽어 **브라우저에서 PIN 을 비교**했다.
--   → 누구나 모든 IB 의 코드+PIN 을 조회 → 계정 탈취 · 남의 이름으로 출금 신청.
--   또 settlements 2000줄 · 모든 IB 의 출금 주소/은행 정보를 anon 으로 읽었다.
--
-- INVARIANT (tests/agent-auth.test.js 가 진짜 Postgres(PGlite) 위에서 증명):
--   IB 는 서버가 PIN 을 확인한 뒤 받은 세션으로만 **자기** 데이터를 본다.
--   PIN 은 서버 밖으로 나가지 않는다(해시만 저장 · 비교도 서버). 출금 신청의 IB 코드는
--   세션에서만 나온다(남의 이름 불가). 수수료 숫자의 진실 = 서버 한 곳
--   (agent_payout_guard.sql 의 같은 공식 — 평생 합계는 agent_commission_for 와 같다).
--
-- 배포 순서 (반대로 하면 IB 로그인이 막힌다):
--   ① 이 파일 실행  ② 새 agent.html · signup.html · manager-mobile.html 배포 확인
--   ③ agent_auth_lockdown.sql 실행 (평문 PIN 제거 · 공개 읽기 잠금)
-- 이 파일은 몇 번 돌려도 같다(멱등).
-- ============================================================================

create extension if not exists pgcrypto;

-- ① PIN 해시 칸. 이 단계에서는 평문 pin 을 **지우지 않는다** — 옛 포털이 ②까지 계속 돌아야 하므로.
--    관리자가 PIN 을 넣거나 바꾸면 트리거가 해시를 같이 만든다 (백오피스 코드 변경 없이).
alter table public.agents add column if not exists pin_hash text;

create or replace function public.agent_hash_pin()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if NEW.pin is not null and btrim(NEW.pin::text) <> '' then
    NEW.pin_hash := crypt(btrim(NEW.pin::text), gen_salt('bf'));
  end if;
  return NEW;
end;$$;
drop trigger if exists trg_agent_hash_pin on public.agents;
create trigger trg_agent_hash_pin before insert or update of pin on public.agents
  for each row execute function public.agent_hash_pin();

-- 기존 IB 들의 해시를 채운다 (해시가 없거나 평문과 안 맞는 행만 — 다시 돌려도 같은 결과).
update public.agents set pin_hash = crypt(btrim(pin::text), gen_salt('bf'))
 where pin is not null and btrim(pin::text) <> ''
   and (pin_hash is null or crypt(btrim(pin::text), pin_hash) <> pin_hash);

-- ② 세션 · 로그인 실패 기록 — 손님(anon/authenticated)은 직접 못 본다 (정책 0개 + 권한 회수).
create table if not exists public.agent_sessions (
  token      uuid primary key default gen_random_uuid(),
  agent_code text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours'
);
create index if not exists agent_sessions_code on public.agent_sessions(agent_code);
alter table public.agent_sessions enable row level security;
revoke all on public.agent_sessions from anon, authenticated;

create table if not exists public.agent_login_attempts (
  key          text primary key,           -- 입력한 코드/이메일 (소문자) — 있는 IB 인지와 무관하게 센다
  fails        int not null default 0,
  locked_until timestamptz,
  updated_at   timestamptz not null default now()
);
alter table public.agent_login_attempts enable row level security;
revoke all on public.agent_login_attempts from anon, authenticated;

-- ③ 출금 신청 멱등 키 (같은 신청 2번 = 1번). 백오피스 조정 행은 null 이라 영향 없음.
alter table public.agent_payouts add column if not exists client_ref text;
create unique index if not exists agent_payouts_client_ref
  on public.agent_payouts(agent_code, client_ref) where client_ref is not null;

-- ── 내부 도우미 (손님에게 실행 권한 없음) ──────────────────────────────────────
create or replace function public.agent_from_token(p_token uuid)
returns text language sql stable security definer set search_path = public as $$
  select agent_code from public.agent_sessions where token = p_token and expires_at > now()
$$;

-- 기간 수수료 = agent_commission_for 와 **같은 공식** + 시작 시각 필터 (null = 평생).
-- 평생 total 이 agent_commission_for(code) 와 같은지는 테스트가 확인한다.
create or replace function public.agent_commission_parts(p_code text, p_from timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.agents%rowtype; v_fx numeric; v_sp numeric; v_cr numeric; v_n int;
begin
  select * into a from public.agents where code = p_code;
  if a.code is null then return null; end if;
  with links as (
    select cust_id, max(coalesce(share,100))/100.0 as sh
      from public.agent_links where agent_code = p_code group by cust_id
  )
  select
    coalesce(sum(case when s.server='fx'     and s.kind='fx_close'     then s.stake * l.sh end),0),
    coalesce(sum(case when s.server='sports' and left(s.kind,4)='bet_' then -s.pnl  * l.sh end),0),
    coalesce(sum(case when s.kind='crypto_fee'                         then s.stake * l.sh end),0),
    count(*)
    into v_fx, v_sp, v_cr, v_n
  from public.settlements s join links l on l.cust_id = s.cust_id
  where p_from is null or s.created_at >= p_from;
  return jsonb_build_object(
    'fx_lots', round(v_fx,2), 'sports_net', round(v_sp,2), 'crypto_fees', round(v_cr,2), 'trades', v_n,
    'c_fx', round(v_fx * coalesce(a.fx_per_lot,0), 2),
    'c_sports', round(v_sp * coalesce(a.sports_net_pct,0)/100.0, 2),
    'c_crypto', round(v_cr * coalesce(a.crypto_fee_pct,0)/100.0, 2),
    'total', round(greatest(0, v_fx * coalesce(a.fx_per_lot,0) + v_sp * coalesce(a.sports_net_pct,0)/100.0
                              + v_cr * coalesce(a.crypto_fee_pct,0)/100.0)::numeric, 2));
end;$$;

-- ── 손님이 부르는 함수 5개 ───────────────────────────────────────────────────
-- 로그인: 코드 또는 이메일 + PIN → 세션 토큰. 5번 틀리면 15분 잠금. 실패 이유는 하나로만 말한다
-- (그 코드가 있는지 없는지 알려주지 않는다).
create or replace function public.agent_login(p_id text, p_pin text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions as $$
declare k text := lower(btrim(coalesce(p_id,''))); a public.agents%rowtype; t uuid; att public.agent_login_attempts%rowtype;
begin
  if k = '' or coalesce(btrim(p_pin),'') = '' then return jsonb_build_object('ok',false,'error','missing'); end if;
  select * into att from public.agent_login_attempts where key = k;
  if att.locked_until is not null and att.locked_until > now() then
    return jsonb_build_object('ok',false,'error','locked','until',att.locked_until);
  end if;
  if position('@' in k) > 0 then select * into a from public.agents where lower(email) = k limit 1;
  else select * into a from public.agents where upper(code) = upper(k) limit 1; end if;
  if a.code is null or a.pin_hash is null or crypt(btrim(p_pin), a.pin_hash) <> a.pin_hash then
    insert into public.agent_login_attempts as x (key, fails, updated_at) values (k, 1, now())
      on conflict (key) do update set
        fails = case when x.locked_until is not null and x.locked_until <= now() then 1 else x.fails + 1 end,
        locked_until = case when (case when x.locked_until is not null and x.locked_until <= now() then 1 else x.fails + 1 end) >= 5
                            then now() + interval '15 minutes' else null end,
        updated_at = now();
    return jsonb_build_object('ok',false,'error','invalid');
  end if;
  delete from public.agent_login_attempts where key = k;
  if coalesce(a.status,'active') <> 'active' then return jsonb_build_object('ok',false,'error','inactive'); end if;
  delete from public.agent_sessions where agent_code = a.code and expires_at <= now();
  insert into public.agent_sessions(agent_code) values (a.code) returning token into t;
  return jsonb_build_object('ok',true,'token',t,'agent',jsonb_build_object('code',a.code,'name',a.name));
end;$$;

create or replace function public.agent_logout(p_token uuid)
returns jsonb language sql volatile security definer set search_path = public as $$
  with d as (delete from public.agent_sessions where token = p_token returning 1)
  select jsonb_build_object('ok', true)
$$;

-- 대시보드: 세션의 IB 데이터만. p_from = 기간 시작(null = 평생).
create or replace function public.agent_dashboard(p_token uuid, p_from timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c text := public.agent_from_token(p_token); a public.agents%rowtype;
begin
  if c is null then return jsonb_build_object('ok',false,'error','session'); end if;
  select * into a from public.agents where code = c;
  return jsonb_build_object('ok', true,
    'agent', jsonb_build_object('code',a.code,'name',a.name,'email',a.email,'status',a.status,
              'fx_per_lot',a.fx_per_lot,'crypto_fee_pct',a.crypto_fee_pct,'sports_net_pct',a.sports_net_pct),
    'period', public.agent_commission_parts(c, p_from),
    'lifetime', public.agent_commission_parts(c, null),
    'available', public.agent_available_for(c),
    'customers', coalesce((
      select jsonb_agg(jsonb_build_object('cust_id',l.cust_id,'name',p.name,'share',coalesce(l.share,100),'joined',p.created_at) order by p.created_at desc nulls last)
        from (select cust_id, max(coalesce(share,100)) as share from public.agent_links where agent_code = c group by cust_id) l
        left join public.players p on p.cust_id = l.cust_id), '[]'::jsonb),
    'payouts', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select amount, method, dest, status, txid, created_at from public.agent_payouts
         where agent_code = c order by created_at desc limit 50) x), '[]'::jsonb),
    'trades', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select s.cust_id, s.server, s.kind, s.symbol, s.stake, s.pnl, s.created_at
          from public.settlements s
         where s.cust_id in (select cust_id from public.agent_links where agent_code = c)
           and (p_from is null or s.created_at >= p_from)
         order by s.created_at desc limit 30) x), '[]'::jsonb));
end;$$;

-- 출금 신청: IB 코드는 세션에서만. 금액 한도·최소 $50·pending 강제는 기존 guard_agent_payout 이 그대로 한다.
-- p_ref = 화면이 버튼 한 번마다 만드는 키 → 같은 신청이 두 번 와도 한 줄.
create or replace function public.agent_request_payout(p_token uuid, p_amount numeric, p_method text, p_dest text, p_ref text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c text := public.agent_from_token(p_token); m text := lower(btrim(coalesce(p_method,''))); d text := btrim(coalesce(p_dest,''));
begin
  if c is null then return jsonb_build_object('ok',false,'error','session'); end if;
  if coalesce(btrim(p_ref),'') = '' then return jsonb_build_object('ok',false,'error','Missing request id.'); end if;
  if m not in ('crypto','bank','internal') then return jsonb_build_object('ok',false,'error','Choose a payout method.'); end if;
  if m = 'crypto'   and d !~ '^0x[0-9a-fA-F]{40}$' then return jsonb_build_object('ok',false,'error','Enter a valid 0x… USDT (ERC-20) address.'); end if;
  if m = 'bank'     and length(d) < 8               then return jsonb_build_object('ok',false,'error','Enter bank name · account holder · account number.'); end if;
  if m = 'internal' and d !~* '^P-'                 then return jsonb_build_object('ok',false,'error','Enter your customer ID (looks like P-1234).'); end if;
  if exists (select 1 from public.agent_payouts where agent_code = c and client_ref = p_ref) then
    return jsonb_build_object('ok',true,'duplicate',true);
  end if;
  begin
    insert into public.agent_payouts(agent_code, amount, method, dest, status, client_ref)
    values (c, round(p_amount,2), m, d, 'pending', p_ref);
  exception
    when unique_violation then return jsonb_build_object('ok',true,'duplicate',true);
    when check_violation  then return jsonb_build_object('ok',false,'error',SQLERRM);
  end;
  return jsonb_build_object('ok',true);
end;$$;

-- 가입 화면용: 이 추천 코드의 IB 가 있는가 (있다/없다만).
create or replace function public.agent_ref_valid(p_code text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.agents where upper(code) = upper(btrim(coalesce(p_code,''))) and coalesce(status,'active') = 'active')
$$;

-- ── 실행 권한: 손님은 5개만 ───────────────────────────────────────────────────
revoke all on function public.agent_from_token(uuid)                    from public, anon, authenticated;
revoke all on function public.agent_commission_parts(text, timestamptz) from public, anon, authenticated;
revoke all on function public.agent_hash_pin()                          from public, anon, authenticated;
revoke all on function public.agent_login(text, text)                   from public;
revoke all on function public.agent_logout(uuid)                        from public;
revoke all on function public.agent_dashboard(uuid, timestamptz)        from public;
revoke all on function public.agent_request_payout(uuid, numeric, text, text, text) from public;
revoke all on function public.agent_ref_valid(text)                     from public;
grant execute on function public.agent_login(text, text)                to anon, authenticated;
grant execute on function public.agent_logout(uuid)                     to anon, authenticated;
grant execute on function public.agent_dashboard(uuid, timestamptz)     to anon, authenticated;
grant execute on function public.agent_request_payout(uuid, numeric, text, text, text) to anon, authenticated;
grant execute on function public.agent_ref_valid(text)                  to anon, authenticated;
