#!/usr/bin/env node
// 비밀번호 재설정 링크가 스포츠 첫 화면(사이트 기본 주소)으로 떨어져도 새 비밀번호 화면으로 간다 (2026-12-06 사장님 "이메일 링크 클릭하니 스포츠 웹싸이트로 가는데").
// 원인: Supabase 는 허용 목록에 없는 redirectTo 대신 Site URL(= 스포츠 첫 화면 index.html)로 보낸다. 새 비밀번호 화면은 login.html 에만 있다.
// 계약: index.html 의 **첫 스크립트**(supabase 라이브러리보다 먼저 — 라이브러리가 주소의 토큰을 먼저 먹고 지우지 않게)가
//       주소에 type=recovery 가 있으면 같은 토큰(# 뒤)을 그대로 붙여 login.html 로 바로 보낸다. 그 외엔 아무것도 안 한다.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const first = (html.match(/<script>[\s\S]*?<\/script>/) || [''])[0];
ok('첫 스크립트가 재설정 토큰을 login.html 로 넘긴다 (supabase 라이브러리보다 먼저)', /type=recovery/.test(first) && /location\.replace\('login\.html'\+location\.search\+location\.hash\)/.test(first) && html.indexOf(first) < html.indexOf('vendor/supabase.min.js'));
function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(ROOT, 'node_modules', 'playwright-core')).chromium; } catch (_) { try { chromium = require('playwright').chromium; } catch (__) {} }
const exe = findChromium();
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 생략'); end(); }
else (async () => {
  const http = require('http');
  const server = http.createServer((q, r) => { const fp = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]) === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': ({ '.css': 'text/css', '.js': 'application/javascript' })[path.extname(fp)] || 'text/html' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z)); const base = `http://localhost:${server.address().port}/`;
  const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  try {
    const p = await b.newPage(); await p.route((u) => !/^http:\/\/localhost/.test(String(u)), (r) => r.abort());
    const H = '#access_token=AT&expires_in=3600&refresh_token=RT&token_type=bearer&type=recovery';
    await p.goto(base + H, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(600);
    const u = new URL(p.url());
    ok('실브라우저: 첫 화면#…type=recovery → login.html 로 이동 · 토큰(# 뒤) 그대로', u.pathname === '/login.html' && /type=recovery/.test(u.hash) && /access_token=AT/.test(u.hash), p.url());
    await p.waitForTimeout(1200);
    const sheet = await p.evaluate(() => { const e = document.getElementById('resetScreen'), i = document.getElementById('resetPw'); return { shown: !!e && getComputedStyle(e).display !== 'none', input: !!i }; });
    ok('실브라우저: 도착한 login.html 에 "새 비밀번호" 화면이 뜬다 (입력칸 있음)', sheet.shown && sheet.input, JSON.stringify(sheet));
    await p.goto(base, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(400);
    ok('실브라우저: 보통 방문(토큰 없음)은 첫 화면 그대로', new URL(p.url()).pathname === '/', p.url());
  } catch (e) { ok('실브라우저', false, String(e.message).slice(0, 200)); }
  await b.close(); server.close(); end();
})();
function end() { console.log(`\n${fail ? '🔴' : '🟢'} recovery-redirect: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); }
