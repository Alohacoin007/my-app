#!/usr/bin/env node
// 알피 페이지의 흑백 알피 (2026-12-06 사장님 시안 승인 "알피 푸터 진행해" → "여기 옆에 붙이면 안돼?" = "Alpi can be wrong" 경고 구역 오른쪽).
// 계약: 상패와 같은 흰 선(currentColor)만 · 색 없음 · PC = 제목 오른쪽 빈 칸의 한가운데(좌우 간격 같음 · 위아래 글 덩어리 가운데 — 2026-12-06 "너무 오른쪽 — 균형") · 좁은 화면 = 글 아래 왼쪽 · 고개 좌↔우 7초 반복(머리 기울기 + 얼굴 이동 + 깜빡임)
//       · 움직임 줄이기 설정이면 정지 · 장식(aria-hidden · 클릭 통과) · 가로 스크롤 없음 · 푸터는 다른 페이지와 같다(site-shell).
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'signals.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const sec = (html.match(/<section class="risk">[\s\S]*?<\/section>/) || [''])[0];
const alpi = (sec.match(/<div class="risk-alpi" aria-hidden="true">[\s\S]*?<\/svg>\s*<\/div>/) || [''])[0];
ok('경고 구역(Alpi can be wrong)에 알피 1개 · 장식(aria-hidden) · 푸터에는 없음', !!alpi && /Alpi can be wrong/.test(sec) && (html.match(/class="risk-alpi"/g) || []).length === 1 && !/foot-alpi/.test(html));
ok('흑백: 선·채움은 currentColor 만 (색 코드 없음 · 라임 눈 없음)', !!alpi && !/#[0-9a-f]{3,6}|fill="#|stroke="#/i.test(alpi) && /\.risk-alpi \.ln\{fill:none;stroke:currentColor/.test(html) && /\.risk-alpi \.fl\{fill:currentColor/.test(html) && /\.risk-alpi svg\{[^}]*color:#fff/.test(html));
ok('몸 그대로: 안테나 · 머리 · 얼굴판 · 눈 2 · 입 · 목 · 몸통 · 가슴 원 · 팔 2', (alpi.match(/class="fl eye"/g) || []).length === 2 && /<g class="head">/.test(alpi) && /<g class="face">/.test(alpi) && (alpi.match(/<rect class="ln"/g) || []).length === 6 && (alpi.match(/<circle class="ln"/g) || []).length === 2);
ok('동작: 머리(alpiLook) · 얼굴(alpiFace) · 깜빡임(alpiBlink) 7초 반복 · 왼쪽 → 정면 → 오른쪽', /\.risk-alpi \.head\{[^}]*animation:alpiLook 7s ease-in-out infinite/.test(html) && /\.risk-alpi \.face\{[^}]*animation:alpiFace 7s/.test(html) && /\.risk-alpi \.eye\{[^}]*animation:alpiBlink 7s/.test(html) &&
  /@keyframes alpiFace\{[^}]*\}20%,36%\{transform:translateX\(-18px\)\}46%,54%\{transform:translateX\(0\)\}64%,80%\{transform:translateX\(18px\)\}/.test(html));
ok('움직임 줄이기 → 정지', /@media \(prefers-reduced-motion:reduce\)\{\.risk-alpi \.head,\.risk-alpi \.face,\.risk-alpi \.eye\{animation:none\}\}/.test(html));
ok('클릭 통과 (푸터 링크를 가리지 않는다)', /\.risk-alpi\{[^}]*pointer-events:none/.test(html));

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(__dirname, '..', 'node_modules', 'playwright-core')).chromium; } catch (_) { try { chromium = require('playwright').chromium; } catch (__) {} }
const exe = findChromium();
if (!chromium || !exe || !alpi) { console.log('  ⏭️  실브라우저 생략'); end(); }
else (async () => {
  const http = require('http'), ROOT = path.join(__dirname, '..');
  const server = http.createServer((q, r) => { const fp = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': ({ '.css': 'text/css', '.js': 'application/javascript' })[path.extname(fp)] || 'text/html' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  try {
    for (const [vw, vh, mob] of [[1920, 1000, false], [1440, 900, false], [1280, 800, false], [390, 844, true]]) {
      const p = await b.newPage({ viewport: { width: vw, height: vh }, isMobile: mob }); const errs = []; p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 100)));
      await p.route((u) => !/^http:\/\/localhost/.test(String(u)), (r) => r.abort());
      await p.goto(`http://localhost:${server.address().port}/signals.html`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(400);
      const m = await p.evaluate(() => { const f = document.querySelector('section.risk').getBoundingClientRect(), s = document.querySelector('.risk-alpi svg'), r = s.getBoundingClientRect(), txt = (sel) => { const rg = document.createRange(); rg.selectNodeContents(document.querySelector(sel)); return rg.getBoundingClientRect(); }, tx = txt('section.risk p'), h2 = txt('section.risk h2');   // 글자가 실제로 차지하는 폭 (블록 상자 말고)
        const face = document.querySelector('.risk-alpi .face'), at = (t) => { document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }); const e = face.getBoundingClientRect(); return Math.round(e.left + e.width / 2); };
        const L = at(2000), C = at(0), R = at(5000);
        return { w: Math.round(r.width), right: Math.round(f.right - r.right), inSec: r.top >= f.top && r.bottom <= f.bottom, clear: r.left >= Math.max(tx.right, h2.right) || r.top >= tx.bottom, gapL: r.left - Math.max(tx.right, h2.right), gapR: (f.right - parseFloat(getComputedStyle(document.querySelector('section.risk')).paddingRight)) - r.right, dy: Math.abs((r.top + r.bottom) / 2 - (h2.top + tx.bottom) / 2), below: r.top >= tx.bottom, leftAl: Math.abs(r.left - h2.left) <= 30, color: getComputedStyle(s).color, L, C, R, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
      ok(`@${vw}: ${mob ? '글 아래 왼쪽 · 폭 110px' : '빈 칸 한가운데(좌우 간격 ±24px · 위아래 ±24px) · 폭 220px'} · 흰색 · 글과 안 겹침 · 가로 스크롤 없음 · 에러 0`, m.w === (mob ? 110 : 220) && m.inSec && m.clear && (mob ? (m.below && m.leftAl) : (Math.abs(m.gapL - m.gapR) <= 24 && m.dy <= 24 && m.gapL >= 80)) && m.color === 'rgb(255, 255, 255)' && m.overflow <= 0 && errs.length === 0, JSON.stringify({ m, errs }));
      ok(`@${vw}: 고개 — 왼쪽(2초) < 정면(0초) < 오른쪽(5초)`, m.L < m.C - 3 && m.R > m.C + 3, JSON.stringify({ L: m.L, C: m.C, R: m.R }));
      await p.close();
    }
    const rp = await b.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' }); await rp.route((u) => !/^http:\/\/localhost/.test(String(u)), (r) => r.abort());
    await rp.goto(`http://localhost:${server.address().port}/signals.html`, { waitUntil: 'domcontentloaded' });
    const still = await rp.evaluate(() => getComputedStyle(document.querySelector('.risk-alpi .head')).animationName);
    ok('움직임 줄이기(실브라우저): 알피 정지', still === 'none', still); await rp.close();
  } catch (e) { ok('실브라우저', false, String(e.message).slice(0, 200)); }
  await b.close(); server.close(); end();
})();
function end() { console.log(`\n${fail ? '🔴' : '🟢'} signals-alpi: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); }
