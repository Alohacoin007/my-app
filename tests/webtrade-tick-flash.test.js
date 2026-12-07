#!/usr/bin/env node
// 원클릭 패널 색 3 — **칸마다 자기 가격의 방향을 따른다** (2026-12-07 사장님:
//   "원클릭도 비드랑 에스크 색깔이 각각 움직여야 해.. 둘 다 가격이 내려가면 둘 다 빨강, 둘 다 올라가면 둘 다 파랑, 하나만 올라가면 파랑 다른 건 빨강").
//
// 역사: v1 = 틱마다 숫자 색 160ms 깜빡임 → v2 = 패널 **전체**가 마지막 틱 한 방향 색(내리면 BUY 까지 빨강 — "색깔도 좀 이상해")
//   → 색 2 = SELL 항상 빨강 · BUY 항상 파랑(고정) → **색 3 = SELL 칸은 Bid 방향, BUY 칸은 Ask 방향** (올랐으면 파랑 · 내렸으면 빨강).
// 계약:
//   [1] 칸별 방향 클래스(.oc-up 파랑 · .oc-dn 빨강) — 라벨과 가격 칸이 같은 색. 첫 가격 전 기본 = SELL 빨강 · BUY 파랑.
//   [2] 패널 전체를 한 색으로 칠하던 v2(.obox.tick-up/down · paint · oboxEl)와 v1 숫자 깜빡임은 되살리지 않는다.
//   [3] 비교는 **화면에 보이는 숫자**로 — 숫자가 그대로면 색도 그대로. 가격 구독은 하나.
//   [4] Market Watch 표의 틱 색(다른 기능)은 그대로.
// 실제 터미널을 띄워 가격을 움직여 본다(네트워크 0). 크기 계약: tests/webtrade-oneclick-size.test.js
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(REPO, 'webtrade.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && d !== undefined ? '  ↳ ' + (typeof d === 'string' ? d : JSON.stringify(d)) : ''}`); };
const ob = (src.match(/function OrderBox\(\{ symbol \}\)\{[\s\S]*?\n\}\n/) || [''])[0];
ok('[1] 기본색 SELL 빨강 · BUY 파랑 + 방향색 .oc-up 파랑 · .oc-dn 빨강 (같은 두 색만 쓴다)',
  /\.oc-sell\{background:linear-gradient\(to bottom,#d0342c 0%,#8a1a16 100%\)\}/.test(src) && /\.oc-buy\{background:linear-gradient\(to bottom,#1a5fd8 0%,#0a3690 100%\)\}/.test(src)
  && /\.oc-sell\.oc-up,\.oc-buy\.oc-up\{background:linear-gradient\(to bottom,#1a5fd8 0%,#0a3690 100%\)\}/.test(src) && /\.oc-sell\.oc-dn,\.oc-buy\.oc-dn\{background:linear-gradient\(to bottom,#d0342c 0%,#8a1a16 100%\)\}/.test(src));
ok('[1] SELL 칸은 Bid 방향 · BUY 칸은 Ask 방향', /const sellCls = 'oc-sell'\+tickCls\(dir\.bid\);/.test(ob) && /const buyCls  = 'oc-buy'\+tickCls\(dir\.ask\);/.test(ob));
ok('[2] 패널 전체 방향 스킨(v2)과 숫자 깜빡임(v1)은 없다', !/\.obox\.tick-(up|down)/.test(src) && !/const paint=\(el,dir\)|paint\(oboxEl|oboxEl/.test(src) && !/\.oc-price\.tick-up \.bf|\.oc-price\.tick-down \.bf|const flash=\(el,dir\)|flash\(sellPx|flash\(buyPx/.test(src));
ok('[3] 가격 구독은 하나 · 화면 숫자(fmtPx)로 비교', (ob.match(/priceStore\.subscribe\(/g) || []).length === 1 && /parseFloat\(fmtPx\(symbol,q\.bid\)\)/.test(ob) && /parseFloat\(fmtPx\(symbol,q\.ask\)\)/.test(ob));
ok('[4] Market Watch 표의 틱 색은 그대로', /\.mwt td\.tick-up,\.mwt td\.text-up\{color:#00ff00 !important/.test(src) && /\.mwt td\.tick-down,\.mwt td\.text-down\{color:#ff3b30 !important/.test(src));

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} webtrade-tick-flash: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); };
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
    await page.waitForFunction(() => typeof priceStore !== 'undefined' && document.querySelectorAll('.obox').length >= 1, null, { timeout: 30000 });
    // 첫 차트 = EURUSD. mid · 스프레드(핍)를 움직여 Bid/Ask 를 따로 움직인다: bid = mid − 반스프레드, ask = mid + 반스프레드
    const tick = async (mid, spr) => { await page.evaluate(([m, s]) => { priceStore._apply([{ symbol: 'EURUSD', mid: m, spr_pts: s }]); priceStore.notify(); }, [mid, spr]); await page.waitForTimeout(650); };
    const look = () => page.evaluate(() => { const b = document.querySelector('.obox'), cs = (e) => getComputedStyle(e).backgroundImage;
      const col = (e) => /rgb\(208, 52, 44\)/.test(cs(e)) ? 'red' : /rgb\(26, 95, 216\)/.test(cs(e)) ? 'blue' : cs(e).slice(0, 60);
      const sl = b.querySelector('.oc-lbl.oc-sell'), bl = b.querySelector('.oc-lbl.oc-buy'), sp = b.querySelector('.oc-price.oc-sell'), bp = b.querySelector('.oc-price.oc-buy');
      return { sell: col(sp), buy: col(bp), lblSame: col(sl) === col(sp) && col(bl) === col(bp), bid: sp.textContent.trim(), ask: bp.textContent.trim(), shell: getComputedStyle(b).backgroundImage.slice(0, 40) }; });
    await tick(1.08500, 0.6); const a0 = await look();
    ok('첫 가격: 기본색 — SELL 빨강 · BUY 파랑', a0.sell === 'red' && a0.buy === 'blue' && a0.lblSame, a0);
    await tick(1.08520, 0.6); const a1 = await look();
    ok('둘 다 오름 → 둘 다 파랑', a1.sell === 'blue' && a1.buy === 'blue' && a1.lblSame, a1);
    await tick(1.08490, 0.6); const a2 = await look();
    ok('둘 다 내림 → 둘 다 빨강', a2.sell === 'red' && a2.buy === 'red' && a2.lblSame, a2);
    await tick(1.08490, 2.6); const a3 = await look();
    ok('Bid 내리고 Ask 오름(스프레드 벌어짐) → SELL 빨강 · BUY 파랑', a3.sell === 'red' && a3.buy === 'blue' && a3.lblSame && a3.bid !== a2.bid && a3.ask !== a2.ask, a3);
    await tick(1.08490, 0.6); const a4 = await look();
    ok('Bid 오르고 Ask 내림(스프레드 좁아짐) → SELL 파랑 · BUY 빨강', a4.sell === 'blue' && a4.buy === 'red' && a4.lblSame, a4);
    await tick(1.08490, 0.6); const a5 = await look();
    ok('가격이 그대로면 색도 그대로', a5.sell === 'blue' && a5.buy === 'red' && a5.bid === a4.bid && a5.ask === a4.ask, a5);
    await tick(1.08495, 1.6); const a6 = await look();   // bid = 1.08487 그대로 · ask 1.08493 → 1.08503
    ok('Ask 만 오름 → BUY 만 파랑으로 바뀌고 SELL 은 직전 색 그대로', a6.bid === a5.bid && a6.ask !== a5.ask && a6.sell === 'blue' && a6.buy === 'blue', a6);
    await tick(1.08490, 1.6); const a7 = await look();   // 둘 다 0.5핍 내림
    ok('다시 둘 다 내림 → 둘 다 빨강', a7.sell === 'red' && a7.buy === 'red', a7);
    // 화면에 안 보이는 자리만 움직이면(소수 6자리) 색이 바뀌지 않는다
    await tick(1.084901, 1.6); const a8 = await look();
    ok('보이지 않는 자리의 움직임으로는 색이 바뀌지 않는다', a8.bid === a7.bid && a8.ask === a7.ask && a8.sell === 'red' && a8.buy === 'red', a8);
    ok('패널 바탕(셸)은 색이 바뀌지 않는다 — 칸만 바뀐다', a1.shell === a2.shell && a2.shell === a4.shell, [a1.shell, a2.shell, a4.shell]);
    const other = await page.evaluate(() => { const b = document.querySelectorAll('.obox')[1]; return b ? [b.querySelector('.oc-price.oc-sell').className, b.querySelector('.oc-price.oc-buy').className] : null; });
    ok('다른 종목 패널은 영향 없음(자기 가격만 본다)', !other || (!/oc-up|oc-dn/.test(other[0]) && !/oc-up|oc-dn/.test(other[1])), other);
    ok('화면 오류 0', errs.length === 0, errs);
  } catch (e) { fail++; console.log('  ❌ 실브라우저 실행 오류  ↳ ' + String(e && e.message || e).slice(0, 300)); }
  await browser.close(); server.close(); done();
})();
