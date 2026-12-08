#!/usr/bin/env node
// 웹트레이더 원클릭 패널 = **A안 크기** + 색 2 (2026-12-07 사장님 시안 승인 "B안 + 색 2로 진행해" → 실제 화면을 보고 "원클릭이 너무 커 · A안으로 사이즈 줄여줘봐").
//
// 사장님 말: "볼륨을 올리는 화살표 사용이 불편하고 숫자들이 잘 안 보여" · "색깔도 좀 이상해".
//   · 크기: 190×64 → **228×78** (+20%). 큰 숫자 22 → 27px · 랏 12 → 14px · SELL/BUY 13 → 15px. (B안 256×88 은 차트를 너무 가려 되돌렸다.)
//   · 볼륨 화살표: 흰 칸 안의 9px 삼각형(누르는 폭 14px) → **칸 전체 높이의 회색 버튼**(22×24px · 12px 삼각형).
//   · 색: 패널 전체가 틱을 따라 빨강/파랑으로 바뀌던 것(내리면 BUY 도 빨강) → **SELL 은 항상 빨강 · BUY 는 항상 파랑**.
//     틱 방향 표시(.obox.tick-up/down)는 없앤다 — 한 화면에 색 규칙은 하나.
// 그대로인 것: 주문 흐름(send · 슬리피지 · busy 잠금) · 세션/증거금 잠금(oc-closed) · 스프레드 표식 식 · 길게 누르면 빨라지는 랏 조절.
// 실제 스타일을 그대로 꺼내 실브라우저에서 잰다 (네트워크 0).
'use strict';
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(REPO, 'webtrade.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };

// ── 1) 정적 ──
ok('패널 228×78 · 바깥 테두리 없음 · 중립 카본 바탕', /\.obox\{[^}]*width:228px;height:78px[^}]*border:none;box-shadow[^}]*background:linear-gradient\(to bottom,#15171c 0%,#0b0d11 100%\)/.test(src));
ok('기본색 SELL 빨강 · BUY 파랑 (색 3 부터 칸별 방향색 .oc-up/.oc-dn 추가 — tests/webtrade-tick-flash.test.js)', /\.oc-sell\{background:linear-gradient\(to bottom,#d0342c 0%,#8a1a16 100%\)\}/.test(src) && /\.oc-buy\{background:linear-gradient\(to bottom,#1a5fd8 0%,#0a3690 100%\)\}/.test(src));
ok('패널 전체 방향 스킨은 없다 (.obox.tick-up/down CSS · paint 호출 0)', !/\.obox\.tick-(up|down)/.test(src) && !/paint\(oboxEl/.test(src));
ok('Market Watch 표의 틱 색은 그대로 (다른 기능)', /\.mwt td\.tick-up,\.mwt td\.text-up\{color:#00ff00 !important/.test(src));
ok('주문 흐름 그대로: send(sell/buy) · 세션 잠금 클래스', /onClick=\{\(e\)=>\{e\.stopPropagation\(\);send\('sell'\);\}\}/.test(src) && /onClick=\{\(e\)=>\{e\.stopPropagation\(\);send\('buy'\);\}\}/.test(src) && /\(tradable\?'':' oc-closed'\)/.test(src));
ok('랏 조절: 길게 누르기(hold ±1) 그대로', /onMouseDown=\{\(e\)=>\{e\.stopPropagation\(\);hold\(-1\);\}\}/.test(src) && /onMouseDown=\{\(e\)=>\{e\.stopPropagation\(\);hold\(1\);\}\}/.test(src));

// ── 2) 실브라우저: 실제 스타일로 그려서 잰다 ──
function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} webtrade-oneclick-size: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); };
const a = src.indexOf('  .obox{position:absolute'), b = src.indexOf('  @keyframes ecnSpin');
if (a < 0 || b < a) { ok('원클릭 스타일 블록을 찾았다', false); done(); }
else if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const css = src.slice(a, b);
  const panel = (id, bid, ask, vol, cls) => `<div class="chart"><div class="obox ${cls || ''}" id="${id}"><div class="oc-top"><div class="oc-lbl oc-sell">SELL</div><div class="oc-vol"><b class="dn">▼</b><input value="${vol}"><b class="up">▲</b></div><div class="oc-lbl oc-buy">BUY</div></div>
    <div class="oc-bot"><div class="oc-price oc-sell"><span class="bf"><span class="sm">${bid[0]}</span><span class="bg">${bid[1]}</span><span class="fr">${bid[2]}</span></span></div><div class="oc-price oc-buy"><span class="bf"><span class="sm">${ask[0]}</span><span class="bg">${ask[1]}</span><span class="fr">${ask[2]}</span></span></div></div><div class="oc-spr">3.0</div></div></div>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#000;font:12px Tahoma,Arial,sans-serif}.chart{position:relative;width:420px;height:120px}${css}</style></head><body>
    ${panel('p1', ['1.08', '29', '0'], ['1.08', '32', '0'], '0.10')}${panel('p2', ['104231', '.5', '5'], ['104236', '.7', '5'], '100.00', 'tick-up')}${panel('p3', ['1.08', '29', '0'], ['1.08', '32', '0'], '0.10', 'tick-down oc-closed')}</body></html>`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
    const page = await (await browser.newContext({ viewport: { width: 900, height: 500 } })).newPage();
    await page.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), r => r.abort());   // 네트워크 0 (tests/browser-test-isolation.test.js 계약)
    await page.routeWebSocket(/.*/, ws => ws.close());
    await page.setContent(html); await page.waitForTimeout(200);
    const M = await page.evaluate(() => { const R = (e) => e.getBoundingClientRect(), cs = (e) => getComputedStyle(e);
      const one = (id) => { const o = document.getElementById(id), r = R(o), top = o.querySelector('.oc-top'), vol = o.querySelector('.oc-vol'), inp = o.querySelector('input'),
        dn = o.querySelector('b.dn'), up = o.querySelector('b.up'), cells = [...o.querySelectorAll('.oc-price')], spr = o.querySelector('.oc-spr'), lbls = [...o.querySelectorAll('.oc-lbl')];
        return { w: r.width, h: r.height, topH: R(top).height, lbl: parseFloat(cs(lbls[0]).fontSize), volW: R(vol).width,
          dn: [R(dn).width, R(dn).height, parseFloat(cs(dn).fontSize)], up: [R(up).width, R(up).height, parseFloat(cs(up).fontSize)], upIn: R(up).right <= R(vol).right + 0.5 && R(dn).left >= R(vol).left - 0.5,
          inp: [parseFloat(cs(inp).fontSize), inp.clientWidth, inp.scrollWidth, R(inp).left >= R(dn).right - 0.5 && R(inp).right <= R(up).left + 0.5],
          bg: parseFloat(cs(o.querySelector('.bg')).fontSize), sm: parseFloat(cs(o.querySelector('.sm')).fontSize), fr: parseFloat(cs(o.querySelector('.fr')).fontSize),
          fit: cells.map((c) => { const cr = R(c), br = R(c.querySelector('.bf')); return [Math.round(br.left - cr.left), Math.round(cr.right - br.right)]; }),
          cellW: cells.map((c) => R(c).width), sellBg: cs(cells[0]).backgroundImage, buyBg: cs(cells[1]).backgroundImage, sellLbl: cs(lbls[0]).backgroundImage, buyLbl: cs(lbls[1]).backgroundImage, shell: cs(o).backgroundImage,
          spr: [Math.round(R(spr).left + R(spr).width / 2 - r.left), Math.round(R(spr).top + R(spr).height / 2 - r.top), parseFloat(cs(spr).fontSize)], priceH: R(cells[0]).height,
          pe: cs(cells[0]).pointerEvents, op: cs(cells[0]).opacity };
      }; return { p1: one('p1'), p2: one('p2'), p3: one('p3') }; });
    const p = M.p1;
    ok('그려진 크기 228×78 · 윗줄 24px · 가격 줄 54px', p.w === 228 && p.h === 78 && p.topH === 24 && Math.round(p.priceH) === 54, [p.w, p.h, p.topH, p.priceH]);
    ok('큰 숫자 27px · 앞자리/위첨자 13px · SELL/BUY 15px (2026-12-07 OC-SHARP: 12.5 → 13, 딱 떨어지는 크기)', p.bg === 27 && p.sm === 13 && p.fr === 13 && p.lbl === 15, [p.bg, p.sm, p.fr, p.lbl]);
    ok('볼륨 화살표 = 칸 전체 높이 버튼 (폭 22px 이상 · 높이 23px 이상 · 삼각형 12px) · 칸 밖으로 안 나감', p.dn[0] >= 22 && p.up[0] >= 22 && p.dn[1] >= 23 && p.up[1] >= 23 && p.dn[2] === 12 && p.up[2] === 12 && p.upIn, [p.dn, p.up]);
    ok('랏 숫자 14px · 화살표와 겹치지 않음 · "0.10" 안 잘림', p.inp[0] === 14 && p.inp[3] && p.inp[2] <= p.inp[1], p.inp);
    ok('랏 "100.00" 도 안 잘린다', M.p2.inp[2] <= M.p2.inp[1], M.p2.inp);
    ok('SELL·BUY 칸 폭이 같다 (대칭)', Math.abs(p.cellW[0] - p.cellW[1]) <= 1, p.cellW);
    ok('가격이 칸 안에 들어간다 — FX(1.08290) 좌우 여백 8px 이상', p.fit.every((f) => f[0] >= 8 && f[1] >= 8), p.fit);
    ok('가격이 칸 안에 들어간다 — 6자리 종목(104231.55)도 넘치지 않음', M.p2.fit.every((f) => f[0] >= 2 && f[1] >= 2), M.p2.fit);
    const red = /rgb\(208, 52, 44\)/, blue = /rgb\(26, 95, 216\)/;
    ok('색: SELL 쪽(라벨·가격) 빨강 · BUY 쪽 파랑', red.test(p.sellBg) && red.test(p.sellLbl) && blue.test(p.buyBg) && blue.test(p.buyLbl), [p.sellBg.slice(0, 60), p.buyBg.slice(0, 60)]);
    ok('패널에 옛 tick-up / tick-down 클래스가 붙어도 칸 색·바탕은 그대로 (패널 전체 스킨 없음)', red.test(M.p2.sellBg) && blue.test(M.p2.buyBg) && red.test(M.p3.sellBg) && blue.test(M.p3.buyBg) && M.p2.shell === p.shell && M.p3.shell === p.shell, [M.p2.shell.slice(0, 50)]);
    ok('스프레드 표식: 두 가격 사이 정중앙 (가로 114 · 세로 = 가격 줄 가운데 51) · 글자 11px', Math.abs(p.spr[0] - 114) <= 1 && Math.abs(p.spr[1] - 51) <= 1 && p.spr[2] === 11, p.spr);
    ok('장 마감·증거금 잠금(oc-closed)은 그대로: 눌리지 않고 흐리게', M.p3.pe === 'none' && M.p3.op === '0.4', [M.p3.pe, M.p3.op]);
  } catch (e) { fail++; console.log('  ❌ 실브라우저 실행 오류  ↳ ' + String(e && e.message || e).slice(0, 300)); }
  if (browser) await browser.close();
  done();
})();
