#!/usr/bin/env node
// 원클릭 패널 글자는 화면 점 격자에 맞춘다 (OC-SHARP · 2026-12-07 사장님 "mt5 는 어떻게 한 거야… 선명하게 보이는데" → 시안 승인 "진행").
//
// 무슨 일이었나: MT5 는 글자를 항상 점 위에 놓고 딱 떨어지는 크기로 그린다. 우리 패널을 재 보니
//   ① 숫자의 세로 위치가 반 칸 어긋나 있었다(43.5 · 57.5 — 가운데 정렬의 결과) → 가로획이 두 줄에 번진다
//   ② 글자 크기·자간이 소수(12.5px · 10.5px · .5px)  ③ "부드럽게" 설정 2개가 켜져 있었다  ④ 위첨자·스프레드 표를 transform 으로 밀어 놓았다.
// 불변식: **원클릭 패널의 모든 글자는 정수 세로 위치 · 정수 px 크기로 놓이고, transform 과 "부드럽게" 설정을 쓰지 않는다.**
//   크기(228×78) · 색 · 자리(스프레드 표는 두 가격 사이 가운데)는 그대로. 스프레드 표는 숫자를 가리지 않는다.
'use strict';
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(REPO, 'webtrade.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && d !== undefined ? '  ↳ ' + (typeof d === 'string' ? d : JSON.stringify(d)) : ''}`); };
const a = src.indexOf('  .obox{position:absolute'), b = src.indexOf('  @keyframes ecnSpin');
const css = a >= 0 && b > a ? src.slice(a, b) : '';
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');   // 주석을 뺀 실제 규칙만 본다
ok('원클릭 스타일 구역을 찾았다', !!css);
ok('③ "부드럽게" 설정이 없다 (font-smoothing:antialiased · geometricPrecision)', !/font-smoothing\s*:\s*antialiased/.test(rules) && !/geometricPrecision/.test(rules));
ok('② 글자 크기는 전부 정수 px (소수 font-size 0건)', !/font-size:\d+\.\d+px/.test(rules), (rules.match(/font-size:\d+\.\d+px/g) || []).join(' '));
ok('② 자간도 정수 px', !/letter-spacing:-?\d*\.\d+px/.test(rules), (rules.match(/letter-spacing:[^;}]+/g) || []).join(' '));
const one = (sel) => (rules.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*\\}')) || [''])[0];
ok('④ 위첨자 · 스프레드 표를 transform 으로 밀지 않는다', !/transform/.test(one('.oc-price .bf .fr')) && !/transform/.test(one('.obox .oc-spr')) && /position:relative;top:-4px/.test(one('.oc-price .bf .fr')), [one('.oc-price .bf .fr'), one('.obox .oc-spr')]);

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} webtrade-oneclick-sharp: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!css || !chromium || !exe) { if (css) console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const panel = (id, bid, ask, spr) => `<div class="chart"><div class="obox" id="${id}"><div class="oc-top"><div class="oc-lbl oc-sell">SELL</div><div class="oc-vol"><b class="dn">▼</b><input value="0.10"><b class="up">▲</b></div><div class="oc-lbl oc-buy">BUY</div></div>
    <div class="oc-bot"><div class="oc-price oc-sell"><span class="bf"><span class="sm">${bid[0]}</span><span class="bg">${bid[1]}</span><span class="fr">${bid[2]}</span></span></div><div class="oc-price oc-buy"><span class="bf"><span class="sm">${ask[0]}</span><span class="bg">${ask[1]}</span><span class="fr">${ask[2]}</span></span></div></div><div class="oc-spr">${spr}</div></div></div>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#000;font:12px Tahoma,Arial,sans-serif}.chart{position:relative;width:260px;height:100px}${css}</style></head><body>
    ${panel('p1', ['1.08', '73', '0'], ['1.08', '76', '0'], '0.6')}${panel('p2', ['160.', '38', '2'], ['160.', '39', '2'], '1.0')}${panel('p3', ['104231', '.5', '5'], ['104236', '.7', '5'], '47.7')}${panel('p4', ['1.08', '73', '0'], ['1.08', '76', '0'], '1234.5')}${panel('p5', ['47645', '.1', '8'], ['47692', '.8', '5'], '47.7')}</body></html>`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
    const page = await (await browser.newContext({ viewport: { width: 400, height: 460 }, deviceScaleFactor: 1 })).newPage();
    await page.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), r => r.abort());   // 네트워크 0 (tests/browser-test-isolation.test.js 계약)
    await page.routeWebSocket(/.*/, ws => ws.close());
    await page.setContent(html); await page.waitForTimeout(150);
    const M = await page.evaluate(() => { const out = {}; for (const id of ['p1', 'p2', 'p3', 'p4', 'p5']) { const o = document.getElementById(id), R = (e) => e.getBoundingClientRect(), ob = R(o);
        const texts = [...o.querySelectorAll('.bf span, .oc-spr, .oc-lbl')], s = R(o.querySelector('.oc-spr'));
        let cover = 0; o.querySelectorAll('.bf span').forEach((x) => { const r = R(x), w = Math.min(r.right, s.right) - Math.max(r.left, s.left), h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top); if (w > 0.5 && h > 0.5) cover = Math.max(cover, Math.round(w)); });
        out[id] = { box: [Math.round(ob.width), Math.round(ob.height)],
          halfY: texts.filter((e) => Math.abs((R(e).top % 1 + 1) % 1) > 0.01 || Math.abs((R(e).height % 1 + 1) % 1) > 0.01).map((e) => e.className + '@' + R(e).top.toFixed(2) + '/' + R(e).height.toFixed(2)),
          fonts: texts.map((e) => parseFloat(getComputedStyle(e).fontSize)), tf: texts.filter((e) => getComputedStyle(e).transform !== 'none').length,
          smooth: getComputedStyle(o).webkitFontSmoothing || '', render: getComputedStyle(o).textRendering,
          fit: [...o.querySelectorAll('.oc-price')].map((c) => Math.round(R(c).width - R(c.querySelector('.bf')).width)),
          bg: Math.round(R(o.querySelector('.oc-price.oc-sell .bg')).top - ob.top), sm: Math.round(R(o.querySelector('.oc-price.oc-sell .sm')).bottom - ob.top), bgB: Math.round(R(o.querySelector('.oc-price.oc-sell .bg')).bottom - ob.top),
          spr: [Math.round((s.left + s.width / 2 - ob.left) * 10) / 10, s.top - ob.top, s.height, Math.round(s.width)], cover }; } return out; });
    const all = Object.values(M);
    ok('크기는 그대로 228×78', all.every((p) => p.box[0] === 228 && p.box[1] === 78), all.map((p) => p.box));
    ok('① 모든 글자의 세로 위치·높이가 정수 (반 칸 어긋남 0)', all.every((p) => p.halfY.length === 0), all.map((p) => p.halfY).flat().slice(0, 8));
    ok('② 실제로 적용된 글자 크기가 전부 정수 px', all.every((p) => p.fonts.every((f) => Number.isInteger(f))), M.p1.fonts);
    ok('③ 또렷한 기본 모드 (font-smoothing auto · text-rendering auto)', all.every((p) => (p.smooth === '' || p.smooth === 'auto') && p.render === 'auto'), [M.p1.smooth, M.p1.render]);
    ok('④ 글자 요소에 transform 0', all.every((p) => p.tf === 0), all.map((p) => p.tf));
    ok('자리 그대로: 큰 숫자는 가격 줄 가운데(위 38 · 아래 66) · 앞자리는 큰 숫자와 바닥 근처에서 맞는다', M.p1.bg === 38 && M.p1.bgB === 66 && Math.abs(M.p1.sm - 64) <= 1, [M.p1.bg, M.p1.bgB, M.p1.sm]);
    ok('스프레드 표는 두 가격 사이 가운데 (가로 114 · 위 43 · 높이 17)', all.every((p) => Math.abs(p.spr[0] - 114) <= 0.5 && p.spr[1] === 43 && p.spr[2] === 17), all.map((p) => p.spr));
    ok('스프레드 표가 숫자를 가리지 않는다 (EURUSD 0.6 · USDJPY 1.0 · 비트코인 5자리 47.7)', M.p1.cover === 0 && M.p2.cover === 0 && M.p5.cover === 0, [M.p1.cover, M.p2.cover, M.p5.cover]);
    // 알려진 한계: 가격이 6자리(104231.55)이고 스프레드 표도 넓으면 가운데 공간이 모자라 표가 숫자 끝에 닿는다 — 예전(5px)보다 나빠지지 않게만 지킨다
    ok('6자리 가격 + 넓은 스프레드: 닿는 폭이 예전(5px)보다 크지 않다', M.p3.cover <= 5, M.p3.cover);
    ok('가장 긴 가격(104231.55)도 칸 안에 들어간다 · 넓은 스프레드(1234.5)는 표가 넓어진다(잘리지 않음)', M.p3.fit.every((x) => x >= 0) && M.p4.spr[3] > 30, [M.p3.fit, M.p4.spr]);
  } catch (e) { fail++; console.log('  ❌ 실브라우저 실행 오류  ↳ ' + String(e && e.message || e).slice(0, 300)); }
  if (browser) await browser.close(); done();
})();
