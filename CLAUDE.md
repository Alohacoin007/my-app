# ALPEXA — 작업 규칙 (CLAUDE.md)

> 이 파일은 매 세션 자동 적용된다. 여기 규칙은 **무관용**이다.
> 특히 돈(잔고·ledger·정산·출금·이체·스테이킹)을 다루는 코드는 규칙 위반 시 작업 중단.

---

## 🔒 핵심 계약 — 돈 코드는 "증명"으로만 움직인다

### 0. 마음가짐
- **추론은 가설일 뿐, 증거가 아니다.** 실행해서 눈으로 보기 전엔 "고쳤다 / 됐다 / 정상"이라고 절대 말하지 않는다.
- **내 가정을 의심한다.** "이 변수는 여기서만 바뀌겠지" — 이게 과거 버그의 원인이었다. 항상 grep으로 **모든 읽기·쓰기 지점**을 먼저 센다.
- **가장 작은, 되돌릴 수 있는 변경.** 한 번에 한 가지. 고치고 → 검증하고 → 다음.

### 1. 손대기 전 (READ-BEFORE-WRITE)
돈/상태를 바꾸는 코드는 편집 **전에 반드시**:
1. 그 상태(예: `balance`)를 **바꾸는 모든 곳**을 grep으로 나열한다.
2. 각 지점이 **누가 차감/지급하는지**(서버 RPC냐 / 클라 로컬이냐) 표로 적는다.
3. **불변식(invariant)을 한 줄로 명시**한다.
4. 표·불변식을 **사용자에게 먼저 보여주고 승인받는다.** 그 전엔 편집 금지.

### 2. 고치는 절차 (RED → GREEN → SHOW)
1. **버그를 테스트로 재현한다 (RED).** 실제로 빨강을 본다. 가능하면 실제 프로덕션 데이터와 일치시켜 "추측 아님"을 증명한다.
2. 그 다음 고친다.
3. 같은 테스트가 **초록(GREEN)** 이 되는 걸 본다.
4. **빨강→초록 전환을 사용자에게 보여준다.** 말이 아니라 출력으로.

### 3. 절대 금지
- ❌ 실행/테스트 없이 "고쳤다·됐다·정상" 말하기.
- ❌ 변수 한 곳만 보고 편집하기 (나머지 사용처 안 세고).
- ❌ 돈을 **델타(변화량) 추측**으로 옮기기 — 항상 **명시적·멱등(idempotent) 기록**으로.
- ❌ 같은 일을 **두 경로**가 하게 두기 (클라 정산 + 서버 정산 동시 등). 진실은 **한 곳**.

### 4. "완료"의 정의 — 아래 전부 충족돼야 "완료"라고 말한다
- [ ] **`node tests/verify.js` 가 🟢 (자가검증 게이트).** UI·돈 코드 바꿨으면 *반드시* 돌리고 통과 확인. 안 돌렸으면 "완료" 금지.
- [ ] 불변식을 적었고, 변경이 그걸 깨지 않음을 **테스트로** 보였다. (새 로직 → `tests/*.test.js` 추가)
- [ ] 영향받는 모든 지점을 확인했다 (grep 목록). **스키마/키/제약 바꿀 땐 그걸 참조하는 트리거·RPC·on-conflict를 먼저 grep** (안 하면 가입 막힘류 사고).
- [ ] 멱등성 확인: 같은 동작 2번 = 1번 효과.
- [ ] 사용자에게 빨강→초록(또는 실제 화면)을 보여줬다.

> ⚙️ **자가검증 도구 `tests/verify.js`** — (1) 모든 앱 인라인 JS/JSX 파싱(구문에러 차단) + (2) 모든 `tests/*.test.js`(RED→GREEN 행위 증명) + (3) **`tests/diagnose.js` 결함예방 스캔**(우리가 실제로 친 버그 클래스 — 클라 ledger insert·balance 직접 update·service_role 노출·데모주소·fail-open 크론 — 을 정적으로 잡는 poka-yoke)을 **한 번에**. 사용자가 클릭하다 버그를 찾게 두지 말고, **내가 먼저 이걸로 잡는다.** 한 줄: `node tests/verify.js`
>
> 🔁 **Control 루프(식스시그마):** 새 버그를 칠 때마다 `결함-로그.md`에 클래스·근본원인 한 줄 추가 → 행위버그면 `*.test.js`, 패턴버그면 `diagnose.js`에 체크 추가(정밀하게; 오탐 체크는 무시당해 더 해롭다). 스캔이 멀쩡한 코드 잡으면 패턴 약화 말고 **검토된 예외(ACCEPTED)에 이유와 함께** 등록.

### 5. 구조적 원칙 — 버그 클래스 자체를 없앤다
- 돈 잔고는 **서버가 유일한 주인.** 클라는 **보여주기만** 한다.
- 🚫 **돈/잔고/보유/베팅을 `localStorage`에 "진실"로 저장하지 않는다.** 클라는 **매 로드마다 서버에서** 가져와 표시만 한다. 로컬 캐시는 (1)stale, (2)**계정간 누수**(한 브라우저 2계정→A 잔고가 B에 보임), (3)이중계산의 근원 — **$60/$80 이중차감·$90 누수가 전부 여기서 나왔다.** 돈 캐시를 "지키는" 코드(예: `cacheOwner`)를 추가하지 말고 **로컬에서 돈을 빼라.** (UI 설정·세션 토큰은 로컬 OK, 돈은 금지.)
  - 🔑 **세션 저장 = `sessionStorage`(탭별), `localStorage` 아님** (2026-06-29). 손님 Supabase 세션을 `sessionStorage`에 둠 → **탭마다 독립 세션 = 한 브라우저서 2계정 공존 가능.** 트레이드오프: **새 탭은 로그아웃 상태로 시작**(세션 미공유), 탭 내 새로고침은 유지, 탭/브라우저 닫으면 재로그인. (돈은 여전히 서버 전용 — 세션 *토큰* 저장 위치만 바꾼 것, #5 "돈 금지"와 무관.) 어드민(백오피스)은 단일이라 격리 `localStorage` 키 유지.
    - ⚠️ **3곳이 반드시 같은 storage여야 한다** — `alpexa-sync.js`(앱), `login.html`, `signup.html` 각각 `createClient`. 하나라도 다르면 로그인이 한 storage에 세션 쓰고 앱이 다른 데서 읽어 **로그인 루프** (실제로 login/signup이 localStorage였어서 모바일 깨졌음). `createClient` 손댈 땐 3곳 다 같이.
  - ⚠️ (옛 한계, 위로 해소) `localStorage`는 탭끼리 공유라 동시 2계정 불가였음 → 세션을 `sessionStorage`로 옮겨 해결. 돈 누수(로컬 캐시) 금지는 그대로.
- 모든 잔고 변동 = **서버 RPC + 멱등 ref.** 클라가 ledger에 델타 올리는 길은 폐쇄한다.
- *불법 상태를 표현 불가능하게.* "조심해서" 두 번 적용을 피하는 게 아니라, **두 번 적용이 불가능하게** 만든다.

> 🧠 **코딩 전 필수:** 손대기 전 **이 CLAUDE.md를 먼저 읽는다**(특히 #1 READ-BEFORE-WRITE, #5). 규칙이 방향을 정한다 — 안 읽고 코딩하면 거꾸로 간다(실제로 #5를 안 보고 돈 캐시에 `cacheOwner` 키를 *추가*하는 정반대 짓을 했다).

---

## 💰 돈 불변식 (현재 진실)
- `accounts.balance == 오프닝 + Σ(ledger)` — ledger 트리거 `trg_apply_ledger`가 적용.
- 모든 돈 이동은 **서버 RPC**로: `place_bet`, `cash_out`, `app_transfer`, `crypto_trade`, `swap_crypto`, `stake_crypto`, `unstake_crypto`. 정산은 Edge `sports-settle`.
- **크립토 지정가·스탑 주문 (2026-11-17, `supabase/sql/crypto_pending.sql`)** — ✅ **운영 배포 완료 2026-11-17** (사장님 실행 · 크론 `crypto_pending_fill` 매분 · 스윕 응답 `{"ok":true,"seen":0,…}` · anon 프로브: 테이블 200 `[]`, 코어·스윕·접수·취소 42501). ⚠️ 이제 `crypto_trade.sql` 을 **다시 실행하면 시장가가 옛 단일 함수로 돌아가 코어와 갈라진다** — 시장가 로직을 고칠 땐 `crypto_pending.sql` 의 `crypto_fill_internal` 을 고친다. 앱은 서버에 기능이 있을 때만 Limit/Stop 탭을 띄운다(`window.__alpexaCryptoPending`). 체결 엔진은 한 곳 `crypto_fill_internal`(시장가 `crypto_trade` = 본인 확인 래퍼 · 대기주문 스윕 `crypto_pending_fill` 1분 크론 — 둘 다 이 코어만 부른다). 주문 id = 체결 ref(이중 체결 불가) · 잔고는 **체결 순간** 확인(부족 = `rejected`) · BUY=달러/SELL=코인 수량 · 앱은 `crypto_pending` 읽기만(접수 `crypto_place_pending` · 취소 `crypto_cancel_pending`). **`crypto_trade` 본문을 고치면 `crypto_pending.sql` 맨 위 가드의 md5 목록(리포 · 운영 배포본 · 새 래퍼)도 같이 갱신 — 운영본 해시는 추측하지 말고 `pg_get_functiondef` 로 조회해서**(안 하면 `tests/crypto-pending-sql.test.js` 🔴 + 배포 가드가 멈춘다). 그 테스트는 SQL 을 내장 Postgres(PGlite)로 **실제 실행**한다 — 로컬은 `<scratch>/pg` 에 `npm i @electric-sql/pglite`, CI 는 deploy.yml 이 설치.
- 멱등: 베팅 지급 `betpay-<id>`, 이체 `xfer-...`, 보정 `fix-...` 등 **ref로 중복 차단**.
- 정산 이중지급 방지: 서버·앱이 `positions` 행을 **삭제로 선점(claim)** → 먼저 지운 쪽만 지급.
- ✅ (구 약점 폐쇄 확인 2026-07-28) 클라 `syncSportsBal`의 ledger 델타 push는 제거 완료 — 지금은 표시 전용, 모든 잔고 변동은 서버 RPC/Edge만. 2026-07-27 전수감사로 "클라가 보낸 값이 돈 수식에 들어가는 지점" 전 서버 0개 (핀: money-client-trust 외 12계약).
- **마켓 가격 관문 (2026-12-07):** `place_bet` 은 **암시확률 합 ≥ 100% 이고 모든 선택지가 ±10000 안**인 마켓(승패·스프레드·토탈·1X2)의 leg 만 받는다 — 가격은 고치지 않고 거절만(`MKT_SUM`·`MKT_EXTREME`). 골프 outright 제외. 피드가 선택지별 최고가를 서로 다른 북에서 골라 합이 100% 아래로 내려가는 경우(양쪽 베팅 = 무손실)를 서버에서 막는다. 핀: `tests/place-bet-market-guard.test.js`(PGlite 실제 SQL). 기준값 = SQL 상수 `c_min_mkt_sum`·`c_max_abs_am`.
- **오즈 불변식 (2026-07-08):** 실라인(overlay/ESPN) 없는 경기는 **베팅 불가.** `sports-games`는 가짜 `-140/120`을 **만들지 않고 빈 배열** + `oddsReal:false`를 심는다. 클라는 `oddsReal===false`면 🔒 잠금(data-am 미부여), 서버 `place_bet`은 그 경기 leg를 거절 = **돈 관문.** 서로 다른 피드(ESPN↔The Odds API) 결합은 마지막단어(nick)가 아니라 **정규화 토큰 부분집합 + 유일매칭 + 킥오프 6h**로(축구 클럽 접미사 대응). 감시: `place-bet-odds.test.js`·`sports-render.test.js`·feed-check **🚨샘**열·마스터 감사 **C10**. → **가짜 라인이 베팅 가능하면 🔴, 잠기면 정상.**

## 🏦 금융 업계 표준 — MT5 구조 (무관용)
> **모든 거래·정산·표시·리스크 로직은 실제 규제 브로커(MT4/MT5)와 동일한 규율·구조를 따른다. 임의 발명 금지.**
> 손대기 전 자문 한 줄: **"규제받는 진짜 브로커가 이렇게 하나?"** — 아니면 그 자체가 결함(상식 밖 = 하면 안 됨).
- **모든 상품에 딜링 스프레드** — FX·크립토·주식·지수 전부 스프레드 부과, 하우스 수취(무스프레드 상품 없음). 체결=서버 mid, 청산=`mid∓half`, **플로팅=서버 실현손익과 동일**(가짜 ± 금지). 스프레드 파라미터 서버·클라 **락스텝**: `fx_close.sql` v_half ↔ `trading.html` `ALPEXA_SPREAD_BPS`/`fxHalfSpread`/`fxClosePx` (FX=pip기반 `spr_pts+markup_pts`, 비FX=bps CRYPTO 10·STOCK 8·INDEX 6). **한쪽만 고치면 플로팅이 실현과 어긋난다 — 항상 양쪽.** (표시 전용 세 번째 독자: 홈 첫 화면 실시간 스프레드 `fx.html` `setSpread` = `max(0.1, spr_pts+markup_pts)` — FX 식을 바꾸면 여기도. 핀 `tests/fx-home.test.js`.)
- **체결가=서버 권위** (`fx_open`/`fx_close` RPC만, 클라 위조 불가) · **손익=실시간 피드 mid로 마크**(시뮬 드리프트로 P&L 금지) · **피드 없는 상품은 거래목록에서 제외**(거래불가한데 가능처럼 보이면 안 됨).
- **계약 크기(contract size)의 진실 = `fx_specs.contract` 한 곳 (2026-09-10).** 서버는 `fx_contract(symbol, cls)` 로만 읽고(fx_notional_usd·fx_close·fx_realized_pnl), 클라는 `trading.html` SYMBOLS.contract · webtrade `SERVER_CONTRACT`(런타임 fx_specs) 미러. 값: FX 100,000 · XAU 100 · XAG 5,000 · **DOGE·XRP·ADA 10,000 (1랏 = 10,000코인, 핍 밸류 $1 — 사장님 확정)** · 나머지 크립토·주식 1. 바꿀 땐 SQL 값 + 클라 표 같이 (핀 `fx-contract-size.test.js` C3 가 3벌 락스텝 강제) + 열린 포지션 size 단위 변환을 한 트랜잭션으로 (`fx_contract_size.sql` 2단계 블록 참고). 레버리지 상한 `fx_lev_cap`: FX 500 · INDEX 20 · **STOCK 10 · CRYPTO 10** (2026-09-08 5→10).
- 마진/레버리지/스왑/마진콜·스탑아웃은 자산군별 업계 표준. → 마스터 감사 **차원 9** + `tests/fx-floating-spread.test.js`(플로팅==서버 실현).

## 🧪 테스트
- `node tests/sports-balance.test.js` — 베팅 잔고 이중차감 회귀 테스트(프로덕션 ledger와 일치하는 RED + 수정 GREEN). 돈 로직 건드리면 반드시 통과 확인.
- `node tests/fx-floating-spread.test.js` — FX앱 플로팅이 서버 `fx_close` 실현손익과 동일(전 상품 스프레드, 실제 mid 마크). FX 체결/스프레드 손대면 반드시 통과.
- `node tests/crypto-dashboard-wallet.test.js` — 지갑 헤드라인 행위 게이트(헤드리스+스텁): 미로그인=Sign-in CTA · 로그인=실총액(KV Total 동일소스) · 세션 하이드레이션 레이스 자가치유 (결함-로그 2026-07-19 ×2의 영구핀, verify 자동 포함).
- `node tests/login-flow.test.js` — login.html 클라 E2E(스텁 인증): 로드 무에러·해피패스(성공화면→alpexa.me→dest2 라우팅)·실패패스(에러바+버튼복구). verify 자동 포함.
- `node tests/feed-liveness-check.js` — **시세 라이브니스 프로브**(네트워크 필요·크론/수동): 라이브 화면의 시세 셀을 20s 관찰해 "값은 있는데 안 움직임"(sticky wsLive류) 실측. 크립토 24/7 필수, FX 주말 자동 스킵. 크론 = `.github/workflows/feed-liveness.yml`(⚠️ main에 있어야 스케줄 활성 — daily-sports-check와 동일).

## 🏟️ 스포츠/피드 작업 규율 (무관용 — 2026-07-07 블랙아웃에서 나옴)
> 스포츠·피드·배당·경기목록을 손대기 전 **이 순서를 강제**한다. 안 지켜서 하루를 날렸다 (죽은 경로 수정·전종목 블랙아웃·이상배당·NFL 사라짐).
> ⛔ **범위 합리화 금지 (2026-07-08).** 스포츠 앱 파일(`index.html`·`sports-live.html`·`sports-*`)을 **규모 불문** 건드리면 — 뱃지·CSS·문구 한 줄이라도 — "완료" 전 **`node tests/verify.js` + `node tests/sports-feed-check.js` 둘 다** 돌린다. *"이건 그냥 뱃지라 피드랑 무관"* 같은 스스로의 합리화가 오늘의 실수였다: 그 합리화로 feed-check를 건너뛰어 **가짜배당 버그를 하루 늦게** 발견했다. 피드 헬스는 3분이면 돈다 — 건너뛸 이유 없음.
1. **소스부터 추적 (증상 근처 금지).** "이 화면은 데이터를 **어디서** 읽나?" → 스포츠 앱 = **`live_games` 테이블** ← `sports-games` Edge ← **ESPN ∪ The Odds API** (2026-09-17: ESPN 경기 + ESPN 이 모르는 Odds 이벤트 `LG_o<oddsId>`; 정산 스코어도 ESPN → Odds `scores` 2차, `_o` 는 Odds 전용·void 금지). 클라 ESPN fetch는 **폴백(죽은 경로)**. 증상 옆 코드를 고치지 말고 **소스**를 고친다.
2. **손대기 전/후로 현실을 본다.** 전: `node tests/sports-feed-check.js`(종목별 커버리지·배당 실/가짜/없음·TBD·broken). 후: `node tests/verify.js`(렌더 블랙아웃 차단) + feed-check 재실행. **빨강→초록을 눈으로 보기 전 "완료" 금지.**
3. **한 번에 하나, 작게, 되돌릴 수 있게.** 4곳(배당·화면·베팅·정산) 동시 변경 = 어디서 터졌는지 모름.
4. **한 개가 전체를 못 죽이게.** 리스트 렌더(`map`)는 **항목별 try/catch로 격리**(한 경기 에러 → 그 카드만 빈칸). `tests/sports-render.test.js`가 이걸 강제 — 지우면 verify 🔴.
5. **배포 하위호환.** 데이터 모양 바꾸면 **옛 클라+새 클라 둘 다** 되게(예: 축구 2-way ml + 1X2 threeWay 병행). 서비스워커 캐시 때문에 옛 클라가 한동안 돈다.
6. **배포 초록 확인 후에만 "라이브".** Pages 간헐 실패 있음 → GitHub Actions 초록 확인. 서비스워커=네트워크우선(고객 자동최신).
- ⚙️ 도구: `tests/sports-feed-check.js`(라이브 피드 헬스, 네트워크 필요·수동/크론) · `tests/sports-render.test.js`(렌더 격리, verify 게이트) · 감사 프롬프트 `스포츠-마스터-감사.md`.
- 🧭 **배포 판별 `tests/odds-assign-live.js`** (2026-09-14 신설, 네트워크·아침 점검): live_games 가격이 OLD(teamMatch 배정) 와 NEW(sideOf+가드 95%) 중 어느 코드의 산출인지 라이브로 대조. 소스 락스텝 핀은 **리포 코드**만 보고 **배포된 코드**는 못 본다 — Edge 수동 붙여넣기 배포는 "안 됨/옛 버전" 이 조용히 일어나는 경로라 독립 출처로 확인. 갈리는 경기 0건이면 ⚪(증거 없음 ≠ 이상), 라이브=OLD 면 🔴 배포 미반영.
- 🔀 **교차 출처 검증 `tests/odds-crosscheck.js`** (2026-08-31 신설, 네트워크 필요·아침 점검): 잠긴 경기마다 **프로바이더가 그 슬롯에 정말 라인이 없는지**를 `sports_odds` 원본으로 확인한다. 있으면 = **우리 매칭 실패** 🔴. **팀 이름 매칭을 쓰지 않는다** — 프로덕션 매처로 대조하면 정의상 같은 답이 나와 검사가 안 된다(같은 눈으로 두 번 보기). 대신 **킥오프 시각 ±15분 + 미소비 이벤트** 라는 이름과 독립인 신호만 본다. 8/28 약어 사고(맨시티·토트넘이 시즌 내내 잠김)를 이 검사는 즉시 잡는다.
  - ⚠️ 왜 필요했나: 자가검진·feed-check 는 **"잠김 = 프로바이더 공백"이라고 가정**하고 세기만 했다. 검사와 버그가 같은 착각을 공유하면 영원히 초록이다. **자기 정합성 검사는 내 착각을 못 잡는다 — 독립된 두 출처를 대조해야 잡힌다.** 새 검사를 만들 때 이 질문을 먼저 하라: *"이 검사는 내가 틀렸을 때 빨강이 되나, 아니면 나와 같이 틀리나?"*

## 📡 시세 피드 현황 + 데이터 플랜 (2026-07-13 확정 — 매번 재확인하지 말 것)
- **Polygon.io = 유료 Currencies 플랜** (FX·메탈. 실시간 스냅샷 + **실시간 웹소켓 포함**. 키=Edge env `POLYGON_KEY`, 클라 노출 절대 금지). 근거: `fx-prices/DEPLOY.md` + fx-stream WS auth 성공 실측.
- **Finnhub = 무료 티어** (주식. REST 60콜/분 한도 + **실시간 US 체결 웹소켓은 무료 포함**. 키=`FINNHUB_KEY`).
- **Binance = 공개 데이터 미러** (크립토. `data-api/data-stream.binance.vision`, 키 불필요·무료. binance.com 본체는 geo-fence라 미러만 사용).
- **파이프라인 (전부 라이브 검증됨):** 크립토=클라 Binance WS 직결(ms) + 크론 3초 폴백 · FX=`fx-stream` WS 펌프(~1초, job `fx-stream-1m`) + `fx-prices` 3초 폴백 · 주식=`stock-stream` WS 펌프(2~8초, job `stock-stream-1m`) + `stock-prices` 1분 폴백(+ALPXS) · 클라 수신=Supabase Realtime 푸시(`prices` publication) + 1초 폴링 폴백. 크론 진단/튜닝/롤백 = `supabase/sql/feed_speed_tune.sql`.
- **FX 스프레드 = 최근 호가들의 중앙값 (2026-12-07):** `fx-stream`(15건) · `fx-prices`(5번 스냅샷)가 **같은 블록 `SPREAD-SMOOTH`** 로 `prices.spr_pts` 를 쓴다 — 호가 한 건의 (ask−bid)를 그대로 쓰지 않는다(여러 은행이 번갈아 보내서 한 건에 0.5 → 3.0 으로 튀었다 · 청산가에 들어가는 값). 한쪽만 고치면 두 writer 가 다른 값을 번갈아 쓴다 — **항상 양쪽**. 핀: `tests/fx-spread-smooth.test.js`. `fx-stream` 은 수동 배포.
- **DB 에 주기적으로 쓰는 함수는 끝나지 않은 요청 수에 상한을 둔다 (2026-12-08):** 시간 간격("1초에 한 번")만으로 조절하지 않는다 — DB 가 느려지면 요청이 끝없이 쌓여 회복을 막는다(fx-stream: 무응답 30초에 630건). 종목당 한 번에 하나 · 시간 제한 · 실패 뒤 쉬기. 핀: `tests/fx-stream-backpressure.test.js`. (stock-stream 은 아직 예전 방식 — 다음 차례.)
- **크론이 부르는 함수는 바로 답한다 (2026-12-07):** pg_net 전송 담당은 요청을 묶음으로 내보내고 **가장 느린 요청이 끝나야 다음 묶음**이 나간다. 오래 붙잡는 함수(`fx-stream` · `stock-stream` 50초)는 인증 뒤 **바로 202** 로 답하고 일은 `EdgeRuntime.waitUntil` 로 뒤에서 한다 — 안 그러면 매분 정각의 묶음이 타임아웃(5초)까지 막혀 3초 피드(FX·크립토)가 같이 멈춘다. 진단 순서: `cron.job_run_details`(시작) → `net._http_response`(전송·타임아웃) → `prices.updated_at`(기록). 핀: `tests/stream-answer-first.test.js`.
- **WS 펌프 Edge 공통 규칙:** 대시보드에서 JWT verify **OFF**(함수 내 `CRON_SECRET` 검사가 관문) · spr_pts 단위는 기존 작성자와 동일하게(FX 정수핍·크립토 bps·주식 0) — 단위 새로 발명 금지(결함-로그 2026-07-13).
- **아침 감시 2층 (2026-07-13):** ① Claude 루틴 `trig_01VUfQyWNpydMtCKnghmXNE5` — 매일 15:00 UTC(베가스 8시) 이 세션에서 feed-check+오늘 경기·오즈 점검 후 **능동 보고**. ② GitHub Action `daily-sports-check.yml`(main) — 매일 ~16-17 UTC **침묵 게이트**(빨강 시만 이메일, 7/7부터 전회 초록). 서로 백업 — 하나 지운다고 감시가 사라지지 않게 둘 다 유지.
- **상시 자가검진 (2026-07-19, 사장님 지시 "모든 문제는 저녁 보고 전에 잡아라"):** 검진 = **`node tests/daily-selfcheck.js` 한 방**(① 스케줄·오즈: 경기·실배당/잠금·가짜라인 ② 주문·결제·미청산: `sports-audit` C1~C9·미청산·최대노출·홀드 ③ 시세 라이브니스. 전부 읽기 전용, 돈/쓰기 0).
  - **시간당 무음 감시 = GitHub Action** `hourly-selfcheck.yml`(main, 매시 :25) — 2026-07-25 Claude 사용량 절감으로 이관. 침묵 게이트: 🔴면 사장님 이메일 → 아침/저녁 Claude 루틴이 원인 추적. (구 Claude 루틴 trig_01U7JZ9NTu8UJgYdjbkntxQd은 비활성 보관 — 재활성 = update_trigger enabled:true.) **발견의 층**.
  - **행동 계층 감시 = 합성 고객 봇** `synthetic-customer.yml`(main, 매일 14:10 UTC) — `tests/synthetic-customer.js`가 **사장님 테스트 계정(zbnyme@gmail.com, 2026-07-31 지정)**으로 3종 전부 리허설: 스포츠 $1 실베팅+**다음날 정산 완료 확인(36h+ 미정산=🔴)**→크립토 $2 왕복(멱등 프로브, **산 만큼만 매도 — 기존 보유 불가침**)→FX 0.01랏 왕복(주말 스킵)→cash_out 잠금 회귀→**Δ잔고==Σledger 센트 정합**. 안전 계약은 `synthetic-bot-pin.test.js`가 verify 게이트로 강제(금액 상한 $2/$1/0.01랏·매도 안전장치·시크릿 env 전용·fail-closed). 시크릿 `SYNTH_EMAIL`/`SYNTH_PASSWORD` 미설정이면 조용히 생략(활성화 = 리마인드-리스트 최상단).
  - **아침 루틴**(15:00 UTC) + **저녁 결산** `trig_01SjQexqmcFzqDcKhyZwns8c`(03:00 UTC=베가스 8PM) — 그날 발견·처리·대기 항목 **결산 보고**. 저녁 보고에서 처음 발견되는 문제가 있으면 그건 감시 실패로 간주.
  - ⚠️ **돈 사고 방지 이원 규칙 (사장님 경고 2026-07-19 "실수하면 돈 사고"):** 🔴이 [돈 관련](정산·잔고·지급·원장·미청산)이면 루틴은 **진단·증거·수정안 준비까지만** — 돈 코드 수정/커밋/배포/정산 실행(돈 이동 유발 호출)은 **사장님 승인 후에만**(#1 원칙). [비돈](표시·피드 클라·렌더)은 verify+스모크 초록 조건으로 자율 수정 가능. 이메일 알람·`feed-liveness` Action(main)과 상호 백업.

## 🤝 IB(에이전트) 규칙 (2026-12-06 사장님)
- **고객 ID ≠ 에이전트 ID — 같은 사람이라도.** 고객 = `P-####`(가입 화면이 발급) · 에이전트 = `AG-####`(백오피스가 발급). 한 사람이 고객이자 에이전트여도 번호는 따로다. 두 번호를 합치거나 같은 머리글자를 쓰지 않는다 (핀: `tests/manager-custid.test.js`).
- IB 연결(`agent_links`)은 커미션이 누구에게 가는지를 정한다 = **돈 코드**. 쓰는 곳을 늘릴 땐 #1 READ-BEFORE-WRITE (표 · 불변식 · 승인) 먼저.
- **IB 연결 불변식: 한 고객에 연결된 IB 몫(share)의 합 ≤ 100%** (2026-12-07). `agent_links` 를 쓰는 곳은 셋뿐 — ① 가입 화면 추천 코드(손님 본인) ② 백오피스 Agents 의 Link/✕ ③ `agent_link_decide()`(관리자가 IB 요청 승인). **IB 포털은 요청만**(`agent_request_link` → `agent_link_requests` pending) — 넣는 즉시 연결되는 길을 만들지 않는다(P-#### 는 9,000개뿐이라 번호를 찍어 남의 고객을 가져갈 수 있다). SQL = `supabase/sql/agent_link_requests.sql`(**사장님 실행 전까지 포털 칸은 숨김**) · 핀: `tests/agent-link-requests.test.js`(서버) · `tests/agent-link-ui.test.js`(화면).

## 📌 보류 백로그 (조건 충족 시 사용자에게 먼저 리마인드할 것)
- **[보관 2026-12-10 사장님 "보관해 — 내가 요청하면 진행할 수 있도록"] ✉️ 알피 이메일 디자인 2종** → `samples/alpi-email/` (README 먼저 읽는다). ① **Alpi Weekly**(주 1회 · 알피 레이더 4장) ② **계좌 가입 유도 메일**(모자 알피 · AI 문구) + 참고로 가입 축하 메일. 상태 = **시안 · 사장님 주소로 샘플만 발송, 손님 발송 0.** 발송 구조(구독자 표 · 수신 동의/거부 · 주간 자동 발송)는 아직 없다 — 통로(Resend)는 이미 있음. 규칙: 회사 이름 `Alpexa-FX` · 배경색은 `bgcolor` + `background-color` 만(`background:` 는 발송 중 지워짐) · 숫자·문구는 사이트 규칙/홈 문구 그대로. **고객 이메일은 알피 홍보 → 계좌 개설로만 모은다(사장님 결정 2026-12-10) — 알피만 구독하는 별도 목록·구독 칸은 만들지 않는다.** 사장님이 "진행해" 하면 README 의 "할 일" 순서로.
- **[진행 중 2026-11-30] 🔒 IB 포털 서버 로그인** (사장님 "보안부터 진행해" — 변경표·불변식 승인): 옛 `agent.html` 은 anon 으로 `agents` 를 통째로 읽어 **브라우저에서 PIN 비교** → 누구나 모든 IB 의 PIN 조회·남의 이름으로 출금 신청·출금 주소/고객 거래 조회. 새 길 = **서버 RPC 만** (`agent_login`(bcrypt·5회 실패 15분 잠금) · `agent_dashboard`(내 데이터만, 평생 합계 == `agent_commission_for`) · `agent_request_payout`(코드는 세션에서만 · `client_ref` 멱등 · 기존 `guard_agent_payout` 그대로) · `agent_logout` · 가입용 `agent_ref_valid`). 세션 토큰 = sessionStorage(탭별). **배포 순서 고정: ① `supabase/sql/agent_auth.sql` 실행(추가만, 옛 포털 안 깨짐) → ② 새 agent.html·signup.html·manager-mobile.html 배포 → ③ `agent_auth_lockdown.sql` 실행(평문 PIN 제거 · agents/agent_payouts 관리자만 읽기 · 출금 직접 쓰기 관리자만 · 수수료 함수 공개 실행 회수).** 반대로 하면 IB 로그인이 막힌다. 증명 = `tests/agent-auth.test.js`(**진짜 Postgres = PGlite+pgcrypto** 위에 실제 SQL 파일 실행: RED 구멍 3개 재현 → GREEN 37) + `tests/agent-portal.test.js`(화면이 RPC 만 · RED 9 → GREEN 10). 남은 2단계(별도 승인): `settlements` 공개 읽기 잠금 — 고객 앱 7곳이 읽어 범위 큼. 백오피스 진입 PIN(`manager-mobile.html` 하드코딩 `0070`)도 별도 과제.
- **[아이디어 2026-11-30 사장님 "노트에 넣어줘"] 🤖 Alpi 실시간 + 펀더멘탈 뉴스** — 신호 엔진(일봉 1회) 다음 단계로, 트레이더의 **실시간 거래 보조**로 발전: ① 장중 실시간 알림(내 종목이 규칙 조건에 들어오면 푸시/이메일 — 체결은 손님이 직접, Alpi 는 주문하지 않음) ② **뉴스·경제지표 브리핑**(FOMC·CPI·고용 · 실적 발표 일정 → "오늘 이 종목은 X시 뉴스 때문에 크게 움직일 수 있어요" · 뉴스 직후엔 신호 일시 멈춤 표시) ③ webtrade/fx-app 차트 옆 **Alpi 패널**(지금 신호 · 이유 한 줄 · 다음 큰 뉴스까지 남은 시간) ④ 포지션 리스크 코치(레버리지·손절 없는 포지션 경고). 원칙: 자문 아님 고지 · 뉴스 원문 출처 링크 · 가짜 숫자 금지 · 신호와 뉴스 모두 서버 기록(멱등). 데이터 후보: 경제 캘린더·뉴스 API(유료 여부 확인 필요 — Finnhub 무료 티어에 뉴스·실적 캘린더 일부 포함). **선행 조건: 신호 엔진 1~3단계 완료.**
- **[컨셉 2026-11-27 사장님 "기억해"] "AGI 느낌" 디자인 = 지금 모바일 FX 앱(`fx-app.html`) 디자인을 기준으로 한다** — 사장님 표현 "월드 워치 컨셉". 문법: 흰 바탕(다크는 순검정) · **주황 한 가지 강조색**(`--acc:#FF9500`) · 크고 **가는 숫자**(굵기 200, tabular) · 가는 선 목록(왼쪽 들여쓴 구분선) · 알약 탭/버튼 · 떠 있는 알약 탭바 · 시스템 글꼴(SF Pro) · 오름 파랑 `#0A6CFF` / 내림 빨강 `#FF3B30`. **새 화면(로그인 등)에 "AGI 느낌"을 요청받으면 이 앱을 먼저 캡처해 보고 거기서 출발한다** — "로빈후드형"이라고 답하면 틀린다(실제로 그렇게 답해 정정받음). 사이트(v3 검정)는 별개 결정 — 바꾸라는 지시 전에는 유지.
- **[진행 중 2026-11-27] 사이트 새 디자인 (홈 v3)**: **홈 첫 화면 = "Tight spreads." + 실제 EUR/USD 가격선 하나 (2026-12-26 시안 C · 되돌리는 법: 롤링 = `samples/fx-home-rolling-2026-12-26/README.md` · 봉차트 = `samples/fx-home-2026-12-26/README.md`).** 사장님 승인 방향 = 화면 전체를 쓰는 첫 화면 · 글꼴 하나(Inter) · 검정/흰색/회색 + 라임 한 점 · 상자 대신 가는 선 · 밑줄 링크. **홈 `fx.html` · `about.html` · `ib.html` · `support.html` · `markets.html` 적용 완료** (계약 `tests/fx-home.test.js` · `tests/about-leadership.test.js` · `tests/ib-page.test.js` · `tests/support-page.test.js` · `tests/markets-page.test.js`). **공용 틀 = `assets/site.css` 한 파일 + 메뉴·모바일 메뉴·푸터·메뉴 스크립트는 홈과 글자 하나까지 같게**(락스텝 `tests/site-shell.test.js` — 새 페이지를 옮기면 그 테스트의 PAGES 에 추가, site.css 를 고치면 모든 페이지의 `?v=` 를 같이 올림). **로그인 `login.html` = 모바일 FX 앱 다크 문법으로 교체 (2026-11-27 "다크 버젼으로 진행해")** — 인증 스크립트는 0 변경(테스트가 옛 파일과 글자 대조), 모양 + 왼쪽 큰 실제 시세(고른 서버를 따라감 · 받기 전 비움 · 30초 정지면 live 꺼짐). FX 사이트에서 넘어왔을 때만(같은 출처 referrer) Alpexa-FX 브랜드·사이트 메뉴·FX 기본 서버, 그 외에는 종전대로 Alpexa Suisse. 터미널 스킨(`?skin=wt`)은 그대로 어두운 카드. 계약 `tests/login-page.test.js`. **가입 `signup.html` 도 같은 문법 (2026-11-27 "오픈어카운트 진행해")** — 단계 화면 마크업이 가입 스크립트 안 템플릿이라 **스크립트는 0 변경**(테스트가 글자 대조)하고 모양은 CSS 로만 입혔다(템플릿의 인라인 색은 속성 선택자 + !important 로 덮음 · 아이콘 글꼴 미사용). FX 사이트에서 오면 FX 계좌가 기본 선택. 계약 `tests/signup-page.test.js`. **아이콘 = 흑백(검정 바탕 · 흰 A, `?v=6`)** — 계약 `tests/site-icon.test.js`, 백오피스 아이콘(`icon-bo-*`)은 별개. **펀드 페이지 `fund.html` (Alpha Fund · 2026-11-27 "알파 펀드 페이지 진행해")** — What We Offer 3번째가 Account Tiers → Managed Fund (홈의 `#vip` 구역은 유지). 투자 권유물이라 숫자는 **서버 실제 값만**(`pamm_funds` + `pamm_health`, 30초마다) · 수익 약속 문구 금지 · 손실 가능 명시. ⚠️ **NAV 는 둘이다 — 라벨을 바꿔 달지 말 것**: `nav` = Equity÷units(플로팅 포함, "marked to market", 투자자 계좌 화면과 같은 정의) · `nav_trade` = 잔고÷units("realised", 가입·환매가 쓰는 값). 시안 단계에서 둘을 바꿔 적었다. 열린 포지션이 있으면 미실현 비중을 같이 적는다. 계약 `tests/fund-page.test.js`. Markets 는 옛 페이지에서 지수 띠·줄마다 작은 차트·Bars/Class 칸을 뺐다(승인 시안대로 — 되살리려면 git 0727d81). 첫 화면 차트 = **라이브(실제 시세만)** — 실제 EUR/USD H1 봉(`fx-prices?candles`) + 실제 현재가(`prices`, 3초·보일 때만), 오르면 초록/내리면 빨강. 난수·가짜 움직임 금지, 휴장·정지 때 "Live" 꺼짐, 캡처(`assets/img/home-hero-chart*.jpg`)는 **봉을 못 받았을 때만** 보인다 — 대기용으로 먼저 그리지 않는다(새로고침 바꿔치기 결함, 결함-로그 2026-11-27). **실시간 값 자리에 다른 내용을 대기용으로 깔지 않는다: 받기 전 = 비움, 못 받음 = 대체.** ⚠️ 정지 캡처에 "Live" 표기 금지(테스트가 막는다).
- **[은퇴 2026-11-16] 📱 옛 FX 모바일 앱(`trading.html`) = 고객 사이트에서 내림** (사장님 "2단계 진행해"): 파일 3개(`trading.html`·`src/trading-app.jsx`·`vendor/trading-compiled.js`)는 **리포에 그대로** — 스프레드·계약 락스텝 테스트 20여 개가 기준으로 읽는다(위 🏦 섹션의 `trading.html` 락스텝 규칙도 그대로 유효). 공개 묶음에서만 빠지고 그 주소는 새 앱으로 이동(`tools/build-site.js` `RETIRED_PAGES`/`RETIRED_ASSETS`, 핀 `tests/cleanup-phase2.test.js` ⑤). 되살리기 = 그 두 목록에서 빼기. 완전 삭제하려면 락스텝 테스트의 기준을 `fx-app.html`/`webtrade.html` 로 먼저 옮겨야 한다(별도 작업).
- **[숨김 2026-11-15] 🖥️ Legend 2 터미널(`terminal.html`) = 고객에게 숨김** (사장님 "레전드는 숨기는 걸로"): 진입 경로 3곳을 닫았다 — webtrade View 메뉴의 버전 항목 · webtrade 진입 시 legend2 자동 이동 · `login.html` 의 `fx-terminal` 복귀 토큰. PC FX 고객은 전부 `webtrade.html`. **파일·테스트는 보존**(직접 주소로는 아직 열린다). **왜**: 터미널은 손익·마진 계산을 webtrade 에서 손으로 복사해 써서 서버와 어긋났다 — Market Watch 원클릭이 로그인 고객에게도 DEMO 체결(`placeMarketDemo`) · DOGE/XRP/ADA 계약크기 1(서버 10000) · 주식/크립토 레버리지 5(서버 10). **다시 켜는 조건**: webtrade·터미널이 계산 코드 하나(`fx_specs`·스프레드·마진·손익·스왑·세션·RPC 래퍼)를 같이 쓰게 합친 뒤 + 위 3건 수정. 계약 핀 = `tests/fx-version-switch.test.js` ②④. 같은 날 앱 분석 1단계(되는 척하던 화면 정리)는 `결함-로그.md` 2026-11-15 참고.
- **[라이브 2026-09-21] 📱 모바일 FX 앱 = `fx-app.html` (RH형, 2단계 돈 연결 · 사장님 '교체해서 진행하자, 아직 고객이 없으니')**: 로그인(폰+FX)·가입(live)·스포츠/크립토 앱 서버 전환이 전부 여기로. 예전 앱 `trading.html` 은 보존(테스트 핀 다수, 고객 진입 경로 없음). 승인 "진행해. 1 켜, 2 A, 3 제거". 돈은 **서버 RPC 11개 허용목록(`RPC_ALLOW`)으로만** — fx_open(슬리피지 가드: 표시가 + FX 3핍/비FX 0.1%)·fx_modify·fx_close·fx_place_pending·**fx_modify_pending(신설 SQL, 수동 배포)**·fx_cancel_pending·pamm_join·pamm_leave·**app_transfer(2026-09-21 표 승인 "1 2 3 진행해")**·**fx_close_partial(2026-09-22 "4번" 승인·SQL 수동 배포 완료 — MT5 Close By Volume: 손익 = `fx_realized_pnl` 단일 함수 · 스왑 수량 비례 · settlements 1행(local_id = p_ref 멱등) · size 만 감소 · 잔여 ≥ 0.01 · 전량은 fx_close 로. 핀 `fx-close-partial.test.js`)** + 읽기 pamm_investor_report. 클라는 잔고·손익·포지션 행을 쓰지 않고 응답 뒤 서버를 재조회해 표시만. 한 주문 = 하나의 `local_id`(R-…) + busy 잠금 = 더블탭 1회. **풀 앱(2026-09-21~22)**: 입금/출금 = `requests` 행 insert(`AlpexaSync.pushRequest`, 승인 전 잔고 불변 · 출금 초과는 서버 `guard_withdraw_request` 거절 문구 그대로) · 이체 = `app_transfer` · Funding history(requests 읽기) · 차트 4h/1W/ALL 실봉 · 주식/지수 Twelve Data 실봉 · Security(auth.updateUser·전 기기 로그아웃) · Support(tel/mailto). **색(2026-10-03 사장님)**: 상승·매수 = 파랑 `#0A6CFF` · 하락·매도 = 빨강 `#FF3B30`, 시세 칸 글자 = 마지막 틱 방향(MT5 Market Watch) · **BID(SELL 칸)·ASK(BUY 칸) 각자 자기 움직임**(사장님 "비드 에스크 따로", 화면 자릿수 기준 비교) — 시세 저장은 `setFeed` 한 곳(폴링·실시간 공용), 핀 `fx-app-tick-color.test.js`. 게이트 `trading-rh.test.js`(허용목록·호출 인자·더블탭·거절 문구·PAMM·입출금 insert 모양·requests 외 쓰기 0) + `fx-modify-pending.test.js`; `diagnose.js`·`diagnose-ui.js` DEPLOYED 에 포함. **새 RPC 추가 = 표 승인 먼저 → RPC_ALLOW + 핀.**
- **[라이브 2026-10-02] ⏳ webtrade 대기주문** (사장님 "웹트레이더에도 넣어줘" → 표 승인 "진행해"): 주문창 Type = Market Execution / Pending Order(Buy·Sell Limit/Stop 4종, 서버 미지원 Stop Limit 미노출) · Trade 탭 대기행 + ✕ 취소. 돈 경로 = 서버 RPC 2개(`fx_place_pending`·`fx_cancel_pending`, fx-app·terminal 과 동일) + `fx_pending` 읽기만 · 체결/마진 = 서버 `fx_pending_fill`. Place 1클릭 = local_id 1개(busyRef 동기 잠금). 핀 `webtrade-pending.test.js`(인자·더블클릭 1회·fx_open 0·대기행·취소·거절 문구·직접쓰기 0). 잔여: 대기주문 가격·SL/TP 수정(`fx_modify_pending`).
- **[완료 2026-11-16] ⚡ webtrade 사전 컴파일 (인브라우저 Babel 제거)** (사장님 "3단계 진행해"): 고객 PC 가 터미널을 열 때마다 @babel/standalone 3MB 를 내려받아 JSX 를 그 자리에서 변환하던 것을 없앴다. **방식 = 묶음 만들 때 컴파일** — 리포의 `webtrade.html` 은 JSX 인라인 **원본 그대로**(이 파일을 읽는 테스트 90여 개·로컬 실행 무변경), `tools/build-site.js` `PRECOMPILED_PAGES` 가 배포 묶음에서만 JSX 블록을 `vendor/webtrade-compiled.js?v=내용해시` 로 빼고 Babel 태그를 지운다 (2026-08-18 에 보류했던 "HTML 에서 241KB 를 밖으로 추출" 위험을 피한 길). 전제(JSX 블록 1개·Babel 태그 1개·구문 정상)가 어긋나면 **빌드 실패 = 배포 중단**. 핀 `tests/webtrade-precompiled.test.js`(변환·fail-closed·묶음·실브라우저 기동). 로컬 측정 첫 화면 868ms → 203ms(다운로드 3MB 제외). ⚠️ **배포본 ≠ 리포 파일**: 라이브에서만 나는 문제를 볼 땐 `node tools/build-site.js _site` 로 만든 `_site/webtrade.html` 을 열어 본다. 되돌리기 = `PRECOMPILED_PAGES` 에서 빼기.
- **[라이브 2026-08-03] 💼 PAMM v1**: 유닛/NAV 방식(펀드=전용 FX계좌, fx 돈코어 무수정) — `pamm_core.sql` 배포·프로브 검증 완료(테이블 가동+미인증 거절), 데스크 `pamm-desk.html`(레전드 위젯 6종, confirmModal 관문). 돈 계약 P1~P7 = `pamm-core.test.js` verify 게이트. **포지션 정정(2026-09-08, 사장님 요청)**: `fx_admin_correct_position` — 관리자가 열린 FX 포지션의 side/open_price/size 를 정정(MT5 Manager Position Modify 상당). 잔고·원장·pnl 접근 0줄, 기록은 `admin_audit_log`(관리자 전용·삭제 불가) **한 곳** — 포지션 행(meta)엔 이력 없음(고객이 읽는 행). 데스크 ✎ 버튼 → 사유 필수 → confirmModal → RPC. 핀 `fx-position-correct.test.js`. **잔여**: ① 첫 펀드 개설 리허설(사장님) ② 고객 앱 PAMM 탭(참여/회수) ③ 합성 봇 PAMM 왕복 ④ EA 마스터 ⑤ IB 다단계 커미션(거래 기반만 — 바이너리/모집보상 금지 권고 전달됨).
- **[실고객 전 필수 체크리스트 2026-07-22 확정]** 실고객 얘기가 나오면 **먼저 리마인드**: ① CRON_SECRET 로테이션(교체 SQL 준비 완료 — 채팅에 새 시크릿 금지) ①b **sb_secret 키 재발급**(2026-07-24 채팅 노출·사장님 수용 — API Keys에서 New secret key 후 GitHub SUPABASE_KEY 교체) ② WELCOME_SECRET 교체 ③ **주식 실봉**(현재 과거봉 합성 — Finnhub 유료 ~$50/mo 또는 Polygon 주식 플랜 ~$29/mo 결정 후 반나절 작업. 현재가·체결은 실가격이라 돈 계산 무관, 차트 표시 신뢰 문제. 2026-07-31 SPACEX "가짜 절벽" 사건: 합성이 실가에 매끄럽게 붙게 chBase 실가 앵커로 임시봉합 완료 — 근본은 여전히 실봉 도입). 터미널 모바일 대응은 **불필요 확정**(2026-07-22 사장님 "우리는 앱버젼이 있잖아" — trading.html이 모바일).
- **[감시 중 2026-07-16] ⛳ 여자골프(LPGA)**: The Odds API에 현재 여자 대회 키 없음(프로브 실측 — golf 키 4개 전부 남자 메이저). sports-odds가 일 1회 종목 카탈로그를 `sports_odds.__sports_list`에 적재하고 feed-check가 **신규 골프/LPGA 키 등장 시 📣 알림** → 뜨면 사용자에게 확장 제안(작업 반나절: 키 추가+대회명 매처+ESPN golf/lpga+정산 스코어보드). 세션에서 Odds API 직접 호출은 네트워크 정책상 불가 — 카탈로그 행 경유가 유일 경로.
- **[라이브 2026-07-16] ⛳ 골프 우승자(outright) 배팅**: SQL+Edge 3종 배포 완료, 실측 검증 — 디 오픈 60명 실배당(라이브 5분 갱신+oddsTs), Corales/3M은 배당 키 없어 잠금(오즈 불변식 ✓, "3M Open" 오매칭 차단 ✓). 불변식: 골프 leg는 실 outright 가격+`oddsReal:true`일 때만 수락, **라이브 대회는 oddsTs 15분 신선도 게이트**(fail-closed), 지급은 sports-settle 단독(ESPN 확정 우승자, betpay- 멱등), 동일대회 우승픽 2개 팔레이 거절. 마스터스 2027 등 원거리 선물은 v1 미지원(ESPN 스코어보드 창 내 대회만). **잔여 관문: 첫 대회 정산(디 오픈 일요일) 확인.**
- **[보류 2026-07-14] 카본 스킨**: 시안 2종 라이브 — `fx-dashboard-preview.html`(24×24 위젯 대시보드) · `webtrade-carbon-preview.html`(터미널에 스킨 덧입힌 뷰어, 원본 무변경). 사용자가 채택 결정하면: 정식 구현은 **`?skin=carbon` 테마 레이어**(CSS 변수 + CHART_THEME carbon 항목, 기본값 MT5 유지) — 파일 복사 금지. 참고 디자인 = 브랜치 `claude/sports-betting-dashboard-dmtsy0`.
- **[완료 2026-07-13] 시세 3단계 전체**: 크립토 = webtrade Binance WS 직결(실브라우저 초당 2회 확인) · 주식 = `stock-stream`(AAPL 1분→2~8초 실측) · FX = `fx-stream`(EURUSD 3초→평균 1.5초 실측, 120초에 91회). 상세는 위 📡 섹션. 잔여(고객 생기면): Realtime 패턴 crypto-live.html 확산(trading.html은 2026-07-13 완료) · 주식 차트 실봉(현재 합성 폴백 — Finnhub 캔들 API는 무료 티어 제한, 유료 결정 필요). 차트 실봉: FX=fx-prices ?candles(공개 분기·200봉) · 크립토=Binance klines 클라 직결(2026-07-13 라이브 검증: M1 평균 2.9핍 실구조).

## 🚚 배포 / 운영
- GitHub Pages는 브랜치 `claude/wizardly-ritchie-lsRnz`에서 서빙 (CNAME alpexa-sports.com). **푸시는 이 브랜치에만.**
- 캐시: `Ctrl+Shift+R` 또는 `?v=N`. 빠른 연속 푸시는 Pages 빌드를 취소시킴.
- Crypto/FX(모바일) = React + **사전 컴파일 JSX** (2026-07-31 P1: 인브라우저 Babel 3MB 제거). **편집은 `src/crypto-live-app.jsx`·`src/trading-app.jsx`에서** → `node tools/precompile-jsx.js` → 커밋 (신선도는 `precompiled-fresh.test.js`가 verify 게이트로 강제 — HTML의 JSX 블록 부활·CDN 복귀도 차단). webtrade(PC) = 리포엔 JSX 인라인 원본, **배포 묶음에서만 사전 컴파일**(2026-11-16, `tools/build-site.js` `PRECOMPILED_PAGES` — 편집은 `webtrade.html` 에서 그대로, 추가 명령 없음). terminal(PC·숨김)·Sports/site = vanilla JS (인라인 그대로).
- **Edge 자동 배포 (2026-08-20, 사장님 승인).** 서빙 브랜치에 `supabase/functions/**` 를 푸시하면 `deploy-edge.yml` 이 **verify 초록일 때만** 바뀐 함수를 배포하고 90초 뒤 `daily-selfcheck` 로 생존까지 확인한다. **허용목록 4종만**: `sports-games`·`sports-odds`·`fx-prices`·`stock-prices` (돈을 안 옮기는 시세·목록 피드). 크립토 피드의 실제 배포명은 **`crypto-price`(단수)** — 리포 폴더도 2026-10-01 에 맞췄고, crypto_trade 체결가 출처라 **수동 배포**(옛 목록의 `crypto-prices` 는 서버에 없는 이름이라 자동배포가 실제로 닿은 적 없음). 목록 밖은 배포 안 됨 — 새 함수의 기본값은 "배포 안 함".
  - 🚫 **`sports-settle`·`stake-accrue`·모든 SQL 은 영구 수동** — 사장님 승인 후 직접 배포 (#1 원칙을 자동화가 우회하면 안 된다). Claude은 검토된 SQL/코드를 통째로 제공만.
  - ⚠️ `supabase/config.toml` 이 함수별 `verify_jwt = false` 를 고정한다. CLI 배포 기본값은 검증 ON 인데 **크론은 Authorization 헤더 없이 부른다** → 고정을 빠뜨리면 배포 즉시 전 피드가 401. 관문은 함수 안의 CRON_SECRET(fail-closed).
  - 핀: `tests/edge-autodeploy-guard.test.js` (돈 함수 혼입·차단목록 전환·verify 미선행·verify_jwt 누락·일괄배포 = 🔴). 시크릿 `SUPABASE_ACCESS_TOKEN` 미설정이면 워크플로는 조용히 생략.
- 배포 전 게이트: 웹/앱은 `deploy.yml`(verify 🔴면 Pages 배포 중단 · CI 에 Chromium 설치 → 브라우저 테스트도 실제로 돔 · **공개 묶음 `_site` = `tools/build-site.js`, 내부 파일(md·sql·ts·tests·supabase·.claude) 제외 — 핀 `site-bundle.test.js`**), Edge 는 위 `deploy-edge.yml`.
- 시간대는 **라스베가스/PDT** 기준 (UTC 아님).
- 모델 식별자를 커밋·코드·PR에 절대 넣지 않는다.
