#!/usr/bin/env node
// 로그인 화면 계약 (2026-11-27 사장님 시안 승인 "다크 버젼으로 진행해").
//
// 디자인 = 모바일 FX 앱(fx-app.html)의 다크 문법: 순검정 바탕 · 주황 한 색 · 크고 가는 숫자 · 가는 선 · 알약 버튼.
// **인증 경로는 0 변경** — 로그인 · 계좌번호 로그인 · 프로필 · 캐시 정리 · 세션 저장(sessionStorage) · 기기별 착지 · 비밀번호 재설정 · Face ID.
// 새로 지키는 것: 왼쪽 큰 숫자는 실제 시세만(받기 전 = 비움 · 멈추면 live 꺼짐) · 고른 서버를 따라간다 · FX 사이트에서 왔을 때만 사이트 메뉴.
// 스텁 피드 · 네트워크 0.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const REPO = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const html = fs.readFileSync(path.join(REPO, 'login.html'), 'utf8');
const engine = (h) => { const a = h.indexOf('<script>\nconst SERVERS=['), b = h.indexOf('</script>', a); return a < 0 ? '' : h.slice(a, b); };
let before = ''; try { before = cp.execSync('git show d17c83b:login.html', { cwd: REPO, maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (_) {}
// 승인된 변경 (2026-12-01 사장님 "전부 fx 플랫폼으로 · 로그인도 무조건 fx 로 진입"): 서버 = FX 고정 · 착지 = 항상 FX (앱 안 복귀 토큰만 예외).
// 이 세 곳만 옛 글자로 되돌려 비교 → 그 밖의 인증 흐름은 여전히 글자 하나까지 같아야 한다.
const FX_ONLY = [["\n  // 터미널 문 (2026-12-07 사장님 \"컴퓨터에서 로그인하는데 알파 펀드로 넘어가\"): PC 에서 터미널 로그인 화면(?skin=wt)으로 들어온 손님은 터미널로 — 문이 계좌 종류보다 먼저다.\n  // 고정 토큰 → 고정 페이지(URL 이 목적지를 고르지 못한다). My Account 문(?switch=1)·폰은 종전대로 계좌 종류를 따른다. 계약: tests/terminal-door-landing.test.js\n  try{ if(!mobile && /(^|[?&])skin=wt(&|$)/.test(location.search)) return 'webtrade.html'; }catch(e){}", ""],   /* ← 터미널 문(2026-12-07) — Alpha 착지 쌍보다 먼저 되돌린다(그 쌍의 옛 글자가 이어져야 맞는다) */ ["rp:{ name:'Alpexa-FX',", "rp:{ name:'Alpexa Suisse',"], ["let selServer=0,savePw", "let selServer=1,savePw"], ["function selectServer(i){i=0;selServer=0;   /* FX 고정 (2026-12-01) — 저장된 예전 선택(Crypto·Sports)도 FX 로 */ ", "function selectServer(i){selServer=i;"], ["  // FX 고정 (2026-12-01 사장님 \"전부 fx 플랫폼으로 · 로그인도 무조건 fx\"): 서버 선택으로는 더 이상 Crypto·Sports 로 가지 않는다.\n  // 앱 안에서 넘어온 복귀 토큰(폐쇄 허용목록 · 1회 소비)만 그 화면으로 돌려보낸다 — \"소프트웨어 안에서 변경은 가능\".\n  if(dest2==='sports-live') return 'sports-live.html';\n  if(dest2==='sports-dashboard') return 'sports-dashboard.html';\n", "  // Device routing (2026-07-17, 사장님 지시): PC + Crypto = the widget DASHBOARD,\n  // phone = the mobile app — mirrors the Sports/FX branches below exactly.\n  if(server===1) return mobile ? 'crypto-live.html' : 'crypto-dashboard.html';\n  if(server===2){\n    // Device routing, mirroring FX below: PC → the widget DASHBOARD (컴퓨터용),\n    // phone → the mobile app. An explicit return-token still wins either way\n    // (dashboard round-trip, or a path back to the app), and is consumed once above.\n    if(dest2==='sports-live') return 'sports-live.html';\n    if(dest2==='sports-dashboard') return 'sports-dashboard.html';\n    return mobile ? 'sports-live.html' : 'sports-dashboard.html';\n  }\n"], ["\n    // 계좌 종류(가입 때 고른 것) → 어느 화면으로 갈지. 화면 선택일 뿐(돈·권한 아님) — 없으면 종전대로 FX 앱.\n    try{ var _at=(au.data.user.user_metadata||{}).acct_type; if(_at==='fund'||_at==='self') localStorage.setItem('alpexa.acctType',_at); else localStorage.removeItem('alpexa.acctType'); }catch(e){}", ""], ["\n  // Alpha Fund 투자자 (2026-12-01 사장님 시안 승인): 가입 때 Alpha Fund 를 고른 손님은 심플한 투자자 화면으로. 복귀 토큰 'alpha' 도 같은 폐쇄 허용목록.\n  if(dest2==='alpha') return 'alpha.html';\n  try{ if(localStorage.getItem('alpexa.acctType')==='fund') return 'alpha.html'; }catch(e){}", ""]];   // 끝의 두 곳 = Alpha Fund 투자자 착지 (2026-12-01 시안 승인): 계좌 종류 읽기 · alpha.html 분기
let pairsOnce = true;   // 각 쌍은 되돌리는 순서대로 정확히 1번 맞아야 한다 (앞 쌍을 되돌린 뒤에야 이어지는 쌍이 있다)
const engL = engine(html), engLBack = FX_ONLY.reduce((s, p) => { if (s.split(p[0]).length !== 2) pairsOnce = false; return s.split(p[0]).join(p[1]); }, engL);
if (before) ok('인증 스크립트가 새 디자인 전과 글자 하나까지 같다 (로그인 · 재설정 · Face ID — 승인된 FX 고정 세 곳 · 브랜드 표기 한 곳 · Alpha 착지 두 곳 · 터미널 문 한 곳 외 0 변경)', engL.length > 15000 && pairsOnce && engLBack === engine(before), engL.length + ' vs ' + engine(before).length);
else console.log('  ⏭️  옛 파일 대조 생략 (얕은 복제)');
ok('세션 저장 = sessionStorage · createClient 1개 (3곳 락스텝 유지)', (html.match(/createClient\(/g) || []).length === 1 && /auth:\{storage:_ss,persistSession:true/.test(html));
ok('스크립트가 쓰는 요소가 전부 있다', ['wrap', 'errBar', 'errTxt', 'srvSeg', 'loginInput', 'pwInput', 'eyeIcon', 'signinBtn', 'signinTxt', 'spinner', 'bioBtn', 'bioTxt', 'serverVal', 'serverSheet', 'serverList', 'serverSearch', 'loginForm', 'qrForm', 'tab-login', 'tab-qr', 'saveBox', 'qrBox', 'qrTimer', 'successScreen', 'splashMark', 'resetScreen', 'resetSub', 'resetPw', 'toast']
  .every((id) => new RegExp('id="' + id + '"').test(html)) && (html.match(/class="srv-opt"/g) || []).length === 3 && ['wordmark', 'overline', 'h1'].every((c) => new RegExp('class="[^"]*\\b' + c + '\\b').test(html)));
ok('디자인 토큰 = 모바일 FX 앱 다크 (순검정 · 주황 #FF9F0A · 오름 파랑 · 내림 빨강) · 옛 파랑 버튼 · 네모 A 표식 없음', /--bg:#000/.test(html) && /--acc:#FF9F0A/.test(html) && /--up:#0A6CFF/.test(html) && /--down:#FF3B30/.test(html) && !/class="amark"/.test(html) && !/linear-gradient\(160deg,#3a5bf0/.test(html));
ok('큰 숫자는 실제 시세만: prices 를 읽고 · 난수 없음 · 스프레드 식은 서버 청산과 같다 · 터미널 스킨에서는 읽지 않는다', /rest\/v1\/prices\?symbol=in\./.test(html) && !/Math\.random/.test(html) && /Math\.max\(0\.1,\s*s\+mk\)/.test(html) && /get\('skin'\)==='wt'/.test(html));
ok('터미널 스킨 유지: body.wt-skin · FX 서버 고정 · 서버 고르기 숨김', /body\.wt-skin \.face /.test(html) && /selectServer\(0\)/.test(html) && /seg\.parentElement\.style\.display='none'/.test(html));
// 터미널 로그인 = 우리 로그인 화면과 같은 모양 + 다섯 종목 가격 · 변동 % · 당일 고가 · 저가 (2026-12-26 사장님 "챠트 뺀 디자인에 % change, day high low" → "A로 진행해").
const quotes = (() => { try { return fs.readFileSync(path.join(REPO, 'assets/login-quotes.js'), 'utf8'); } catch (_) { return ''; } })();
ok('터미널 시세: 가격 = prices · 고저와 전일 종가 = 서버 일봉 — 난수 · 견본 숫자 없음 · 외부 주소 없음 · 터미널 스킨에서만 받는다', /rest\/v1\/prices\?symbol=in\./.test(quotes) && /-prices\?candles=/.test(quotes) && /tf=D1/.test(quotes) && !/Math\.random/.test(quotes) && !/https:\/\/(?!grxnbgtfnaayeluenvqh\.supabase\.co)/.test(quotes) && /js\('assets\/login-quotes\.js/.test(html) && !/<script[^>]+src="assets\/login-quotes/.test(html));
ok('터미널 시세: 로그인과 분리 — 계정 · 비밀번호 · 세션 · 로컬 저장을 만지지 않는다', quotes.length > 500 && !/loginInput|pwInput|doLogin|_db\b|localStorage|sessionStorage|auth\b/.test(quotes));
ok('터미널: 3D · 차트 없음 (사장님 2026-12-26 "3d 빼고" · "챠트 제거하고")', !/three-lite|login-candles|canvas/i.test(html + quotes) && !fs.existsSync(path.join(REPO, 'assets/login-candles.js')));

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} login-page — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.jpg': 'image/jpeg', '.js': 'application/javascript', '.png': 'image/png', '.json': 'application/json' };
  const server = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const ORIGIN = () => 'http://localhost:' + server.address().port;
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  const PX = { EURUSD: 1.0975, GBPUSD: 1.31229, USDJPY: 159.3215, BTC: 61983.78, ETH: 1739.15, SOL: 73.5, SPACEX: 155.15, NVDA: 141.4, XAUUSD: 3632.06 };
  // 일봉 견본: 금 · 토 없음 · 일요일(12-20) 짧은 봉 · 월(12-21) — 일요일 봉은 월요일에 합쳐져야 한다
  const D = (d, o, h, l, c) => ({ t: Date.UTC(2026, 11, d), o, h, l, c });
  const DAY = { SPACEX: [D(18, 150, 151, 149, 150), D(21, 153, 157.2, 152, 155)], NVDA: [D(18, 140, 141, 139, 140), D(21, 141, 143, 139.5, 141.4)], XAUUSD: [D(18, 3600, 3610, 3590, 3600), D(20, 3601, 3640, 3599, 3630), D(21, 3630, 3635, 3611, 3632)], EURUSD: [D(18, 1.1, 1.101, 1.099, 1.1), D(21, 1.1, 1.0988, 1.0961, 1.0975)] };
  const open = async (url, vw, vh, mobile, st, opt) => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, isMobile: !!mobile, hasTouch: !!mobile });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
    await page.addInitScript((ls) => { window.__LOGIN_POLL_MS = 150; window.__LOGIN_TURN_MS = 700; window.__faceSeen = []; try { Object.keys(ls || {}).forEach((k) => localStorage.setItem(k, ls[k])); } catch (e) {}
      const tick = () => { const f = document.getElementById('face'), n = f && f.querySelector('.num'); if (f && n && +getComputedStyle(f).opacity > 0.02) { const v = n.textContent; if (!window.__faceSeen.includes(v)) window.__faceSeen.push(v); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, (opt && opt.ls) || null);
    await page.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), r => r.abort());   // 네트워크 0
    await page.routeWebSocket(/.*/, ws => ws.close());
    if (!st.noFeed) await page.route(/rest\/v1\/prices/, async (r) => { st.calls = (st.calls || 0) + 1; if (st.delay) await new Promise((z) => setTimeout(z, st.delay)); const at = new Date(Date.now() - (st.ageMs || 0)).toISOString();
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(Object.entries(Object.assign({}, PX, st.px || {})).map(([symbol, mid]) => ({ symbol, mid, spr_pts: st.spr == null ? 0.5 : st.spr, updated_at: at }))) }); });
    if (!st.noFeed) await page.route(/(fx|stock)-prices\?candles=/, (r) => { const m = r.request().url().match(/candles=([A-Z]+)/)[1]; return DAY[m] ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, candles: DAY[m] }) }) : r.fulfill({ status: 502, contentType: 'application/json', body: '{"ok":false}' }); });
    if (st.mk !== undefined) await page.route(/rest\/v1\/pricing_marks/, (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ markup_pts: st.mk }]) }));
    await page.goto(ORIGIN() + '/' + url, Object.assign({ waitUntil: 'load' }, (opt && opt.from) ? { referer: ORIGIN() + '/' + opt.from } : {}));
    return { page, errs, ctx };
  };
  const S = (page) => page.evaluate(() => { const q = (s) => document.querySelector(s), t = (e) => e ? e.textContent.trim() : '', vis = (e) => !!e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0;
    const f = q('#face'), btn = q('#signinBtn'), b = btn.getBoundingClientRect(), on = q('.srv-opt.on');
    return { bg: getComputedStyle(document.body).backgroundColor, h1: t(q('.h1')), brand: t([...document.querySelectorAll('.wordmark *')].find((e) => vis(e)) || q('.wordmark')), menu: vis(q('.lg-menu')), menuLinks: [...document.querySelectorAll('.lg-menu a')].map((a) => a.getAttribute('href')).join(' '),
      srv: on ? t(on) : '', srvBg: on ? getComputedStyle(on).backgroundColor : '', srvVis: vis(q('#srvSeg')), btnBg: getComputedStyle(btn).backgroundColor, btnR: getComputedStyle(btn).borderRadius, btnIn: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth,
      faceOp: f ? +getComputedStyle(f).opacity : -1, faceVis: vis(f), live: !!f && f.classList.contains('live'), lbl: t(q('#face .lbl')), num: t(q('#face .num')), numW: q('#face .num') ? +getComputedStyle(q('#face .num')).fontWeight : 0, numCls: q('#face .num') ? q('#face .num').className : '',
      numFit: q('#face .num') ? q('#face .num').scrollWidth <= q('#face').clientWidth + 1 : true, kv: [...document.querySelectorAll('#face .kv > div')].map((d) => t(d).replace(/\s+/g, ' ')).join(' | '), seen: window.__faceSeen.join(' , '),
      err: vis(q('#errBar')) ? t(q('#errTxt')) : '', eye: getComputedStyle(q('.eye'), '::after').content.replace(/"/g, ''), pwType: q('#pwInput').type, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      wrapBg: getComputedStyle(q('#wrap')).backgroundColor, foot: vis(q('.lg-foot')), selServer: typeof selServer === 'number' ? selServer : null }; });
  const until = async (page, fn, ms) => { const t = Date.now(); for (;;) { const s = await S(page); if (fn(s) || Date.now() - t > (ms || 4000)) return s; await page.waitForTimeout(60); } };
  try {
    // ── 기본 (바로 들어옴: 앱 · 스포츠 사이트 · 로그아웃 뒤) ──
    const A = { mk: 0 }, a = await open('login.html', 1440, 900, false, A);
    const s1 = await until(a.page, (x) => x.faceOp > 0.98 && x.num === '1.09750');
    ok('PC: 순검정 바탕 · 제목 Log in · 로그인 버튼 = 주황 알약 · 서버 고르기는 보이지 않는다 (FX 고정)', s1.bg === 'rgb(0, 0, 0)' && s1.h1 === 'Log in' && s1.btnBg === 'rgb(255, 159, 10)' && parseFloat(s1.btnR) >= 20 && !s1.srvVis, JSON.stringify({ bg: s1.bg, h1: s1.h1, btn: s1.btnBg, r: s1.btnR, srv: s1.srvBg }));
    ok('PC: 바로 들어오면 — 브랜드 Alpexa-FX · 사이트 메뉴 없음 · 서버 = FX 고정', s1.brand === 'Alpexa-FX' && !s1.menu && s1.srv === 'FX' && s1.selServer === 0, JSON.stringify({ brand: s1.brand, menu: s1.menu, srv: s1.srv }));
    const s2 = s1;
    ok('PC: 큰 숫자 = FX 실제 시세 (EUR/USD · live) · 가는 굵기 · 칸을 넘지 않는다 · 아래 줄 = 실제 스프레드 · GBP/USD · USD/JPY', s2.num === '1.09750' && s2.lbl === 'EUR/USD · live' && s2.live && s2.numW <= 300 && s2.numFit && s2.kv.replace(/ /g, '') === 'Spread0.5pips|GBP/USD1.31229|USD/JPY159.322', JSON.stringify({ srv: s2.srv, num: s2.num, kv: s2.kv }));
    A.px = { EURUSD: 1.09771 }; A.spr = 0.2; const s3 = await until(a.page, (x) => x.num === '1.09771' && /t-up/.test(x.numCls));
    ok('실시간: 오르면 숫자가 바뀌고 잠깐 파랑(앱과 같은 규칙) · 스프레드도 따라 움직인다', s3.num === '1.09771' && /t-up/.test(s3.numCls) && /Spread ?0\.2 pips/.test(s3.kv), JSON.stringify({ num: s3.num, cls: s3.numCls, kv: s3.kv }));
    A.px = { EURUSD: 1.0974 }; const s4 = await until(a.page, (x) => /t-dn/.test(x.numCls)); const s4b = await until(a.page, (x) => !/t-(up|dn)/.test(x.numCls), 3000);
    ok('실시간: 내리면 잠깐 빨강 · 색은 곧 원래대로', /t-dn/.test(s4.numCls) && !/t-(up|dn)/.test(s4b.numCls), JSON.stringify({ a: s4.numCls, b: s4b.numCls }));
    const s5 = await a.page.evaluate(() => { selectServer(2); const a = selServer; selectServer(1); return { a, b: selServer, d1: fxDest(1), d2: fxDest(2) }; }).then(async (r) => Object.assign(await S(a.page), r));
    ok('예전 선택(Crypto·Sports)을 불러도 서버는 FX 그대로 · 착지도 FX (PC = webtrade)', s5.a === 0 && s5.b === 0 && s5.selServer === 0 && s5.d1 === 'webtrade.html' && s5.d2 === 'webtrade.html', JSON.stringify({ a: s5.a, b: s5.b, d1: s5.d1, d2: s5.d2 }));
    ok('비밀번호 보기: Show ↔ Hide', s5.eye === 'Show' && s5.pwType === 'password' && (await (async () => { await a.page.click('.eye'); const x = await S(a.page); return x.eye === 'Hide' && x.pwType === 'text'; })()));
    await a.page.click('#signinBtn'); const s6 = await until(a.page, (x) => x.err !== '');
    ok('빈칸으로 누르면 안내가 보인다 (종전 문구 그대로)', s6.err === 'Please enter your account number or email.', s6.err);
    ok('PC: 가로 스크롤 없음 · 페이지 에러 0', s6.overflow <= 0 && a.errs.length === 0, JSON.stringify({ overflow: s6.overflow, errs: a.errs }));
    await a.ctx.close();

    // ── 깜빡임 · 정지 · 수신 실패 ──
    const B = { mk: 0, delay: 600 }, b = await open('login.html', 1440, 900, false, B, { ls: { 'alpexa.lastServer': 'fx' } });
    await b.page.waitForTimeout(250); const b0 = await S(b.page); const b1 = await until(b.page, (x) => x.faceOp > 0.98 && x.num === '1.09750');
    ok('시세가 오기 전에는 숫자 자리가 비어 있다 — 눈에 보인 값은 실제 값뿐 (대기용 숫자 없음)', b0.faceOp === 0 && b1.num === '1.09750' && b1.seen === '1.09750' && b1.srv === 'FX', JSON.stringify({ op0: b0.faceOp, seen: b1.seen }));
    await b.ctx.close();
    const C = { mk: 0, ageMs: 10 * 60e3 }, c = await open('login.html', 1440, 900, false, C, { ls: { 'alpexa.lastServer': 'fx' } }); const c1 = await until(c.page, (x) => x.faceOp > 0.98);
    C.px = { EURUSD: 1.0999 }; await c.page.waitForTimeout(500); const c2 = await S(c.page);
    ok('휴장·정지(10분 전 시세): live 표시와 점이 없다 · "last price" · 색 반응 없음 · 스프레드 칸 없음', !c1.live && c1.lbl === 'EUR/USD · last price' && !/t-(up|dn)/.test(c2.numCls) && !/Spread/.test(c2.kv), JSON.stringify({ lbl: c1.lbl, live: c1.live, cls: c2.numCls, kv: c2.kv }));
    await c.ctx.close();
    const D = { noFeed: true }, d = await open('login.html', 1440, 900, false, D, { ls: { 'alpexa.lastServer': 'fx' } }); await d.page.waitForTimeout(900); const d1 = await S(d.page);
    ok('시세를 못 받으면 숫자 없이 로그인 화면만 (지어내지 않는다 · 에러 0 · 로그인 버튼 정상)', d1.faceOp === 0 && d1.seen === '' && d1.h1 === 'Log in' && d1.btnIn && d.errs.length === 0, JSON.stringify({ op: d1.faceOp, seen: d1.seen, errs: d.errs }));
    await d.ctx.close();

    // ── FX 사이트에서 My Account 로 넘어왔을 때 ──
    const E = { mk: 0 }, e = await open('login.html?switch=1', 1440, 900, false, E, { from: 'fx.html' }); const e1 = await until(e.page, (x) => x.num === '1.09750');
    ok('FX 사이트에서 오면: 브랜드 Alpexa-FX · 사이트 메뉴(Markets · IB · About · Support) · 서버 = FX', e1.brand === 'Alpexa-FX' && e1.menu && e1.menuLinks === 'markets.html ib.html about.html support.html' && e1.srv === 'FX' && e1.num === '1.09750', JSON.stringify({ brand: e1.brand, menu: e1.menu, links: e1.menuLinks, srv: e1.srv }));
    await e.ctx.close();
    const F = { mk: 0 }, f = await open('login.html?switch=1', 1440, 900, false, F, { from: 'fx.html', ls: { 'alpexa.lastServer': 'sports' } }); const f1 = await until(f.page, (x) => x.num === '1.09750');
    ok('지난번 고른 서버가 Sports 로 저장돼 있어도 FX 로 들어간다 (FX 고정)', f1.srv === 'FX' && f1.selServer === 0 && !f1.srvVis && f1.num === '1.09750' && f1.brand === 'Alpexa-FX', JSON.stringify({ srv: f1.srv }));
    await f.ctx.close();

    // ── 터미널 스킨 · 재설정 화면 ──
    const G = { mk: 0 }, g = await open('login.html?skin=wt', 1440, 900, false, G); const g1 = await until(g.page, (x) => x.num === '155.15' && x.faceOp > 0.98 && /157/.test(x.kv));
    const pick = (page, n) => page.click(`.face .tabs button >> text="${n}"`), kv = (page) => page.evaluate(() => [...document.querySelectorAll('#face .kv b')].map((b) => b.textContent + (b.className ? ' ' + b.className : '')).join(' | '));
    ok('터미널(?skin=wt): 우리 로그인과 같은 모양 — 검정 · 주황 둥근 버튼 · 제목 WebTrade · 브랜드 Alpexa-FX · 서버 고르기 숨김 · FX 고정 · 사이트 메뉴 없음', g1.h1 === 'WebTrade' && g1.brand === 'Alpexa-FX' && g1.bg === 'rgb(0, 0, 0)' && g1.btnBg === 'rgb(255, 159, 10)' && parseFloat(g1.btnR) >= 20 && !g1.srvVis && g1.selServer === 0 && !g1.menu && g1.btnIn && g.errs.length === 0, JSON.stringify({ h1: g1.h1, brand: g1.brand, btn: g1.btnBg, seg: g1.srvVis, errs: g.errs }));
    const words = await g.page.evaluate(() => document.querySelector('#wrap').innerText.replace(/\s+/g, ' ').trim());
    ok('터미널: 글은 꼭 필요한 것만 · 계좌 만들기는 오른쪽 위 Open account 하나', words === 'WebTrade Account Password Forgot password? Log in' && await g.page.evaluate(() => { const a = document.querySelector('.lg-open'); return a.getAttribute('href') === 'signup.html' && a.getBoundingClientRect().width > 0; }), words);
    ok('터미널: 첫 종목 = SpaceX · 전일 종가 150 대비 +3.43% (오름 파랑) · 당일 고가 157.20 · 저가 152.00 · 받기 전에는 비어 있다', g1.num === '155.15' && (await kv(g.page)) === '+3.43% up | 157.20 | 152.00' && g1.seen.split(' , ')[0] === '155.15', (await kv(g.page)) + ' seen ' + g1.seen);
    await pick(g.page, 'Gold'); const k2 = await until(g.page, (x) => x.num === '3,632.06').then(() => kv(g.page));
    ok('터미널 · 금: 일요일 짧은 봉은 월요일에 합친다 — 전일 = 금요일 종가 3600 (+0.89%) · 고가 3,640 · 저가 3,599', k2 === '+0.89% up | 3,640.00 | 3,599.00', k2);
    await pick(g.page, 'EUR/USD'); const k3 = await until(g.page, (x) => x.num === '1.09750').then(() => kv(g.page));
    ok('터미널 · EUR/USD: 내리면 빨강 · 소수 다섯 자리', k3 === '\u22120.23% dn | 1.09880 | 1.09610', k3);
    G.px = { EURUSD: 1.0999 }; await until(g.page, (x) => x.num === '1.09990'); const k4 = await kv(g.page);
    ok('터미널: 가격이 움직이면 숫자 · 변동 % 가 따라가고, 고가를 넘으면 고가도 같이 올라간다 (가격이 고저 밖에 있을 수 없다)', k4 === '\u22120.01% dn | 1.09990 | 1.09610', k4);
    await pick(g.page, 'GBP/USD'); await until(g.page, (x) => x.num === '1.31229'); const k5 = await kv(g.page);
    ok('터미널: 일봉을 못 받은 종목은 가격만 — 변동 · 고저는 빈 줄표 (지어내지 않는다)', k5 === '\u2014 | \u2014 | \u2014', k5);
    await g.page.waitForTimeout(900); ok('터미널: 종목을 직접 고르면 자동으로 넘어가지 않는다', (await S(g.page)).num === '1.31229');
    await g.page.click('#signinBtn'); const g3 = await until(g.page, (x) => x.err !== ''); ok('터미널: 빈칸으로 누르면 안내가 보인다', g3.err === 'Please enter your account number or email.', g3.err);
    await g.page.evaluate(() => openResetSheet()); await g.page.waitForTimeout(300);
    ok('비밀번호 재설정 화면이 열린다 (어두운 바탕 위 읽히는 글)', await g.page.evaluate(() => { const r = document.getElementById('resetScreen'), c = getComputedStyle(r), t = getComputedStyle(r.querySelector('.suc-title')); return c.display === 'flex' && c.backgroundColor !== 'rgb(255, 255, 255)' && t.color === 'rgb(255, 255, 255)'; }));
    await g.ctx.close();

    const H = await open('login.html?skin=wt', 1440, 900, false, { noFeed: true }); await H.page.waitForTimeout(900); const h1 = await S(H.page);
    ok('터미널 · 시세를 못 받으면: 숫자 없이 로그인만 (에러 0)', h1.faceOp === 0 && h1.seen === '' && h1.btnIn && h1.h1 === 'WebTrade' && H.errs.length === 0, JSON.stringify({ op: h1.faceOp, seen: h1.seen, errs: H.errs }));
    await H.ctx.close();
    const R0 = await open('login.html?skin=wt', 1440, 900, false, { mk: 0 }); await R0.page.evaluate(() => 0); const r1 = await until(R0.page, (x) => x.num === '3,632.06', 5000);
    ok('터미널: 가만히 두면 다음 종목으로 스스로 넘어간다', r1.num === '3,632.06', r1.num); await R0.ctx.close();
    for (const [w, h, mob] of [[1440, 900], [1366, 650], [1024, 768], [2560, 1300], [390, 844, 1], [360, 740, 1]]) { const Z = await open('login.html?skin=wt', w, h, !!mob, { mk: 0 }); await until(Z.page, (x) => x.num !== '' && x.faceOp > 0.9); const tops = new Set(); let fit = true;
      for (const n of ['SpaceX', 'Gold', 'EUR/USD', 'NVIDIA', 'GBP/USD']) { await pick(Z.page, n); const m = await Z.page.evaluate(() => { const f = document.querySelector('#face'), u = f.querySelector('.num span'), g = document.createRange(); g.selectNodeContents(u); return { fit: g.getBoundingClientRect().width <= f.clientWidth + 1, top: Math.round(document.querySelector('.h1').getBoundingClientRect().top) + '/' + Math.round(f.querySelector('.kv').getBoundingClientRect().top), tabs: f.querySelector('.tabs').offsetHeight }; }); fit = fit && m.fit && m.tabs < 60; tops.add(m.top); }
      const z = await S(Z.page); ok(`터미널 · ${w}×${h}: 다섯 종목 모두 칸 안 · 종목이 바뀌어도 화면이 밀리지 않는다 · 버튼이 스크롤 없이 보인다`, fit && tops.size === 1 && z.btnIn && z.overflow <= 0 && Z.errs.length === 0, JSON.stringify({ fit, tops: [...tops], btn: z.btnIn, overflow: z.overflow, errs: Z.errs })); await Z.ctx.close(); }

    // ── 모바일 ──
    const M = { mk: 0 }, m = await open('login.html', 390, 844, true, M, { ls: { 'alpexa.lastServer': 'fx' } }); const m1 = await until(m.page, (x) => x.num === '1.09750');
    ok('모바일: 가로 스크롤 없음 · 숫자가 화면 안 · 로그인 버튼이 스크롤 없이 보인다 · 페이지 에러 0', m1.overflow <= 0 && m1.numFit && m1.btnIn && m1.num === '1.09750' && m.errs.length === 0, JSON.stringify({ overflow: m1.overflow, fit: m1.numFit, btn: m1.btnIn, errs: m.errs }));
    const m0 = await open('login.html', 390, 844, true, { noFeed: true }, { ls: { 'alpexa.lastServer': 'fx' } }); await m0.page.waitForTimeout(400);
    const y0 = await m0.page.evaluate(() => Math.round(document.querySelector('.h1').getBoundingClientRect().top)), y1 = await m.page.evaluate(() => Math.round(document.querySelector('.h1').getBoundingClientRect().top));
    ok('모바일: 시세가 와도 로그인 칸이 밀리지 않는다 (숫자 자리는 처음부터 확보)', y0 === y1, JSON.stringify({ before: y0, after: y1 }));
    await m0.ctx.close(); await m.ctx.close();
  } catch (e) { ok('실브라우저 측정', false, String(e.message).slice(0, 260)); }
  await browser.close(); server.close(); done();
})();
