#!/usr/bin/env node
// About 페이지 계약 — 지구 디자인 (2026-12-27 사장님 "about page 에 들어갈 이미지 시안… 페이지 전부 수정해도 되" → 시안 B 선택).
//
//   ① 첫 화면 오른쪽 = 도는 지구. 밝은 땅 = **지금** 해가 떠 있는 곳 · 연두 띠 = 지금 해가 뜨거나 지는 곳 (해의 위치를 계산 — 아래 하지·춘분·동지 검사).
//      네 도시의 글 = 그 도시의 실제 현재 시각. 낮밤 안내 글은 지구가 실제로 켜졌을 때만 보인다 (포스터에는 낮밤이 없으니까).
//   ② 네 가지 약속: 가격 · 체결 · 내 돈 · 한 계좌. 첫 그림 = 실제 EUR/USD 시간봉 64개 (홈과 같은 fx-prices). 못 받으면 포스터와 **그 날짜**가 남는다.
//   ③ 두 그림 모두: 페이지가 다 뜬 뒤 · 화면 가까이 왔을 때만 받는다 · 3D 가 안 되면 포스터 · 움직임 줄이기면 돌지 않는다 · 세로로 밀면 페이지가 내려간다.
//   ④ 지어낸 숫자 · 역사 · 사무실 · 사람 사진 없음.
// 네트워크 0 (봉 자료는 스텁). 두 사람 구역은 tests/about-leadership.test.js, 공용 틀은 tests/site-shell.test.js.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const html = rd('about.html'), globe = rd('assets/about-globe.js'), price = rd('assets/about-price.js'), fx = rd('fx.html');

const TEXT = ['<h1>The broker we always wished we had.</h1>', 'Alpexa-FX is a multi&#8209;asset broker built on three convictions: prices should be real, execution should be fair, and your money should be kept separate and safe.',
  '<h2>Prices should be real.</h2><p>You see the same price our engine sees. This shape is the real EUR/USD price, hour by hour.</p>',
  '<h2>Execution should be fair.</h2><p>Every fill is priced by the server from live market data &mdash; the same rule for every client, from a first $5,000 deposit to serious size.</p>',
  '<h2>Your money stays yours.</h2><p>Your funds are held separately from the company&rsquo;s &mdash; because your money is yours, full stop.</p>',
  '<h2>One account for all of it.</h2><p>FX, stocks and crypto on one account, one platform, one clear view.</p>', 'Trade with a broker<br>on your side.', 'Trading involves significant risk'];
ok('글: 첫 화면 · 네 가지 약속 · 마지막 권유 · 위험 안내', TEXT.every((t) => html.includes(t)), TEXT.filter((t) => !html.includes(t)).join(' | ').slice(0, 200));
const imgs = [...html.matchAll(/<img src="(assets\/about-[a-z]+\.webp)" alt="([^"]*)" width="(\d+)" height="(\d+)"([^>]*)>/g)];
ok('그림 5장: 파일 있음 · 크기 적힘 · 첫 화면 밖 4장은 설명 글 있음 + 늦게 받기 · 합계 300KB 이하', imgs.length === 5 && imgs.every((m) => fs.existsSync(path.join(REPO, m[1]))) && imgs.slice(1).every((m) => m[2].length > 15 && /loading="lazy"/.test(m[5])) && imgs.reduce((s, m) => s + fs.statSync(path.join(REPO, m[1])).size, 0) < 300000, JSON.stringify(imgs.map((m) => m.slice(1, 5))));
ok('3D 파일은 우리 저장소에서 · 페이지가 다 뜬 뒤에만 · 지구 파일에 외부 주소 0', /js\('vendor\/three-lite\.js\?v=\d+'/.test(html) && /near\('globe','assets\/about-globe\.js\?v=\d+'\)/.test(html) && /near\('px','assets\/about-price\.js\?v=\d+'\)/.test(html) && !/<script[^>]+(three-lite|about-globe|about-price)/.test(html) && !/https?:/.test(globe));
const TV = (f) => (rd(f).match(/three-lite\.js\?v=(\d+)/) || [])[1];
ok('세 페이지(About · IB · 알파펀드)가 같은 번호의 3D 파일을 쓴다', !!TV('about.html') && TV('about.html') === TV('ib.html') && TV('ib.html') === TV('fund.html'));
const feed = '/functions/v1/fx-prices?candles=EURUSD&tf=H1&n=200';
ok('가격 그림: 홈 첫 화면과 같은 시세 주소 · 지어낸 값 없음(Math.random 0) · 포스터의 날짜가 적혀 있다', price.includes(feed) && fx.includes(feed) && !/Math\.random/.test(price + globe) && /<figcaption id="pxCap">EUR\/USD \d\.\d{5} &middot; [A-Z][a-z]{2} \d+ &ndash; [^<]*\d+, hourly<\/figcaption>/.test(html));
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
    page.on('request', (q) => got.push(q.url().split('/').pop())); page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 120)));
    await page.route((u) => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), (r) => r.abort()); await page.routeWebSocket(/.*/, (ws) => ws.close());
    if (o.bars) await page.route(/fx-prices\?candles=EURUSD/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, candles: o.bars }) }));
    await page.goto('http://localhost:' + server.address().port + '/about.html', { waitUntil: 'load' }); return { page, errs, got }; };
  const till = (page, f, a) => page.waitForFunction(f, a, { timeout: 15000 }).then(() => true, () => false);   // 정해진 시간 대신 조건을 기다린다 (느린 CI)
  const live = (page) => till(page, () => window.AboutGlobe && document.getElementById('earth').classList.contains('live'));
  const G = (page) => page.evaluate(() => { const T = (s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); return r.getBoundingClientRect(); }, box = document.getElementById('globe').getBoundingClientRect(), img = document.querySelector('#globe img'), ib = img.getBoundingClientRect(), nav = document.querySelector('header.nav').getBoundingClientRect();
    const txt = ['.earth h1', '.earth .hero-sub', '.earth .nt'].map(T), pad = box.width * 0.125;   // 지구는 상자 너비의 75% (양옆 12.5% 는 빈 곳)
    const cts = [...document.querySelectorAll('.ct')].filter((e) => +e.style.opacity > 0.05).map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.tz, e.querySelector('b').textContent, r.left >= 0 && r.right <= innerWidth]; });
    return { live: document.getElementById('earth').classList.contains('live'), frames: window.AboutGlobe ? AboutGlobe.frames : -1, turn: window.AboutGlobe ? AboutGlobe.turn : 0, dots: window.AboutGlobe ? AboutGlobe.dots : 0, poster: ib.width > 100 && img.naturalWidth > 0 && getComputedStyle(img).opacity === '1', note: getComputedStyle(document.querySelector('.nt')).visibility,
      over: Math.round(Math.max(...txt.map((r) => Math.min(r.right - box.left - pad, r.bottom - box.top, box.bottom - r.top)))), nav: Math.round(txt[0].top - nav.bottom), cut: Math.round(Math.max(txt[2].bottom, 0) - document.getElementById('earth').getBoundingClientRect().bottom), cts, x: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  try {
    for (const [n, vw, vh, mob] of [['PC 1440', 1440, 900], ['PC 1920', 1920, 1080], ['노트북 1100', 1100, 700], ['태블릿 900', 900, 1100], ['휴대폰 390', 390, 844, 1], ['휴대폰 320', 320, 640, 1]]) {
      const t = await open(vw, vh, { mob }); if (mob) await t.page.evaluate(() => document.getElementById('globe').scrollIntoView({ block: 'center' })); await live(t.page);
      const g0 = await G(t.page); await till(t.page, (a) => AboutGlobe.frames > a[0] && AboutGlobe.turn > a[1], [g0.frames, g0.turn]); const g1 = await G(t.page);
      ok(`지구(${n}): 켜지고 스스로 돈다 · 글과 겹치지 않는다 · 메뉴에 가리지 않는다 · 도시 글 안 잘림 · 가로 스크롤 0 · 에러 0`, g1.live && g1.frames > g0.frames && g1.turn > g0.turn && g1.dots > 4000 && g1.note === 'visible' && g1.over <= 0 && g1.nav >= 0 && g1.cut <= 0 && g1.cts.length > 0 && g1.cts.every((c) => c[2]) && g1.x <= 0 && t.errs.length === 0, JSON.stringify([g1, t.errs]));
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
    const near = (p) => p.evaluate(() => document.getElementById('px').scrollIntoView({ block: 'center' })), P = (p) => p.evaluate(() => { const c = document.querySelector('#pxPic canvas'), i = document.querySelector('#pxPic img'), r = i.getBoundingClientRect(), q = c && c.getBoundingClientRect(); let lime = 0; if (c) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200 && d[k + 1] > 180 && d[k + 2] < 120) lime++; } return { cap: document.getElementById('pxCap').textContent, canvas: !!c, lime, same: !!q && Math.abs(q.width - r.width) < 1 && Math.abs(q.height - r.height) < 2, poster: getComputedStyle(i).visibility === 'visible' && i.naturalWidth > 0 }; });
    const a = await open(1440, 900, { bars: CANDLES }); ok('가격 그림은 가까이 가기 전에는 받지 않는다', !a.got.some((u) => /about-price\.js|candles=/.test(u)), a.got.join()); await near(a.page); await till(a.page, () => document.querySelector('#pxPic canvas')); const p1 = await P(a.page);
    ok('가격 그림: 받은 봉으로 새로 그린다 · 글 = 마지막 종가와 실제 날짜 · 포스터와 같은 자리 · 에러 0', p1.canvas && p1.lime > 500 && p1.same && !p1.poster && p1.cap === 'EUR/USD 1.23456 \u00b7 Dec 30 \u2013 Jan 2, hourly' && a.errs.length === 0, JSON.stringify([p1, a.errs])); await a.page.close();
    for (const [n, bars] of [['시세가 끊김', null], ['봉이 모자람', CANDLES.slice(-20)]]) { const t = await open(1440, 900, { bars }); await near(t.page); await till(t.page, () => window.AboutPrice && document.querySelector('#pxPic img').naturalWidth > 0); await t.page.waitForTimeout(400); const q = await P(t.page);
      ok(`가격 그림 · ${n}: 포스터와 그 날짜가 그대로 · 에러 0`, !q.canvas && q.poster && /^EUR\/USD 1\.07290 \u00b7 Dec 22 \u2013 25, hourly$/.test(q.cap) && t.errs.length === 0, JSON.stringify([q, t.errs])); await t.page.close(); }
    const cp = await open(1440, 900, { calm: 1 }); await live(cp.page); await cp.page.waitForTimeout(300); const s0 = await G(cp.page); await cp.page.waitForTimeout(500); const s1 = await G(cp.page), ink = await cp.page.evaluate(() => document.querySelectorAll('.ink').length);
    ok('움직임 줄이기: 지구가 돌지 않는다 · 서명은 처음부터 보인다', s1.live && s1.frames - s0.frames <= 1 && s1.turn === s0.turn && ink === 0, JSON.stringify([s0, s1, ink])); await cp.page.close();
    const np = await open(1440, 900, { noGL: 1 }); await till(np.page, () => document.querySelector('#globe img').naturalWidth > 0); await near(np.page); await np.page.waitForTimeout(400); const n1 = await G(np.page);
    ok('3D 가 안 되는 기기: 지구 포스터가 남는다 · 낮밤 안내 글과 도시 시각은 숨는다 · 3D 파일을 받지 않는다 · 에러 0', !n1.live && n1.poster && n1.note === 'hidden' && n1.cts.length === 0 && !np.got.some((u) => /three-lite|about-(globe|price)\.js/.test(u)) && np.errs.length === 0, JSON.stringify([n1, np.errs])); await np.page.close();
    const sg = await open(390, 844, { mob: 1 }); await sg.page.evaluate(() => document.querySelector('#president .sign').scrollIntoView({ block: 'center' }));
    ok('서명이 화면에 들어오면 써지고 끝까지 보인다 · 누르면 편지가 펼쳐진다', await till(sg.page, () => { const p = [...document.querySelectorAll('#president path[stroke-width]')]; return p.length >= 6 && p.every((e) => getComputedStyle(e).opacity === '1' && parseFloat(getComputedStyle(e).strokeDashoffset) === 0); }) && await sg.page.evaluate(() => { const d = document.querySelector('#president details'); d.querySelector('summary').click(); return d.open && d.querySelector('.bio').getBoundingClientRect().height > 100 && document.documentElement.scrollWidth <= document.documentElement.clientWidth; })); await sg.page.close();
  } catch (e) { ok('실브라우저 측정', false, String(e.message).slice(0, 220)); }
  await browser.close(); server.close(); done();
})();
