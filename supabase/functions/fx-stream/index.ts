// Alpexa — fx-stream (stage 3: sub-second FX, zero new cost)
// The paid Polygon Currencies plan already includes the REAL-TIME forex websocket —
// this pump holds it until 1s before the next minute (reconnecting if dropped) and upserts each quote into the shared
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

/* ══ HOLD-TO-BOUNDARY (2026-12-07) — 연결을 "시작부터 50초"가 아니라 **다음 분 정각 1초 전까지** 붙잡는다 ══
   예전: 50초 뒤에 놓았다 → 매분 :51 ~ 다음 분 :01 의 약 10초는 실시간 연결이 없고 3초 폴백(fx-prices)만 돌았다.
   지금: 놓는 시각 = 다음 분 정각 − 1초. 다음 호출은 정각 뒤에 오므로 두 연결이 겹치지 않는다(Polygon 은 동시 연결 1개).
         분 중간에 끊기면 1초 뒤 다시 붙는다 — 남은 시간이 5초 이상일 때만, 한 호출에서 최대 6번(끝없는 재시도 금지).
         인증 실패는 다시 시도하지 않는다. 늦게 불려 남은 시간이 5초 미만이면 연결하지 않는다(폴백이 맡는다).
   계약: tests/fx-stream-hold.test.js */
const HANDOFF_MS = 1_000;      // 다음 분 정각 이만큼 전에 연결을 놓는다
const MIN_HOLD_MS = 5_000;     // 남은 시간이 이보다 짧으면 (다시) 연결하지 않는다
const RETRY_MS = 1_000;        // 끊긴 뒤 다시 연결하기까지
const MAX_CONNECTS = 6;        // 한 호출에서 연결 시도 상한
function holdUntil(now: number): number { return Math.floor(now / 60_000) * 60_000 + 60_000 - HANDOFF_MS; }
/* ══ /HOLD-TO-BOUNDARY ══ */
const PER_SYMBOL_MS = 1_000;   // min gap between DB writes for one symbol

/* ══ BACKPRESSURE (2026-12-08) — DB 가 느려지면 요청을 쌓지 않는다 ══
   예전: upsert() · sweep() 을 기다리지 않고 "1초에 한 번"이라는 시간 간격으로만 조절했다. DB 가 답을 안 하면
         20종목 × 매초 쓰기 + 매초 스위프가 끝나지 않은 채 계속 쌓였다(30초에 630건 · 상한도 시간 제한도 없음) — 느려진 DB 를 더 누른다.
         (2026-12-07 22:25~ 베가스 Supabase 전체 무응답 뒤에 찾았다. 그 사건의 원인이었는지는 검증 전이지만 구조 결함은 사실.)
   지금: 종목마다 쓰기는 한 번에 하나(= 전체 최대 20건) · 스위프는 한 번에 하나. 요청은 4초(스위프 8초) 안에 안 끝나면 끊는다.
         (전체 상한을 종목 수보다 작게 두면 안 된다 — 호가는 한 프레임에 여러 종목이 같이 와서, DB 가 멀쩡해도 뒤 종목이 밀린다.)
         실패(시간 초과 · 5xx)가 나면 5초 쉰다 — 그동안 새 요청 0. 건너뛴 동안의 고저(tick_hi/lo)는 버리지 않고 다음 줄에 싣는다.
   DB 가 정상이면 동작은 예전과 같다. 계약: tests/fx-stream-backpressure.test.js */
const MAX_INFLIGHT = WANT.length;  // 동시에 끝나지 않은 쓰기 요청 상한 = 종목 수(20) — 종목당 하나
const WRITE_TIMEOUT_MS = 4_000;    // 쓰기 한 건의 시간 제한
const SWEEP_TIMEOUT_MS = 8_000;    // 스위프 한 건의 시간 제한
const COOLDOWN_MS = 5_000;         // 실패 뒤 쉬는 시간
/* ══ /BACKPRESSURE ══ */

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
  // BACKPRESSURE 상태
  const busy: Record<string, boolean> = {};   // 그 종목의 쓰기가 아직 안 끝났다
  let inflight = 0, sweeping = false, pauseUntil = 0, skipped = 0, fails = 0;
  // 시간 제한이 있는 fetch — 안 끝나면 끊는다(AbortController). 실패·5xx 면 잠깐 쉰다.
  const timed = async (url: string, init: RequestInit, ms: number): Promise<Response | null> => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch(url, { ...init, signal: ac.signal });
      if (r.status >= 500) { fails++; pauseUntil = Date.now() + COOLDOWN_MS; }
      return r;
    } catch (_e) { fails++; pauseUntil = Date.now() + COOLDOWN_MS; return null; }
    finally { clearTimeout(t); }
  };

  // 초단위 스위프 (2026-07-20 "청산은 초단위로" + 2026-07-22 대기주문 M4.5) — 가격을 쓴 직후
  // fx_sweep_all(SL/TP + 대기주문 매칭)을 돌린다. 1s 스로틀. 실패해도 무해 — 1분 pg_cron 폴백.
  let lastSweep = 0;
  const sweep = async () => {
    const now = Date.now();
    if (now - lastSweep < 1_000) return;
    if (sweeping || now < pauseUntil) return;   // BACKPRESSURE: 한 번에 하나 · 쉬는 동안은 보내지 않는다 (1분 pg_cron 폴백이 맡는다)
    lastSweep = now; sweeping = true;
    try {
      await timed(`${SB_URL}/rest/v1/rpc/fx_sweep_all`, {
        method: "POST",
        headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
        body: "{}",
      }, SWEEP_TIMEOUT_MS);
    } finally { sweeping = false; }
  };

  const upsert = async (rows: { symbol: string; mid: number; spr_pts: number; tick_hi?: number; tick_lo?: number }[]) => {
    const sym = rows[0].symbol;
    busy[sym] = true; inflight++;   // BACKPRESSURE: 이 종목은 이 요청이 끝날 때까지 새로 쓰지 않는다
    try {
      const up = await timed(`${SB_URL}/rest/v1/prices?on_conflict=symbol`, {
        method: "POST",
        headers: {
          "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}`,
          "Content-Type": "application/json",
          "Prefer": "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(rows),
      }, WRITE_TIMEOUT_MS);
      if (up && up.ok) wrote += rows.length;
    } finally { busy[sym] = false; inflight--; }
  };

  const run = async () => {
  await seedSpreads(SB_URL, SB_KEY, WANT);   // 콜드 스타트면 DB 의 직전 스프레드를 이어받는다 (SPREAD-SMOOTH)
  const until = holdUntil(Date.now());       // 놓는 시각 (HOLD-TO-BOUNDARY)
  let connects = 0;
  while (!authErr && connects < MAX_CONNECTS && until - Date.now() >= MIN_HOLD_MS) {
  connects++;
  await new Promise<void>((resolve) => {
    let ws: WebSocket | null = null;
    const done = () => { try { ws?.close(); } catch (_e) { /* closed */ } resolve(); };
    const timer = setTimeout(done, Math.max(0, until - Date.now()));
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
            // BACKPRESSURE: 쉬는 중이거나 · 이 종목의 앞 쓰기가 안 끝났거나 · 전체 상한이면 지금은 쓰지 않는다. 고저 워터마크는 계속 쌓여 다음 줄에 실린다.
            if (now < pauseUntil || busy[sym] || inflight >= MAX_INFLIGHT) { skipped++; continue; }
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
  // 끊겼는데 시간이 남았으면 잠깐 쉬고 다시 붙는다 (남은 시간·횟수는 while 조건이 다시 본다)
  if (!authErr && connects < MAX_CONNECTS && until - Date.now() >= MIN_HOLD_MS + RETRY_MS) await new Promise<void>((z) => setTimeout(z, RETRY_MS));
  else break;
  }

  console.log(`fx-stream done — frames:${frames} wrote:${wrote} connects:${connects} skipped:${skipped} fails:${fails}` + (authErr ? ` · polygon ws: ${authErr}` : ""));   // 이제 응답 본문이 아니라 Logs 탭에서 본다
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
