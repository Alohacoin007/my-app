# 저장본: FX 홈 첫 화면 (큰 숫자 롤링 · "Three markets. One account.")

2026-12-26 사장님이 시안 A(롤링)에서 시안 C(가격선 하나 · "Tight spreads.")로 바꾸면서 저장. 저장 시점 = 커밋 a9a0df0.

되돌리기 (리포 루트에서):

    cp samples/fx-home-rolling-2026-12-26/fx.html fx.html
    cp samples/fx-home-rolling-2026-12-26/fx-home.test.saved.js tests/fx-home.test.js

그 뒤 `tools/build-alpi-knowledge.js` HOME 첫 줄의 근거 문장을 이 화면의 글('Three markets.', 'One account.')로 맞추고, `node tests/verify.js` 초록 확인 → 커밋 → 푸시.
`fx.html` 은 통째 저장본이라, 저장 뒤 홈의 다른 구역을 고쳤다면 첫 화면(`<section class="hero">` · 스타일 · 스크립트)만 옮긴다.
이 폴더는 사이트에 올라가지 않는다 (tools/build-site.js 가 samples 를 뺀다).
