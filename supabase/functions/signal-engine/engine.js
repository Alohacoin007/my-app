// Alpexa — Alpi 신호 엔진: 데이터 읽기 + 이번 실행의 계획 (순수 함수 · 2026-11-30 2단계)
// ============================================================================
// index.ts(Edge)는 시세를 받아 와서 여기 plan() 이 돌려준 것만 DB 에 쓴다. 판단은 전부 이 파일과 rules.js 에.
// 증명: tests/signals-engine.test.js · tests/signals-rules.test.js · DB 쪽 약속은 supabase/sql/signals.sql 트리거가 다시 강제.
// ============================================================================
import { decide, grade, completedBars, pickExitBar, RULE_VERSION } from './rules.js';

export const STALE_MS = 5 * 86400e3;          // 최신 마감봉이 이보다 오래되면 데이터 문제 — 신호를 내지 않는다
const utcDate = (ms) => new Date(ms).toISOString().slice(0, 10);

// Binance klines: [openTime, open, high, low, close, volume, closeTime, ...] → {open, close, c}
export function parseBinance(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map((k) => ({ open: +k[0], close: +k[6] + 1, c: +k[4] }))
    .filter((b) => isFinite(b.open) && isFinite(b.close) && isFinite(b.c) && b.c > 0);
}

// Yahoo chart (interval=1d): timestamp[] = 봉 시작(초) · close[] (빈 값 null 가능).
// 지난 봉의 마감 = 다음 봉 시작(보수적). 마지막 봉의 마감 = 오늘 정규장 끝(그 봉이 오늘 장이면) ·
// 오늘 장 밖이고 시작한 지 24시간이 지났으면 그 날은 끝났다(Yahoo 가 응답마다 다음 봉을 줬다 안 줬다 해도 같은 답) · 그 밖엔 마감 전.
export function parseYahoo(json, nowMs) {
  const r = json && json.chart && Array.isArray(json.chart.result) ? json.chart.result[0] : null;
  const ts = r && Array.isArray(r.timestamp) ? r.timestamp : [];
  const cl = r && r.indicators && r.indicators.quote && r.indicators.quote[0] ? r.indicators.quote[0].close || [] : [];
  const reg = r && r.meta && r.meta.currentTradingPeriod ? r.meta.currentTradingPeriod.regular : null;
  const out = [];
  for (let i = 0; i < ts.length; i++) {
    const c = cl[i];
    if (typeof c !== 'number' || !isFinite(c) || c <= 0) continue;
    const open = ts[i] * 1000;
    let close;
    if (i + 1 < ts.length) close = ts[i + 1] * 1000;
    else if (reg && isFinite(reg.start) && isFinite(reg.end) && ts[i] >= reg.start && ts[i] < reg.end) close = reg.end * 1000;
    else if (nowMs - open >= 86400e3) close = open + 86400e3;   // 오늘 장 밖 + 시작 24시간+ = 이미 끝난 날 (2026-11-30 USDJPY 이중 신호)
    else close = Infinity;                       // 모른다 → 마감 전으로 본다 (서두르지 않는다)
    out.push({ open, close, c });
  }
  return out;
}

// 한 종목의 이번 실행 계획.
//   state.called   = 이미 신호가 있는 bar_date 들 (Set)
//   state.ungraded = 아직 채점 안 된 신호들 [{id, side, price, created_at}]
export function plan(inst, bars, nowMs, state) {
  const done = completedBars(bars, nowMs).sort((a, b) => a.open - b.open);
  const res = { symbol: inst.symbol, call: null, warming: false, stale: false, error: null, bars: done.length, grades: [] };
  if (!done.length) { res.error = 'no data'; }
  else {
    const last = done[done.length - 1];
    const d = decide(done.map((b) => b.c));
    if (d.warming) res.warming = true;
    else if (nowMs - last.close > STALE_MS) res.stale = true;
    else if (!d.side) res.error = d.error || 'no decision';
    else {
      const barDate = utcDate(last.open);
      // 신호는 시간 순으로만: 그 종목의 가장 최근 신호 날짜보다 새 봉일 때만 (같은 날 = 하루 하나 · 옛 봉 = 되돌아가기 금지)
      const newest = [...state.called].sort().pop();
      if (!newest || barDate > newest) {
        res.call = { symbol: inst.symbol, room: inst.room, bar_date: barDate, side: d.side, price: d.price,
          ma20: d.ma20, mom5: d.mom5, reason: d.reason, rule_version: RULE_VERSION };
      }
    }
  }
  for (const s of state.ungraded || []) {
    const ex = pickExitBar(done, new Date(s.created_at).getTime(), nowMs);
    if (!ex) continue;
    res.grades.push({ id: s.id, exit_price: ex.c, exit_bar_open: new Date(ex.open).toISOString(),
      exit_bar_date: utcDate(ex.open), outcome: grade(s.side, +s.price, ex.c) });
  }
  return res;
}
