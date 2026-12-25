#!/usr/bin/env node
// "Alpi" 버튼식 도움말 창 (assets/alpi-chat.js · 2026-12-25 사장님 시안 A 승인 "A로 진행해"). 실브라우저.
// 계약:
//   · 사이트 7쪽(fx · support · signals · markets · about · ib · fund)에 들어 있다. 앱 화면(터미널·모바일·스포츠)에는 넣지 않는다.
//   · 서버를 한 번도 부르지 않는다(사용료 0 · 404 0) · AI 라고 말하지 않는다 · 저장 0 · 글 입력칸 없음.
//   · 주제 5 → 질문 14 → 정해 둔 답 + 버튼 하나. 버튼은 전부 실제로 있는 쪽으로 간다.
//   · 답의 숫자와 핵심 말은 지금 사이트 글(fx.html · support.html)에 있어야 한다 — 거래시간은 서버 SQL 규칙과 같아야 한다.
//   · Esc · × · 답 버튼으로 닫힘 · 휴대폰은 전체 화면 · 가로 스크롤 없음.
const fs = require('fs'), path = require('path'); const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const PAGES = ['fx.html', 'support.html', 'signals.html', 'markets.html', 'about.html', 'ib.html', 'fund.html'], APPS = ['webtrade.html', 'fx-app.html', 'sports-live.html', 'index.html', 'login.html', 'signup.html', 'crypto-live.html', 'terminal.html'];
const has = (f) => (fs.readFileSync(path.join(ROOT, f), 'utf8').match(/<script defer src="assets\/alpi-chat\.js\?v=\d+"><\/script>/g) || []).length;
ok('사이트 7쪽에 한 번씩 들어 있다', PAGES.every((f) => has(f) === 1), PAGES.map((f) => f + ':' + has(f)).join(' '));
ok('앱 화면(터미널 · 모바일 · 스포츠 · 로그인 · 가입)에는 없다', APPS.filter((f) => fs.existsSync(path.join(ROOT, f))).every((f) => !fs.readFileSync(path.join(ROOT, f), 'utf8').includes('alpi-chat.js')));
const js = fs.readFileSync(path.join(ROOT, 'assets/alpi-chat.js'), 'utf8');
ok('서버를 부르지 않는다: 로그인 · DB · AI 함수 호출 0 · 저장 0 (localStorage · sessionStorage · 쿠키)', !/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|https?:\/\/(?!www\.w3\.org)|AlpexaSync|supabase\.|localStorage|sessionStorage|document\.cookie/.test(js));
ok('AI 라고 말하지 않는다 (정해 둔 답이다)', !/AI assistant|is an AI/.test(js));
ok('innerHTML 은 알피 그림에만 — 질문·답은 글자로만', (js.match(/\.innerHTML\s*=\s*[^;]+/g) || []).every((x) => /=\s*alpi\('#/.test(x)));
const vers = [...new Set(PAGES.map((f) => (fs.readFileSync(path.join(ROOT, f), 'utf8').match(/alpi-chat\.js\?v=(\d+)/) || [])[1]))];
ok('7쪽이 같은 버전 표를 쓴다 · 옛 창(v=4)이 캐시에서 나오지 않는다', vers.length === 1 && +vers[0] >= 6, vers.join());
// ── 답 = 사이트에 적힌 말 ──
const MK = js.indexOf('var LINKS = '), TK = js.indexOf('var TOPICS = '), TE = js.indexOf('function alpi('); let LINKS = {}, TOPICS = [];
if (MK > 0 && TK > 0) [LINKS, TOPICS] = new Function("var MAIL='support@alpexa.com';" + js.slice(MK, TE) + ';return [LINKS, TOPICS]')();
const ALL = TOPICS.flatMap((t) => t.qs), text = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/&rsquo;/g, '’').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&amp;/g, '&').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const site = text('fx.html') + ' ' + text('support.html');
ok('주제 5개 · 질문 14개 · 질문이 겹치지 않는다', TOPICS.length === 5 && ALL.length === 14 && new Set(ALL.map((q) => q[0])).size === 14, TOPICS.length + '/' + ALL.length);
const nums = ALL.filter((q) => !/trading hours/.test(q[0])).flatMap((q) => (q[1].match(/\$?\d[\d,.–-]*\d|\$?\d/g) || []).map((n) => [q[0], n]));
ok(`답에 나오는 숫자 ${nums.length}개가 모두 사이트에 그대로 있다`, nums.length >= 10 && nums.every(([, n]) => site.includes(n)), JSON.stringify(nums.filter(([, n]) => !site.includes(n))));
const SAID = ['confirm the 6-digit code we email you', 'Spreads from 0.8 pips', 'Commission $3.50 per lot', 'Standard $5,000', 'Pro $100,000', 'before your first withdrawal', 'government-issued ID and, in some cases, proof of address', 'USDT and major coins', 'card on-ramp', 'credited once our team confirms it', 'paid out within 1–3 business days', 'your own bank account or wallet', 'works in your phone’s browser', 'before you place the order', 'It writes every call down before the price moves — wrong calls included', '$5 per lot on trades your referred clients close', 'Request a payout from the IB Portal once you have $50 or more', 'You can never lose more than you deposit.', 'you can lose everything you deposit, but never more than that', 'it is reset to zero once your positions are closed'];
ok(`답의 근거가 되는 사이트 문장 ${SAID.length}개가 지금도 있다 (사이트를 고치면 답도 고친다)`, SAID.every((x) => site.includes(x)), SAID.filter((x) => !site.includes(x)).join(' | '));
const hrs = (ALL.find((q) => /trading hours/.test(q[0])) || ['', ''])[1], sql = (f) => fs.readFileSync(path.join(ROOT, 'supabase/sql', f), 'utf8'), g1 = sql('fx_holiday_session.sql'), g2 = sql('fx_metals_break.sql');
ok('거래시간 답 == 서버 규칙 (FX 일 17:00 ~ 금 17:00 ET · 금은 17:00~18:02 · 주식 9:30~16:00 · 휴일은 짧다)', /Sunday 5 PM to Friday 5 PM ET/.test(hrs) && /5:00 to 6:02 PM ET/.test(hrs) && /9:30 AM to 4 PM ET/.test(hrs) && /Holiday hours are shorter/.test(hrs) && /17\s*\*\s*60/.test(g1) && /9\s*\*\s*60\s*\+\s*30/.test(g1) && /16\s*\*\s*60/.test(g1) && /v_min >= 17\*60 and v_min < 18\*60\+2/.test(g2), hrs);
ok('답마다 버튼 하나 · 전부 있는 쪽이나 상담 메일', ALL.length > 0 && ALL.every((q) => LINKS[q[2]]) && Object.values(LINKS).every((h) => h === 'mailto:support@alpexa.com' || fs.existsSync(path.join(ROOT, h.split(/[?#]/)[0]))) && /id="vip"/.test(fs.readFileSync(path.join(ROOT, 'fx.html'), 'utf8')));
function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(ROOT, 'node_modules', 'playwright-core')).chromium; } catch (_) { try { chromium = require('playwright').chromium; } catch (__) {} }
const exe = findChromium();
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 생략'); end(); }
else (async () => {
  const http = require('http');
  const server = http.createServer((q, r) => { const fp = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': ({ '.css': 'text/css', '.js': 'application/javascript' })[path.extname(fp)] || 'text/html' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z)); const O = 'http://localhost:' + server.address().port;
  const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  const open = async (page, vp) => { vp = vp || [1440, 900, false];
    const p = await b.newPage({ viewport: { width: vp[0], height: vp[1] }, isMobile: vp[2] }); p.errs = []; p.calls = 0; p.on('pageerror', (e) => p.errs.push(String(e.message).slice(0, 120)));
    await p.route((u) => !/^http:\/\/localhost/.test(String(u)), (r) => { if (/alpi-chat/.test(r.request().url())) p.calls++; return r.abort(); });
    await p.goto(O + '/' + page, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(400); return p; };
  const st = (p) => p.evaluate(() => { const r = document.getElementById('ac'); if (!r) return null; const vis = (e) => !!e && getComputedStyle(e).display !== 'none', own = (m) => m.firstChild ? m.firstChild.textContent : '';
    return { open: r.classList.contains('open'), launch: vis(r.querySelector('.ac-launch')), panel: vis(r.querySelector('.ac-panel')), rows: [...r.querySelectorAll('.ac-row')].map((x) => (x.classList.contains('me') ? 'me: ' : 'alpi: ') + own(x.querySelector('.ac-msg'))),
      keys: [...r.querySelectorAll('.ac-keys button')].map((x) => x.textContent), links: [...r.querySelectorAll('.ac-link')].map((x) => x.textContent + ' → ' + x.getAttribute('href')), fine: (r.querySelector('.ac-fine') || {}).textContent, inputs: r.querySelectorAll('input,textarea').length }; });
  const key = (p, t) => p.click('#ac .ac-keys button:text-is("' + t + '")');
  try {
    // ① 7쪽 모두 · 서버 호출 0
    const seven = await Promise.all(PAGES.map(async (f) => { const p = await open(f), s = await st(p); let r = f + ':NO'; if (s && s.launch && !s.panel) { await p.click('.ac-launch'); const t = await st(p); if (t.keys.length === 5 && p.calls === 0 && p.errs.length === 0) r = f + ':ok'; else r += JSON.stringify([t.keys, p.calls, p.errs]); } await p.close(); return r; }));
    ok('7쪽 모두 오른쪽 아래에 알피 버튼 · 열면 주제 5개 · AI 함수 호출 0 · 에러 0', seven.every((x) => /:ok$/.test(x)), seven.join(' '));
    // ② 버튼 모양 · 열기
    let p = await open('support.html');
    const pos = await p.evaluate(() => { const L = document.querySelector('.ac-launch'), r = L.getBoundingClientRect(), cs = getComputedStyle(L), f = L.querySelector('.ac-fab');
      return { right: innerWidth - r.right, bottom: innerHeight - r.bottom, bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, w: r.width, h: r.height, text: L.textContent.trim(), kids: L.children.length, svg: !!f.querySelector('svg'), floating: [...document.querySelectorAll('#ac > *')].filter((e) => getComputedStyle(e).display !== 'none').length }; });
    ok('버튼은 **하나**고 글자가 없다 (2026-12-10 사장님 "합쳐… 복잡해 보여" → "ask alpi 글짜를 뺘"): 라임 동그라미 하나 = 알피 얼굴만', pos.right === 26 && pos.bottom === 26 && pos.bg === 'rgb(205, 241, 56)' && pos.radius === '50%' && pos.w === 62 && pos.h === 62 && pos.text === '' && pos.kids === 1 && pos.svg && pos.floating === 1, JSON.stringify(pos));
    await p.click('.ac-launch'); let s = await st(p);
    ok('열면 인사 + 주제 5개 · 글 입력칸 없음 · 못 찾으면 상담 메일', s.open && s.panel && !s.launch && s.rows.join() === 'alpi: Hi, I’m Alpi. Pick a topic and I’ll show you the answer.' && s.keys.join('|') === TOPICS.map((t) => t.name).join('|') && s.inputs === 0 && s.fine === 'Can’t find it? support@alpexa.com', JSON.stringify(s));
    // ③ 13개 질문을 전부 눌러 본다
    let bad = [], n = 0; for (const t of TOPICS) { await key(p, t.name); for (const q of t.qs) { await key(p, q[0]); n++; s = await st(p); const g = await p.evaluate(() => { const B = document.querySelector('.ac-body'), l = B.lastElementChild; return Math.round(B.getBoundingClientRect().bottom - l.getBoundingClientRect().bottom); });
      if (s.rows.length !== 1 + 2 * n || s.rows[s.rows.length - 2] !== 'me: ' + q[0] || s.rows[s.rows.length - 1] !== 'alpi: ' + q[1] || s.links[s.links.length - 1] !== q[2] + ' → ' + LINKS[q[2]] || s.keys.length !== t.qs.length + 1 || g < 10 || g > 30) bad.push([q[0], g]); } await key(p, 'All topics'); }
    ok('질문 14개를 전부 눌러 본다 → 질문 말풍선 + 정해 둔 답 + 버튼 하나 · 새 답이 가려지지 않고 보인다 · "All topics" 로 되돌아간다', n === 14 && bad.length === 0 && (await st(p)).keys.length === 5, JSON.stringify(bad));
    // ④ 닫기 · 저장
    await p.keyboard.press('Escape'); s = await st(p); const foc = await p.evaluate(() => document.activeElement.className);
    ok('Esc → 닫히고 초점이 버튼으로 · 다시 열면 대화가 그대로', !s.open && s.launch && foc === 'ac-launch' && (await (async () => { await p.click('.ac-launch'); return (await st(p)).rows.length; })()) === 29, JSON.stringify(foc));
    await p.click('.ac-x'); ok('× 로도 닫힌다', !(await st(p)).open);
    const stored = await p.evaluate(() => Object.keys(sessionStorage).join() + Object.keys(localStorage).join());
    ok('아무것도 저장하지 않는다 · 서버 호출 0 · 에러 0', stored === '' && p.calls === 0 && p.errs.length === 0, JSON.stringify([stored, p.calls, p.errs])); await p.close();
    // ⑤ 키보드만으로
    p = await open('fx.html'); await p.focus('.ac-launch'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); s = await st(p);
    ok('키보드(Enter ×3)만으로 답까지 간다', s.rows.length === 3 && s.rows[1] === 'me: How do I open an account?', JSON.stringify(s.rows)); await p.close();
    // ⑥ 자리 · 휴대폰
    await Promise.all([[1440, 900, false], [1280, 720, false], [390, 844, true], [360, 640, true]].map(async (vp) => { const p = await open('fx.html', vp); await p.click('.ac-launch'); await key(p, 'Trading'); await key(p, 'How much is the spread?');
      const g = await p.evaluate(() => { const r = document.querySelector('.ac-panel').getBoundingClientRect(), k = [...document.querySelectorAll('.ac-keys button')].map((x) => x.getBoundingClientRect()); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, keysIn: k.every((x) => x.left >= r.left && x.right <= r.right && x.bottom <= r.bottom && x.height >= 40), fs: getComputedStyle(document.querySelector('.ac-keys button')).fontSize + '/' + getComputedStyle(document.querySelector('.ac-x')).fontSize, body: document.querySelector('.ac-body').clientHeight }; });
      await p.click('.ac-link'); await p.waitForTimeout(150); const after = await st(p), hash = await p.evaluate(() => location.hash);
      ok(`@${vp[0]}×${vp[1]}: ${vp[2] ? '전체 화면' : '오른쪽 아래 창(392px)'} · 버튼이 창 안 · 가로 스크롤 없음 · 답 버튼(#vip)을 누르면 창이 닫혀 그 자리가 보인다`, (vp[2] ? (g.l === 0 && g.t === 0 && g.w === g.vw && g.h === g.vh) : (g.w === 392 && g.l + g.w === g.vw - 26 && g.t >= 26 && g.t + g.h === g.vh - 26)) && g.over <= 0 && g.keysIn && g.fs === '14px/24px' && g.body > 180 && !after.open && hash === '#vip' && p.errs.length === 0, JSON.stringify([g, after.open, hash, p.errs])); await p.close(); }));
  } catch (e) { ok('실브라우저', false, String(e.message).slice(0, 300)); }
  await b.close(); server.close(); end();
})();
function end() { console.log(`\n${fail ? '🔴' : '🟢'} alpi-chat-widget: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); }
