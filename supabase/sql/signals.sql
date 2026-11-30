-- Alpexa — Alpi 신호 기록 장치 (신호 엔진 1단계 · 2026-11-30 사장님 "신호 엔진 진행해")
-- ============================================================================
-- INVARIANT (tests/signals-sql.test.js 가 진짜 Postgres(PGlite) 위에서 이 파일 그대로 증명):
--   한 종목에 하루 신호는 하나 (unique symbol+bar_date).
--   신호는 결과가 나오기 전에 한 번만 기록되고, 그 뒤로는 수정·삭제할 수 없다 — 서버(엔진)도 못 한다.
--   채점은 딱 한 번. 결과(outcome)는 가격으로 계산한 값과 같아야 하고(거짓 채점 불가),
--   채점에 쓴 봉은 신호를 기록한 시각 **이후에 시작한** 봉이어야 한다(이미 본 움직임으로 채점 불가).
--   기록 시각(created_at)은 서버의 지금 — 과거로 위조 불가.
--   손님(anon/authenticated)은 읽기만. 쓰기는 service role(signal-engine Edge)만.
-- 규칙 자체(판단·채점 함수) = supabase/functions/signal-engine/rules.js (tests/signals-rules.test.js).
-- "조심해서" 고치지 않는 게 아니라, 고치는 게 **불가능하게** 만든다 (CLAUDE.md #5).
-- 몇 번 돌려도 같다(멱등). 돈과 무관 — 잔고·ledger 를 건드리지 않는다.
-- ============================================================================

create table if not exists public.signals (
  id            bigserial primary key,
  symbol        text not null check (symbol ~ '^[A-Z0-9]{2,10}$'),
  room          text not null check (room in ('stocks','crypto','forex')),
  bar_date      date not null,                                   -- 판단에 쓴 마감 일봉의 날짜
  side          text not null check (side in ('BUY','SELL','WAIT')),
  price         numeric not null check (price > 0),              -- 그 봉의 종가
  ma20          numeric,
  mom5          numeric,
  reason        text not null check (length(reason) between 1 and 300),
  rule_version  text not null,
  created_at    timestamptz not null default now(),
  -- 채점 (한 번만 채워진다)
  exit_price    numeric check (exit_price > 0),
  exit_bar_open timestamptz,
  exit_bar_date date,
  outcome       text check (outcome in ('RIGHT','WRONG','FLAT','SKIP')),
  graded_at     timestamptz,
  unique (symbol, bar_date)
);
create index if not exists signals_room_bar on public.signals (room, bar_date desc);
create index if not exists signals_ungraded on public.signals (symbol) where outcome is null;

-- ① 기록: 지금 시각 강제 · 결과 미리 넣기 금지 · 오지 않은 날 금지
create or replace function public.signals_guard_insert()
returns trigger language plpgsql set search_path = public as $$
begin
  NEW.created_at := now();
  NEW.graded_at  := null;
  if NEW.outcome is not null or NEW.exit_price is not null or NEW.exit_bar_open is not null or NEW.exit_bar_date is not null then
    raise exception 'A signal is recorded before its result — grade it later.' using errcode = 'check_violation';
  end if;
  if NEW.bar_date > (now() at time zone 'utc')::date then
    raise exception 'Cannot record a signal for a day that has not happened yet.' using errcode = 'check_violation';
  end if;
  return NEW;
end;$$;
drop trigger if exists trg_signals_guard_insert on public.signals;
create trigger trg_signals_guard_insert before insert on public.signals
  for each row execute function public.signals_guard_insert();

-- ② 수정·삭제: 신호 내용은 영원히 그대로 · 채점은 한 번 · 결과는 가격과 맞아야 · 채점 봉은 기록 이후 시작
create or replace function public.signals_guard_change()
returns trigger language plpgsql set search_path = public as $$
declare v_expect text;
begin
  if TG_OP = 'DELETE' then
    raise exception 'Signals are permanent — they cannot be deleted.' using errcode = 'check_violation';
  end if;
  if (NEW.symbol, NEW.room, NEW.bar_date, NEW.side, NEW.price, NEW.reason, NEW.rule_version, NEW.created_at)
       is distinct from (OLD.symbol, OLD.room, OLD.bar_date, OLD.side, OLD.price, OLD.reason, OLD.rule_version, OLD.created_at)
     or NEW.ma20 is distinct from OLD.ma20 or NEW.mom5 is distinct from OLD.mom5 or NEW.id <> OLD.id then
    raise exception 'A recorded signal cannot be changed.' using errcode = 'check_violation';
  end if;
  if OLD.outcome is not null then
    raise exception 'This signal is already graded.' using errcode = 'check_violation';
  end if;
  if NEW.exit_price is null or NEW.exit_bar_open is null or NEW.exit_bar_date is null or NEW.outcome is null then
    raise exception 'Grading needs exit price, exit bar and outcome together.' using errcode = 'check_violation';
  end if;
  if NEW.exit_bar_open < OLD.created_at or NEW.exit_bar_date <= OLD.bar_date then
    raise exception 'Grade only with a bar that started after the signal was recorded.' using errcode = 'check_violation';
  end if;
  v_expect := case
    when OLD.side = 'WAIT'              then 'SKIP'
    when NEW.exit_price = OLD.price     then 'FLAT'
    when OLD.side = 'BUY'  and NEW.exit_price > OLD.price then 'RIGHT'
    when OLD.side = 'SELL' and NEW.exit_price < OLD.price then 'RIGHT'
    else 'WRONG' end;
  if NEW.outcome <> v_expect then
    raise exception 'Outcome % does not match the prices (expected %).', NEW.outcome, v_expect using errcode = 'check_violation';
  end if;
  NEW.graded_at := now();
  return NEW;
end;$$;
drop trigger if exists trg_signals_guard_change on public.signals;
create trigger trg_signals_guard_change before update or delete on public.signals
  for each row execute function public.signals_guard_change();

-- ③ 손님은 읽기만 (공개 시장 정보 · 실적표는 누구나 본다 — 손실 포함)
alter table public.signals enable row level security;
drop policy if exists signals_read on public.signals;
create policy signals_read on public.signals for select using (true);
-- INSERT/UPDATE/DELETE 정책 없음 → service role(엔진)만 쓴다. 권한도 회수 (Supabase 기본 권한 무력화).
revoke insert, update, delete, truncate on public.signals from anon, authenticated;
grant select on public.signals to anon, authenticated;
revoke all on function public.signals_guard_insert() from public, anon, authenticated;
revoke all on function public.signals_guard_change() from public, anon, authenticated;
