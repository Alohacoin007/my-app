# 저장본: FX 홈 첫 화면 (EUR/USD 봉차트 · "Tight spreads. Nothing hidden.")

2026-12-26 사장님 "지금 디자인 저장해놔… 만약 맘에 안 들면 되돌리게". 저장 시점 = 커밋 1c67a48.

되돌리기 (리포 루트에서):

    cp samples/fx-home-2026-12-26/fx.html fx.html
    cp samples/fx-home-2026-12-26/home-hero-chart*.jpg assets/img/
    cp samples/fx-home-2026-12-26/fx-home.test.saved.js tests/fx-home.test.js

그 뒤 `node tests/verify.js` 초록 확인 → 커밋 → 푸시.
`fx.html` 은 통째 저장본이라, 저장 뒤 홈의 다른 구역을 고쳤다면 첫 화면(`<section class="hero">` · 스타일 · 스크립트)만 옮긴다.
이 폴더는 사이트에 올라가지 않는다 (tools/build-site.js 가 samples 를 뺀다).
