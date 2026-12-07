#!/usr/bin/env node
// IB 포털 "고객 연결 요청" 화면 + 백오피스 승인 화면 (2026-12-06 사장님 "아이비 포털에서도 고객아이디를 넣으면 링크되도록" → "권장안으로 진행해").
// 서버 쪽 증명 = tests/agent-link-requests.test.js (PGlite 위에서 supabase/sql/agent_link_requests.sql 그대로 실행).
// 이 파일은 화면이 그 서버 길**만** 쓰는지 본다.
//   · IB 포털: 요청만 넣는다(agent_request_link) · agent_links 에 쓰지 않는다 · 서버 SQL 이 아직 없으면 칸을 아예 보이지 않는다
//             · 두 번 눌러도 1건 · 서버가 준 글자는 글자로만 넣는다
//   · 백오피스: 대기 요청을 보여 주고 승인/거절은 agent_link_decide RPC 하나로만 · agent_links 직접 insert 는 기존 Link 버튼 1곳 그대로
//             · 같은 사람(IB 이메일 = 고객 이메일) · 다른 IB 가 이미 가진 몫을 승인 전에 보여 준다
// 불변식: 한 고객에 연결된 IB 몫의 합 ≤ 100% (서버 트리거가 지킨다 — 화면은 남은 몫을 기본값으로 제안할 뿐).
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..');
const R = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ↳ ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };

// ── 1) 정적 계약 ────────────────────────────────────────────────────────────
const agent = R('agent.html'), mgr = R('manager-mobile.html');
const ajs = (agent.match(/<script>[\s\S]*?<\/script>/g) || []).join('\n');
ok('IB 포털: 요청 RPC 두 개를 쓴다 (agent_request_link · agent_link_requests_mine)', /\.rpc\('agent_request_link',\s*\{\s*p_token:\s*tok\(\),\s*p_cust:/.test(ajs) && /\.rpc\('agent_link_requests_mine',\s*\{\s*p_token:/.test(ajs));
ok('IB 포털: 테이블 직접 읽기/쓰기 0 · innerHTML 0 (그대로 유지)', !/\.from\(/.test(ajs) && !/innerHTML/.test(ajs));
ok('IB 포털: 요청 칸은 기본 숨김 (서버가 준비됐을 때만 보인다)', /<div class="lreq" id="lrBox" hidden>/.test(agent));
ok('백오피스: 승인/거절 = agent_link_decide RPC (p_id · p_approve · p_share · p_note)', /\.rpc\('agent_link_decide',\s*\{\s*p_id:[^}]*p_approve:[^}]*p_share:[^}]*p_note:[^}]*\}/.test(mgr));
ok('백오피스: 대기 요청을 읽는다 (agent_link_requests · pending)', /\.from\('agent_link_requests'\)\.select\('\*'\)\.eq\('status','pending'\)/.test(mgr));
ok('백오피스: agent_links 직접 insert 는 기존 Link 버튼 1곳뿐 (요청 승인은 RPC 로만)', (mgr.match(/\.from\('agent_links'\)\.insert\(/g) || []).length === 1);
ok('백오피스: 요청 테이블에 직접 쓰지 않는다', !/\.from\('agent_link_requests'\)\.(insert|update|delete|upsert)\(/.test(mgr));

// ── 2) 백오피스 카드 (순수 함수 — 실제 소스를 그대로 꺼내 실행) ──────────────
const fm = mgr.match(/  function linkReqHtml\(reqs,agents,links,players\)\{[\s\S]*?\n  \}\n/);
ok('백오피스: linkReqHtml 함수가 있다', !!fm);
if (fm) {
  const linkReqHtml = new Function(fm[0] + '\nreturn linkReqHtml;')();
  const agents = [{ code: 'AG-1111', name: 'Alice <b>', email: 'Same@Mail.com' }, { code: 'AG-2222', name: 'Bob', email: 'bob@x.com' }];
  const players = [{ cust_id: 'P-1001', name: 'Carol', email: 'carol@x.com' }, { cust_id: 'P-1002', name: 'Alice Trader', email: 'same@mail.com' }, { cust_id: 'P-1003', name: 'Dan', email: 'dan@x.com' }];
  const links = [{ agent_code: 'AG-2222', cust_id: 'P-1003', share: 60 }];
  const reqs = [{ id: 7, agent_code: 'AG-1111', cust_id: 'P-1001', status: 'pending', created_at: '2026-12-06T10:00:00Z' },
                { id: 8, agent_code: 'AG-1111', cust_id: 'P-1002', status: 'pending', created_at: '2026-12-06T11:00:00Z' },
                { id: 9, agent_code: 'AG-1111', cust_id: 'P-1003', status: 'pending', created_at: '2026-12-06T12:00:00Z' }];
  const h = linkReqHtml(reqs, agents, links, players);
  const card = (id) => { const a = h.indexOf('data-alr="' + id + '"'), b = h.indexOf('data-alr="', a + 5); return a < 0 ? '' : h.slice(a, b < 0 ? h.length : b); };
  ok('대기 요청 수와 카드 3장', /Link requests · 3/.test(h) && [7, 8, 9].every((i) => card(i)));
  ok('카드: IB 이름·코드 · 고객 이름·ID · 승인/거절 버튼', /AG-1111/.test(card(7)) && /Carol/.test(card(7)) && /P-1001/.test(card(7)) && /data-alrok="7"/.test(card(7)) && /data-alrno="7"/.test(card(7)));
  ok('이름은 글자로만 (HTML 이스케이프)', /Alice &lt;b&gt;/.test(card(7)) && !/Alice <b>/.test(h));
  ok('몫 기본값 = 남은 몫 (다른 IB 없음 → 100)', /id="alr_s_7"[^>]*value="100"/.test(card(7)), card(7).slice(0, 400));
  ok('같은 사람 경고: IB 이메일 = 고객 이메일 (대소문자 무시) — 그 카드에만', /Same person/.test(card(8)) && !/Same person/.test(card(7)) && !/Same person/.test(card(9)));
  ok('다른 IB 가 이미 가진 몫을 보여 주고, 기본값은 남은 몫 (60% 보유 → 40)', /AG-2222/.test(card(9)) && /60%/.test(card(9)) && /id="alr_s_9"[^>]*value="40"/.test(card(9)), card(9).slice(0, 500));
  const full = linkReqHtml([{ id: 10, agent_code: 'AG-1111', cust_id: 'P-1003', status: 'pending' }], agents, [{ agent_code: 'AG-2222', cust_id: 'P-1003', share: 100 }], players);
  ok('남은 몫이 0 이면 승인 버튼 대신 안내 (먼저 정리) · 거절은 가능', !/data-alrok="10"/.test(full) && /data-alrno="10"/.test(full) && /100%/.test(full));
  ok('대기 요청이 없으면 아무것도 그리지 않는다', linkReqHtml([], agents, links, players) === '');
}

// ── 3) IB 포털 실브라우저 (스텁 서버 · 네트워크 0) ──────────────────────────
function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} agent-link-ui: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); };
if (!chromium || !exe) { console.log('  ⏭️  실브라우저 확인 생략 (playwright/chromium 없음)'); done(); }
else (async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const server = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const O = 'http://localhost:' + server.address().port;
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  const DASH = { ok: true, agent: { code: 'AG-1111', name: 'Alice', fx_per_lot: 5, crypto_fee_pct: 20, sports_net_pct: 30 }, period: { total: 0 }, lifetime: { total: 0 }, available: 0, customers: [], trades: [], payouts: [] };
  const open = async (st, vw) => {
    const ctx = await browser.newContext({ viewport: { width: vw || 1280, height: 900 } });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
    await page.addInitScript(() => { try { sessionStorage.setItem('alpexa.agentToken', '11111111-1111-1111-1111-111111111111'); } catch (e) {} });
    await page.route((u) => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), async (r) => {
      const u = r.request().url(), m = u.match(/\/rest\/v1\/rpc\/([a-z_]+)/);
      if (!m) return r.abort();
      let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
      (st.calls = st.calls || []).push([m[1], body]);
      const J = (o, code) => r.fulfill({ status: code || 200, contentType: 'application/json', body: JSON.stringify(o) });
      if (m[1] === 'agent_dashboard') return J(DASH);
      if (m[1] === 'agent_link_requests_mine') return st.noSql ? J({ code: 'PGRST202', message: 'Could not find the function public.agent_link_requests_mine(p_token) in the schema cache' }, 404) : J({ ok: true, requests: st.reqs || [] });
      if (m[1] === 'agent_request_link') { if (st.delay) await new Promise((z) => setTimeout(z, st.delay)); return J(st.answer || { ok: true }); }
      return J({ ok: true });
    });
    await page.goto(O + '/agent.html', { waitUntil: 'load' });
    await page.waitForFunction(() => !document.getElementById('vDash').hidden, null, { timeout: 8000 });
    await page.waitForTimeout(400);
    return { page, errs, ctx };
  };
  const reqCalls = (st) => (st.calls || []).filter((c) => c[0] === 'agent_request_link');
  try {
    // ① 서버 SQL 이 아직 없을 때: 칸이 보이지 않는다 (누를 수 없는 버튼을 보여 주지 않는다)
    { const st = { noSql: true }, a = await open(st);
      ok('서버 SQL 실행 전: 연결 요청 칸이 보이지 않고 화면 오류 0', await a.page.evaluate(() => { const b = document.getElementById('lrBox'); return !!b && b.hidden && b.getBoundingClientRect().height === 0; }) && a.errs.length === 0, a.errs);
      await a.ctx.close(); }
    // ② 준비됐을 때: 칸 + 내 요청 목록
    { const st = { reqs: [{ cust_id: 'P-1111', status: 'pending', note: null, created_at: '2026-12-06T10:00:00Z' }, { cust_id: 'P-2222', status: 'rejected', note: '<img src=x onerror=window.__x=1>', created_at: '2026-12-05T10:00:00Z' }, { cust_id: 'P-3333', status: 'approved', note: null, created_at: '2026-12-04T10:00:00Z' }] }, a = await open(st);
      const s = await a.page.evaluate(() => { const b = document.getElementById('lrBox'), rows = [...document.querySelectorAll('#lrList > div')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
        return { vis: !b.hidden && b.getBoundingClientRect().height > 40, rows, img: document.querySelectorAll('#lrList img').length, x: window.__x || 0 }; });
      ok('준비되면 칸이 보이고 내 요청 3건이 상태와 함께 나온다', s.vis && s.rows.length === 3 && /P-1111.*Waiting for review/.test(s.rows[0]) && /P-2222.*Declined/.test(s.rows[1]) && /P-3333.*Linked/.test(s.rows[2]), s.rows);
      ok('서버가 준 메모는 글자로만 (태그가 실행되지 않는다)', s.img === 0 && s.x === 0 && /<img src=x/.test(s.rows[1]), s.rows[1]);
      // ③ 잘못된 입력 → 서버를 부르지 않는다
      await a.page.fill('#lrCust', 'hello'); await a.page.click('#lrGo'); await a.page.waitForTimeout(250);
      ok('ID 모양이 아니면 서버를 부르지 않고 예시를 보여 준다', reqCalls(st).length === 0 && /P-1234/.test(await a.page.textContent('#lrMsg')), await a.page.textContent('#lrMsg'));
      // ④ 정상 요청: 소문자·공백을 다듬어 보낸다 · 두 번 눌러도 1건 · 목록 새로고침
      st.delay = 350; const before = (st.calls || []).filter((c) => c[0] === 'agent_link_requests_mine').length;
      await a.page.fill('#lrCust', '  p-1234 ');
      await a.page.evaluate(() => { const f = document.getElementById('lrForm'); f.requestSubmit(); f.requestSubmit(); });
      await a.page.waitForTimeout(900);
      const rc = reqCalls(st);
      ok('두 번 눌러도 요청 1건 · 세션 토큰과 다듬은 ID 를 보낸다', rc.length === 1 && rc[0][1].p_cust === 'P-1234' && rc[0][1].p_token === '11111111-1111-1111-1111-111111111111', rc);
      ok('성공 안내 · 칸 비움 · 목록 다시 읽음', /sent/i.test(await a.page.textContent('#lrMsg')) && (await a.page.inputValue('#lrCust')) === '' && (st.calls || []).filter((c) => c[0] === 'agent_link_requests_mine').length > before, await a.page.textContent('#lrMsg'));
      ok('agent_links 를 건드리는 호출은 없다 (요청만)', !(st.calls || []).some((c) => /agent_links|agent_link_decide/.test(c[0])));
      // ⑤ 서버 거절 문구는 그대로 글자로
      st.delay = 0; st.answer = { ok: false, error: 'No customer with that ID. Check it and try again.' };
      await a.page.fill('#lrCust', 'P-9999'); await a.page.click('#lrGo'); await a.page.waitForTimeout(400);
      ok('서버가 거절하면 그 이유를 보여 주고 칸은 그대로 둔다', /No customer with that ID/.test(await a.page.textContent('#lrMsg')) && (await a.page.inputValue('#lrCust')) === 'P-9999');
      // ⑥ 같은 요청 다시 = 이미 대기 중 안내
      st.answer = { ok: true, duplicate: true };
      await a.page.click('#lrGo'); await a.page.waitForTimeout(400);
      ok('같은 요청을 다시 넣으면 "이미 대기 중" 안내', /already/i.test(await a.page.textContent('#lrMsg')), await a.page.textContent('#lrMsg'));
      // ⑦ 세션이 끝났으면 로그인 화면으로
      st.answer = { ok: false, error: 'session' };
      await a.page.fill('#lrCust', 'P-1234'); await a.page.click('#lrGo'); await a.page.waitForTimeout(400);
      ok('세션이 끝났으면 로그인 화면으로 돌아간다', await a.page.evaluate(() => !document.getElementById('vLogin').hidden && document.getElementById('vDash').hidden));
      ok('화면 오류 0', a.errs.length === 0, a.errs);
      await a.ctx.close(); }
    // ⑧ 폰 폭: 가로 넘침 없음
    { const st = { reqs: [{ cust_id: 'P-1111', status: 'pending', created_at: '2026-12-06T10:00:00Z' }] }, a = await open(st, 390);
      const m = await a.page.evaluate(() => { const b = document.getElementById('lrBox').getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, l: b.left, r: b.right }; });
      ok('폰(390px): 가로 넘침 없음 · 칸이 화면 안', m.sw <= m.cw + 1 && m.l >= 0 && m.r <= m.cw + 1, m);
      await a.ctx.close(); }
  } catch (e) { fail++; console.log('  ❌ 실브라우저 실행 오류  ↳ ' + String(e && e.message || e).slice(0, 300)); }
  await browser.close(); server.close(); done();
})();
