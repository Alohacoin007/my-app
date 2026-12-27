#!/usr/bin/env node
// IB(파트너) 페이지 계약 — 새 디자인(v3 · 2026-11-27 사장님 시안 승인 "진행해").
//
// 모양만 바꿨다. 지켜야 할 것:
//   ① 글 내용 (제목 · 소개 · 핵심 정보 한 줄 · 양식 문구 · 완료 문구)
//   ② 신청 양식의 동작 그대로 — 같은 주소(broker-apply)로 같은 내용(name·email·notes·company)을 보낸다.
//      이름·이메일 검사 문구, 서버 오류·통신 오류 문구, 완료 화면까지 예전과 같다. 봇 덫(company)은 사람 눈에 안 보인다.
//   ③ 예전엔 팝업이었고 지금은 페이지 안 구역 — "Become a partner" 를 누르면 그 구역으로 가고 이름 칸에 커서가 간다.
//   ④ 2026-12-10 (사장님: 영상 샘플 확인 → "진행해" → "IB 페이지에 알피를 넣지마... 영상만 넣어"): 첫 화면에 **알피 없음** ·
//      "포털 미리보기" 구역에 실제 포털 화면을 **예시 숫자**로 찍은 영상. 영상은 보일 때만 내려받아 재생하고, 벗어나면 멈춘다. 휴대폰은 세로 영상.
//      움직임 줄이기 설정이면 자동 재생하지 않고 Play 버튼. 영상 옆에 "Example screens with sample numbers." 를 늘 적는다(실제 수익처럼 보이게 하지 않는다).
//   ⑤ 2026-12-26 (사장님 시안 B "B 사람들로 진행해"): 첫 화면 오른쪽 = 3D 그림(나 + 내가 소개한 손님 · 거래마다 동전이 나에게). 예전 궤도 선 그림 자리.
//      글·버튼과 겹치지 않는다 · 누르는 것을 막지 않는다 · 페이지가 다 뜬 뒤에만 받는다 · 3D 가 안 되면 포스터 · 움직임 줄이기면 정지 그림 · 합계나 손님 수를 지어내지 않는다.
//      같은 날 "A 누르기로 진행해": 둘레 사람을 누르면 그 사람이 거래한다 · 옆으로 밀면 돌아간다 · 휴대폰에서 세로로 밀면 페이지가 그대로 내려간다 · 안내 글은 한 번 누르면 사라진다.
// 네트워크 0 (신청 주소는 스텁). 공용 틀(메뉴·푸터)은 tests/site-shell.test.js 가 본다.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(REPO, 'ib.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const has = (s) => html.includes(s);

// ── ① 글 ──
// 2026-12-27 사장님 "복잡해 보여 심플하게 만들어봐" → 시안 A·B "너무 심플한데.." → 시안 C "IB C로 진행해"
const TEXT = ['<h1>They trade.<br>You earn.</h1>', '<p class="hero-sub">Refer traders to one account for FX, stocks and crypto. You earn on every lot they trade.</p>',
  '<a class="link" href="#apply" id="apOpen">Become a partner</a>', '<a class="link" href="agent.html">IB Portal</a>',
  'Already a partner? Sign in to the <a href="agent.html">IB Portal</a>.',
  'Become a partner', 'Tell us who you are — our partnership team will reply by email.', 'Full name', 'Email', 'Notes (optional)',
  'placeholder="Your audience, clients or expected volume"', 'Submit application', 'Application received', 'Thanks — our partnership team will contact you<br>at your email within one business day.'];
ok('글 내용 그대로 (제목 · 소개 · 수수료 안내 · 양식 · 완료 문구)', TEXT.every(has), TEXT.filter((x) => !has(x)).join(' | ').slice(0, 200));
ok('제목은 h1 하나 · 머리말 태그(title · description · canonical) 유지', (html.match(/<h1/g) || []).length === 1 && has('<title>Introducing Broker · Alpexa-FX</title>') && has('href="https://alpexa-sports.com/ib.html"') && /<meta name="description" content="Partner with Alpexa-FX/.test(html));
// 2026-12-05 화면 정리: 실제 설정값 $5 · 지급은 요청 후 승인(최소 $50) — 예전 '$8 · Weekly'는 실제와 달랐다.
const minPay = (fs.readFileSync(path.join(REPO, 'supabase/sql/agent_payout_guard.sql'), 'utf8').match(/NEW\.amount < (\d+) then/) || [])[1];
ok('맨 아래 한 줄은 실제 운영 사실만: $5 per lot · 최소 출금 = 서버 기준($50) · Real time · 같은 말이 첫 화면에 두 번 없다', ['<div><b>$5</b><span>per lot</span></div>', '<div><b>$' + minPay + '</b><span>minimum payout, on request</span></div>', '<div><b>Real time</b><span>commission on your dashboard</span></div>'].every(has) && minPay === '50' && !/class="specs?"/.test(html) && !/Partner Program<|Earn \$5 per lot on/.test(html));
const ppl = fs.existsSync(path.join(REPO, 'assets/ib-people.js')) ? fs.readFileSync(path.join(REPO, 'assets/ib-people.js'), 'utf8') : '', lite = fs.readFileSync(path.join(REPO, 'vendor/three-lite.js'), 'utf8');
ok('첫 화면 그림 = 3D 사람들 (설명 글 · 포스터 파일 있음) · 예전 궤도 선 그림 없음', /id="ibStage" role="img" aria-label="You are in the middle, with the traders you referred around you\. [^"]+"><img src="assets\/ib-people\.webp"/.test(html) && fs.existsSync(path.join(REPO, 'assets/ib-people.webp')) && !/Orbital line|<ellipse /.test(html));
ok('3D 파일은 우리 저장소에서 · 페이지가 다 뜬 뒤에만 받는다 (외부 주소 0)', /js\('vendor\/three-lite\.js\?v=\d+'/.test(html) && /js\('assets\/ib-people\.js\?v=\d+'/.test(html) && !/<script[^>]+(three-lite|ib-people)/.test(html) && ppl.length > 2000 && !/https?:/.test(ppl) && /LatheGeometry:\(\)=>/.test(lite));
ok('그림에 지어낸 숫자 없음: 글자는 "+$5" · 누르기 안내뿐 · 합계/난수 없음', /<b id="ibPlus" aria-hidden="true">\+\$5<\/b><i id="ibHint" aria-hidden="true">Tap anyone\.<\/i><\/div>/.test(html) && !!ppl && !/Math\.random|textContent|innerHTML/.test(ppl));
const TV = (f) => (fs.readFileSync(path.join(REPO, f), 'utf8').match(/three-lite\.js\?v=(\d+)/) || [])[1];
ok('두 페이지(IB · 알파펀드)가 같은 번호의 3D 파일을 쓴다 (캐시에 옛 파일이 섞이지 않게)', !!TV('ib.html') && TV('ib.html') === TV('fund.html'), JSON.stringify([TV('ib.html'), TV('fund.html')]));
// 2026-12-10 사장님 "IB 페이지에 알피를 넣지마": 이 페이지에 알피 그림을 두지 않는다 (챗봇 버튼은 공용 위젯이라 별개 — assets/alpi-chat.js).
ok('IB 페이지에 알피 그림 없음 (hero-alpi · rise-bot · rb-* · riseLook 없음)', !/hero-alpi|rise-bot|rb-head|rb-torso|riseLook/.test(html));
// 포털 미리보기 영상 (정적)
const vid = (html.match(/<video id="pvVid"[\s\S]*?<\/video>/) || [''])[0], vfile = (n) => { try { return fs.statSync(path.join(REPO, 'assets', 'video', n)).size; } catch (e) { return 0; } };
ok('포털 미리보기: 제목 · 설명 · "Example screens with sample numbers." · 안내 3칸(실제 포털에 있는 것만)', ['<span class="eyebrow">IB Portal</span><h2>See your dashboard before you apply</h2>', 'This is the screen partners sign in to: your commission by period, the customers linked to you, and what you can withdraw.',
  '<span>Example screens with sample numbers.</span>', '<b>Commission by period</b><span>Today, 7 days, this month or all time.</span>', '<b>Your customers</b><span>Who is linked to you, and who is trading.</span>', '<b>Withdraw on request</b><span>From $50, from the same screen.</span>'].every(has));
ok('영상 태그: 소리 없음 · 반복 · 화면 안 재생 · 미리 내려받지 않음(preload none · autoplay 속성 없음) · 멈춘 그림(poster) · 설명(aria-label)', /\bmuted\b/.test(vid) && /\bloop\b/.test(vid) && /\bplaysinline\b/.test(vid) && /preload="none"/.test(vid) && !/autoplay|\bsrc=/.test(vid) && /poster="assets\/video\/ib-portal\.jpg\?v=\d+"/.test(vid) && /aria-label="Screen recording of the IB Portal with sample numbers/.test(vid), vid.slice(0, 200));
ok('영상 파일: PC·휴대폰 × mp4·webm + 멈춘 그림 2장 — 전부 있고 가볍다 (영상 < 1.2MB · 그림 < 150KB)', ['ib-portal.mp4', 'ib-portal.webm', 'ib-portal-m.mp4', 'ib-portal-m.webm'].every((n) => vfile(n) > 100000 && vfile(n) < 1200000 && vid.includes('assets/video/' + n + '?v=')) && ['ib-portal.jpg', 'ib-portal-m.jpg'].every((n) => vfile(n) > 5000 && vfile(n) < 150000 && vid.includes('assets/video/' + n + '?v=')),
  JSON.stringify(['ib-portal.mp4', 'ib-portal.webm', 'ib-portal-m.mp4', 'ib-portal-m.webm', 'ib-portal.jpg', 'ib-portal-m.jpg'].map(vfile)));
const recSrc = (() => { try { return fs.readFileSync(path.join(REPO, 'tools', 'record-ib-video.js'), 'utf8'); } catch (e) { return ''; } })();
ok('녹화기(tools/record-ib-video.js): 서버 호출은 전부 가짜 응답 · 영상 안에 "Example · sample numbers" 표시 · 실서버 키/주소 없음', /tag\.textContent = 'Example · sample numbers'/.test(recSrc) && /agent_dashboard'\) return J\(dash\(\)\)/.test(recSrc) && /if \(!m\) return r\.abort\(\)/.test(recSrc) && !/supabase\.co|sb_publishable|service_role/.test(recSrc));
// ── ② 양식 (정적) ──
ok('신청 주소 = broker-apply (그대로) · 보내는 항목 = name · email · notes · company', has("var EP='https://grxnbgtfnaayeluenvqh.supabase.co/functions/v1/broker-apply';") && /JSON\.stringify\(\{ name:name, email:mail,\s*notes:document\.getElementById\('apNotes'\)\.value\.trim\(\),\s*company:document\.getElementById\('apHp'\)\.value \}\)/.test(html));
ok('입력 길이 제한 유지 (이름 200 · 이메일 200 · 메모 4000) · 봇 덫 칸 유지', /id="apName" maxlength="200" autocomplete="name"/.test(html) && /id="apMail" type="email" maxlength="200" autocomplete="email"/.test(html) && /id="apNotes" maxlength="4000"/.test(html) && /class="hp" id="apHp" name="company" tabindex="-1" autocomplete="off" aria-hidden="true"/.test(html));
ok('팝업 흔적 없음 (apOv · apsheet · apX) · 키·토큰 없음', !/apOv|apsheet|id="apX"/.test(html) && !/service_role|sb_secret|eyJ[A-Za-z0-9_-]{20,}/.test(html));

// ── 실브라우저 ──
function findChromium() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try {
    for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x)))
      for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; }
  } catch (_) {}
  return null;
}
let chromium = null;
try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} ib-page — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.jpg': 'image/jpeg', '.js': 'application/javascript', '.png': 'image/png', '.mp4': 'video/mp4', '.webm': 'video/webm', '.webp': 'image/webp' };
  const server = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (vw, vh, mobile, st, calm, noGL, touch) => {
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, isMobile: !!mobile, hasTouch: !!touch, reducedMotion: calm ? 'reduce' : 'no-preference' });
    page.got = []; page.on('request', (q) => page.got.push(q.url().split('/').pop())); if (noGL) await page.addInitScript(() => { delete window.WebGLRenderingContext; });
    page.vids = []; page.on('request', (q) => { if (/\.(mp4|webm)(\?|$)/.test(q.url())) page.vids.push(q.url().split('/').pop()); });
    const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 120)));
    await page.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), r => r.abort());   // 네트워크 0
    await page.routeWebSocket(/.*/, ws => ws.close());
    if (st) await page.route(/functions\/v1\/broker-apply/, (r) => { st.posts.push({ method: r.request().method(), body: r.request().postData() });
      if (st.mode === 'net') return r.abort(); if (st.mode === 'fail') return r.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false}' });
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await page.goto('http://localhost:' + server.address().port + '/ib.html', { waitUntil: 'load' });
    return { page, errs };
  };
  // 정해진 시간 뒤에 재지 않고 끝날 때까지 기다린다 (최대 10초 · 끝내 안 되면 아래 검사가 빨강). 2026-12-26: 3D 가 도는 페이지 + 느린 CI 에서 스크롤 중에 재서 배포가 막혔다
  const till = (page, fn) => page.waitForFunction(fn, null, { timeout: 10000 }).catch(() => {});
  const ui = (page) => page.evaluate(() => { const g = (i) => document.getElementById(i), vis = (e) => !!e && getComputedStyle(e).display !== 'none';
    return { err: vis(g('apErr')) ? g('apErr').textContent : '', form: vis(g('apForm')), okPanel: vis(g('apOk')), okText: g('apOk').textContent.replace(/\s+/g, ' ').trim(), btn: g('apSend').textContent, disabled: g('apSend').disabled }; });
  try {
    const A = { mode: 'ok', posts: [] }, a = await open(1440, 900, false, A);
    const lay = await a.page.evaluate(() => { const r = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top + scrollY), w: Math.round(b.width) }; };
      const hp = document.getElementById('apHp').getBoundingClientRect(), h1 = document.querySelector('h1');
      return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, specs: [...document.querySelectorAll('.facts > div')].map(r), h1px: parseFloat(getComputedStyle(h1).fontSize), h1w: +getComputedStyle(h1).fontWeight,
        hpHidden: hp.right < 0 || hp.width <= 1, cols: [...document.querySelectorAll('.apply > div')].map(r), inputBorder: getComputedStyle(document.getElementById('apName')).borderTopWidth + '/' + getComputedStyle(document.getElementById('apName')).borderBottomWidth }; });
    ok('PC: 가로 스크롤 0 · 페이지 에러 0 · 제목이 크고 가늘다 (≥ 80px · 300)', lay.overflow <= 0 && a.errs.length === 0 && lay.h1px >= 80 && lay.h1w === 300, JSON.stringify({ o: lay.overflow, e: a.errs, px: lay.h1px, w: lay.h1w }));
    ok('PC: 핵심 정보 3개가 한 줄 · 양식은 설명과 나란히 2칸', lay.specs.length === 3 && lay.specs.every((s) => s.t === lay.specs[0].t) && lay.cols.length === 2 && lay.cols[0].t === lay.cols[1].t && lay.cols[1].l > lay.cols[0].r, JSON.stringify({ specs: lay.specs, cols: lay.cols }));
    ok('PC: 입력칸은 밑줄만 (위 테두리 0 · 아래 1px) · 봇 덫은 화면 밖', lay.inputBorder === '0px/1px' && lay.hpHidden, JSON.stringify({ b: lay.inputBorder, hp: lay.hpHidden }));
    await a.page.click('#apOpen'); await till(a.page, () => document.activeElement.id === 'apName' && Math.abs(document.getElementById('apply').getBoundingClientRect().top) <= 40);
    const jump = await a.page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, top: Math.round(document.getElementById('apply').getBoundingClientRect().top) }));
    ok('"Become a partner" 를 누르면 양식 구역으로 가고 이름 칸에 커서', jump.focus === 'apName' && Math.abs(jump.top) <= 40, JSON.stringify(jump));
    await a.page.click('#apSend'); let u = await ui(a.page);
    ok('이름이 비면: "Please enter your name." · 전송 안 함', u.err === 'Please enter your name.' && A.posts.length === 0, JSON.stringify(u));
    await a.page.fill('#apName', '  Jane Doe  '); await a.page.fill('#apMail', 'not-an-email'); await a.page.click('#apSend'); u = await ui(a.page);
    ok('이메일이 틀리면: "Please enter a valid email." · 전송 안 함', u.err === 'Please enter a valid email.' && A.posts.length === 0, JSON.stringify(u));
    await a.page.fill('#apMail', ' jane@example.com '); await a.page.fill('#apNotes', '  40 clients in Seoul  '); await a.page.click('#apSend'); await till(a.page, () => getComputedStyle(document.getElementById('apOk')).display !== 'none'); u = await ui(a.page);
    const body = A.posts[0] ? JSON.parse(A.posts[0].body || '{}') : {};
    ok('올바르면: broker-apply 로 POST 1회 — 앞뒤 공백을 뗀 name · email · notes + 빈 company', A.posts.length === 1 && A.posts[0].method === 'POST' && JSON.stringify(body) === JSON.stringify({ name: 'Jane Doe', email: 'jane@example.com', notes: '40 clients in Seoul', company: '' }), JSON.stringify(A.posts));
    ok('성공하면: 양식이 사라지고 "Application received" 안내가 보인다', !u.form && u.okPanel && /^✓ Application received Thanks — our partnership team will contact you ?at your email within one business day\.$/.test(u.okText), JSON.stringify(u));
    await a.page.close();

    const B = { mode: 'fail', posts: [] }, b = await open(1440, 900, false, B);
    await b.page.fill('#apName', 'Jane'); await b.page.fill('#apMail', 'j@e.co'); await b.page.click('#apSend'); await till(b.page, () => getComputedStyle(document.getElementById('apErr')).display !== 'none'); u = await ui(b.page);
    ok('서버 오류면: "Something went wrong — please try again." · 버튼이 다시 눌린다 · 양식 유지', u.err === 'Something went wrong — please try again.' && !u.disabled && u.btn === 'Submit application' && u.form && !u.okPanel, JSON.stringify(u));
    await b.page.close();
    const C = { mode: 'net', posts: [] }, c = await open(1440, 900, false, C);
    await c.page.fill('#apName', 'Jane'); await c.page.fill('#apMail', 'j@e.co'); await c.page.click('#apSend'); await till(c.page, () => getComputedStyle(document.getElementById('apErr')).display !== 'none'); u = await ui(c.page);
    ok('통신 오류면: "Network error — please try again." · 버튼이 다시 눌린다', u.err === 'Network error — please try again.' && !u.disabled && u.btn === 'Submit application', JSON.stringify(u));
    await c.page.close();

    const m = await open(390, 844, true, { mode: 'ok', posts: [] });
    const ml = await m.page.evaluate(() => { const t = (s) => [...document.querySelectorAll(s)].map((e) => Math.round(e.getBoundingClientRect().top + scrollY)); return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, specs: t('.facts > div'), cols: t('.apply > div') }; });
    ok('모바일: 가로 스크롤 0 · 핵심 정보와 양식이 세로로 쌓인다 · 페이지 에러 0', ml.overflow <= 0 && ml.specs[1] > ml.specs[0] && ml.cols[1] > ml.cols[0] && m.errs.length === 0, JSON.stringify(ml));
    await m.page.close();

    // ── ④ 알피 + 포털 미리보기 영상 ──
    const V = (page) => page.evaluate(() => { const v = document.getElementById('pvVid'), r = v.getBoundingClientRect(), b = document.getElementById('pvBtn'); return { src: v.getAttribute('src') || '', poster: v.getAttribute('poster'), paused: v.paused, t: v.currentTime, box: [Math.round(r.width), Math.round(r.height)], btn: getComputedStyle(b).display !== 'none' ? b.textContent : null, err: v.error ? v.error.code : 0 }; });
    const toVid = async (page) => { await page.evaluate(() => document.getElementById('pvVid').scrollIntoView({ block: 'center' })); };
    const d = await open(1440, 900, false);
    const sz = await d.page.evaluate(() => { const R = (s) => document.querySelector(s).getBoundingClientRect(), v = R('#pvVid'), p = R('.pv-pts'), pts = [...document.querySelectorAll('.pv-pt')].map((e) => Math.round(e.getBoundingClientRect().top)); return { vw: Math.round(v.width), right: p.left >= v.right + 20, sameTop: Math.abs(p.top - R('.pv-frame').top) <= 2, stacked: pts[1] > pts[0] && pts[2] > pts[1], share: v.width / (innerWidth - 2 * R('.pv-head').left) }; });
    ok('PC: 영상은 화면 폭의 절반 남짓 (2026-12-10 사장님 "영상이 너무 커... 조금 작게" → "조금만 더 줄이자" — 전체 폭 1311 → 824 → 약 720px) · 안내 3칸은 영상 오른쪽에 세로로', sz.vw >= 660 && sz.vw <= 760 && sz.share < 0.6 && sz.right && sz.sameTop && sz.stacked, JSON.stringify(sz));
    let v0 = await V(d.page);
    ok('PC: 영상은 보이기 전에는 내려받지 않는다 (요청 0 · src 없음 · 멈춘 그림만) · 버튼 없음', d.page.vids.length === 0 && v0.src === '' && /ib-portal\.jpg/.test(v0.poster) && v0.btn === null, JSON.stringify([d.page.vids, v0]));
    await toVid(d.page); let played = true; try { await d.page.waitForFunction(() => { const v = document.getElementById('pvVid'); return !v.paused && v.currentTime > 0.4; }, null, { timeout: 12000 }); } catch (e) { played = false; }
    let v1 = await V(d.page);
    ok('PC: 화면에 들어오면 가로 영상(ib-portal.mp4 또는 .webm)을 받아 **실제로 재생된다** · 16:9', played && /^assets\/video\/ib-portal\.(mp4|webm)\?v=\d+$/.test(v1.src) && v1.err === 0 && Math.abs(v1.box[0] / v1.box[1] - 16 / 9) < 0.02 && d.page.vids.length >= 1 && d.page.vids.every((x) => /^ib-portal\.(mp4|webm)/.test(x)), JSON.stringify([played, v1, d.page.vids.slice(0, 3)]));
    await d.page.evaluate(() => window.scrollTo(0, 0)); await till(d.page, () => scrollY === 0 && document.getElementById('pvVid').paused); const v2 = await V(d.page);
    ok('PC: 화면에서 벗어나면 멈춘다 · 페이지 에러 0 · 가로 스크롤 0', v2.paused && d.errs.length === 0 && (await d.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, JSON.stringify([v2.paused, d.errs]));
    await d.page.close();
    const ph = await open(390, 844, true); await toVid(ph.page); let playedM = true; try { await ph.page.waitForFunction(() => { const v = document.getElementById('pvVid'); return !v.paused && v.currentTime > 0.4; }, null, { timeout: 12000 }); } catch (e) { playedM = false; }
    const vm = await V(ph.page), mh = await ph.page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    ok('휴대폰: 세로 영상(ib-portal-m)과 세로 멈춘 그림 · 실제로 재생 · 39:70 · 폭 270px 이하 · 가로 스크롤 0 · 에러 0', playedM && /^assets\/video\/ib-portal-m\.(mp4|webm)\?v=\d+$/.test(vm.src) && /ib-portal-m\.jpg/.test(vm.poster) && Math.abs(vm.box[0] / vm.box[1] - 39 / 70) < 0.02 && vm.box[0] <= 270 && mh.overflow <= 0 && ph.errs.length === 0, JSON.stringify([playedM, vm, mh, ph.errs]));
    await ph.page.close();
    const q = await open(1440, 900, false, null, true); await toVid(q.page); await q.page.waitForTimeout(900); const c0 = await V(q.page);
    await q.page.click('#pvBtn'); let playedC = true; try { await q.page.waitForFunction(() => { const v = document.getElementById('pvVid'); return !v.paused && v.currentTime > 0.3; }, null, { timeout: 12000 }); } catch (e) { playedC = false; } const c1 = await V(q.page);
    await q.page.click('#pvBtn'); await till(q.page, () => document.getElementById('pvVid').paused); const c2 = await V(q.page);
    ok('움직임 줄이기 설정: 자동 재생 안 함(요청 0 · 멈춘 그림) · Play 를 누르면 재생 → Pause 를 누르면 멈춤', c0.src === '' && c0.btn === 'Play' && playedC && c1.btn === 'Pause' && c2.paused && c2.btn === 'Play' && q.errs.length === 0, JSON.stringify([c0, playedC, c1.btn, c2.paused, c2.btn]));
    await q.page.close();

    // ── ⑤ 첫 화면 3D 그림 ──
    const live = (page) => page.waitForFunction(() => window.IbPeople && document.getElementById('ibStage').classList.contains('live'), null, { timeout: 15000 }).catch(() => {});
    const G = (page) => page.evaluate(() => { const st = document.getElementById('ibStage'); if (!st) return null; const f = st.getBoundingClientRect(), img = st.querySelector('img'), T = (s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); return r.getBoundingClientRect(); };
      const txt = ['.page-hero h1', '.page-hero .hero-sub', '.page-hero .hero-cta'].map(T), specs = document.querySelector('.page-hero .facts').getBoundingClientRect(), hit = [...document.querySelectorAll('.page-hero .hero-cta a, .nav a')].filter((a) => a.offsetWidth && getComputedStyle(a).visibility === 'visible').filter((a) => { const b = a.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return e && (e === st || st.contains(e)); }).length;
      // over = 글자가 그림 상자 안으로 들어온 폭. 맨 왼쪽 사람은 상자 끝에서 11% 넘게 안쪽에 있다 → 9% 까지는 닿지 않는다 (여기 글꼴은 실제 Inter 보다 넓다)
      return { live: st.classList.contains('live'), poster: img.offsetWidth > 0 && img.naturalWidth > 0, frames: window.IbPeople ? IbPeople.frames : -1, people: window.IbPeople ? IbPeople.people : -1, w: Math.round(f.width), h: Math.round(f.height), over: Math.max(...txt.map((r) => Math.min(r.right - f.left, r.bottom - f.top, f.bottom - r.top))), specs: Math.round(specs.top - f.bottom),
        hit, x: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    for (const [vw, vh] of [[1440, 900], [1280, 640], [1100, 800]]) { const t = await open(vw, vh, false); await t.page.waitForTimeout(600); const c = await t.page.evaluate(() => { const b = [...document.querySelectorAll('body *')].find((e) => getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().bottom > innerHeight - 60 && e.getBoundingClientRect().width < 120 && e.offsetWidth > 30), s = [...document.querySelectorAll('.facts span')].pop(), q = document.createRange(); q.selectNodeContents(s); return b ? [Math.round(q.getBoundingClientRect().right), Math.round(b.getBoundingClientRect().left)] : null; });
      ok(`PC ${vw}×${vh}: 핵심 정보 줄이 도움말 버튼에 가리지 않는다`, !!c && c[0] <= c[1], JSON.stringify(c)); await t.page.close(); }
    for (const [n, vw, vh, mob] of [['PC 1440', 1440, 900, false], ['PC 1920', 1920, 1080, false], ['노트북 1100', 1100, 800, false], ['태블릿 900', 900, 1100, false], ['휴대폰 390', 390, 844, true], ['휴대폰 320', 320, 640, true]]) {
      const t = await open(vw, vh, mob); await t.page.evaluate(() => { const s = document.getElementById('ibStage'); if (s && innerWidth <= 820) s.scrollIntoView({ block: 'center' }); }); await live(t.page); const g0 = await G(t.page); await t.page.waitForFunction((n) => window.IbPeople && IbPeople.frames > n, g0 ? g0.frames : 0, { timeout: 10000 }).catch(() => {}); const g1 = await G(t.page);
      ok(`3D(${n}): 켜지고 스스로 움직인다 · 손님 8 · 글과 겹치지 않는다 · 아래 정보 줄 위에서 끝난다 · 링크를 막지 않는다 · 가로 스크롤 0 · 에러 0`, !!g1 && g1.live && !g1.poster && g1.frames > g0.frames && g1.people === 8 && g1.over <= g1.w * 0.09 && g1.specs >= -1 && g1.hit === 0 && g1.x <= 0 && g1.h >= 300 && t.errs.length === 0, JSON.stringify([g1, t.errs]));
      await t.page.close();
    }
    const I = (page) => page.evaluate(() => { const h = document.getElementById('ibHint'); return { trades: IbPeople.trades, turn: IbPeople.turn, hint: h ? h.style.opacity : null }; });
    for (const mob of [false, true]) { const n = mob ? '휴대폰' : 'PC', t = mob ? await open(390, 844, true, null, false, false, true) : await open(1440, 900, false); await live(t.page);
      if (mob) { await t.page.evaluate(() => document.getElementById('ibStage').scrollIntoView({ block: 'center' })); await t.page.waitForTimeout(150); }
      const poke = (x, y) => mob ? t.page.touchscreen.tap(x, y) : t.page.mouse.click(x, y), i0 = await I(t.page), box = await t.page.evaluate(() => { const b = document.getElementById('ibStage').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
      await poke(box[0] + box[2] * 0.94, box[1] + box[3] * 0.12); await t.page.waitForTimeout(150); const i1 = await I(t.page);                                // 빈 곳
      let i2 = i1; for (let k = 0; k < 4 && i2.trades === 0; k++) { const s = await t.page.evaluate((k) => IbPeople.spot([1, 6, 3, 4][k]), k); await poke(s[0], s[1]); await t.page.waitForFunction(() => IbPeople.trades > 0, null, { timeout: 1500 }).catch(() => {}); i2 = await I(t.page); }
      const plus = await t.page.waitForFunction(() => +document.getElementById('ibPlus').style.opacity > 0.5, null, { timeout: 10000 }).then(() => true, () => false);
      ok(`3D(${n}) 누르기: 빈 곳은 아무 일 없음 · 사람을 누르면 거래 1번 → "+$5" 가 뜬다 · 안내 글은 처음에 보이고 누르면 사라진다 · 에러 0`, i0.trades === 0 && i0.hint === '1' && i1.trades === 0 && i2.trades === 1 && plus && i2.hint === '0' && t.errs.length === 0, JSON.stringify([i0, i1, i2, plus, t.errs]));
      if (!mob) { const y = box[1] + box[3] * 0.5, x = box[0] + box[2] * 0.4, r0 = await I(t.page); await t.page.mouse.move(x, y); await t.page.mouse.down(); await t.page.mouse.move(x + 160, y, { steps: 8 }); await t.page.mouse.up(); await t.page.waitForFunction((v) => IbPeople.turn - v > 0.6, r0.turn, { timeout: 5000 }).catch(() => {}); const r1 = await I(t.page);
        ok('3D(PC) 옆으로 밀면 돌아간다 · 미는 것은 거래로 치지 않는다', r1.turn - r0.turn > 0.6 && r1.trades === r0.trades, JSON.stringify([r0, r1])); }
      else { const y0 = await t.page.evaluate(() => scrollY), c = await t.page.context().newCDPSession(t.page), X = box[0] + box[2] / 2, Y = box[1] + box[3] * 0.7, touch = (type, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: y == null ? [] : [{ x: X, y }] });
        await touch('touchStart', Y); for (let i = 1; i <= 10; i++) { await touch('touchMove', Y - i * 20); await t.page.waitForTimeout(16); } await touch('touchEnd');
        await t.page.waitForFunction((v) => scrollY - v > 120, y0, { timeout: 5000 }).catch(() => {}); const y1 = await t.page.evaluate(() => scrollY);
        ok('3D(휴대폰) 그림 위에서 세로로 밀면 페이지가 내려간다 (화면이 그림에 갇히지 않는다) · 거래로 치지 않는다', y1 - y0 > 120 && (await I(t.page)).trades === i2.trades, JSON.stringify([y0, y1])); }
      await t.page.close(); }
    const cp = await open(1440, 900, false, null, true); await live(cp.page); await cp.page.waitForTimeout(300); const s0 = await G(cp.page); await cp.page.waitForTimeout(500); const s1 = await G(cp.page);
    ok('3D · 움직임 줄이기 설정: 정지 그림 한 장 (계속 그리지 않는다)', !!s1 && s1.live && s1.frames === s0.frames && await cp.page.evaluate(() => document.getElementById('ibHint').style.opacity === '0'), JSON.stringify([s0, s1])); await cp.page.close();
    const np = await open(1440, 900, false, null, false, true); await np.page.waitForTimeout(500); await till(np.page, () => document.querySelector('#ibStage img').naturalWidth > 0); const n1 = await G(np.page);
    ok('3D 가 안 되는 기기: 포스터 그림이 남는다 · 3D 파일을 받지 않는다 · 에러 0', !!n1 && !n1.live && n1.poster && !np.page.got.some((u) => /three-lite|ib-people\.js/.test(u)) && np.errs.length === 0, JSON.stringify([n1, np.errs])); await np.page.close();
  } catch (e) { ok('실브라우저 측정', false, String(e.message).slice(0, 220)); }
  await browser.close(); server.close(); done();
})();
