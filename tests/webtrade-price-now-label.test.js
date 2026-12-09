#!/usr/bin/env node
// 차트 오른쪽의 현재가 표(회색)는 **항상 실제 가격 자리**에 있다 — 포지션 가격표가 몇 개든 상관없이 (PX-NOW).
// 2026-12-08 사장님: "캔들은 그대로이고 오른쪽 회색 시세는 위로 움직이고 있잖아… 회색 시세창이 이상하잖아, 초록색 말고".
//
// 무슨 일이었나: 차트 라이브러리는 오른쪽 축의 가격표끼리 겹치면 서로 밀어서 쌓는다. 포지션마다 가격표가 하나씩 붙으므로
//   포지션이 많으면(사장님 화면 18개) 그 기둥에 낀 **내장 현재가 표**가 실제 가격에서 수십 px 밀려났고, 아예 안 보이기도 했다.
// 불변식: **현재가 표의 세로 위치는 마지막 봉 종가의 화면 좌표 하나로만 정해진다.** 다른 가격표의 개수·위치와 무관.
//   · 내장 현재가 표는 끈다(lastValueVisible:false) — 우리가 그린 표 하나만 있다.
//   · 표의 글자 = 그 종가(차트 축과 같은 자릿수). 가격이 화면 밖이면 숨는다. 포지션 가격표(초록·빨강)는 건드리지 않는다.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(REPO, 'webtrade.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && d !== undefined ? '  ↳ ' + (typeof d === 'string' ? d : JSON.stringify(d)) : ''}`); };
const mk = (src.match(/function makePriceSeries\(c, type, sym\)\{[\s\S]*?\n\}\n/) || [''])[0];
ok('내장 현재가 표는 세 차트 종류(캔들 · 바 · 선) 모두 끈다', !!mk && (mk.match(/lastValueVisible:false/g) || []).length === 3 && !/lastValueVisible:true/.test(mk), (mk.match(/lastValueVisible:\w+/g) || []));
ok('현재가 표는 마지막 봉 종가의 좌표에 놓는다 (priceToCoordinate(b.close)) · 포지션 가격표 코드는 그대로', /y=s\.priceToCoordinate\(b\.close\)/.test(src) && /lineStyle:DOT, axisLabelVisible:true, title:'' \}\)\)/.test(src));

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} webtrade-price-now-label: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript' };
  const server = http.createServer((req, rq) => { const fp = path.join(REPO, decodeURIComponent(req.url.split('?')[0]));
    if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rq.writeHead(404); return rq.end('nf'); }
    rq.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); rq.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1900, height: 950 } });
    const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
    await page.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), r => r.abort());   // 네트워크 0 (tests/browser-test-isolation.test.js 계약)
    await page.routeWebSocket(/.*/, ws => ws.close());
    const VENDOR = { 'supabase-js': 'supabase.js', 'lightweight-charts': 'lightweight-charts.standalone.production.js', 'react-dom': 'react-dom.production.min.js', 'react@': 'react.production.min.js', 'babel': 'babel.min.js' };
    await page.route(/https:\/\/(unpkg\.com|cdn\.jsdelivr\.net)\/.*/, (route) => { const u = route.request().url(), hit = Object.keys(VENDOR).find((k) => u.includes(k));
      if (hit) return route.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(REPO, 'tests', 'vendor', VENDOR[hit])) }); return route.fulfill({ status: 404, body: '' }); });
    await page.goto(`http://localhost:${server.address().port}/webtrade.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof priceStore !== 'undefined' && typeof positionsStore !== 'undefined' && document.querySelectorAll('.canvas .pxnow').length >= 1, null, { timeout: 30000 });
    const first = () => page.evaluate(() => { const el = document.querySelector('.canvas .pxnow'), cv = el.closest('.canvas'), R = (e) => e.getBoundingClientRect();
      return { shown: getComputedStyle(el).display !== 'none', text: el.textContent, top: Math.round(R(el).top - R(cv).top), h: Math.round(R(el).height), w: Math.round(R(el).width), right: Math.round(R(cv).right - R(el).right), z: +getComputedStyle(el).zIndex, pe: getComputedStyle(el).pointerEvents }; });
    const setPos = async (prices) => { await page.evaluate((pr) => {
        const POS = pr.map((x, i) => ({ local_id: 'fx-9' + String(1000000 + i), symbol: 'EURUSD', side: i % 3 ? 'BUY' : 'SELL', size: 0.1, open_price: x, pnl: 0, status: 'open', updated_at: '2026-12-08T10:00:00Z', meta: {} }));
        const q = (data) => { const o = { select() { return o; }, eq() { return o; }, order() { return o; }, range() { return Promise.resolve({ data: [] }); }, limit() { return Promise.resolve({ data }); } }; return o; };
        window.AlpexaSync = { me: () => ({ id: 'u1' }), acctFor: (k) => k === 'fx' ? 'FX-288741' : null,
          db: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) }, from: (t) => t === 'accounts' ? q([{ acct_no: 'FX-288741', balance: 50000 }]) : t === 'positions' ? q(POS) : q([]),
            channel: () => ({ on() { return this; }, subscribe() { return this; } }), rpc: async () => ({ data: { ok: true } }) } };
        positionsStore.loadAcct(); positionsStore.loadPos(); }, prices); await page.waitForTimeout(900); };
    const tick = async (mid) => { await page.evaluate((m) => { priceStore._apply([{ symbol: 'EURUSD', mid: m, spr_pts: 0.6 }]); priceStore.notify(); }, mid); await page.waitForTimeout(900); };
    await page.waitForFunction(() => { const el = document.querySelector('.canvas .pxnow'); return el && getComputedStyle(el).display !== 'none' && /\d/.test(el.textContent); }, null, { timeout: 15000 }).catch(() => {});
    await tick(1.08594); const a0 = await first();
    ok('포지션 0개: 현재가 표가 보이고 숫자가 들어 있다 (축 오른쪽 끝에 붙음 · 마우스를 가로채지 않음)', a0.shown && /^\d+\.\d{5}$/.test(a0.text) && a0.right === 0 && a0.h === 13 && a0.w >= 30 && a0.pe === 'none', a0);
    const live = a0.text === '1.08594';   // 주말엔 FX 봉이 멈춰 있다(세션 닫힘) → 그때는 마지막 봉 종가가 그대로 표시된다
    await setPos([1.08647, 1.08640, 1.08599, 1.08592]); const a4 = await first();
    const P18 = [1.08647, 1.08647, 1.08640, 1.08599, 1.08599, 1.08598, 1.08598, 1.08598, 1.08592, 1.08592, 1.08592, 1.08592, 1.08592, 1.08592, 1.08592, 1.08592, 1.08590, 1.08589];
    await setPos(P18); const a18 = await first();
    ok('포지션 4개 · 18개를 넣어도 현재가 표의 자리와 숫자가 그대로다 (예전: 초록 표에 밀려 위로 올라갔다)', a4.shown && a18.shown && a4.top === a0.top && a18.top === a0.top && a4.text === a0.text && a18.text === a0.text, [a0, a4, a18]);
    ok('현재가 표가 다른 가격표보다 위에 그려진다 (z-index 5 > 그리기 층 4)', a18.z === 5, a18.z);
    if (live) {
      await tick(1.08560); const d = await first(); await tick(1.08640); const u = await first();
      ok('가격이 내리면 표가 아래로 · 오르면 위로 — 숫자도 같이 바뀐다', d.text === '1.08560' && u.text === '1.08640' && d.top >= a18.top && u.top <= d.top && (d.top !== u.top || d.text !== u.text), [a18, d, u]);
    } else console.log('  ⏭️  가격 움직임 확인 생략 — 지금은 FX 장이 닫혀 마지막 봉이 멈춰 있다 (' + a0.text + ')');
    await setPos([]); const z = await first();
    ok('포지션을 다 닫아도 자리 그대로', z.shown && (live || z.top === a0.top), [a0, z]);
    const n = await page.evaluate(() => [...document.querySelectorAll('.canvas')].map((c) => c.querySelectorAll('.pxnow').length));
    ok('차트마다 현재가 표는 정확히 하나', n.length >= 1 && n.every((x) => x === 1), n);
    ok('화면 오류 0', errs.length === 0, errs);
  } catch (e) { fail++; console.log('  ❌ 실브라우저 실행 오류  ↳ ' + String(e && e.message || e).slice(0, 300)); }
  await browser.close(); server.close(); done();
})();
