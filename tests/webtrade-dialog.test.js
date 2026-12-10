#!/usr/bin/env node
// 웹트레이더 확인·알림 창 = 웹사이트 컨셉 + 버튼 A (2026-12-07 사장님 시안 승인 "A안으로 실행해" → "버튼에 색깔을 빼").
//
// 사장님 말: (브라우저 기본 창 "alpexa-fx.com says … OK / Cancel" 캡처) "이거 디자인 스킨 바꿔줘" → MT5 창 문법 시안은
//   "디자인이 맘에 안 들어 · 우리 웹사이트 컨셉 느낌으로 다시" → 밑줄 링크 시안은 "버튼 형식으로 다시" → 버튼 A.
// 계약:
//   · 디자인: 검정(#0a0a0b) 바탕 · 가는 선 테두리 · Inter 가는 큰 글씨 · 라임 점 하나 · 각진 모서리
//             · 버튼은 채운 색 없이 **흰 테두리만** — 실행·취소 둘 다 같은 흰 선 (사장님 "버튼 테두리에 색깔 넣지 말고 그냥 흰색으로") · 같은 크기 · 왼쪽이 실행.
//   · 범위: 터미널의 브라우저 기본 확인 창 2곳(전체 청산 · 로그아웃)과 알림 창 전부.
//           펀드 투자/회수(PammTab — 돈을 입력하는 곳)와 차트 글자 입력은 이번 범위 밖 → 기본 창 그대로.
//   · 동작은 기본 창과 같다: 실행 버튼에 초점 · Enter = 실행 · Esc/바깥 누르기/Cancel = 취소 · 한 번에 하나(나머지는 줄 선다).
//   · 서버가 준 글자(거절 이유 등)는 글자로만 넣는다 (태그 실행 0).
//   · 주문·청산 흐름은 그대로 — 전체 청산은 확인을 받은 뒤에만 시작한다.
'use strict';
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(REPO, 'webtrade.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const count = (re, s) => ((s || src).match(re) || []).length;

// ── 1) 정적: 기본 창이 남은 곳 = 범위 밖 두 곳뿐 ──
const pamm = (src.match(/function PammTab\(\{ acct \}\)\{[\s\S]*?\n\}\n/) || [''])[0];
const rest = src.replace(pamm, '');
ok('PammTab 을 찾았다 (범위 밖 구역)', pamm.length > 500);
ok('기본 알림 창(alert)은 PammTab 밖에 없다 (새 창이 없을 때 내려가는 한 줄만)', count(/\balert\(/g, rest) === 1 && /window\.alert\(title\+/.test(rest), count(/\balert\(/g, rest));
ok('기본 확인 창(confirm)은 PammTab 밖에 없다 — 로그아웃이 새 창을 쓴다 (전체 청산은 2026-12-07 부터 확인 없이 바로)', count(/\bconfirm\(/g, rest) === 1 && /uiConfirm\(\{[^}]*title:\s*t\('Log out of WebTrade\?'\)/.test(src), count(/\bconfirm\(/g, rest));
ok('PammTab: 투자(Join/Add) 금액은 새 금액 창(2026-12-10 — tests/webtrade-fund-amount.test.js) · 회수(Redeem)와 차트 글자 입력은 아직 기본 창', count(/\bprompt\(/g, pamm) === 1 && count(/\balert\(/g, pamm) === 2 && /window\.wtAmount\(/.test(pamm) && /window\.prompt\('Text label:'\)/.test(src));
ok('전체 청산은 확인 창을 띄우지 않는다 (2026-12-07 사장님 "컨펌하는 창 없애자") — 확인 창은 로그아웃에만 남는다', !/const go=await uiConfirm\(/.test(src) && /caBusy\.current=true; setClosingAll\(true\);/.test(src) && /wtLogout[\s\S]{0,400}uiConfirm\(/.test(src));
ok('주문 거절 흐름 그대로: 장 마감이면 서버를 부르기 전에 막고 소리 → 알림', count(/if\(!marketOpen\((symbol|p\.symbol)\)\)\{ playSnd\(sndError\); uiAlert\(t\('Market closed'\), null, t\('Order'\)\); return; \}/g) >= 4);
ok('새 창이 없으면(스크립트 누락) 기본 창으로 내려간다 — 확인 없이 실행되는 일은 없다', /window\.wtDialog \? window\.wtDialog\(/.test(src) && /Promise\.resolve\(window\.confirm\(/.test(src));
ok('Inter 글꼴을 화면 그리기를 막지 않게 불러온다', /fonts\.googleapis\.com\/css2\?family=Inter[^"]*"[^>]*media="print" onload="this\.media='all'"/.test(src));
ok('번역: Cancel · OK (한 · 일 · 중)', count(/Cancel:'[^']+'/g) >= 3 && count(/OK:'[^']+'/g) >= 3);

// ── 2) 실브라우저: 실제 스타일·스크립트를 그대로 꺼내 실행 ──
function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} webtrade-dialog: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); };
const ca = src.indexOf('/* ══ WT-DIALOG'), cb = src.indexOf('/* ══ /WT-DIALOG ══ */');
const js = (src.match(/<script id="wtDialogJs">([\s\S]*?)<\/script>/) || [])[1] || '';
ok('창의 스타일 블록과 스크립트가 있다 (JSX 가 아닌 일반 스크립트 — Babel 보다 먼저 준비된다)', ca > 0 && cb > ca && js.length > 400 && src.indexOf('<script id="wtDialogJs">') < src.indexOf('<script type="text/babel"'));
if (!(ca > 0 && cb > ca && js)) done();
else if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#000;font:12px Tahoma,Arial,sans-serif;height:1400px}${src.slice(ca, cb)}</style></head><body><button id="opener">open</button><script>${js}</script></body></html>`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
    const mk = async (w, h) => { const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
      await page.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), r => r.abort());   // 네트워크 0 (tests/browser-test-isolation.test.js 계약)
      await page.routeWebSocket(/.*/, ws => ws.close());
      await page.setContent(html); return page; };
    const page = await mk(1280, 800);
    const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
    const start = (opt) => page.evaluate((o) => { window.__r = 'pending'; document.getElementById('opener').focus(); (o.kind === 'alert' ? window.wtAlert(o.title, o.text, o.eyebrow) : window.wtConfirm(o)).then((v) => { window.__r = v; }); }, opt);
    const R = () => page.evaluate(() => window.__r);
    const CONF = { eyebrow: 'Close All', title: 'Close 2 positions at market?', text: 'Each position closes at the current market price. This cannot be undone.', ok: 'Close 2 positions', cancel: 'Cancel' };
    await start(CONF); await page.waitForTimeout(80);
    const m = await page.evaluate(() => { const q = (s) => document.querySelector(s), cs = (e) => getComputedStyle(e), R = (e) => e.getBoundingClientRect();
      const d = q('.wtd'), ov = q('.wtd-ov'), h = q('.wtd-h'), p = q('.wtd-p'), eb = q('.wtd-eb'), b = [...document.querySelectorAll('.wtd-btn')];
      return { role: d.getAttribute('role'), modal: d.getAttribute('aria-modal'), labelled: d.getAttribute('aria-labelledby') === h.id, bg: cs(d).backgroundColor, border: cs(d).borderTopWidth + ' ' + cs(d).borderTopColor, radius: cs(d).borderRadius,
        font: cs(d).fontFamily.split(',')[0].replace(/['"]/g, ''), h: [h.textContent, cs(h).fontWeight, parseFloat(cs(h).fontSize), cs(h).color], p: [p.textContent.slice(0, 30), cs(p).color], eb: [eb.textContent, getComputedStyle(eb, '::before').backgroundColor],
        btn: b.map((x) => [x.textContent, cs(x).backgroundColor, cs(x).color, cs(x).borderTopColor, cs(x).borderRadius, Math.round(R(x).width), Math.round(R(x).height), Math.round(R(x).left)]),
        ov: [cs(ov).position, cs(ov).backgroundColor, R(ov).width, R(ov).height], centre: [Math.round(R(d).left + R(d).width / 2), Math.round(R(d).top + R(d).height / 2)], w: Math.round(R(d).width), focus: document.activeElement === b[0], scrollW: document.documentElement.scrollWidth }; });
    ok('창: 대화 상자 역할 · 제목과 연결 · 화면 가운데 · 뒤를 어둡게 덮는다', m.role === 'dialog' && m.modal === 'true' && m.labelled && m.ov[0] === 'fixed' && m.ov[2] === 1280 && m.ov[3] === 800 && Math.abs(m.centre[0] - 640) <= 1 && Math.abs(m.centre[1] - 400) <= 1, m);
    ok('디자인: 검정 바탕 · 가는 선 테두리 · 각진 모서리 · Inter · 폭 460', m.bg === 'rgb(10, 10, 11)' && /^1px rgba\(255, 255, 255, 0\.16\)$/.test(m.border) && m.radius === '0px' && m.font === 'Inter' && m.w === 460, [m.bg, m.border, m.radius, m.font, m.w]);
    ok('글씨: 제목 34px 가는 굵기(300) 흰색 · 설명 회색 · 라임 점', m.h[0] === CONF.title && m.h[1] === '300' && m.h[2] === 34 && m.h[3] === 'rgb(255, 255, 255)' && m.p[1] === 'rgb(139, 139, 143)' && m.eb[0] === 'Close All' && m.eb[1] === 'rgb(205, 241, 56)', [m.h, m.p, m.eb]);
    ok('버튼: 채운 색 없음 · 실행·취소 둘 다 흰 테두리 · 흰 글씨 — 같은 크기 · 각진 모서리 · 왼쪽이 실행', m.btn.length === 2 && m.btn[0][0] === 'Close 2 positions' && m.btn[0][1] === 'rgba(0, 0, 0, 0)' && m.btn[0][2] === 'rgb(255, 255, 255)' && m.btn[0][3] === 'rgb(255, 255, 255)' && m.btn[1][0] === 'Cancel' && m.btn[1][1] === 'rgba(0, 0, 0, 0)' && m.btn[1][2] === 'rgb(255, 255, 255)' && m.btn[1][3] === 'rgb(255, 255, 255)' && m.btn[0][4] === '0px' && m.btn[1][4] === '0px' && Math.abs(m.btn[0][5] - m.btn[1][5]) <= 1 && m.btn[0][6] === 48 && m.btn[0][7] < m.btn[1][7], m.btn);
    ok('열리면 실행 버튼에 초점 · 가로 넘침 없음', m.focus && m.scrollW <= 1280, [m.focus, m.scrollW]);
    // 2026-12-07 사장님 "2줄 말고 한 줄로 · 취소 버튼처럼": 초점이 있어도 실행 버튼에 바깥 선(두 번째 줄)이 없다 — 테두리는 두 버튼이 똑같다
    const one = await page.evaluate(() => [...document.querySelectorAll('.wtd-btn')].map((b) => { const c = getComputedStyle(b); return [c.outlineStyle, c.borderTopWidth, c.borderTopColor, c.boxShadow]; }));
    ok('실행 버튼 = 취소 버튼과 같은 한 줄 테두리 (초점 바깥 선 없음 · 그림자 없음)', one.length === 2 && one.every((x) => x[0] === 'none' && x[1] === '1px' && x[2] === 'rgb(255, 255, 255)' && x[3] === 'none') && JSON.stringify(one[0]) === JSON.stringify(one[1]), one);
    const bgs = await page.evaluate(() => [...document.querySelectorAll('.wtd-btn')].map((b) => getComputedStyle(b).backgroundColor));
    ok('열렸을 때 두 버튼 바탕도 똑같다 (초점이 있어도 실행 버튼만 밝아지지 않는다)', bgs[0] === 'rgba(0, 0, 0, 0)' && bgs[1] === bgs[0], bgs);
    ok('소스: 초점 바깥 선을 다시 넣지 않는다', /\.wtd-btn:focus,\.wtd-btn:focus-visible\{outline:none\}/.test(src) && !/\.wtd-btn:focus-visible\{outline:1px/.test(src));
    await page.keyboard.press('Enter'); await page.waitForTimeout(60);
    ok('Enter = 실행(true) · 창이 닫히고 초점이 원래 자리로', (await R()) === true && await page.evaluate(() => !document.querySelector('.wtd-ov') && document.activeElement === document.getElementById('opener')));
    await start(CONF); await page.waitForTimeout(60); await page.keyboard.press('Escape'); await page.waitForTimeout(60);
    ok('Esc = 취소(false)', (await R()) === false && await page.evaluate(() => !document.querySelector('.wtd-ov')));
    await start(CONF); await page.waitForTimeout(60); await page.click('.wtd-btn.sec'); await page.waitForTimeout(60);
    ok('Cancel 버튼 = 취소(false)', (await R()) === false);
    await start(CONF); await page.waitForTimeout(60); await page.mouse.click(30, 30); await page.waitForTimeout(60);
    ok('창 바깥을 누르면 취소(false) · 창 안을 누르면 닫히지 않는다', (await R()) === false);
    await start(CONF); await page.waitForTimeout(60); await page.click('.wtd-h'); await page.waitForTimeout(60);
    ok('창 안(제목)을 눌러도 그대로 열려 있다', (await R()) === 'pending' && await page.evaluate(() => !!document.querySelector('.wtd-ov')));
    await page.keyboard.press('Tab'); const f1 = await page.evaluate(() => document.activeElement.textContent); await page.keyboard.press('Tab'); const f2 = await page.evaluate(() => document.activeElement.textContent);
    await page.keyboard.press('Tab'); const f3 = await page.evaluate(() => document.activeElement.textContent);
    const BT = ['Close 2 positions', 'Cancel'];
    ok('Tab 초점은 두 버튼 사이에서만 돈다 (뒤 화면으로 안 나감)', BT.includes(f1) && BT.includes(f2) && f1 !== f2 && f3 === f1, [f1, f2, f3]);
    await page.evaluate(() => { window.__keys = 0; document.addEventListener('keydown', () => { window.__keys++; }); }); await page.keyboard.press('F9'); await page.keyboard.press('a');
    ok('창이 떠 있는 동안 키 입력이 뒤 화면(터미널 단축키)으로 새지 않는다', await page.evaluate(() => window.__keys) === 0);
    await page.click('.wtd-btn.pri'); await page.waitForTimeout(60);
    ok('실행 버튼 = true', (await R()) === true);
    // 알림 창
    await page.mouse.move(5, 5);   // 버튼 위에 올려 둔 마우스를 치운다 (올림 색이 아니라 기본 색을 잰다)
    await start({ kind: 'alert', title: 'Order rejected', text: 'margin <img src=x onerror="window.__x=1">\nline two', eyebrow: 'Order' }); await page.waitForTimeout(80);
    const a = await page.evaluate(() => { const d = document.querySelector('.wtd'), b = [...document.querySelectorAll('.wtd-btn')], p = document.querySelector('.wtd-p');
      return { role: d.getAttribute('role'), n: b.length, t: b[0].textContent, bg: getComputedStyle(b[0]).backgroundColor, img: d.querySelectorAll('img').length, x: window.__x || 0, text: p.textContent, ws: getComputedStyle(p).whiteSpace, w: Math.round(b[0].getBoundingClientRect().width) }; });
    ok('알림 창: 버튼 하나(OK · 채운 색 없음) · 역할 alertdialog', a.role === 'alertdialog' && a.n === 1 && a.t === 'OK' && a.bg === 'rgba(0, 0, 0, 0)' && a.w >= 140 && a.w < 300, a);
    ok('서버가 준 글자는 글자로만 (태그 실행 0) · 줄바꿈은 살린다', a.img === 0 && a.x === 0 && /<img src=x/.test(a.text) && a.ws === 'pre-line', a);
    await page.keyboard.press('Enter'); await page.waitForTimeout(60);
    // 줄 서기
    await page.evaluate(() => { window.__q = []; window.wtAlert('First').then(() => window.__q.push(1)); window.wtAlert('Second').then(() => window.__q.push(2)); }); await page.waitForTimeout(60);
    const q1 = await page.evaluate(() => [document.querySelectorAll('.wtd-ov').length, document.querySelector('.wtd-h').textContent]);
    await page.keyboard.press('Enter'); await page.waitForTimeout(60);
    const q2 = await page.evaluate(() => [document.querySelectorAll('.wtd-ov').length, document.querySelector('.wtd-h').textContent]);
    await page.keyboard.press('Enter'); await page.waitForTimeout(60);
    ok('한 번에 하나: 두 번째 창은 첫 번째가 닫힌 뒤에 뜬다', q1[0] === 1 && q1[1] === 'First' && q2[0] === 1 && q2[1] === 'Second' && JSON.stringify(await page.evaluate(() => window.__q)) === '[1,2]' && await page.evaluate(() => !document.querySelector('.wtd-ov')), [q1, q2]);
    ok('화면 오류 0', errs.length === 0, errs);
    // 폰 폭
    const ph = await mk(390, 760);
    await ph.evaluate((o) => { window.wtConfirm(o); }, Object.assign({}, CONF, { title: 'Order filled, but SL/TP was rejected' })); await ph.waitForTimeout(80);
    const pm = await ph.evaluate(() => { const R = (e) => e.getBoundingClientRect(), d = document.querySelector('.wtd'), b = [...document.querySelectorAll('.wtd-btn')], h = document.querySelector('.wtd-h');
      return { l: R(d).left, r: R(d).right, t: R(d).top, bot: R(d).bottom, sw: document.documentElement.scrollWidth, bl: b.map((x) => [Math.round(R(x).left), Math.round(R(x).right), x.scrollWidth <= x.clientWidth + 1]), hOver: h.scrollWidth <= h.clientWidth + 1 }; });
    ok('폰(390px): 창·버튼이 화면 안 · 긴 제목도 넘치지 않음 · 버튼 글자 안 잘림', pm.l >= 8 && pm.r <= 382 && pm.t >= 0 && pm.bot <= 760 && pm.sw <= 390 && pm.bl.every((x) => x[0] >= pm.l && x[1] <= pm.r && x[2]) && pm.hOver, pm);
  } catch (e) { fail++; console.log('  ❌ 실브라우저 실행 오류  ↳ ' + String(e && e.message || e).slice(0, 300)); }
  if (browser) await browser.close();
  done();
})();
