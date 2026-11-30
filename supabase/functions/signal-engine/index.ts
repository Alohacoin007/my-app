// Alpexa — signal-engine (Alpi 신호 엔진 2단계 · 2026-11-30 사장님 "2단계 진행해")
// ============================================================================
// 크론이 1시간마다 부른다 (supabase/sql/signals_cron.sql). 하는 일:
//   ① 9종목 일봉을 받는다 — 크립토 = Binance 공개 미러, 주식·FX·금 = Yahoo (sparkline-cache 와 같은 출처, 키 불필요)
//   ② engine.plan() 이 정한 것만 쓴다: 마감된 최신 봉의 신호(하루 하나 · 이미 있으면 무시) + 미채점 신호의 채점
//   ③ 결과 요약을 돌려준다 (종목별 bars · call · warming · stale · graded · error)
// 판단은 전부 engine.js / rules.js (테스트: tests/signals-engine.test.js · signals-rules.test.js · signals-edge.test.js).
// DB 약속(수정·삭제 불가 · 거짓 채점 불가 · 기록 이후 봉으로만 채점)은 signals.sql 트리거가 한 번 더 강제한다.
// 돈과 무관 — signals 테이블에만 쓴다.
// 인증: JWT 대신 CRON_SECRET (?token=) · 미설정이면 503 (fail-closed) — config.toml verify_jwt=false.
// ⚠️ 이 파일은 타입 표기 없이(순수 JS 문법) 쓴다 — 테스트가 Node 에서 가짜 Deno 로 통째로 돌려 본다.
// ============================================================================
import { INSTRUMENTS, RULE_VERSION } from './rules.js';
import { parseBinance, parseYahoo, plan } from './engine.js';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function getJson(url, headers) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
  try { const r = await fetch(url, { headers: headers || {}, signal: c.signal, cache: 'no-store' }); return r.ok ? await r.json() : null; }
  catch (_) { return null; } finally { clearTimeout(t); }
}
async function bars(inst, now) {
  if (inst.source === 'binance') return parseBinance(await getJson(`https://data-api.binance.vision/api/v3/klines?symbol=${inst.ticker}&interval=1d&limit=60`));
  return parseYahoo(await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(inst.ticker)}?range=3mo&interval=1d`,
    { 'User-Agent': 'Mozilla/5.0', 'accept': 'application/json' }), now);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = new URL(req.url);
  const CRON_SECRET = Deno.env.get('CRON_SECRET');
  if (!CRON_SECRET) return json({ ok: false, error: 'CRON_SECRET not configured (fail-closed)' }, 503);
  if (url.searchParams.get('token') !== CRON_SECRET) return json({ ok: false, error: 'unauthorized' }, 401);
  const SB_URL = Deno.env.get('SUPABASE_URL'), SB_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!SB_URL || !SB_KEY) return json({ ok: false, error: 'Supabase env missing' }, 500);
  const H = { 'apikey': SB_KEY, 'Authorization': `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' };
  const REST = `${SB_URL}/rest/v1/signals`;
  const now = Date.now();

  // 지금 상태: 최근 신호 날짜(하루 하나 확인용) + 미채점 신호
  const since = new Date(now - 14 * 86400e3).toISOString().slice(0, 10);
  const recent = await getJson(`${REST}?select=symbol,bar_date&bar_date=gte.${since}`, H);
  const open = await getJson(`${REST}?select=id,symbol,side,price,created_at&outcome=is.null&order=id.asc&limit=500`, H);
  if (!Array.isArray(recent) || !Array.isArray(open)) return json({ ok: false, error: 'cannot read signals table (signals.sql run?)' }, 500);

  const out = [];
  for (const inst of INSTRUMENTS) {
    const p = plan(inst, await bars(inst, now), now, {
      called: new Set(recent.filter((s) => s.symbol === inst.symbol).map((s) => s.bar_date)),
      ungraded: open.filter((s) => s.symbol === inst.symbol),
    });
    const row = { symbol: inst.symbol, bars: p.bars, warming: p.warming, stale: p.stale, error: p.error, call: null, graded: 0, rejects: [] };
    if (p.call) {
      const r = await fetch(`${REST}?on_conflict=symbol,bar_date`, { method: 'POST', headers: { ...H, 'Prefer': 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(p.call) });
      if (r.ok) row.call = `${p.call.side} ${p.call.bar_date}`; else row.rejects.push('call ' + r.status + ' ' + (await r.text()).slice(0, 140));
    }
    for (const g of p.grades) {
      const { id, ...patch } = g;
      const r = await fetch(`${REST}?id=eq.${id}&outcome=is.null`, { method: 'PATCH', headers: { ...H, 'Prefer': 'return=minimal' }, body: JSON.stringify(patch) });
      if (r.ok) row.graded++; else row.rejects.push('grade ' + id + ' ' + r.status + ' ' + (await r.text()).slice(0, 140));
    }
    out.push(row);
  }
  // 요약: 크론 응답(net._http_response)만 봐도 이번 실행이 어땠는지 안다
  const totals = { calls: out.filter((r) => r.call).length, graded: out.reduce((a, r) => a + r.graded, 0),
    warming: out.filter((r) => r.warming).length, stale: out.filter((r) => r.stale).length,
    errors: out.filter((r) => r.error).length, rejects: out.reduce((a, r) => a + r.rejects.length, 0) };
  return json({ ok: true, at: new Date(now).toISOString(), rule: RULE_VERSION, totals, results: out });
});
