#!/usr/bin/env node
// Support 페이지 맨 위의 점 물음표 — 2026-12-27 사장님: 네모 블록 물음표 "이거 좀 이상해" → "지금 웹싸이트 컨셉에 맞춰줘" → 시안 → "물음표 이대로 진행해".
//   ① 누르거나 검색에 답이 있으면 연두색 체크가 되고, 답이 없거나 검색을 지우면 물음표로 돌아온다. 물음표일 때 연두색은 아래 공에만 있다
//   ② 주제 6묶음에는 그림이 없다 (사장님 결정)
//   ③ 휴대폰: 찾는 중에는 그림이 작아지고, 글을 읽는 중에는 비켜서 결과와 글이 먼저 보인다
//   ④ 3D 엔진 · 포스터 없음 (3D 가 안 되는 기기에서도 똑같이 나온다) · 움직임 줄이기 = 정지 그림 · 화면 밖은 멈춘다
// 네트워크 0. 글과 검색 · 열기 동작은 tests/support-page.test.js 가 본다.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), REPO = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const html = rd('support.html'), js = rd('assets/support-ask.js');
ok('그림은 맨 위 물음표 하나 · 주제 묶음에는 그림이 없다', (html.match(/class="pic3"/g) || []).length === 1 && /<div class="pic3" aria-hidden="true"><\/div>\s*<\/section>/.test(html) && !/<img|<canvas/.test((html.match(/<div class="hc-grid"[\s\S]*?<div class="hc-none"/) || ['<img'])[0]));
ok('가볍다: 3D 엔진 없음 · 10KB 아래 · 페이지를 막지 않는다(defer) · 옛 블록 물음표 파일은 없다', /<script defer src="assets\/support-ask\.js\?v=\d+"><\/script>/.test(html) && !/three-lite/.test(html) && !/T3\b|WebGL/.test(js) && Buffer.byteLength(js) < 10240 && !['assets/support-acts.js', 'assets/support-ask.webp'].some((f) => fs.existsSync(path.join(REPO, f))));
ok('그림은 서버를 부르지 않고 시세를 흉내 내지 않는다', !/fetch\(|https?:|supabase|\bUSD\b/.test(js));
const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers'; let exe = null, chromium = null;
try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (!exe && fs.existsSync(p)) exe = p; } } catch (_) {}
try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} support-ask — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
  const server = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (vw, vh, o) => { o = o || {}; const page = await browser.newPage({ viewport: { width: vw, height: vh }, isMobile: !!o.mob, hasTouch: !!o.mob, reducedMotion: o.calm ? 'reduce' : 'no-preference' }), errs = [], got = [];
    if (o.noGL) await page.addInitScript(() => { delete window.WebGLRenderingContext; });
    page.on('request', (q) => got.push(q.url())); page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 120)));
    await page.route((u) => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), (r) => r.abort()); await page.routeWebSocket(/.*/, (ws) => ws.close());
    await page.goto('http://localhost:' + server.address().port + '/support.html' + (o.hash || ''), { waitUntil: 'load' }); return { page, errs, got }; };
  const till = (p, f, a) => p.waitForFunction(f, a, { timeout: 15000 }).then(() => true, () => false), up = (p) => till(p, () => window.SupAsk && SupAsk.frames > 0), go = (p, s) => p.evaluate((s) => SupAsk.go(s), s);
  const mix = (p) => p.evaluate(() => SupAsk.mix), X = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  // 그려진 점들의 테두리(상자 안 비율)와, 연두색이 시작되는 높이
  const look = (p) => p.evaluate(() => { const c = document.querySelector('.pic3 canvas'), w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data; let x0 = w, x1 = 0, y0 = h, y1 = 0, lime = h, white = 0, n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3] < 60) continue; n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (d[i] - d[i + 2] > 60) lime = Math.min(lime, y); else white++; } return { n, x0: x0 / w, x1: x1 / w, y0: y0 / h, y1: y1 / h, lime: lime / h, white: white / n }; });
  const inside = (q) => q.n > 500 && q.x0 > 0.01 && q.x1 < 0.99 && q.y0 > 0.005 && q.y1 < 0.995;
  const run = async (list) => { for (const [n, vw, vh, mob] of list) { const t = await open(vw, vh, { mob, noGL: mob }), p = t.page; await up(p); await p.evaluate(() => { SupAsk.hold = true; });
    const over = await p.evaluate(() => { const h = document.createRange(); h.selectNodeContents(document.querySelector('.hc-hero h1')); const a = h.getBoundingClientRect(), b = document.querySelector('.hc-hero .pic3').getBoundingClientRect(); return Math.min(a.right - b.left, a.bottom - b.top); }); const seen = []; for (let k = 0; k < 9; k++) { await go(p, 0.5); seen.push(await look(p)); }   // 돌고 튀는 동안 내내
    ok(`${n}: 물음표가 상자 안에 다 보인다(도는 동안 내내) · 연두색은 아래 공에만 · 제목과 겹치지 않는다 · 가로 스크롤 0 · 에러 0`, over <= 0 && seen.every((q) => inside(q) && q.lime > 0.6 && q.white > 0.5) && await X(p) <= 0 && t.errs.length === 0 && !t.got.some((u) => /three-lite/.test(u)), JSON.stringify([over, seen.find((q) => !inside(q) || q.lime <= 0.6), await X(p), t.errs]));
    if (vw === 1440 || vw === 390) {
      const b = await p.locator('.pic3').boundingBox(), q = [b.x + b.width / 2, b.y + b.height / 2]; await (mob ? p.touchscreen.tap(...q) : p.mouse.click(...q));
      await go(p, 1.6); const m1 = await mix(p), ck = await look(p); await go(p, 3.4); const m2 = await mix(p); ok(`${n}: 물음표를 누르면 연두색 체크가 되었다가 물음표로 돌아온다`, m1 === 1 && m2 === 0 && inside(ck) && ck.white < 0.1, JSON.stringify([m1, m2, ck]));
      await p.evaluate(() => scrollTo(0, 0)); const say = async (w) => { await p.fill('#hcQ', w); await p.waitForTimeout(60); await go(p, 1.6); return mix(p); }, s = [await say('withdraw'), await say('zzzqqq'), await say('spread'), await say('')];
      ok(`${n}: 검색에 답이 있으면 체크 · 없으면 물음표 · 지우면 물음표`, JSON.stringify(s) === '[1,0,1,0]', JSON.stringify(s)); }
    if (vw === 1440) { await p.evaluate(() => document.querySelector('a.tp[data-art="leverage"]').click()); const q = await p.evaluate(() => document.getElementById('hcArtT').getBoundingClientRect().bottom); await p.click('#hcBack');
      ok('PC: 글을 열면 제목이 첫 화면 안에 다 보인다', q < 800, String(q)); }
    if (mob && vw === 390) { const hh = () => p.evaluate(() => document.querySelector('.hc-hero .pic3').getBoundingClientRect().height); await p.fill('#hcQ', 'withdraw'); const a = await hh(), top = await p.evaluate(() => [...document.querySelectorAll('.hc-cat')].find((c) => c.style.display !== 'none').getBoundingClientRect().top + scrollY); await p.fill('#hcQ', ''); await p.evaluate(() => document.querySelector('a.tp[data-art="leverage"]').click()); const b = await hh(), y = await p.evaluate(() => document.getElementById('hcArtT').getBoundingClientRect().top); await p.click('#hcBack'); const c = await hh();
      ok('휴대폰: 찾는 중에는 그림이 작아져 결과가 첫 화면에 · 읽는 중에는 비켜서 글 제목이 첫 화면에 · 돌아오면 다시 보인다', a === 130 && top < 700 && b === 0 && y > 0 && y < 700 && c === 300, JSON.stringify([a, top, b, y, c])); }
    await p.close(); } };
  const rest = async () => {
    const t = await open(1440, 1400), p = t.page; await up(p); const t0 = await p.evaluate(() => SupAsk.frames), runs = await till(p, (v) => SupAsk.frames > v + 3, t0);
    // 느린 CI 에서는 6초를 기다리는 데 몇 분이 걸린다 → 스스로 도는 것만 확인하고, 그다음 시간은 검사가 넘긴다 (누르지 않는다)
    const auto = await p.evaluate(() => { SupAsk.hold = true; const o = []; for (let k = 0; k < 24; k++) { SupAsk.go(0.5); o.push(SupAsk.mix); } SupAsk.hold = false; return o; }), up1 = auto.indexOf(1);
    ok('가만두면 저절로 체크가 되었다가 물음표로 돌아온다', runs && up1 >= 0 && auto.slice(up1).includes(0), JSON.stringify([runs, auto]));
    await p.evaluate(() => scrollTo(0, 99999)); await till(p, () => !SupAsk.seen); await p.waitForTimeout(150); const f0 = await p.evaluate(() => SupAsk.frames); await p.waitForTimeout(400); const f1 = await p.evaluate(() => SupAsk.frames); ok('화면 밖이면 그리지 않는다', f1 === f0, JSON.stringify([f0, f1]));
    await p.close();
    const c = await open(1440, 900, { calm: 1 }); await up(c.page); await c.page.waitForTimeout(300); const q0 = await c.page.evaluate(() => SupAsk.frames); await c.page.waitForTimeout(400); const q1 = await c.page.evaluate(() => SupAsk.frames), full = inside(await look(c.page)); await c.page.fill('#hcQ', 'withdraw'); const w = await till(c.page, () => SupAsk.mix === 1);
    ok('움직임 줄이기: 정지 그림 · 검색에 답이 있으면 움직임 없이 체크', q1 === q0 && full && w, JSON.stringify([q0, q1, full, w])); await c.page.close();
    const d = await open(390, 844, { mob: 1, hash: '#a=leverage' }); await d.page.waitForTimeout(500); await d.page.click('#hcBack'); const back = await up(d.page) && await till(d.page, () => document.querySelector('.pic3 canvas').clientWidth > 100) && inside(await look(d.page)); ok('글 주소로 바로 들어왔다가 목록으로 가면 그림이 켜진다 · 에러 0', back && d.errs.length === 0, d.errs.join()); await d.page.close(); };
  try { await Promise.all([run([['PC 1440', 1440, 900], ['PC 1920', 1920, 1080]]), run([['휴대폰 390', 390, 844, 1], ['휴대폰 320', 320, 640, 1], ['태블릿 900', 900, 1100]])]); await rest(); } catch (e) { ok('실브라우저 측정', false, String(e.message).slice(0, 220)); }
  await browser.close(); server.close(); done();
})();
