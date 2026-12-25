#!/usr/bin/env node
// Alpexa — PC 웹트레이드: 화면을 띄우는 부품(React · ReactDOM · 차트)은 **우리 서버에서** 받는다 (2026-12-25 건강검진)
// ============================================================================
// 왜: 배포본 webtrade 가 unpkg.com(남의 무료 배포 서버)에서 React·차트를 받아 왔다. 그 서버가 멈추거나 고객 회사망이 막으면
//     터미널이 통째로 안 뜬다 — 열린 포지션을 가진 고객이 청산 화면을 못 본다. 모바일 2종은 이미 vendor/ 셀프호스팅이었다.
// 불변식: 배포본 webtrade.html 의 <script src> 는 전부 같은 출처다 (외부 0개). 외부가 전부 막혀도 메뉴와 차트가 뜬다.
// 원본(리포) webtrade.html 에는 개발용 Babel 태그 하나만 외부로 남는다 — build-site.js 가 배포 때 지운다.
// 돈: 0줄.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const REPO = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const srcs = (html) => [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);

const src = fs.readFileSync(path.join(REPO, 'webtrade.html'), 'utf8');
const bs = require('../tools/build-site.js');
const built = bs.precompilePage(src, 'vendor/webtrade-compiled.js');

// ── A. 배포본: 외부 스크립트 0 ───────────────────────────────────────────────
const outside = srcs(built.html).filter((u) => /^(https?:)?\/\//.test(u));
ok('A. 배포본 webtrade 의 외부 스크립트 0개', outside.length === 0, outside.join(' '));
ok('A. 원본에 남는 외부 스크립트는 개발용 Babel 뿐', srcs(src).filter((u) => /^(https?:)?\/\//.test(u)).every((u) => /@babel\/standalone/.test(u)));

// ── B. 순서와 파일 (defer = 적힌 순서대로 실행: 차트 → React → ReactDOM → 앱) ──────────
const order = srcs(built.html).map((u) => u.split('?')[0]);
const LIBS = ['vendor/lightweight-charts.min.js', 'vendor/react.min.js', 'vendor/react-dom.min.js'];
const at = [...LIBS, 'vendor/webtrade-compiled.js'].map((f) => order.indexOf(f));
ok('B. 차트 → React → ReactDOM → 앱 순서', at.every((v, i) => v >= 0 && (i === 0 || v > at[i - 1])), JSON.stringify(order));
const pub = new Set(bs.publicFiles());
for (const f of LIBS) ok(`B. ${f} 가 배포 묶음에 들어간다`, pub.has(f));

// ── C. 버전 고정: 브라우저 테스트가 쓰는 사본과 바이트까지 같다 (한쪽만 바뀌면 빨강) ─────────
const same = (a, b) => { try { return fs.readFileSync(path.join(REPO, a)).equals(fs.readFileSync(path.join(REPO, b))); } catch (e) { return false; } };
ok('C. 차트 라이브러리 = 테스트 사본', same('vendor/lightweight-charts.min.js', 'tests/vendor/lightweight-charts.standalone.production.js'));
ok('C. React = 테스트 사본', same('vendor/react.min.js', 'tests/vendor/react.production.min.js'));
ok('C. ReactDOM = 테스트 사본', same('vendor/react-dom.min.js', 'tests/vendor/react-dom.production.min.js'));

const done = () => { console.log(`\n${fail ? '❌' : '✅'} webtrade-selfhosted-libs ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0); };

// ── D. 실브라우저: 바깥 인터넷을 전부 끊어도 터미널이 뜬다 ───────────────────────────
function findChromium() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try {
    for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x)))
      for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const f = path.join(base, d, c); if (fs.existsSync(f)) return f; }
  } catch (_) {}
  return null;
}
let chromium = null;
try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
if (!chromium || !exe) { console.log('  ⚠️ 실브라우저 확인 생략 (chromium 없음)'); done(); }
else (async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-libs-'));
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json' };
  const server = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    if (rel === 'webtrade.html') { r.writeHead(200, { 'Content-Type': 'text/html' }); return r.end(built.html); }
    if (rel === 'vendor/webtrade-compiled.js') { r.writeHead(200, { 'Content-Type': 'application/javascript' }); return r.end(built.js); }
    const fp = path.join(REPO, rel);
    if (!fp.startsWith(REPO + path.sep) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); r.end(fs.readFileSync(fp));
  });
  await new Promise((z) => server.listen(0, z));
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
    await page.route((u) => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), (r) => r.abort());
    await page.routeWebSocket(/.*/, (ws) => ws.close());
    await page.goto(`http://localhost:${server.address().port}/webtrade.html`, { waitUntil: 'domcontentloaded' });
    const up = await page.waitForFunction(() => document.querySelectorAll('.menu .mi').length >= 5 && document.querySelectorAll('canvas').length > 0, null, { timeout: 30000 }).then(() => true, () => false);
    ok('D. 외부 인터넷이 전부 막혀도 메뉴와 차트가 뜬다', up);
    ok('D. 기동 중 잡히지 않은 오류 0', errs.length === 0, errs.join(' | '));
  } finally { await browser.close(); server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  done();
})().catch((e) => { console.error('❌ webtrade-selfhosted-libs crashed: ' + e.message); process.exit(1); });
