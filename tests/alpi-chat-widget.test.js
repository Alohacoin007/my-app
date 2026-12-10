#!/usr/bin/env node
// "Ask Alpi" 사이트 AI 상담 창 (assets/alpi-chat.js · 2026-12-10 사장님 시안 승인 → "쳇봇 삽입해"). 실브라우저 + 가짜 서버 응답.
// 계약:
//   · 사이트 7쪽(fx · support · signals · markets · about · ib · fund)에 들어 있다. 앱 화면(터미널·모바일·스포츠)에는 넣지 않는다.
//   · 버튼은 항상 뜬다 (2026-12-10 사장님 "먼저 보여줘 · 괜찮아 손님이 없어서" — 예전: 준비됐을 때만). 서버가 준비 전(없음 · 응답 없음 · ai:false · 오류)이면
//     창을 열었을 때 "아직 준비 중" 안내 + Help centre 링크만 보인다 — 답하는 척하지 않는다. 준비되면({ok:true, ai:true}) 인사 + 질문 버튼.
//   · 열면 인사 + 자주 묻는 것 4개. 질문 → POST {messages} (로그인 정보·계좌 정보를 보내지 않는다). 답은 글자로만(태그 실행 0).
//   · 링크 버튼은 사이트 안 주소·상담 메일 모양만. AI 쪽 오류면 안내 한 줄 + 도움말 링크.
//   · Esc · × 로 닫힘 · 휴대폰은 전체 화면 · 가로 스크롤 없음 · 돈/대화를 저장하지 않는다(sessionStorage 에는 "버튼 그려도 됨" 표시뿐).
const fs = require('fs'), path = require('path'); const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const PAGES = ['fx.html', 'support.html', 'signals.html', 'markets.html', 'about.html', 'ib.html', 'fund.html'], APPS = ['webtrade.html', 'fx-app.html', 'sports-live.html', 'index.html', 'login.html', 'signup.html', 'crypto-live.html', 'terminal.html'];
const has = (f) => (fs.readFileSync(path.join(ROOT, f), 'utf8').match(/<script defer src="assets\/alpi-chat\.js\?v=\d+"><\/script>/g) || []).length;
ok('사이트 7쪽에 한 번씩 들어 있다', PAGES.every((f) => has(f) === 1), PAGES.map((f) => f + ':' + has(f)).join(' '));
ok('앱 화면(터미널 · 모바일 · 스포츠 · 로그인 · 가입)에는 없다', APPS.filter((f) => fs.existsSync(path.join(ROOT, f))).every((f) => !fs.readFileSync(path.join(ROOT, f), 'utf8').includes('alpi-chat.js')));
const js = fs.readFileSync(path.join(ROOT, 'assets/alpi-chat.js'), 'utf8');
ok('계좌·돈과 무관: Supabase 로그인/DB · localStorage 를 쓰지 않는다 · 답은 textContent 로만', !/AlpexaSync|supabase\.createClient|rest\/v1|rpc\(|localStorage|apikey|Authorization/.test(js) && !/\.innerHTML\s*=(?!\s*alpi\()/.test(js) && /sessionStorage\.setItem\(OK_KEY/.test(js) && (js.match(/sessionStorage\.setItem/g) || []).length === 1);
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
  const open = async (page, opt) => { opt = opt || {}; const vp = opt.vp || [1440, 900, false];
    const p = await b.newPage({ viewport: { width: vp[0], height: vp[1] }, isMobile: vp[2] }); p.errs = []; p.posts = []; p.pings = 0; p.on('pageerror', (e) => p.errs.push(String(e.message).slice(0, 120)));
    await p.route((u) => !/^http:\/\/localhost/.test(String(u)), (r) => { const u = r.request().url(), m = r.request().method();
      if (/functions\/v1\/alpi-chat/.test(u)) {
        if (m === 'GET') { p.pings++; if (opt.ping === 'down') return r.abort(); return r.fulfill({ status: opt.ping === 500 ? 500 : 200, contentType: 'application/json', body: JSON.stringify(opt.ping === 'noai' ? { ok: true, ai: false } : { ok: true, ai: true }) }); }
        p.posts.push({ body: r.request().postData(), headers: r.request().headers() });
        const a = (opt.answers || [])[p.posts.length - 1] || { status: 200, body: { ok: true, reply: 'The Standard account starts at $5,000.', links: [{ label: 'Account types', href: 'fx.html#vip' }] } };
        if (a === 'abort') return r.abort(); return r.fulfill({ status: a.status || 200, contentType: 'application/json', body: JSON.stringify(a.body) }); }
      return r.abort(); });
    await p.goto(O + '/' + page, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500); return p; };
  const st = (p) => p.evaluate(() => { const r = document.getElementById('ac'); if (!r) return null; const vis = (e) => !!e && getComputedStyle(e).display !== 'none';
    return { open: r.classList.contains('open'), launch: vis(r.querySelector('.ac-launch')), panel: vis(r.querySelector('.ac-panel')), rows: [...r.querySelectorAll('.ac-row')].map((x) => (x.classList.contains('me') ? 'me: ' : 'alpi: ') + x.querySelector('.ac-msg').textContent),
      chips: [...r.querySelectorAll('.ac-chips button')].map((x) => x.textContent), links: [...r.querySelectorAll('.ac-link')].map((x) => x.textContent + ' → ' + x.getAttribute('href')), fine: (r.querySelector('.ac-fine') || {}).textContent }; });
  try {
    // ① 준비 전에도 버튼은 뜬다 — 열면 "준비 중"이라고 사실대로 말한다 (답하는 척 · 질문 버튼 없음)
    for (const [n, ping] of [['함수가 없음/응답 없음', 'down'], ['AI 키 미설정(ai:false)', 'noai'], ['함수 오류(500)', 500]]) { const p = await open('support.html', { ping, answers: ['abort'] });
      const s0 = await st(p); await p.click('#ac .ac-launch'); await p.waitForTimeout(250); const s1 = await st(p);
      const d = await p.evaluate(() => ({ chips: document.querySelectorAll('#ac .ac-chips button').length, link: (document.querySelector('#ac .ac-link') || {}).textContent, href: (document.querySelector('#ac .ac-link') || { getAttribute() {} }).getAttribute('href'), ss: Object.keys(sessionStorage).join() }));
      ok(`${n} → 버튼은 뜬다 · 열면 "still being set up" 안내 + Help centre 링크 · 질문 버튼 없음 · 준비 표시 저장 안 함 · 에러 0`, !!s0 && s0.launch && !s0.open && s1.open && s1.rows.length === 1 && /^alpi: .*still being set up.*can’t answer questions yet/.test(s1.rows[0]) && d.chips === 0 && d.link === 'Help centre' && d.href === 'support.html' && d.ss === '' && p.errs.length === 0 && p.pings === 1, JSON.stringify([s1 && s1.rows, d]));
      await p.fill('#ac .ac-in input', 'What is the minimum deposit?'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); const s2 = await st(p);
      ok(`${n} → 그래도 물으면 지어내지 않고 "I can’t answer right now"`, s2.rows.length === 3 && /^me: What is the minimum deposit\?/.test(s2.rows[1]) && /^alpi: I can’t answer right now/.test(s2.rows[2]), JSON.stringify(s2.rows)); await p.close(); }
    // ② 7쪽 모두에서 버튼이 뜬다
    let seven = []; for (const f of PAGES) { const p = await open(f); const s = await st(p); seven.push(f + ':' + (s && s.launch && !s.panel && p.errs.length === 0 ? 'ok' : 'NO ' + JSON.stringify(p.errs))); await p.close(); }
    ok('준비됐으면 7쪽 모두 오른쪽 아래에 알피 버튼 (창은 닫힌 채) · 에러 0', seven.every((x) => /:ok$/.test(x)), seven.join(' '));
    // ③ 열기 · 인사 · 질문
    let p = await open('support.html', { answers: [null, { status: 200, body: { ok: true, reply: '<img src=x onerror="window.__xss=1"> I can’t see your account.', links: [{ label: 'Email support', href: 'mailto:support@alpexa.com' }, { label: 'Bad', href: 'https://evil.example/x' }, { label: 'Js', href: 'javascript:alert(1)' }] } }] });
    const pos = await p.evaluate(() => { const L = document.querySelector('.ac-launch'), r = L.getBoundingClientRect(), cs = getComputedStyle(L), bgOf = (e) => getComputedStyle(e).backgroundColor, sh = (e) => getComputedStyle(e).boxShadow, f = L.querySelector('.ac-fab'), h = L.querySelector('.ac-hint'), fr = f.getBoundingClientRect(), hr = h.getBoundingClientRect();
      return { right: innerWidth - r.right, bottom: innerHeight - r.bottom, label: L.getAttribute('aria-label'), bg: cs.backgroundColor, radius: parseFloat(cs.borderTopLeftRadius), h: r.height, text: h.textContent, inner: [bgOf(f), bgOf(h), sh(f), sh(h)].join('|'), inside: fr.left >= r.left && hr.right <= r.right && fr.right <= hr.left && fr.top >= r.top && hr.bottom <= r.bottom, floating: [...document.querySelectorAll('#ac > *')].filter((e) => getComputedStyle(e).display !== 'none').length }; });
    ok('버튼은 **하나**다 (2026-12-10 사장님 "합쳐… 2개가 떠 다니니 복잡해 보여"): 라임 알약 하나 안에 알피 얼굴 + "Ask Alpi" — 따로 뜬 말풍선·동그라미 없음', pos.bg === 'rgb(205, 241, 56)' && pos.radius >= 29 && pos.h === 58 && pos.text === 'Ask Alpi' && pos.inner === 'rgba(0, 0, 0, 0)|rgba(0, 0, 0, 0)|none|none' && pos.inside && pos.floating === 1, JSON.stringify(pos));
    await p.click('.ac-launch'); let s = await st(p);
    ok('버튼(오른쪽 아래 · 이름표 "Ask Alpi, the AI assistant") → 창이 열리고 인사 + 자주 묻는 것 4개 · "AI · 틀릴 수 있음 · 조언 아님" 표시', pos.right === 26 && pos.bottom === 26 && /AI assistant/.test(pos.label) && s.open && s.panel && !s.launch && s.rows.length === 1 && /^alpi: Hi, I’m Alpi — the AI assistant at Alpexa-FX/.test(s.rows[0]) && s.chips.length === 4 && s.fine === 'Alpi is an AI and can be wrong. Not financial advice.', JSON.stringify({ pos, s }));
    ok('열 때 서버를 부르지 않는다 (인사는 화면에 있는 글 — 질문할 때만 AI 호출)', p.posts.length === 0);
    await p.click('.ac-chips button'); await p.waitForTimeout(400); s = await st(p);
    const sent = JSON.parse(p.posts[0].body), hd = p.posts[0].headers;
    ok('자주 묻는 것 누르기 → POST {messages:[손님 질문]} 한 번 · 로그인/키 헤더 없음 · 답 + 링크 버튼', p.posts.length === 1 && JSON.stringify(sent) === JSON.stringify({ messages: [{ role: 'user', content: 'What is the minimum deposit?' }] }) && !hd.authorization && !hd.apikey &&
      s.rows.join('|') === 'alpi: Hi, I’m Alpi — the AI assistant at Alpexa-FX. Ask me about accounts, deposits, platforms, or how I work.|me: What is the minimum deposit?|alpi: The Standard account starts at $5,000.' && s.chips.length === 0 && s.links.join() === 'Account types → fx.html#vip', JSON.stringify({ sent, s }));
    await p.fill('.ac-in input', '  My withdrawal has not arrived  '); await p.keyboard.press('Enter'); await p.waitForTimeout(400); s = await st(p);
    const sent2 = JSON.parse(p.posts[1].body), xss = await p.evaluate(() => ({ ran: window.__xss === 1, imgs: document.querySelectorAll('#ac img').length }));
    ok('직접 입력 + Enter → 앞 대화까지 함께 보낸다(손님 → 알피 → 손님) · 입력 칸 비움', sent2.messages.length === 3 && sent2.messages.map((m) => m.role).join() === 'user,assistant,user' && sent2.messages[2].content === 'My withdrawal has not arrived' && (await p.inputValue('.ac-in input')) === '', JSON.stringify(sent2));
    ok('답 속의 태그는 글자로만 보인다(실행 0) · 링크는 사이트 안 주소/상담 메일만 — 바깥 주소·javascript: 는 버린다', !xss.ran && xss.imgs === 0 && /<img src=x onerror=/.test(s.rows[s.rows.length - 1]) && s.links.join(' | ') === 'Account types → fx.html#vip | Email support → mailto:support@alpexa.com', JSON.stringify({ xss, links: s.links }));
    await p.keyboard.press('Escape'); s = await st(p); const foc = await p.evaluate(() => document.activeElement.className);
    ok('Esc → 닫히고 초점이 버튼으로 · 다시 열면 대화가 그대로', !s.open && s.launch && foc === 'ac-launch' && (await (async () => { await p.click('.ac-launch'); return (await st(p)).rows.length; })()) === 5, JSON.stringify(s));
    await p.click('.ac-x'); ok('× 로도 닫힌다', !(await st(p)).open);
    const stored = await p.evaluate(() => ({ ss: Object.keys(sessionStorage).join(), ls: Object.keys(localStorage).join(), chat: JSON.stringify(sessionStorage).includes('withdrawal') }));
    ok('저장: sessionStorage 에 "서버 준비됨" 표시 하나뿐 — 대화·개인 정보를 저장하지 않는다', stored.ss === 'alpexa.chat.ok' && stored.ls === '' && !stored.chat, JSON.stringify(stored)); await p.close();
    // ④ AI 쪽 오류
    p = await open('fx.html', { answers: [{ status: 502, body: { ok: false, error: 'upstream', reply: 'I can’t answer right now. Our team can help.', links: [{ label: 'Email support', href: 'mailto:support@alpexa.com' }] } }, 'abort', null] });
    await p.click('.ac-launch'); await p.fill('.ac-in input', 'one'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); const e1 = await st(p);
    await p.fill('.ac-in input', 'two'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); const e2 = await st(p);
    await p.fill('.ac-in input', 'three'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    const third = JSON.parse(p.posts[2].body);
    ok('서버가 오류 안내를 주면 그 글 + 상담 메일 · 아예 응답이 없으면 "잠시 후 다시" + 도움말 링크 · 에러 0', /^alpi: I can’t answer right now\. Our team can help\.$/.test(e1.rows[e1.rows.length - 1]) && e1.links.join() === 'Email support → mailto:support@alpexa.com' && /^alpi: I can’t answer right now\. Please try again in a moment\.$/.test(e2.rows[e2.rows.length - 1]) && e2.links.includes('Help centre → support.html') && p.errs.length === 0, JSON.stringify({ e1: e1.rows, e2: e2.rows, l: e2.links }));
    ok('실패한 질문은 다음 요청에 섞지 않는다 (대화가 손님 → 알피 순서를 유지)', JSON.stringify(third) === JSON.stringify({ messages: [{ role: 'user', content: 'three' }] }), JSON.stringify(third)); await p.close();
    // ⑤ 자리 · 휴대폰
    for (const vp of [[1440, 900, false], [1280, 720, false], [390, 844, true]]) { p = await open('signals.html', { vp }); await p.click('.ac-launch'); await p.waitForTimeout(150);
      const g = await p.evaluate(() => { const r = document.querySelector('.ac-panel').getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
      ok(`@${vp[0]}: ${vp[2] ? '휴대폰 = 전체 화면' : '오른쪽 아래 창(392px) · 화면 안'} · 가로 스크롤 없음 · 에러 0`, (vp[2] ? (g.l === 0 && g.t === 0 && g.w === g.vw && g.h === g.vh) : (g.w === 392 && g.l + g.w === g.vw - 26 && g.t >= 26 && g.t + g.h === g.vh - 26)) && g.overflow <= 0 && p.errs.length === 0, JSON.stringify(g)); await p.close(); }
    // ⑥ 같은 탭에서는 준비 확인을 다시 하지 않는다
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), q = await ctx.newPage(); let pings = 0;
    await q.route((u) => !/^http:\/\/localhost/.test(String(u)), (r) => { if (/alpi-chat/.test(r.request().url()) && r.request().method() === 'GET') { pings++; return r.fulfill({ contentType: 'application/json', body: '{"ok":true,"ai":true}' }); } return r.abort(); });
    await q.goto(O + '/fx.html', { waitUntil: 'domcontentloaded' }); await q.waitForTimeout(400); await q.goto(O + '/about.html', { waitUntil: 'domcontentloaded' }); await q.waitForTimeout(400);
    ok('같은 탭에서 다른 쪽으로 가면 준비 확인을 다시 부르지 않는다(30분) · 버튼은 그대로 뜬다', pings === 1 && (await q.evaluate(() => !!document.querySelector('#ac .ac-launch'))), String(pings)); await ctx.close();
  } catch (e) { ok('실브라우저', false, String(e.message).slice(0, 300)); }
  await b.close(); server.close(); end();
})();
function end() { console.log(`\n${fail ? '🔴' : '🟢'} alpi-chat-widget: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); }
