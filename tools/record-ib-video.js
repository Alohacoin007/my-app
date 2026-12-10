// IB 페이지(ib.html) "포털 미리보기" 영상 녹화기 (2026-12-10 사장님 "아이비 페이지에 비디오를 하나 만들어서 넣으면" → 샘플 확인 후 "진행해").
// 실제 화면(agent.html · signup.html)을 **예시 숫자**로 움직이며 찍는다. 서버 호출은 전부 가짜 응답 — 실서버·돈과 무관. 영상 안에 "Example · sample numbers" 가 계속 보인다.
// 포털·가입 화면 모양이 바뀌면 다시 찍는다:
//   node tools/record-ib-video.js <리포 경로> <프레임 폴더> [phone]     → <프레임 폴더>/frames.txt
//   ffmpeg -f concat -safe 0 -i <프레임 폴더>/frames.txt -vf "setpts=PTS/1.12,fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2" -c:v libx264 -crf 25 -preset slow -pix_fmt yuv420p -movflags +faststart -an assets/video/ib-portal[-m].mp4
//   포스터: ffmpeg -ss 11.5 -i assets/video/ib-portal[-m].mp4 -frames:v 1 -q:v 4 assets/video/ib-portal[-m].jpg   (PC 는 -vf scale=1600:-2)
// playwright 가 필요하다(테스트 게이트 밖 — 손으로 돌리는 도구). 화면은 폭 고정 + 확대 에뮬레이션으로 찍어 글씨가 또렷하다(PC 1920×1080 · 휴대폰 780×1400).
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const REPO = process.argv[2], DIR = process.argv[3], M = process.argv[4] === 'phone'; const W = M ? 390 : 1280, H = M ? 700 : 720, K = M ? 2 : 1.5;   // 화면 캡처는 기기 픽셀로 — 휴대폰 780×1400 · PC 1920×1080 (글씨가 또렷하게)
(async () => {
  const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json' };
  const srv = http.createServer((q, r) => { const fp = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); let body = fs.readFileSync(fp);
    if (path.extname(fp) === '.html') body = Buffer.from(String(body).replace(/<meta name="viewport"[^>]*>/i, '<meta name="viewport" content="width=' + W + '">')); r.end(body); });
  await new Promise((z) => srv.listen(0, z)); const O = 'http://localhost:' + srv.address().port;
  const day = (n) => new Date(Date.UTC(2026, 11, 10) - n * 864e5).toISOString();
  const S = { lots: 122.5, trades: 87, avail: 412.5, life: 2140, payouts: [{ amount: 900, method: 'crypto', status: 'approved', created_at: day(24) }, { amount: 827.5, method: 'bank', status: 'approved', created_at: day(55) }] };
  const custs = [['Customer A', 'P-1001', 41], ['Customer B', 'P-1002', 33], ['Customer C', 'P-1003', 19], ['Customer D', 'P-1004', 12], ['Customer E', 'P-1005', 4]].map(([name, cust_id, d]) => ({ name, cust_id, joined: day(d), share: 100 }));
  const dash = () => ({ ok: true, agent: { code: 'AG-1234', name: 'Example Partner', fx_per_lot: 5, crypto_fee_pct: 0, sports_net_pct: 0 }, period: { total: S.lots * 5, fx_lots: S.lots, c_fx: S.lots * 5, crypto_fees: 0, c_crypto: 0, sports_net: 0, c_sports: 0, trades: S.trades },
    lifetime: { total: S.life }, available: S.avail, customers: custs, trades: [{ cust_id: 'P-1001' }, { cust_id: 'P-1002' }, { cust_id: 'P-1004' }], payouts: S.payouts });
  const b = await chromium.launch(); const t0 = Date.now();
  const ctx = await b.newContext({ viewport: { width: Math.round(W * K), height: Math.round(H * K) }, deviceScaleFactor: 1, isMobile: true, hasTouch: false }); await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); const p = await ctx.newPage();
  fs.mkdirSync(DIR, { recursive: true }); const frames = []; const cdp = await ctx.newCDPSession(p);
  cdp.on('Page.screencastFrame', (f) => { const n = path.join(DIR, 'f' + String(frames.length).padStart(5, '0') + '.jpg'); fs.writeFileSync(n, Buffer.from(f.data, 'base64')); frames.push({ n, t: f.metadata.timestamp }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: Math.round(W * K), maxHeight: Math.round(H * K), everyNthFrame: 1 });
  p.on('pageerror', (e) => console.log('pageerror', String(e.message).slice(0, 140)));
  await p.addInitScript((M) => { try { sessionStorage.setItem('alpexa.agentToken', '11111111-1111-1111-1111-111111111111'); } catch (e) {}
    const boot = () => { if (document.getElementById('__ov')) return; const st = document.createElement('style');
      st.textContent = '#__cur{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(205,241,56,.9);border:2px solid #0a0a0b;box-shadow:0 0 0 2px rgba(255,255,255,.85);z-index:2147483647;pointer-events:none;transition:transform .12s,left .5s cubic-bezier(.4,0,.2,1),top .5s cubic-bezier(.4,0,.2,1)}' +
        '#__cur.dn{transform:scale(.62)}#__cap{position:fixed;left:50%;bottom:34px;transform:translateX(-50%);z-index:2147483646;pointer-events:none;background:#0a0a0b;color:#fff;border:1px solid rgba(255,255,255,.35);padding:15px 26px 16px;font:500 25px/1.2 Inter,-apple-system,"Segoe UI",Arial,sans-serif;letter-spacing:-.01em;white-space:nowrap;opacity:0;transition:opacity .35s}' +
        '#__cap.on{opacity:1}#__cap::before{content:"";display:inline-block;width:10px;height:10px;border-radius:50%;background:#CDF138;margin-right:14px;vertical-align:2px}' +
        '#__tag{position:fixed;right:18px;bottom:18px;z-index:2147483646;pointer-events:none;background:rgba(10,10,11,.86);color:#d7d7da;border:1px solid rgba(255,255,255,.3);padding:7px 12px;font:600 12px/1 Inter,-apple-system,"Segoe UI",Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase}';
      document.documentElement.appendChild(st); const ov = document.createElement('div'); ov.id = '__ov';
      const cur = document.createElement('div'); cur.id = '__cur'; const cap = document.createElement('div'); cap.id = '__cap'; const tag = document.createElement('div'); tag.id = '__tag'; tag.textContent = 'Example · sample numbers';
      ov.append(cur, cap, tag); document.documentElement.appendChild(ov);
      let last = null; try { last = JSON.parse(sessionStorage.getItem('__cur') || 'null'); } catch (e) {} const put = (x, y) => { cur.style.left = x + 'px'; cur.style.top = y + 'px'; }; if (last) put(last[0], last[1]); else put(innerWidth * .7, innerHeight * .58);
      window.__curTo = (x, y) => { put(x, y); try { sessionStorage.setItem('__cur', JSON.stringify([x, y])); } catch (e) {} }; window.__curDn = (on) => cur.classList.toggle('dn', !!on);
      window.__cap = (t) => { cap.textContent = t; cap.classList.add('on'); }; window.__capOff = () => cap.classList.remove('on'); };
    if (document.documentElement) boot(); document.addEventListener('DOMContentLoaded', boot);
    if (M) document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#__cap{font-size:14px;padding:10px 14px 11px;bottom:20px;left:10px;right:10px;transform:none;width:fit-content;margin:0 auto;white-space:nowrap}#__cap::before{width:7px;height:7px;margin-right:9px;vertical-align:1px}#__tag{font-size:9px;padding:5px 8px;right:8px;bottom:auto;top:52px}#__cur{width:18px;height:18px;margin:-9px 0 0 -9px}'; document.documentElement.appendChild(st); }); }, M);
  await p.route((u) => !/^(http:\/\/localhost|data:|blob:)/.test(String(u)), (r) => { const u = r.request().url();
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return r.continue();
    const m = u.match(/\/rest\/v1\/rpc\/([a-z_]+)/); if (!m) return r.abort();
    const J = (o) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
    if (m[1] === 'agent_dashboard') return J(dash()); if (m[1] === 'agent_link_requests_mine') return J({ ok: true, requests: [] });
    if (m[1] === 'agent_request_payout') { let a = 0; try { a = +JSON.parse(r.request().postData()).p_amount; } catch (e) {} S.avail -= a; S.payouts = [{ amount: a, method: 'internal', status: 'pending', created_at: day(0) }].concat(S.payouts); return J({ ok: true }); }
    if (m[1] === 'agent_ref_valid') return J(true); return J({ ok: true }); });
  const wait = (ms) => p.waitForTimeout(ms), cap = (t) => p.evaluate((t) => window.__cap && window.__cap(t), t), capOff = () => p.evaluate(() => window.__capOff && window.__capOff());
  const scrollTo = async (sel, off) => { await p.evaluate(([sel, off]) => { const e = document.querySelector(sel); window.scrollTo({ top: e.getBoundingClientRect().top + window.scrollY - off, behavior: 'smooth' }); }, [sel, off]); await wait(1000); };
  const moveTo = async (sel, dx, dy) => { await p.evaluate(([sel, dx, dy]) => { const r = document.querySelector(sel).getBoundingClientRect(); window.__curTo(r.left + r.width / 2 + dx, r.top + r.height / 2 + dy); }, [sel, dx || 0, dy || 0]); await wait(620); };
  const click = async (sel) => { await moveTo(sel); await p.evaluate(() => window.__curDn(1)); await wait(120); await p.evaluate((sel) => { window.__curDn(0); const e = document.querySelector(sel); e.click(); if (/^(INPUT|TEXTAREA)$/.test(e.tagName)) e.focus(); }, sel); };
  const portal = async () => { await p.goto(O + '/agent.html', { waitUntil: 'load' }); await p.waitForFunction(() => !document.getElementById('vDash').hidden, null, { timeout: 8000 });
    await p.evaluate(() => { const fix = () => { const e = document.getElementById('refUrl'); if (e && !/alpexa-fx\.com/.test(e.textContent)) e.textContent = 'https://alpexa-fx.com/signup.html?ref=AG-1234'; }; fix(); new MutationObserver(fix).observe(document.getElementById('refUrl'), { childList: true, characterData: true, subtree: true }); }); };

  // ── 장면 1: 링크 복사 ──
  await portal(); await wait(500); const start = Date.now();
  await wait(700); await cap('Share your link'); await wait(300);
  await scrollTo('#copyRef', M ? 300 : 330); await click('#copyRef'); await wait(1100);
  // ── 장면 2: 손님 가입 — 코드가 채워져 있다 ──
  await capOff(); await wait(200);
  await p.goto(O + '/signup.html?ref=AG-1234', { waitUntil: 'load', referer: O + '/agent.html' }); await wait(400);
  await cap('They sign up. Your code is already filled in'); await wait(500);
  await click('#foot .primary-btn'); await wait(400);
  await p.evaluate(() => { const i = [...document.querySelectorAll('input')].find((x) => x.placeholder === 'AG-1234'); i.id = '__ref'; i.scrollIntoView({ behavior: 'smooth', block: 'center' }); }); await wait(1000);
  await moveTo('#__ref', 60, 0); await p.evaluate(() => { const f = document.getElementById('__ref').closest('.field-inner') || document.getElementById('__ref'); f.style.transition = 'box-shadow .3s'; f.style.boxShadow = '0 0 0 2px #CDF138'; }); await wait(1500);
  // ── 장면 3: 손님이 거래 → 랏당 $5 ──
  await capOff(); await wait(200);
  await portal(); await p.evaluate((y) => window.scrollTo(0, y), M ? 40 : 130); await wait(300); await cap('They trade. You earn $5 per lot'); await moveTo('#big', M ? 120 : 260, M ? 60 : 10); await wait(400);
  for (const d of [1, 2, 0.5, 1.5, 1]) { S.lots += d; S.trades += 1; S.avail += d * 5; S.life += d * 5; await p.evaluate(() => document.querySelector('.periods .on').click()); await wait(700); }
  await wait(300);
  // ── 장면 4: 출금 신청 ──
  await capOff(); await wait(200); await cap('Withdraw on request, from $50'); await scrollTo(M ? '.methods' : '#wdForm', M ? 90 : 150);
  await click('.methods [data-m="internal"]'); await wait(250);
  await click('#wAmt'); await p.keyboard.type('400', { delay: 90 }); await wait(150);
  await click('#wDest'); await p.keyboard.type('P-1234', { delay: 60 }); await wait(200);
  await click('#wGo'); await wait(M ? 900 : 2000); if (M) { await scrollTo('.avail', 110); await wait(1300); } await capOff(); await wait(400);
  const end = Date.now(); await cdp.send('Page.stopScreencast').catch(() => {}); await wait(200); await ctx.close(); await b.close(); srv.close();
  // 시작 시각 이후 프레임만, 각 프레임을 다음 프레임까지 보여 준다 (화면이 안 변하면 프레임이 안 온다)
  const t1 = start / 1000, t2 = end / 1000; let keep = frames.filter((f) => f.t <= t2); const firstIdx = Math.max(0, keep.findIndex((f) => f.t >= t1) - 1); keep = keep.slice(firstIdx); if (keep.length) keep[0].t = Math.max(keep[0].t, t1);
  const lines = []; keep.forEach((f, i) => { const d = (i + 1 < keep.length ? keep[i + 1].t : t2) - f.t; lines.push("file '" + f.n + "'", 'duration ' + Math.max(0.001, d).toFixed(4)); }); lines.push("file '" + keep[keep.length - 1].n + "'");
  fs.writeFileSync(path.join(DIR, 'frames.txt'), lines.join('\n') + '\n'); console.log('frames', keep.length, 'of', frames.length, 'dur', (t2 - t1).toFixed(2));
})();
