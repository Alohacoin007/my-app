#!/usr/bin/env node
// 가입(Open Account) 화면 계약 (2026-11-27 사장님 시안 승인 "오픈어카운트 진행해").
//
// 디자인 = 로그인과 같은 문법(모바일 FX 앱 다크): 순검정 · 주황 한 색 · 가는 숫자 · 가는 선 · 알약.
// **가입 스크립트는 0 변경** — 5단계 흐름 · 검증 · 이메일 인증 · 계정 생성(잔고 0) · 국가 제한 · 추천 코드 · 착지.
//   모양은 CSS 로만 바꿨다(템플릿이 스크립트 안에 있어서, 템플릿을 건드리면 가입 로직과 섞인다).
// 네트워크 0 (가입 시도 없음).
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const REPO = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const html = fs.readFileSync(path.join(REPO, 'signup.html'), 'utf8');
const engine = (h) => { const a = h.indexOf('<script>\nconst SERVERS = ['), b = h.indexOf('</script>', a); return a < 0 ? '' : h.slice(a, b); };
let before = ''; try { before = cp.execSync('git show e2fee7e:signup.html', { cwd: REPO, maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (_) {}
// 승인된 변경 딱 하나 (2026-11-30 사장님 "보안부터 진행해" — IB 포털 서버 로그인): 추천 코드 확인을 agents 공개 읽기 대신
// agent_ref_valid RPC 로. 이 블록만 옛 글자로 되돌려 비교 → 그 밖의 가입 흐름은 여전히 글자 하나까지 같아야 한다.
const REF_OLD = `      var ar=await window._db.from('agents').select('code').eq('code',rc).limit(1);
      if(ar && ar.data && ar.data.length){`;
const REF_NEW = `      // IB 코드 확인은 서버 RPC (있다/없다만 — agents 목록·PIN 은 손님이 못 읽는다 · supabase/sql/agent_auth.sql).
      // RPC 가 아직 없으면(SQL 1/2 실행 전) 옛 조회로 한 번 더 — 잠금(2/2) 전까지만 쓰인다.
      var vr=await window._db.rpc('agent_ref_valid',{p_code:rc}), isAgent=false;
      if(vr && !vr.error) isAgent=(vr.data===true);
      else { var ar=await window._db.from('agents').select('code').eq('code',rc).limit(1); isAgent=!!(ar && ar.data && ar.data.length); }
      if(isAgent){`;
// 승인된 변경 둘째 (2026-12-01 사장님 "오픈어카운트에 크립토와 스포츠 서버 선택을 없애 · 전부 fx 플랫폼으로"): 서버 고르기 없음 · FX 고정.
// 계좌 3개(sports·crypto·fx) 생성은 그대로 — 이 세 곳만 옛 글자로 되돌려 비교한다.
const FX_ONLY = [["  server: 'live',   // FX 고정 (2026-12-01 사장님 \"전부 fx 플랫폼으로\") — 서버 고르기 없음. 계좌 3개(sports·crypto·fx)는 종전대로 만든다", "  server: 'demo',   // default = Alpexa-Sports (new users land in Sports; opening balance $0)"], ["function setData(k,v){ if(k==='server') v='live';   /* FX 고정 */ data[k]=v;", "function setData(k,v){ data[k]=v;"]];
// 승인된 변경 셋째 (2026-12-01 사장님 시안 승인 "이대로 실제 사이트에 적용해줘"): 1단계 = 계좌 고르기 두 줄(Alpha Fund · Self Trading).
// 고른 것은 auth user_metadata.acct_type 과 이 기기의 alpexa.acctType 에만 남는다(화면 선택 — 돈 경로 0). 레버리지·통화는 Self Trading 일 때만.
const ACCT = [["  acctType: 'self',   // 기본 = Self Trading (2026-12-02 사장님 \"기본 선택을 Self Trading으로\") · 'fund' = Alpha Fund 는 손님이 직접 골랐을 때만\n", ""], ["function step0(){\n  const levLock=(data.server==='stocks'||data.server==='demo');\n  const self=(data.acctType!=='fund'), fmin=window.__fundMin||'';   // 펀드 최소 금액 = 서버 pamm_funds.min_join (받기 전에는 비움 — 페이지에 박아 두지 않는다)\n  return `\n    <div class=\"body-title\">Choose your account</div>\n    <div class=\"acct-list\" role=\"radiogroup\" aria-label=\"Account type\">\n      <button type=\"button\" role=\"radio\" aria-checked=\"${!self}\" class=\"acct-opt ${self?'':'sel'}\" onclick=\"setData('acctType','fund')\">\n        <span class=\"acct-dot\"></span><span class=\"acct-b\"><span class=\"acct-n\">Alpha Fund</span><span class=\"acct-d\">We trade for you</span></span><span class=\"acct-min\" id=\"acctFundMin\">${fmin}</span>\n      </button>\n      <button type=\"button\" role=\"radio\" aria-checked=\"${self}\" class=\"acct-opt ${self?'sel':''}\" onclick=\"setData('acctType','self')\">\n        <span class=\"acct-dot\"></span><span class=\"acct-b\"><span class=\"acct-n\">Self Trading</span><span class=\"acct-d\">You trade</span></span><span class=\"acct-min\">$5,000</span>\n      </button>\n    </div>\n    <div class=\"acct-cap\">Minimum to start</div>\n    ${self?`\n    <div class=\"section-label\">Leverage</div>\n    ${levLock?'<div class=\"body-sub\" style=\"margin:0 0 10px;color:#1565c0\">Leverage is fixed at <b>1:1</b> for Crypto &amp; Sports accounts.</div>':''}\n    <div class=\"opt-row\" style=\"flex-wrap:wrap\">\n      ${LEVERAGES.map(l => {\n        const dis = levLock && l.id!=='1:1';\n        return `<div class=\"opt-card ${data.leverage===l.id?'sel':''}\" style=\"min-width:calc(50% - 4px);flex:0 0 calc(50% - 4px);${dis?'opacity:.4;pointer-events:none':''}\" ${levLock?'':`onclick=\"setData('leverage','${l.id}')\"`}>\n          <div class=\"opt-name mono\">${l.id}${(l.recommended&&!levLock)?' <span class=\"opt-tag\" style=\"background:#fff3e0;color:#e65100\">★</span>':''}</div>\n          <div class=\"opt-desc\">${l.desc}</div>\n        </div>`;\n      }).join('')}\n    </div>\n\n    <div class=\"section-label\">Base Currency</div>\n    ${levLock?'<div class=\"body-sub\" style=\"margin:0 0 10px;color:#1565c0\">Crypto &amp; Sports accounts are <b>USDT</b>-based.</div>':''}\n    <div style=\"display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;\">\n      ${CURRENCIES.map(c => {\n        const dis = levLock && c!=='USDT';\n        return `<button ${levLock?'':`onclick=\"setData('currency','${c}')\"`} style=\"\n          padding:8px 14px;border-radius:8px;font-size:13px;font-weight:600;\n          background:${data.currency===c?'#2F6BF6':'#f5f5f5'};\n          color:${data.currency===c?'#fff':'#757575'};\n          border:none;${dis?'opacity:.35;pointer-events:none;':'cursor:pointer;'}font-family:'JetBrains Mono',monospace;letter-spacing:.5px;\n        \">${c}</button>`;\n      }).join('')}\n    </div>\n    `:''}\n  `;\n}\n", "function step0(){\n  const levLock=(data.server==='stocks'||data.server==='demo');\n  return `\n    <div class=\"body-title\">Choose your account</div>\n    <div class=\"body-sub\">You can open additional accounts later from settings.</div>\n\n    <div class=\"section-label\">Server</div>\n    <div class=\"opt-grid\">\n      ${SERVERS.map(s => `\n        <div class=\"opt-card ${data.server===s.id?'sel':''}\" onclick=\"setData('server','${s.id}')\">\n          <div class=\"opt-ico\" style=\"background:${s.color}\">\n            <span class=\"msi\" style=\"color:#fff;font-size:20px\">dns</span>\n          </div>\n          <div class=\"opt-body\">\n            <div class=\"opt-name\">${s.name} ${(s.tags||[{t:s.tag,bg:s.tagBg,c:s.color}]).map(g=>`<span class=\"opt-tag\" style=\"background:${g.bg};color:${g.c}\">${g.t}</span>`).join(' ')}</div>\n            <div class=\"opt-desc\">${s.desc}</div>\n          </div>\n          <div class=\"opt-check\"><span class=\"msi\">check</span></div>\n        </div>\n      `).join('')}\n    </div>\n\n    <div class=\"section-label\">Leverage</div>\n    ${levLock?'<div class=\"body-sub\" style=\"margin:0 0 10px;color:#1565c0\">Leverage is fixed at <b>1:1</b> for Crypto &amp; Sports accounts.</div>':''}\n    <div class=\"opt-row\" style=\"flex-wrap:wrap\">\n      ${LEVERAGES.map(l => {\n        const dis = levLock && l.id!=='1:1';\n        return `<div class=\"opt-card ${data.leverage===l.id?'sel':''}\" style=\"min-width:calc(50% - 4px);flex:0 0 calc(50% - 4px);${dis?'opacity:.4;pointer-events:none':''}\" ${levLock?'':`onclick=\"setData('leverage','${l.id}')\"`}>\n          <div class=\"opt-name mono\">${l.id}${(l.recommended&&!levLock)?' <span class=\"opt-tag\" style=\"background:#fff3e0;color:#e65100\">★</span>':''}</div>\n          <div class=\"opt-desc\">${l.desc}</div>\n        </div>`;\n      }).join('')}\n    </div>\n\n    <div class=\"section-label\">Base Currency</div>\n    ${levLock?'<div class=\"body-sub\" style=\"margin:0 0 10px;color:#1565c0\">Crypto &amp; Sports accounts are <b>USDT</b>-based.</div>':''}\n    <div style=\"display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;\">\n      ${CURRENCIES.map(c => {\n        const dis = levLock && c!=='USDT';\n        return `<button ${levLock?'':`onclick=\"setData('currency','${c}')\"`} style=\"\n          padding:8px 14px;border-radius:8px;font-size:13px;font-weight:600;\n          background:${data.currency===c?'#2F6BF6':'#f5f5f5'};\n          color:${data.currency===c?'#fff':'#757575'};\n          border:none;${dis?'opacity:.35;pointer-events:none;':'cursor:pointer;'}font-family:'JetBrains Mono',monospace;letter-spacing:.5px;\n        \">${c}</button>`;\n      }).join('')}\n    </div>\n  `;\n}\n"], ["var up=await window._db.auth.updateUser({ password:data.password, data:{ acct_type:(data.acctType==='fund'?'fund':'self') } });   // 계좌 종류 = 로그인 때 어느 화면으로 갈지 (화면 선택일 뿐 — 돈·권한 아님)", "var up=await window._db.auth.updateUser({ password:data.password });"], ["  try{ localStorage.setItem('alpexa.acctType', data.acctType==='fund'?'fund':'self'); }catch(e){}   // 화면 선택 (UI 설정 — 돈 아님)\n", ""], ["  var dest = data.server==='demo' ? 'sports-live.html' : data.server==='stocks' ? 'crypto-live.html' : (data.acctType==='fund' ? 'alpha.html' : 'fx-app.html');", "  var dest = data.server==='demo' ? 'sports-live.html' : data.server==='stocks' ? 'crypto-live.html' : 'fx-app.html';"]];
// 승인된 변경 넷째 (2026-12-05 사장님 "화면 정리 진행해"): 안 쓰이는 레버리지·통화·PIN 질문 제거 · 완료 카드 Sports/Crypto 번호 제거 ·
// "계좌번호가 있어야 로그인" → 이메일 로그인 · PC 착지 = WebTrade(로그인과 같은 규칙) · +82 예시 제거. [새 글자, 옛 글자] 9쌍 (앞뒤 2줄 문맥 포함).
const SIMPLE = require('./signup-simple.pairs.json');
// 승인된 변경 다섯째 (2026-12-26 사장님 "새로운 팝업 페이지가 열리는데… 클릭시 다른 페이지로 가는 형태"): 가입이 같은 창으로 열리니
// 첫 단계의 ← 는 보던 페이지로 돌아간다. 화면 이동 한 줄 — 검증 · 계정 생성 0 변경.
const BACK = "  if (cur === 0 && history.length > 1 && document.referrer && document.referrer.indexOf(location.origin + '/') === 0) { history.back(); return; }   // 같은 창으로 왔으니 보던 페이지로 (2026-12-26)\n";
const engS = SIMPLE.reduce((s, p) => s.split(p[0]).join(p[1]), engine(html).split(BACK).join(''));
const eng = engS, engBack = FX_ONLY.reduce((s, p) => s.split(p[0]).join(p[1]), ACCT.reduce((s, p) => s.split(p[0]).join(p[1]), eng.split(REF_NEW).join(REF_OLD)));
if (before) ok('승인된 ← 한 줄은 정확히 한 곳', engine(html).split(BACK).length === 2);
if (before) ok('가입 스크립트가 새 디자인 전과 글자 하나까지 같다 (흐름 · 검증 · 계정 생성 — 승인된 추천코드 RPC · FX 고정 · 계좌 고르기 외 0 변경)', SIMPLE.length === 9 && SIMPLE.every((p) => engine(html).split(p[0]).length === 2) && eng.length > 20000 && eng.split(REF_NEW).length === 2 && FX_ONLY.every((p) => eng.split(p[0]).length === 2) && ACCT.every((p) => eng.split(p[0]).length === 2) && engBack === engine(before), eng.length + ' vs ' + engine(before).length + ' · 승인 블록 ' + (eng.split(REF_NEW).length - 1) + '곳');
else console.log('  ⏭️  옛 파일 대조 생략 (얕은 복제)');
ok('세션 저장 = sessionStorage (3곳 락스텝 유지) · 스크립트가 쓰는 요소가 전부 있다', /auth:\{storage:_ss,persistSession:true/.test(html.replace(/\s+/g, '')) || /storage:_ss/.test(html) && ['wrap', 'hdrTtl', 'progress', 'body', 'foot', 'csheetBg', 'csheetSearch', 'csheetList', 'toast'].every((id) => new RegExp('id="' + id + '"').test(html)));
ok('디자인 토큰 = 로그인과 같다 (순검정 · 주황 #FF9F0A) · 옛 파랑 · 아이콘 글꼴 불러오기 없음', /--bg:#000/.test(html) && /--acc:#FF9F0A/.test(html) && !/Material\+Symbols/.test(html) && !/JetBrains\+Mono/.test(html));

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} signup-page — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png', '.json': 'application/json' };
  const server = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const O = () => 'http://localhost:' + server.address().port;
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  const open = async (vw, vh, mobile, from) => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, isMobile: !!mobile, hasTouch: !!mobile }); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 140)));
    await page.route(u => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), r => r.abort());   // 네트워크 0
    await page.routeWebSocket(/.*/, ws => ws.close());
    await page.goto(O() + '/signup.html', Object.assign({ waitUntil: 'load' }, from ? { referer: O() + '/' + from } : {})); await page.waitForTimeout(200);
    return { page, errs, ctx };
  };
  const lum = `(c) => { const m = c.match(/[\\d.]+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; }`;
  const S = (page) => page.evaluate((lumSrc) => { const lum = eval(lumSrc), q = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)], t = (e) => e ? e.textContent.replace(/\s+/g, ' ').trim() : '', cs = (e) => getComputedStyle(e);
    const vis = (e) => !!e && cs(e).display !== 'none' && cs(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0 && parseFloat(cs(e).fontSize) > 0;
    const btn = q('.primary-btn'), bb = btn ? btn.getBoundingClientRect() : null, sel = q('.opt-grid .opt-card.sel');
    const dark = all('.body-title,.body-sub,.section-label,.field-label,.field-inner input,.opt-name,.term-text,.otp-help,.suc-title-big,.suc-sub-big,.acct-card-num,.hdr-ttl').filter((e) => vis(e) && !e.closest('.opt-card.sel') && lum(cs(e).color) < 0.38).map((e) => e.className + ':' + cs(e).color);
    return { bg: cs(document.body).backgroundColor, title: t(q('.body-title') || q('.suc-title-big')), step: t(q('#hdrTtl')), brand: t(all('.wordmark *').find(vis) || q('.wordmark')), servers: all('.opt-grid .opt-card').map((c) => t(c.querySelector('.opt-name')).replace(/ (SPORTS|FX & Stock|CRYPTO)$/i, '') + (c.classList.contains('sel') ? '*' : '')).join(' | '),
      selBg: sel ? cs(sel).backgroundColor : '', selR: sel ? parseFloat(cs(sel).borderRadius) : 0, desc: all('.opt-grid .opt-desc').filter(vis).map(t).join(' / '), lev: all('.opt-row .opt-card').map((c) => t(c.querySelector('.opt-name')) + (c.classList.contains('sel') ? '*' : '')).join(' '),
      btn: btn ? t(btn) : '', btnBg: btn ? cs(btn).backgroundColor : '', btnIn: bb ? bb.top >= 0 && bb.bottom <= innerHeight : false, icons: all('.msi').filter((e) => vis(e) && /^[a-z_]{3,}$/.test(e.textContent.trim()) && parseFloat(cs(e).fontSize) > 2).map((e) => e.textContent.trim()).join(','),
      faceN: t(q('#faceN')), faceOn: t(q('#faceSteps li.on span')), faceVis: vis(q('#face')), dark: dark.join(' ; '), overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      otp: all('.otp-cell').filter(vis).length, terms: all('.term-cb').map((e) => (e.classList.contains('on') ? cs(e).backgroundColor : 'off')).join(','), eye: q('.eye') ? getComputedStyle(q('.eye'), '::after').content.replace(/"/g, '') : '', idW: q('.acct-card-num') ? +cs(q('.acct-card-num')).fontWeight : 0, id: t(q('.acct-card-num')) }; }, lum);
  const go = (page, i) => page.evaluate((i) => { cur = i; renderStep(); }, i);
  try {
    const a = await open(1440, 900, false); const s0 = await S(a.page);
    const d0 = await a.page.evaluate(() => { const was = data.server; setData('server', 'demo'); const a = data.server; setData('server', 'stocks'); return { was, a, b: data.server, lev: data.leverage, ccy: data.currency }; });
    const c0 = await a.page.evaluate(() => { const q = (s) => document.querySelector(s), rows = [...document.querySelectorAll('.acct-opt')], t = (e) => e ? e.textContent.trim().replace(/\s+/g, ' ') : '';
      return { rows: rows.map((r) => t(r.querySelector('.acct-n')) + '|' + t(r.querySelector('.acct-d')) + '|' + t(r.querySelector('.acct-min')) + (r.classList.contains('sel') ? '*' : '')).join(' ; '), type: data.acctType, lev: document.querySelectorAll('.opt-row .opt-card').length, dot: getComputedStyle(q('.acct-opt.sel .acct-dot')).borderTopColor }; });
    ok('PC 1단계: 순검정 · "Choose your account" · 두 줄(Alpha Fund · Self Trading $5,000 = 기본) · 고른 줄 = 주황 점 · 서버 고르기 없음 · Continue = 주황 알약', s0.bg === 'rgb(0, 0, 0)' && s0.title === 'Choose your account' && /^Alpha Fund\|We trade for you\|[^;*]* ; Self Trading\|You trade\|\$5,000\*$/.test(c0.rows) && c0.type === 'self' && c0.dot === 'rgb(255, 159, 10)' && s0.servers === '' && s0.btnBg === 'rgb(255, 159, 10)' && /Continue/.test(s0.btn) && s0.icons === '', JSON.stringify({ rows: c0.rows, type: c0.type, dot: c0.dot, btn: s0.btnBg }));
    ok('기본 = Self Trading (2026-12-02): 아무것도 안 누르면 거래 계좌 · 레버리지·통화 질문 없음(2026-12-05 — 아무 데도 안 쓰였다) · 펀드 최소 금액은 페이지에 박혀 있지 않다(서버 값 자리)', c0.lev === 0 && !/section-label">Leverage|Base Currency/.test(html) && /acctType: 'self',/.test(html) && /id="acctFundMin">\$\{fmin\}</.test(html) && /from\('pamm_funds'\)\.select\('name,min_join,status'\)/.test(html), JSON.stringify({ lev: c0.lev, s: s0.lev }));
    await a.page.click('.acct-opt:nth-child(1)'); const c1 = await a.page.evaluate(() => ({ type: data.acctType, sel: document.querySelector('.acct-opt.sel .acct-n').textContent, lev: document.querySelectorAll('.opt-row .opt-card').length }));
    ok('Alpha Fund 는 손님이 직접 골랐을 때만: 점이 옮겨 가고 레버리지·통화를 묻지 않는다', c1.type === 'fund' && c1.sel === 'Alpha Fund' && c1.lev === 0, JSON.stringify(c1));
    await a.page.click('.acct-opt:nth-child(2)'); const s0b = await S(a.page), c2 = await a.page.evaluate(() => data.acctType);
    ok('다시 Self Trading 을 골라도 레버리지 질문은 없다 (2026-12-05)', c2 === 'self' && s0b.lev === '', JSON.stringify({ c2, lev: s0b.lev }));
    ok('고른 계좌는 화면 선택으로만 남는다: auth user_metadata.acct_type · 이 기기의 alpexa.acctType · 착지 Alpha = alpha.html / 그 외 = 모바일 fx-app.html · PC webtrade.html (로그인과 같은 규칙, 2026-12-05) · 값이 이상하면 거래 계좌 (계좌 3개 생성·잔고 0 은 그대로)', /updateUser\(\{ password:data\.password, data:\{ acct_type:\(data\.acctType==='fund'\?'fund':'self'\) \} \}\)/.test(html) && /localStorage\.setItem\('alpexa\.acctType', data\.acctType==='fund'\?'fund':'self'\)/.test(html) && /\(data\.acctType==='fund' \? 'alpha\.html' : \(mobile \? 'fx-app\.html' : 'webtrade\.html'\)\)/.test(html) && /server:'sports',acct_no:data\.accts\.sports,balance:0\},\{player_id:r1\.data\.id,server:'crypto',acct_no:data\.accts\.crypto,balance:0\},\{player_id:r1\.data\.id,server:'fx',acct_no:data\.accts\.fx,balance:0\}/.test(html));
    ok('서버 = FX 고정: 처음부터 FX · Sports/Crypto 로 바꾸려 해도 FX 그대로 (레버리지 · 통화도 안 잠긴다) · 브랜드 Alpexa-FX', d0.was === 'live' && d0.a === 'live' && d0.b === 'live' && d0.lev === '1:100' && d0.ccy === 'USD' && s0.brand === 'Alpexa-FX', JSON.stringify(d0));
    ok('PC: 왼쪽 큰 숫자 = 지금 단계 (1 of 5 · Account Type)', s0.faceVis && s0.faceN === '1' && s0.faceOn === 'Account Type' && s0.step === 'Step 1 of 5', JSON.stringify({ n: s0.faceN, on: s0.faceOn, step: s0.step }));
    ok('어두운 바탕에 어두운 글씨가 없다 (읽을 수 없는 글 0)', s0.dark === '', s0.dark);
    await a.page.click('.primary-btn'); const s2 = await S(a.page);
    ok('Continue → 2단계 "Tell us about you" · 왼쪽 숫자 2 · 빈칸이라 버튼은 회색', s2.title === 'Tell us about you' && s2.faceN === '2' && s2.faceOn === 'Personal Info' && s2.btnBg !== 'rgb(255, 159, 10)' && s2.dark === '', JSON.stringify({ t: s2.title, n: s2.faceN, btn: s2.btnBg, dark: s2.dark }));
    await a.page.click('.field-inner[onclick]'); await a.page.waitForTimeout(350);
    const sheet = await a.page.evaluate(() => { const b = document.getElementById('csheetBg'), s = document.querySelector('.csheet'), i = document.querySelector('.cs-item .cs-name'); return { open: b.classList.contains('open'), bg: getComputedStyle(s).backgroundColor, name: i ? getComputedStyle(i).color : '', n: document.querySelectorAll('.cs-item').length }; });
    ok('국가 고르기 창이 어두운 바탕으로 열린다 (목록 40개 이상 · 글씨 밝게)', sheet.open && sheet.bg !== 'rgb(255, 255, 255)' && sheet.name === 'rgb(255, 255, 255)' && sheet.n >= 40, JSON.stringify(sheet));
    await a.page.click('.cs-item:nth-child(2)'); await a.page.waitForTimeout(300);
    ok('국가를 고르면 칸에 들어간다', await a.page.evaluate(() => /United States/.test(document.querySelector('.field-inner[onclick] input').value)));
    await go(a.page, 2); const s3 = await S(a.page);
    ok('3단계: 인증 코드 6칸 · 읽히는 글', s3.title === 'Verify your email' && s3.otp === 6 && s3.dark === '' && s3.faceN === '3', JSON.stringify({ otp: s3.otp, dark: s3.dark }));
    await go(a.page, 3); const s4 = await S(a.page);
    await a.page.click('.term-row'); await a.page.click('.eye'); const s4b = await S(a.page);
    ok('4단계: PIN 없음(저장도 안 되던 질문 — 2026-12-05) · 약관 누르면 주황으로 켜진다 · 비밀번호 Show ↔ Hide', s4.title === 'Set up security' && s4.otp === 0 && !/4-Digit PIN|data\.pin\.length === 4/.test(html) && s4.eye === 'Show' && s4b.eye === 'Hide' && /^rgb\(255, 159, 10\),off,off$/.test(s4b.terms) && s4.dark === '', JSON.stringify({ otp: s4.otp, eye: [s4.eye, s4b.eye], terms: s4b.terms, dark: s4.dark }));
    await go(a.page, 4); const s5 = await S(a.page);
    ok('5단계: "Welcome to ALPEXA" · 고객 번호가 크고 가는 숫자 · Open my app = 주황', s5.title === 'Welcome to ALPEXA' && /^ALX-\d{8}$/.test(s5.id) && s5.idW <= 300 && /Open my app/.test(s5.btn) && s5.btnBg === 'rgb(255, 159, 10)' && s5.dark === '' && s5.icons === '', JSON.stringify({ id: s5.id, w: s5.idW, btn: s5.btn, dark: s5.dark, icons: s5.icons }));
    ok('PC: 가로 스크롤 없음 · 페이지 에러 0', s5.overflow <= 0 && a.errs.length === 0, JSON.stringify({ overflow: s5.overflow, errs: a.errs }));
    await a.ctx.close();
    const f = await open(1440, 900, false, 'fx.html'); const f0 = await S(f.page);
    ok('FX 사이트에서 Open account 로 오면: 브랜드 Alpexa-FX · 서버 고르기 없음 (FX 고정)', f0.brand === 'Alpexa-FX' && f0.servers === '' && (await f.page.evaluate(() => data.server)) === 'live', JSON.stringify({ brand: f0.brand, servers: f0.servers }));
    await f.ctx.close();
    const m = await open(390, 844, true); const m0 = await S(m.page);
    ok('모바일 1단계: 가로 스크롤 없음 · 큰 숫자 칸 숨김 · 단계 표시 보임 · 읽히는 글 · 페이지 에러 0', m0.overflow <= 0 && !m0.faceVis && m0.step === 'Step 1 of 5' && m0.dark === '' && m.errs.length === 0, JSON.stringify({ overflow: m0.overflow, face: m0.faceVis, dark: m0.dark, errs: m.errs }));
    for (const i of [1, 2, 3, 4]) { await go(m.page, i); const x = await S(m.page); ok(`모바일 ${i + 1}단계: 가로 스크롤 없음 · 읽히는 글 · 아이콘 글자 노출 없음`, x.overflow <= 0 && x.dark === '' && x.icons === '', JSON.stringify({ overflow: x.overflow, dark: x.dark, icons: x.icons })); }
    await m.ctx.close();
  } catch (e) { ok('실브라우저 측정', false, String(e.message).slice(0, 260)); }
  await browser.close(); server.close(); done();
})();
