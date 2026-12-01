// Alpexa — 운영 알림 메일 (신규 가입 · 입금 신청 · 출금 신청) → 운영자 한 명에게.
// 2026-12-01 사장님 "신규가입자 알림 출금 입금 알림을 … 으로 보내".
//
// 부르는 곳 = DB 트리거뿐 (supabase/sql/ops_notify.sql): players INSERT · requests INSERT(deposit/withdraw, pending).
// 이 함수는 **메일만 보낸다** — DB 를 읽지도 쓰지도 않는다 (Supabase 클라이언트 없음). 돈 이동 0.
// 손님 흐름과 무관: 트리거는 비동기(pg_net)이고 실패를 삼킨다 → 알림이 죽어도 가입·신청은 그대로 된다.
// 같은 건이 두 번 불려도 메일은 한 통: Resend Idempotency-Key = ops-<kind>-<행 id>.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY     — 기존 것 (send-welcome 과 같은 키)
//   CRON_SECRET        — 기존 것. 트리거가 ?token= 으로 넘긴다. 없으면 fail-closed(503).
//   OPS_NOTIFY_EMAIL   — 받는 주소 (필수 권장). 없으면 기존 감시 알림 주소 ALERT_EMAIL 을 쓴다. 둘 다 없으면 보내지 않는다(503).
// 대시보드에서 이 함수의 "Verify JWT" 는 OFF (다른 크론 함수와 같다 — 관문은 위 CRON_SECRET).
// Deploy: supabase functions deploy ops-notify   (사장님 실행 — 자동 배포 허용목록 밖)

import { build } from './format.js';

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const SECRET = Deno.env.get("CRON_SECRET") || "";
const TO = (Deno.env.get("OPS_NOTIFY_EMAIL") || Deno.env.get("ALERT_EMAIL") || "").trim();
const FROM = Deno.env.get("OPS_NOTIFY_FROM") || "Alpexa-FX Ops <info@alpexa-sports.com>";

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req: Request): Promise<Response> => {
  if (!SECRET) return json({ ok: false, error: "gate secret not configured" }, 503);          // fail-closed
  if (!RESEND_API_KEY) return json({ ok: false, error: "resend key not configured" }, 503);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(TO)) return json({ ok: false, error: "recipient not configured" }, 503);
  const token = new URL(req.url).searchParams.get("token") || req.headers.get("x-ops-token") || "";
  if (token !== SECRET) return json({ ok: false, error: "forbidden" }, 403);
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);

  let p: Record<string, unknown> = {};
  try { p = await req.json(); } catch (_) { return json({ ok: false, error: "bad json" }, 400); }
  const m = build(p);
  if (!m) return json({ ok: false, error: "unknown kind or missing id" }, 400);

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": m.key },
    body: JSON.stringify({ from: FROM, to: [TO], subject: m.subject, html: m.html }),   // 받는 사람은 항상 운영자 한 명 — payload 로 못 바꾼다
  });
  return json({ ok: res.ok, status: res.status, key: m.key }, res.ok ? 200 : 502);
});
