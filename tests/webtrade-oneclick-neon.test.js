#!/usr/bin/env node
// REGRESSION (webtrade) — one-click ONE-SHELL design (2026-07-13 B안+스프레드, user-approved mockup).
// The panel must read as ONE connected MT5 unit, not five floating boxes:
//   · ONE outer border on .obox (rounded 7px, neutral carbon before the first tick)
//   · children (labels / volume / prices) carry NO own borders or background skins —
//     seams are translucent white 1px dividers only
//   · the volume cell is a slightly sunken translucent layer (rgba black), input transparent
//   · a live SPREAD pill hangs bottom-centre (same per-row displayed-price formula as the MW)
//   · the DIRECTION skin paints the .obox SHELL itself (blue up / red down — see
//     webtrade-tick-flash.test.js for the sticky paint mechanics)
// The old fixed per-side neon skins (red SELL / blue BUY cards) were replaced by this design.
//
// 2026-12-07 (사장님 시안 승인 "B안 + 색 2로 진행해"): 방향 스킨을 없애고 **SELL 항상 빨강 · BUY 항상 파랑**으로 바꿨다
// ("색깔도 좀 이상해" — 내리면 BUY 까지 빨갛게 보였다). 한 장의 카드 · 테두리 없음 · 반투명 구분선 · 흰 볼륨 칸은 그대로.
// 크기(228×78)·화살표 버튼의 계약은 tests/webtrade-oneclick-size.test.js.
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'webtrade.html'), 'utf8');
let fail = 0;
const bad = (m) => { console.error('🔴 ' + m); fail++; };

// ── ONE shell: rounded single border + neutral default fill on .obox ──
// 2026-08-17 사장님 "원클릭 박스에 테두리 있는거 삭제" — 바깥 테두리를 없애고 카드 경계는
// box-shadow 가 잡는다. 예전 계약(#3c4049 1px)이 되살아나면 잡는 역방향 검사로 교체.
if (!/\.obox\{[^}]*border:none;box-shadow[^}]*\}/.test(src))
  bad('.obox 의 바깥 테두리는 없어야 한다 (border:none) — 경계는 box-shadow 로만');
if (/\.obox\{[^}]*border:1px solid #3c4049/.test(src))
  bad('.obox 에 예전 #3c4049 테두리가 되살아났다');
if (/\.obox\{[^}]*border-radius/.test(src))
  bad('.obox must be RECTANGULAR (2026-07-13 user request — no rounding anywhere on the panel)');
if (!/\.obox\{[^}]*background:linear-gradient\(to bottom,#15171c 0%,#0b0d11 100%\)[^}]*\}/.test(src))
  bad('.obox must carry the neutral carbon fill (children stay transparent)');

// ── 색 2 (2026-12-07 승인): SELL 빨강 · BUY 파랑 고정 스킨이 있어야 한다 (자식 테두리는 여전히 없음) ──
if (!/\.oc-sell\{background:linear-gradient\(to bottom,#d0342c 0%,#8a1a16 100%\)\}/.test(src) || !/\.oc-buy\{background:linear-gradient\(to bottom,#1a5fd8 0%,#0a3690 100%\)\}/.test(src))
  bad('기본색: SELL 빨강 · BUY 파랑 (첫 가격 전) — 2026-12-07 색 3 부터는 칸마다 자기 가격 방향(.oc-up/.oc-dn)을 따른다: tests/webtrade-tick-flash.test.js');
if (/\.oc-sell\.oc-glow|\.oc-buy\.oc-glow/.test(src))
  bad('the old per-side glow rules must be gone');

// ── seams = translucent dividers only ──
if (!/\.oc-top\{[^}]*border-bottom:1px solid rgba\(255,255,255,\.18\)[^}]*\}/.test(src))
  bad('top/bottom rows must meet at a translucent divider');
if (!/\.oc-price:first-child\{border-right:1px solid rgba\(255,255,255,\.18\)\}/.test(src))
  bad('SELL/BUY prices must be split by a translucent centre divider');

// ── volume cell = MT5 콤보박스: **흰 입력 필드 + 검정 숫자** (2026-08-17 사장님 실물 캡처) ──
// 예전 계약(어두운 반투명 + 흰 볼드)은 셸과 뭉개져 "입력칸"으로 안 읽혔다. 흰 바탕에서는
// 좌우 seam 도 반투명 흰선이면 사라지므로 어두운 선이어야 필드가 파여 보인다.
if (!/\.oc-vol\{[^}]*background:#ffffff !important[^}]*border-left:1px solid rgba\(0,0,0,\.45\) !important;border-right:1px solid rgba\(0,0,0,\.45\) !important\}/.test(src))
  bad('볼륨 칸은 흰 입력 필드 + 어두운 좌우 seam 이어야 한다 (MT5 콤보박스)');
if (!/\.oc-vol input\{[^}]*background:transparent !important;color:#000000 !important;font-weight:normal/.test(src))
  bad('볼륨 숫자는 검정 regular 여야 한다 (MT5)');
if (/\.oc-vol\{[^}]*background:rgba\(0,0,0,\.35\)/.test(src))
  bad('볼륨 칸에 예전 어두운 반투명 배경이 되살아났다');

// ── spread tag: RECTANGLE centred BETWEEN the two prices (2026-07-13 user request) ──
if (/border-radius:9px/.test(src))
  bad('the old rounded-pill radius exception must be gone (rectangle — .obox * zeroes radii)');
// 2026-12-07 OC-SHARP: 가운데 정렬을 transform 없이(left:0 · right:0 · margin:0 auto) — transform 은 글자를 흐린다. 실제 위치는 tests/webtrade-oneclick-sharp.test.js 가 잰다(가로 114).
if (!/\.obox \.oc-spr\{[^}]*left:0;right:0;margin:0 auto;width:max-content;[^}]*\}/.test(src) || /\.obox \.oc-spr\{[^}]*transform/.test(src))
  bad('spread tag must sit dead-centre on the seam between the two prices');
if (!/\.obox \.oc-spr\{[^}]*top:43px;[^}]*line-height:15px\}/.test(src))   // 2026-12-07 OC-SHARP: transform 없이 top 43 + 높이 17 → 가운데 51.5
  bad('spread tag must be vertically centred in the price row (top 51px of the 78px box)');
if (!/className="oc-spr"/.test(src)) bad('the spread tag element must render inside .obox');
if (!/parseFloat\(fmtPx\(symbol,m\.ask\)\)-parseFloat\(fmtPx\(symbol,m\.bid\)\)/.test(src))
  bad('spread tag must derive from the DISPLAYED bid/ask exactly like the MW row');

// ── 방향 스킨은 없다 (2026-12-07): 틱을 따라 패널 전체를 칠하던 규칙이 되살아나면 잡는다 ──
if (/\.obox\.tick-(up|down)/.test(src))
  bad('패널 전체 방향 스킨(.obox.tick-up/down)이 되살아났다 — 색은 칸별(.oc-up/.oc-dn)로만 바뀐다');

if (fail) { console.error(`\n🔴 FAIL — ${fail} one-shell design problem(s).`); process.exit(1); }
console.log('🟢 PASS: one-click ONE-SHELL — borderless card, translucent seams, white volume field, live spread tag, SELL red / BUY blue fixed (no direction skin).');
