-- Alpexa — Alpi 신호 엔진 크론 (2단계 · 2026-11-30)
-- ============================================================================
-- 1시간마다(매시 7분) signal-engine 을 부른다. 같은 날 여러 번 돌아도 신호는 하루 하나(signals.sql unique + 엔진 계획) —
-- 각 시장의 일봉이 마감되면(크립토 UTC 자정 · 미국 주식 장 마감 · FX 뉴욕 오후 5시) 그 다음 실행에서 신호가 생기고,
-- 기록 이후 시작한 봉이 마감되면 그 다음 실행에서 채점된다.
-- ⚠️ <CRON_SECRET> 을 실제 값으로 바꿔서 실행 (다른 크론과 같은 값 — cron_secure.sql 참고). 토큰이 없으면 함수가 503/401 로 거절한다.
-- 다시 돌려도 같은 이름의 크론을 바꿔 끼운다(멱등).
-- ============================================================================
select cron.unschedule('signal-engine-hourly') where exists (select 1 from cron.job where jobname = 'signal-engine-hourly');
select cron.schedule('signal-engine-hourly', '7 * * * *', $$
  select net.http_get(url := 'https://grxnbgtfnaayeluenvqh.supabase.co/functions/v1/signal-engine?token=<CRON_SECRET>');
$$);

-- 확인: select jobname, schedule, active from cron.job where jobname = 'signal-engine-hourly';
-- 최근 실행: select status_code, left(content::text, 400) from net._http_response order by created desc limit 5;
-- 끄기:     select cron.unschedule('signal-engine-hourly');
