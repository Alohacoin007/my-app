#!/usr/bin/env node
// 웹트레이더 펀드(PAMM) 투자 금액 창 (2026-12-10 사장님 시안 승인 "펀드 투자 시안 실행해").
// 예전: 브라우저 기본 입력 창(prompt — "alpexa-fx.com says …") → 지금: 터미널 확인 창과 같은 디자인의 금액 창(webtrade.html 의 wtDialog 금액 모드 · window.wtAmount).
// 🔒 돈 불변식: **창은 숫자만 돌려준다.** 돈은 PammTab 의 `pamm_join(p_ref, p_fund, p_usd)` 서버 호출 한 번으로만 움직이고(그 줄은 바꾸지 않았다),
//    취소·Esc·바깥 누르기·틀린 금액이면 숫자가 나가지 않아 호출이 0 이다. 최소 금액·잔고 검사는 안내일 뿐 — 진짜 관문은 서버.
// 계약: 정보 두 칸(FX balance · Minimum) · 큰 금액 칸 · 안내 한 줄 · 빠른 버튼(Min/Half/All) · 실행 버튼은 금액이 맞을 때만 켜지고 금액을 글자로 보여 준다.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(process.env.WT_SRC || path.join(__dirname, '..', 'webtrade.html'), 'utf8');   // 실브라우저 부분은 webtrade.html 의 창 스타일·스크립트만 떼어 돌린다
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} webtrade-fund-amount: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); };
const pamm = (src.match(/function PammTab\(\{ acct \}\)\{[\s\S]*?\n\}\n/) || [''])[0], join = (pamm.match(/if\(kind==='join'\|\|kind==='add'\)\{[\s\S]*?\} else if\(kind==='redeem'\)/) || [''])[0];
ok('투자(Join/Add): 브라우저 기본 창(prompt·alert) 없음 — 금액은 window.wtAmount, 결과 안내는 터미널 알림 창', join.length > 200 && !/\bprompt\(|\balert\(|\bconfirm\(/.test(join) && /const v=await window\.wtAmount\(\{/.test(join) && (join.match(/uiAlert\(/g) || []).length === 2);
ok('🔒 서버 호출 줄은 그대로: pamm_join(p_ref 멱등 키 · p_fund · p_usd:v) 한 번 · 금액이 없으면 그 전에 돌아간다', (join.match(/AlpexaSync\.db\.rpc\(/g) || []).length === 1 &&
  join.includes("const r=await AlpexaSync.db.rpc('pamm_join',{p_ref:'pamm-'+f.fund_acct+'-'+Date.now(),p_fund:f.fund_acct,p_usd:v});") && join.indexOf('if(!(v>0)) return;') > 0 && join.indexOf('if(!(v>0)) return;') < join.indexOf("rpc('pamm_join'"));
ok('창에 넘기는 값: 잔고(FX balance) · 최소 금액(있을 때) · 상한 = 잔고 · 빠른 버튼 Min/Half/All', /rows:\[\['FX balance','\$'\+num\(bal\)\]\]\.concat\(minJ\?\[\['Minimum','\$'\+num\(minJ\)\]\]:\[\]\)/.test(join) && /min:minJ, max:bal/.test(join) && /quick:\(minJ\?\[\['Min',minJ\]\]:\[\]\)\.concat\(\[\['Half',bal\/2\],\['All',bal\]\]\)/.test(join));
ok('회수(Redeem)의 서버 호출도 그대로 (이번에 건드리지 않았다)', pamm.includes("const r=await AlpexaSync.db.rpc('pamm_leave',{p_ref:'pamm-'+f.fund_acct+'-out-'+Date.now(),p_fund:f.fund_acct,p_units:units});") && (pamm.match(/AlpexaSync\.db\.rpc\(/g) || []).length === 3);
function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(__dirname, '..', 'node_modules', 'playwright-core')).chromium; } catch (_) { try { chromium = require('playwright').chromium; } catch (__) {} }
const exe = findChromium(), ca = src.indexOf('/* ══ WT-DIALOG'), cb = src.indexOf('/* ══ /WT-DIALOG ══ */'), js = (src.match(/<script id="wtDialogJs">([\s\S]*?)<\/script>/) || [])[1] || '';
if (!(ca > 0 && cb > ca && js)) { ok('창의 스타일·스크립트 블록', false); done(); }
else if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#000;font:12px Tahoma,Arial,sans-serif;height:1200px}${src.slice(ca, cb)}</style></head><body><button id="opener">open</button><script>${js}</script></body></html>`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
    const mk = async (w, h) => { const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
      await page.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), r => r.abort());   // 네트워크 0 (tests/browser-test-isolation.test.js 계약)
      await page.routeWebSocket(/.*/, ws => ws.close());
      await page.setContent(html); return page; };
    const page = await mk(1280, 800); const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
    const has = await page.evaluate(() => typeof window.wtAmount);
    if (has !== 'function') { ok('금액 창(window.wtAmount)이 있다', false, has); await browser.close(); return done(); }
    // PammTab 이 넘기는 것과 같은 모양 (잔고 $20,426.45 · 최소 $100)
    const start = (bal, min) => page.evaluate(([bal, min]) => { window.__r = 'pending'; const num = (n) => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      document.getElementById('opener').focus();
      window.wtAmount({ eyebrow: 'Alpha Fund', title: 'How much do you want to invest?', ok: 'Invest', amount: { label: 'Amount to invest in USD', rows: [['FX balance', '$' + num(bal)]].concat(min ? [['Minimum', '$' + num(min)]] : []), min, max: bal,
        hint: min ? 'Enter $' + num(min) + ' or more.' : 'Enter an amount.', overText: 'More than your FX balance.', okFn: (x) => 'Invest $' + num(x), noteFn: (x) => 'Leaves $' + num(bal - x) + ' in your FX balance.',
        quick: (min ? [['Min', min]] : []).concat([['Half', bal / 2], ['All', bal]]) } }).then((v) => { window.__r = v; }); }, [bal, min]);
    const S = () => page.evaluate(() => { const q = (s) => document.querySelector(s), d = q('.wtd'); if (!d) return { open: false, r: window.__r }; const cs = (e) => getComputedStyle(e), b = [...d.querySelectorAll('.wtd-btn')];
      return { open: true, r: window.__r, eb: q('.wtd-eb').textContent, h: q('.wtd-h').textContent, rows: [...d.querySelectorAll('.wtd-row')].map((x) => x.textContent), val: q('.wtd-in').value, note: q('.wtd-note').textContent, noteColor: cs(q('.wtd-note')).color,
        line: cs(q('.wtd-amt')).borderBottomColor, ok: [b[0].textContent, b[0].disabled, cs(b[0]).opacity], cancel: b[1].textContent, quick: [...d.querySelectorAll('.wtd-q')].map((x) => x.textContent), focusIn: document.activeElement === q('.wtd-in'),
        w: Math.round(d.getBoundingClientRect().width), inFont: [parseFloat(cs(q('.wtd-in')).fontSize), cs(q('.wtd-in')).fontWeight], bg: cs(d).backgroundColor, scrollW: document.documentElement.scrollWidth }; });
    const type = async (t) => { await page.fill('.wtd-in', t); await page.waitForTimeout(30); };
    await start(20426.45, 100); await page.waitForTimeout(80); let s = await S();
    ok('처음: 같은 검정 창(폭 460) · 펀드 이름 · 제목 · 정보 두 칸(FX balance $20,426.45 · Minimum $100.00) · 빠른 버튼 Min/Half/All · 금액 칸에 커서', s.open && s.w === 460 && s.bg === 'rgb(10, 10, 11)' && s.eb === 'Alpha Fund' && s.h === 'How much do you want to invest?' && s.rows.join('|') === 'FX balance$20,426.45|Minimum$100.00' && s.quick.join() === 'Min,Half,All' && s.focusIn && s.inFont[0] === 40 && s.inFont[1] === '300', s);
    ok('처음: 금액이 비어 있으면 실행 버튼이 꺼져 있다(흐림) · 안내 "Enter $100.00 or more."', s.val === '' && s.ok[0] === 'Invest' && s.ok[1] === true && s.ok[2] === '0.35' && s.note === 'Enter $100.00 or more.' && s.cancel === 'Cancel', s);
    await page.keyboard.press('Enter'); await page.waitForTimeout(40); await page.click('.wtd-btn.pri', { force: true }).catch(() => {}); await page.waitForTimeout(40); s = await S();
    ok('🔒 금액이 없을 때 Enter · 실행 버튼을 눌러도 아무 숫자도 나가지 않는다 (창 그대로)', s.open && s.r === 'pending', s.r);
    const h0 = await page.evaluate(() => document.querySelector('.wtd').getBoundingClientRect().height);
    await type('1000'); s = await S();
    const h1 = await page.evaluate(() => document.querySelector('.wtd').getBoundingClientRect().height);
    ok('금액을 넣어 안내가 두 줄이 돼도 창 높이가 변하지 않는다 (입력 중 화면이 움찔하지 않게)', Math.abs(h1 - h0) < 0.5, [h0, h1]);
    ok('금액 1000 → 실행 버튼이 켜지고 "Invest $1,000.00" · 안내 "Leaves $19,426.45 in your FX balance."', s.ok[0] === 'Invest $1,000.00' && s.ok[1] === false && s.ok[2] === '1' && s.note === 'Leaves $19,426.45 in your FX balance.' && s.noteColor === 'rgb(139, 139, 143)', s);
    const cases = [['50', 'Minimum is $100.00.'], ['25000', 'More than your FX balance.'], ['20426.46', 'More than your FX balance.'], ['abc', 'Enter an amount in dollars.'], ['-5', 'Enter an amount in dollars.'], ['1e3', 'Enter an amount in dollars.'], ['10.999', 'Enter an amount in dollars.'], ['0', 'Enter an amount in dollars.']];
    let bad = []; for (const [t, msg] of cases) { await type(t); s = await S(); if (!(s.note === msg && s.ok[1] === true && s.ok[0] === 'Invest' && s.noteColor === 'rgb(229, 72, 77)' && s.line === 'rgb(229, 72, 77)')) bad.push([t, s.note, s.ok]); }
    ok('틀린 금액(최소 미만 · 잔고 초과 · 1센트 초과 · 글자 · 음수 · 1e3 · 소수 셋째 자리 · 0) → 빨간 안내 + 실행 버튼 꺼짐', bad.length === 0, bad);
    await page.keyboard.press('Enter'); await page.waitForTimeout(40); s = await S();
    ok('🔒 틀린 금액에서 Enter → 숫자가 나가지 않는다', s.open && s.r === 'pending', s.r);
    const q = async (i) => { await page.click(`.wtd-q:nth-child(${i})`); await page.waitForTimeout(30); return S(); };
    const qa = await q(1), qb = await q(2), qc = await q(3);
    ok('빠른 버튼: Min = 100.00 · Half = 10,213.22(내림) · All = 20,426.45(잔고 그대로 — 넘지 않는다) · 누른 뒤 커서는 금액 칸', qa.val === '100.00' && qa.ok[0] === 'Invest $100.00' && qb.val === '10,213.22' && qb.ok[0] === 'Invest $10,213.22' && qc.val === '20,426.45' && qc.ok[0] === 'Invest $20,426.45' && qc.ok[1] === false && qc.note === 'Leaves $0.00 in your FX balance.' && qc.focusIn, [qa.val, qb.val, qc.val, qc.note]);
    await type('1,000.50'); await page.keyboard.press('Enter'); await page.waitForTimeout(60); s = await S();
    ok('🔒 맞는 금액 + Enter → 창이 닫히고 **숫자 1000.5 하나**를 돌려준다 (쉼표 입력 허용)', !s.open && s.r === 1000.5, s.r);
    await start(20426.45, 100); await page.waitForTimeout(60); await type('2500'); await page.click('.wtd-btn.pri'); await page.waitForTimeout(60); s = await S();
    ok('🔒 실행 버튼 누르기 → 2500 을 돌려준다', !s.open && s.r === 2500, s.r);
    for (const [name, act] of [['Esc', () => page.keyboard.press('Escape')], ['Cancel', () => page.click('.wtd-btn.sec')], ['바깥 누르기', () => page.mouse.click(20, 20)]]) {
      await start(20426.45, 100); await page.waitForTimeout(60); await type('500'); await act(); await page.waitForTimeout(60); s = await S();
      ok(`🔒 금액을 넣은 뒤 ${name} → 닫히고 null (숫자가 나가지 않는다 = 서버 호출 0)`, !s.open && s.r === null, s.r); }
    await start(20426.45, 100); await page.waitForTimeout(60); await type('300');
    const order = []; for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => { const a = document.activeElement; return a.className.includes('wtd-in') ? 'amount' : a.textContent; })); }
    await page.keyboard.press('Escape');
    ok('Tab 순서: 금액 칸 → Min → Half → All → 실행 → Cancel → 금액 칸 (창 밖으로 나가지 않는다)', order.join(' > ') === 'Min > Half > All > Invest $300.00 > Cancel > amount', order.join(' > '));
    await start(20426.45, 0); await page.waitForTimeout(60); s = await S(); await page.keyboard.press('Escape');
    ok('최소 금액이 없는 펀드: Minimum 칸·Min 버튼이 없다 · 안내 "Enter an amount."', s.rows.join('|') === 'FX balance$20,426.45' && s.quick.join() === 'Half,All' && s.note === 'Enter an amount.', s);
    await start(50, 100); await page.waitForTimeout(60); await page.click('.wtd-q:nth-child(1)'); await page.waitForTimeout(30); s = await S(); await page.keyboard.press('Escape');
    ok('잔고($50)가 최소($100)보다 적으면 Min 을 눌러도 "More than your FX balance." — 실행 버튼 꺼짐', s.val === '100.00' && s.note === 'More than your FX balance.' && s.ok[1] === true, s);
    // 기존 확인 창은 그대로 (같은 부품을 고쳤으므로)
    await page.evaluate(() => { window.__c = 'pending'; window.wtConfirm({ title: 'Log out of WebTrade?', ok: 'Log out' }).then((v) => { window.__c = v; }); }); await page.waitForTimeout(60);
    const c1 = await page.evaluate(() => ({ focusOk: document.activeElement === document.querySelector('.wtd-btn.pri'), extra: document.querySelectorAll('.wtd-in,.wtd-rows,.wtd-q').length })); await page.keyboard.press('Enter'); await page.waitForTimeout(60);
    const c2 = await page.evaluate(() => window.__c); await page.evaluate(() => { window.__c = 'pending'; window.wtConfirm({ title: 'x', ok: 'y' }).then((v) => { window.__c = v; }); }); await page.waitForTimeout(60); await page.keyboard.press('Escape'); await page.waitForTimeout(60);
    ok('기존 확인 창은 그대로: 금액 칸 없음 · 실행 버튼에 초점 · Enter = true · Esc = false', c1.focusOk && c1.extra === 0 && c2 === true && (await page.evaluate(() => window.__c)) === false, [c1, c2]);
    const ph = await mk(390, 780); await ph.evaluate(() => { window.wtAmount({ eyebrow: 'Alpha Fund', title: 'How much do you want to invest?', ok: 'Invest', amount: { rows: [['FX balance', '$20,426.45'], ['Minimum', '$100.00']], min: 100, max: 20426.45, hint: 'Enter $100.00 or more.', quick: [['Min', 100], ['Half', 10213.22], ['All', 20426.45]] } }); }); await ph.waitForTimeout(80);
    const pm = await ph.evaluate(() => { const d = document.querySelector('.wtd').getBoundingClientRect(); return { l: d.left, r: d.right, sw: document.documentElement.scrollWidth, btnBottom: document.querySelector('.wtd-btn.sec').getBoundingClientRect().bottom }; });
    ok('좁은 화면(390px): 창이 화면 안 · 가로 넘침 없음 · 버튼이 보인다', pm.l >= 0 && pm.r <= 390 && pm.sw <= 390 && pm.btnBottom <= 780, pm);
    ok('페이지 에러 0', errs.length === 0, errs);
  } catch (e) { ok('실브라우저', false, String(e.message).slice(0, 300)); }
  if (browser) await browser.close(); done();
})();
