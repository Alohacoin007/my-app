#!/usr/bin/env node
// Alpexa — FX 모바일 앱 (fx-app.html) 행위 게이트 (헤드리스 + supabase 스텁, 네트워크 0)
// ============================================================================
// 계약 (2026-09-17 사장님 "시작해" · 1단계 = 읽기 전용):
//   M1. 돈은 서버 RPC 로만 — 허용 RPC 9개(RPC_ALLOW) 외 호출 0 · ledger/positions/accounts 쓰기 0 (소스 + 런타임 스파이).
//       2단계(2026-09-21 승인): fx_open(슬리피지 가드)·fx_modify·fx_close·fx_place_pending·fx_modify_pending·fx_cancel_pending·pamm_join·pamm_leave.
//   M2. 표시 락스텝 — bid/ask = mid ∓ half, half = max(0.1, spr_pts+markup_pts)×pip/2 (trading.html 과 동일).
//   M3. Equity = 서버 cash + Σ플로팅, 플로팅 = pnlUSD(open → fx_close 청산가) — 화면 숫자를 스텁 데이터로 재계산해 대조.
//   M4. 돈은 localStorage 에 저장되지 않는다 (rh.* 키는 테마·1-Click·가림 뿐).
//   M5. 1-Click OFF = 글자만(탭→트레이드 화면) · ON(동의 1회) = 상자(탭→fx_open 즉시) · 트레이드 주문 = 확인 시트 → RPC · 더블탭 = 1회.
//   M6. 로드 무에러 · 4탭 렌더 · 포지션/히스토리 실데이터 표시.
// playwright/Chromium 없으면 SKIP(exit 0).
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const REPO = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) { pass++; console.log('  ✅ ' + n); } else { fail++; console.log('  ❌ ' + n + (d ? '  ' + d : '')); } };

// ── (A) 소스 핀: 돈 코드 0줄 ──
const src = fs.readFileSync(path.join(REPO, 'fx-app.html'), 'utf8');
// rpc 허용목록 (2단계): 읽기 리포트 1 + 승인된 돈 RPC 8. 그 외 .rpc( 는 0건 — 헬퍼가 목록 밖 이름을 throw.
// 2026-09-21 사장님 "1 2 3 진행해": 입금·출금 = requests 행 insert(AlpexaSync.pushRequest, 승인 전 잔고 불변) · 이체 = app_transfer RPC → 10개.
// 2026-09-22 사장님 "4번 부분청산도 진행해" + "배포 완료": fx_close_partial(p_local_id, p_size, p_ref) → 11개.
const ALLOW = ['pamm_investor_report', 'fx_open', 'fx_modify', 'fx_close', 'fx_place_pending', 'fx_modify_pending', 'fx_cancel_pending', 'pamm_join', 'pamm_leave', 'app_transfer', 'fx_close_partial'];
{ const m = src.match(/var RPC_ALLOW=\{([^}]*)\}/); const keys = m ? m[1].split(',').map(x => x.split(':')[0].trim()).filter(Boolean) : [];
  ok('M1 소스: RPC_ALLOW = 승인된 11개와 정확히 일치', keys.length === ALLOW.length && ALLOW.every(k => keys.includes(k)), keys.join(','));
  // 입출금 = 기존 앱과 같은 단일 경로(AlpexaSync.pushRequest → requests insert). 앱 소스에 직접 insert 0, 잔고를 만지는 코드 0.
  ok('M7 소스: 입금·출금 = AlpexaSync.pushRequest 만 (직접 .insert( 0) · 이체 = rpc(app_transfer) p_ref xfer- 멱등', (src.match(/AlpexaSync\.pushRequest\(/g) || []).length >= 1 && !/\.insert\(/.test(src) && /rpc\('app_transfer',\{ p_ref:ref, p_from:fxAcct\(\), p_to:to, p_amount:amt \}\)/.test(src) && /var ref='xfer-'/.test(src));
  // 2026-12-05 화면 정리: Sports/Crypto 이체 버튼은 뺐다(가입·로그인 = FX 전용). 이체 시트 코드는 남아 있어 아래에서 직접 열어 계약을 계속 지킨다.
  ok('M7 소스: Account 버튼 = 앱 내 시트 (sheet:deposit · sheet:withdraw) · 이체 버튼 없음 · 옛 앱 링크 0', /data-act="sheet:deposit"/.test(src) && /data-act="sheet:withdraw"/.test(src) && !/data-act="sheet:transfer"/.test(src) && /S\.sheet==='transfer'/.test(src) && !/go:trading\.html/.test(src));
  ok('M7 소스: 출금 은행 정보가 서버 address 필드에 실린다 (옛 앱은 입력만 받고 안 보냈음)', /address:\s*\(?\s*method==='wallet'/.test(src) || /address:addr/.test(src));
  const dyn = (src.match(/\.rpc\(/g) || []).length, lit = (src.match(/\.rpc\('pamm_investor_report'\)/g) || []).length;
  ok('M1 소스: supabase .rpc( 호출 지점 = 헬퍼 1 + 읽기 전용 리포트 1 (그 외 직접 호출 0)', dyn === 2 && lit === 1, 'dyn=' + dyn + ' lit=' + lit);
  const names = (src.match(/\brpc\('([a-z_]+)'/g) || []).map(x => x.match(/'([a-z_]+)'/)[1]);
  ok('M1 소스: 헬퍼 호출 이름 전부 허용목록 (' + names.length + '건)', names.length >= 8 && names.every(x => ALLOW.includes(x)), names.filter(x => !ALLOW.includes(x)).join(','));
  ok('M1 소스: 헬퍼가 목록 밖 이름을 거절 (rpc not allowed)', /if\(!RPC_ALLOW\[name\]\) throw/.test(src));
  ok('M2 소스: fx_open 에 슬리피지 가드 인자 (p_requested_price · p_max_slippage) — MT5 deviation', /p_requested_price:px\|\|null, p_max_slippage:px\?slipOf\(sym,px\):null/.test(src) && /3\*fxPip\(sym\)/.test(src));
  ok('M8 소스: 부분청산 = rpc(fx_close_partial, {p_local_id, p_size, p_ref=newId()}) · 수량은 [0.01, vol−0.01] 로 클램프', /rpc\('fx_close_partial',\{ p_local_id:id, p_size:lots, p_ref:ref \}\)/.test(src) && /Math\.min\(pv\.vol-0\.01, Math\.max\(0\.01,/.test(src));
  // 풀 앱 (2026-09-21): 남은 비돈 기능 이관 — 차트 TF 전부 실봉 · 주식/지수 실봉 · Security/Support 실동작만
  ok('풀앱 소스: 차트 TF 6개 전부 활성 (null 0 · 2026-10-25 사장님 "8개→6개" — 30m·ALL 뺌) · "coming soon" 문구 0', /var TF = \[\['1m','M1'\],\['5m','M5'\],\['1h','H1'\],\['4h','H4'\],\['1D','D1'\],\['1W','W1'\]\];/.test(src) && !/coming soon/i.test(src));
  ok('풀앱 소스: 봉 출처 3종 전부 실봉 (크립토 Binance · FX Polygon · 주식/지수 Twelve Data) · 합성 봉 생성 0 · ALL = D1 1000봉', /api\.twelvedata\.com\/time_series/.test(src) && /data-api\.binance\.vision\/api\/v3\/klines/.test(src) && /FX_FN_URL\+'\?candles='/.test(src) && !/Math\.random\(\)[^\n]*(candle|bar|ohlc)/i.test(src) && /tf==='ALL'\?1000:200/.test(src));
  ok('풀앱 소스: Security = auth.updateUser + signOut(global) 만 (테이블 쓰기 0) · Support = tel/mailto 만 (백엔드 0)', /auth\.updateUser\(\{ password:p1 \}\)/.test(src) && /signOut\(\{ scope:'global' \}\)/.test(src) && /mailto:support@alpexa-fx\.com\?subject=/.test(src) && /go:tel:\+41225559900/.test(src) && !/2-Factor|Active Sessions/.test(src));
  ok('M1 소스: 잔고·손익을 클라가 계산해 저장하는 코드 0 (S\.cash 는 서버 pull 에서만 대입)', (src.match(/S\.cash\s*=/g) || []).length === 1 && /S\.cash=\+r\.data\[0\]\.balance/.test(src)); }
ok('M1 소스: ledger / positions / fx_pending 에 insert·update·upsert·delete 없음', !/\.from\(['"](ledger|positions|fx_pending|accounts)['"]\)[\s\S]{0,200}\.(insert|update|upsert|delete)\(/.test(src));
ok('M1 소스: 승인 밖 돈 경로 0 (place_bet · admin RPC · functions.invoke fx/broker/withdraw)', !/rpc\(\s*['"](place_bet|fx_open_admin|fx_admin|admin_set_balance|crypto_trade|withdraw_hold)/.test(src) && !/functions\.invoke\(\s*['"](fx|broker|withdraw)/.test(src));
ok('레이아웃: 4개 화면 상단 전부 safe-area-inset-top 여백 (홈 .top · 트레이드 .det .head · 목록 .ttl) — 노치 겹침 0', /\.top \{[^}]*env\(safe-area-inset-top/.test(src) && /\.det \.head \{[^}]*env\(safe-area-inset-top/.test(src) && /\.ttl \{[^}]*env\(safe-area-inset-top/.test(src));
ok('터치: 렌더 = DOM morph (app.innerHTML 통째 교체 0) + 터치 중 배경 렌더 보류', !/app\.innerHTML\s*=/.test(src) && /function morph\(o, n\)/.test(src) && /if\(touching&&!force\)\{ renderQueued=true; return; \}/.test(src));
ok('터치: 요청 타임아웃 = rpc·pushRequest 전부 withTimeout 경유 · busy 감시자(45s) 가 1초 루프에서 돈다 · 버튼/행에 user-select none (iOS 길게누름 선택 차단)', /await withTimeout\(d\.rpc\(name, args\)\)/.test(src) && (src.match(/withTimeout\(AlpexaSync\.pushRequest\(/g) || []).length === 2 && /function busyWatchdog\(\)\{ if\(S\.busy&&S\.busySince&&Date\.now\(\)-S\.busySince>45000\)/.test(src) && /setInterval\(function\(\)\{ busyWatchdog\(\);/.test(src) && /\[data-act\], \.tabs, \.row, \.arow, \.srow, \.prow, \.chips[^}]*user-select: none/.test(src) && /input, textarea \{ -webkit-user-select: text; user-select: text; \}/.test(src));
ok('스크롤바 숨김(페이지): 홈은 html 이 스크롤 주체 → html/body 에도 scrollbar-width none + ::-webkit-scrollbar display none (2026-10-28 사장님 "모바일 스크롤바 안 보이게")', /html, body \{ scrollbar-width: none; -ms-overflow-style: none; \}/.test(src) && /html::-webkit-scrollbar, body::-webkit-scrollbar \{ display: none; width: 0; height: 0; \}/.test(src));
ok('스크롤바 숨김: .scroll/.sheet/.plist 에 scrollbar-width none + ::-webkit-scrollbar display none (스크롤은 유지)', /\.scroll, \.sheet, \.sheet \.plist, \.app \{ scrollbar-width: none;/.test(src) && /\.scroll::-webkit-scrollbar, \.sheet::-webkit-scrollbar, \.sheet \.plist::-webkit-scrollbar, \.app::-webkit-scrollbar \{ display: none;/.test(src));
// 탭 반응 (2026-09-24 사장님 "클릭이 잘 안돼" → 1·2·3 + 작은 것 2개): 토스트가 탭을 먹지 않음 · 누르는 순간 반응 · 44px 터치 영역 · 튕김 차단 · 탭 전환 강제 레이아웃 제거
ok('탭반응 소스: 토스트 pointer-events none (주문 뒤 2초간 아래 버튼을 먹던 결함)', /\.toast \{[^}]*pointer-events: none/.test(src));
ok('탭반응 소스: 누르는 순간 반응 — 버튼류 :active scale(.97) · 행류 :active 배경 · 뗄 때만 150ms 이하 전환', /:active \{ transform: scale\(\.97\); transition: none; \}/.test(src) && /\.arow:active, \.srow:active, \.prow:active, \.row:active, \.mine:active \{ background: var\(--surface\); \}/.test(src) && /transition: transform \.12s ease-out/.test(src));
ok('탭반응 소스: 작은 버튼 44px 터치 영역 = ::after 확장 (보이는 크기 그대로) · .lots overflow hidden 제거(확장이 잘리지 않게)', /::after \{ content: ''; position: absolute;/.test(src) && !/\.lots \{[^}]*overflow: hidden/.test(src) && /\.sseg\.hseg \{[^}]*padding: 18px 22px 10px;[^}]*margin-bottom: -10px/.test(src));
ok('탭반응 소스: 스크롤 끝 튕김 차단 (html·body none · 시트/목록 contain)', /html, body \{[^}]*overscroll-behavior: none/.test(src) && /\.sheet, \.sheet \.plist \{ overscroll-behavior: contain; \}/.test(src));
ok('탭반응 소스: 탭 전환 스크롤 리셋 = morph 전에 window 로 (DOM 교체 뒤 scrollTop 쓰기 = 강제 레이아웃 58ms 제거)', /if\(!S\.keepScroll&&\(window\.scrollY\|\|0\)!==0\) window\.scrollTo\(0,0\);[\s\S]{0,400}morph\(app, tpl\);/.test(src) && !/sc\.scrollTop=0/.test(src));
ok('탭반응 소스: 첫 방문 예열 = 보이지 않고(visibility hidden) 눌리지 않는(pointer-events none) 사본 1회 · 2프레임 뒤 제거', /w\.setAttribute\('data-prewarm','1'\)/.test(src) && /visibility:hidden;pointer-events:none;contain:strict/.test(src) && /requestAnimationFrame\(function\(\)\{ requestAnimationFrame\(function\(\)\{ w\.remove\(\); \}\); \}\)/.test(src));
ok('푸터: 탭 히트 영역이 화면 바닥까지 (.tab 이 safe-area 패딩을 품음 · .tabs 하단 패딩 0) · 글자는 안전영역 위 ≥6px', /\.tabs \{[^}]*padding: 0 6px;/.test(src) && /\.tab \{[^}]*padding: 7px 0 max\(10px, calc\(env\(safe-area-inset-bottom, 0px\) - 6px\)\)/.test(src));
ok('터치: 모든 [data-act] 요소에 cursor:pointer (iOS 문서 위임 클릭 조건) + touch-action manipulation', /\[data-act\], \[data-act\] \* \{ cursor: pointer; \}/.test(src) && /\[data-act\] \{[^}]*touch-action: manipulation/.test(src));
// iOS 탭 (2026-09-29 사장님 "Crypto 는 잘 되는데 FX 는 클릭이 안 돼"): `.btn { cursor: default }` 가 [data-act] 의 pointer 를
// 같은 강도로 덮어써 SELL/BUY 가격(1-Click OFF)이 iOS 에서 click 을 못 만들었다. Crypto(React)는 onClick 요소마다 빈 onclick 을
// 직접 달아(iOS 버그 우회) CSS 와 무관하게 클릭된다 → 같은 방식 + cursor 되돌리는 규칙 금지.
{ const css = (src.match(/<style[^>]*>([\s\S]*?)<\/style>/g) || []).join('\n');
  const undo = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => /cursor\s*:\s*(default|auto|text|not-allowed)/.test(m[2])).map((m) => m[1].trim());
  ok('iOS 탭 소스: cursor 를 default/auto 로 되돌리는 CSS 규칙 0 (있으면 그 버튼은 iOS 에서 안 눌림)', undo.length === 0, undo.join(' | '));
  ok('iOS 탭 소스: 렌더마다 [data-act] 전부에 빈 onclick (React 와 같은 iOS 클릭 우회)', /morph\(app, tpl\);[\s\S]{0,300}querySelectorAll\('\[data-act\]'\)[\s\S]{0,120}\.onclick=/.test(src)); }
ok('M2 소스: half = max(0.1, spr+mk)*pip/2 (fx_close v_half 미러)', /Math\.max\(0\.1,\s*spr\+mk\)\*fxPip\(sym\)\/2/.test(src));
ok('M2 소스: 비FX half = mid*max(floorBps[cls], spr)/10000/2 (fx_close v_half else-branch 미러) · 계약/클래스 = fx_specs 런타임', /mid\*\(Math\.max\(SPREAD_BPS\[cls\]\|\|0, spr\)\/10000\)\/2/.test(src) && /from\('fx_specs'\)\.select\('symbol,cls,contract'\)/.test(src) && /SPREAD_BPS=\{CRYPTO:10,STOCK:8,INDEX:6\}/.test(src));
ok('M2 소스: pip 락스텝 (JPY .01 · XAU .01 · XAG .001 · else .0001)', /JPY\$\/\.test\(sym\)\?0\.01:sym==='XAUUSD'\?0\.01:sym==='XAGUSD'\?0\.001:0\.0001/.test(src));
ok('M4 소스: localStorage 에 잔고·포지션 저장 없음 (UI 설정 rh.theme/rh.oneClick/rh.oneClickAck/rh.mask/rh.homeSeg/rh.chartMode 만 — chartMode = 라인/캔들, 2026-10-25)', (src.match(/LS\.set\('rh\.[a-zA-Z]+'/g) || []).every(x => /rh\.(theme|oneClick|oneClickAck|mask|homeSeg|chartMode)'/.test(x)) && !/localStorage\.setItem\(['"]alpexa\.(balances|fxLive|positions)/.test(src));
ok('세션: trading.html 과 같은 로그인 게이트 + 세션 가드 (login.html 로 회귀)', /localStorage\.getItem\("alpexa\.me"\)/.test(src) && /rhToLogin\("\?expired=1"\)/.test(src) && /alpexa-sync\.js/.test(src));
// 로그인 복귀: 모든 login.html 이동 전에 폐쇄 허용목록 토큰 fx-rh 를 sessionStorage 에 둔다 (URL 로 목적지 선택 불가 — login.html 계약 유지)
ok('복귀 토큰: rhToLogin 이 alpexa.dest2=fx-rh 를 심고 ../login.html 로만 이동', /sessionStorage\.setItem\("alpexa\.dest2","fx-rh"\)/.test(src) && /location\.replace\("login\.html"\+/.test(src) && (src.match(/location\.replace\([^)]*login\.html/g) || []).length === 1);
{ const login = fs.readFileSync(path.join(REPO, 'login.html'), 'utf8');
  ok('login.html: fx-rh 토큰 → fx-app.html · 모바일 FX 기본 착지 = fx-app.html (고정 문자열, URL 파라미터 아님)', /dest2==='fx-rh'\)\s*return\s*'fx-app\.html'/.test(login) && /return mobile\?'fx-app\.html':'webtrade\.html'/.test(login)); }

// ── (B) 헤드리스 행위 ──
function findChromium() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  try { for (const d of fs.readdirSync(base).filter(x => /chromium/.test(x))) for (const c of ['chrome-linux/chrome', 'chrome-linux/headless_shell']) { const f = path.join(base, d, c); if (fs.existsSync(f)) return f; } } catch (_) {}
  return null;
}
let chromium = null; try { chromium = require(path.join(REPO, 'node_modules', 'playwright-core')).chromium; } catch (_) {}
const exe = findChromium();
if (!chromium || !exe) { console.log('⏭️  SKIP trading-rh headless (no playwright/chromium)'); console.log(fail ? `\n🔴 trading-rh FAIL — ${fail}건` : '\n🟢 trading-rh — 소스 핀 초록 (헤드리스 생략)'); process.exit(fail ? 1 : 0); }

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript' };
function serve(port) { return new Promise(res => { const s = http.createServer((req, rq) => { let p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(REPO, p);
  if (!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { rq.writeHead(404); rq.end('nf'); return; }
  rq.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'text/plain' }); rq.end(fs.readFileSync(fp)); }); s.listen(port, () => res(s)); }); }

// 스텁 데이터 — 화면 숫자를 여기서 재계산해 대조한다
const FEED = { EURUSD: { mid: 1.15979, spr: 0.6 }, GBPUSD: { mid: 1.35216, spr: 0.8 }, USDJPY: { mid: 146.812, spr: 1.0 }, XAUUSD: { mid: 4348.90, spr: 30 }, AUDUSD: { mid: 0.66341, spr: 0.8 }, USDCHF: { mid: 0.79602, spr: 0.8 }, USDCAD: { mid: 1.38115, spr: 1.0 }, NZDUSD: { mid: 0.59873, spr: 1.0 }, EURGBP: { mid: 0.85768, spr: 1.0 }, EURJPY: { mid: 170.258, spr: 1.6 }, GBPJPY: { mid: 198.511, spr: 2.0 }, XAGUSD: { mid: 52.398, spr: 30 }, SPACEX: { mid: 155.11, spr: 0 }, BTCUSD: { mid: 116980, spr: 1.4 } };
const PAMM = { ok: true, cust: 'C-1', funds: [
  { fund_acct: 'FX-850261', name: 'Alpha', perf_fee_pct: 20, min_join: 100, status: 'active', nav: 2.2329, ret: 1.2329, unpriced: 0, is_manager: false, mine: { units: 100, basis: 100, value: 223.29, pnl: 123.29 } },
  { fund_acct: 'FX-900001', name: 'Beta', perf_fee_pct: 15, min_join: 250, status: 'active', nav: 1.01, ret: 0.01, unpriced: 0, is_manager: false, mine: null } ] };
// fx_specs (class + contract truth, read at runtime like webtrade) — SPACEX is a STOCK held on the same FX account
const SPECS = [{ symbol: 'SPACEX', cls: 'STOCK', contract: 1 }, { symbol: 'BTCUSD', cls: 'CRYPTO', contract: 1 }, { symbol: 'EURUSD', cls: 'FX', contract: 100000 }, { symbol: 'USDJPY', cls: 'FX', contract: 100000 }, { symbol: 'XAUUSD', cls: 'FX', contract: 100 }];
const CLS = Object.fromEntries(SPECS.map(x => [x.symbol, x.cls]));
const MARKS = { EURUSD: 0.2 };
const CASH = 12341.10;
const POS = [
  { local_id: 'P1', symbol: 'EURUSD', side: 'BUY', size: 0.10, open_price: 1.15712, pnl: 0, status: 'open', meta: { sl: 1.152, tp: 1.165, swap: -0.42 } },
  { local_id: 'P2', symbol: 'USDJPY', side: 'SELL', size: 0.20, open_price: 147.100, pnl: 0, status: 'open', meta: {} },
  { local_id: 'P3', symbol: 'SPACEX', side: 'BUY', size: 2.00, open_price: 150.00, pnl: 0, status: 'open', meta: {} },   // 2026-09-17 결함: FX 계약 10만으로 곱해 $1,022,000 로 보였다
];
const stubFn = `() => {
  const FEED = ${JSON.stringify(FEED)}, MARKS = ${JSON.stringify(MARKS)}, CASH = ${CASH}, POS = ${JSON.stringify(POS)}, SPECS = ${JSON.stringify(SPECS)}, PAMM = ${JSON.stringify(PAMM)};
  window.__rpcCalls = 0;
  const q = (t) => { const o = { _t: t, select: () => o, eq: () => o, order: () => o, in: () => o, limit: () => o,
    then: (res) => res(o._data()), _data: () => {
      if (t === 'prices') return { data: Object.keys(FEED).map(s => ({ symbol: s, mid: FEED[s].mid, spr_pts: FEED[s].spr })) };
      if (t === 'pricing_marks') return { data: Object.keys(MARKS).map(s => ({ symbol: s, markup_pts: MARKS[s] })) };
      if (t === 'accounts') return { data: [{ balance: CASH }] };
      if (t === 'positions') return { data: POS };
      if (t === 'fx_specs') return { data: SPECS };
      if (t === 'fx_pending') return { data: [{ local_id: 'O1', symbol: 'EURUSD', side: 'BUY', size: 0.1, otype: 'LIMIT', trigger: 1.155, sl: 0, tp: 0, status: 'pending', created_at: new Date().toISOString() }] };
      if (t === 'settlements') return { data: [{ local_id: 'H1', ticket: 'FX-1', symbol: 'GBPUSD', stake: 0.2, pnl: -44, detail: 'BUY 0.20 @ 1.35410 → 1.35190 SL', created_at: new Date().toISOString() }] };
      if (t === 'requests') { if (o._ins && o._ins.type === 'withdraw' && o._ins.amount > CASH) return { error: { message: 'Amount plus pending withdrawals ($0) exceeds your withdrawable balance (max $' + CASH + ')' } };   // guard_withdraw_request 트리거
        return { data: [{ local_id: 'D0', type: 'deposit', amount: 500, status: 'approved', network: 'bank', created_at: new Date(Date.now() - 86400e3).toISOString() }] }; }
      return { data: [] }; } };
    o.insert = o.update = o.upsert = o.delete = (row) => { window.__writeCalls = (window.__writeCalls||0) + 1; window.__writeLog = (window.__writeLog||[]).concat([{ t, row }]); o._ins = row; return o; };
    return o; };
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'auth-1' } } } }), signOut: async (o) => { try { sessionStorage.setItem('__signOut', JSON.stringify(o || {})); } catch (e) {} return {}; },
      updateUser: async (a) => { window.__pwLog = (window.__pwLog || []).concat([a]); return { data: {}, error: null }; } },
    rpc: async (name, args) => { window.__rpcLog = window.__rpcLog || []; window.__rpcLog.push({ name, args });
      if (name === 'pamm_investor_report') { window.__pammCalls = (window.__pammCalls||0) + 1; return { data: PAMM, error: null }; }
      await new Promise(r => setTimeout(r, 60));   // real network latency → double-tap window
      if (name === 'fx_open' && args.p_symbol === 'USDCHF') return new Promise(() => {});   // 응답 없이 매달리는 요청 (폰 네트워크) — busy 잠금 해제 검증용
      if (name === 'fx_open') return { data: args.p_symbol === 'GBPUSD' ? { ok: false, error: 'insufficient margin', code: 'MARGIN', required: 1234.5, free: 100 } : { ok: true, open: args.p_requested_price, local_id: args.p_local_id }, error: null };
      if (name === 'fx_close') return { data: { ok: true, close: 1.15975, pnl: 26.3 }, error: null };
      if (name === 'fx_close_partial') return { data: { ok: true, close: 1.15975, pnl: 12.34, closed: args.p_size, remaining: +(0.10 - args.p_size).toFixed(2) }, error: null };
      if (name === 'fx_modify' || name === 'fx_modify_pending' || name === 'fx_place_pending' || name === 'fx_cancel_pending') return { data: { ok: true }, error: null };
      if (name === 'pamm_join') return { data: { ok: true, units: 111.97, nav: 2.2329 }, error: null };
      if (name === 'pamm_leave') return { data: { ok: true, gross: 223.29, fee: 0, net: 223.29, nav: 2.2329 }, error: null };
      if (name === 'app_transfer') return { data: args.p_amount > CASH ? { ok: false, error: 'insufficient balance', balance: CASH } : { ok: true, ref: args.p_ref }, error: null };
      window.__rpcCalls++; return { data: { ok: false, error: 'unexpected rpc ' + name }, error: null }; },
    functions: { invoke: async () => ({ error: { message: 'stub' } }) },
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c; },
    from: q }) };
  localStorage.setItem('alpexa.me', JSON.stringify({ custId: 'C-1', name: 'Test User', email: 'boss@x.com', accts: { fx: 'FX-850261', crypto: 'CR-1', sports: 'SP-1' } }));
  sessionStorage.setItem('alpexa.sessChecked', '1');
  localStorage.removeItem('rh.oneClick'); localStorage.removeItem('rh.oneClickAck'); localStorage.removeItem('rh.mask'); localStorage.removeItem('rh.theme');
}`;

// 기대값 재계산 (앱과 독립 구현 — 같은 규칙, 다른 코드)
const pip = (s) => /JPY$/.test(s) ? 0.01 : s === 'XAUUSD' ? 0.01 : s === 'XAGUSD' ? 0.001 : 0.0001;
const contract = (s) => { const r = SPECS.find(x => x.symbol === s); return r ? r.contract : s === 'XAGUSD' ? 5000 : 100000; };
const BPS = { CRYPTO: 10, STOCK: 8, INDEX: 6 };   // fx_close.sql non-FX floor (bps)
const half = (s) => (CLS[s] || 'FX') === 'FX' ? Math.max(0.1, FEED[s].spr + (MARKS[s] || 0)) * pip(s) / 2 : FEED[s].mid * Math.max(BPS[CLS[s]], FEED[s].spr) / 10000 / 2;
const bid = (s) => FEED[s].mid - half(s), ask = (s) => FEED[s].mid + half(s);
const closePx = (s, side) => side === 'BUY' ? bid(s) : ask(s);
const pnl = (p) => { const s = p.symbol; const dist = (closePx(s, p.side) - p.open_price) * (p.side === 'BUY' ? 1 : -1); let q = dist * contract(s) * p.size; if ((CLS[s] || 'FX') !== 'FX') return q; const quote = s.slice(3); if (quote !== 'USD') q = q / FEED['USD' + quote].mid; return q; };
const floating = POS.reduce((a, p) => a + pnl(p), 0);
const equity = CASH + floating;
const fmt = (v) => (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

(async () => {
  const server = await serve(0), PORT = server.address().port;
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
  console.log('trading-rh — 1단계 읽기 전용 행위 게이트');
  const page = await browser.newPage({ viewport: { width: 430, height: 900 } });
  await page.route('**/vendor/supabase.min.js*', (r) => r.abort());
  await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
  const candReq = [], tdReq = [];
  await page.route('**/api.twelvedata.com/**', (r) => { tdReq.push(r.request().url()); const vals = []; for (let i = 0; i < 40; i++) vals.push({ datetime: new Date(Date.now() - (40 - i) * 3600e3).toISOString().slice(0, 19).replace('T', ' '), open: '150.1', high: '156', low: '149', close: String(150 + i * 0.1), volume: '1000' }); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ values: vals, status: 'ok' }) }); });
  await page.route('**/functions/v1/fx-prices*', (r) => { const u = new URL(r.request().url()); candReq.push({ tf: u.searchParams.get('tf'), n: u.searchParams.get('n') }); const n = +u.searchParams.get('n') || 200; const rows = []; const base = 1.157; for (let i = 0; i < Math.min(n, 60); i++) rows.push({ t: Date.now() - (60 - i) * 3600e3, o: base + i * 0.00002, h: base + 0.001, l: base - 0.001, c: base + i * 0.00003, v: 1 }); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, candles: rows }) }); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(new Function('return ' + stubFn)());
  await page.goto(`http://localhost:${PORT}/fx-app.html`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__rh && window.__rh.ready, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);
  ok('M6 로드 무에러', errs.length === 0, errs.join(' | '));
  await page.waitForTimeout(1400);
  ok('첫 방문 예열: 1.2초 뒤 한 번 그리고 즉시 제거 (사본 남지 않음 · #app 하나)', (await page.locator('[data-prewarm]').count()) === 0 && (await page.locator('#app').count()) === 1 && (await page.locator('#chart').count()) === 0);
  ok('M6 홈: FX 그룹 10행 (금·은은 Metals 칩으로)', (await page.locator('.row').count()) === 10);
  { const tb = await page.locator('.tab[data-act="tab:trade"]').boundingBox(); const vh = await page.evaluate(() => innerHeight);
    ok('푸터 런타임: .tab 히트 영역 바닥 = 뷰포트 바닥 (' + Math.round(tb.y + tb.height) + '/' + vh + ') · 높이 ≥ 44px', tb && Math.abs((tb.y + tb.height) - vh) <= 1 && tb.height >= 44, JSON.stringify(tb)); }
  // 2026-10-29 사장님 지시: 홈 부제 = "이름 · 숫자" (pips/spread 단위 없음) · 한 줄 고정(nowrap·ellipsis) · 이름 칸 min-width:0.
  //   375px 에서 전 행이 [심볼 1줄 + 부제 1줄] 로 같은 높이. 주문 화면 "Spread 0.9 pips" 는 그대로. … 로 끝나는 행은 실패가 아니라 보고.
  await page.addStyleTag({ content: ".row .btn, .row .btn * { font-family: 'Liberation Sans', 'DejaVu Sans', sans-serif !important; letter-spacing: calc((23px - 1em) * 0.08); }" }); await page.waitForTimeout(150);
  for (const w of [375, 360, 393]) {
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(250);
    const r = await page.evaluate(() => { const subs = [...document.querySelectorAll('.row[data-sym] .sub')]; const out = { n: subs.length, unit: [], multi: [], heights: new Set(), dots: [], css: '', nmMin: '' };
      subs.forEach(s => { const sym = s.closest('.row').dataset.sym, t = s.textContent; if (/pips|spread/i.test(t)) out.unit.push(sym + ':' + t);
        const lh = parseFloat(getComputedStyle(s).lineHeight) || parseFloat(getComputedStyle(s).fontSize) * 1.3; if (s.getBoundingClientRect().height > lh * 1.5) out.multi.push(sym);
        out.heights.add(Math.round(s.closest('.nm').getBoundingClientRect().height)); if (s.scrollWidth > s.clientWidth + 0.5) out.dots.push(sym + ' "' + t + '"'); });
      const cs = subs[0] ? getComputedStyle(subs[0]) : {}; out.css = [cs.whiteSpace, cs.overflow, cs.textOverflow].join('/'); out.nmMin = subs[0] ? getComputedStyle(subs[0].closest('.nm')).minWidth : '';
      out.heights = [...out.heights]; return out; });
    if (w === 375) {
      ok('홈 부제 단위 없음 (pips·spread 0) — "이름 · 숫자"', r.n > 0 && r.unit.length === 0, r.unit.join(','));
      ok('홈 부제 CSS: nowrap/hidden/ellipsis · 이름 칸 min-width 0', r.css === 'nowrap/hidden/ellipsis' && r.nmMin === '0px', r.css + ' ' + r.nmMin);
    }
    ok('부제 한 줄 · 전 행 같은 높이 (' + w + 'px)', r.multi.length === 0 && r.heights.length === 1, JSON.stringify({ multi: r.multi, heights: r.heights }));
    console.log('     (' + w + 'px) … 로 끝나는 부제: ' + (r.dots.length ? r.dots.join(' · ') : '없음'));
  }
  { const k = await page.evaluate(() => { const S = window.__rh, t0 = S.tab, s0 = S.sym; S.tab = 'trade'; S.sym = 'EURUSD'; render(true);
      const row = [...document.querySelectorAll('.kv .r')].find(r => /Spread/.test(r.textContent)); const v = row ? row.querySelector('.v').textContent : null; S.tab = t0; S.sym = s0; render(true); return v; });
    ok('주문 화면 "Spread" 는 단위 그대로 (… pips)', /pips$/.test(k || ''), String(k)); }
  // 2026-10-28 사장님 A안: 가격 OFF 23px · ON 22px. 칸보다 긴 종목(USDMXN 등)만 그 줄 가격을 줄여 맞춤 — 가격이 칸을 넘치면 🔴.
  { const r = await page.evaluate(async () => { const S = window.__rh, was = S.oneClick, out = {};
      for (const on of [false, true]) { S.oneClick = on; render(true); await new Promise(r => setTimeout(r, 120)); render(true); await new Promise(r => setTimeout(r, 120));
        const btns = [...document.querySelectorAll('.row[data-sym] .btn')]; const over = []; let eur = 0;
        btns.forEach(b => { const rg = document.createRange(); rg.selectNodeContents(b); const tw = rg.getBoundingClientRect().width, cw = b.clientWidth; if (tw > cw + 0.5) over.push(b.closest('.row').dataset.sym + ':' + Math.round(tw - cw)); if (b.closest('.row').dataset.sym === 'EURUSD') eur = parseFloat(getComputedStyle(b).fontSize); });
        out[on ? 'on' : 'off'] = { n: btns.length, over, eur }; }
      S.oneClick = was; render(true); return out; });
    ok('가격 크기 A안: OFF EURUSD 23px · ON 22px', r.off.eur === 23 && r.on.eur === 22, JSON.stringify(r));
    ok('가격이 칸을 안 넘침 (OFF·ON, 375px · 넓은 서체) — 긴 종목은 그 줄만 줄여 맞춤', r.off.n > 0 && r.off.over.length === 0 && r.on.over.length === 0, JSON.stringify(r));
    // 줄이기 경로를 실제로 태움: 기본 크기를 34px 로 강제 → 전 행이 넘침 → fit 이 각 칸을 줄여 0 넘침이어야 (줄인 글자 ≥ 14px)
    const st = await page.evaluate(async () => { const S = window.__rh, was = S.oneClick; S.oneClick = false; const tag = document.createElement('style'); tag.textContent = '#app.app:not(.oc-on) .row .btn { font-size: 34px; }';   /* !important 면 줄인 인라인 크기까지 눌러 버려 검사가 무의미 */ document.head.appendChild(tag);
      render(true); for (let k = 0; k < 4; k++) { await new Promise(r => setTimeout(r, 120)); render(true); }
      const res = [...document.querySelectorAll('.row[data-sym] .btn')].map(b => { const rg = document.createRange(); rg.selectNodeContents(b); return { over: rg.getBoundingClientRect().width - b.clientWidth, inl: b.style.fontSize }; });
      tag.remove(); S.oneClick = was; render(true); return { n: res.length, over: res.filter(x => x.over > 0.5).length, shrunk: res.filter(x => x.inl).length, minPx: Math.min(...res.filter(x => x.inl).map(x => parseFloat(x.inl))) }; });
    ok('줄이기 경로: 기본 34px 강제 → 넘치는 칸 0 · 줄인 칸 > 0 · 최소 14px 이상', st.n > 0 && st.over === 0 && st.shrunk > 0 && st.minPx >= 14, JSON.stringify(st)); }
  await page.setViewportSize({ width: 430, height: 900 }); await page.waitForTimeout(150);
  // 월드클락 스킨 (2026-10-25 사장님 "버튼 클릭이 잘 안되는 버그 만들지 말고"): 떠 있는 알약·선택 캡슐은 ::before 그림 — 실제 손가락 지점이 탭을 맞는지 히트테스트.
  //   각 탭의 아이콘·글자·좌우 끝·바닥 1px 위, 그리고 홈 SELL/BUY 칸 한가운데 → elementFromPoint 가 그 요소(또는 자식)여야 한다.
  { const miss = await page.evaluate(() => { const out = [];
      document.querySelectorAll('.tabs .tab').forEach((t) => { const r = t.getBoundingClientRect();
        [[r.left + r.width / 2, r.top + 20], [r.left + r.width / 2, r.top + 40], [r.left + 3, r.top + r.height / 2], [r.right - 3, r.top + r.height / 2], [r.left + r.width / 2, r.bottom - 1]]
          .forEach(([x, y]) => { const e = document.elementFromPoint(x, y); if (!(e && t.contains(e))) out.push(t.getAttribute('data-act') + '@' + Math.round(x) + ',' + Math.round(y) + '→' + (e ? e.className || e.tagName : 'null')); }); });
      document.querySelectorAll('.row[data-sym="EURUSD"] .btn').forEach((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!(e && b.contains(e))) out.push(b.getAttribute('data-act') + '→' + (e ? e.className : 'null')); });
      return out; });
    ok('스킨 히트테스트: 탭 4개 × 5지점 + 홈 SELL/BUY 칸 — 장식(알약·캡슐)이 손가락을 가로채지 않음', miss.length === 0, miss.join(' | ')); }
  { const keep = await page.evaluate(() => { window.__probe = document.querySelector('.tab[data-act="tab:trade"]'); window.__probeRow = document.querySelector('.row[data-sym="EURUSD"] .btn.buy'); return !!window.__probe; });
    await page.waitForTimeout(2300);   // 1초 재도색 2회 이상 지나감
    const alive = await page.evaluate(() => window.__probe.isConnected && window.__probeRow.isConnected && document.contains(window.__probe));
    ok('터치: 1초 재도색 뒤에도 눌린 요소가 같은 노드로 살아 있음 (morph — 탭 증발 0)', keep && alive);
    // 터치 시뮬레이션: touchstart 중 배경 render 보류 → touchend 350ms 뒤 반영
    const deferred = await page.evaluate(async () => { const t = new Event('touchstart', { bubbles: true }); document.body.dispatchEvent(t); window.__rh.toast = null; window.__rh.cash = 999.5; render(); const before = document.querySelector('.stat .v').textContent; document.body.dispatchEvent(new Event('touchend', { bubbles: true })); await new Promise(r => setTimeout(r, 450)); const after = document.querySelector('.stat .v').textContent; window.__rh.cash = 12341.10; render(true); return { before, after }; });
    ok('터치: 손가락 닿은 동안 배경 렌더 보류 → 뗀 뒤 반영 (' + deferred.before + ' → ' + deferred.after + ')', !/999\.50/.test(deferred.before) && /999\.50/.test(deferred.after), JSON.stringify(deferred)); }
  { const ios = await page.evaluate(() => { const els = [...document.querySelectorAll('#app [data-act]')];
      const noClick = els.filter((e) => typeof e.onclick !== 'function').map((e) => e.getAttribute('data-act')).slice(0, 5);
      const noPtr = els.filter((e) => getComputedStyle(e).cursor !== 'pointer').map((e) => e.getAttribute('data-act')).slice(0, 5);
      const btn = document.querySelector('.row .btn.buy');
      return { n: els.length, oneClick: window.__rh.oneClick, noClick, noPtr, btnCursor: btn && getComputedStyle(btn).cursor, btnClick: btn && typeof btn.onclick }; });
    ok('iOS 탭 런타임 (1-Click OFF): 탭 대상 ' + ios.n + '개 전부 onclick 보유 · cursor pointer — SELL/BUY 가격 포함 (' + ios.btnCursor + ' / ' + ios.btnClick + ')',
      ios.oneClick === false && ios.n > 20 && !ios.noClick.length && !ios.noPtr.length && ios.btnCursor === 'pointer' && ios.btnClick === 'function', JSON.stringify(ios)); }
  ok('홈: 상품군 칩 = 피드 있는 그룹만 (FX · Metals · Crypto · Stocks — Indices 는 피드 없어 숨김)', (await page.locator('.hseg span').count()) === 4 && (await page.locator('.hseg span[data-act="hseg:Indices"]').count()) === 0);
  // M2 lockstep
  const eurSell = await page.locator('.row[data-sym="EURUSD"] .btn.sell').innerText();
  const eurBuy = await page.locator('.row[data-sym="EURUSD"] .btn.buy').innerText();
  ok('M2 EURUSD SELL = mid − half (spr 0.6 + markup 0.2 → half 0.4pip)', eurSell.replace(/\s/g, '') === bid('EURUSD').toFixed(5), eurSell + ' vs ' + bid('EURUSD').toFixed(5));
  ok('M2 EURUSD BUY = mid + half', eurBuy.replace(/\s/g, '') === ask('EURUSD').toFixed(5), eurBuy);
  const jpySell = await page.locator('.row[data-sym="USDJPY"] .btn.sell').innerText();
  ok('M2 USDJPY (pip .01 · 3자리) SELL 락스텝', jpySell.replace(/\s/g, '') === bid('USDJPY').toFixed(3), jpySell);
  await page.locator('.hseg span[data-act="hseg:Metals"]').click(); await page.waitForTimeout(150);
  ok('홈 Metals 칩 → 2행 (XAUUSD · XAGUSD)', (await page.locator('.row').count()) === 2);
  const xauBuy = await page.locator('.row[data-sym="XAUUSD"] .btn.buy').innerText();
  ok('M2 XAUUSD (pip .01 · 2자리 · spr 30pts=0.30) BUY 락스텝', xauBuy.replace(/\s/g, '') === ask('XAUUSD').toFixed(2), xauBuy);
  await page.locator('.hseg span[data-act="hseg:Stocks"]').click(); await page.waitForTimeout(150);
  const stRows = await page.locator('.row').count(), spx = await page.locator('.row[data-sym="SPACEX"] .btn.buy').innerText().catch(() => '');
  ok('홈 Stocks 칩 → 피드 있는 종목만 (SPACEX 1행) · 가격 2자리 · half = 8bps', stRows === 1 && spx.replace(/\s/g, '') === (155.11 * (1 + 0.0008 / 2)).toFixed(2), 'rows=' + stRows + ' ' + spx);
  await page.locator('.hseg span[data-act="hseg:Crypto"]').click(); await page.waitForTimeout(150);
  ok('홈 Crypto 칩 → BTCUSD 1행 (피드 있음) · 1자리 · half = max(10bps, 1.4bps)', (await page.locator('.row').count()) === 1 && (await page.locator('.row[data-sym="BTCUSD"] .btn.buy').innerText()).replace(/\s/g, '') === (116980 * (1 + 0.001 / 2)).toFixed(1));
  await page.locator('.hseg span[data-act="hseg:FX"]').click(); await page.waitForTimeout(150);
  // M3 equity
  const heroTxt = (await page.locator('.hero .big').innerText()).replace(/\s/g, '');
  ok('M3 Equity = cash + Σ플로팅 (' + fmt(equity) + ')', heroTxt === fmt(equity).replace('−', '−'), heroTxt + ' vs ' + fmt(equity));
  const balTxt = (await page.locator('.stat').nth(0).innerText()).replace(/\s/g, '');
  ok('M3 Balance 카드 = 서버 cash', balTxt.indexOf(fmt(CASH)) >= 0, balTxt);
  { const boxes = await page.locator('.stat').evaluateAll(els => els.map(e => e.getBoundingClientRect())); const host = await page.locator('.stats').boundingBox();
    ok('홈 3칸 카드가 가로 전체를 균등 분할 (첫 칸 왼쪽 = 컨테이너 왼쪽 · 마지막 칸 오른쪽 = 컨테이너 오른쪽 ±1px)', boxes.length === 3 && Math.abs(boxes[0].x - host.x) < 1 && Math.abs((boxes[2].x + boxes[2].width) - (host.x + host.width)) < 1, JSON.stringify([host, boxes.map(b => [Math.round(b.x), Math.round(b.width)])]));
    const offPx = await page.locator('.row[data-sym="EURUSD"] .btn.sell').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    ok('1-Click OFF 시세 글자 23px (2026-10-28 사장님 "시세 더 키워" A안 — 21→23, 칸 220px)', offPx === 23, String(offPx)); }
  // M5 one-click OFF → no boxes; toggle → ack sheet → ON → boxes; tapping → toast, no rpc
  ok('M5 OFF: 상자 없음 (app.oc-on 미적용)', !(await page.locator('.app.oc-on').count()));
  await page.locator('.oc').click(); await page.waitForTimeout(100);
  ok('M5 ⚡ 첫 탭 → 동의 시트', (await page.locator('.sheet .cta').count()) === 1);
  await page.locator('.sheet .cta').click(); await page.waitForTimeout(100);
  ok('M5 동의 → ON: 상자 적용', (await page.locator('.app.oc-on').count()) === 1);
  await page.locator('.row[data-sym="EURUSD"] .btn.buy').click(); await page.waitForTimeout(350);
  const t1 = await page.locator('.toast').innerText().catch(() => '');
  const log1 = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_open'));
  ok('M5 ON 상자 탭 → fx_open 1회: EURUSD BUY 0.10 · 표시가 = ask · 허용편차 3핍 · local_id R-…', log1.length === 1 && log1[0].args.p_symbol === 'EURUSD' && log1[0].args.p_side === 'BUY' && Math.abs(log1[0].args.p_size - 0.10) < 1e-9 && Math.abs(log1[0].args.p_requested_price - ask('EURUSD')) < 1e-9 && Math.abs(log1[0].args.p_max_slippage - 0.0003) < 1e-9 && /^R-/.test(log1[0].args.p_local_id), JSON.stringify(log1[0] && log1[0].args));
  ok('M5 ON 체결 토스트 = 서버 open 가격 (Bought 0.10 EURUSD @ ' + ask('EURUSD').toFixed(5) + ')', t1.indexOf('Bought 0.10 EURUSD @ ' + ask('EURUSD').toFixed(5)) >= 0, t1);
  ok('M5 ON 체결 후 서버 재조회 (positions 다시 pull)', (await page.evaluate(() => window.__rh.positions.length)) === 3);
  await page.locator('.oc').click(); await page.waitForTimeout(100);
  ok('M5 ⚡ 다시 탭 → OFF (상자 사라짐)', !(await page.locator('.app.oc-on').count()));
  await page.locator('.row[data-sym="GBPUSD"] .btn.sell').click(); await page.waitForTimeout(200);
  ok('M5 OFF 가격 탭 → 주문 없이 트레이드 화면으로 (GBPUSD)', (await page.evaluate(() => window.__rh.tab + ':' + window.__rh.sym)) === 'trade:GBPUSD' && (await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_open').length)) === 1);
  await page.locator('.tab[data-act="tab:home"]').click(); await page.waitForTimeout(200);
  ok('M4 localStorage: rh.* 에 돈 없음 · 1-Click 설정만 저장', await page.evaluate(() => localStorage.getItem('rh.oneClick') !== null && !Object.keys(localStorage).some(k => /bal|pos|equity|cash|order|pnl/i.test(k))));
  await page.evaluate(() => act('pick:EURUSD')); await page.waitForTimeout(120);   // back to EURUSD for the trade-screen checks
  // 홈 스테퍼 = 1-Click ON 일 때만 (2026-09-22 "2번 실행") — OFF 는 Trade 화면에서 수량을 정하므로 홈에 컨트롤 없음, 열 제목은 유지
  ok('1-Click OFF: 홈 랏 스테퍼 없음 · SELL/BUY 열 제목 유지', (await page.locator('.hd .lots').count()) === 0 && (await page.locator('.hd .cols').count()) === 1);
  await page.evaluate(() => act('toggleOneClick')); await page.waitForTimeout(120);
  ok('1-Click ON: 홈 랏 스테퍼 나타남', (await page.locator('.hd .lots').count()) === 1 && (await page.locator('.app.oc-on').count()) === 1);
  // stepper: tap = +0.01 · press-and-hold = accelerates
  await page.locator('.hd .lots b[data-act="lots:+"]').click(); await page.waitForTimeout(80);
  ok('스테퍼 탭 1회 = +0.01 (0.10 → 0.11)', Math.abs((await page.evaluate(() => window.__rh.lots)) - 0.11) < 1e-9);
  { const bb = await page.locator('.hd .lots b[data-act="lots:+"]').boundingBox(); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.waitForTimeout(1400); await page.mouse.up(); await page.waitForTimeout(120); }
  const heldLots = await page.evaluate(() => window.__rh.lots);
  ok('스테퍼 길게 누르기 1.4s → 가속 (0.11 → ≥ 0.40, 실측 ' + heldLots.toFixed(2) + ')', heldLots >= 0.40, String(heldLots));
  ok('스테퍼 표시 = 상태 (길게 누른 뒤 화면 값 일치)', (await page.locator('.hd .lots span').innerText()).replace(/\s/g, '').indexOf(heldLots.toFixed(2)) === 0);
  await page.evaluate(() => act('toggleOneClick')); await page.waitForTimeout(120);   // back to OFF for the confirm-sheet checks below
  ok('1-Click 다시 OFF → 홈 스테퍼 사라짐', (await page.locator('.hd .lots').count()) === 0);
  // Activity
  await page.locator('.tab[data-act="tab:activity"]').click(); await page.waitForTimeout(400);
  ok('M6 Activity: 포지션 3행 (서버 positions — FX 2 + STOCK 1)', (await page.locator('.arow.px').count()) === 3);
  ok('포지션 수 = Activity 탭 배지 (홈 P&L 줄엔 없음)', (await page.locator('.tab[data-act="tab:activity"] .bdg').innerText()) === '3' && !/position/.test(await page.locator('.hero').innerText().catch(() => '')));
  const p3 = await page.locator('.arow.px').nth(2).innerText();
  ok('클래스: SPACEX(STOCK) 플로팅 = (mid−8bps/2 − open)×contract 1×2.00 (' + fmt(pnl(POS[2])) + ') — FX 10만 계약 아님', p3.indexOf(pnl(POS[2]).toFixed(2)) >= 0 && !/\d{3},\d{3}/.test(p3), p3.replace(/\n/g, ' '));
  ok('클래스: SPACEX 행에 Stock 태그 · 가격 2자리', /stock/i.test(p3) && /155\.\d{2}\s*now/.test(p3), p3.replace(/\n/g, ' '));
  const p1 = await page.locator('.arow.px').nth(0).innerText();
  ok('M3 포지션 행 플로팅 = pnlUSD(open→청산가) (' + fmt(pnl(POS[0])).replace('$', '+$') + ')', p1.indexOf(pnl(POS[0]).toFixed(2)) >= 0, p1.replace(/\n/g, ' '));
  ok('스왑 표시 (positions.meta.swap)', /Swap\s*−\$0\.42/.test(p1), p1.replace(/\n/g, ' '));
  await page.evaluate(() => { const x = document.querySelectorAll('.arow .x')[0]; x.click(); x.click(); });   // double-tap
  await page.waitForTimeout(350);
  const closes = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_close'));
  ok('✕ 더블탭 → fx_close 정확히 1회 (busy 잠금) · p_local_id = P1', closes.length === 1 && closes[0].args.p_local_id === 'P1', JSON.stringify(closes.map(c => c.args)));
  ok('✕ 청산 토스트 = 서버 pnl (Closed EURUSD · +$26.30)', /Closed EURUSD · \+\$26\.30/.test(await page.locator('.toast').innerText().catch(() => '')));
  await page.locator('.seg span[data-act="act:orders"]').click(); await page.waitForTimeout(200);
  await page.locator('.arow').first().click(); await page.waitForTimeout(150);
  const ordSheet = await page.locator('.sheet').innerText().catch(() => '');
  ok('Orders 행 탭 → 대기주문 시트 (SL/TP 는 여기서) · Modify price 없음', /Pending order/.test(ordSheet) && /Stop loss/.test(ordSheet) && /Take profit/.test(ordSheet) && /Set stop loss/.test(ordSheet) && !/Modify price/.test(ordSheet));
  await page.locator('.sheet .cta').click(); await page.waitForTimeout(150);
  ok('대기주문 SL/TP 시트: 트리거 기준 기본값 (BUY 1.15500 → SL 1.14700 · TP 1.16020)', /Stop loss \/ take profit/.test(await page.locator('.sheet .sttl').innerText()) && /1\.14700/.test(await page.locator('.sheet').innerText()) && /1\.16020/.test(await page.locator('.sheet').innerText()));
  await page.locator('.sheet .lots b[data-act="msl:+"]').click(); await page.waitForTimeout(80);
  await page.locator('.sheet .cta').click(); await page.waitForTimeout(350);
  const mp = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_modify_pending'));
  ok('Save → fx_modify_pending(O1, sl 1.14710, tp 1.16020) 1회 — 새 SQL 경로', mp.length === 1 && mp[0].args.p_local_id === 'O1' && Math.abs(mp[0].args.p_sl - 1.1471) < 1e-9 && Math.abs(mp[0].args.p_tp - 1.1602) < 1e-9, JSON.stringify(mp.map(c => c.args)));
  await page.locator('.arow').first().click(); await page.waitForTimeout(150);
  await page.locator('.sheet .acts div[data-act^="cancelord:"]').click(); await page.waitForTimeout(350);
  const cp = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_cancel_pending'));
  ok('Cancel order → fx_cancel_pending(O1) 1회', cp.length === 1 && cp[0].args.p_local_id === 'O1', JSON.stringify(cp.map(c => c.args)));
  await page.locator('.seg span[data-act="act:history"]').click(); await page.waitForTimeout(200);
  ok('M6 History: settlements 행 (GBPUSD −$44.00 · SL hit)', /GBPUSD/.test(await page.locator('.act').innerText()) && /SL hit/.test(await page.locator('.act').innerText()));
  // Trade screen
  await page.locator('.tab[data-act="tab:trade"]').click(); await page.waitForTimeout(500);
  ok('M6 Trade: 차트 SVG 렌더 (스텁 봉)', (await page.locator('#chart svg').count()) === 1);
  ok('Trade: B/A 줄 없음 (주문 버튼이 매도/매수가) · 버튼 = bid/ask 락스텝', (await page.locator('.det .quote').count()) === 0 && (await page.locator('.foot .btn.sell').innerText()).replace(/\s/g, '').indexOf(bid('EURUSD').toFixed(5)) >= 0 && (await page.locator('.foot .btn.buy').innerText()).replace(/\s/g, '').indexOf(ask('EURUSD').toFixed(5)) >= 0);
  await page.locator('.foot .btn.buy').click(); await page.waitForTimeout(150);
  const cf = await page.locator('.sheet').innerText().catch(() => '');
  ok('OFF 주문 버튼 → 확인 시트 (Confirm order · Price now · ±3 pips · Margin)', /Confirm order/.test(cf) && /Price now/.test(cf) && /3 pips/.test(cf) && /Margin/.test(cf) && (await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_open').length)) === 1, cf.replace(/\n/g, ' ').slice(0, 160));
  await page.evaluate(() => { const c = document.querySelector('.sheet .cta'); c.click(); c.click(); });   // double-tap confirm
  await page.waitForTimeout(350);
  const op2 = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_open'));
  ok('확인 더블탭 → fx_open 1회 추가 (총 2) · SL/TP 접힘이면 fx_modify 0', op2.length === 2 && op2[1].args.p_side === 'BUY' && op2[1].args.p_symbol === 'EURUSD' && (await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_modify').length)) === 0, JSON.stringify(op2[1] && op2[1].args));
  await page.locator('.fold[data-act="sltp"]').click(); await page.waitForTimeout(120);
  await page.locator('.foot .btn.sell').click(); await page.waitForTimeout(150);
  const cf2 = await page.locator('.sheet').innerText().catch(() => '');
  ok('SL/TP 펼친 채 SELL → 확인 시트에 SELL 방향 기본값 (SL 위 1.16779 · TP 아래 1.15459)', /Stop loss/.test(cf2) && /1\.16779/.test(cf2) && /1\.15459/.test(cf2), cf2.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('.sheet .cta').click(); await page.waitForTimeout(400);
  const md = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_modify')), op3 = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_open'));
  ok('SELL 체결 후 fx_modify(같은 local_id, sl 1.16779, tp 1.15459) 1회', md.length === 1 && op3.length === 3 && md[0].args.p_local_id === op3[2].args.p_local_id && Math.abs(md[0].args.p_sl - 1.16779) < 1e-9 && Math.abs(md[0].args.p_tp - 1.15459) < 1e-9, JSON.stringify(md.map(c => c.args)));
  // server rejection path (GBPUSD stub = insufficient margin)
  await page.locator('.det .nm[data-act="sheet:pair"]').click(); await page.waitForTimeout(150);
  await page.locator('#pq').fill('GBPUSD'); await page.waitForTimeout(120); await page.locator('.plist .prow').first().click(); await page.waitForTimeout(200);
  await page.locator('.foot .btn.buy').click(); await page.waitForTimeout(150); await page.locator('.sheet .cta').click(); await page.waitForTimeout(350);
  ok('서버 거절 → 문구 그대로 (Insufficient margin — needs $1,234.50, free $100.00) · 포지션 수 불변', /Insufficient margin — needs \$1,234\.50, free \$100\.00/.test(await page.locator('.toast').innerText().catch(() => '')) && (await page.evaluate(() => window.__rh.positions.length)) === 3);
  ok('거절 시 시트 닫힘·busy 해제', (await page.locator('.sheet').count()) === 0 && (await page.evaluate(() => window.__rh.busy)) === null);
  // 응답 없는 요청 (2026-09-22 "클릭이 잘 안돼"): 타임아웃이 없으면 busy 가 영구히 남아 시트/버튼이 전부 죽는다 → 타임아웃 후 잠금 해제 + 안내
  await page.evaluate(() => { window.__rh.rpcTimeout = 300; });
  await page.locator('.det .nm[data-act="sheet:pair"]').click(); await page.waitForTimeout(150);
  await page.locator('#pq').fill('USDCHF'); await page.waitForTimeout(120); await page.locator('.plist .prow').first().click(); await page.waitForTimeout(200);
  await page.locator('.foot .btn.buy').click(); await page.waitForTimeout(150); await page.locator('.sheet .cta').click(); await page.waitForTimeout(120);
  ok('매달린 요청 중: busy 잠금 (open) · 시트 열기 차단', (await page.evaluate(() => window.__rh.busy)) === 'open' && (await page.evaluate(() => { act('sheet:pair'); return window.__rh.sheet; })) !== 'pair');
  await page.waitForTimeout(600);
  ok('타임아웃(300ms) → busy 해제 · 토스트 "check your connection" · 포지션 수 불변 (돈 이동 0)', (await page.evaluate(() => window.__rh.busy)) === null && /check your connection/.test(await page.locator('.toast').innerText().catch(() => '')) && (await page.evaluate(() => window.__rh.positions.length)) === 3, await page.locator('.toast').innerText().catch(() => ''));
  await page.evaluate(() => { window.__rh.rpcTimeout = 0; window.__rh.sheet = null; render(true); });
  ok('해제 후 시트 다시 열림 (버튼 부활)', await page.evaluate(() => { act('sheet:pair'); const o = window.__rh.sheet === 'pair'; act('sheet:'); return o; }));
  await page.locator('.det .nm[data-act="sheet:pair"]').click(); await page.waitForTimeout(150);
  await page.locator('#pq').fill('GBPUSD'); await page.waitForTimeout(120); await page.locator('.plist .prow').first().click(); await page.waitForTimeout(200);
  // pending: SELL LIMIT → side-aware default trigger (above market) → fx_place_pending, sl/tp null
  await page.locator('.otype span[data-act="otype:LIMIT"]').click(); await page.waitForTimeout(120);
  await page.locator('.foot .btn.sell').click(); await page.waitForTimeout(150);
  const pcf = await page.locator('.sheet').innerText().catch(() => '');
  ok('Limit SELL → 확인 시트 (Confirm limit order · 트리거 = ask+8핍 = ' + (ask('GBPUSD') + 0.0008).toFixed(5) + ' · SL/TP 안내)', /Confirm limit order/.test(pcf) && pcf.indexOf((ask('GBPUSD') + 0.0008).toFixed(5)) >= 0 && /Activity/.test(pcf), pcf.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('.sheet .cta').click(); await page.waitForTimeout(350);
  const pp = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_place_pending'));
  ok('→ fx_place_pending(GBPUSD SELL LIMIT 0.10 @ trigger, sl null, tp null) 1회', pp.length === 1 && pp[0].args.p_symbol === 'GBPUSD' && pp[0].args.p_side === 'SELL' && pp[0].args.p_otype === 'LIMIT' && Math.abs(pp[0].args.p_trigger - (ask('GBPUSD') + 0.0008)) < 1e-9 && pp[0].args.p_sl === null && pp[0].args.p_tp === null, JSON.stringify(pp.map(c => c.args)));
  await page.locator('.otype span[data-act="otype:MARKET"]').click(); await page.waitForTimeout(100);
  await page.locator('.det .nm[data-act="sheet:pair"]').click(); await page.waitForTimeout(150);
  await page.locator('#pq').fill('EURUSD'); await page.waitForTimeout(120); await page.locator('.plist .prow').first().click(); await page.waitForTimeout(200);
  { const mineTxt = await page.locator('.det .mine').innerText().catch(() => '');
    ok('Trade: 내 포지션 한 줄 (Buy 0.10 lot · +$' + pnl(POS[0]).toFixed(2) + ') → 탭하면 포지션 시트', /Buy\s+0\.10 lot/.test(mineTxt) && mineTxt.indexOf(pnl(POS[0]).toFixed(2)) >= 0, mineTxt);
    await page.locator('.det .mine').click(); await page.waitForTimeout(150);
    ok('Trade: 포지션 한 줄 탭 → Position 시트', /Position/.test(await page.locator('.sheet .sttl').innerText().catch(() => '')));
    const ps = await page.locator('.sheet').innerText().catch(() => '');
    ok('Position 시트: Edit SL/TP · Close part · Close position', /Edit stop loss/.test(ps) && /Close part/.test(ps) && /Close position/.test(ps), ps.replace(/\n/g, ' ').slice(0, 200));
    // ── M8 부분청산 (2026-09-22) ──
    await page.locator('.sheet .acts div[data-act^="sheet:pclose:"]').click(); await page.waitForTimeout(150);
    const pcs = await page.locator('.sheet').innerText().catch(() => '');
    ok('M8 부분청산 시트: 기본 = 절반 0.05 of 0.10 · 잔여 0.05 안내 · 슬라이스 예상 P&L = 포지션 P&L 절반 (' + (pnl(POS[0]) / 2).toFixed(2) + ')', /Close part/.test(pcs) && /0\.05/.test(pcs) && /of 0\.10/.test(pcs) && pcs.indexOf((pnl(POS[0]) / 2).toFixed(2)) >= 0, pcs.replace(/\n/g, ' ').slice(0, 220));
    await page.locator('.sheet .lots b[data-act="pvol:+"]').click(); await page.waitForTimeout(80);
    ok('M8 스테퍼 + → 0.06', Math.abs((await page.evaluate(() => window.__rh.pVol)) - 0.06) < 1e-9);
    for (let i = 0; i < 8; i++) { await page.locator('.sheet .lots b[data-act="pvol:+"]').click(); await page.waitForTimeout(30); }
    ok('M8 스테퍼 상한 = vol − 0.01 (0.09 에서 멈춤 — 전량은 Close position 으로)', Math.abs((await page.evaluate(() => window.__rh.pVol)) - 0.09) < 1e-9, String(await page.evaluate(() => window.__rh.pVol)));
    await page.locator('.sheet .chips span[data-act="pvolset:0.5"]').click(); await page.waitForTimeout(80);
    ok('M8 50% 칩 → 0.05', Math.abs((await page.evaluate(() => window.__rh.pVol)) - 0.05) < 1e-9);
    await page.locator('.sheet .lots b[data-act="pvol:+"]').click(); await page.waitForTimeout(80);   // 0.06
    await page.evaluate(() => { const c = document.querySelector('.sheet .cta'); c.click(); c.click(); }); await page.waitForTimeout(400);   // double-tap
    const pcl = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_close_partial'));
    ok('M8 확인 더블탭 → fx_close_partial 정확히 1회 {P1 · p_size 0.06 · p_ref R-…} · 시트 닫힘', pcl.length === 1 && pcl[0].args.p_local_id === 'P1' && Math.abs(pcl[0].args.p_size - 0.06) < 1e-9 && /^R-/.test(pcl[0].args.p_ref) && (await page.locator('.sheet').count()) === 0, JSON.stringify(pcl.map(c => c.args)));
    ok('M8 토스트 = 서버 응답 (Closed 0.06 EURUSD · +$12.34 · 0.04 left)', /Closed 0\.06 EURUSD · \+\$12\.34 · 0\.04 left/.test(await page.locator('.toast').innerText().catch(() => '')), await page.locator('.toast').innerText().catch(() => ''));
    ok('M8 fx_close 는 호출되지 않음 (부분청산이 전량청산 경로를 타지 않음)', (await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_close').length)) === 1);
    await page.locator('.det .mine').click(); await page.waitForTimeout(150);
    await page.locator('.sheet .cta').click(); await page.waitForTimeout(150);
    ok('포지션 SL/TP 시트: 기존값 시드 (SL 1.15200 · TP 1.16500)', /1\.15200/.test(await page.locator('.sheet').innerText()) && /1\.16500/.test(await page.locator('.sheet').innerText()));
    await page.locator('.sheet .cta').click(); await page.waitForTimeout(350);
    const fm = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_modify'));
    ok('Save → fx_modify(P1, 1.152, 1.165) — 열린 포지션 경로', fm.some(c => c.args.p_local_id === 'P1' && Math.abs(c.args.p_sl - 1.152) < 1e-9 && Math.abs(c.args.p_tp - 1.165) < 1e-9), JSON.stringify(fm.map(c => c.args)));
    await page.locator('.det .mine').click(); await page.waitForTimeout(150);
    await page.locator('.sheet .acts div[data-act^="close:"]').click(); await page.waitForTimeout(350);
    ok('Close position → fx_close(P1) (총 2회: ✕ 1 + 시트 1)', (await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'fx_close' && x.args.p_local_id === 'P1').length)) === 2); }
  ok('Market 주문: SL/TP 접힘 폴드 있음', (await page.locator('.fold[data-act="sltp"]').count()) === 1);
  { const bb = await page.locator('.foot .lotrow .lots span').first().boundingBox(); const sm = await page.locator('.foot .lotrow .lots small').first().evaluate(el => getComputedStyle(el).display);
    ok('Trade 볼륨 스테퍼 "0.10 lot" 한 줄 (small inline · 한 줄 높이 < 40px, 두 줄이면 50px+)', sm === 'inline' && bb && bb.height < 40, 'display=' + sm + ' h=' + (bb && bb.height));
    const pxBig = await page.locator('.det .px big').first().evaluate(el => getComputedStyle(el).fontSize === getComputedStyle(el.parentElement).fontSize);
    ok('Trade 헤더 시세: 소수점 자릿수 크기 통일 (big = 부모와 같은 font-size)', pxBig); }
  // 2026-10-29 사장님 승인: 주문 화면 Sell·Buy 고정 (크립토 Trade 처럼 탭바 바로 위). 작은 폰(375×667)·손절/익절 펼침에서도
  //   맨 위·맨 아래 둘 다 Sell·Buy 가 화면 안 · 탭바와 겹치지 않음 · 두 버튼과 탭 4개 모두 실제 손가락 지점이 그 요소를 맞음.
  { const vp0 = page.viewportSize(); await page.setViewportSize({ width: 375, height: 667 }); await page.waitForTimeout(200);
    const was = await page.evaluate(() => { const S = window.__rh, w = S.sltp; if (!S.sltp) act('sltp'); render(true); return w; }); await page.waitForTimeout(250);
    const pin = async (where) => page.evaluate((where) => { if (where === 'bottom') scrollTo(0, document.body.scrollHeight); else scrollTo(0, 0);
      const half = document.querySelector('.det .foot .half'), tabs = document.querySelector('.tabs'); if (!half || !tabs) return { err: 'missing' };
      const hr = half.getBoundingClientRect(), tr = tabs.getBoundingClientRect(), btns = [...half.querySelectorAll('.btn')];
      const hit = (el) => { const r = el.getBoundingClientRect(); return [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 8, r.top + 8], [r.right - 8, r.bottom - 8]].every(([x, y]) => { const e = document.elementFromPoint(x, y); return e && el.contains(e); }); };
      const bb = btns.map((b) => b.getBoundingClientRect());
      return { fixed: getComputedStyle(half).position, inView: bb.every((r) => r.top >= 0 && r.bottom <= innerHeight), aboveTabs: bb.every((r) => r.bottom <= tr.top + 4), btnHit: btns.map(hit), tabHit: [...document.querySelectorAll('.tab')].map(hit) }; }, where);
    for (const where of ['top', 'bottom']) { const r = await pin(where);
      ok('Sell·Buy 고정 (375×667 · 손절/익절 펼침 · ' + (where === 'top' ? '맨 위' : '맨 아래') + '): 화면 안 · 탭바 위 · 버튼 2개·탭 4개 히트', r.fixed === 'fixed' && r.inView && r.aboveTabs && r.btnHit.length === 2 && r.btnHit.every(Boolean) && r.tabHit.length === 4 && r.tabHit.every(Boolean), JSON.stringify(r)); }
    const last = await page.evaluate(() => { scrollTo(0, document.body.scrollHeight); const rows = [...document.querySelectorAll('.det .foot .lotrow')]; const lr = rows[rows.length - 1].getBoundingClientRect(), hr = document.querySelector('.det .foot .half').getBoundingClientRect(); return { lastBottom: Math.round(lr.bottom), barTop: Math.round(hr.top) }; });
    ok('끝까지 내리면 마지막 칸(Take profit)이 고정 버튼에 안 가림', last.lastBottom <= last.barTop, JSON.stringify(last));
    const tst = await page.evaluate(async () => { toast('Bought 0.10 EURUSD @ 1.11440'); await new Promise((r) => setTimeout(r, 80)); const t = document.querySelector('.toast'), h = document.querySelector('.det .foot .half'); if (!t || !h) return { err: 'missing' };
      const out = { toastBottom: Math.round(t.getBoundingClientRect().bottom), barTop: Math.round(h.getBoundingClientRect().top) }; window.__rh.toast = null; render(true); return out; });
    ok('주문 화면 토스트는 고정 버튼 줄 위에 뜸 (체결 토스트가 Sell·Buy 를 덮지 않음)', tst.toastBottom <= tst.barTop, JSON.stringify(tst));
    const line = await page.evaluate(() => getComputedStyle(document.querySelector('.det .foot .half')).borderTopWidth);
    ok('고정 버튼 줄 위 가는 선 없음 (2026-10-29 사장님 "가는 선은 제거해")', line === '0px', line);
    await page.evaluate((w) => { const S = window.__rh; if (S.sltp !== w) act('sltp'); render(true); scrollTo(0, 0); }, was);
    await page.setViewportSize(vp0); await page.waitForTimeout(200); }
  await page.locator('.otype span[data-act="otype:LIMIT"]').click(); await page.waitForTimeout(150);
  ok('Limit 주문: SL/TP 없음 (폴드·행 0) — Activity 에서 설정', (await page.locator('.fold[data-act="sltp"]').count()) === 0 && (await page.locator('.lotrow:has-text("Stop loss")').count()) === 0 && (await page.locator('.lotrow:has-text("Limit price")').count()) === 1);
  await page.locator('.otype span[data-act="otype:MARKET"]').click(); await page.waitForTimeout(100);
  // chart timeframes: 6칸 (1m 5m 1h 4h 1D 1W) 전부 실봉
  ok('차트 TF: 6칸 전부 활성 (.na 0) — 1m 5m 1h 4h 1D 1W', (await page.locator('.ranges span').count()) === 6 && (await page.locator('.ranges span.na').count()) === 0);
  // 캔들 차트 (2026-10-25 사장님 시안 승인 "진행해"): 기본 = 캔들 · 라인/캔들 전환 · O·H·L·C 줄 · 스크럽은 칸 단위 · 전환 버튼 누르는 지점이 버튼을 맞음
  { const cs = await page.evaluate(() => { const svg = document.querySelector('#chart svg'); return { mode: svg && svg.getAttribute('data-mode'), n: svg ? svg.querySelectorAll('rect').length : 0, ohlc: !!document.querySelector('.det .ohlc'), on: (document.querySelector('.cmode span.on') || {}).getAttribute && document.querySelector('.cmode span.on').getAttribute('data-act') }; });
    ok('캔들: 기본 모드 = 캔들 (svg data-mode=candle · 봉 60개 · O·H·L·C 줄 · 전환 버튼 candle 선택)', cs.mode === 'candle' && cs.n === 60 && cs.ohlc && cs.on === 'cmode:candle', JSON.stringify(cs));
    const hit = await page.evaluate(() => [...document.querySelectorAll('.cmode span')].map((b) => { const r = b.getBoundingClientRect(); return [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 3, r.top + 3], [r.right - 3, r.bottom - 3]].every(([x, y]) => { const e = document.elementFromPoint(x, y); return e && b.contains(e); }); }));
    ok('캔들: 라인/캔들 전환 버튼 2개 × 3지점 히트 (차트 스크럽 영역 밖)', hit.length === 2 && hit.every(Boolean), JSON.stringify(hit));
    await page.locator('.cmode span[data-act="cmode:line"]').click(); await page.waitForTimeout(150);
    const ln = await page.evaluate(() => ({ mode: document.querySelector('#chart svg').getAttribute('data-mode'), path: document.querySelectorAll('#chart svg path').length, ohlc: !!document.querySelector('.det .ohlc'), ls: localStorage.getItem('rh.chartMode') }));
    ok('캔들: 라인 탭 → 라인 차트(path) · O·H·L·C 줄 숨김 · 설정 기억(rh.chartMode=line, UI 설정만)', ln.mode === null && ln.path === 1 && !ln.ohlc && ln.ls === 'line', JSON.stringify(ln));
    await page.locator('.cmode span[data-act="cmode:candle"]').click(); await page.waitForTimeout(150);
    const sc = await page.evaluate(() => { const svg = document.querySelector('#chart svg'); const r = svg.getBoundingClientRect(); scrubAt(r.right - 1); const last = window.__rh.scrub; scrubAt(r.left + 1); const first = window.__rh.scrub; window.__rh.scrub = null; return { mode: svg.getAttribute('data-mode'), last, first }; });
    ok('캔들: 다시 캔들 · 스크럽 칸 단위 (오른쪽 끝 = 59번 봉 · 왼쪽 끝 = 0번 봉)', sc.mode === 'candle' && sc.last === 59 && sc.first === 0, JSON.stringify(sc));
    // 2026-10-28 사장님 "시세는 움직이는데 차트가 안 움직인다" — 마지막 봉 = 실시간 mid (MT5 처럼 현재 봉이 틱마다 자람).
    //   ±2% 밖이면(피드·봉 출처 어긋남) 합치지 않음 — 가짜로 늘린 봉 금지. 라인 차트 끝점도 같은 값.
    const lv = await page.evaluate(() => { const S = window.__rh, sym = S.sym, rows = (S.candles[sym + '|' + S.tf] || {}).rows || []; if (!rows.length) return { err: 'no rows' };
      const lastC = +rows[rows.length - 1].c, f = S.feed[sym], save = Object.assign({}, f), C = () => { const b = [...document.querySelectorAll('.det .ohlc b')]; return b.length === 4 ? b[3].textContent : null; };
      const m1 = +(lastC * 1.0012).toFixed(5); S.feed[sym] = Object.assign({}, f, { mid: m1, ts: Date.now() }); render(true); const c1 = C();
      S.cmode = null; const m2 = +(lastC * 1.05).toFixed(5); S.feed[sym] = Object.assign({}, f, { mid: m2, ts: Date.now() }); render(true); const c2 = C();
      S.feed[sym] = save; render(true); return { c1, want1: fmtPx(m1, sym), c2, want2: fmtPx(lastC, sym) }; });
    ok('실시간: 마지막 봉 종가(C) = 실시간 가격 — 시세가 움직이면 차트도 움직임', lv.c1 && lv.c1 === lv.want1, JSON.stringify(lv));
    ok('실시간: 봉과 2% 넘게 어긋난 시세는 합치지 않음 (가짜 봉 늘리기 금지)', lv.c2 && lv.c2 === lv.want2, JSON.stringify(lv));
    // 2026-10-30 사장님 "모바일 fx 챠트에 이거 넣어줘봐" — 점선 끝 오른쪽 현재가 태그 (터미널 Legend 2 와 같은 문법).
    //   값 = 마지막 봉 종가(실시간 mid) · 점선과 같은 높이 · 차트 오른쪽 끝 · 마지막 봉을 가리지 않음 · 색 = 마지막 봉 방향 · 라인 차트도 같음.
    const tagChk = () => page.evaluate(() => { const t = document.querySelector('#chart .pxtag'), svg = document.querySelector('#chart svg'); if (!t || !svg) return { err: 'no tag' };
      const a = t.getBoundingClientRect(), s = svg.getBoundingClientRect(), b = [...document.querySelectorAll('.det .ohlc b')];
      const dash = [...svg.querySelectorAll('line[stroke-dasharray="2 4"]')].pop(), ly = dash ? s.top + (+dash.getAttribute('y1')) / 200 * s.height : null;
      const rects = [...svg.querySelectorAll('rect')], lr = rects.length ? rects[rects.length - 1].getBoundingClientRect() : null;
      const k = (window.__rh.candles[window.__rh.sym + '|' + window.__rh.tf] || {}).rows || [];
      return { txt: t.textContent, C: b.length === 4 ? b[3].textContent : null, up: t.classList.contains('up'), right: Math.round(s.right - a.right), dy: ly == null ? null : Math.round(Math.abs((a.top + a.height / 2) - ly)),
        clear: lr ? Math.round(a.left - lr.right) : null, mode: svg.getAttribute('data-mode') }; });
    const tg = await tagChk();
    ok('현재가 태그(캔들): 값 = 마지막 봉 종가 C · 점선 높이(±1px) · 차트 오른쪽 끝 · 마지막 봉 안 가림', tg.txt && tg.txt === tg.C && tg.dy <= 1 && Math.abs(tg.right) <= 1 && tg.clear >= 0, JSON.stringify(tg));
    if (process.env.SHOT_DIR) await page.locator('.det').screenshot({ path: path.join(process.env.SHOT_DIR, 'fx-pxtag-candle.png'), clip: undefined }).catch(() => {});
    // 2026-10-30 사장님 "박스가 겹쳐서 보여" (폰 실화면) — 고정 자리(≈55px)가 태그(≈57px)보다 좁았다. 자리 = 실측 → 좁은 폰·넓은 글꼴·긴 가격에서도 안 겹침.
    { const vp0 = page.viewportSize(); const res = [];
      for (const w of [320, 360, 393]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(250); await page.evaluate(() => render(true)); await page.waitForTimeout(100); const r = await tagChk(); res.push(w + ':' + r.clear); }
      await page.addStyleTag({ content: '#chart .pxtag{ font-family: "DejaVu Sans Mono", monospace !important; font-size: 13px !important; }' }); await page.evaluate(() => render(true)); await page.waitForTimeout(100);
      const wide = await tagChk(); res.push('wide-font:' + wide.clear);
      ok('현재가 박스: 320·360·393px · 넓은 글꼴에서도 마지막 봉과 안 겹침 (간격 ≥ 0)', res.every((x) => +x.split(':')[1] >= 0), res.join(' '));
      await page.evaluate(() => { const st = [...document.querySelectorAll('style')].pop(); if (st && /pxtag/.test(st.textContent)) st.remove(); render(true); });
      await page.setViewportSize(vp0); await page.waitForTimeout(200); }
    await page.locator('.cmode span[data-act="cmode:line"]').click(); await page.waitForTimeout(150);
    const tl = await tagChk();
    ok('현재가 태그(라인): 같은 태그 · 끝점 높이 · 오른쪽 끝', tl.txt && tl.mode === null && tl.dy <= 1 && Math.abs(tl.right) <= 1, JSON.stringify(tl));
    if (process.env.SHOT_DIR) await page.locator('.det').screenshot({ path: path.join(process.env.SHOT_DIR, 'fx-pxtag-line.png') }).catch(() => {});
    await page.locator('.cmode span[data-act="cmode:candle"]').click(); await page.waitForTimeout(150); }
  candReq.length = 0; await page.locator('.ranges span[data-act="tf:H4"]').click(); await page.waitForTimeout(300);
  ok('4h 탭 → fx-prices ?tf=H4&n=200 실봉 요청 · 차트 렌더', candReq.some(q => q.tf === 'H4' && q.n === '200') && (await page.locator('#chart svg').count()) === 1 && (await page.locator('.ranges span.on').innerText()) === '4h', JSON.stringify(candReq));
  ok('ALL·30m 버튼 없음 (6칸으로 줄임 — 2026-10-25)', (await page.locator('.ranges span[data-act="tf:ALL"]').count()) === 0 && (await page.locator('.ranges span[data-act="tf:M30"]').count()) === 0);
  await page.locator('.ranges span[data-act="tf:H1"]').click(); await page.waitForTimeout(150);
  // stocks / indices: real bars from Twelve Data (SpaceX trades as SPCX) — never synthetic
  await page.evaluate(() => act('pick:SPACEX')); await page.waitForTimeout(500);
  ok('주식 차트: SPACEX → Twelve Data time_series (symbol=SPCX · interval=1h) 실봉 · SVG 렌더', tdReq.some(u => /symbol=SPCX/.test(u) && /interval=1h/.test(u)) && (await page.locator('#chart svg').count()) === 1, tdReq.join(' ').slice(0, 200));
  await page.evaluate(() => act('pick:EURUSD')); await page.waitForTimeout(200);
  // pair sheet: real search input filters across all groups
  await page.locator('.det .nm[data-act="sheet:pair"]').click(); await page.waitForTimeout(200);
  ok('페어 시트: 검색 input 존재 · 그룹 칩 = 피드 있는 4 + All', (await page.locator('#pq').count()) === 1 && (await page.locator('.sheet .sseg span').count()) === 5);
  ok('페어 시트: 높이 고정(.sheet.tall) — 종목 적은 그룹에서도 창 크기 불변', (await page.locator('.sheet.tall').count()) === 1 && /82dvh/.test(await page.locator('.sheet.tall').evaluate(el => [...document.styleSheets].flatMap(sh => { try { return [...sh.cssRules]; } catch (e) { return []; } }).filter(r => r.selectorText === '.sheet.tall').map(r => r.style.height).join(','))));
  ok('morph: 2번째 렌더 후에도 #app 존재 (루트 id 유지)', (await page.locator('#app').count()) === 1);
  await page.locator('#pq').fill('space'); await page.waitForTimeout(150);
  ok('검색 "space" → SPACEX 1행 (그룹 무관 전체 검색) · 입력 포커스 유지', (await page.locator('.plist .prow').count()) === 1 && /SPACEX/.test(await page.locator('.plist').innerText()) && (await page.evaluate(() => document.activeElement && document.activeElement.id === 'pq')));
  await page.locator('#pq').fill('yen'); await page.waitForTimeout(150);
  ok('검색 "yen" → 이름 매칭 (USDJPY · EURJPY · GBPJPY = 3행)', (await page.locator('.plist .prow').count()) === 3);
  await page.locator('.sheet .sttl .x').click(); await page.waitForTimeout(100);
  // Account + theme
  await page.locator('.tab[data-act="tab:account"]').click(); await page.waitForTimeout(200);
  ok('M6 Account: 계좌번호 표시', /FX-850261/.test(await page.locator('.acc').innerText()));
  ok('Account: Notifications 토글 없음 (동작 없는 스위치 제거 — 심플)', !/Notifications/.test(await page.locator('.acc').innerText()));
  await page.waitForTimeout(200);
  const accTxt = await page.locator('.acc').innerText();
  ok('PAMM: Account 에 Managed funds 행 + 내 평가액 $223.29 (pamm_investor_report 읽기)', /Managed funds/.test(accTxt) && /\$223\.29/.test(accTxt), accTxt.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('.srow[data-act="sheet:pamm"]').click(); await page.waitForTimeout(200);
  const pammTxt = await page.locator('.sheet').innerText().catch(() => '');
  ok('PAMM 시트: 펀드 2개 · Alpha 수익률 +123.29% · Invested $100.00 → now $223.29 · Beta Join', /Alpha/.test(pammTxt) && /\+123\.29%/.test(pammTxt) && /\$100\.00/.test(pammTxt) && /\$223\.29/.test(pammTxt) && /Beta/.test(pammTxt) && /Join/.test(pammTxt));
  await page.locator('.pf .r3 div.pri').first().click(); await page.waitForTimeout(150);
  const js = await page.locator('.sheet').innerText().catch(() => '');
  ok('PAMM Join(Beta) → 금액 시트: 기본 = 최소 $250.00 · FX balance 표시 · CTA Invest $250.00', /Join Beta/.test(js) && /\$250\.00/.test(js) && /FX balance/.test(js) && /Invest \$250\.00/.test(js), js.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('.sheet .chips span').nth(1).click(); await page.waitForTimeout(80);   // $500 chip (칩 = 250 · 500 · 1000)
  ok('PAMM 금액: 칩 $500 → 입력칸도 500 (2026-12-06 직접 입력)', (await page.locator('#pamtIn').inputValue()) === '500');
  // 2026-12-06 사장님 "+ 누르고 있어야 해 · 타입도 가능하게": 금액 직접 입력 — 키보드 유지(포커스) · 큰 금액 · 버튼이 제자리에서 바뀐다
  await page.locator('#pamtIn').fill('100'); await page.waitForTimeout(60);
  const lo = await page.evaluate(() => ({ foc: document.activeElement && document.activeElement.id, na: document.querySelector('.sheet .cta').classList.contains('na'), big: document.querySelector('.sheet .amt').firstChild.nodeValue, cta: document.querySelector('.sheet .cta').textContent }));
  ok('PAMM 금액 타이핑 $100 (최소 $250 미만) → 버튼 비활성 · 큰 금액 $100.00 · 입력칸 포커스 유지', lo.foc === 'pamtIn' && lo.na && lo.big === '$100.00' && lo.cta === 'Invest $100.00', JSON.stringify(lo));
  await page.locator('#pamtIn').fill('1234.5'); await page.waitForTimeout(60);
  const hi = await page.evaluate(() => ({ foc: document.activeElement && document.activeElement.id, na: document.querySelector('.sheet .cta').classList.contains('na'), cta: document.querySelector('.sheet .cta').textContent, on: document.querySelectorAll('.sheet .chips span.on').length }));
  ok('PAMM 금액 타이핑 $1,234.50 → 버튼 활성 "Invest $1,234.50" · 칩 선택 해제 · 포커스 유지', hi.foc === 'pamtIn' && !hi.na && hi.cta === 'Invest $1,234.50' && hi.on === 0, JSON.stringify(hi));
  await page.locator('.sheet .cta').click(); await page.waitForTimeout(350);
  const pj = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'pamm_join'));
  ok('Invest → pamm_join(ref pamm-FX-900001-…, fund FX-900001, usd 1234.5 = 입력한 금액) 1회', pj.length === 1 && /^pamm-FX-900001-\d+$/.test(pj[0].args.p_ref) && pj[0].args.p_fund === 'FX-900001' && pj[0].args.p_usd === 1234.5, JSON.stringify(pj.map(c => c.args)));
  await page.locator('.srow[data-act="sheet:pamm"]').click(); await page.waitForTimeout(250);
  await page.locator('.pf .r3 div.out').first().click(); await page.waitForTimeout(150);
  const rs = await page.locator('.sheet').innerText().catch(() => '');
  ok('PAMM Redeem(Alpha) → 시트 기본 = 전량 $223.29 · CTA Redeem all', /Redeem from Alpha/.test(rs) && /\$223\.29/.test(rs) && /Redeem all/.test(rs), rs.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('.sheet .cta').click(); await page.waitForTimeout(350);
  const pl = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'pamm_leave'));
  ok('Redeem all → pamm_leave(ref pamm-FX-850261-out-…, units null=전량) 1회', pl.length === 1 && /^pamm-FX-850261-out-\d+$/.test(pl[0].args.p_ref) && pl[0].args.p_units === null, JSON.stringify(pl.map(c => c.args)));
  // ── M7 입금·출금·이체 (2026-09-21 승인 "1 2 3 진행해") ──
  ok('M7 Account: Deposit/Withdraw = 앱 내 시트 2 (이체 버튼은 2026-12-05 화면 정리로 제거) · 옛 앱 링크 0', (await page.locator('.acc .acts div[data-act^="sheet:"]').count()) === 2 && (await page.locator('[data-act="go:trading.html"]').count()) === 0);
  const writesBefore = await page.evaluate(() => (window.__writeLog || []).length);
  // Deposit
  await page.locator('.acc .acts div[data-act="sheet:deposit"]').click(); await page.waitForTimeout(200);
  const dp = await page.locator('.sheet').innerText().catch(() => '');
  ok('M7 입금 시트: 방법 칩(Bank wire · USDT · Card) · 은행 안내 + 참조 ALPX-C-1 · 금액 입력', /Deposit/.test(dp) && /Bank wire/.test(dp) && /USDT/.test(dp) && /Card/.test(dp) && /ALPX-C-1/.test(dp) && (await page.locator('#amtIn').count()) === 1, dp.replace(/\n/g, ' ').slice(0, 220));
  await page.locator('.sheet .cta').click(); await page.waitForTimeout(120);
  ok('M7 입금: 금액 없이 제출 → 토스트 · 서버 쓰기 0', /amount/i.test(await page.locator('.toast').innerText().catch(() => '')) && (await page.evaluate(() => (window.__writeLog || []).length)) === writesBefore);
  await page.locator('#amtIn').fill('250'); await page.waitForTimeout(80);
  ok('M7 입금: 금액 입력 → CTA 에 금액 반영 (I\'ve sent $250.00)', /\$250\.00/.test(await page.locator('.sheet .cta').innerText()));
  await page.evaluate(() => { const c = document.querySelector('.sheet .cta'); c.click(); c.click(); }); await page.waitForTimeout(400);   // double-tap
  const wl1 = await page.evaluate(() => (window.__writeLog || []).slice());
  ok('M7 입금 제출(더블탭) → requests insert 정확히 1행 {type deposit · server FX · acct FX-850261 · 250 · bank · pending} · 잔고 불변 · 시트 닫힘', wl1.length === writesBefore + 1 && wl1[wl1.length - 1].t === 'requests' && (r => r.type === 'deposit' && r.server === 'FX' && r.acct_no === 'FX-850261' && r.amount === 250 && r.network === 'bank' && r.status === 'pending' && /^R-/.test(r.local_id))(wl1[wl1.length - 1].row) && (await page.evaluate(() => window.__rh.cash)) === CASH && (await page.locator('.sheet').count()) === 0, JSON.stringify(wl1.slice(-1)));
  ok('M7 입금 토스트 = pending approval', /pending approval/i.test(await page.locator('.toast').innerText().catch(() => '')));
  // Withdraw — wallet
  await page.locator('.acc .acts div[data-act="sheet:withdraw"]').click(); await page.waitForTimeout(200);
  const wd = await page.locator('.sheet').innerText().catch(() => '');
  ok('M7 출금 시트: 방법 칩(Bank · USDT wallet) · Available 표시 · 금액 입력', /Withdraw/.test(wd) && /Bank/.test(wd) && /wallet/i.test(wd) && /Available \$12,322\.91/i.test(wd) && (await page.locator('#amtIn').count()) === 1, wd.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('.sheet .chips span[data-act="wmethod:wallet"]').click(); await page.waitForTimeout(120);
  await page.locator('#amtIn').fill('100'); await page.locator('#wAddr').fill('0xnotanaddress'); await page.locator('.sheet .cta').click(); await page.waitForTimeout(150);
  ok('M7 출금: 잘못된 USDT 주소 → 토스트 · 서버 쓰기 0', /USDT/.test(await page.locator('.toast').innerText().catch(() => '')) && (await page.evaluate(() => (window.__writeLog || []).length)) === writesBefore + 1);
  await page.locator('#wAddr').fill('0x6B1c8941698Affc56757eF9Be1723Ec43F720966'); await page.locator('.sheet .cta').click(); await page.waitForTimeout(400);
  const wl2 = await page.evaluate(() => (window.__writeLog || []).slice(-1)[0]);
  ok('M7 출금(wallet) 제출 → requests insert {type withdraw · 100 · network wallet · address 0x…} · pending 토스트', wl2 && wl2.t === 'requests' && wl2.row.type === 'withdraw' && wl2.row.amount === 100 && wl2.row.network === 'wallet' && /^0x6B1c/.test(wl2.row.address) && /pending approval/i.test(await page.locator('.toast').innerText().catch(() => '')), JSON.stringify(wl2));
  // Withdraw — bank, over the withdrawable → server guard rejects → message shown, sheet stays
  await page.locator('.acc .acts div[data-act="sheet:withdraw"]').click(); await page.waitForTimeout(200);
  await page.locator('#wHolder').fill('Test User'); await page.locator('#wBank').fill('Nevada State Bank'); await page.locator('#wSwift').fill('ZFNBUS55'); await page.locator('#wIban').fill('984869966');
  await page.locator('#amtIn').fill('99999'); await page.locator('.sheet .cta').click(); await page.waitForTimeout(400);
  const wl3 = await page.evaluate(() => (window.__writeLog || []).slice(-1)[0]);
  ok('M7 출금(bank) 은행 4항목이 address 로 서버에 실림 · 초과 금액 = 서버 guard 거절 문구 그대로 · 시트 유지', wl3 && wl3.row.type === 'withdraw' && wl3.row.network === 'bank' && /Test User/.test(wl3.row.address) && /Nevada State Bank/.test(wl3.row.address) && /ZFNBUS55/.test(wl3.row.address) && /984869966/.test(wl3.row.address) && /exceeds your withdrawable/.test(await page.locator('.toast').innerText().catch(() => '')) && (await page.locator('.sheet').count()) === 1, JSON.stringify(wl3));
  await page.locator('.sheet .sttl .x').click(); await page.waitForTimeout(100);
  // Transfer — app_transfer RPC (immediate, idempotent by ref)
  await page.evaluate(() => { const d = document.createElement('div'); d.setAttribute('data-act', 'sheet:transfer'); document.body.appendChild(d); d.click(); d.remove(); }); await page.waitForTimeout(200);   // 버튼 없음 — 시트 직접 열기
  const tf = await page.locator('.sheet').innerText().catch(() => '');
  ok('M7 이체 시트: From FX · To 칩(Crypto · Sports) · 금액 입력', /Transfer/.test(tf) && /Crypto/.test(tf) && /Sports/.test(tf) && (await page.locator('#amtIn').count()) === 1, tf.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('#amtIn').fill('99999'); await page.locator('.sheet .cta').click(); await page.waitForTimeout(400);
  ok('M7 이체 초과 → 서버 거절 (Insufficient balance) 문구 · 시트 유지', /Insufficient balance/.test(await page.locator('.toast').innerText().catch(() => '')) && (await page.locator('.sheet').count()) === 1);
  await page.locator('.sheet .sttl .x').click(); await page.waitForTimeout(100);
  await page.evaluate(() => { const d = document.createElement('div'); d.setAttribute('data-act', 'sheet:transfer'); document.body.appendChild(d); d.click(); d.remove(); }); await page.waitForTimeout(200);   // 버튼 없음 — 시트 직접 열기
  await page.locator('#amtIn').fill('300'); await page.waitForTimeout(80);
  await page.evaluate(() => { const c = document.querySelector('.sheet .cta'); c.click(); c.click(); }); await page.waitForTimeout(400);   // double-tap
  const xf = await page.evaluate(() => (window.__rpcLog || []).filter(x => x.name === 'app_transfer' && x.args.p_amount === 300));
  ok('M7 이체 $300 더블탭 → app_transfer 정확히 1회 {p_ref xfer-… · p_from FX-850261 · p_to CR-1 · 300} · 시트 닫힘', xf.length === 1 && /^xfer-\d+-[a-z0-9]{5}$/.test(xf[0].args.p_ref) && xf[0].args.p_from === 'FX-850261' && xf[0].args.p_to === 'CR-1' && (await page.locator('.sheet').count()) === 0, JSON.stringify(xf.map(c => c.args)));
  ok('M7 이체 토스트 (Transferred $300.00 → Crypto) · 잔고는 서버 재조회 값', /Transferred \$300\.00/.test(await page.locator('.toast').innerText().catch(() => '')) && (await page.evaluate(() => window.__rh.cash)) === CASH);
  // Funding history (read-only)
  await page.locator('.srow[data-act="sheet:funding"]').click(); await page.waitForTimeout(250);
  const fh = await page.locator('.sheet').innerText().catch(() => '');
  ok('M7 입출금 내역 시트: requests 읽기 (Deposit $500.00 · approved)', /Deposit/.test(fh) && /\$500\.00/.test(fh) && /approved/i.test(fh), fh.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('.sheet .sttl .x').click(); await page.waitForTimeout(100);
  ok('M7 런타임: 테이블 쓰기 = requests 만 (' + (await page.evaluate(() => (window.__writeLog || []).length)) + '건) · ledger/accounts/positions 쓰기 0', await page.evaluate(() => (window.__writeLog || []).every(w => w.t === 'requests')));
  // Security sheet — only real actions (password = auth.updateUser · sign out everywhere); no fake 2FA / device list
  await page.locator('.srow[data-act="sheet:security"]').click(); await page.waitForTimeout(150);
  const sec = await page.locator('.sheet').innerText().catch(() => '');
  ok('Security 시트: 로그인 이메일 · 비밀번호 변경 입력 2 · Sign out everywhere (가짜 2FA/세션 목록 0)', /Security/.test(sec) && /boss@x\.com/.test(sec) && (await page.locator('#pw1').count()) === 1 && (await page.locator('#pw2').count()) === 1 && /Sign out everywhere/.test(sec) && !/2-Factor|Active Sessions/.test(sec), sec.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('#pw1').fill('abcdefgh'); await page.locator('#pw2').fill('abcdefgX'); await page.locator('.sheet .cta').click(); await page.waitForTimeout(150);
  ok('비밀번호 불일치 → 토스트 · updateUser 0회 · 시트 유지', /do not match/.test(await page.locator('.toast').innerText().catch(() => '')) && (await page.evaluate(() => (window.__pwLog || []).length)) === 0 && (await page.locator('#pw1').inputValue()) === 'abcdefgh');
  await page.locator('#pw2').fill('abcdefgh'); await page.locator('.sheet .cta').click(); await page.waitForTimeout(300);
  const pw = await page.evaluate(() => window.__pwLog || []);
  ok('일치 → auth.updateUser({password}) 1회 · 시트 닫힘 · 토스트 Password updated', pw.length === 1 && pw[0].password === 'abcdefgh' && Object.keys(pw[0]).join() === 'password' && (await page.locator('.sheet').count()) === 0 && /Password updated/.test(await page.locator('.toast').innerText().catch(() => '')), JSON.stringify(pw));
  // Support sheet — phone / email cards + topic chips + message → mail app (no backend)
  await page.locator('.srow[data-act="sheet:support"]').click(); await page.waitForTimeout(150);
  const sup = await page.locator('.sheet').innerText().catch(() => '');
  ok('Support 시트: 전화 +41 22 555 9900 (2026-11-02 사장님 원복) · 이메일 support@alpexa-fx.com 카드 + 주제 칩 5 + 메시지 입력', /\+41 22 555 9900/.test(sup) && /support@alpexa-fx\.com/.test(sup) && !/917-826-7505|support@alpexa\.com/.test(sup) && (await page.locator('.sheet .chips span').count()) === 5 && (await page.locator('#smsg').count()) === 1, sup.replace(/\n/g, ' ').slice(0, 200));
  await page.locator('.sheet .cta').click(); await page.waitForTimeout(120);
  ok('주제 없이 Send → 토스트 (Pick a topic first)', /Pick a topic/.test(await page.locator('.toast').innerText().catch(() => '')));
  await page.locator('#smsg').fill('hello there');
  await page.locator('.sheet .chips span[data-act="stopic:trade"]').click(); await page.waitForTimeout(120);
  ok('주제 칩 선택 → 칩 on · 렌더 뒤에도 입력한 메시지 유지 (morph)', (await page.locator('.sheet .chips span.on').count()) === 1 && (await page.locator('#smsg').inputValue()) === 'hello there');
  await page.locator('.sheet .sttl .x').click(); await page.waitForTimeout(100);
  await page.locator('.srow[data-act="sheet:appearance"]').click(); await page.waitForTimeout(100);
  { const ws = await page.locator('.seg3 div').evaluateAll(els => els.map(e => Math.round(e.getBoundingClientRect().width)));
    ok('Appearance = 3분할 세그먼트 (Light · Dark · System) · 칸 너비 전부 동일', ws.length === 3 && ws.every(w => Math.abs(w - ws[0]) <= 1), ws.join(',')); }
  await page.locator('.seg3 div[data-act="theme:dark"]').click(); await page.waitForTimeout(100);
  ok('테마 스위치 → data-theme=dark', (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'dark');
  await page.emulateMedia({ colorScheme: 'light' }); await page.locator('.seg3 div[data-act="theme:system"]').click(); await page.waitForTimeout(100);
  ok('System = 폰 설정 따라감 (light 에뮬레이션 → data-theme=light)', (await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'light');
  await page.locator('.seg3 div[data-act="theme:dark"]').click(); await page.waitForTimeout(100);
  // M1 runtime
  const rpc = await page.evaluate(() => window.__rpcCalls || 0), writes = await page.evaluate(() => window.__writeCalls || 0);
  const names = await page.evaluate(() => (window.__rpcLog || []).map(x => x.name));
  ok('M1 런타임: 목록 밖 rpc 0회 · 테이블 쓰기 = requests 3건뿐(입금 1 · 출금 2, 이체는 RPC) · 호출된 이름 전부 허용목록 (' + names.length + '건)', rpc === 0 && writes === 3 && (await page.evaluate(() => (window.__writeLog || []).every(w => w.t === 'requests'))) && names.length > 8 && names.every(x => ALLOW.includes(x)), 'rpc=' + rpc + ' writes=' + writes + ' names=' + [...new Set(names)].join(','));
  ok('M1 런타임: 모든 주문 local_id 가 서로 다름 (멱등 키 재사용 0)', await page.evaluate(() => { const ids = (window.__rpcLog || []).filter(x => /^fx_(open|place_pending)$/.test(x.name)).map(x => x.args.p_local_id); return ids.length === new Set(ids).size; }));
  ok('M6 전 과정 무에러', errs.length === 0, errs.join(' | '));
  // ── 탭 반응 런타임 (2026-09-24) ──
  const hit44 = (sel, round) => page.evaluate(([sel, round]) => { const out = [];
    document.querySelectorAll(sel).forEach((el, i) => { if (i > 2) return; const r = el.getBoundingClientRect(); if (!r.width) return; const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const pts = [[cx, cy - 21], [cx, cy + 21]].concat(round ? [[cx - 21, cy], [cx + 21, cy]] : []);
      pts.forEach(([x, y]) => { const e = document.elementFromPoint(x, y); const t = e && e.closest('[data-act]'); if (t !== el) out.push(sel + '#' + i + ' @' + Math.round(x) + ',' + Math.round(y) + '→' + (t ? t.getAttribute('data-act') : (e ? e.className || e.tagName : 'none'))); }); });
    return out; }, [sel, round]);
  await page.evaluate(() => { act('sheet:'); act('tab:home'); }); await page.waitForTimeout(200);
  { const miss = [].concat(await hit44('.sseg.hseg span'), await hit44('.hero .eye', true), await hit44('.top .oc'));
    ok('44px 홈: 그룹 칩 · 눈 · 1-Click 칩 — 중심 ±21px 이 전부 그 버튼', miss.length === 0, miss.join(' | ')); }
  await page.evaluate(() => { toast('Order placed test'); }); await page.waitForTimeout(80);
  { const t = await page.evaluate(() => { const r = document.querySelector('.toast').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { hit: e && (e.closest('.toast') ? 'toast' : (e.className || e.tagName)) }; });
    ok('토스트가 떠 있어도 그 자리 탭은 아래 요소가 받는다 (토스트 통과)', t.hit !== 'toast', JSON.stringify(t)); }
  { const bb = await page.locator('.sseg.hseg span').nth(1).boundingBox(); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
    const tf = await page.locator('.sseg.hseg span').nth(1).evaluate((el) => getComputedStyle(el).transform); await page.mouse.up(); await page.waitForTimeout(150);
    const tf2 = await page.locator('.sseg.hseg span').nth(1).evaluate((el) => getComputedStyle(el).transform);
    ok('누르는 순간 반응: 칩 누름 = scale(0.97) · 떼면 원래대로', /matrix\(0\.97/.test(tf) && !/matrix\(0\.97/.test(tf2), tf + ' / ' + tf2); }
  await page.evaluate(() => act('hseg:FX')); await page.waitForTimeout(150);
  await page.evaluate(() => window.scrollTo(0, 300)); await page.waitForTimeout(80);
  await page.evaluate(() => act('tab:trade')); await page.waitForTimeout(400);
  ok('탭 전환 → 화면 맨 위로 (window 스크롤 0)', (await page.evaluate(() => window.scrollY)) === 0);
  { const miss = [].concat(await hit44('.det .ranges span'), await hit44('.otype span'), await hit44('.foot .lots b'), await hit44('.det .nm'));
    ok('44px 트레이드: 기간 버튼 · 주문 종류 · 수량 ± · 종목 선택 — 중심 ±21px 이 전부 그 버튼', miss.length === 0, miss.join(' | ')); }
  await page.evaluate(() => act('tab:activity')); await page.waitForTimeout(250);
  { const miss = [].concat(await hit44('.act .seg span'), await hit44('.arow .x', true));
    ok('44px Activity: 세그 · 포지션 ✕ — 중심 ±21px 이 전부 그 버튼', miss.length === 0, miss.join(' | ')); }
  await page.evaluate(() => act('sheet:pair')); await page.waitForTimeout(200);
  { const miss = [].concat(await hit44('.sheet .sseg span'), await hit44('.sheet .sttl .x', true));
    ok('44px 페어 시트: 그룹 칩 · 닫기 ✕ — 중심 ±21px 이 전부 그 버튼', miss.length === 0, miss.join(' | ')); }
  await page.evaluate(() => { act('sheet:'); act('tab:account'); act('sheet:deposit'); }); await page.waitForTimeout(200);
  { const miss = await hit44('.sheet .chips span');
    ok('44px 입금 시트: 방법·금액 칩 — 중심 ±21px 이 전부 그 칩', miss.length === 0, miss.join(' | ')); }
  ok('튕김 차단 런타임: 시트 overscroll contain', (await page.locator('.sheet').evaluate((el) => getComputedStyle(el).overscrollBehaviorY)) === 'contain');
  await page.evaluate(() => act('sheet:')); await page.waitForTimeout(100);
  // last (navigates away): Sign out everywhere → auth.signOut({scope:'global'}) → login.html with the fx-rh return token
  await page.route('**/login.html*', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>login stub</body></html>' }));
  await page.evaluate(() => act('sheet:security')); await page.waitForTimeout(150);   // appearance sheet is still open → switch sheets directly
  await page.locator('.sheet .acts div[data-act="logoutAll"]').click(); await page.waitForTimeout(700);
  const so = await page.evaluate(() => ({ url: location.href, out: sessionStorage.getItem('__signOut'), dest: sessionStorage.getItem('alpexa.dest2'), me: localStorage.getItem('alpexa.me') })).catch(() => ({}));
  ok('Sign out everywhere → signOut scope=global · dest2=fx-rh · login.html?switch=1 (alpexa.me 는 initScript 가 재시드해 여기선 검사 불가 — 소스 핀)', /login\.html\?switch=1/.test(so.url || '') && /"scope":"global"/.test(so.out || '') && so.dest === 'fx-rh' && /doLogoutAll\(\)\{[\s\S]*?\['alpexa\.me','alpexa\.userName','alpexa\.userEmail'\]\.forEach/.test(src), JSON.stringify(so));
  await browser.close(); server.close();
  console.log(fail ? `\n🔴 trading-rh FAIL — ${fail}건 (${pass} pass)` : `\n🟢 trading-rh — ${pass} pass · 돈 이동 0 · 락스텝 · Equity 재계산 일치`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('🔴 trading-rh crashed: ' + e.message); process.exit(1); });
