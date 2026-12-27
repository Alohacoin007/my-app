#!/usr/bin/env node
// 점으로 그린 알피 (signals.html 첫 화면) — 2026-12-27 사장님 "알피 업그레이드 버젼 시안보여줘.... 컨셉에 맞게" → "알피 이대로 진행해".
//   ① 말풍선 · 가슴 색 · 옷 이름이 서로 맞는다 (Buy=초록 · Sell=빨강 · Wait=색 없음)   ② 옷 세 벌 × 표정 셋, 뛰고 손을 흔드는 동안 어디도 잘리지 않는다
//   ③ 누르면 손을 흔든다 · 마우스를 바라본다   ④ 화면 밖이면 멈춘다 · 움직임 줄이기 = 정지 그림 · 파일을 못 받아도 페이지는 산다
//   ⑤ 데모일 뿐이다: 서버를 부르지 않고 신호나 숫자를 만들지 않는다 ("demo animation — not a real signal" 문구는 signals-page.test.js)
// 네트워크 0.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), REPO = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const html = rd('signals.html'), js = rd('assets/alpi-dots.js');
ok('첫 화면 알피 = 점 그림 하나 · 장식(aria-hidden) · 옛 납작한 알피는 첫 화면에 없다', /<div class="bot" aria-hidden="true">[\s\S]*?<div class="alpi" id="heroAlpi"><\/div>/.test(html) && !/id="(lamp|chest|heroOutfit)"/.test(html));
ok('가볍다: 3D 엔진 없음 · 20KB 아래 · 우리 저장소 파일', /<script src="assets\/alpi-dots\.js\?v=\d+"><\/script>/.test(html) && !/three-lite/.test(html) && !/T3\b|WebGL/.test(js) && Buffer.byteLength(js) < 20480);
ok('서버를 부르지 않고 신호를 만들지 않는다', !/fetch\(|https?:|supabase|Math\.random/.test(js));
const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers'; let exe = null, chromium = null;
try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (!exe && fs.existsSync(p)) exe = p; } } catch (_) {}
try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} alpi-dots — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png' };
  const server = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  const open = async (vw, vh, o) => { o = o || {}; const page = await browser.newPage({ viewport: { width: vw, height: vh }, isMobile: !!o.mob, hasTouch: !!o.mob, reducedMotion: o.calm ? 'reduce' : 'no-preference' }), errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 120))); await page.route((u) => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), (r) => r.abort()); if (o.broken) await page.route(/alpi-dots/, (r) => r.abort());
    await page.goto('http://localhost:' + server.address().port + '/signals.html', { waitUntil: 'load' }); return { page, errs }; };
  const till = (p, f, a) => p.waitForFunction(f, a, { timeout: 15000 }).then(() => true, () => false);
  // 그려진 점의 테두리와 초록 · 빨강 점의 수
  const LOOK = () => { const c = document.querySelector('#heroAlpi canvas'), w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data; let n = 0, edge = 0, up = 0, down = 0, lime = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3] < 40 || d[i] + d[i + 1] + d[i + 2] < 90) continue; n++; if (x < 2 || y < 2 || x > w - 3 || y > h - 3) edge++; if (d[i + 1] - d[i] > 70 && d[i + 1] - d[i + 2] > 30) up++; else if (d[i] - d[i + 1] > 70) down++; else if (d[i] - d[i + 2] > 70) lime++; } return { n, edge, up, down, lime }; };
  try {
    for (const [n, vw, vh, mob] of [['PC 1440', 1440, 900], ['노트북 1100', 1100, 800], ['태블릿 900', 900, 1100], ['휴대폰 390', 390, 844, 1], ['휴대폰 320', 320, 640, 1]]) { const t = await open(vw, vh, { mob }), p = t.page; await till(p, () => document.getElementById('heroAlpi').alpi.frames > 0);
      const r = await p.evaluate((src) => { const LOOK = eval('(' + src + ')'), a = document.getElementById('heroAlpi').alpi, out = []; a.hold = true; for (const room of ['stocks', 'crypto', 'forex']) for (const mood of ['buy', 'sell', 'wait']) { a.wear(room); a.mood(mood); let edge = 0; for (let k = 0; k < 6; k++) { if (k === 3) document.getElementById('heroAlpi').click(); a.aim(k % 2 ? 1 : -1, k % 2 ? -1 : 1); a.go(0.27); edge += LOOK().edge; } a.go(1.2); out.push(Object.assign(LOOK(), { room, mood, edge })); } return out; }, LOOK.toString());
      const good = r.every((q) => q.n > 2000 && q.edge === 0 && q.lime > 40 && (q.mood === 'buy' ? q.up > 40 && q.down === 0 : q.mood === 'sell' ? q.down > 40 && q.up === 0 : q.up === 0 && q.down === 0));
      const lay = await p.evaluate(() => { const h = document.createRange(); h.selectNodeContents(document.querySelector('.sig-hero h1')); const a = h.getBoundingClientRect(), R = (s) => document.querySelector(s).getBoundingClientRect(), b = R('#heroAlpi'), y = R('#say'), hit = (u, v) => u.right > v.left && u.left < v.right && u.bottom > v.top && u.top < v.bottom; return { x: document.documentElement.scrollWidth - document.documentElement.clientWidth, h1: hit(a, b), say: hit(a, y), gap: Math.round(b.top - y.bottom), fit: +(b.width / b.height).toFixed(2) }; });
      ok(`${n}: 옷 3벌 × 표정 3 — 뛰고 손 흔드는 동안 안 잘림 · Buy 초록 / Sell 빨강 / Wait 색 없음 · 제목과 안 겹침 · 말풍선 바로 아래 · 가로 스크롤 0 · 에러 0`, good && lay.x <= 0 && !lay.h1 && !lay.say && lay.gap >= 0 && lay.gap < 12 && Math.abs(lay.fit - 0.88) < 0.02 && t.errs.length === 0, JSON.stringify([r.filter((q) => q.edge || q.n < 2000 || q.lime < 40), r.slice(0, 3), lay, t.errs])); await p.close(); }
    const t = await open(1440, 900), p = t.page, f0 = await p.evaluate(() => document.getElementById('heroAlpi').alpi.frames); ok('스스로 움직인다', await till(p, (f) => document.getElementById('heroAlpi').alpi.frames > f + 3, f0));
    const pairs = await p.evaluate(() => new Promise((z) => { const o = [], s = document.getElementById('say'), m = new MutationObserver(() => { const a = document.getElementById('heroAlpi').alpi.state; o.push([s.textContent.split(' ')[0].toLowerCase(), a[0], a[1]]); if (o.length >= 3) { m.disconnect(); z(o.concat([[document.getElementById('heroRoom').textContent]])); } }); m.observe(s, { childList: true }); setTimeout(() => z(o), 30000); }));
    ok('말풍선과 알피가 같은 말을 한다 · 한 바퀴 돌면 옷이 바뀌고 이름도 맞다', pairs.length === 4 && pairs.slice(0, 3).every((q) => q[0] === q[1]) && pairs[2][2] === 'crypto' && pairs[3][0] === 'Crypto outfit', JSON.stringify(pairs));
    await p.evaluate(() => scrollTo(0, 99999)); await p.waitForTimeout(300); const g0 = await p.evaluate(() => document.getElementById('heroAlpi').alpi.frames); await p.waitForTimeout(400); const g1 = await p.evaluate(() => document.getElementById('heroAlpi').alpi.frames); ok('화면 밖이면 그리지 않는다', g0 === g1, JSON.stringify([g0, g1])); await p.close();
    const c = await open(1440, 900, { calm: 1 }); await c.page.waitForTimeout(300); const s0 = await c.page.evaluate(() => document.getElementById('heroAlpi').alpi.frames); await c.page.waitForTimeout(400); const s1 = await c.page.evaluate(() => document.getElementById('heroAlpi').alpi.frames), lk = await c.page.evaluate(LOOK); ok('움직임 줄이기: 다 그려진 정지 그림 (Buy · 초록)', s0 === s1 && lk.n > 2000 && lk.up > 40 && lk.edge === 0 && c.errs.length === 0, JSON.stringify([s0, s1, lk, c.errs])); await c.page.close();
    const b = await open(1440, 900, { broken: 1 }); ok('알피 파일을 못 받아도 페이지는 산다: 에러 0 · 방 바꾸기가 된다', await b.page.evaluate(() => { document.querySelector('[data-room="crypto"]').click(); return /Bitcoin/.test(document.getElementById('assets').textContent); }) && b.errs.length === 0, b.errs.join()); await b.page.close();
  } catch (e) { ok('실브라우저 측정', false, String(e.message).slice(0, 220)); }
  await browser.close(); server.close(); done();
})();
