#!/usr/bin/env node
// Alpha Fund 투자자 화면 (alpha.html) — 2026-12-01 사장님 "알파 펀드 가입자는 아주 심플하게 볼 수 있는 플랫폼" → 시안 승인.
// 1단계 계약 = **읽기 전용**:
//   · 숫자는 서버 값만 (pamm_investor_report · accounts.balance). 받기 전 = 비움 · 못 받음/모름 = — (0 으로 접지 않는다).
//   · 이 페이지는 돈을 옮기는 RPC 를 부르지 않는다 (pamm_join · pamm_leave · app_transfer · fx_* 호출 0 · 직접 쓰기 0).
//   · 돈을 localStorage 에 두지 않는다 (#5) · 난수 없음.
//   · 로그인 관문: 신원이 없으면 login.html 로 (복귀 토큰 "alpha" — 폐쇄 허용목록).
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const html = fs.readFileSync(path.join(REPO, 'alpha.html'), 'utf8'), login = fs.readFileSync(path.join(REPO, 'login.html'), 'utf8');
const code = html.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');

const rpcs = [...code.matchAll(/\.rpc\(\s*'([a-z_]+)'/g)].map((m) => m[1]);
ok('부르는 RPC 는 읽기 전용 둘뿐 (pamm_investor_report · pamm_health)', rpcs.slice().sort().join(',') === 'pamm_health,pamm_investor_report', rpcs.join(','));
ok('돈을 옮기는 호출 0: pamm_join · pamm_leave · app_transfer · fx_open/close · pushRequest', !/pamm_join|pamm_leave|app_transfer|fx_open|fx_close|pushRequest/.test(code));
ok('직접 쓰기 0: insert · update · upsert · delete 없음', !/\.(insert|update|upsert|delete)\s*\(/.test(code));
ok('돈을 localStorage 에 두지 않는다 (쓰는 것은 화면 선택 alpexa.acctType 하나뿐 · 지우는 것은 로그아웃의 신원뿐) · 난수 없음', (code.match(/localStorage\.setItem\(([^,]+),/g) || []).join('|') === "localStorage.setItem('alpexa.acctType'," && !/Math\.random/.test(code));
ok('미가격이면 0 으로 접지 않는다 (value==null 분기) · 서버 실패는 — 로', /else if\(value==null\)\{/.test(code) && /function failed\(\)/.test(code));
ok('위험 고지: 손실 가능 · 과거 실적 문구 · 수익 약속 문구 없음', /You can lose money in this fund\./.test(html) && /Past results do not predict future returns\./.test(html) && !/guarante|risk.?free|assured|fixed return/i.test(html));
ok('로그인 관문 = 복귀 토큰 "alpha" · login.html 이 그 토큰을 alpha.html 로만 돌려보낸다', /sessionStorage\.setItem\("alpexa\.dest2","alpha"\)/.test(html) && /if\(dest2==='alpha'\) return 'alpha\.html';/.test(login));
const fxApp = fs.readFileSync(path.join(REPO, 'fx-app.html'), 'utf8');
ok('FX 앱은 진입 의도를 폐쇄 허용목록(deposit · withdraw · pamm)으로만 받고 1회 소비한다 · 주소(hash/query)로는 못 넣는다 · 손님이 누른 것과 같은 act() 만 부른다',
  /var go=sessionStorage\.getItem\('alpexa\.go'\)\|\|''; sessionStorage\.removeItem\('alpexa\.go'\);\s*if\(go==='deposit'\|\|go==='withdraw'\|\|go==='pamm'\)\{ act\('tab:account'\); act\('sheet:'\+go\); \}/.test(fxApp) && !/location\.(hash|search)[^;\n]*alpexa\.go/.test(fxApp)
  && /go\(enough\(\) \? 'pamm' : 'deposit'\)/.test(code) && /go\(last\.fund&&last\.fund\.mine \? 'pamm' : 'withdraw'\)/.test(code) && (code.match(/\bgo\(/g) || []).length === 3);
ok('세션 클라이언트는 alpexa-sync.js 것을 쓴다 (createClient 새로 만들지 않음 — 3곳 락스텝 유지)', /<script src="alpexa-sync\.js\?v=\d+"><\/script>/.test(html) && !/createClient\(/.test(html));

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} alpha-page — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png' };
  const server = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const ORIGIN = 'http://localhost:' + server.address().port;
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  const FUND = (mine, extra) => Object.assign({ fund_acct: 'FX-900001', name: 'Alpha', perf_fee_pct: 20, min_join: 100, status: 'active', nav: 1.086, nav_trade: 1.086, mine }, extra || {});
  const open = async (st, opt) => {
    const o = opt || {}, ctx = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, isMobile: !o.w, hasTouch: !o.w });
    const page = await ctx.newPage(), errs = [], writes = [], authPuts = [];
    page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
    await page.addInitScript((me) => { window.__ALPHA_POLL_MS = 200; try { if (me) localStorage.setItem('alpexa.me', JSON.stringify(me)); sessionStorage.setItem('alpexa.sessChecked', '1'); } catch (e) {}
      window.__seen = []; const tick = () => { const a = document.getElementById('app'), n = document.getElementById('num'); if (a && n && !a.classList.contains('wait')) { const v = n.textContent; if (!window.__seen.includes(v)) window.__seen.push(v); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); },
      o.noMe ? null : { custId: 'P-1234', name: 'Test Investor', email: 't@example.com', authId: 'u-1', accts: { fx: 'FX-123456', sports: 'SP-1', crypto: 'CR-1' } });
    page.on('request', (q) => { const u = q.url(); if (/\/auth\/v1\/user/.test(u) && q.method() === 'PUT') { authPuts.push(q.postData() || ''); return; }
      if (!/^http:\/\/localhost/.test(u) && q.method() !== 'GET' && !/\/rest\/v1\/rpc\/(pamm_investor_report|pamm_health)/.test(u)) writes.push(q.method() + ' ' + u.replace(/^https?:\/\/[^/]+/, '')); });
    await page.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), r => r.abort());   // 네트워크 0
    await page.route(/rest\/v1\/rpc\/pamm_investor_report/, (r) => { st.calls = (st.calls || 0) + 1; if (st.fail) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' });
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, cust: 'P-1234', funds: st.funds }) }); });
    await page.route(/rest\/v1\/rpc\/pamm_health/, (r) => st.health === null ? r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, funds: [{ fund_acct: 'FX-1', join_leave_locked: false }, { fund_acct: 'FX-900001', name: 'Alpha', join_leave_locked: st.locked !== false }] }) }));
    await page.route(/rest\/v1\/accounts/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ balance: st.cash == null ? 2500 : st.cash }]) }));
    await page.routeWebSocket(/.*/, (ws) => ws.close());
    await page.goto(ORIGIN + '/alpha.html', { waitUntil: 'load' }).catch(() => {});
    return { page, errs, writes, authPuts, ctx };
  };
  const S = (page) => page.evaluate(() => { const g = (id) => { const e = document.getElementById(id); return e ? e.textContent.trim().replace(/\s+/g, ' ') : ''; }, vis = (id) => { const e = document.getElementById(id); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; };
    const b = document.getElementById('addBtn').getBoundingClientRect();
    return { wait: document.getElementById('app').classList.contains('wait'), num: g('num'), chg: g('chg'), chgCls: document.getElementById('chg').className, note: vis('note') ? g('note') : '', facts: vis('facts'), title: g('sideT'), steps: vis('steps') ? [...document.querySelectorAll('#steps li')].map((l) => (l.className || '-') + ':' + l.querySelector('b').textContent + (l.querySelector('span').textContent ? '/' + l.querySelector('span').textContent : '')).join(' | ') : '', rows: [...document.querySelectorAll('#rows > div')].filter((d) => getComputedStyle(d).display !== 'none').map((d) => [...d.children].map((c) => c.textContent).join('=')).join(' | '), add: g('addBtn'), out: vis('outBtn'), numFit: document.getElementById('num').getBoundingClientRect().width <= document.getElementById('L').clientWidth + 1, basis: g('fBasis'), cash: g('fCash'), seen: window.__seen.join(' , '),
      numW: +getComputedStyle(document.getElementById('num')).fontWeight, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, btnIn: b.top >= 0 && b.bottom <= innerHeight, bg: getComputedStyle(document.body).backgroundColor,
      money: Object.keys(localStorage).filter((k) => /balance|holding|position|cash|pamm|fund/i.test(k)).join(','), url: location.pathname }; });
  const until = async (page, fn, ms) => { const t = Date.now(); for (;;) { const s = await S(page).catch(() => null); if ((s && fn(s)) || Date.now() - t > (ms || 4000)) return s; await page.waitForTimeout(60); } };
  try {
    const A = { funds: [FUND({ units: 9596.0081, basis: 10000, value: 10421.26, pnl: 421.26, hwm: 1.0421 })] }, a = await open(A);
    const a1 = await until(a.page, (x) => !x.wait && /10,421/.test(x.num));
    ok('참여 중: 큰 숫자 = 서버의 내 지분 가치 $10,421.26 · 가는 굵기 · 검정 바탕', a1.num === '$10,421.26' && a1.numW <= 300 && a1.bg === 'rgb(0, 0, 0)', JSON.stringify({ num: a1.num, w: a1.numW }));
    ok('수익 칸 = 서버 pnl ÷ 원금 (+4.21%) · 오름 표시', a1.chg === '+4.21%' && /\bup\b/.test(a1.chgCls), JSON.stringify({ chg: a1.chg, cls: a1.chgCls }));
    ok('넣은 돈 · 추가 가능 금액도 서버 값 ($10,000 · $2,500)', a1.facts && a1.basis === '$10,000' && a1.cash === '$2,500', JSON.stringify({ b: a1.basis, c: a1.cash }));
    const a1b = await until(a.page, (x) => /Closed now/.test(x.rows));
    ok('투자 후: 제목 Your share · 단계 안내 없음 · 수수료 = 서버 값 · 열린 거래가 있으면 참여와 빼기가 닫혔다고 알린다 · Add · Withdraw', a1b.title === 'Your share' && a1b.steps === '' && a1b.rows === 'Performance fee=20% of new profit | Joins and withdrawals=Closed now' && a1b.add === 'Add' && a1b.out, JSON.stringify(a1b));
    A.locked = false; const a1c = await until(a.page, (x) => /=Open$/.test(x.rows)); ok('잠김이 풀리면 스스로 Open 으로 바뀐다 (다른 펀드의 상태와 섞이지 않는다)', /Joins and withdrawals=Open$/.test(a1c.rows), a1c.rows);
    ok('받기 전에는 숫자 자리가 비어 있다 — 눈에 보인 값은 실제 값뿐', a1.seen === '$10,421.26', a1.seen);
    A.funds = [FUND({ units: 9596.0081, basis: 10000, value: 9788.0, pnl: -212.0, hwm: 1.0421 })];
    const a2 = await until(a.page, (x) => /9,788/.test(x.num));
    ok('주기적으로 새로 읽는다 · 손실이면 − 기호와 내림 표시 (−2.12%)', a2.num === '$9,788.00' && a2.chg === '−2.12%' && /\bdown\b/.test(a2.chgCls) && A.calls >= 2, JSON.stringify({ num: a2.num, chg: a2.chg, calls: A.calls }));
    ok('모바일: 가로 스크롤 없음 · Add 버튼이 스크롤 없이 보인다 · 페이지 에러 0', a2.overflow <= 0 && a2.btnIn && a.errs.length === 0, JSON.stringify({ o: a2.overflow, btn: a2.btnIn, errs: a.errs }));
    const goOf = (page, id) => page.evaluate((id) => { const el = document.getElementById(id); el.addEventListener('click', (e) => e.preventDefault()); el.click(); const v = sessionStorage.getItem('alpexa.go'); sessionStorage.removeItem('alpexa.go'); return v; }, id);
    const g1 = { add: await goOf(a.page, 'addBtn'), out: await goOf(a.page, 'outBtn') };
    ok('Add / Withdraw 는 FX 앱의 해당 화면으로 바로 보낸다: 지분 있고 계좌 $2,500(최소 미만) → Add = 입금 · Withdraw = 펀드(환매)', g1.add === 'deposit' && g1.out === 'pamm', JSON.stringify(g1));
    ok('이 화면은 서버에 아무것도 쓰지 않는다 (쓰기 요청 0) · 돈을 localStorage 에 남기지 않는다', a.writes.length === 0 && a2.money === '', JSON.stringify({ writes: a.writes, money: a2.money }));
    await a.ctx.close();

    const b = await open({ funds: [FUND(null)], cash: 0 }); const b1 = await until(b.page, (x) => !x.wait && /Closed/.test(x.rows));
    ok('아직 참여 전: 세 단계 안내 — 1 돈 넣기($0 of $10,000) 가 지금 할 일 · 최소 금액 = 펀드 페이지와 같은 표시($10,000) · 버튼 Add money 하나 · $0.00 을 크게 띄우지 않는다', b1.title === 'Start here' && b1.steps === 'on:Add money/$0 of $10,000 | -:Join the fund/Closed now | -:See your share here/Any time' && /^Minimum to join=\$10,000 \| Performance fee=20% of new profit \| Joins=Closed now$/.test(b1.rows) && b1.add === 'Add money' && !b1.out && b1.seen === '', JSON.stringify(b1));
    const g2 = await goOf(b.page, 'addBtn'); ok('참여 전 · 계좌 $0: Add money = 입금 화면 · 가로 스크롤 없음 · 버튼이 스크롤 없이 보인다', g2 === 'deposit' && b1.overflow <= 0 && b1.btnIn, JSON.stringify({ g2, o: b1.overflow, btn: b1.btnIn }));
    await b.ctx.close();
    const b2 = await open({ funds: [FUND(null)], cash: 12000 }); const b3 = await until(b2.page, (x) => !x.wait && /Closed/.test(x.rows)); const g3 = await goOf(b2.page, 'addBtn'), g4 = await goOf(b2.page, 'outBtn');
    ok('참여 전 · 계좌에 최소 금액 이상($12,000): 1단계 끝 · 2단계가 지금 할 일 · 버튼 Join the fund = 펀드 참여 화면', g3 === 'pamm' && b3.add === 'Join the fund' && b3.steps === 'done:Add money/$12,000 ready | on:Join the fund/Closed now | -:See your share here/Any time', JSON.stringify({ g3, s: b3.steps, add: b3.add }));
    ok('참여 전이라도 계좌에 돈이 있으면 Withdraw 가 보이고 출금 화면으로 간다', b3.out && g4 === 'withdraw', JSON.stringify({ out: b3.out, g4 }));
    await b2.ctx.close();

    const c = await open({ funds: [FUND({ units: 9596.0081, basis: 10000, value: null, pnl: null, hwm: 1.0421 }, { nav: null })] }); const c1 = await until(c.page, (x) => !x.wait);
    ok('값을 모를 때(미가격): — 와 안내 · $0 으로 보이지 않는다 · 원금은 그대로 보인다', c1.num === '—' && /cannot be priced/.test(c1.note) && !/\$0/.test(c1.seen) && c1.basis === '$10,000' && c1.chg === '—', JSON.stringify({ num: c1.num, seen: c1.seen, note: c1.note }));
    await c.ctx.close();

    const d = await open({ fail: true, funds: [] }); const d1 = await until(d.page, (x) => !x.wait);
    ok('서버에서 못 받으면: 숫자 대신 — 와 안내 한 줄 (지어내지 않는다 · 에러 0)', d1.num === '—' && /Could not reach the server/.test(d1.note) && !/\d/.test(d1.seen) && d.errs.length === 0, JSON.stringify({ num: d1.num, seen: d1.seen, errs: d.errs }));
    await d.ctx.close();

    const u = await open({ funds: [FUND(null)], cash: 0, health: null }); const u1 = await until(u.page, (x) => !x.wait); await u.page.waitForTimeout(300); const u2 = await S(u.page);
    ok('참여 상태를 못 받으면 — 로 (열렸다고도 닫혔다고도 하지 않는다) · 나머지는 그대로', /Joins=—$/.test(u2.rows) && !/Closed|Open/.test(u2.steps) && u1.add === 'Add money' && u.errs.length === 0, JSON.stringify({ r: u2.rows, s: u2.steps }));
    await u.ctx.close();
    for (const [w, h] of [[390, 844], [1440, 900], [1024, 768]]) { const q = await open({ funds: [FUND({ units: 1, basis: 1250000.5, value: 1302555.75, pnl: 52555.25, hwm: 1 })], cash: 250000.25 }, w > 500 ? { w, h } : {}); const q1 = await until(q.page, (x) => /1,302,555/.test(x.num));
      ok(`${w}px: 백만 달러가 넘어도 숫자가 칸 안 · 가로 스크롤 없음 · 버튼이 보인다`, q1.numFit && q1.overflow <= 0 && q1.btnIn && await q.page.evaluate(() => [...document.querySelectorAll('#facts div')].every((d) => d.scrollWidth <= d.clientWidth + 1)), JSON.stringify({ fit: q1.numFit, o: q1.overflow, b: q1.btnIn })); await q.ctx.close(); }

    const e = await open({ funds: [] }, { noMe: true }); await e.page.waitForURL(/login\.html/, { timeout: 5000 }).catch(() => {});
    const e1 = await e.page.evaluate(() => ({ path: location.pathname, tok: sessionStorage.getItem('alpexa.dest2') })).catch(() => ({}));
    ok('신원이 없으면 로그인으로 보낸다 (복귀 토큰 alpha)', /login\.html$/.test(e1.path || '') && (e1.tok === 'alpha' || e1.tok === null), JSON.stringify(e1));
    await e.ctx.close();

    const p = await open({ funds: [FUND({ units: 9596.0081, basis: 10000, value: 10421.26, pnl: 421.26, hwm: 1.0421 })] }, { w: 1440, h: 900 }); const p1 = await until(p.page, (x) => !x.wait && /10,421/.test(x.num));
    const col = await p.page.evaluate(() => { const l = document.getElementById('L').getBoundingClientRect(), r = document.getElementById('R').getBoundingClientRect(); return { side: r.left > l.right, wide: r.right - l.left > 1000 }; });
    ok('PC: 로그인 화면처럼 왼쪽 숫자 · 오른쪽 버튼, 화면을 넓게 쓴다', col.side && col.wide, JSON.stringify(col));
    await p.page.click('#menuBtn'); const m1 = await p.page.evaluate(() => ({ open: document.getElementById('menu').classList.contains('open'), trade: document.getElementById('tradeLink').getAttribute('href'), who: document.getElementById('who').textContent }));
    ok('PC: 가로 스크롤 없음 · 메뉴가 열린다 · 거래 화면 전환은 메뉴 안에만 (PC = webtrade) · 페이지 에러 0', p1.overflow <= 0 && m1.open && m1.trade === 'webtrade.html' && /Test Investor/.test(m1.who) && p.errs.length === 0, JSON.stringify({ m1, errs: p.errs }));
    await p.page.click('#tradeLink'); await p.page.waitForURL(/webtrade\.html/, { timeout: 9000 }).catch(() => {});
    const sw = await p.page.evaluate(() => ({ path: location.pathname, type: localStorage.getItem('alpexa.acctType') })).catch(() => ({}));
    ok('"Switch to trading account": 이 기기의 계좌 종류가 self 로 바뀌고 거래 화면으로 간다 · 서버에는 내 계정의 acct_type 만 바꾸려 한다(돈 쓰기 0)', /webtrade\.html$/.test(sw.path || '') && sw.type === 'self' && p.writes.length === 0 && p.authPuts.every((b) => /"acct_type":"self"/.test(b) && !/password|email/.test(b)), JSON.stringify({ sw, puts: p.authPuts, writes: p.writes }));
    await p.ctx.close();
  } catch (e) { ok('실브라우저 측정', false, String(e.message).slice(0, 260)); }
  await browser.close(); server.close(); done();
})();
