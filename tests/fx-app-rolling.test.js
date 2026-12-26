#!/usr/bin/env node
// FX 모바일 앱 — 숫자를 넣는 곳 전부 롤링 (2026-12-26 사장님 "모바일에 숫자 기입하는 부분 전부 롤링으로" → 시안 "3-B로 진행해").
// 불변식: **롤링은 보여주기만 한다.** 주문·청산·입출금에 실리는 값은 예전처럼 S.lots/S.limitPx/S.pVol/S.amt … 하나뿐이고,
//         멈춘 화면 숫자 = 그 값 = 서버로 가는 값. 숫자가 도는 중에 눌러도 새 값이 나간다. 확인 버튼 글자는 돌지 않는다(바로 최종 금액).
// 큰 숫자에 바로 치기(3-B): 치는 칸은 투명하게 겹쳐 있는 진짜 input. 못 받는 값은 지어내지 않고 친 글자 그대로 빨갛게 보인다.
const fs = require('fs'), path = require('path'), http = require('http'); const REPO = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const src = fs.readFileSync(path.join(REPO, 'fx-app.html'), 'utf8');
ok('확인 버튼(.cta) · Sell/Buy 버튼에는 롤링을 쓰지 않는다 — 최종 금액이 바로 보인다', !/class="(cta|btn)[^"]*"[^;]{0,220}rollNum\(/.test(src) && !/function fundCta\(\)[\s\S]{0,400}rollNum/.test(src) && /function rollNum\(/.test(src));
ok('롤링 함수는 S 를 쓰지 않는다 (표시 전용) · 서버 호출 없음', (() => { const m = src.match(/\/\/ ── 롤링 숫자[\s\S]*?\/\/ ── 롤링 숫자 끝/); return !!m && !/\bS\.[a-zA-Z]+\s*=[^=]/.test(m[0]) && !/rpc\(|\.from\(/.test(m[0]); })());

function findChromium() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter(x => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const f = path.join(base, d, c); if (fs.existsSync(f)) return f; } } catch (_) {}
  return null;
}
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
if (!chromium || !exe) { console.log('⏭️  SKIP fx-app-rolling headless (no playwright/chromium)'); console.log(fail ? `\n🔴 fx-app-rolling FAIL — ${fail}건` : '\n🟢 fx-app-rolling — 소스 핀 초록 (헤드리스 생략)'); process.exit(fail ? 1 : 0); }

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript' };
function serve(port) { return new Promise(res => { const s = http.createServer((req, rq) => { let p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(REPO, p);
  if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rq.writeHead(404); rq.end('nf'); return; }
  rq.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); rq.end(fs.readFileSync(fp)); }); s.listen(port, () => res(s)); }); }

// 스텁 데이터 — 화면 숫자를 여기서 재계산해 대조한다
const FEED = { EURUSD: { mid: 1.15979, spr: 0.6 }, GBPUSD: { mid: 1.35216, spr: 0.8 }, USDJPY: { mid: 146.812, spr: 1.0 }, XAUUSD: { mid: 4348.90, spr: 30 }, AUDUSD: { mid: 0.66341, spr: 0.8 }, USDCHF: { mid: 0.79602, spr: 0.8 }, USDCAD: { mid: 1.38115, spr: 1.0 }, NZDUSD: { mid: 0.59873, spr: 1.0 }, EURGBP: { mid: 0.85768, spr: 1.0 }, EURJPY: { mid: 170.258, spr: 1.6 }, GBPJPY: { mid: 198.511, spr: 2.0 }, XAGUSD: { mid: 52.398, spr: 30 }, SPACEX: { mid: 155.11, spr: 0 }, BTCUSD: { mid: 116980, spr: 1.4 } };
const PAMM = { ok: true, cust: 'C-1', funds: [
  { fund_acct: 'FX-850261', name: 'Alpha', perf_fee_pct: 20, min_join: 100, status: 'active', nav: 2.2329, ret: 1.2329, unpriced: 0, is_manager: false, mine: { units: 100, basis: 100, value: 223.29, pnl: 123.29 } },
  { fund_acct: 'FX-900001', name: 'Beta', perf_fee_pct: 15, min_join: 250, status: 'active', nav: 1.01, ret: 0.01, unpriced: 0, is_manager: false, mine: null } ] };
// fx_specs (class + contract truth, read at runtime like webtrade) — SPACEX is a STOCK held on the same FX account
const SPECS = [{ symbol: 'SPACEX', cls: 'STOCK', contract: 1 }, { symbol: 'BTCUSD', cls: 'CRYPTO', contract: 1 }, { symbol: 'EURUSD', cls: 'FX', contract: 100000 }, { symbol: 'USDJPY', cls: 'FX', contract: 100000 }, { symbol: 'XAUUSD', cls: 'FX', contract: 100 }];
const CLS = Object.fromEntries(SPECS.map(x => [x.symbol, x.cls]));
const MARKS = { EURUSD: 0.2 };
const CASH = 12341.10;
const POS = [
  { local_id: 'P1', symbol: 'EURUSD', side: 'BUY', size: 0.10, open_price: 1.15712, pnl: 0, status: 'open', meta: { sl: 1.152, tp: 1.165, swap: -0.42 } },
  { local_id: 'P2', symbol: 'USDJPY', side: 'SELL', size: 0.20, open_price: 147.100, pnl: 0, status: 'open', meta: {} },
  { local_id: 'P3', symbol: 'SPACEX', side: 'BUY', size: 2.00, open_price: 150.00, pnl: 0, status: 'open', meta: {} },   // 2026-09-17 결함: FX 계약 10만으로 곱해 $1,022,000 로 보였다
];
const stubFn = `() => {
  const FEED = ${JSON.stringify(FEED)}, MARKS = ${JSON.stringify(MARKS)}, CASH = ${CASH}, POS = ${JSON.stringify(POS)}, SPECS = ${JSON.stringify(SPECS)}, PAMM = ${JSON.stringify(PAMM)};
  window.__rpcCalls = 0;
  const q = (t) => { const o = { _t: t, select: () => o, eq: () => o, order: () => o, in: () => o, limit: () => o,
    then: (res) => res(o._data()), _data: () => {
      if (t === 'prices') return { data: Object.keys(FEED).map(s => ({ symbol: s, mid: FEED[s].mid, spr_pts: FEED[s].spr })) };
      if (t === 'pricing_marks') return { data: Object.keys(MARKS).map(s => ({ symbol: s, markup_pts: MARKS[s] })) };
      if (t === 'accounts') return { data: [{ balance: CASH }] };
      if (t === 'positions') return { data: POS };
      if (t === 'fx_specs') return { data: SPECS };
      if (t === 'fx_pending') return { data: [{ local_id: 'O1', symbol: 'EURUSD', side: 'BUY', size: 0.1, otype: 'LIMIT', trigger: 1.155, sl: 0, tp: 0, status: 'pending', created_at: new Date().toISOString() }] };
      if (t === 'settlements') return { data: [{ local_id: 'H1', ticket: 'FX-1', symbol: 'GBPUSD', stake: 0.2, pnl: -44, detail: 'BUY 0.20 @ 1.35410 → 1.35190 SL', created_at: new Date().toISOString() }] };
      if (t === 'requests') { if (o._ins && o._ins.type === 'withdraw' && o._ins.amount > CASH) return { error: { message: 'Amount plus pending withdrawals ($0) exceeds your withdrawable balance (max $' + CASH + ')' } };   // guard_withdraw_request 트리거
        return { data: [{ local_id: 'D0', type: 'deposit', amount: 500, status: 'approved', network: 'bank', created_at: new Date(Date.now() - 86400e3).toISOString() }] }; }
      return { data: [] }; } };
    o.insert = o.update = o.upsert = o.delete = (row) => { window.__writeCalls = (window.__writeCalls||0) + 1; window.__writeLog = (window.__writeLog||[]).concat([{ t, row }]); o._ins = row; return o; };
    return o; };
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'auth-1' } } } }), signOut: async (o) => { try { sessionStorage.setItem('__signOut', JSON.stringify(o || {})); } catch (e) {} return {}; },
      updateUser: async (a) => { window.__pwLog = (window.__pwLog || []).concat([a]); return { data: {}, error: null }; } },
    rpc: async (name, args) => { window.__rpcLog = window.__rpcLog || []; window.__rpcLog.push({ name, args });
      if (name === 'pamm_investor_report') { window.__pammCalls = (window.__pammCalls||0) + 1; return { data: PAMM, error: null }; }
      await new Promise(r => setTimeout(r, 60));   // real network latency → double-tap window
      if (name === 'fx_open' && args.p_symbol === 'USDCHF') return new Promise(() => {});   // 응답 없이 매달리는 요청 (폰 네트워크) — busy 잠금 해제 검증용
      if (name === 'fx_open') return { data: args.p_symbol === 'GBPUSD' ? { ok: false, error: 'insufficient margin', code: 'MARGIN', required: 1234.5, free: 100 } : { ok: true, open: args.p_requested_price, local_id: args.p_local_id }, error: null };
      if (name === 'fx_close') return { data: { ok: true, close: 1.15975, pnl: 26.3 }, error: null };
      if (name === 'fx_close_partial') return { data: { ok: true, close: 1.15975, pnl: 12.34, closed: args.p_size, remaining: +(0.10 - args.p_size).toFixed(2) }, error: null };
      if (name === 'fx_modify' || name === 'fx_modify_pending' || name === 'fx_place_pending' || name === 'fx_cancel_pending') return { data: { ok: true }, error: null };
      if (name === 'pamm_join') return { data: { ok: true, units: 111.97, nav: 2.2329 }, error: null };
      if (name === 'pamm_leave') return { data: { ok: true, gross: 223.29, fee: 0, net: 223.29, nav: 2.2329 }, error: null };
      if (name === 'app_transfer') return { data: args.p_amount > CASH ? { ok: false, error: 'insufficient balance', balance: CASH } : { ok: true, ref: args.p_ref }, error: null };
      window.__rpcCalls++; return { data: { ok: false, error: 'unexpected rpc ' + name }, error: null }; },
    functions: { invoke: async () => ({ error: { message: 'stub' } }) },
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
    from: q }) };
  localStorage.setItem('alpexa.me', JSON.stringify({ custId: 'C-1', name: 'Test User', email: 'boss@x.com', accts: { fx: 'FX-850261', crypto: 'CR-1', sports: 'SP-1' } }));
  sessionStorage.setItem('alpexa.sessChecked', '1');
  localStorage.removeItem('rh.oneClick'); localStorage.removeItem('rh.oneClickAck'); localStorage.removeItem('rh.mask'); localStorage.removeItem('rh.theme');
}`;

const fmt = (v) => '$' + v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

(async () => {
  const server = await serve(0), PORT = server.address().port, browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  const open = async (w, h, reduce) => { const page = await browser.newPage({ viewport: { width: w, height: h } }); if (reduce) await page.emulateMedia({ reducedMotion: 'reduce' }); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.route((u) => !/localhost/.test(String(u)), (r) => r.abort()); await page.route('**/vendor/supabase.min.js*', (r) => r.abort());
    await page.addInitScript(new Function('return ' + stubFn)()); await page.goto(`http://localhost:${PORT}/fx-app.html`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__rh && window.__rh.ready, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(150); return { page, errs }; };
  // 눈에 보이는 숫자 = 자리마다 창 안에 와 있는 글자 (실제 그려진 띠의 위치로 읽는다). 도는 중인 자리는 ~
  const see = (page, k) => page.evaluate((k) => { const n = document.querySelector('rl-n[data-num="' + k + '"]'); if (!n) return null;
    return { text: n.textContent, see: [...n.children].map((e) => { if (e.tagName !== 'RL-D') return e.textContent; const c = getComputedStyle(e, '::before'), m = new DOMMatrix(c.transform), v = -m.m42 / e.getBoundingClientRect().height; return Math.abs(v - Math.round(v)) < 0.02 ? String(Math.round(v)) : '~'; }).join('').replace(/\u00a0/g, ' ') }; }, k);
  const S = (page, k) => page.evaluate((k) => window.__rh[k], k), rpcs = (page, n) => page.evaluate((n) => (window.__rpcLog || []).filter((x) => x.name === n).map((x) => x.args), n), W = (page) => page.evaluate(() => window.__writeLog || []);
  const go = async (page, a) => { await page.evaluate((a) => act(a), a); await page.waitForTimeout(60); };
  const settle = (page) => page.waitForTimeout(650);
  const a = await open(390, 844), p = a.page;

  // ── ① − + 버튼: 수량 · 지정가 · 손절 · 익절 ──
  await go(p, 'open:EURUSD'); await settle(p);
  let v = await see(p, 'lots'); ok('주문 화면 수량이 롤링 숫자다 (0.10)', !!v && v.see === '0.10' && v.text === '0.10', JSON.stringify(v));
  if (!v) { ok('이하 생략 — 롤링 숫자가 없다', false); await browser.close(); server.close(); console.log(`\n🔴 fx-app-rolling — ${pass} pass, ${fail} fail`); process.exit(1); }
  await p.locator('.foot .lots b[data-act="lots:+"]').click(); let m1; for (let i = 0; i < 12; i++) { m1 = await see(p, 'lots'); if (m1.see.includes('~')) break; await p.waitForTimeout(20); } await settle(p); v = await see(p, 'lots');
  ok('+ 를 누르면 바뀐 자리만 돈다 (0.1~ → 0.11) · 글자는 바로 새 값', m1.text === '0.11' && m1.see === '0.1~' && v.see === '0.11' && (await S(p, 'lots')) === 0.11, JSON.stringify([m1, v]));
  await p.evaluate(() => { window.__rh.lots = 9.99; render(true); }); await settle(p); await go(p, 'lots:+'); const m2 = await see(p, 'lots'); await settle(p); v = await see(p, 'lots');
  ok('자릿수가 늘어도 이어서 돈다 (9.99 → 10.00)', m2.text === '10.00' && m2.see.includes('~') && v.see === '10.00', JSON.stringify([m2, v]));
  await go(p, 'lots:-'); await settle(p); v = await see(p, 'lots'); ok('자릿수가 줄어도 맞는다 (10.00 → 9.99)', v.see === '9.99' && v.text === '9.99', JSON.stringify(v));
  { const bb = await p.locator('.foot .lots b[data-act="lots:-"]').boundingBox(); await p.mouse.move(bb.x + 18, bb.y + 18); await p.mouse.down(); await p.waitForTimeout(1300); await p.mouse.up(); await settle(p); v = await see(p, 'lots'); const s = await S(p, 'lots');
    ok('길게 누르면 빠르게 돌고, 멈춘 숫자 = 실제 수량', s < 9.8 && v.see === s.toFixed(2), JSON.stringify([v, s])); }
  await p.evaluate(() => { window.__rh.lots = 0.1; render(true); }); await go(p, 'sltp'); await go(p, 'sl:-'); await go(p, 'tp:+'); await settle(p);
  { const sl = await see(p, 'sl'), tp = await see(p, 'tp'), st = await p.evaluate(() => [window.__rh.slPx.toFixed(5), window.__rh.tpPx.toFixed(5)]); ok('손절 · 익절: 화면 숫자 = 실제 값', sl.see === st[0] && tp.see === st[1], JSON.stringify([sl, tp, st])); }
  await go(p, 'otype:LIMIT'); await go(p, 'lim:-'); await settle(p); const lim = await see(p, 'lim');
  ok('지정가: 화면 숫자 = 실제 값', lim.see === (await S(p, 'limitPx')).toFixed(5), JSON.stringify(lim));
  await go(p, 'lots:+'); await go(p, 'lim:-'); const lp = await p.evaluate(() => [window.__rh.lots, window.__rh.limitPx]); await go(p, 'order:BUY:EURUSD'); await p.locator('.sheet .cta').click(); await p.waitForTimeout(200);
  { const r = await rpcs(p, 'fx_place_pending'); ok('대기 주문에 실린 수량 · 가격 = 화면 값 그대로', r.length === 1 && r[0].p_size === lp[0] && r[0].p_trigger === lp[1], JSON.stringify([r, lp])); }
  await go(p, 'otype:MARKET'); await go(p, 'sheet:'); await go(p, 'lots:+'); const lz = await S(p, 'lots'); await go(p, 'order:SELL:EURUSD'); await p.locator('.sheet .cta').click(); await p.waitForTimeout(250);
  { const r = await rpcs(p, 'fx_open'); ok('숫자가 도는 중에 주문해도 새 수량이 나간다', r.length === 1 && r[0].p_size === lz, JSON.stringify([r, lz])); }

  // ── ② 수량 직접 입력 (큰 숫자에 바로 치기) ──
  await go(p, 'sheet:lots'); await settle(p); v = await see(p, 'lotIn'); ok('수량 시트: 큰 숫자 = 지금 수량 · 회색 입력칸 없음', v && v.see === lz.toFixed(2) && (await p.locator('.sheet .fld').count()) === 0, JSON.stringify(v));
  await p.locator('.sheet .bign').click(); await p.keyboard.type('2.5', { delay: 30 }); await settle(p); v = await see(p, 'lotIn');
  ok('숫자를 누르고 치면 처음 값이 지워지고 새로 들어간다 (2.5 → 2.50) · Set 전에는 수량 그대로', v.see === '2.50' && (await S(p, 'lots')) === lz, JSON.stringify([v, await S(p, 'lots')]));
  { const g = await p.evaluate(() => [...document.querySelectorAll('rl-n[data-num="lotIn"] > *')].map((e) => e.classList.contains('g') ? 'g' : '-').join('')), c = await p.evaluate(() => { const e = document.querySelector('.bign .cl, .bign .cr'); return e && getComputedStyle(e, '::after').display; }); ok('안 친 자리는 회색 · 커서는 친 데까지', g === '---g' && c && c !== 'none', JSON.stringify([g, c])); }
  await p.keyboard.type('55'); await p.waitForTimeout(60);
  { const bad = await p.evaluate(() => [document.querySelector('rl-n[data-num="lotIn"]').textContent, document.querySelector('.bign').classList.contains('bad')]); await p.locator('.sheet .cta').click(); await p.waitForTimeout(80);
    ok('못 받는 수량(2.555)은 반올림해 보여주지 않는다 — 친 글자 그대로 빨갛게 · Set 하면 안내만', bad[0] === '2.555' && bad[1] === true && (await S(p, 'lots')) === lz && (await p.locator('#lotIn').count()) === 1, JSON.stringify(bad)); }
  await go(p, 'lotchip:0.5'); await settle(p); v = await see(p, 'lotIn'); await p.locator('.sheet .cta').click(); await p.waitForTimeout(80);
  ok('칩 0.50 → 큰 숫자도 0.50 → Set → 수량 0.5', v.see === '0.50' && (await S(p, 'lots')) === 0.5, JSON.stringify(v));

  // ── ③ 일부 닫기 · 손절/익절 고치기 · 따라가는 손절 ──
  await go(p, 'tab:activity'); await go(p, 'sheet:pclose:P1'); await settle(p); await p.locator('.sheet .lots b[data-act="pvol:+"]').click(); await settle(p);
  { const both = await p.evaluate(() => [...document.querySelectorAll('rl-n[data-num="pvol"]')].map((e) => e.textContent)); v = await see(p, 'pvol'); ok('일부 닫기: 큰 숫자와 버튼 사이 숫자가 같다 (0.06)', both.length === 2 && both.every((x) => x === '0.06') && v.see === '0.06', JSON.stringify([both, v])); }
  { const bb = await p.locator('.sheet .lots b[data-act="pvol:-"]').boundingBox(); await p.mouse.move(bb.x + 18, bb.y + 18); await p.mouse.down(); await p.waitForTimeout(620); const mid = await p.evaluate(() => [window.__rh.pVol.toFixed(2)].concat([...document.querySelectorAll('rl-n[data-num="pvol"]')].map((e) => e.textContent))); await p.mouse.up(); await p.waitForTimeout(60); ok('누르고 있는 동안에도 두 숫자가 같이 움직인다', new Set(mid).size === 1 && mid.length === 3, JSON.stringify(mid)); }
  await go(p, 'pvolset:0.25'); const pv = await S(p, 'pVol'); await p.locator('.sheet .cta').click(); await p.waitForTimeout(250);
  { const r = await rpcs(p, 'fx_close_partial'); ok('일부 닫기에 실린 수량 = 화면 값', r.length === 1 && r[0].p_size === pv, JSON.stringify([r, pv])); }
  await go(p, 'sheet:sltp:pos:P1'); await go(p, 'msl:-'); await go(p, 'mtp:+'); await settle(p);
  { const x = await see(p, 'msl'), y = await see(p, 'mtp'), s = await p.evaluate(() => [window.__rh.mSl, window.__rh.mTp]); await p.locator('.sheet .cta').click(); await p.waitForTimeout(200); const r = (await rpcs(p, 'fx_modify')).slice(-1)[0] || {};
    ok('손절/익절 고치기: 화면 = 저장되는 값', x.see === s[0].toFixed(5) && y.see === s[1].toFixed(5) && r.p_sl === s[0] && r.p_tp === s[1], JSON.stringify([x, y, s, r])); }
  await go(p, 'trailopen:P1'); await go(p, 'tdist:+'); await settle(p); { const x = await see(p, 'tdist'), s = await p.evaluate(() => trailLabel('EURUSD', window.__rh.tDist)); ok('따라가는 손절 간격 (… pips)', x.see === s && /pips$/.test(s), JSON.stringify([x, s])); }
  await go(p, 'sheet:');

  // ── ④ 금액: 입금 · 출금 · 이체 · 펀드 ──
  for (const k of ['deposit', 'withdraw', 'transfer']) { await go(p, 'sheet:' + k); await settle(p); const z = await see(p, 'amtIn'), zg = await p.evaluate(() => [...document.querySelectorAll('rl-n[data-num="amtIn"] rl-d')].every((e) => e.classList.contains('g')));
    await p.locator('.sheet .bign').click(); await p.keyboard.type('1250.5', { delay: 25 }); await settle(p); const y = await see(p, 'amtIn'), s = await S(p, 'amt'), foc = await p.evaluate(() => document.activeElement.id), cta = await p.locator('.sheet .cta').last().innerText();
    ok(`${k}: 처음 $0.00 은 회색 · 치면 $1,250.50 · 실제 값 1250.5 · 버튼 금액 같음 · 키보드 유지`, z.see === '$0.00' && zg && y.see === '$1,250.50' && s === 1250.5 && foc === 'amtIn' && /\$1,250\.50/.test(cta), JSON.stringify([z, zg, y, s, foc, cta]));
    await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace'); await settle(p); const b = await see(p, 'amtIn'); ok(`${k}: 지우면 $125.00`, b.see === '$125.00' && (await S(p, 'amt')) === 125, JSON.stringify(b));
    await go(p, 'amtset:500'); await settle(p); const c = await see(p, 'amtIn'); await p.locator('.sheet .bign').click(); await p.keyboard.type('0'); await p.waitForTimeout(60); const c2 = await S(p, 'amt'), val = await p.locator('#amtIn').inputValue();
    ok(`${k}: 칩 $500 → 큰 숫자 · 치는 값 · 실제 값이 늘 같다`, c.see === '$500.00' && +val === c2 && (await see(p, 'amtIn')).text === fmt(c2), JSON.stringify([c, c2, val]));
    await go(p, 'sheet:'); }
  await go(p, 'sheet:deposit'); await p.locator('.sheet .bign').click(); await p.keyboard.type('777'); const n0 = (await W(p)).length; await p.locator('.sheet .cta').last().click(); await p.waitForTimeout(250);
  { const w = await W(p), r = (w[w.length - 1] || {}).row || {}; ok('입금 요청에 실린 금액 = 친 금액 (777)', w.length === n0 + 1 && r.amount === 777 && r.type === 'deposit', JSON.stringify(r)); }
  await go(p, 'tab:account'); await p.waitForTimeout(200); await go(p, 'sheet:pjoin:FX-900001'); await settle(p);
  { const x = await see(p, 'pamtIn'); ok('펀드 참여: 큰 숫자 하나 ($250.00) · 같은 금액이 두 번 안 나온다', x.see === '$250.00' && (await p.locator('.sheet .amt').count()) === 0 && (await p.locator('.sheet .bign').count()) === 1, JSON.stringify(x)); }
  await p.locator('.sheet .bign').click(); await p.keyboard.type('300'); await p.locator('.sheet b[data-act="amt:+"]').click(); await settle(p);
  { const x = await see(p, 'pamtIn'), val = await p.locator('#pamtIn').inputValue(); ok('친 다음 + 를 눌러도 숨은 입력칸까지 같은 값 (350) — 다음 글자가 옛 값에 붙지 않는다', x.see === '$350.00' && val === '350' && (await S(p, 'amt')) === 350, JSON.stringify([x, val])); }
  await p.locator('.sheet .cta').click(); await p.waitForTimeout(250); { const r = await rpcs(p, 'pamm_join'); ok('펀드 참여에 실린 금액 = 화면 값 (350)', r.length === 1 && r[0].p_usd === 350, JSON.stringify(r)); }
  ok('페이지 에러 0', a.errs.length === 0, a.errs.join(' | ')); await p.close();

  // ── ⑤ 좁은 폰 · 큰 금액 · 움직임 줄이기 ──
  const b = await open(320, 640, true), q = b.page;
  for (const [sh, id] of [['deposit', 'amtIn'], ['pjoin:FX-900001', 'pamtIn']]) { if (/pjoin/.test(sh)) { await go(q, 'tab:account'); await q.waitForTimeout(200); } await go(q, 'sheet:' + sh); await q.locator('#' + id).fill('12345678.99'); await q.waitForTimeout(80);
    const r = await q.evaluate(() => { const n = document.querySelector('.bign rl-n').getBoundingClientRect(), l = document.querySelector('.bign').getBoundingClientRect(); return { n: [n.left, n.right], l: [l.left, l.right], o: document.documentElement.scrollWidth - innerWidth, h: l.height }; });
    ok(`320px ${sh.split(':')[0]}: $12,345,678.99 도 칸 안 · 가로 넘침 없음 · 누르는 높이 44px 이상`, r.n[0] >= r.l[0] - 1 && r.n[1] <= r.l[1] + 1 && r.l[1] <= 320 && r.o <= 0 && r.h >= 44, JSON.stringify(r)); await go(q, 'sheet:'); }
  await go(q, 'open:EURUSD'); await go(q, 'lots:+'); { const x = await see(q, 'lots'); ok('움직임 줄이기 설정이면 돌지 않고 바로 바뀐다', x.see === '0.11', JSON.stringify(x)); }
  { const r = await q.evaluate(() => [...document.querySelectorAll('.foot .lotrow')].every((e) => e.scrollWidth <= e.clientWidth + 1)); ok('320px: 주문 줄이 칸을 넘지 않는다', r); }
  ok('페이지 에러 0 (좁은 폰)', b.errs.length === 0, b.errs.join(' | '));
  await browser.close(); server.close(); console.log(`\n${fail ? '🔴' : '🟢'} fx-app-rolling — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('🔴 fx-app-rolling crashed: ' + e.message); process.exit(1); });
