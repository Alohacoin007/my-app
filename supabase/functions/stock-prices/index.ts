// Alpexa — stock-prices
// Pulls real US stock quotes from Finnhub and writes them into the shared
// `prices` table (symbol, mid, spr_pts). The trading app already reads `prices`
// as a trusted feed, so stocks light up automatically. Finnhub key stays in the
// function env (never in the client). SpaceX (private) has no quote → skipped.
//
// Trigger every ~1 min via pg_cron (35 symbols ≈ 35 calls/min, under Finnhub
// free tier's 60/min).

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

// Public US-listed tickers from the trading app (SPACEX excluded — private).
const STOCKS = [
  "AAPL","TSLA","NVDA","MSFT","GOOGL","META","AMZN","NFLX","AMD","JPM",
  "IONQ","RGTI","QBTS","QUBT","ARQQ","TSM","INTC","QCOM","AVGO","ASML",
  "MU","TXN","AMAT","LRCX","KLAC","PLTR","SMCI","ANET","CRWD","ARM",
  "ORCL","NOW","CRM","SNOW","ADBE","SPACEX",
  "ANT",   // Anthropic, PBC — Nasdaq: ANT (2026-11 상장). 2026-12-08 사장님 "주식 시세 앤트로픽 넣어줘" — 먼저 시세만: 실가격이 확인된 뒤에 거래 목록에 올린다.
];
// App symbol → real Finnhub ticker (when they differ). SpaceX trades as SPCX.
const FINNHUB_TICKER: Record<string, string> = { SPACEX: "SPCX" };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
}

// ── 차트 과거 봉 (2026-12-19 사장님 "주식 챠트가 이상하게 움직여" → 합성 이력을 실봉으로) ──
// 과거 봉만 준다 — 현재 봉은 클라가 실시간 피드(stock-stream → prices)로 이어 그린다 (크립토 Binance klines 와 같은 구조).
// 출처 = Yahoo v8 chart 정규장 봉 (sparkline-cache 가 이미 쓰는 같은 출처 · 키 없음). 비공식이라 막히면 502 → 클라는 합성 폴백.
// tf → [Yahoo interval, range, 칸(초)]. 봉 시각을 칸에 맞춰야 클라 라이브 봉(floor(now/TF)*TF)과 이음새가 맞는다.
// H1 은 Yahoo 60m 이 :30 에 시작해서(09:30 ET) 정각 칸과 어긋난다 → 30분봉 2개를 합친다. W1 은 날짜 칸으로 정리만.
const CANDLE_TF: Record<string, [string, string, number]> = {
  M1: ["1m", "5d", 60], M5: ["5m", "60d", 300], M15: ["15m", "60d", 900], M30: ["30m", "60d", 1800],
  H1: ["30m", "60d", 3600], H4: ["60m", "730d", 14400], D1: ["1d", "10y", 86400], W1: ["1wk", "max", 86400],
};
const CANDLE_TTL: Record<string, number> = { M1: 15_000, D1: 600_000, W1: 600_000 };   // 그 외 60초
const candleCache = new Map<string, { at: number; candles: unknown[] }>();

// Yahoo 열 → 칸 단위 봉. 빈 값(null) 봉은 버리고, 같은 칸은 합친다(O 처음 · H 최대 · L 최소 · C 마지막). 거꾸로 온 행은 버린다.
function toBuckets(ts: number[], q: any, bucket: number) {
  const out: { t: number; o: number; h: number; l: number; c: number }[] = [];
  for (let i = 0; i < ts.length; i++) {
    const r4 = (x: number) => Math.round(x * 1e4) / 1e4;   // Yahoo 부동소수 잡음(337.760009765625) 제거
    const o = r4(+q.open?.[i]), h = r4(+q.high?.[i]), l = r4(+q.low?.[i]), c = r4(+q.close?.[i]);
    if (q.open?.[i] == null || q.close?.[i] == null || !(o > 0 && h > 0 && l > 0 && c > 0)) continue;
    const t = Math.floor(ts[i] / bucket) * bucket * 1000;
    const last = out[out.length - 1];
    if (last && last.t === t) { last.h = Math.max(last.h, h); last.l = Math.min(last.l, l); last.c = c; }
    else if (!last || t > last.t) out.push({ t, o, h: Math.max(h, o, c), l: Math.min(l, o, c), c });
  }
  return out;
}

async function stockCandles(url: URL) {
  const sym = (url.searchParams.get("candles") || "").replace(/[^A-Za-z]/g, "").toUpperCase();
  if (!STOCKS.includes(sym)) return json({ ok: false, error: "unknown symbol" }, 400);   // 우리 종목만 — 아무 티커나 대신 받아 주지 않는다
  const tf = CANDLE_TF[url.searchParams.get("tf") || ""] ? (url.searchParams.get("tf") as string) : "M15";
  const n = Math.max(200, Math.min(15000, parseInt(url.searchParams.get("n") || "5000", 10) || 5000));
  const [iv, range, bucket] = CANDLE_TF[tf];
  const key = sym + "|" + tf, hit = candleCache.get(key);
  if (hit && Date.now() - hit.at < (CANDLE_TTL[tf] || 60_000)) return json({ ok: true, symbol: sym, tf, src: "yahoo", candles: hit.candles.slice(-n) });
  try {
    const ticker = encodeURIComponent(FINNHUB_TICKER[sym] || sym);
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?range=${range}&interval=${iv}&includePrePost=false`, {
      headers: { "User-Agent": "Mozilla/5.0", "accept": "application/json" },
    });
    if (!r.ok) return json({ ok: false, error: "yahoo " + r.status }, 502);
    const res = (await r.json())?.chart?.result?.[0];
    const ts = res?.timestamp, quote = res?.indicators?.quote?.[0];
    if (!Array.isArray(ts) || !quote) return json({ ok: false, error: "yahoo empty" }, 502);
    const candles = toBuckets(ts, quote, bucket);
    if (!candles.length) return json({ ok: false, error: "yahoo empty" }, 502);
    candleCache.set(key, { at: Date.now(), candles });
    return json({ ok: true, symbol: sym, tf, src: "yahoo", candles: candles.slice(-n) });
  } catch (e) {
    return json({ ok: false, error: "yahoo failed: " + String(e).slice(0, 120) }, 502);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  // 차트 과거 봉: 읽기 전용 시세 → 크론 토큰 없이 (fx-prices ?candles= 와 같은 자리 · DB 쓰기 0 · Finnhub 키 안 씀)
  if (url.searchParams.get("candles")) return await stockCandles(url);
  // FAIL-CLOSED: no CRON_SECRET → 503 (a misconfig is loud, not silently world-callable).
  // With the secret set, require ?token=<CRON_SECRET>. Matches sports-settle/stake-accrue.
  const CRON_SECRET = Deno.env.get("CRON_SECRET");
  if (!CRON_SECRET) return json({ ok: false, error: "CRON_SECRET not configured (fail-closed)" }, 503);
  if (url.searchParams.get("token") !== CRON_SECRET) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  const KEY = Deno.env.get("FINNHUB_KEY");
  const SB_URL = Deno.env.get("SUPABASE_URL");
  const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
  if (!KEY) return json({ ok: false, error: "FINNHUB_KEY not set" }, 500);
  if (!SB_URL || !SB_KEY) return json({ ok: false, error: "Supabase env missing" }, 500);

  // Optionally limit to one symbol for testing: ?symbol=AAPL
  const only = url.searchParams.get("symbol");
  const list = only ? [only.toUpperCase()] : STOCKS;

  const rows: { symbol: string; mid: number; spr_pts: number }[] = [];
  const results = await Promise.all(list.map(async (sym) => {
    try {
      const ticker = FINNHUB_TICKER[sym] || sym;   // fetch by real ticker, store under app symbol
      const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${ticker}&token=${KEY}`);
      const j = await r.json();
      const c = +j?.c || 0;
      return { sym, c, ok: r.ok };
    } catch (_e) { return { sym, c: 0, ok: false }; }
  }));
  for (const x of results) {
    if (x.c > 0) rows.push({ symbol: x.sym, mid: Math.round(x.c * 100) / 100, spr_pts: 0 });
  }

  // ALPXS (Alpexa's own token) — fictional, priced with the SAME formula as the app
  // (crypto-live.html alpxsPrice): $1.00 base, +2%/month compounding from 2024-01-01.
  // Writing it here every minute keeps server == app AND keeps it fresh, so crypto_trade
  // / swap_crypto can price ALPXS (lets the crypto_holdings RLS lock cover it too).
  if (!only || only === "ALPXS") {
    const ALPXS_EPOCH = Date.UTC(2024, 0, 1);
    const months = (Date.now() - ALPXS_EPOCH) / 2629800000;
    const alpxs = Math.round(1.00 * Math.pow(1.02, months) * 100) / 100;
    rows.push({ symbol: "ALPXS", mid: alpxs, spr_pts: 0 });
  }

  if (!rows.length) return json({ ok: false, error: "no quotes (check key/limits)", sample: results.slice(0, 3) }, 502);

  try {
    const up = await fetch(`${SB_URL}/rest/v1/prices?on_conflict=symbol`, {
      method: "POST",
      headers: {
        "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(rows),
    });
    if (!up.ok) return json({ ok: false, error: "upsert " + up.status, detail: await up.text() }, 502);
  } catch (e) {
    return json({ ok: false, error: "upsert failed: " + String(e) }, 502);
  }

  return json({ ok: true, wrote: rows.length, symbols: rows.map((r) => r.symbol) });
});
