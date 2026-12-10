#!/usr/bin/env node
// 알피 페이지의 "오르는 종목" 구역 (2026-12-10 사장님 시안 승인 "주식 한개 크립토 한개 넣어줘 · 맘에 들어 · 실행해" + "위에 위험고지 때문에 푸터 디자인이 이상해").
// 예전(2026-12-06): 흰 선 알피가 "Alpi can be wrong" 경고 구역 오른쪽에 서서 고개만 돌렸다 → 지금: 알피가 자기 구역(경고 구역 바로 위)으로 이사해, 고개를 돌려 카드 2장을 보여 준다.
// 계약:
//   · 자리: join → 오르는 종목(.rise) → 경고(.risk · 글만 · 문구 그대로) → 푸터. 알피는 1개, 경고 구역·푸터에는 없다.
//   · 알피: 상패와 같은 흰 선만(색 없음) · 고개 왼쪽 → 정면 → 오른쪽 반복 · 움직임 줄이기면 정지 · 장식(aria-hidden · 클릭 통과).
//   · 카드: 왼쪽 = 주식 1개 · 오른쪽 = 크립토 1개. sparklines 캐시(공개 · GET)에서 "첫 값 → 끝 값" 이 가장 많이 오른 것. 화면에 박힌 숫자 0 · 글자로만 넣는다.
//           오른 게 없으면 "Nothing rising"(가짜 픽 금지) · 소수 6자리 캐시로는 % 가 엉터리인 아주 싼 코인은 제외 · 알피 신호가 있으면 그대로(Buy/Sell/Wait), 없으면 "no call".
//   · 못 받음 · 3시간 넘게 그대로인 캐시 = 카드 숨김 + 안내 (낡은 숫자를 지금 것처럼 보이지 않는다).
//   · 움직임은 기울기·투명도뿐 — 마우스를 올려도 자리·크기가 변하지 않는다. 가로 스크롤 없음.
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'signals.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const rise = (html.match(/<section class="rise"[\s\S]*?<\/section>/) || [''])[0], risk = (html.match(/<section class="risk">[\s\S]*?<\/section>/) || [''])[0];
const iJoin = html.indexOf('id="join"'), iRise = html.indexOf('<section class="rise"'), iRisk = html.indexOf('<section class="risk">'), iFoot = html.indexOf('<footer class="site-foot">');
ok('자리: join → 오르는 종목 → 경고 → 푸터 · 구역 1개', (html.match(/<section class="rise"/g) || []).length === 1 && iJoin > 0 && iJoin < iRise && iRise < iRisk && iRisk < iFoot, JSON.stringify({ iJoin, iRise, iRisk, iFoot }));
ok('경고 구역: 글만(알피 없음) · 문구 그대로', !!risk && !/risk-alpi|<svg|rise-bot/.test(risk) && /<h2>Alpi can be wrong\.<br>You can lose money\.<\/h2>/.test(risk) && /only trade with money you can afford to lose\.<\/p>/.test(risk) && !/risk-alpi/.test(html));
ok('알피 1개 · 장식(aria-hidden) · 클릭 통과 · 푸터에는 없음', (html.match(/class="rise-bot"/g) || []).length === 1 && /<div class="rise-bot" aria-hidden="true">/.test(rise) && /\.rise-bot\{[^}]*pointer-events:none/.test(html) && !/foot-alpi/.test(html));
const botCss = (html.match(/\.rise-bot\{[\s\S]*?@keyframes riseBlink[^\n]*/) || [''])[0];
ok('흰 선만: 알피 스타일에 흰색 말고 다른 색 없음 (라임 눈 없음)', !!botCss && /\.rise-bot i\{[^}]*border:3px solid #fff/.test(botCss) && !/var\(--accent\)|#(?!fff\b)[0-9a-f]{3,6}\b/i.test(botCss), (botCss.match(/var\(--accent\)|#(?!fff\b)[0-9a-f]{3,6}\b/gi) || []).join(' '));
ok('몸 그대로: 안테나 · 머리(앞·뒤) · 얼굴판 · 눈 2 · 입 · 목 · 몸통(앞·뒤) · 가슴 원 · 팔 2', (rise.match(/class="rb-eye [ab]"/g) || []).length === 2 && (rise.match(/class="rb-arm [ab]"/g) || []).length === 2 &&
  ['rb-ant', 'rb-tip', 'rb-visor', 'rb-mouth', 'rb-neck', 'rb-core'].every((c) => rise.includes('class="' + c + '"')) && (rise.match(/class="rb-shell"/g) || []).length === 2 && (rise.match(/class="rb-back"/g) || []).length === 2);
ok('동작: 고개(riseLook) 왼쪽 → 정면 → 오른쪽 반복 · 몸(riseLean) · 깜빡임(riseBlink)', /\.rb-head\{[^}]*animation:riseLook var\(--T\) ease-in-out infinite/.test(html) && /\.rb-torso\{[^}]*animation:riseLean var\(--T\)/.test(html) && /\.rb-eye\{[^}]*animation:riseBlink var\(--T\)/.test(html) &&
  /@keyframes riseLook\{0%,10%,46%,54%,90%,100%\{transform:rotateY\(0\) rotateZ\(0\)\}20%,36%\{transform:rotateY\(-36deg\) rotateZ\(-3deg\)\}64%,80%\{transform:rotateY\(36deg\) rotateZ\(3deg\)\}\}/.test(html));
ok('움직임 줄이기 → 전부 정지 · 두 카드 다 또렷', /@media \(prefers-reduced-motion:reduce\)\{\.rise \.rb-head,\.rise \.rb-torso,\.rise \.rb-head \.rb-eye,\.rise \.rise-card\.l,\.rise \.rise-card\.r,\.rise \.rise-card \.rise-in,\.rise \.rise-card \.rise-sp polyline\{animation:none\}\.rise \.rise-card \.rise-in\{opacity:1\}/.test(html));
ok('카드 2장: 왼쪽 = Stock · 오른쪽 = Crypto · 화면에 박힌 숫자 0 (이름·%·가격 칸은 비어 있다)', /<div class="rise-card l" data-kind="stock" data-has="">/.test(rise) && /<div class="rise-card r" data-kind="crypto" data-has="">/.test(rise) &&
  (rise.match(/<div class="rise-nm"><\/div><div class="rise-pc"><\/div>/g) || []).length === 2 && (rise.match(/<div class="rise-mt"><\/div>/g) || []).length === 2 && !/[0-9]%|\+[0-9]/.test(rise.replace(/<svg[\s\S]*?<\/svg>/g, '')));
const js = (html.match(/\/\/ ── 오르는 종목[\s\S]*?async function load\(\) \{/) || [''])[0];
ok('읽기만: sparklines 캐시 GET 1개 · 글자로만 넣는다(innerHTML 없음) · 쓰기 없음', /fetch\(SB \+ '\/rest\/v1\/sparklines\?select=data,updated_at&id=eq\.all'/.test(js) && !/innerHTML|insertAdjacentHTML|method:|localStorage|sessionStorage/.test(js));

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(__dirname, '..', 'node_modules', 'playwright-core')).chromium; } catch (_) { try { chromium = require('playwright').chromium; } catch (__) {} }
const exe = findChromium();
if (!chromium || !exe || !rise) { console.log('  ⏭️  실브라우저 생략'); end(); }
else (async () => {
  const http = require('http'), ROOT = path.join(__dirname, '..');
  const server = http.createServer((q, r) => { const fp = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': ({ '.css': 'text/css', '.js': 'application/javascript' })[path.extname(fp)] || 'text/html' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  // 가짜 캐시: 주식 = Micron +4.43% 가 1등(AMD +3.4%, NVDA −2%) · 크립토 = Fetch.ai +5.34% 가 1등. PEPE 는 캐시 반올림 탓에 +33% 로 보이지만 가격이 너무 싸서 빼야 한다.
  const ramp = (a, z, n) => Array.from({ length: n }, (_, i) => +(a + (z - a) * i / (n - 1)).toFixed(6));
  const DATA = { MU: ramp(707.72, 739.08, 27), AMD: ramp(423.33, 437.85, 27), NVDA: ramp(135.5, 132.82, 27), AAPL: ramp(350, 350.1, 27), EURUSD: ramp(1.05, 1.2, 27),
    FET: ramp(0.0843, 0.0888, 48), BTC: ramp(49000, 48900, 48), SOL: ramp(61, 61.2, 48), PEPE: ramp(0.000003, 0.000004, 48) };
  const SIGS = [['NVDA', 'stocks', 'SELL', 132.82], ['BTC', 'crypto', 'WAIT', 50433.05], ['SOL', 'crypto', 'BUY', 62.36]].map(([symbol, room, side, price], i) =>
    ({ id: i + 1, symbol, room, bar_date: '2026-12-09', side, price, reason: 'test', created_at: '2026-12-09T22:00:00Z', outcome: null }));
  const open = async (opt) => { opt = opt || {}; const vp = opt.vp || [1440, 900, false];
    const p = await b.newPage({ viewport: { width: vp[0], height: vp[1] }, isMobile: vp[2], reducedMotion: opt.still ? 'reduce' : 'no-preference' }); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e.message).slice(0, 120)));
    await p.route((u) => !/^http:\/\/localhost/.test(String(u)), (r) => { const u = r.request().url();
      if (/rest\/v1\/sparklines/.test(u)) { p.sparkUrl = u; p.sparkMethod = r.request().method();
        if (opt.spark === 'fail') return r.fulfill({ status: 500, body: 'x' });
        if (opt.spark === 'hold') return;   // 응답을 안 준다 = 받기 전
        return r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ data: opt.data || DATA, updated_at: new Date(Date.now() - (opt.ageMs || 60e3)).toISOString() }]) }); }
      if (/rest\/v1\/signals/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(opt.sigs || SIGS) });
      return r.abort(); });
    await p.goto(`http://localhost:${server.address().port}/signals.html`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500);
    return p; };
  const read = (p) => p.evaluate(() => { const sec = document.getElementById('rise'), card = (k) => { const c = sec.querySelector('[data-kind="' + k + '"]'), t = (q) => c.querySelector(q).textContent.trim();
      return { has: c.dataset.has, vis: getComputedStyle(c).visibility, inVis: getComputedStyle(c.querySelector('.rise-in')).visibility, tag: t('.rise-tag span'), nm: t('.rise-nm'), pc: t('.rise-pc'), mt: t('.rise-mt'), say: t('.rise-say em'), sayCls: c.querySelector('.rise-say em').className,
        pts: (c.querySelector('polyline').getAttribute('points') || '').split(' ').filter(Boolean).length, pcVis: getComputedStyle(c.querySelector('.rise-pc')).visibility }; };
    return { state: sec.dataset.state, note: document.getElementById('riseNote').textContent.trim(), stock: card('stock'), crypto: card('crypto'), digits: /[0-9]/.test(sec.querySelector('.rise-scene').textContent) }; });
  try {
    // ① 고르기
    let p = await open(), m = await read(p);
    ok('주식 카드 = 가장 많이 오른 주식 1개 (Micron +4.4% · 끝 값 739.08 · 선 27점)', m.state === 'on' && m.stock.has === '1' && m.stock.tag === 'Stock' && m.stock.nm === 'Micron' && m.stock.pc === '+4.4%' && m.stock.mt === 'Latest session · 739.08' && m.stock.pts === 27, JSON.stringify(m.stock));
    ok('크립토 카드 = 가장 많이 오른 코인 1개 (Fetch.ai +5.3%) · 너무 싼 코인(PEPE, 캐시 반올림 +33%)은 제외', m.crypto.has === '1' && m.crypto.tag === 'Crypto' && m.crypto.nm === 'Fetch.ai' && m.crypto.pc === '+5.3%' && m.crypto.mt === 'Last 12 hours · 0.0888' && m.crypto.pts === 48, JSON.stringify(m.crypto));
    ok('알피 신호가 없는 종목 → "no call" (신호를 지어내지 않는다) · 안내 문구: 사라는 말이 아니다', m.stock.say === 'no call' && m.stock.sayCls === 'none' && m.crypto.say === 'no call' && /not a call to buy/.test(m.note) && /latest US session/.test(m.note) && /last 12 hours/.test(m.note), JSON.stringify({ s: m.stock.say, c: m.crypto.say, note: m.note }));
    ok('캐시는 GET 으로만 읽는다 · 에러 0', p.sparkMethod === 'GET' && /select=data,updated_at&id=eq\.all/.test(p.sparkUrl || '') && p.errs.length === 0, JSON.stringify({ m: p.sparkMethod, u: p.sparkUrl, e: p.errs }));
    await p.close();
    // ② 알피 신호가 있는 종목이 1등이면 그 신호를 그대로
    p = await open({ data: { NVDA: ramp(120, 132.82, 27), MU: ramp(700, 705, 27), SOL: ramp(58, 62.36, 48), BTC: ramp(49000, 49100, 48) } }); m = await read(p);
    ok('1등이 알피가 보는 종목이면 알피 신호 그대로 (NVIDIA +10.7% → Sell · Solana +7.5% → Buy)', m.stock.nm === 'NVIDIA' && m.stock.pc === '+10.7%' && m.stock.say === 'Sell' && m.stock.sayCls === '' && m.crypto.nm === 'Solana' && m.crypto.pc === '+7.5%' && m.crypto.say === 'Buy', JSON.stringify({ s: m.stock, c: m.crypto }));
    await p.close();
    // ③ 오른 게 없음
    p = await open({ data: { MU: ramp(739, 707, 27), AMD: ramp(437, 423, 27), FET: ramp(0.0843, 0.0888, 48) } }); m = await read(p);
    ok('오른 주식이 없으면 "Nothing rising" — 덜 내린 종목을 픽으로 보이지 않는다 (% 숨김) · 크립토 카드는 그대로', m.stock.has === '0' && m.stock.nm === 'Nothing rising' && m.stock.pc === '' && m.stock.pcVis === 'hidden' && m.stock.pts === 0 && m.stock.mt === 'No stock is up in the latest session.' && m.crypto.nm === 'Fetch.ai', JSON.stringify(m.stock));
    await p.close();
    // ④ 못 받음 · 낡음 · 받기 전
    p = await open({ spark: 'fail' }); m = await read(p);
    ok('캐시를 못 받음 → 카드 숨김 + 안내 · 숫자 0', m.state === 'off' && m.stock.vis === 'hidden' && m.crypto.vis === 'hidden' && m.note === 'Prices are not available right now.' && !m.digits, JSON.stringify(m));
    await p.close();
    p = await open({ ageMs: 5 * 3600e3 }); m = await read(p);
    ok('캐시가 5시간째 그대로 → 낡은 숫자를 안 보인다 (카드 숨김 + 안내)', m.state === 'off' && m.stock.vis === 'hidden' && m.stock.pc === '' && m.note === 'Prices are not available right now.' && !m.digits, JSON.stringify(m));
    await p.close();
    p = await open({ spark: 'hold' }); m = await read(p);
    ok('받기 전 → 카드 속 비움 · 숫자 0 · 안내 없음', m.state === 'wait' && m.stock.inVis === 'hidden' && m.crypto.inVis === 'hidden' && !m.digits && m.note === '', JSON.stringify(m));
    await p.close();
    // ⑤ 자리 · 움직임
    for (const vp of [[1920, 1000, false], [1440, 900, false], [1280, 800, false], [390, 844, true]]) {
      p = await open({ vp }); const mob = vp[2];
      const g = await p.evaluate(() => { const sec = document.getElementById('rise'); sec.scrollIntoView(); const box = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 }; };
        const at = (t) => { document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }); const e = document.querySelector('.rb-eye.a').getBoundingClientRect(), f = document.querySelector('.rb-eye.b').getBoundingClientRect();
          return { face: Math.round((e.left + f.right) / 2), opL: +getComputedStyle(document.querySelector('.rise-card.l .rise-in')).opacity, opR: +getComputedStyle(document.querySelector('.rise-card.r .rise-in')).opacity }; };
        const C = at(400), L = at(2300), R = at(5800); at(400);
        const s = sec.getBoundingClientRect(), risk = document.querySelector('section.risk').getBoundingClientRect();
        return { C, L, R, cl: box('.rise-card.l'), cr: box('.rise-card.r'), bot: box('.rise-botbox'), secH: Math.round(s.height), below: risk.top >= s.bottom - 1, botColor: getComputedStyle(document.querySelector('.rb-head .rb-shell')).borderTopColor,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
      ok(`@${vp[0]}: ${mob ? '알피 위 · 카드 2장 아래 나란히' : '주식 카드 · 알피 · 크립토 카드 한 줄'} · 경고 구역은 그 아래 · 흰 선 · 가로 스크롤 없음 · 에러 0`,
        (mob ? (g.bot.b <= g.cl.t + 30 && g.cl.cx < g.cr.cx && Math.abs(g.cl.cy - g.cr.cy) <= 30) : (g.cl.cx < g.bot.cx && g.bot.cx < g.cr.cx && Math.abs(g.cl.cy - g.bot.cy) <= 60 && Math.abs(g.cr.cy - g.bot.cy) <= 60)) &&
        g.below && g.botColor === 'rgb(255, 255, 255)' && g.overflow <= 0 && p.errs.length === 0, JSON.stringify({ g, e: p.errs }));
      ok(`@${vp[0]}: 고개 왼쪽(2.3초) < 정면 < 오른쪽(5.8초) · 보는 쪽 카드만 또렷`, g.L.face < g.C.face - 3 && g.R.face > g.C.face + 3 && g.L.opL === 1 && g.L.opR < 1 && g.R.opR === 1 && g.R.opL < 1 && g.C.opL < 1 && g.C.opR < 1, JSON.stringify({ C: g.C, L: g.L, R: g.R }));
      if (!mob) { const before = await p.evaluate(() => { const r = (q) => { const e = document.querySelector(q); return [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight].join(','); }; return [r('#rise'), r('.rise-card.l'), r('.rise-card.r'), r('.rise-botbox'), r('section.risk')].join('|'); });
        await p.mouse.move(g.cl.cx, g.cl.cy); await p.mouse.move(g.cr.cx + 20, g.cr.cy - 40); await p.waitForTimeout(350);
        const after = await p.evaluate(() => { const r = (q) => { const e = document.querySelector(q); return [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight].join(','); }; return { box: [r('#rise'), r('.rise-card.l'), r('.rise-card.r'), r('.rise-botbox'), r('section.risk')].join('|'), ry: document.getElementById('riseScene').style.getPropertyValue('--ry') }; });
        ok(`@${vp[0]}: 마우스를 올리면 무대가 기울 뿐 — 자리·크기 그대로`, after.box === before && parseFloat(after.ry) > 0, JSON.stringify({ before, after })); }
      await p.close();
    }
    p = await open({ still: true, vp: [1280, 800, false] });
    const st = await p.evaluate(() => ({ head: getComputedStyle(document.querySelector('.rb-head')).animationName, card: getComputedStyle(document.querySelector('.rise-card.l')).animationName, inn: getComputedStyle(document.querySelector('.rise-card.r .rise-in')).animationName, line: getComputedStyle(document.querySelector('.rise-card.r polyline')).animationName, opL: getComputedStyle(document.querySelector('.rise-card.l .rise-in')).opacity, opR: getComputedStyle(document.querySelector('.rise-card.r .rise-in')).opacity }));
    await p.mouse.move(640, 400); await p.evaluate(() => document.getElementById('rise').scrollIntoView()); await p.mouse.move(700, 300);
    const tilt = await p.evaluate(() => document.getElementById('riseScene').style.getPropertyValue('--ry'));
    ok('움직임 줄이기(실브라우저): 알피·카드 정지 · 두 카드 다 또렷 · 마우스 기울기 없음', st.head === 'none' && st.card === 'none' && st.inn === 'none' && st.line === 'none' && st.opL === '1' && st.opR === '1' && tilt === '', JSON.stringify({ st, tilt })); await p.close();
  } catch (e) { ok('실브라우저', false, String(e.message).slice(0, 300)); }
  await b.close(); server.close(); end();
})();
function end() { console.log(`\n${fail ? '🔴' : '🟢'} signals-alpi: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); }
