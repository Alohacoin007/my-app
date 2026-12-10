-- 크론 실행 기록(cron.job_run_details) 정리 + 매일 자동 정리  (2026-12-10)
--
-- 왜: 이 표는 크론이 한 번 돌 때마다 한 줄씩 쌓이는데 **지우는 코드가 어디에도 없었다.**
--     실측(2026-12-10, 사장님 조회): 4,682 MB · 11,943,656줄 (2026-06-11부터) = DB 전체 4,985 MB 의 94%.
--     하루 약 7만 줄(3초 잡 2개가 78%). 같은 구간 "더럽힌 블록"의 57%가 이 표 (prices 는 7%).
-- 돈과 무관: 실행 기록일 뿐 — 잔고·원장·정산·예약 작업 자체(cron.job)는 건드리지 않는다.
-- 여러 번 실행해도 안전(멱등): ①은 최근 것만 남기는 동작이라 다시 해도 같은 결과, ②는 같은 이름이면 덮어쓴다.
--
-- ① 한 번 정리 — 최근 약 하루치(8만 줄)만 남기고 비운다.
--    delete 가 아니라 truncate: 1,200만 줄을 하나씩 지우면 그 자체가 큰 디스크 쓰기이고 파일도 줄지 않는다. truncate 는 즉시 디스크를 돌려준다.
begin;
lock table cron.job_run_details in access exclusive mode;
create temp table _cron_keep on commit drop as
  select * from cron.job_run_details
   where runid > (select max(runid) - 80000 from cron.job_run_details);
truncate cron.job_run_details;
insert into cron.job_run_details select * from _cron_keep;
commit;

-- ② 매일 자동 정리 — 3일 지난 기록 삭제 (매일 08:45 UTC = 베가스 00:45/01:45)
select cron.schedule('cron-log-retention', '45 8 * * *',
  $$delete from cron.job_run_details where coalesce(end_time, start_time) < now() - interval '3 days'$$);

-- ③ 확인 — 결과 한 줄을 붙여 주세요
select (select count(*) from cron.job_run_details)                               as log_rows,
       pg_size_pretty(pg_total_relation_size('cron.job_run_details'))            as log_size,
       pg_size_pretty(pg_database_size(current_database()))                      as db_size,
       (select schedule from cron.job where jobname = 'cron-log-retention')      as retention_job;
