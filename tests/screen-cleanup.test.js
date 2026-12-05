#!/usr/bin/env node
// 화면 정리 (2026-12-05 사장님 "화면 정리 진행해") — 월가 펀드매니저 시점 감사의 화면 항목.
//   ① PC 터미널(webtrade)에 입금·출금 — 기존 FX 앱 Account 시트로 (새 돈 경로 0, alpexa.go 폐쇄 허용목록)
//   ② 가짜 체결 지연(250~550ms 무작위) 제거
//   ③ FX 앱 Account 에 Sports/Crypto 이체 버튼 없음 (가입·로그인 = FX 전용)
//   ④ 가입: 안 쓰이던 레버리지·통화·PIN 질문 없음 · 완료 카드에 Sports/Crypto 번호 없음 · PC 착지 = WebTrade
//   ⑤ 알피(signals.html?ref=코드) → 가입 링크에 ref 가 붙는다 (IB 귀속)
const fs = require('fs'), path = require('path');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const wt = R('webtrade.html'), app = R('fx-app.html'), su = R('signup.html'), sig = R('signals.html');
ok('① PC 터미널: Deposit · Withdraw 버튼 → wtFund (메뉴 줄)', /className="conn-fund" onClick=\{\(\)=>wtFund\('deposit'\)\}/.test(wt) && /className="conn-fund" onClick=\{\(\)=>wtFund\('withdraw'\)\}/.test(wt));
ok('① wtFund = 허용목록 2개만 · sessionStorage alpexa.go · 같은 탭 fx-app.html (돈 RPC 호출 없음)', /function wtFund\(which\)\{\n  if\(which!=='deposit'&&which!=='withdraw'\) return;\n  try\{ sessionStorage\.setItem\('alpexa\.go',which\); \}catch\(e\)\{\}\n  location\.href='fx-app\.html';\n\}/.test(wt));
ok('① FX 앱이 그 값을 받아 Account 시트를 연다 (기존 허용목록 그대로)', /if\(go==='deposit'\|\|go==='withdraw'\|\|go==='pamm'\)\{ act\('tab:account'\); act\('sheet:'\+go\); \}/.test(app));
ok('② 가짜 지연 없음 (250~550ms 무작위 대기 제거)', !/250\+Math\.floor\(Math\.random\(\)\*301\)/.test(wt) && !/LP 왕복 지연/.test(wt));
ok('③ FX 앱 Account: 이체 버튼 없음', !/data-act="sheet:transfer"/.test(app));
ok('④ 가입: 레버리지·통화·PIN 질문 없음', !/section-label">Leverage|section-label">Base Currency|4-Digit PIN/.test(su));
ok('④ 가입 완료: Sports/Crypto 번호 없음 · "계좌번호가 있어야 로그인" 없음', !/class="l">SPORTS|class="l">CRYPTO/.test(su) && !/You'll need it to sign in/.test(su));
ok('④ 가입 착지: PC = webtrade.html (로그인과 같은 규칙)', /\(mobile \? 'fx-app\.html' : 'webtrade\.html'\)/.test(su));
ok('⑤ 알피: ?ref= 를 가입 링크에 붙이는 코드 (형식 = signup 이 읽는 것과 같은 문자)', /a\[href\^="signup\.html"\]/.test(sig) && /ref=\(\[A-Za-z0-9-\]\{2,32\}\)/.test(sig));

// 브라우저 찾기 = 다른 페이지 테스트와 같은 방식 (verify 의 PLAYWRIGHT_BROWSERS_PATH 를 따른다)
function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(__dirname, '..', 'node_modules', 'playwright-core')).chromium; } catch (_) { try { chromium = require('playwright').chromium; } catch (__) {} }
const exe = findChromium();
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 생략 (playwright/chromium 없음)'); end(); }
else (async () => {
  const http = require('http'), ROOT = path.join(__dirname, '..');
  const server = http.createServer((q, r) => { const fp = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': ({ '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png', '.json': 'application/json' })[path.extname(fp)] || 'text/html' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  try {
    const p = await b.newPage(); await p.route((u) => !/^http:\/\/localhost/.test(String(u)), (r) => r.abort());
    await p.goto(`http://localhost:${server.address().port}/signals.html?ref=AG-1234`, { waitUntil: 'domcontentloaded' });
    const hrefs = await p.evaluate(() => [...document.querySelectorAll('a[href^="signup.html"]')].map((a) => a.getAttribute('href')));
    ok('⑤ 실브라우저: signals.html?ref=AG-1234 → 가입 링크 전부 ?ref=AG-1234', hrefs.length >= 1 && hrefs.every((h) => /[?&]ref=AG-1234$/.test(h)), JSON.stringify(hrefs));
    await p.goto(`http://localhost:${server.address().port}/signals.html?ref=<x>`, { waitUntil: 'domcontentloaded' });
    const bad = await p.evaluate(() => [...document.querySelectorAll('a[href^="signup.html"]')].map((a) => a.getAttribute('href')));
    ok('⑤ 이상한 코드는 붙이지 않는다', bad.every((h) => !/ref=/.test(h)), JSON.stringify(bad));
  } catch (e) { ok('실브라우저', false, String(e.message).slice(0, 200)); }
  await b.close(); server.close(); end();
})();
function end() { console.log(`\n${fail ? '🔴' : '🟢'} screen-cleanup: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); }
