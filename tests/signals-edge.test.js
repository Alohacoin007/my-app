#!/usr/bin/env node
// Alpexa — signal-engine Edge 통째 실행 증명 (2026-11-30 사장님 "2단계 진행해")
// 진짜 index.ts 를 Node 에서 가짜 Deno 로 돌린다. 시세 = 가짜 Binance/Yahoo 응답(실제 모양),
// DB = 진짜 Postgres(PGlite) + 진짜 signals.sql (트리거 그대로) 위에 얇은 PostgREST 흉내.
//   ① 관문: CRON_SECRET 없으면 503 · 토큰 틀리면 401 (fail-closed)
//   ② 1회차: 데이터 있는 종목만 신호 (주식 1 · 크립토 3 · FX 3 = 7) · ANT(봉 부족) = warming · SPCX(데이터 없음) = 신호 없음
//   ③ 2회차(한 시간 뒤 같은 데이터): 새 신호 0 — 하루 하나 (멱등)
//   ④ 며칠 전에 기록된 신호 → 기록 이후 시작한 첫 마감봉으로 채점, DB 트리거가 받아들임 · 3회차에 다시 채점 안 함
//   ⑤ 배선: config.toml verify_jwt=false · 자동배포 허용목록 · diagnose fail-open 스캔 · 크론 SQL 토큰
// 실행: node tests/signals-edge.test.js   (verify 게이트 자동 포함 · PGlite 못 불러오면 CI 🔴 / 로컬 SKIP)
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), url = require('url');
const ROOT = path.join(__dirname, '..');
const FN = path.join(ROOT, 'supabase', 'functions', 'signal-engine');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x !== undefined ? '  ' + (typeof x === 'string' ? x : JSON.stringify(x)) : ''}`); };
const done = () => { console.log(`\n${fail ? '🔴' : '🟢'} signals-edge — ${pass} pass, ${fail} fail`); process.exit(fail ? 1 : 0); };

function loadPglite() {
  const tryLoad = (base) => { try { return require(require.resolve('@electric-sql/pglite', { paths: [base] })).PGlite; } catch (_) { return null; } };
  const cache = path.join(os.tmpdir(), 'alpexa-pglite');
  let P = tryLoad(ROOT) || tryLoad(cache); if (P) return P;
  try { fs.mkdirSync(cache, { recursive: true }); cp.execSync('npm install @electric-sql/pglite@0.6 --no-save --no-audit --no-fund', { cwd: cache, stdio: 'ignore', timeout: 120000 }); } catch (_) {}
  return tryLoad(cache);
}

(async () => {
  // ── ⑤ 배선 (정적) ──
  const cfg = fs.readFileSync(path.join(ROOT, 'supabase', 'config.toml'), 'utf8');
  ok('config.toml: [functions.signal-engine] verify_jwt = false (크론이 헤더 없이 부른다)', /\[functions\.signal-engine\]\s*\nverify_jwt\s*=\s*false/.test(cfg));
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'deploy-edge.yml'), 'utf8');
  const auto = ((wf.match(/^\s*AUTO:\s*"([^"]*)"/m) || [])[1] || '').split(/\s+/);
  ok('자동배포 허용목록에 signal-engine (돈 안 옮김) · 돈 함수는 여전히 없음', auto.includes('signal-engine') && !auto.includes('sports-settle') && !auto.includes('stake-accrue'), auto);
  const diag = fs.readFileSync(path.join(ROOT, 'tests', 'diagnose.js'), 'utf8');
  ok('diagnose.js fail-open 스캔(B8)이 signal-engine 도 본다', /FEED_EDGE\s*=\s*\[[^\]]*'signal-engine'/.test(diag));
  const cron = fs.readFileSync(path.join(ROOT, 'supabase', 'sql', 'signals_cron.sql'), 'utf8');
  ok('크론 SQL: 1시간마다 signal-engine 을 ?token=<CRON_SECRET> 로 부른다', /cron\.schedule\(\s*'signal-engine-hourly'/.test(cron) && /functions\/v1\/signal-engine\?token=<CRON_SECRET>/.test(cron));
  const src = fs.readFileSync(path.join(FN, 'index.ts'), 'utf8');
  ok('index.ts 는 signals 테이블에만 쓴다 (다른 테이블 0)', (src.match(/\/rest\/v1\/[a-z_]+/g) || []).every((p) => p === '/rest/v1/signals'));

  const PGlite = loadPglite();
  if (!PGlite) { const ci = !!process.env.CI; console.log(`  ${ci ? '❌' : '⚠️ '} PGlite 를 불러오지 못함 — 통째 실행 증명을 못 돌렸다`); if (ci) fail++; return done(); }

  // ── 진짜 DB ──
  const db = new PGlite();
  await db.exec('create role anon; create role authenticated; grant usage on schema public to anon, authenticated;');
  await db.exec(fs.readFileSync(path.join(ROOT, 'supabase', 'sql', 'signals.sql'), 'utf8'));
  const ymd = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);
  const rows = async (sql, p) => (await db.query(sql, p)).rows.map((r) => ({ ...r, bar_date: ymd(r.bar_date), price: r.price != null ? +r.price : r.price }));

  // ── 얇은 PostgREST 흉내 (index.ts 가 쓰는 모양만) ──
  const SB = 'https://sb.test';
  async function rest(u, init) {
    const q = new URL(u), m = (init && init.method) || 'GET', p = q.searchParams;
    try {
      if (m === 'GET' && p.get('bar_date')) return Response.json(await rows('select symbol, bar_date from public.signals where bar_date >= $1', [p.get('bar_date').replace('gte.', '')]));
      if (m === 'GET' && p.get('outcome') === 'is.null') return Response.json(await rows('select id, symbol, side, price, created_at from public.signals where outcome is null order by id'));
      if (m === 'POST' && p.get('on_conflict') === 'symbol,bar_date' && /ignore-duplicates/.test(init.headers.Prefer)) {
        const b = JSON.parse(init.body);
        await db.query(`insert into public.signals(symbol,room,bar_date,side,price,ma20,mom5,reason,rule_version) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (symbol,bar_date) do nothing`,
          [b.symbol, b.room, b.bar_date, b.side, b.price, b.ma20, b.mom5, b.reason, b.rule_version]);
        return new Response(null, { status: 201 });
      }
      if (m === 'PATCH' && /^eq\.\d+$/.test(p.get('id') || '') && p.get('outcome') === 'is.null') {
        const b = JSON.parse(init.body);
        await db.query(`update public.signals set exit_price=$2, exit_bar_open=$3, exit_bar_date=$4, outcome=$5 where id=$1 and outcome is null`,
          [+p.get('id').slice(3), b.exit_price, b.exit_bar_open, b.exit_bar_date, b.outcome]);
        return new Response(null, { status: 204 });
      }
      return new Response('unsupported ' + m + ' ' + q.search, { status: 400 });
    } catch (e) { return new Response(JSON.stringify({ message: e.message }), { status: 400 }); }
  }

  // ── 가짜 시세 (실제 응답 모양) · 지금 시각 기준 ──
  const DAY = 86400e3, now = Date.now(), today0 = Math.floor(now / DAY) * DAY;
  const kl = (n) => Array.from({ length: n }, (_, i) => { const o = today0 - (n - 1 - i) * DAY; return [o, '1', '1', '1', String(100 + i), '1', o + DAY - 1]; });   // 마지막 = 오늘 진행 중
  const yahoo = (n, start) => { const ts = Array.from({ length: n }, (_, i) => Math.floor((today0 - (n - i) * DAY) / 1000) + 13.5 * 3600);  // 마지막 = 어제 장
    const last = ts[ts.length - 1]; return { chart: { result: [{ meta: { currentTradingPeriod: { regular: { start: last, end: last + 6.5 * 3600 } } }, timestamp: ts, indicators: { quote: [{ close: ts.map((_, i) => start + i) }] } }] } }; };
  const FEED = { BTCUSDT: kl(60), ETHUSDT: kl(60), SOLUSDT: kl(60), NVDA: yahoo(60, 150), ANT: yahoo(8, 90), 'EURUSD=X': yahoo(60, 1), 'USDJPY=X': yahoo(60, 150), 'GC=F': yahoo(60, 2000) };
  globalThis.fetch = async (u, init) => {
    u = String(u);
    if (u.startsWith(SB)) return rest(u, init);
    const bn = u.match(/binance\.vision\/api\/v3\/klines\?symbol=([A-Z]+)/); if (bn) return FEED[bn[1]] ? Response.json(FEED[bn[1]]) : new Response('{}', { status: 400 });
    const yh = u.match(/finance\/chart\/([^?]+)/); if (yh) { const t = decodeURIComponent(yh[1]); return FEED[t] ? Response.json(FEED[t]) : new Response('Not Found', { status: 404 }); }
    return new Response('blocked', { status: 599 });
  };

  // ── 진짜 index.ts 를 가짜 Deno 로 ──
  const ENV = { SUPABASE_URL: SB, SUPABASE_SERVICE_ROLE_KEY: 'service-key-test' };
  let handler = null;
  globalThis.Deno = { env: { get: (k) => ENV[k] }, serve: (fn) => { handler = fn; } };
  const tmp = path.join(os.tmpdir(), 'alpexa-signal-engine-' + process.pid + '.mjs');
  fs.writeFileSync(tmp, src.replace(/'\.\/(rules|engine)\.js'/g, (_, f) => `'${url.pathToFileURL(path.join(FN, f + '.js')).href}'`));
  await import(url.pathToFileURL(tmp).href);
  fs.unlinkSync(tmp);
  ok('index.ts 가 Deno.serve 로 핸들러를 건다', typeof handler === 'function');
  const call = async (q) => { const r = await handler(new Request('https://fn.test/signal-engine' + q)); return { status: r.status, body: await r.json() }; };

  // ① 관문
  ok('① CRON_SECRET 미설정 → 503 (fail-closed)', (await call('?token=x')).status === 503);
  ENV.CRON_SECRET = 'cron-secret-test';
  ok('① 토큰 틀림 → 401', (await call('?token=wrong')).status === 401);

  // ② 1회차
  const r1 = await call('?token=cron-secret-test');
  const by = Object.fromEntries((r1.body.results || []).map((x) => [x.symbol, x]));
  const n1 = (await db.query('select count(*)::int n from public.signals')).rows[0].n;
  ok('② 1회차: 데이터 있는 7종목 신호 기록 (NVDA · BTC · ETH · SOL · EURUSD · USDJPY · XAUUSD)', r1.status === 200 && n1 === 7 && ['NVDA', 'BTC', 'ETH', 'SOL', 'EURUSD', 'USDJPY', 'XAUUSD'].every((s) => by[s] && by[s].call), { n1, results: r1.body.results && r1.body.results.map((x) => [x.symbol, x.call, x.rejects]) });
  ok('② ANT: 봉 8개 → warming · 신호 없음', by.ANT && by.ANT.warming === true && !by.ANT.call, by.ANT);
  ok('② SPCX: 데이터 없음 → 신호 없음 (가짜 신호 금지)', by.SPCX && !by.SPCX.call && by.SPCX.error, by.SPCX);
  const btc = (await rows("select * from public.signals where symbol='BTC'"))[0];
  ok('② BTC 신호 = 어제 마감봉 · 오늘 진행 중인 봉은 안 씀 · BUY (꾸준히 오름)', btc.bar_date === new Date(today0 - DAY).toISOString().slice(0, 10) && btc.side === 'BUY' && btc.price === 158, btc);
  ok('② 실행 요약 = 규칙 버전 + 합계 (calls 7 · graded 0 · warming 1 · rejects 0) — 크론 응답만 보고도 상태를 안다',
    r1.body.rule === 'v0-ma20-mom5' && r1.body.totals && r1.body.totals.calls === 7 && r1.body.totals.graded === 0 && r1.body.totals.warming === 1 && r1.body.totals.rejects === 0, { rule: r1.body.rule, totals: r1.body.totals });
  ok('② 거절된 쓰기 0', (r1.body.results || []).every((x) => !x.rejects.length), r1.body.results && r1.body.results.filter((x) => x.rejects.length));

  // ③ 2회차
  const r2 = await call('?token=cron-secret-test');
  const n2 = (await db.query('select count(*)::int n from public.signals')).rows[0].n;
  ok('③ 2회차: 새 신호 0 — 하루 하나 (멱등)', r2.status === 200 && n2 === 7 && r2.body.results.every((x) => !x.call), n2);

  // ④ 채점 — 6일 전에 기록된 신호를 흉내 (테스트에서만 트리거를 잠깐 끄고 과거 시각으로 넣는다)
  const recAt = new Date(today0 - 6 * DAY + 2 * 3600e3);                 // 6일 전 02:00 UTC 기록
  await db.exec('alter table public.signals disable trigger trg_signals_guard_insert');
  await db.query(`insert into public.signals(symbol,room,bar_date,side,price,reason,rule_version,created_at) values ('SOL','crypto',$1,'SELL',150,'old call','v0-ma20-mom5',$2)`, [new Date(today0 - 7 * DAY).toISOString().slice(0, 10), recAt.toISOString()]);
  await db.exec('alter table public.signals enable trigger trg_signals_guard_insert');
  const r3 = await call('?token=cron-secret-test');
  const old = (await rows("select * from public.signals where reason='old call'"))[0];
  const exitOpen = today0 - 5 * DAY;                                       // 기록(6일 전 02:00) 이후 시작한 첫 봉 = 5일 전 00:00
  ok('④ 며칠 전 신호를 기록 이후 시작한 첫 마감봉으로 채점 (SELL 150 → 154 = WRONG · DB 트리거 통과)',
    old.outcome === 'WRONG' && +old.exit_price === 154 && new Date(old.exit_bar_open).getTime() === exitOpen && old.graded_at, old);
  ok('④ 3회차 요약에 채점 1건 · 거절 0', r3.body.results.find((x) => x.symbol === 'SOL').graded === 1 && r3.body.results.every((x) => !x.rejects.length), r3.body.results.find((x) => x.symbol === 'SOL'));
  const r4 = await call('?token=cron-secret-test');
  ok('④ 4회차: 이미 채점한 신호는 다시 채점하지 않는다', r4.body.results.every((x) => x.graded === 0), r4.body.results.map((x) => x.graded));
  return done();
})().catch((e) => { console.log('  ❌ 실행 오류: ' + (e && e.stack || e)); fail++; done(); });
