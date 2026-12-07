#!/usr/bin/env node
// 웹트레이더 Trade 표에 Swap 열 (2026-12-07 사장님 "2번 빼고 전부 실행해" — 마무리 목록 8번 · MT5 대비 빠진 것 중 권장 1순위).
//
// 무슨 문제였나: 스왑은 서버가 매일 밤 포지션에 쌓고(positions.meta.swap) 청산 때 실현 손익에 더한다.
//   모바일 앱은 포지션 상세에 "Swap accrued" 로 보여 주는데, PC 터미널 Trade 표에는 어디에도 없었다 —
//   며칠 들고 있던 손님은 닫고 나서야 손익이 화면과 다르다는 것을 안다.
// 계약: Trade 표에 MT5 와 같은 자리(현재가 다음 · Profit 앞)에 Swap 열. **표시 전용** — 서버 값(meta.swap)을 그대로 보여 준다.
//   · 쌓인 것이 없으면 0.00 (MT5 와 같다) · 음수는 내림 색 · 대기 주문 줄은 빈칸.
//   · Profit(플로팅) · 잔고 · 순자산 계산은 건드리지 않는다. History 표는 11열 그대로(청산 손익에 이미 스왑이 들어 있다).
//   · 열 폭은 순번이 아니라 표 종류로 정한다 — 12열 표와 11열 표가 서로의 폭을 밀지 않는다.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(REPO, 'webtrade.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && d !== undefined ? '  ↳ ' + (typeof d === 'string' ? d : JSON.stringify(d)) : ''}`); };
ok('표시 전용: Swap 칸은 서버 값(meta.swap)을 읽기만 한다 — 손익 계산식(positionPnL)에 스왑을 섞지 않는다', /const swapOf=\(p\)=>/.test(src) && !/function positionPnL\(p, q\)\{[\s\S]{0,500}swap/.test(src));
ok('번역: Swap (한 · 일 · 중)', (src.match(/Swap:'[^']+'/g) || []).length >= 3);

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} webtrade-swap-column: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); };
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
    await page.waitForFunction(() => typeof terminalBus !== 'undefined' && typeof priceStore !== 'undefined' && typeof positionsStore !== 'undefined', null, { timeout: 30000 });
    await page.evaluate(() => {
      const POS = [{ local_id: 'fx-10000001', symbol: 'EURUSD', side: 'BUY', size: 0.5, open_price: 1.08, pnl: 0, status: 'open', updated_at: '2026-12-01T10:00:00Z', meta: { swap: -1.25, swap_date: '2026-12-06' } },
                   { local_id: 'fx-10000002', symbol: 'USDJPY', side: 'SELL', size: 0.2, open_price: 160.5, pnl: 0, status: 'open', updated_at: '2026-12-06T10:00:00Z', meta: { sl: 161.5 } },
                   { local_id: 'fx-10000003', symbol: 'GBPUSD', side: 'SELL', size: 0.1, open_price: 1.3, pnl: 0, status: 'open', updated_at: '2026-12-02T10:00:00Z', meta: { swap: 0.4 } }];
      const PEND = [{ local_id: 'pd-20000001', symbol: 'EURUSD', side: 'BUY', size: 0.1, otype: 'LIMIT', trigger: 1.07, sl: null, tp: null, status: 'pending', created_at: '2026-12-06T11:00:00Z' }];
      const q = (data) => { const o = { select() { return o; }, eq() { return o; }, order() { return o; }, range() { return Promise.resolve({ data: [] }); }, limit() { return Promise.resolve({ data }); } }; return o; };
      window.AlpexaSync = { me: () => ({ id: 'u1' }), acctFor: (k) => k === 'fx' ? 'FX-288741' : null,
        db: { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
          from: (t) => t === 'accounts' ? q([{ acct_no: 'FX-288741', balance: 50000 }]) : t === 'positions' ? q(POS) : t === 'fx_pending' ? q(PEND) : q([]),
          channel: () => ({ on() { return this; }, subscribe() { return this; } }), rpc: async () => ({ data: { ok: true } }) } };
      priceStore._apply([{ symbol: 'EURUSD', mid: 1.0850, spr_pts: 0.6 }, { symbol: 'USDJPY', mid: 160.40, spr_pts: 1 }, { symbol: 'GBPUSD', mid: 1.2990, spr_pts: 0.8 }]); priceStore.notify();   // _apply 는 값만 넣는다 — 화면에 알리는 것은 notify
      positionsStore.loadAcct(); positionsStore.loadPos(); positionsStore.loadPend();
    });
    await page.waitForFunction(() => document.querySelectorAll('.postbl table.pos tbody tr').length >= 4, null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(300);
    const T = () => page.evaluate(() => { const tb = [...document.querySelectorAll('.postbl table.pos')].pop(), R = (e) => e.getBoundingClientRect();
      const ths = [...tb.querySelectorAll('thead th')], rows = [...tb.querySelectorAll('tbody tr')].map((r) => [...r.children]);
      const si = ths.findIndex((h) => h.textContent.trim() === 'Swap');
      return { heads: ths.map((h) => h.textContent.trim()), si, cls: tb.className, w: ths.map((h) => Math.round(R(h).width)), tw: Math.round(R(tb).width), sw: tb.scrollWidth,
        rows: rows.map((c) => ({ n: c.length, span: c.reduce((s, x) => s + (+x.getAttribute('colspan') || 1), 0), sym: c[0].textContent.trim(), swap: si >= 0 && c[si] ? c[si].textContent.trim() : null, swapCls: si >= 0 && c[si] ? c[si].className : null,
          swapX: si >= 0 && c[si] ? Math.round(R(c[si]).left - R(ths[si]).left) : null, profit: si >= 0 && c[si + 1] ? c[si + 1].textContent.trim() : null })),
        foot: [...tb.querySelectorAll('tfoot tr')].map((r) => [...r.children].reduce((s, x) => s + (+x.getAttribute('colspan') || 1), 0)), bal: (tb.querySelector('tfoot') || {}).textContent || '' }; });
    const t = await T();
    ok('Trade 표 머리: … Price · Swap · Profit (MT5 자리 — 현재가 다음, Profit 앞) · 12열', t.heads.length === 12 && t.si === 9 && t.heads[8] === 'Price' && t.heads[10] === 'Profit', t.heads);
    const by = (s) => t.rows.find((r) => r.sym.startsWith(s) && r.n >= 11);
    const eur = t.rows.find((r) => /^eurusd/.test(r.sym) && r.swap === '-1.25'), jpy = by('usdjpy'), gbp = by('gbpusd'), pend = t.rows.find((r) => /^eurusd/.test(r.sym) && r !== eur);
    ok('쌓인 스왑을 서버 값 그대로: EURUSD −1.25 (내림 색) · GBPUSD 0.40 · 쌓인 것 없는 USDJPY 0.00', !!eur && /down/.test(eur.swapCls) && !!gbp && gbp.swap === '0.40' && !/down/.test(gbp.swapCls) && !!jpy && jpy.swap === '0.00', t.rows.map((r) => [r.sym, r.swap, r.swapCls]));
    ok('대기 주문 줄의 Swap 칸은 빈칸 · 줄마다 칸 수가 머리와 같다(12) · 칸이 머리 바로 아래에 놓인다', !!pend && pend.swap === '' && t.rows.every((r) => r.span === 12) && t.rows.every((r) => r.swapX === null || Math.abs(r.swapX) <= 1), t.rows.map((r) => [r.sym, r.n, r.span, r.swapX]));
    ok('아래 잔고 줄도 12칸에 맞는다 · 가로 넘침 없음 · 열 폭 합 = 표 폭', t.foot.every((n) => n === 12) && t.sw <= t.tw + 1 && Math.abs(t.w.reduce((a, b) => a + b, 0) - t.tw) <= 3, [t.foot, t.sw, t.tw, t.w]);
    ok('Profit(플로팅)은 스왑을 더하지 않은 값 그대로 — EURUSD 0.5랏 1.0800 → 매도호가 1.08497 = 248.50', !!eur && eur.profit === '248.50', eur && eur.profit);
    // History 표는 그대로 11열
    await page.evaluate(() => { const tab = [...document.querySelectorAll('.tbxtabs .t')].find((e) => e.textContent.trim() === 'History'); if (tab) tab.click(); });
    await page.waitForTimeout(400);
    const h = await T();
    ok('History 표는 11열 그대로 (Swap 열 없음 — 청산 손익에 이미 들어 있다) · 열 폭 합 = 표 폭', h.heads.length === 11 && h.si === -1 && Math.abs(h.w.reduce((a, b) => a + b, 0) - h.tw) <= 3, [h.heads, h.w, h.tw]);
    ok('화면 오류 0', errs.length === 0, errs);
  } catch (e) { fail++; console.log('  ❌ 실브라우저 실행 오류  ↳ ' + String(e && e.message || e).slice(0, 300)); }
  await browser.close(); server.close(); done();
})();
