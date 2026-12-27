#!/usr/bin/env node
// About 페이지 계약 — 지구 디자인 (2026-12-27 사장님 "about page 에 들어갈 이미지 시안… 페이지 전부 수정해도 되" → 시안 B 선택).
//
//   ① 첫 화면 오른쪽 = 도는 지구. 밝은 땅 = **지금** 해가 떠 있는 곳 · 연두 띠 = 지금 해가 뜨거나 지는 곳 (해의 위치를 계산 — 아래 하지·춘분·동지 검사).
//      네 도시의 글 = 그 도시의 실제 현재 시각. 낮밤 안내 글은 지구가 실제로 켜졌을 때만 보인다 (포스터에는 낮밤이 없으니까).
//      같은 날 "지구가 너무 커": 지구 지름 = 상자 너비의 57%(PC) · 64%(휴대폰).
//   ② 네 가지 약속 = 글 네 줄 + 납작한 점 그림 **하나** (같은 날 "밑에 들어간 3d 그림 다 지워 … 심플하게 … 간단한 액션그림 하나 넣고"). 줄마다 점들이 모양을 바꾼다.
//      가격 모양 = 실제 EUR/USD 시간봉 (홈과 같은 fx-prices). 못 받으면 적어 둔 실제 종가. 저울은 수평 · 내 돈과 회사 돈은 떨어져 있다 · 한 계좌는 한 덩어리.
//   ③ 지구: 열자마자 받기 시작하고, 3D 가 되는 기기에서는 포스터(낮밤 · 도시 없음)를 먼저 보여 주지 않는다 · 3D 가 안 되거나 못 받으면 포스터 · 움직임 줄이기면 돌지 않는다 · 세로로 밀면 페이지가 내려간다.
//   ④ 지어낸 숫자 · 역사 · 사무실 · 사람 사진 없음.
// 네트워크 0 (봉 자료는 스텁). 두 사람 구역은 tests/about-leadership.test.js, 공용 틀은 tests/site-shell.test.js.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const html = rd('about.html'), globe = rd('assets/about-globe.js'), price = rd('assets/about-dots.js'), fx = rd('fx.html');

const FOUR = [["Real prices.", "You see the same price our engine sees."], ["Fair execution.", "One rule for every client, from a first $5,000 to serious size."], ["Your money stays yours.", "Held separately from the company&rsquo;s."], ["One account.", "FX, stocks and crypto in one clear view."]];
const TEXT = ['<h1>The broker we always wished we had.</h1>', '<p class="hero-sub">One broker for FX, stocks and crypto.</p>', ...FOUR.map(([a, b]) => `<b>${a}</b><span>${b}</span></button>`), 'Trade with a broker<br>on your side.', 'Trading involves significant risk'];
ok('글: 첫 화면 · 네 가지 약속 · 마지막 권유 · 위험 안내', TEXT.every((t) => html.includes(t)), TEXT.filter((t) => !html.includes(t)).join(' | ').slice(0, 200));
const imgs = [...html.matchAll(/<img src="(assets\/about-[a-z]+\.webp)" alt="([^"]*)" width="(\d+)" height="(\d+)"([^>]*)>/g)];
ok('그림 파일은 지구 포스터 하나 (100KB 이하) · 지운 3D 그림 넷이 돌아오지 않았다', imgs.length === 1 && imgs[0][1] === 'assets/about-globe.webp' && fs.statSync(path.join(REPO, imgs[0][1])).size < 100000 && !fs.existsSync(path.join(REPO, 'assets/about-acts.js')) && !/T3\b|WebGL/.test(price) && Buffer.byteLength(price) < 12000);
ok('3D 파일은 우리 저장소에서 · 미리 받는 주소와 실제 쓰는 주소가 같다 (두 번 받지 않음) · 지구 파일에 외부 주소 0', /js\('vendor\/three-lite\.js\?v=\d+'/.test(html) && /near\('globe','assets\/about-globe\.js\?v=\d+'\)/.test(html) && (html.match(/near\('/g) || []).length === 1 && /<script defer src="assets\/about-dots\.js\?v=\d+"><\/script>/.test(html) && !/<script[^>]+(three-lite|about-globe)/.test(html) && !/https?:/.test(globe) && ['vendor/three-lite.js', 'assets/about-globe.js'].every((f) => { const v = html.match(new RegExp(f.replace(/\./g, '\\.') + '\\?v=\\d+', 'g')) || []; return v.length === 2 && v[0] === v[1]; }));
const TV = (f) => (rd(f).match(/three-lite\.js\?v=(\d+)/) || [])[1];
ok('세 페이지(About · IB · 알파펀드)가 같은 번호의 3D 파일을 쓴다', !!TV('about.html') && TV('about.html') === TV('ib.html') && TV('ib.html') === TV('fund.html'));
const feed = '/functions/v1/fx-prices?candles=EURUSD&tf=H1&n=200';
ok('가격 모양: 홈 첫 화면과 같은 시세 주소 · 지어낸 값 없음(Math.random 0) · 못 받을 때 쓸 실제 종가 52개', price.includes(feed) && fx.includes(feed) && !/Math\.random/.test(price + globe) && JSON.parse((price.match(/var REAL=(\[[^\]]*\])/) || [0, '[]'])[1]).length === 52);
ok('도시 4곳 = 시각 표시일 뿐 (사무실 · 지점 · 고객 위치라고 말하지 않는다)', (html.match(/class="ct"/g) || []).length === 4 && !/\b(offices?|branch(es)?|headquarter\w*|founded in|since (19|20)\d\d)\b/i.test(html.replace(/<style>[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<footer[\s\S]*?<\/footer>/g, '')));

function findChromium() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {}
  return null;
}
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium(), done = () => { console.log(`\n${fail ? '🔴' : '🟢'} about-page — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.webp': 'image/webp' };
  const server = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // 봉 200개 스텁: 마지막 종가 1.23456 · 마지막 시각 2027-01-02 → 글은 "Dec 30 – Jan 2"
  const T0 = Date.UTC(2027, 0, 2, 10), CANDLES = Array.from({ length: 200 }, (_, i) => ({ t: T0 - (199 - i) * 36e5, c: i === 199 ? 1.23456 : 1.2 + Math.sin(i / 9) * 0.01 }));
  const open = async (vw, vh, o) => { o = o || {};
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, isMobile: !!o.mob, hasTouch: !!o.mob, reducedMotion: o.calm ? 'reduce' : 'no-preference' }), errs = [], got = [];
    if (o.noGL) await page.addInitScript(() => { delete window.WebGLRenderingContext; });
    if (o.watch) await page.addInitScript(() => { window.POSTER = { n: 0, max: 0 }; (function f() { const i = document.querySelector('#globe img'); if (i) { POSTER.n++; POSTER.max = Math.max(POSTER.max, +getComputedStyle(i).opacity); } requestAnimationFrame(f); })(); });
    page.on('request', (q) => got.push(q.url().split('/').pop())); page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 120)));
    await page.route((u) => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), (r) => r.abort()); await page.routeWebSocket(/.*/, (ws) => ws.close());
    if (o.bars) await page.route(/fx-prices\?candles=EURUSD/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, candles: o.bars }) }));
    if (o.late || o.broken) await page.route(/three-lite\.js/, async (r) => { if (o.broken) return r.abort(); await new Promise((z) => setTimeout(z, o.late)); return r.continue(); });
    await page.goto('http://localhost:' + server.address().port + '/about.html', { waitUntil: 'load' }); return { page, errs, got }; };
  const till = (page, f, a) => page.waitForFunction(f, a, { timeout: 15000 }).then(() => true, () => false);   // 정해진 시간 대신 조건을 기다린다 (느린 CI)
  const live = (page) => till(page, () => window.AboutGlobe && document.getElementById('earth').classList.contains('live'));
  const G = (page) => page.evaluate(() => { const T = (s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); return r.getBoundingClientRect(); }, box = document.getElementById('globe').getBoundingClientRect(), img = document.querySelector('#globe img'), ib = img.getBoundingClientRect(), nav = document.querySelector('header.nav').getBoundingClientRect();
    const txt = ['.earth h1', '.earth .hero-sub', '.earth .nt'].map(T), pad = box.width * 0.17;   // 지구는 상자 너비의 57~64% (양옆은 빈 곳)
    const cts = [...document.querySelectorAll('.ct')].filter((e) => +e.style.opacity > 0.05).map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.tz, e.querySelector('b').textContent, r.left >= 0 && r.right <= innerWidth]; });
    return { live: document.getElementById('earth').classList.contains('live'), frames: window.AboutGlobe ? AboutGlobe.frames : -1, turn: window.AboutGlobe ? AboutGlobe.turn : 0, dots: window.AboutGlobe ? AboutGlobe.dots : 0, size: Math.round(ib.width / box.width * 100), poster: ib.width > 100 && img.naturalWidth > 0 && getComputedStyle(img).opacity === '1', note: getComputedStyle(document.querySelector('.nt')).visibility,
      over: Math.round(Math.max(...txt.map((r) => Math.min(r.right - box.left - pad, r.bottom - box.top, box.bottom - r.top)))), nav: Math.round(txt[0].top - nav.bottom), cut: Math.round(Math.max(txt[2].bottom, 0) - document.getElementById('earth').getBoundingClientRect().bottom), cts, x: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  try {
    for (const [n, vw, vh, mob] of [['PC 1440', 1440, 900], ['PC 1920', 1920, 1080], ['노트북 1100', 1100, 700], ['태블릿 900', 900, 1100], ['휴대폰 390', 390, 844, 1], ['휴대폰 320', 320, 640, 1]]) {
      const t = await open(vw, vh, { mob }); if (mob) await t.page.evaluate(() => document.getElementById('globe').scrollIntoView({ block: 'center' })); await live(t.page);
      const g0 = await G(t.page); await till(t.page, (a) => AboutGlobe.frames > a[0] && AboutGlobe.turn > a[1], [g0.frames, g0.turn]); const g1 = await G(t.page);
      ok(`지구(${n}): 켜지고 스스로 돈다 · 글과 겹치지 않는다 · 메뉴에 가리지 않는다 · 도시 글 안 잘림 · 가로 스크롤 0 · 에러 0`, g1.live && g1.frames > g0.frames && g1.turn > g0.turn && g1.dots > 4000 && g1.size === (mob || vw <= 820 ? 64 : 57) && g1.note === 'visible' && g1.over <= 0 && g1.nav >= 0 && g1.cut <= 0 && g1.cts.length > 0 && g1.cts.every((c) => c[2]) && g1.x <= 0 && t.errs.length === 0, JSON.stringify([g1, t.errs]));
      if (vw === 1440) {
        const want = await t.page.evaluate(() => [...document.querySelectorAll('.ct')].map((e) => { const f = (d) => new Date(Date.now() - d).toLocaleTimeString('en-US', { timeZone: e.dataset.tz, hour: 'numeric', minute: '2-digit' }), s = e.querySelector('b').textContent; return s === f(0) || s === f(60000); }));
        ok('도시 4곳의 글 = 그 도시의 실제 현재 시각', want.length === 4 && want.every(Boolean), JSON.stringify(want));
        const S = await t.page.evaluate(() => [[2026, 5, 21, 12], [2026, 11, 21, 12], [2026, 2, 20, 12], [2026, 5, 21, 0], [2026, 5, 21, 18]].map((a) => AboutGlobe.sun(Date.UTC(...a)).map((x) => Math.round(x * 10) / 10))), near = (a, b, e) => Math.abs(a - b) <= e;
        ok('해의 위치: 하지 위도 +23.4 · 동지 −23.4 · 춘분 0 · 정오(UTC)는 경도 0 · 자정은 180 · 18시는 −90', near(S[0][0], 23.4, .3) && near(S[1][0], -23.4, .3) && near(S[2][0], 0, 1.6) && near(S[0][1], 0, 2) && near(Math.abs(S[3][1]), 180, 2) && near(S[4][1], -90, 2), JSON.stringify(S));
        const b = await t.page.evaluate(() => { const r = document.getElementById('globe').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), r0 = await G(t.page);
        // 혼자 도는 것(초당 0.07)을 "밀어서 돌았다"로 세지 않는다: 누르고 있는 동안에는 멈춰 있어야 하고, 민 만큼(200px = 1.0) 바로 돌아가 있어야 한다. 가운데를 누르면 지구가 받는다(투명해진 포스터가 덮지 않는다)
        const top = await t.page.evaluate((q) => { const e = document.elementFromPoint(q[0], q[1]); return e && e.tagName; }, b), turn = () => t.page.evaluate(() => AboutGlobe.turn);
        await t.page.mouse.move(b[0], b[1]); await t.page.mouse.down(); const d0 = await turn(); await t.page.mouse.move(b[0] + 200, b[1], { steps: 8 }); await till(t.page, (v) => AboutGlobe.turn - v > 0.9, d0); const d1 = await turn(); await t.page.waitForTimeout(400); const d2 = await turn(); await t.page.mouse.up();
        ok('PC: 지구를 누르고 옆으로 밀면 민 만큼 돌아간다 · 잡고 있는 동안은 멈춘다', top === 'CANVAS' && Math.abs(d1 - d0 - 1) < 0.05 && Math.abs(d2 - d1) < 0.001, JSON.stringify([top, d0, d1, d2]));
        const hit = await t.page.evaluate(() => [...document.querySelectorAll('header.nav a')].filter((a) => a.offsetWidth && getComputedStyle(a).visibility === 'visible' && !a.closest('.dd')).filter((a) => { const r = a.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(e && (e === a || a.contains(e))); }).length); ok('지구가 메뉴 링크를 막지 않는다', hit === 0, String(hit));
      }
      if (vw === 390) { const y0 = await t.page.evaluate(() => scrollY), c = await t.page.context().newCDPSession(t.page), p = await t.page.evaluate(() => { const r = document.getElementById('globe').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * .7]; }), touch = (type, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: y == null ? [] : [{ x: p[0], y }] });
        await touch('touchStart', p[1]); for (let i = 1; i <= 10; i++) { await touch('touchMove', p[1] - i * 20); await t.page.waitForTimeout(16); } await touch('touchEnd'); ok('휴대폰: 지구 위에서 세로로 밀면 페이지가 내려간다', await till(t.page, (v) => scrollY - v > 120, y0));
        await t.page.evaluate(() => document.getElementById('globe').scrollIntoView({ block: 'center' })); await t.page.waitForTimeout(200); const q = await t.page.evaluate(() => { const r = document.getElementById('globe').getBoundingClientRect(); return [r.left + r.width * .3, r.top + r.height / 2]; }), side = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y: q[1] }] });
        await side('touchStart', q[0]); const h0 = await t.page.evaluate(() => AboutGlobe.turn); for (let i = 1; i <= 10; i++) { await side('touchMove', q[0] + i * 14); await t.page.waitForTimeout(16); } await till(t.page, (v) => AboutGlobe.turn - v > 0.5, h0); const h1 = await t.page.evaluate(() => AboutGlobe.turn); await side('touchEnd');
        ok('휴대폰: 손가락으로 옆으로 밀면 민 만큼 지구가 돌아간다 (140px = 0.7)', h1 - h0 > 0.5 && h1 - h0 < 0.75, JSON.stringify([h0, h1])); }
      await t.page.close();
    }
    const near = (p) => p.evaluate(() => document.getElementById('dots').scrollIntoView({ block: 'center' })), go = (p, s) => p.evaluate((s) => AboutDots.go(s), s), pos = (p) => p.evaluate(() => AboutDots.pos()), st = (p) => p.evaluate(() => ({ at: AboutDots.at, on: [...document.querySelectorAll('#four button')].map((b) => b.getAttribute('aria-pressed')).join() })), ON = ['true,false,false,false', 'false,true,false,false', 'false,false,true,false', 'false,false,false,true'];
    const span = (a) => [Math.min(...a), Math.max(...a)], CL = CANDLES.slice(-52).map((b) => b.c), shape = (P, cl) => { const lo = Math.min(...cl), hi = Math.max(...cl); return cl.every((c, i) => Math.abs(P[i * 5][1] - (0.42 - 0.86 * (c - lo) / (hi - lo))) < 0.085 && P[i * 5][2] === 'lime'); };   // 물결이 지나가는 만큼(0.07)은 봐준다
    for (const mob of [0, 1]) { const n = mob ? '휴대폰' : 'PC', a = await open(mob ? 390 : 1440, mob ? 844 : 900, { bars: CANDLES, mob }), g = a.page; if (!mob) ok('시세는 그림이 가까워지기 전에는 받지 않는다', !a.got.some((u) => /candles=/.test(u)), a.got.join());
      await near(g); const f0 = await g.evaluate(() => AboutDots.frames); ok(`점 그림(${n}): 화면에 들어오면 스스로 움직인다`, await till(g, (f) => AboutDots.frames > f + 3, f0)); await till(g, () => performance.getEntriesByType('resource').some((e) => /candles=/.test(e.name) && e.responseEnd > 0)); await g.waitForTimeout(150);
      await g.evaluate(() => { AboutDots.hold = true; }); const tall = () => g.evaluate(() => document.documentElement.scrollHeight), h0 = await tall(), press = async (i) => { const b = g.locator('#four button').nth(i); if (mob) await b.tap(); else await b.click(); await go(g, 3); return { P: await pos(g), s: await st(g) }; };
      const r = []; for (let i = 0; i < 4; i++) r.push(await press(i)); ok(`점 그림(${n}): 글을 누르면 그 줄이 켜지고 모양이 바뀐다 · 페이지 높이는 그대로`, r.every((q, i) => q.s.at === i && q.s.on === ON[i]) && h0 === await tall(), JSON.stringify(r.map((q) => q.s)));
      ok(`점 그림(${n}) ① 가격 = 받은 시세의 모양 그대로`, shape(r[0].P, CL)); const beam = r[1].P.filter((q) => q[2] === 'grey' && Math.abs(q[1] - 0.2) < 0.03), L = r[1].P.filter((q) => q[2] === 'lime');
      ok(`점 그림(${n}) ② 저울은 수평 · 작은 돈이 왼쪽에 올라가 있다`, beam.length > 40 && span(beam.map((q) => q[0]))[1] - span(beam.map((q) => q[0]))[0] > 1.6 && L.length > 5 && L.every((q) => q[0] < -0.4 && q[1] < 0.22), JSON.stringify([beam.length, L.length]));
      const mine = r[2].P.filter((q) => q[2] === 'lime'), firm = r[2].P.filter((q) => q[2] !== 'lime'); ok(`점 그림(${n}) ③ 내 돈과 회사 돈은 떨어져 있다`, mine.length > 100 && firm.length > 100 && Math.min(...firm.map((q) => q[0])) - Math.max(...mine.map((q) => q[0])) > 0.15, JSON.stringify([mine.length, firm.length]));
      ok(`점 그림(${n}) ④ 한 계좌 = 한 덩어리`, r[3].P.every((q) => q[2] === 'lime' && Math.hypot(q[0], q[1]) < 0.68));
      const box = await g.locator('#dots').boundingBox(); if (mob) await g.touchscreen.tap(box.x + 50, box.y + 60); else { await g.mouse.move(3, 3); await g.mouse.click(box.x + 50, box.y + 60); } const c1 = (await st(g)).at; if (!mob) await g.mouse.move(3, 3); await go(g, 5.4); const c2 = (await st(g)).at;
      ok(`점 그림(${n}): 그림을 누르면 다음 모양 · 가만두면 저절로 다음 모양 · 에러 0 · 가로 스크롤 0`, c1 === 0 && c2 === 1 && a.errs.length === 0 && await g.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), JSON.stringify([c1, c2, a.errs]));
      if (!mob) { await g.locator('#four button').nth(2).hover(); const v = (await st(g)).at; await go(g, 7); const w = (await st(g)).at; ok('점 그림(PC): 글을 가리키면 바로 바뀌고 가리키는 동안은 넘어가지 않는다', v === 2 && w === 2, JSON.stringify([v, w])); await g.locator('#four button').nth(3).focus(); await g.keyboard.press('Enter'); ok('점 그림: 키보드로도 고를 수 있다', (await st(g)).at === 3);
        await g.evaluate(() => { AboutDots.hold = false; scrollTo(0, 0); }); await g.waitForTimeout(250); const e0 = await g.evaluate(() => AboutDots.frames); await g.waitForTimeout(300); const e1 = await g.evaluate(() => AboutDots.frames); ok('점 그림: 화면 밖이면 멈춘다', e0 === e1, JSON.stringify([e0, e1])); }
      await g.close(); }
    const REAL = JSON.parse(price.match(/var REAL=(\[[^\]]*\])/)[1]); for (const [n, bars] of [['시세가 끊김', null], ['봉이 모자람', CANDLES.slice(-20)]]) { const t = await open(1440, 900, { bars }); await near(t.page); await t.page.waitForTimeout(400); await t.page.evaluate(() => { AboutDots.hold = true; }); await t.page.locator('#four button').nth(0).click(); await go(t.page, 3);
      ok(`점 그림 · ${n}: 적어 둔 실제 종가로 그린다 · 에러 0`, shape(await pos(t.page), REAL) && t.errs.length === 0, t.errs.join()); await t.page.close(); }
    const cp = await open(1440, 900, { calm: 1 }); await live(cp.page); await cp.page.waitForTimeout(300); const s0 = await G(cp.page); await cp.page.waitForTimeout(500); const s1 = await G(cp.page), ink = await cp.page.evaluate(() => document.querySelectorAll('.ink').length);
    await near(cp.page); await cp.page.waitForTimeout(300); const q0 = await cp.page.evaluate(() => AboutDots.frames); await cp.page.waitForTimeout(400); const q1 = await cp.page.evaluate(() => AboutDots.frames); await cp.page.locator('#four button').nth(3).click(); const jump = (await pos(cp.page)).every((q) => Math.hypot(q[0], q[1]) < 0.68);
    ok('움직임 줄이기: 점 그림은 멈춰 있고, 누르면 움직임 없이 바뀐다', q1 === q0 && jump, JSON.stringify([q0, q1, jump]));
    ok('움직임 줄이기: 지구가 돌지 않는다 · 서명은 처음부터 보인다', s1.live && s1.frames - s0.frames <= 1 && s1.turn === s0.turn && ink === 0, JSON.stringify([s0, s1, ink])); await cp.page.close();
    const np = await open(1440, 900, { noGL: 1 }); await till(np.page, () => document.querySelector('#globe img').naturalWidth > 0); await near(np.page); await np.page.waitForTimeout(400); const n1 = await G(np.page);
    ok('3D 가 안 되는 기기: 지구 포스터가 남는다 · 낮밤 안내 글과 도시 시각은 숨는다 · 3D 파일을 받지 않는다 · 에러 0', !n1.live && n1.poster && n1.note === 'hidden' && n1.cts.length === 0 && !np.got.some((u) => /three-lite|about-globe\.js/.test(u)) && np.errs.length === 0, JSON.stringify([n1, np.errs])); await np.page.close();
    // 2026-12-27 사장님 "처음 지구본 아무것도 없는게 나타났다가 현재 지구본이 나와": 낮밤 · 도시가 없는 포스터가 먼저 보이면 안 된다
    for (const [n, vw, mob] of [['PC', 1440, 0], ['휴대폰', 390, 1]]) { const w = await open(vw, 900, { mob, watch: 1, late: 700 }), on = await live(w.page); await till(w.page, () => getComputedStyle(document.querySelector('#globe canvas')).opacity === '1'); const seen = await w.page.evaluate(() => window.POSTER);
      ok(`여는 순간(${n}): 포스터가 한 번도 비치지 않고 진짜 지구가 바로 나타난다 (3D 파일이 늦게 와도)`, on && seen.n > 3 && seen.max === 0, JSON.stringify([on, seen])); await w.page.close(); }
    const bk = await open(1440, 900, { broken: 1 }); ok('3D 파일을 못 받으면: 포스터가 나타난다', await till(bk.page, () => { const i = document.querySelector('#globe img'); return i.naturalWidth > 0 && getComputedStyle(i).opacity === '1'; }) && bk.errs.length === 0, bk.errs.join()); await bk.page.close();
    const cl = await open(1440, 900); await live(cl.page); await cl.page.evaluate(() => { const c = document.querySelector('#globe canvas'); (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext(); }); ok('보는 중에 3D 가 꺼지면: 포스터로 되돌아간다', await till(cl.page, () => !document.getElementById('earth').classList.contains('live') && getComputedStyle(document.querySelector('#globe img')).opacity === '1')); await cl.page.close();
    const sg = await open(390, 844, { mob: 1 }); await sg.page.evaluate(() => document.querySelector('#president .sign').scrollIntoView({ block: 'center' }));
    ok('서명이 화면에 들어오면 써지고 끝까지 보인다 · 누르면 편지가 펼쳐진다', await till(sg.page, () => { const p = [...document.querySelectorAll('#president path[stroke-width]')]; return p.length >= 6 && p.every((e) => getComputedStyle(e).opacity === '1' && parseFloat(getComputedStyle(e).strokeDashoffset) === 0); }) && await sg.page.evaluate(() => { const d = document.querySelector('#president details'); d.querySelector('summary').click(); return d.open && d.querySelector('.bio').getBoundingClientRect().height > 100 && document.documentElement.scrollWidth <= document.documentElement.clientWidth; })); await sg.page.close();
  } catch (e) { ok('실브라우저 측정', false, String(e.message).slice(0, 220)); }
  await browser.close(); server.close(); done();
})();
