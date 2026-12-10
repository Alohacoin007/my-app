# 알피 이메일 디자인 보관함 (2026-12-10 사장님 "보관해 — 내가 요청하면 진행할 수 있도록")

> **상태: 시안 · 샘플만 발송(사장님 본인 주소).** 손님에게는 한 통도 안 나갔다. 발송 구조(받는 사람 목록 · 자동 발송 · 수신 거부)는 아직 없다.
> 이 폴더는 공개 사이트 묶음에 실리지 않는다 (`tools/build-site.js` 가 `samples/` 를 뺀다).

## 들어 있는 것

| 폴더 | 무엇 | 언제 보내나 | 사장님 확인 |
|---|---|---|---|
| `weekly/` | **Alpi Weekly** — 알피 레이더 4장(주식 · FX · 크립토 · 스포츠) + 성적 한 줄 | 주 1회 (사장님 "일주일에 한번만") | 샘플 2통 발송 (1통째 배경색 깨짐 → 2통째 수정) |
| `signup/` | **계좌 가입 유도** — 파티 모자 알피가 "Come trade with me" 카드 · AI 문구 · 숫자 3칸 · Open account | 아직 계좌가 없는 사람에게 (대상 미정) | 샘플 2통 발송 (AI 문구 전/후) |
| `signup-congrats/` | **가입 축하** — 모자 알피가 "Welcome! You're in." 카드 | 가입 직후 1통 | 시안만 (발송 안 함) · ⚠️ 그림 속 카드 꼬리표가 아직 `ALPEXA` — 쓰기 전에 `ALPEXA-FX` 로 다시 만든다 |
| `tools/` | 위 세 메일과 GIF 를 다시 만드는 스크립트 | | |

각 폴더의 `*.html` = 실제로 보낼 본문(이메일용 HTML) · `preview-*.png` = 미리보기 · `*.gif` / `spark*.png` = 본문에 넣는 그림.

## 꼭 지킬 것 (실제로 겪은 것)

1. **회사 이름은 `Alpexa-FX`.** 처음 시안·샘플에 `Alpexa` 라고만 써서 정정받았다.
2. **배경색은 `bgcolor` 속성 + `background-color:` 로만.** `background:`(줄임꼴)은 발송 경로에서 통째로 지워져 흰 바탕에 흰 글자가 된다 (1통째 샘플이 그렇게 깨졌다). 빌드 스크립트가 `background:` 가 남아 있으면 멈춘다.
3. **이메일 본문 규칙:** 표(table) + 인라인 스타일만 · `<style>` 블록 · flex · 가상요소(::before) · 인라인 SVG · 웹폰트 쓰지 않는다. 그림은 첨부(cid) 또는 공개 주소의 파일로. 선 그래프도 그림 파일이다.
4. **숫자·문구를 지어내지 않는다.**
   - Weekly 4장 = 사이트 "알피 레이더"(`signals.html`)와 **같은 규칙**: 주식 = 최근 장 최다 상승 · FX = 메이저 3개(EUR/USD · GBP/USD · USD/JPY) 중 가장 많이 움직인 것(내림은 빨강) · 크립토 = 12시간 최다 상승 · 스포츠 = 7일 안 4대 리그 실배당 승률 1위("Win chance · live odds" — 알피 예측 아님). 성적 = `signals` 표의 RIGHT/WRONG 수.
   - 가입 유도 메일의 숫자 3칸(0.0 pips · 500:1 · $5,000)·"FX, stocks and crypto on one account"·가입 절차 문장·위험 안내 = 홈(`fx.html`) 문구 그대로. **홈 숫자가 바뀌면 여기도 같이.**
   - "AI Signal Engine" / "AI signal robot" = 홈에서 이미 쓰는 표현.
5. **GIF 첫 장면 = 정면 + 메시지가 보이는 장면.** 옛 아웃룩은 첫 장면만 보인다.
6. 받은 화면은 보낸 쪽에서 볼 수 없다 — 샘플을 보내면 사장님 화면 캡처로 확인한다. (지메일 다크 모드 · 휴대폰에서 가슴 "AI" 글자가 흐린지는 아직 답을 못 받았다.)

## 다시 만드는 법

```
cd samples/alpi-email/tools        # playwright · ffmpeg 필요
# ① Weekly: 같은 폴더에 방금 받은 데이터 3개를 둔다 (공개 키 · 읽기만)
#    spark.json   = /rest/v1/sparklines?select=data,updated_at&id=eq.all
#    games.json   = /rest/v1/live_games?select=data,updated_at&id=eq.all
#    signals.json = /rest/v1/signals?select=id,symbol,bar_date,side,outcome&order=id.asc&limit=1000
node build-weekly.js <alpi-look.gif 경로>          # → email.html · spark1~3.png · preview-*.png · 첨부용 sha256 출력
# ② 가입 유도 / 가입 축하 (signals.json 필요 · GIF 는 같은 폴더에)
node build-signup-invite.js <미리보기 출력 폴더>
node build-signup-congrats.js <미리보기 출력 폴더>
# ③ GIF: 장면을 PNG 로 찍은 뒤 ffmpeg 로 묶는다
node gif-alpi-join-ai.js && ffmpeg -framerate 10 -i fa/%03d.png -filter_complex "[0:v]split[a][b];[a]palettegen=max_colors=24:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" -loop 0 alpi-join-ai.gif
```
스크립트는 만들 때 쓰던 그대로 옮겨 둔 것이다 — 파일 이름·경로는 돌리기 전에 한 번 읽고 맞춘다.

## 사장님 결정 (2026-12-10): 고객 이메일 = **알피 홍보 → 계좌 개설** 로만 모은다

> "고객이메일은 알피 홍보를 통해 계좌를 여는 방식으로 진행해야해" — **계좌 없이 알피만 구독하는 별도 목록은 만들지 않는다.**

- 알피 홍보(알피 페이지 · 홈의 Meet Alpi · 광고)의 버튼은 전부 **계좌 개설(signup.html)** 로 간다. 어디서 왔는지 표시(예: 알피 홍보)를 달아 가입까지 몇 명이 오는지 센다.
- `signals.html` 의 닫혀 있는 "Alpi’s Daily" 이메일 가입 칸(Opening soon)은 **구독 칸으로 열지 않는다** — 계좌 개설 안내로 바꾼다(시안 먼저).
- 가입 화면에서 **알피 메일 수신 동의**를 받는다(체크 기록 + 수신 거부). 동의한 계좌 보유자에게만 Alpi Weekly 가 나간다.
- 가입 직후 = `signup-congrats/`(가입 축하) · 그 뒤 주 1회 = `weekly/`.
- `signup/`(가입 유도 메일)은 별도 구독 목록이 없으므로 **메일로 보낼 대상이 거의 없다** — 광고·홍보 화면의 문안/그림으로 쓰거나, 가입을 시작만 하고 끝내지 않은 사람에게 보낼지 사장님이 정한다.

## "진행해" 하시면 할 일 (아직 안 한 것)

1. **받는 사람 목록** — 계좌 가입자의 이메일(가입 때 받음)만 쓴다(위 결정). 없는 것: 알피 메일 수신 동의 기록 · 수신 거부 기록 · 어디서 왔는지 표시.
2. **보내는 통로** — 이미 있다: Resend (`send-welcome` · `send-statements` · `withdraw-otp` 가 사용, `alpexa-sports.com` 도메인 인증됨). 지금 가입 환영 메일은 `send-welcome` 의 옛 템플릿(A2)이 나간다.
3. **만들 것** — 구독자 표(동의 시각 · 수신 거부) + 수신 거부 링크 · 주 1회 자동 발송 함수(규칙대로 4장을 뽑아 이 디자인에 넣는다 · 같은 주에 두 번 안 나가게) · 그림 파일을 둘 공개 주소 · 처음 몇 주는 사장님이 미리 받아 보고 승인.
4. **사장님이 정할 것** — 수신 동의를 어디서 어떻게 받을지 · 메일 맨 아래에 넣을 회사 주소 · 발송 요일/시각 · 가입 유도 메일을 누구에게 보낼지 · Weekly 에 "지난 5일" 숫자를 쓸지(쓰려면 서버가 종목별 하루 종가를 저장해야 한다).
5. SQL · `send-*` 함수 배포는 사장님이 직접 (자동 배포 목록에 없다).
