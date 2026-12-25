// Alpexa — fx-prices
// Pulls real-time FX/metals quotes from Polygon.io and writes them into the
// shared `prices` table (symbol, mid, spr_pts). The trading app reads `prices`
// every ~1.5s, so the whole platform tracks the real market — and the paid
// Polygon key NEVER touches the client (it lives only in this function's env).
//
// Trigger this on a schedule (e.g. every 5–10s) via Supabase Cron / pg_cron.
//
// Required env (set as Edge Function secrets — see deploy notes):
//   POLYGON_KEY      your Polygon.io API key (paid Currencies plan)
//   SUPABASE_URL     (auto-provided by Supabase)
//   one of: SUPABASE_SERVICE_ROLE_KEY  (auto, classic projects)
//           SUPABASE_ANON_KEY          (auto, fallback — RLS on `prices` is open)
// Optional:
//   CRON_SECRET      if set, callers must pass ?token=<CRON_SECRET> (stops abuse)

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

// App symbols we want a real feed for. Anything Polygon doesn't return is simply
// skipped (the app falls back to its own simulation for those).
const WANT = [
  "EURUSD","GBPUSD","USDJPY","AUDUSD","USDCHF","USDCAD","NZDUSD",
  "EURJPY","EURGBP","GBPJPY","EURAUD","AUDJPY","CHFJPY","EURCHF",
  "USDKRW","USDCNH","USDSGD","USDMXN","XAUUSD","XAGUSD",
];

// Pip size per symbol so the spread can be reported in points.
function pip(sym: string): number {
  if (sym.endsWith("JPY")) return 0.01;
  if (sym === "XAUUSD") return 0.01;
  if (sym === "XAGUSD") return 0.001;
  return 0.0001;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

/* ══ SPREAD-SMOOTH — fx-stream · fx-prices 두 파일에 **글자 하나까지 같은** 블록 (tests/fx-spread-smooth.test.js 가 대조) ══
   2026-12-07 사장님 "스프레드가 갑자기 3으로 튀는 현상" → "스프레드 수정 진행해".
   원인: Polygon 호가는 여러 은행이 번갈아 보낸다. 가장 최근 호가 **한 건**의 (ask−bid)를 그대로 prices.spr_pts 에 적으면,
   스프레드 넓은 은행의 호가가 한 건 낄 때마다 우리 스프레드가 튄다 (운영 실측: EURUSD 0.5 → 3.0 · NZDUSD 0.8 → 6.0).
   spr_pts 는 청산가(fx_close v_half)에 그대로 들어간다 = 돈.
   불변식: **FX 스프레드 = 최근 호가들의 중앙값.** 한두 건짜리 튐(위·아래)은 기록되지 않고, 실제로 벌어진 스프레드는
   창의 절반이 바뀌면 따라간다. 단위는 그대로(핍 · 0.1 정밀도). prices 에 쓰는 줄의 모양(symbol · mid · spr_pts …)도 그대로.
   창은 모듈 전역 — 웜 아이솔레이트에서는 호출 사이에 이어진다. 콜드 스타트 때는 seedSpreads 가 DB 의 직전 스프레드를
   표본 2건으로 깔아 둔다 → 첫 호가부터 바로 쓸 수 있고 직전 값에서 튀지 않는다. 그것도 못 읽었으면 표본 3건이 쌓일 때까지
   sprSmooth 가 null 을 돌려주고, 호출한 쪽은 그 종목을 그 순간 **쓰지 않는다**(추측한 스프레드를 적지 않는다). */
const SPR_WIN: Record<string, number[]> = {};
let SPR_SEEDED = false;
function sprSmooth(sym: string, raw: number, cap: number): number | null {
  const w = SPR_WIN[sym] || (SPR_WIN[sym] = []);
  if (isFinite(raw) && raw >= 0) { w.push(Math.round(raw * 10)); while (w.length > cap) w.shift(); }   // 0.1핍 단위 정수로 보관 (부동소수 오차로 반올림이 흔들리지 않게)
  return w.length < 3 ? null : sprKnown(sym);
}
// 지금 알고 있는 스프레드 = 창의 중앙값 (표본을 새로 넣지 않는다). 표본이 하나도 없으면 null.
function sprKnown(sym: string): number | null {
  const w = SPR_WIN[sym];
  if (!w || !w.length) return null;
  const s = w.slice().sort((a, b) => a - b), n = s.length;
  const med = n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2);   // 짝수 = 가운데 두 값의 평균 (0.05 는 올림)
  return med / 10;
}
async function seedSpreads(sbUrl: string, sbKey: string, syms: string[]): Promise<void> {
  if (SPR_SEEDED) return;
  try {
    const r = await fetch(`${sbUrl}/rest/v1/prices?select=symbol,spr_pts&symbol=in.(${syms.join(",")})`, { headers: { "apikey": sbKey, "Authorization": `Bearer ${sbKey}` } });
    if (!r.ok) return;
    for (const x of await r.json()) {
      const v = x && x.spr_pts != null ? +x.spr_pts : NaN;
      if (x && !SPR_WIN[x.symbol] && isFinite(v) && v >= 0) SPR_WIN[x.symbol] = [Math.round(v * 10), Math.round(v * 10)];
    }
    SPR_SEEDED = true;
  } catch (_e) { /* 다음 호출에서 다시 읽는다 */ }
}
/* ══ /SPREAD-SMOOTH ══ */

// 불량 체결 꼬리 거름 (차트 과거 봉 전용 — 현재가·체결·스프레드와 무관). 은행 한 곳의 엉뚱한 호가 한 건이 봉의 고가/저가로 남으면
// (AUDUSD 0.70 인데 저가 0.658) 그 봉 하나가 차트 전체를 납작하게 누른다. 셋을 다 만족할 때만 그 꼬리를 몸통 끝으로 자른다:
//   꼬리 > 3%  ·  꼬리 > 주변 101봉 고저폭 중앙값의 8배  ·  종가는 앞 봉에서 거의 안 움직였다(꼬리의 1/3 미만)
// 진짜 급변은 종가가 따라가거나 주변 변동도 크다 → 남는다 (브렉시트 · 2016 파운드 · 2015 프랑 · 2019 엔 · 2026-01 은 — tests/fx-candles-clean.test.js).
function dropBadWicks(c: { o: number; h: number; l: number; c: number }[]) {
  const rng = c.map((x) => (x.h - x.l) / x.c);
  for (let i = 0; i < c.length; i++) {
    const x = c[i], hi = Math.max(x.o, x.c), lo = Math.min(x.o, x.c), up = (x.h - hi) / x.c, dn = (lo - x.l) / x.c;
    if (!(Math.max(up, dn) > 0.03)) continue;
    const near = rng.slice(Math.max(0, i - 50), i + 51).sort((a, b) => a - b), med = near[near.length >> 1];
    const moved = Math.abs(x.c - (i ? c[i - 1].c : x.o)) / x.c;
    const isBad = (w: number) => w > 0.03 && w > 8 * med && moved < w / 3;
    if (isBad(up)) x.h = hi;
    if (isBad(dn)) x.l = lo;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const url = new URL(req.url);
  const POLY = Deno.env.get("POLYGON_KEY");

  // ── Candle history mode: ?candles=EURUSD&tf=M15 → real OHLC bars from Polygon ──
  // Used by the trading charts (FX only). Read-only market data, never touches the DB —
  // served BEFORE the CRON gate so clients can call it WITHOUT the cron token (2026-07-13:
  // the gate used to sit first, so every client call died 401 and charts stayed synthetic).
  const candlesSym = url.searchParams.get("candles");
  if (candlesSym) {
    if (!POLY) return json({ ok: false, error: "POLYGON_KEY not set" }, 500);
    const tf = url.searchParams.get("tf") || "M15";
    const MAP: Record<string, [number, string]> = {
      M1: [1, "minute"], M5: [5, "minute"], M15: [15, "minute"], M30: [30, "minute"],
      H1: [1, "hour"], H4: [4, "hour"], D1: [1, "day"], W1: [1, "week"],
    };
    const [mult, span] = MAP[tf] || [15, "minute"];
    const unitMs: Record<string, number> =
      { minute: 60000, hour: 3600000, day: 86400000, week: 604800000 };
    // DEEP HISTORY (2026-07-13, repaired 2026-07-14): the client asks for &n= bars.
    // ⚠ Polygon's `limit` counts BASE aggregates SCANNED (minutes for intraday), NOT output
    // bars — limit=5000 on H4 scanned 5000 minutes ≈ 7 days ≈ 34 bars, and the old
    // `results.length<5000 → break` compared OUTPUT bars to that BASE cap, killing the walk
    // on page one (live-measured: H4 stuck at 34 · H1 at 128 · W1 400 on negative `from`).
    // Fix: limit=50000 (Polygon max) · page backwards until EMPTY or n reached (≤8 pages)
    // · clamp `from` to 2000-01-01. Realistic depth: D1 15y · W1 clamp-deep · H4 ≈ 1-2y.
    const n = Math.max(200, Math.min(15000, parseInt(url.searchParams.get("n") || "200", 10) || 200));
    const sym = candlesSym.replace(/[^A-Za-z]/g, "").toUpperCase();
    const FLOOR_MS = 946684800000;   // 2000-01-01 — Polygon 400s on negative/huge-past `from` (W1 n=1560 bug)
    // 칸 맞춤 (2026-12-25): Polygon 은 분 단위 묶음을 `from` 시각부터 센다 — "지금"에서 뺀 값을 그대로 주면 M15 봉이 :02·:17 에서
    // 시작하고 새로고침한 분마다 봉 모양이 달라진다. 정각 칸으로 내려서 준다 (클라 라이브 봉 floor(now/TF)*TF 와 이음새가 맞는다).
    const gridMs = span === "minute" || span === "hour" ? mult * unitMs[span] : 1;
    const earliest = Math.floor(Math.max(FLOOR_MS, Date.now() - n * mult * (unitMs[span] || 60000) * 4) / gridMs) * gridMs;   // 4x buffer for closed-market gaps
    // pages actually needed: intraday scans n*mult*(min-per-unit) base minutes at 50k/page; day+ spans scan 1 base/bar
    const baseUnits = span === "minute" ? n * mult : span === "hour" ? n * mult * 60 : n;
    const maxPages = Math.max(1, Math.min(8, Math.ceil(baseUnits / 50000)));
    try {
      let out: any[] = [];
      let to = Date.now();
      for (let page = 0; page < maxPages && out.length < n && to > earliest; page++) {
        const aggUrl =
          `https://api.polygon.io/v2/aggs/ticker/C:${sym}/range/${mult}/${span}/${earliest}/${to}?adjusted=true&sort=desc&limit=50000&apiKey=${POLY}`;
        const r = await fetch(aggUrl);
        const j = await r.json();
        if (!r.ok) { if (!out.length) return json({ ok: false, error: "polygon " + r.status, detail: j }, 502); break; }
        const results: any[] = Array.isArray(j.results) ? j.results : [];
        if (!results.length) break;   // start of available history — the ONLY data-driven stop
        out = out.concat(results);
        to = results[results.length - 1].t - 1;   // desc → last row is the oldest of this page
      }
      const candles = out
        .map((x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c, v: x.v || 0 }))
        .filter((c) => isFinite(c.c) && c.c > 0)
        .sort((a, b) => a.t - b.t)
        .slice(-n);
      dropBadWicks(candles);
      return json({ ok: true, symbol: sym, tf, candles });
    } catch (e) {
      return json({ ok: false, error: "polygon candles failed: " + String(e) }, 502);
    }
  }

  // FAIL-CLOSED (snapshot/upsert mode only): no CRON_SECRET → 503 (a misconfig is loud, not
  // silently world-callable). With the secret set, require ?token=<CRON_SECRET>.
  const CRON_SECRET = Deno.env.get("CRON_SECRET");
  if (!CRON_SECRET) return json({ ok: false, error: "CRON_SECRET not configured (fail-closed)" }, 503);
  if (url.searchParams.get("token") !== CRON_SECRET) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  const SB_URL = Deno.env.get("SUPABASE_URL");
  const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
  if (!POLY) return json({ ok: false, error: "POLYGON_KEY not set" }, 500);

  if (!SB_URL || !SB_KEY) return json({ ok: false, error: "Supabase env missing" }, 500);

  // One call returns every forex ticker Polygon tracks.
  const snapUrl =
    `https://api.polygon.io/v2/snapshot/locale/global/markets/forex/tickers?apiKey=${POLY}`;
  let snap: any;
  try {
    const r = await fetch(snapUrl);
    snap = await r.json();
    if (!r.ok) return json({ ok: false, error: "polygon " + r.status, detail: snap }, 502);
  } catch (e) {
    return json({ ok: false, error: "polygon fetch failed: " + String(e) }, 502);
  }

  const tickers: any[] = Array.isArray(snap?.tickers) ? snap.tickers : [];
  const bySym: Record<string, any> = {};
  for (const t of tickers) {
    // Polygon forex tickers look like "C:EURUSD".
    const sym = String(t.ticker || "").replace(/^C:/, "");
    bySym[sym] = t;
  }

  await seedSpreads(SB_URL, SB_KEY, WANT);   // 콜드 스타트면 DB 의 직전 스프레드를 이어받는다 (SPREAD-SMOOTH)
  const rows: { symbol: string; mid: number; spr_pts: number }[] = [];
  let warming = 0;   // 표본이 아직 3건이 안 돼 이번에 쓰지 않은 종목 수
  for (const sym of WANT) {
    const t = bySym[sym];
    if (!t) continue;
    // Prefer the last quote (bid/ask); fall back to last trade / day close.
    const q = t.lastQuote || {};
    const bid = +q.b || 0, ask = +q.a || 0;
    let mid = 0;
    let spr: number | null = null;
    if (bid > 0 && ask > 0) {
      mid = (bid + ask) / 2;
      // 스프레드 = 최근 5번 스냅샷(약 15초)의 중앙값 (SPREAD-SMOOTH). 단위는 그대로 — 핍 · 0.1 정밀도.
      spr = sprSmooth(sym, Math.max(0, Math.round((ask - bid) / pip(sym) * 10) / 10), 5);
      if (spr == null) { warming++; continue; }   // 표본 3건 미만 — 이 종목은 다음 스냅샷에 쓴다
    } else {
      const last = +(t.lastTrade?.p) || +(t.day?.c) || +(t.prevDay?.c) || 0;
      // 호가가 없는 스냅샷: 가격만 갱신하고 스프레드는 알고 있는 값(창의 중앙값)을 유지한다. 한 번도 본 적 없으면 예전처럼 0.
      if (last > 0) { mid = last; spr = sprKnown(sym) ?? 0; }
    }
    if (mid > 0 && spr != null) rows.push({ symbol: sym, mid: Math.round(mid * 1e6) / 1e6, spr_pts: spr });
  }

  if (!rows.length && warming) return json({ ok: true, wrote: 0, warming, time: new Date().toISOString() });
  if (!rows.length) return json({ ok: false, error: "no usable quotes", sampleKeys: Object.keys(bySym).slice(0, 5) }, 502);

  // Upsert into `prices` (merge on the symbol key).
  try {
    const up = await fetch(
      `${SB_URL}/rest/v1/prices?on_conflict=symbol`,
      {
        method: "POST",
        headers: {
          "apikey": SB_KEY,
          "Authorization": `Bearer ${SB_KEY}`,
          "Content-Type": "application/json",
          "Prefer": "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(rows),
      },
    );
    if (!up.ok) {
      const txt = await up.text();
      return json({ ok: false, error: "upsert " + up.status, detail: txt }, 502);
    }
  } catch (e) {
    return json({ ok: false, error: "upsert failed: " + String(e) }, 502);
  }

  return json({ ok: true, wrote: rows.length, warming, symbols: rows.map((r) => r.symbol), time: new Date().toISOString() });
});
