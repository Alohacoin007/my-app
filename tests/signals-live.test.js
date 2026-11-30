#!/usr/bin/env node
// Alpexa — Alpi 페이지 3단계: 진짜 신호·성적 표시 (2026-11-30 사장님 "3단계 진행해")
// ============================================================================
// 실브라우저에서 signals.html 을 열고, signals 테이블 응답을 가짜로 돌려 화면을 본다.
//   · 읽기만: GET /rest/v1/signals (공개 키) — 쓰기(POST/PATCH/DELETE) 0
//   · 받기 전 = 비움 (가짜 "Starting soon" 금지) · 못 받음 = "Couldn't load" (숫자·방향 0)
//   · 종목마다 **가장 최근** 신호 = 방향(Buy/Sell/Wait) + 이유 한 줄 + "어느 봉 종가 · 가격"
//   · 신호 없는 종목(ANT) = Warming up
//   · 성적표 = 채점된 것만 (RIGHT/WRONG · SKIP/FLAT 제외) · 방별 + 합계 · 하나도 없으면 "—" + 다음 마감 안내
//   · 같은 날 같은 종목 신호가 2개 이상이면 숨기지 않고 각주로 알린다 (USDJPY 2026-11-30 버그 기록)
//   · 기록 시작일 = 가장 이른 created_at
// 실행: node tests/signals-live.test.js   (verify 게이트 자동 포함 · 브라우저 없으면 SKIP)
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + JSON.stringify(x).slice(0, 300) : ''}`); };
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} signals-live — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };

// ── 정적: 읽기만 ──
const H = fs.readFileSync(path.join(REPO, 'signals.html'), 'utf8');
const js = (H.match(/<script>[\s\S]*?<\/script>/g) || []).join('\n');
ok('signals 테이블을 GET 으로만 읽는다 (POST·PATCH·DELETE·rpc 0)', /\/rest\/v1\/signals\?select=/.test(js) && !/method:\s*['"](POST|PATCH|DELETE)/i.test(js) && !/\.rpc\(|\/rpc\//.test(js));
ok('공개(publishable) 키만 — service role 키 없음', /sb_publishable_/.test(js) && !/service_role|SERVICE_ROLE/.test(H));
ok('서버 값은 글자로만 (innerHTML 0)', !/innerHTML/.test(js));
ok('"Live calls start at launch" 같은 출시 전 문구가 남아 있지 않다', !/start at launch|nothing here is a trade call yet|scoreboard starts on launch day/i.test(H));

// ── 실브라우저 ──
function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }

// 운영 첫날 모양 그대로 + 채점 몇 개 (BTC RIGHT · ETH WRONG · EURUSD SKIP · NVDA FLAT)
const T = (h) => '2026-11-30T' + h + ':00.000000+00:00';
const ROWS = [
  { id: 1, symbol: 'NVDA', room: 'stocks', bar_date: '2026-11-27', side: 'WAIT', price: 150.49000549, reason: 'Mixed signs — the price and its recent trend disagree, so Alpi waits.', created_at: T('04:20'), outcome: 'FLAT' },
  { id: 2, symbol: 'SPCX', room: 'stocks', bar_date: '2026-11-27', side: 'SELL', price: 133.58999634, reason: 'The price is below its 20-day average and has been falling for 5 days.', created_at: T('04:20'), outcome: null },
  { id: 3, symbol: 'BTC', room: 'crypto', bar_date: '2026-11-29', side: 'WAIT', price: 60013.02, reason: 'Mixed signs — the price and its recent trend disagree, so Alpi waits.', created_at: T('04:20'), outcome: 'RIGHT' },
  { id: 4, symbol: 'ETH', room: 'crypto', bar_date: '2026-11-29', side: 'SELL', price: 1656.21, reason: 'The price is below its 20-day average and has been falling for 5 days.', created_at: T('04:20'), outcome: 'WRONG' },
  { id: 5, symbol: 'SOL', room: 'crypto', bar_date: '2026-11-29', side: 'WAIT', price: 71.39, reason: 'Mixed signs.', created_at: T('04:20'), outcome: null },
  { id: 6, symbol: 'EURUSD', room: 'forex', bar_date: '2026-11-27', side: 'WAIT', price: 1.09721303, reason: 'Mixed signs.', created_at: T('04:20'), outcome: 'SKIP' },
  { id: 7, symbol: 'USDJPY', room: 'forex', bar_date: '2026-11-26', side: 'WAIT', price: 159.21499634, reason: 'Mixed signs.', created_at: T('04:20'), outcome: null },
  { id: 8, symbol: 'XAUUSD', room: 'forex', bar_date: '2026-11-27', side: 'SELL', price: 3639.60009766, reason: 'Falling.', created_at: T('04:20'), outcome: null },
  { id: 9, symbol: 'USDJPY', room: 'forex', bar_date: '2026-11-27', side: 'WAIT', price: 159.28100586, reason: 'Mixed signs — newer.', created_at: T('04:20'), outcome: null },
  { id: 10, symbol: 'BTC', room: 'crypto', bar_date: '2026-11-28', side: 'BUY', price: 59000, reason: 'Older BTC call (must not show as latest).', created_at: '2026-11-29T04:20:00+00:00', outcome: 'RIGHT' },
];

(async () => {
  const server = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); }
    const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png' };
    r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  const open = async (mode) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errs = [], methods = [];
    page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 120)));
    await page.route((u) => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), async (rt) => {
      const u = rt.request().url();
      if (/\/rest\/v1\/signals\?/.test(u)) {
        methods.push(rt.request().method());
        if (mode === 'error') return rt.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' });
        if (mode === 'hang') return;   // 응답 안 줌
        return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ROWS) });
      }
      return rt.abort();
    });
    await page.goto('http://localhost:' + server.address().port + '/signals.html', { waitUntil: 'load' });
    await page.waitForTimeout(700);
    return { page, errs, methods };
  };
  const rows = (page) => page.$$eval('#assets .asset', (as) => as.map((a) => ({ name: (a.querySelector('h4') || {}).textContent, state: ((a.querySelector('.state') || {}).textContent || '').trim(), text: a.textContent.replace(/\s+/g, ' ').trim() })));
  const score = (page) => page.$$eval('.score .sr:not(.h)', (rs) => rs.map((r) => [...r.children].map((c) => c.textContent.trim())));
  try {
    // ① 정상 데이터
    const a = await open('ok');
    const st = await rows(a.page);
    ok('① 주식 방: NVIDIA = Wait · SpaceX = Sell · Anthropic = Warming up', st[0].state === 'Wait' && st[1].state === 'Sell' && st[2].state === 'Warming up', st);
    ok('① 이유 한 줄과 "어느 봉 종가 · 가격" 이 보인다 (SpaceX: Nov 27 close · 133.59)', /below its 20-day average/.test(st[1].text) && /Nov 27 close/.test(st[1].text) && /133\.59/.test(st[1].text), st[1]);
    await a.page.click('#tab-crypto'); await a.page.waitForTimeout(150);
    const cr = await rows(a.page);
    ok('① 크립토: 종목마다 **가장 최근** 신호 (BTC = 11-29 Wait, 11-28 Buy 아님)', cr[0].state === 'Wait' && /Nov 29 close/.test(cr[0].text) && !/Older BTC/.test(cr[0].text), cr[0]);
    await a.page.click('#tab-forex'); await a.page.waitForTimeout(150);
    const fx = await rows(a.page);
    ok('① FX: USD/JPY 는 더 새 봉(11-27) 신호 · 금 = Sell', /Nov 27 close/.test(fx[1].text) && /newer/.test(fx[1].text) && fx[2].state === 'Sell', fx);
    const sc = await score(a.page);
    ok('① 성적표 = 채점된 RIGHT/WRONG 만 (SKIP·FLAT 제외): 주식 0/0 · 크립토 2/1 · FX 0/0 · 합계 2/1',
      JSON.stringify(sc) === JSON.stringify([['Stocks', '0', '0'], ['Crypto', '2', '1'], ['Forex', '0', '0'], ['All markets', '2', '1']]), sc);
    const note = await a.page.textContent('#scoreNote');
    ok('① 같은 날 같은 종목 신호(USD/JPY 2건)를 숨기지 않고 각주로 알린다', /USD\/JPY/.test(note) && /same day/i.test(note), note);
    const launch = await a.page.textContent('#launch');
    ok('① 기록 시작일 = 가장 이른 신호 날짜 (Nov 29, 2026) · 신호 수 10', /Nov 29, 2026/.test(launch) && /10 calls/.test(launch), launch);
    ok('① signals 는 GET 으로만 불렀다 · 페이지 에러 0', a.methods.length >= 1 && a.methods.every((m) => m === 'GET') && a.errs.length === 0, { m: a.methods, e: a.errs });
    await a.page.close();

    // ② 채점 0개 → 성적표 "—" + 다음 마감 안내
    const ROWS0 = ROWS.map((r) => ({ ...r, outcome: null }));
    const b = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await b.route((u) => !/^(http:\/\/localhost)/.test(String(u)), (rt) => /\/rest\/v1\/signals\?/.test(rt.request().url()) ? rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ROWS0) }) : rt.abort());
    await b.goto('http://localhost:' + server.address().port + '/signals.html'); await b.waitForTimeout(700);
    const sc0 = await score(b);
    ok('② 아직 채점 0개 → 성적표는 "—" (0 으로 꾸미지 않는다) + 첫 결과 안내', sc0.every((r) => r[1] === '—' && r[2] === '—') && /first results/i.test(await b.textContent('#scoreNote')), sc0);
    await b.close();

    // ③ 못 받음
    const c = await open('error');
    const ce = await rows(c.page);
    ok('③ 읽기 실패 → "Couldn\'t load" 안내 · 방향(Buy/Sell/Wait) 0개', /couldn.t load/i.test(await c.page.textContent('#roomHint')) && ce.every((r) => !/^(Buy|Sell|Wait)$/.test(r.state)), ce);
    await c.page.close();

    // ④ 받기 전 (응답 없음)
    const d = await open('hang');
    const dh = await rows(d.page);
    ok('④ 받기 전 = 비움 (가짜 "Starting soon" 없음 · 방향 0)', dh.every((r) => r.state === '' ) && !/Starting soon/.test(await d.page.textContent('#board')), dh);
    await d.page.close();
  } catch (e) { ok('실브라우저 실행', false, String(e.message).slice(0, 200)); }
  await browser.close(); server.close(); done();
})();
