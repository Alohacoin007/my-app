-- Alpexa — 앤트로픽(Anthropic, PBC · Nasdaq: ANT) 를 거래 종목표에 추가 (2026-12-08 사장님 "주식 시세 앤트로픽 넣어줘")
-- ============================================================================
-- 무엇: fx_specs 에 한 줄. 다른 주식(AAPL · ADBE …)과 똑같은 설정이 된다 — cls='STOCK' · contract=1(1랏 = 1주) · 스왑 칸은 표의 기본값.
-- 누가 읽나: fx_open · fx_close · fx_close_partial · fx_stopout · 대기주문 엔진이 이 표에서 종목의 클래스를 읽는다.
--           표에 없는 종목은 주문이 거절된다 → 이 줄을 넣어야 ANT 를 거래할 수 있다.
-- 전제(확인함): 시세가 이미 들어온다 — prices 의 ANT 가 2026-12-08 09:49 ET 부터 매분 갱신(113.73 → 114.85 …, 같은 시각 공개 시세 114.79 와 일치).
-- 주식 규칙은 그대로 적용된다: 뉴욕 정규장에만 거래 · 스프레드 8bps · 클래스별 마진. 돈 이동 0. 몇 번 돌려도 같다.
-- ============================================================================
insert into public.fx_specs(symbol, cls) values ('ANT','STOCK')
on conflict (symbol) do update set cls = excluded.cls;

-- 확인 (기대: ANT | STOCK | 1)
select symbol, cls, contract from public.fx_specs where symbol in ('ANT','AAPL');
