#!/usr/bin/env node
// Support 페이지의 움직이는 블록 그림 7개 — 2026-12-27 사장님 "여기도 액션 들어가 사진 시안 보여줘" → 시안 → "이대로 진행해".
//   ① 맨 위 물음표: 누르거나 검색에 답이 있으면 연두색 체크가 되고, 답이 없거나 검색을 지우면 물음표로 돌아온다
//   ② 주제 6개: 가만두면 한 번에 하나씩만 움직인다 · 누르거나(휴대폰) 가리키면(PC) 그 그림이 움직인다 · 끝나면 처음 모습
//   ③ 휴대폰: 찾는 중에는 그림이 작아지고, 글을 읽는 중에는 비켜서 결과와 글이 먼저 보인다
//   ④ 3D 가 안 되는 기기 · 도중에 꺼진 3D = 포스터 · 움직임 줄이기 = 정지 그림 · 화면 밖은 멈춘다
// 네트워크 0. 글과 검색 · 열기 동작은 tests/support-page.test.js 가 본다.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), REPO = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const html = rd('support.html'), js = rd('assets/support-acts.js'), N = ['ask', 'start', 'login', 'trade', 'cash', 'screens', 'partner'];
ok('그림 7개 · 포스터가 순서대로 있고 파일은 작다 (모두 40KB 아래)', JSON.stringify([...html.matchAll(/<div class="pic3" aria-hidden="true"><img src="assets\/support-(\w+)\.webp" width="\d+" height="\d+" alt=""><\/div>/g)].map((m) => m[1])) === JSON.stringify(N) && N.every((n) => fs.statSync(path.join(REPO, `assets/support-${n}.webp`)).size < 40000));
ok('3D 는 페이지가 뜬 뒤에 받는다 · 데이터 절약이면 받지 않는다 · 같은 3D 엔진 판', /near\('hcHero','assets\/support-acts\.js\?v=\d+'\)/.test(html) && /saveData/.test(html) && !/<script[^>]+src="(vendor\/three-lite|assets\/support-acts)/.test(html) && (html.match(/three-lite\.js\?v=\d+/) || [])[0] === (rd('about.html').match(/three-lite\.js\?v=\d+/) || [])[0]);
ok('그림은 서버를 부르지 않고 시세를 흉내 내지 않는다', !/fetch\(|https?:|supabase|\bUSD\b/.test(js));
const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers'; let exe = null, chromium = null;
try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (!exe && fs.existsSync(p)) exe = p; } } catch (_) {}
try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} support-acts — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };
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
  const till = (p, f, a) => p.waitForFunction(f, a, { timeout: 15000 }).then(() => true, () => false), up = (p) => till(p, () => window.SupActs && SupActs.frames > 0), go = (p, i, s) => p.evaluate((a) => SupActs.go(a[0], a[1]), [i, s]);
  const mix = (p) => p.evaluate(() => SupActs.A[0].info()), X = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  // 그려진 그림과 포스터가 같은 자리인가: 불투명한 점들의 테두리를 포스터의 것과 비교한다
  const same = (p, i) => p.evaluate(async (i) => { const f = document.querySelectorAll('.pic3')[i], c = f.querySelector('canvas'), im = f.querySelector('img'), b = f.getBoundingClientRect(), r = im.getBoundingClientRect(); await im.decode();
    const edge = (src, w, h, k, dx, dy) => { const t = document.createElement('canvas'); t.width = w; t.height = h; const g = t.getContext('2d'); g.drawImage(src, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let x0 = w, x1 = 0, y0 = h, y1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 230) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0 * k + dx, x1 * k + dx, y0 * k + dy, y1 * k + dy]; };
    const s = Math.min(r.width / im.naturalWidth, r.height / im.naturalHeight), A = edge(c, c.width, c.height, b.width / c.width, 0, 0), B = edge(im, im.naturalWidth, im.naturalHeight, s, r.left - b.left + (r.width - im.naturalWidth * s) / 2, r.top - b.top + (r.height - im.naturalHeight * s) / 2); return Math.round(Math.max(...A.map((v, k) => Math.abs(v - B[k])))); }, i);
  const run = async (list) => { for (const [n, vw, vh, mob] of list) { const t = await open(vw, vh, { mob }), p = t.page; await up(p);
    await p.evaluate(() => { SupActs.hold = true; for (let i = 0; i < 7; i++) { const s = SupActs.A[i]; if (s.t < 2.5) SupActs.go(i, 2.5 - s.t); } });
    const over = await p.evaluate(() => { const h = document.createRange(); h.selectNodeContents(document.querySelector('.hc-hero h1')); const a = h.getBoundingClientRect(), b = document.querySelector('.hc-hero .pic3').getBoundingClientRect(); return Math.min(a.right - b.left, a.bottom - b.top); }), diff = []; for (let i = 1; i < 7; i++) diff.push(await same(p, i));
    ok(`${n}: 7개 모두 그려진다 · 제목과 겹치지 않는다 · 포스터와 같은 자리(4px 안) · 가로 스크롤 0 · 에러 0`, await p.evaluate(() => document.querySelectorAll('.pic3.live').length) === 7 && over <= 0 && diff.every((d) => d <= 4) && await X(p) <= 0 && t.errs.length === 0, JSON.stringify([over, diff, await X(p), t.errs]));
    if (vw === 1440 || vw === 390) {
      const hit = async (i) => { if (!mob) await p.mouse.move(3, 3); await p.evaluate((i) => document.querySelectorAll('.pic3')[i].scrollIntoView({ block: 'center' }), i); const b = await p.locator('.pic3').nth(i).boundingBox(), q = [b.x + b.width / 2, b.y + b.height / 2]; if (mob) await p.touchscreen.tap(...q); else if (i) { await p.waitForTimeout(80); await p.evaluate(() => SupActs.A.forEach((s, k) => k && s.go >= 0 && SupActs.go(k, 3.4))); await p.mouse.move(...q); } /* 스크롤이 마우스 밑으로 지나가며 건드린 그림은 먼저 끝낸다 */ else await p.mouse.click(...q); };
      await hit(0); await go(p, 0, 1.6); const m1 = await mix(p); await go(p, 0, 3.4); const m2 = await mix(p); ok(`${n}: 물음표를 누르면 체크가 되었다가 물음표로 돌아온다`, m1 === 1 && m2 === 0, JSON.stringify([m1, m2]));
      const r = []; for (let i = 1; i < 7; i++) { await hit(i); const on = await till(p, (i) => SupActs.A[i].go >= 0, i), rest = await p.evaluate((i) => SupActs.A.filter((s, k) => k && k !== i && s.go >= 0).length, i); await go(p, i, 3.4); r.push([on, rest, await p.evaluate((i) => SupActs.A[i].go < 0, i), await same(p, i)]); }
      ok(`${n}: 주제 그림을 ${mob ? '누르면' : '가리키면'} 그 그림만 움직이고 제자리로 돌아온다 (거래는 두 화살표가 자리를 바꾼다)`, r.every((q, i) => q[0] && !q[1] && q[2] && (i === 2 || q[3] <= 4)), JSON.stringify(r));
      await p.evaluate(() => scrollTo(0, 0)); const say = async (w) => { await p.fill('#hcQ', w); await p.waitForTimeout(60); await go(p, 0, 1.6); return mix(p); }, s = [await say('withdraw'), await say('zzzqqq'), await say('spread'), await say('')];
      ok(`${n}: 검색에 답이 있으면 체크 · 없으면 물음표 · 지우면 물음표`, JSON.stringify(s) === '[1,0,1,0]', JSON.stringify(s)); }
    if (vw === 1440) { await p.evaluate(() => document.querySelector('a.tp[data-art="leverage"]').click()); const q = await p.evaluate(() => [document.getElementById('hcArtT').getBoundingClientRect().bottom, getComputedStyle(document.querySelector('.hc-contact p')).color]); await p.click('#hcBack');
      const l = q[1].match(/\d+/g).slice(0, 3).map(Number); ok('PC: 글을 열면 제목이 첫 화면 안에 다 보인다 · 문의 안내 글씨가 밝은 바탕에서 읽힌다', q[0] < 800 && Math.max(...l) < 130, JSON.stringify(q)); }
    if (mob && vw === 390) { const hh = () => p.evaluate(() => document.querySelector('.hc-hero .pic3').getBoundingClientRect().height); await p.fill('#hcQ', 'withdraw'); const a = await hh(), top = await p.evaluate(() => [...document.querySelectorAll('.hc-cat')].find((c) => c.style.display !== 'none').getBoundingClientRect().top + scrollY); await p.fill('#hcQ', ''); await p.evaluate(() => document.querySelector('a.tp[data-art="leverage"]').click()); const b = await hh(), y = await p.evaluate(() => document.getElementById('hcArtT').getBoundingClientRect().top); await p.click('#hcBack'); const c = await hh();
      ok('휴대폰: 찾는 중에는 그림이 작아져 결과가 첫 화면에 · 읽는 중에는 비켜서 글 제목이 첫 화면에 · 돌아오면 다시 보인다', a === 130 && top < 700 && b === 0 && y > 0 && y < 700 && c === 300, JSON.stringify([a, top, b, y, c])); }
    await p.close(); } };
  const rest = async () => {
    const t = await open(1440, 1400), p = t.page; await up(p); const seen = []; for (let k = 0; k < 40 && new Set(seen.flat()).size < 2; k++) { seen.push(await p.evaluate(() => SupActs.A.map((s, i) => (i && s.go >= 0 ? i : 0)).filter(Boolean))); await p.waitForTimeout(250); }
    ok('가만두면 저절로 한 번에 하나씩 · 차례대로 움직인다', seen.every((q) => q.length <= 1) && new Set(seen.flat()).size >= 2, JSON.stringify(seen));
    await p.evaluate(() => scrollTo(0, 99999)); await till(p, () => !SupActs.A.some((s) => s.seen)); await p.waitForTimeout(150); const f0 = await p.evaluate(() => SupActs.frames); await p.waitForTimeout(400); const f1 = await p.evaluate(() => SupActs.frames); ok('화면 밖이면 그리지 않는다', f1 === f0, JSON.stringify([f0, f1]));
    await p.evaluate(() => { scrollTo(0, 0); SupActs.lose(); }); ok('보는 중에 3D 가 꺼지면 포스터로 되돌아간다', await till(p, () => !document.querySelector('.pic3.live') && [...document.querySelectorAll('.pic3 img')].every((i) => i.naturalWidth > 0 && getComputedStyle(i).visibility === 'visible')) && t.errs.length === 0, t.errs.join()); await p.close();
    const c = await open(1440, 900, { calm: 1 }); await up(c.page); await c.page.waitForTimeout(300); const q0 = await c.page.evaluate(() => SupActs.frames); await c.page.waitForTimeout(400); const q1 = await c.page.evaluate(() => SupActs.frames), full = await c.page.evaluate(() => SupActs.A.every((s) => s.parts.every((x) => x.done))); await c.page.fill('#hcQ', 'withdraw'); const w = await till(c.page, () => SupActs.A[0].info() === 1);
    ok('움직임 줄이기: 다 쌓인 정지 그림 · 검색에 답이 있으면 움직임 없이 체크', q1 === q0 && full && w, JSON.stringify([q0, q1, full, w])); await c.page.close();
    const g = await open(390, 844, { mob: 1, noGL: 1 }); await g.page.waitForTimeout(400); ok('3D 가 안 되는 기기: 포스터 7개 · 3D 파일을 받지 않는다 · 에러 0', await till(g.page, () => [...document.querySelectorAll('.pic3 img')].every((i) => i.naturalWidth > 0)) && await g.page.evaluate(() => !document.querySelector('.pic3 canvas')) && !g.got.some((u) => /three-lite|support-acts/.test(u)) && g.errs.length === 0, g.errs.join()); await g.page.close();
    const d = await open(390, 844, { mob: 1, hash: '#a=leverage' }); await d.page.waitForTimeout(500); await d.page.click('#hcBack'); const back = await up(d.page); ok('글 주소로 바로 들어왔다가 목록으로 가면 그림이 켜진다 · 에러 0', back && d.errs.length === 0, d.errs.join()); await d.page.close(); };
  try { await Promise.all([run([['PC 1440', 1440, 900], ['PC 1920', 1920, 1080]]), run([['휴대폰 390', 390, 844, 1], ['휴대폰 320', 320, 640, 1], ['태블릿 900', 900, 1100]])]); await rest(); } catch (e) { ok('실브라우저 측정', false, String(e.message).slice(0, 220)); }
  await browser.close(); server.close(); done();
})();
