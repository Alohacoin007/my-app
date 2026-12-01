-- Alpha Fund 최소 참여 금액 $100 → $10,000 (2026-12-01 사장님 "알파 펀드를 기본 만불로")
-- ============================================================================
-- 무엇: pamm_funds.min_join 한 칸만 바꾼다. 돈 이동 없음 · 잔고/유닛/NAV 불변.
-- 출처: min_join 은 이 컬럼이 유일한 진실. 읽는 곳(전부 서버 값을 그대로 표시)
--       = fund.html · fx-app.html · webtrade.html · trading.html(vendor/trading-compiled.js).
-- 강제: pamm_join (pamm_core.sql ⑤) 이 `p_usd < min_join` 이면 'below minimum' 으로 거절.
--       ⚠️ 이 검사는 참여 **매번**에 걸린다 → 기존 투자자의 추가 납입도 $10,000 이상이어야 한다.
-- 기존 투자자: 영향 없음 (보유 유닛 그대로, 환매도 그대로).
-- 덮어쓰기 위험 없음: pamm_core.sql 은 펀드 **개설 시에만** min_join 을 넣는다(재실행해도 이 값을 되돌리지 않음).
-- 배포: 이 파일 전체 1회 실행. 재실행 안전(멱등) — 같은 값으로 다시 쓰일 뿐.
-- ============================================================================

update public.pamm_funds
   set min_join = 10000
 where name = 'Alpha'
   and min_join is distinct from 10000;

-- 확인 (기대: Alpha | 10000 | active)
select name, min_join, status from public.pamm_funds where name = 'Alpha';
