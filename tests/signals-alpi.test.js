#!/usr/bin/env node
// 알피 페이지 맨 아래 "알피 레이더" 구역 (2026-12-10 사장님: "시안 c 로 가되 양쪽 날개를 하나씩 더 — 주식 fx 크립토 그리고 스포츠 벳 예측" → "FX 는 메이져 페어 — 유로나 파운드 옌 중에서" · "양쪽에 2개씩 날개 형식으로" → "니가 골라서 진행해").
// 흐름: 12-06 경고 구역 옆 흰 선 알피(고개만) → 12-10 오전 카드 2장(주식·크립토) + 큰 경고 구역 → 지금: 카드 4장 + 경고는 가는 띠 한 줄.
// 계약:
//   · 자리: join → 레이더(.rise) → 푸터. 큰 경고 구역(.risk)은 없다 — 경고는 구역 맨 아래 띠(.rw): "Alpi can be wrong. You can lose money." + 자문 아님 한 문장.
//   · 알피: 상패와 같은 흰 선만(색 없음) · 고개가 맨 왼쪽 → 안쪽 왼쪽 → 정면 → 안쪽 오른쪽 → 맨 오른쪽 · 보는 카드만 또렷 · 움직임 줄이기면 정지 · 장식(aria-hidden · 클릭 통과).
//   · 날개: 카드가 양쪽에 2장씩 **일직선**으로 선다 — 기울지 않고(회전 0) 윗선이 같다 · 카드 사이는 넉넉히 띈다 (2026-12-10 밤 사장님 "양쪽 날게를 일직선으로 배열해줘 · 너무 딱 붙어 있어" — 그 전: 바깥이 들리고 기운 부채꼴).
//           알피가 보는 카드는 앞으로 나오며 밝아진다.
//   · 카드: 주식 · FX | 알피 | 크립토 · 스포츠. 화면에 박힌 숫자 0 · 글자로만 넣는다 · 읽기만(GET 2개: sparklines 캐시 · live_games).
//       FX = 메이저 3개(EUR/USD · GBP/USD · USD/JPY) 중 오늘 가장 많이 움직인 것 — 오름·내림 둘 다(내리면 빨강 · 마이너스). 금·은·다른 통화쌍은 안 올린다.
//       주식/크립토 = 캐시의 "첫 값 → 끝 값" 이 가장 많이 오른 것 하나. 오른 게 없으면 "Nothing rising"(가짜 픽 금지). 소수 6자리 캐시로는 % 가 엉터리인 아주 싼 코인 제외.
//                        알피 신호가 있으면 그대로(Buy/Sell/Wait), 없으면 "no call".
//       스포츠 = 앞으로 7일 · NFL/NBA/NHL/MLB · 실배당(oddsReal≠false) 2-way · 시작 전 · 베팅 관문과 같은 기준(|배당| < 10000 · 확률 합 ≥ 1)을 통과한 경기 중 수수료 뺀 승률이 가장 높은 팀.
//                알피의 예측이 아니라 배당에서 계산한 값 → "Win chance · live odds" 라고 적는다. 해당 경기가 없으면 "No pick".
//   · 못 받음 · 낡음(가격 캐시 3시간 · 배당 30분) = 그 카드만 숨김. 전부 숨으면 안내 한 줄. 낡은 숫자를 지금 것처럼 보이지 않는다.
//   · 움직임은 기울기·투명도뿐 — 마우스를 올려도 자리·크기가 변하지 않는다. 가로 스크롤 없음.
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'signals.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ↳ ' + x : ''}`); };
const rise = (html.match(/<section class="rise"[\s\S]*?<\/section>/) || [''])[0];
const iJoin = html.indexOf('id="join"'), iRise = html.indexOf('<section class="rise"'), iFoot = html.indexOf('<footer class="site-foot">');
ok('자리: join → 레이더 → 푸터 · 구역 1개 · 큰 경고 구역(.risk)은 없다', (html.match(/<section class="rise"/g) || []).length === 1 && iJoin > 0 && iJoin < iRise && iRise < iFoot && !/<section class="risk"|risk-alpi|\.risk\{/.test(html), JSON.stringify({ iJoin, iRise, iFoot }));
ok('경고 띠: 구역 맨 아래 한 줄 — 틀릴 수 있다 · 잃을 수 있다 · 자문 아님(금융·베팅)', /<div class="rw"><h2 class="rw-h">Alpi can be wrong\. You can lose money\.<\/h2><p class="rw-p">[^<]*not financial advice or betting advice[^<]*<\/p><\/div>\s*<\/section>/.test(rise), (rise.match(/<div class="rw">[\s\S]*/) || [''])[0].slice(0, 300));
ok('알피 1개 · 장식(aria-hidden) · 클릭 통과 · 푸터에는 없음', (html.match(/class="rise-bot"/g) || []).length === 1 && /<div class="rise-bot" aria-hidden="true">/.test(rise) && /\.rise-bot\{[^}]*pointer-events:none/.test(html) && !/foot-alpi/.test(html));
const botCss = (html.match(/\.rise-bot\{[\s\S]*?@keyframes riseBlink[^\n]*/) || [''])[0];
ok('흰 선만: 알피 스타일에 흰색 말고 다른 색 없음 (라임 눈 없음)', !!botCss && /\.rise-bot i\{[^}]*border:3px solid #fff/.test(botCss) && !/var\(--accent\)|#(?!fff\b)[0-9a-f]{3,6}\b/i.test(botCss), (botCss.match(/var\(--accent\)|#(?!fff\b)[0-9a-f]{3,6}\b/gi) || []).join(' '));
ok('몸 그대로: 안테나 · 머리(앞·뒤) · 얼굴판 · 눈 2 · 입 · 목 · 몸통(앞·뒤) · 가슴 원 · 팔 2', (rise.match(/class="rb-eye [ab]"/g) || []).length === 2 && (rise.match(/class="rb-arm [ab]"/g) || []).length === 2 &&
  ['rb-ant', 'rb-tip', 'rb-visor', 'rb-mouth', 'rb-neck', 'rb-core'].every((c) => rise.includes('class="' + c + '"')) && (rise.match(/class="rb-shell"/g) || []).length === 2 && (rise.match(/class="rb-back"/g) || []).length === 2);
ok('동작: 고개(riseLook) 맨 왼쪽 → 안쪽 왼쪽 → 정면 → 안쪽 오른쪽 → 맨 오른쪽 · 몸(riseLean) · 깜빡임(riseBlink)', /\.rb-head\{[^}]*animation:riseLook var\(--T\) ease-in-out infinite/.test(html) && /\.rb-torso\{[^}]*animation:riseLean var\(--T\)/.test(html) && /\.rb-eye\{[^}]*animation:riseBlink var\(--T\)/.test(html) &&
  /@keyframes riseLook\{0%,4%,42%,50%,90%,100%\{transform:rotateY\(0\) rotateZ\(0\)\}9%,19%\{transform:rotateY\(-46deg\) rotateZ\(-3deg\)\}25%,35%\{transform:rotateY\(-26deg\) rotateZ\(-2deg\)\}56%,66%\{transform:rotateY\(26deg\) rotateZ\(2deg\)\}72%,82%\{transform:rotateY\(46deg\) rotateZ\(3deg\)\}\}/.test(html));
ok('움직임 줄이기 → 전부 정지 · 카드 4장 다 또렷', /@media \(prefers-reduced-motion:reduce\)\{\.rise \.rb-head,\.rise \.rb-torso,\.rise \.rb-head \.rb-eye,\.rise \.rise-card,\.rise \.rise-card \.rise-in,\.rise \.rise-card \.rise-sp polyline\{animation:none\}\.rise \.rise-card \.rise-in\{opacity:1\}/.test(html));
const order = (rise.match(/class="rise-card w\d" data-kind="\w+"|class="rise-botbox"/g) || []).map((x) => (x.match(/data-kind="(\w+)"/) || [0, 'ALPI'])[1]).join(' ');
ok('카드 4장: 주식 · FX | 알피 | 크립토 · 스포츠 · 화면에 박힌 숫자 0 (이름·%·설명 칸은 비어 있다)', order === 'stock fx ALPI crypto sports' && (rise.match(/<div class="rise-nm"><\/div><div class="rise-pc"><\/div>/g) || []).length === 4 && (rise.match(/<div class="rise-mt"><\/div>/g) || []).length === 4 &&
  !/[0-9]/.test(rise.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]*>/g, '')), order);
const js = (html.match(/\/\/ ── 알피 레이더[\s\S]*?async function load\(\) \{/) || [''])[0];
ok('읽기만: GET 2개(sparklines 캐시 · live_games) · 글자로만 넣는다(innerHTML 없음) · 쓰기·저장 없음', /fetch\(SB \+ '\/rest\/v1\/' \+ path,/.test(js) && /riseGet\('sparklines\?select=data,updated_at&id=eq\.all'\)/.test(js) && /riseGet\('live_games\?select=data,updated_at&id=eq\.all'\)/.test(js) && !/innerHTML|insertAdjacentHTML|method:|localStorage|sessionStorage|rpc\//.test(js));

function findChromium() { const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter((x) => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const p = path.join(base, d, c); if (fs.existsSync(p)) return p; } } catch (_) {} return null; }
let chromium = null; try { chromium = require(path.join(__dirname, '..', 'node_modules', 'playwright-core')).chromium; } catch (_) { try { chromium = require('playwright').chromium; } catch (__) {} }
const exe = findChromium();
if (!chromium || !exe || !rise || !js) { console.log('  ⏭️  실브라우저 생략'); end(); }
else (async () => {
  const http = require('http'), ROOT = path.join(__dirname, '..');
  const server = http.createServer((q, r) => { const fp = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': ({ '.css': 'text/css', '.js': 'application/javascript' })[path.extname(fp)] || 'text/html' }); r.end(fs.readFileSync(fp)); });
  await new Promise((z) => server.listen(0, z));
  const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  // 가짜 캐시: 주식 = Micron +4.43% (AMD +3.4% · NVDA −2%) · FX = 메이저 전부 내림(GBP/USD −0.11% 가 가장 많이 · EUR/USD −0.09% · USD/JPY −0.03%) + 은 +0.80%(메이저 아님) · 크립토 = Fetch.ai +5.34%. PEPE 는 캐시 반올림 탓에 +33% 로 보이지만 너무 싸서 빼야 한다.
  const ramp = (a, z, n) => Array.from({ length: n }, (_, i) => +(a + (z - a) * i / (n - 1)).toFixed(6));
  const DATA = { MU: ramp(707.72, 739.08, 27), AMD: ramp(423.33, 437.85, 27), NVDA: ramp(135.5, 132.82, 27), AAPL: ramp(350, 350.1, 27),
    XAGUSD: ramp(45.435, 45.8, 48), EURUSD: ramp(1.08885, 1.087903, 20), GBPUSD: ramp(1.304529, 1.303152, 20), USDJPY: ramp(161.077, 161.029, 20), FET: ramp(0.0843, 0.0888, 48), BTC: ramp(49000, 48900, 48), SOL: ramp(61, 61.2, 48), PEPE: ramp(0.000003, 0.000004, 48) };
  const SIGS = [['NVDA', 'stocks', 'SELL', 132.82], ['BTC', 'crypto', 'WAIT', 50433.05], ['SOL', 'crypto', 'BUY', 62.36], ['USDJPY', 'forex', 'BUY', 161.03]].map(([symbol, room, side, price], i) =>
    ({ id: i + 1, symbol, room, bar_date: '2026-12-09', side, price, reason: 'test', created_at: '2026-12-09T22:00:00Z', outcome: null }));
  // 가짜 경기 (ml[0] = 홈 · ml[1] = 원정 — 실제 live_games 와 같은 모양). 시각은 "지금" 기준 상대값.
  const H = 3600e3, game = (lg, home, away, amH, amA, inMs, extra) => Object.assign({ lg, gid: lg + '_' + home, iso: new Date(Date.now() + inMs).toISOString(), live: false, oddsReal: true, home: { nm: home }, away: { nm: away },
    ml: [{ am: amH, sel: home + ' ML' }, { am: amA, sel: away + ' ML' }], threeWay: [] }, extra || {});
  const GAMES = [
    game('NFL', 'Dolphins', 'Bears', 1040, -1320, 80 * H),                       // ← 정답: Bears 91.4%
    game('NBA', 'Kings', 'Timberwolves', 280, -350, 20 * H),                     // 76%
    game('NCAAB', 'SE Louisiana Lions', 'California Golden Bears', 2000, -3200, 15 * H),   // 95% 지만 4대 리그가 아니다
    game('NFL', 'Jets', 'Chiefs', 5000, -20000, 30 * H),                         // 극단 배당 (|배당| ≥ 10000) — 베팅 관문이 막는 경기
    game('NBA', 'Nets', 'Celtics', 900, -1100, 9 * 24 * H),                      // 7일 밖
    game('NHL', 'Sharks', 'Avalanche', 700, -1500, 10 * H, { live: true }),      // 이미 시작
    game('NBA', 'Wizards', 'Thunder', 1200, -2500, 12 * H, { oddsReal: false }), // 실배당 아님
    game('NHL', 'Ducks', 'Oilers', 600, -400, 14 * H),                           // 확률 합 < 1 (마이너스 마진) — 관문이 막는 경기
    game('MLB', 'A', 'B', 900, -1500, -2 * H),                                   // 이미 지난 시각
  ];
  const open = async (opt) => { opt = opt || {}; const vp = opt.vp || [1440, 900, false];
    const p = await b.newPage({ viewport: { width: vp[0], height: vp[1] }, isMobile: vp[2], reducedMotion: opt.still ? 'reduce' : 'no-preference' }); p.errs = []; p.calls = []; p.on('pageerror', (e) => p.errs.push(String(e.message).slice(0, 120)));
    const feed = (name, mode, data, ageMs) => (r) => { p.calls.push(r.request().method() + ' ' + r.request().url().replace(/^.*rest\/v1\//, ''));
      if (mode === 'fail') return r.fulfill({ status: 500, body: 'x' });
      if (mode === 'hold') return;   // 응답을 안 준다 = 받기 전
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ data, updated_at: new Date(Date.now() - (ageMs || 60e3)).toISOString() }]) }); };
    await p.route((u) => !/^http:\/\/localhost/.test(String(u)), (r) => { const u = r.request().url();
      if (/rest\/v1\/sparklines/.test(u)) return feed('spark', opt.spark, opt.data || DATA, opt.ageMs)(r);
      if (/rest\/v1\/live_games/.test(u)) return feed('games', opt.games, opt.gamesData || GAMES, opt.gamesAgeMs)(r);
      if (/rest\/v1\/signals/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(opt.sigs || SIGS) });
      return r.abort(); });
    await p.goto(`http://localhost:${server.address().port}/signals.html`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500);
    return p; };
  const read = (p) => p.evaluate(() => { const sec = document.getElementById('rise'), out = { state: sec.dataset.state, note: document.getElementById('riseNote').textContent.trim(), noteShown: getComputedStyle(document.getElementById('riseNote')).display !== 'none', digits: /[0-9]/.test(sec.querySelector('.rise-scene').textContent) };
    for (const k of ['stock', 'fx', 'crypto', 'sports']) { const c = sec.querySelector('[data-kind="' + k + '"]'), t = (q) => c.querySelector(q).textContent.trim(), line = c.querySelector('polyline'), bar = c.querySelector('.rise-bar i');
      out[k] = { has: c.dataset.has, dn: c.classList.contains('dn'), vis: getComputedStyle(c).visibility, inVis: getComputedStyle(c.querySelector('.rise-in')).visibility, tag: t('.rise-tag span'), nm: t('.rise-nm'), pc: t('.rise-pc'), mt: t('.rise-mt'), rowL: t('.rise-say span'), say: t('.rise-say em'), sayCls: c.querySelector('.rise-say em').className,
        pts: line ? (line.getAttribute('points') || '').split(' ').filter(Boolean).length : null, bar: bar ? bar.style.width : null, pcVis: getComputedStyle(c.querySelector('.rise-pc')).visibility }; }
    return out; });
  try {
    // ① 고르기
    let p = await open(), m = await read(p);
    ok('주식 카드 = 가장 많이 오른 주식 1개 (Micron +4.4% · 끝 값 739.08 · 선 27점)', m.state === 'on' && m.stock.has === '1' && m.stock.tag === 'Stock' && m.stock.nm === 'Micron' && m.stock.pc === '+4.4%' && m.stock.mt === 'Latest session · 739.08' && m.stock.pts === 27, JSON.stringify(m.stock));
    ok('FX 카드 = 메이저 3개 중 오늘 가장 많이 움직인 페어 (GBP/USD −0.11% · 내림 = 빨강 표시 · 끝 값 1.30315) — 은(+0.8%)은 메이저가 아니라 안 올린다', m.fx.has === '1' && m.fx.tag === 'Forex' && m.fx.nm === 'GBP/USD' && m.fx.pc === '−0.11%' && m.fx.dn === true && m.fx.mt === 'Today · 1.30315' && m.fx.pts === 20 && m.stock.dn === false && m.crypto.dn === false, JSON.stringify(m.fx));
    ok('크립토 카드 = 가장 많이 오른 코인 1개 (Fetch.ai +5.3%) · 너무 싼 코인(PEPE, 캐시 반올림 +33%)은 제외', m.crypto.has === '1' && m.crypto.tag === 'Crypto' && m.crypto.nm === 'Fetch.ai' && m.crypto.pc === '+5.3%' && m.crypto.mt === 'Last 12 hours · 0.0888' && m.crypto.pts === 48, JSON.stringify(m.crypto));
    ok('스포츠 카드 = 4대 리그 · 7일 안 · 실배당 · 시작 전 · 관문 통과 경기 중 승률 1등 (Bears 91% — 대학농구 95% · 극단 배당 · 7일 밖 · 진행 중 · 가짜 배당 · 마이너스 마진 · 지난 경기는 제외)',
      m.sports.has === '1' && m.sports.tag === 'Sports' && m.sports.nm === 'Bears' && m.sports.pc === '91%' && /^to beat the Dolphins · NFL [A-Z][a-z]{2} \d{1,2}:\d{2} [AP]M PT$/.test(m.sports.mt) && /^91\.\d%$/.test(m.sports.bar), JSON.stringify(m.sports));
    ok('스포츠 숫자는 알피 예측이 아니라 배당 값이라고 적는다 ("Win chance · live odds") · 신호 없는 종목은 "no call" (지어내지 않는다)', m.sports.rowL === 'Win chance' && m.sports.say === 'live odds' && m.stock.rowL === 'Alpi says' && m.stock.say === 'no call' && m.stock.sayCls === 'none' && m.fx.say === 'no call' && m.crypto.say === 'no call', JSON.stringify({ sp: [m.sports.rowL, m.sports.say], st: m.stock.say }));
    ok('읽기만: GET 으로 캐시 1번 · 경기 목록 1번 · 에러 0 · 안내 줄은 숨김', p.calls.filter((c) => /sparklines|live_games/.test(c)).sort().join(' | ') === 'GET live_games?select=data,updated_at&id=eq.all | GET sparklines?select=data,updated_at&id=eq.all' && p.errs.length === 0 && !m.noteShown, JSON.stringify({ c: p.calls, e: p.errs, note: m.note }));
    await p.close();
    // ② 알피 신호가 있는 종목이 1등이면 그 신호를 그대로
    p = await open({ data: { NVDA: ramp(120, 132.82, 27), MU: ramp(700, 705, 27), USDJPY: ramp(159, 161.03, 20), EURUSD: ramp(1.0885, 1.0879, 20), SOL: ramp(58, 62.36, 48), BTC: ramp(49000, 49100, 48) } }); m = await read(p);
    ok('1등이 알피가 보는 종목이면 알피 신호 그대로 (NVIDIA +10.7% → Sell · USD/JPY +1.28% → Buy · Solana +7.5% → Buy) · 오른 FX 는 빨강 아님', m.stock.nm === 'NVIDIA' && m.stock.pc === '+10.7%' && m.stock.say === 'Sell' && m.stock.sayCls === '' && m.fx.nm === 'USD/JPY' && m.fx.pc === '+1.28%' && m.fx.dn === false && m.fx.say === 'Buy' && m.crypto.nm === 'Solana' && m.crypto.pc === '+7.5%' && m.crypto.say === 'Buy', JSON.stringify({ s: m.stock, f: m.fx, c: m.crypto }));
    await p.close();
    // ③ 오른 게 없음 · 고를 경기 없음
    p = await open({ data: { MU: ramp(739, 707, 27), AMD: ramp(437, 423, 27), EURUSD: ramp(1.0512, 1.0501, 20), FET: ramp(0.0843, 0.0888, 48) }, gamesData: GAMES.slice(2) }); m = await read(p);
    ok('오른 주식이 없으면 "Nothing rising" — 덜 내린 종목을 픽으로 보이지 않는다 (% 숨김) · FX 는 내린 페어를 마이너스로 그대로(EUR/USD −0.10%) · 크립토 카드는 그대로', m.stock.has === '0' && m.stock.nm === 'Nothing rising' && m.stock.pc === '' && m.stock.pcVis === 'hidden' && m.stock.pts === 0 && m.stock.mt === 'No stock is up in the latest session.' &&
      m.fx.has === '1' && m.fx.nm === 'EUR/USD' && m.fx.pc === '−0.10%' && m.fx.dn === true && m.crypto.nm === 'Fetch.ai', JSON.stringify({ s: m.stock, f: m.fx }));
    ok('기준을 통과한 경기가 없으면 "No pick" — 대학농구·극단 배당·마이너스 마진 경기를 대신 올리지 않는다', m.sports.has === '0' && m.sports.nm === 'No pick' && m.sports.pc === '' && m.sports.pcVis === 'hidden' && m.sports.bar === '0%' && m.sports.mt === 'No big-league game with live odds this week.', JSON.stringify(m.sports));
    await p.close();
    // ④ 못 받음 · 낡음 · 받기 전 — 소스별로 그 카드만
    p = await open({ spark: 'fail' }); m = await read(p);
    ok('가격 캐시를 못 받음 → 주식·FX·크립토 카드만 숨김 · 스포츠 카드는 그대로', m.state === 'on' && m.stock.vis === 'hidden' && m.fx.vis === 'hidden' && m.crypto.vis === 'hidden' && m.stock.pc === '' && m.sports.vis === 'visible' && m.sports.nm === 'Bears', JSON.stringify(m));
    await p.close();
    p = await open({ games: 'fail' }); m = await read(p);
    ok('경기 목록을 못 받음 → 스포츠 카드만 숨김 · 나머지는 그대로', m.state === 'on' && m.sports.vis === 'hidden' && m.sports.pc === '' && m.stock.nm === 'Micron' && m.fx.nm === 'GBP/USD' && m.crypto.nm === 'Fetch.ai', JSON.stringify(m.sports));
    await p.close();
    p = await open({ ageMs: 5 * 3600e3, gamesAgeMs: 45 * 60e3 }); m = await read(p);
    ok('가격 캐시 5시간째 · 배당 45분째 그대로 → 낡은 숫자를 안 보인다 (카드 전부 숨김 + 안내 한 줄 · 숫자 0)', m.state === 'off' && ['stock', 'fx', 'crypto', 'sports'].every((k) => m[k].vis === 'hidden' && m[k].pc === '') && m.note === 'Not available right now.' && m.noteShown && !m.digits, JSON.stringify(m));
    await p.close();
    p = await open({ spark: 'hold', games: 'hold' }); m = await read(p);
    ok('받기 전 → 카드 틀만 · 속은 비움 · 숫자 0 · 안내 없음', m.state === 'on' && ['stock', 'fx', 'crypto', 'sports'].every((k) => m[k].has === 'w' && m[k].vis === 'visible' && m[k].inVis === 'hidden') && !m.digits && !m.noteShown, JSON.stringify(m));
    await p.close();
    // ⑤ 자리 · 움직임
    for (const vp of [[1920, 1000, false], [1440, 900, false], [1280, 800, false], [820, 1100, false], [390, 844, true]]) {
      p = await open({ vp }); const wide = vp[0] > 1180;
      const g = await p.evaluate(() => { const sec = document.getElementById('rise'); sec.scrollIntoView(); const box = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 }; };
        const T = parseFloat(getComputedStyle(sec).getPropertyValue('--T')) * 1000, tilt = () => ['w1', 'w2', 'w3', 'w4'].map((w) => +(getComputedStyle(document.querySelector('.rise-card.' + w)).transform.match(/-?[\d.e-]+/g) || [])[1 + 1]), op = (w) => +getComputedStyle(document.querySelector('.rise-card.' + w + ' .rise-in')).opacity;
        const at = (f) => { document.getAnimations().forEach((a) => { a.pause(); a.currentTime = T * f; }); const e = document.querySelector('.rb-eye.a').getBoundingClientRect(), z = document.querySelector('.rb-eye.b').getBoundingClientRect();
          return { face: Math.round((e.left + z.right) / 2), op: [op('w1'), op('w2'), op('w3'), op('w4')].join(','), tilt: tilt() }; };
        const C = at(.02), W1 = at(.14), W2 = at(.30), W3 = at(.61), W4 = at(.77); at(.02);
        const s = sec.getBoundingClientRect(), rw = box('.rw'), foot = document.querySelector('footer.site-foot').getBoundingClientRect(), h = document.querySelector('.rw-h').getBoundingClientRect(), pp = document.querySelector('.rw-p').getBoundingClientRect();
        return { T, C, W1, W2, W3, W4, c: ['w1', 'w2', 'w3', 'w4'].map((w) => box('.rise-card.' + w)), bot: box('.rise-botbox'), rw, rwIn: rw.t >= box('.rise-scene').b && rw.b <= s.bottom + 1 && foot.top >= s.bottom - 1, oneLine: Math.abs(h.top - pp.top) < 30 && h.right <= pp.left,
          botColor: getComputedStyle(document.querySelector('.rb-head .rb-shell')).borderTopColor, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
      const [c1, c2, c3, c4] = g.c, row = (a, z) => Math.abs(a.cy - z.cy) <= 60;
      ok(`@${vp[0]}: ${wide ? '주식 · FX · 알피 · 크립토 · 스포츠 한 줄 · 경고 띠는 한 줄(왼쪽 제목 · 오른쪽 작은 글)' : '알피 위 · 카드 2장씩 두 줄(왼쪽 줄 주식·FX · 오른쪽 줄 크립토·스포츠) · 경고 띠는 그 아래'} · 띠 다음이 푸터 · 흰 선 · 가로 스크롤 없음 · 에러 0`,
        (wide ? (c1.cx < c2.cx && c2.cx < g.bot.cx && g.bot.cx < c3.cx && c3.cx < c4.cx && row(c1, g.bot) && row(c2, g.bot) && row(c3, g.bot) && row(c4, g.bot) && g.oneLine)
              : (g.bot.b <= c1.t + 30 && c1.cx < c3.cx && Math.abs(c1.cx - c2.cx) <= 30 && Math.abs(c3.cx - c4.cx) <= 30 && c2.t >= c1.b - 30 && c4.t >= c3.b - 30 && row(c1, c3) && row(c2, c4) && !g.oneLine)) &&
        g.rwIn && g.botColor === 'rgb(255, 255, 255)' && g.overflow <= 0 && p.errs.length === 0, JSON.stringify({ g, e: p.errs }));
      ok(`@${vp[0]}: 고개 맨 왼쪽 < 안쪽 왼쪽 < 정면 < 안쪽 오른쪽 < 맨 오른쪽 · 보는 카드 1장만 또렷 (${g.T / 1000}초 한 바퀴)`, g.W1.face < g.W2.face - 2 && g.W2.face < g.C.face - 2 && g.C.face < g.W3.face - 2 && g.W3.face < g.W4.face - 2 &&
        g.W1.op === '1,0.6,0.6,0.6' && g.W2.op === '0.6,1,0.6,0.6' && g.W3.op === '0.6,0.6,1,0.6' && g.W4.op === '0.6,0.6,0.6,1' && g.C.op === '0.6,0.6,0.6,0.6', JSON.stringify({ C: g.C, W1: g.W1, W2: g.W2, W3: g.W3, W4: g.W4 }));
      const flat = (t) => t.every((v) => Math.abs(v) < 0.005), gap = wide ? [c2.l - c1.r, g.bot.l - c2.r, c3.l - g.bot.r, c4.l - c3.r] : [c3.l - c1.r, c4.l - c2.r, c2.t - c1.b, c4.t - c3.b];   // tilt = 카드가 기운 정도(sin) — 0 = 수평
      ok(`@${vp[0]}: 일직선 — 카드 4장이 언제나 기울지 않는다(쉴 때 · 알피가 볼 때) · ${wide ? '윗선·아랫선이 같다' : '줄마다 윗선이 같다'} · 카드 사이가 띄어 있다(${wide ? '옆 카드·알피와 24px 이상' : '옆 16px · 위아래 12px 이상'})`,
        flat(g.C.tilt) && flat(g.W1.tilt) && flat(g.W2.tilt) && flat(g.W3.tilt) && flat(g.W4.tilt) && (wide ? (Math.max(c1.t, c2.t, c3.t, c4.t) - Math.min(c1.t, c2.t, c3.t, c4.t) <= 8 && Math.max(c1.b, c2.b, c3.b, c4.b) - Math.min(c1.b, c2.b, c3.b, c4.b) <= 8 && gap.every((v) => v >= 24))
          : (Math.abs(c1.t - c3.t) <= 6 && Math.abs(c2.t - c4.t) <= 6 && gap[0] >= 16 && gap[1] >= 16 && gap[2] >= 12 && gap[3] >= 12)), JSON.stringify({ rest: g.C.tilt, W1: g.W1.tilt, tops: [c1.t, c2.t, c3.t, c4.t], bots: [c1.b, c2.b, c3.b, c4.b], gap }));
      // 글이 길어도(시각이 10시·11시대거나 팀 이름이 길 때 한 줄이 더 생긴다) 줄은 맞아야 한다 — 실행 시각에 판정이 좌우되지 않게 긴 글을 직접 넣어 잰다 (2026-12-25: 특정 시각에만 옆 카드와 9px 어긋났다)
      if (!wide) { const L = await p.evaluate(() => { document.querySelector('.rise-card.w4 .rise-mt').textContent = 'to beat the Trail Blazers · NBA Wed 10:30 PM PT'; return ['w1', 'w2', 'w3', 'w4'].map((w) => { const e = document.querySelector('.rise-card.' + w); return [e.offsetTop, e.offsetHeight]; }); });
        ok(`@${vp[0]}: 글이 길어져도 줄마다 윗선·아랫선이 같다`, L[0].join() === L[2].join() && L[1].join() === L[3].join(), JSON.stringify(L)); }
      if (wide) { const snap = () => p.evaluate(() => ['#rise', '.rise-card.w1', '.rise-card.w2', '.rise-card.w3', '.rise-card.w4', '.rise-botbox', '.rw', 'footer.site-foot'].map((q) => { const e = document.querySelector(q); return [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight].join(','); }).join('|'));
        const before = await snap(); await p.mouse.move(c1.cx, c1.cy); await p.mouse.move(c4.cx + 20, c4.cy - 40); await p.waitForTimeout(350);
        const after = await snap(), ry = await p.evaluate(() => document.getElementById('riseScene').style.getPropertyValue('--ry'));
        ok(`@${vp[0]}: 마우스를 올리면 무대가 기울 뿐 — 자리·크기 그대로`, after === before && parseFloat(ry) > 0, JSON.stringify({ before, after, ry })); }
      await p.close();
    }
    p = await open({ still: true, vp: [1280, 800, false] });
    const st = await p.evaluate(() => { const an = (q) => getComputedStyle(document.querySelector(q)).animationName; return { head: an('.rb-head'), torso: an('.rb-torso'), cards: ['w1', 'w2', 'w3', 'w4'].map((w) => an('.rise-card.' + w) + '/' + an('.rise-card.' + w + ' .rise-in') + '/' + getComputedStyle(document.querySelector('.rise-card.' + w + ' .rise-in')).opacity).join(' '), line: an('.rise-card.w3 polyline') }; });
    await p.evaluate(() => document.getElementById('rise').scrollIntoView()); await p.mouse.move(640, 300); await p.mouse.move(700, 320);
    const tilt = await p.evaluate(() => document.getElementById('riseScene').style.getPropertyValue('--ry'));
    ok('움직임 줄이기(실브라우저): 알피·카드 4장 정지 · 전부 또렷 · 마우스 기울기 없음', st.head === 'none' && st.torso === 'none' && st.line === 'none' && st.cards === 'none/none/1 none/none/1 none/none/1 none/none/1' && tilt === '', JSON.stringify({ st, tilt })); await p.close();
  } catch (e) { ok('실브라우저', false, String(e.message).slice(0, 300)); }
  await b.close(); server.close(); end();
})();
function end() { console.log(`\n${fail ? '🔴' : '🟢'} signals-alpi: ${pass} pass / ${fail} fail`); process.exit(fail ? 1 : 0); }
