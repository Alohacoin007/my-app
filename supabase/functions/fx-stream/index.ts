// Alpexa — fx-stream (stage 3: sub-second FX, zero new cost)
// The paid Polygon Currencies plan already includes the REAL-TIME forex websocket —
// this pump holds it for ~50s per invocation and upserts each quote into the shared
// `prices` table (throttled to ≥1s per symbol). Clients already receive `prices` via
// Supabase Realtime push, so FX goes sub-second END TO END while POLYGON_KEY stays in
// the function env — never in any client. Same pattern as stock-stream.
//
// UNIT LOCKSTEP (do not change): spr_pts for FX is written in PIPS (0.1 precision) —
// exactly like the fx-prices Edge, because fx_close.sql and the clients' halfPx read FX
// spr_pts as pips. A different unit here = the 2026-07-13 spread-mixup bug all over again
// (결함-로그.md). The VALUE is the median of recent quotes (SPREAD-SMOOTH below, 2026-12-07),
// never one quote's ask−bid.
//
// Trigger every minute via pg_cron (feed_speed_tune.sql §6). fx-prices-5s (REST
// snapshot, currently 3s) stays as the fallback: if this socket is down, FX degrades
// to exactly the pre-stage-3 3-second feed. Weekend: Polygon sends no quotes → no writes.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

// Same universe as fx-prices (app symbol → Polygon C.<FROM>/<TO> quote channel).
const WANT = [
  "EURUSD","GBPUSD","USDJPY","AUDUSD","USDCHF","USDCAD","NZDUSD",
  "EURJPY","EURGBP","GBPJPY","EURAUD","AUDJPY","CHFJPY","EURCHF",
  "USDKRW","USDCNH","USDSGD","USDMXN","XAUUSD","XAGUSD",
];
const chan = (sym: string) => `C.${sym.slice(0, 3)}/${sym.slice(3)}`;
const APP_SYMBOL: Record<string, string> = {};   // "EUR/USD" → "EURUSD"
for (const s of WANT) APP_SYMBOL[`${s.slice(0, 3)}/${s.slice(3)}`] = s;

// Pip size — MUST mirror fx-prices pip() (it produced every FX spr_pts row so far).
function pip(sym: string): number {
  if (sym.endsWith("JPY")) return 0.01;
  if (sym === "XAUUSD") return 0.01;
  if (sym === "XAGUSD") return 0.001;
  return 0.0001;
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

const HOLD_MS = 50_000;        // socket hold per invocation (cron re-invokes every minute)
const PER_SYMBOL_MS = 1_000;   // min gap between DB writes for one symbol

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  // FAIL-CLOSED: no CRON_SECRET → 503; with it, require ?token= (matches stock-stream).
  const CRON_SECRET = Deno.env.get("CRON_SECRET");
  if (!CRON_SECRET) return json({ ok: false, error: "CRON_SECRET not configured (fail-closed)" }, 503);
  if (url.searchParams.get("token") !== CRON_SECRET) return json({ ok: false, error: "unauthorized" }, 401);
  const KEY = Deno.env.get("POLYGON_KEY");
  const SB_URL = Deno.env.get("SUPABASE_URL");
  const SB_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
  if (!KEY) return json({ ok: false, error: "POLYGON_KEY not set" }, 500);
  if (!SB_URL || !SB_KEY) return json({ ok: false, error: "Supabase env missing" }, 500);

  const lastWrite: Record<string, number> = {};
  // 스파이크 워터마크(v1): 1s 스로틀로 버려지던 프레임들의 mid 고저를 누적 → 다음 기록에 포함 후 리셋.
  const wmHi: Record<string, number> = {}, wmLo: Record<string, number> = {};
  let wrote = 0, frames = 0, authErr = "";

  // 초단위 스위프 (2026-07-20 "청산은 초단위로" + 2026-07-22 대기주문 M4.5) — 가격을 쓴 직후
  // fx_sweep_all(SL/TP + 대기주문 매칭)을 돌린다. 1s 스로틀. 실패해도 무해 — 1분 pg_cron 폴백.
  let lastSweep = 0;
  const sweep = async () => {
    const now = Date.now();
    if (now - lastSweep < 1_000) return;
    lastSweep = now;
    try {
      await fetch(`${SB_URL}/rest/v1/rpc/fx_sweep_all`, {
        method: "POST",
        headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
        body: "{}",
      });
    } catch (_e) { /* cron fallback */ }
  };

  const upsert = async (rows: { symbol: string; mid: number; spr_pts: number; tick_hi?: number; tick_lo?: number }[]) => {
    const up = await fetch(`${SB_URL}/rest/v1/prices?on_conflict=symbol`, {
      method: "POST",
      headers: {
        "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(rows),
    });
    if (up.ok) wrote += rows.length;
  };

  const run = async () => {
  await seedSpreads(SB_URL, SB_KEY, WANT);   // 콜드 스타트면 DB 의 직전 스프레드를 이어받는다 (SPREAD-SMOOTH)
  await new Promise<void>((resolve) => {
    let ws: WebSocket | null = null;
    const done = () => { try { ws?.close(); } catch (_e) { /* closed */ } resolve(); };
    const timer = setTimeout(done, HOLD_MS);
    try {
      ws = new WebSocket("wss://socket.polygon.io/forex");
      ws.onopen = () => ws!.send(JSON.stringify({ action: "auth", params: KEY }));
      ws.onmessage = (ev) => {
        try {
          const msgs = JSON.parse(String(ev.data));
          for (const m of Array.isArray(msgs) ? msgs : [msgs]) {
            if (m.ev === "status") {
              if (m.status === "auth_success") ws!.send(JSON.stringify({ action: "subscribe", params: WANT.map(chan).join(",") }));
              if (m.status === "auth_failed") { authErr = m.message || "auth_failed"; clearTimeout(timer); done(); }
              continue;
            }
            if (m.ev !== "C" || !m.p) continue;   // C = currency quote: {p:"EUR/USD", b:bid, a:ask}
            frames++;
            const sym = APP_SYMBOL[m.p]; const b = +m.b, a = +m.a;
            if (!sym || !(b > 0 && a > 0)) continue;
            const now = Date.now();
            const midRaw = Math.round(((a + b) / 2) * 1e6) / 1e6;
            wmHi[sym] = wmHi[sym] == null ? midRaw : Math.max(wmHi[sym], midRaw);   // 워터마크 누적(스킵 프레임 포함)
            wmLo[sym] = wmLo[sym] == null ? midRaw : Math.min(wmLo[sym], midRaw);
            // 스프레드 = 최근 15건 호가의 중앙값 (SPREAD-SMOOTH). 쓰기 제한으로 건너뛰는 호가도 표본에는 넣는다.
            const sprS = sprSmooth(sym, Math.max(0, Math.round((a - b) / pip(sym) * 10) / 10), 15);
            if (lastWrite[sym] && now - lastWrite[sym] < PER_SYMBOL_MS) continue;
            if (sprS == null) continue;   // 표본 3건 미만(직전 스프레드도 못 읽은 콜드 스타트) — 이 종목은 다음 호가에 쓴다. 고저 워터마크는 계속 쌓인다.
            lastWrite[sym] = now;
            const mid = midRaw;
            // PIPS at 0.1 precision (unit unchanged — fx_close reads pips). 호가 한 건의 스프레드가 아니라 중앙값을 쓴다.
            upsert([{ symbol: sym, mid, spr_pts: sprS, tick_hi: wmHi[sym], tick_lo: wmLo[sym] } as any]);
            delete wmHi[sym]; delete wmLo[sym];   // 창 하나짜리 — 기록 후 리셋(유령 발동 금지)
            sweep();   // 새 가격 반영 직후 SL/TP 검사 (1s 스로틀)
          }
        } catch (_e) { /* junk frame */ }
      };
      ws.onerror = () => { clearTimeout(timer); done(); };
      ws.onclose = () => { clearTimeout(timer); resolve(); };
    } catch (_e) { clearTimeout(timer); resolve(); }
  });

  console.log(`fx-stream done — frames:${frames} wrote:${wrote}` + (authErr ? ` · polygon ws: ${authErr}` : ""));   // 이제 응답 본문이 아니라 Logs 탭에서 본다
  if (authErr) return { ok: false, error: "polygon ws: " + authErr + " (plan tier without WS? cron fallback keeps FX at 3s)" };
  return { ok: true, frames, wrote };
  };

  /* ══ ANSWER-FIRST (2026-12-07) — 크론 호출에 바로 답하고, 연결을 붙잡는 일은 뒤에서 한다 ══
     pg_cron 은 net.http_get 으로 요청을 줄에 넣기만 하고, 실제 전송은 pg_net 전송 담당이 **묶음**으로 한다 — 묶음에서
     가장 느린 요청이 끝나야 다음 묶음이 나간다. 이 함수는 50초 동안 답하지 않았기 때문에 매분 정각의 묶음이 타임아웃(5초)까지
     붙잡혔고, 그동안 줄 선 3초 요청(fx-prices · crypto-price)이 못 나가 FX·크립토 가격이 매분 5.5~7.5초 멈췄다
     (운영 확인: net._http_response 에 매분 "Timeout of 5000 ms reached" · prices 의 BTC :59.6 → :07.2).
     인증·환경 검사는 위에서 이미 끝났다. EdgeRuntime 이 없는 환경에서는 예전처럼 끝까지 기다렸다가 결과를 답한다.
     계약: tests/stream-answer-first.test.js */
  const rt = (globalThis as any).EdgeRuntime;
  if (rt && typeof rt.waitUntil === "function") {
    rt.waitUntil(run().catch((e) => console.log("fx-stream: background error " + String(e).slice(0, 160))));
    return json({ ok: true, started: true }, 202);
  }
  const out = await run();
  return json(out, out.ok ? 200 : 502);
});
