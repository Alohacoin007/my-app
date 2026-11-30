// Alpexa — Alpi 신호 엔진 규칙 v0 (2026-11-30 사장님 "신호 엔진 진행해")
// ============================================================================
// 이 파일 하나가 진실이다: 서버 엔진(signal-engine/index.ts)과 테스트(tests/signals-rules.test.js)가 같이 쓴다.
// 외부 의존 0 · 순수 함수만 (Deno Edge 와 Node 둘 다에서 그대로 import).
//
// 판단 (마감된 일봉만, 오래된 것 → 최근 순):
//   20개 미만 → 신호 없음 (화면: Warming up)
//   종가 > 20일 평균 && 종가 > 5일 전 종가 → BUY
//   종가 < 20일 평균 && 종가 < 5일 전 종가 → SELL
//   그 외 → WAIT
// 채점: 신호를 기록한 시각 **이후에 시작한** 첫 마감 일봉의 종가와 비교 — 늦게 기록돼도 이미 본 움직임으로는
//   채점할 수 없다(DB 트리거도 같은 규칙을 강제: supabase/sql/signals.sql).
// 규칙을 바꾸면 RULE_VERSION 을 올린다 — 신호마다 어느 규칙이 냈는지 기록된다.
// ============================================================================

export const RULE_VERSION = 'v0-ma20-mom5';
export const MIN_BARS = 20;

// 9종목 — 방(room) · 데이터 출처 · 출처의 티커. 크립토 = Binance 공개 미러, 주식·FX·금 = Yahoo (sparkline-cache 와 같은 출처).
export const INSTRUMENTS = [
  { symbol: 'NVDA',   room: 'stocks', name: 'NVIDIA',        source: 'yahoo',   ticker: 'NVDA' },
  { symbol: 'SPCX',   room: 'stocks', name: 'SpaceX',        source: 'yahoo',   ticker: 'SPCX' },
  { symbol: 'ANT',    room: 'stocks', name: 'Anthropic',     source: 'yahoo',   ticker: 'ANT' },
  { symbol: 'BTC',    room: 'crypto', name: 'Bitcoin',       source: 'binance', ticker: 'BTCUSDT' },
  { symbol: 'ETH',    room: 'crypto', name: 'Ethereum',      source: 'binance', ticker: 'ETHUSDT' },
  { symbol: 'SOL',    room: 'crypto', name: 'Solana',        source: 'binance', ticker: 'SOLUSDT' },
  { symbol: 'EURUSD', room: 'forex',  name: 'Euro / Dollar', source: 'yahoo',   ticker: 'EURUSD=X' },
  { symbol: 'USDJPY', room: 'forex',  name: 'Dollar / Yen',  source: 'yahoo',   ticker: 'USDJPY=X' },
  { symbol: 'XAUUSD', room: 'forex',  name: 'Gold',          source: 'yahoo',   ticker: 'GC=F' },
];

const r8 = (x) => Math.round(x * 1e8) / 1e8;

// 마감된 봉만 남긴다. bar = { open: ms, close: ms, c: 종가 }
export function completedBars(bars, nowMs) {
  return (bars || []).filter((b) => b && isFinite(b.open) && isFinite(b.close) && b.close <= nowMs);
}

// closes: 마감된 일봉 종가 (오래된 → 최근)
export function decide(closes) {
  const c = closes || [];
  if (c.length < MIN_BARS) return { side: null, warming: true };
  if (!c.every((x) => typeof x === 'number' && isFinite(x) && x > 0)) return { side: null, warming: false, error: 'bad data' };
  const last = c[c.length - 1];
  const ma20 = r8(c.slice(-20).reduce((a, b) => a + b, 0) / 20);
  const mom5 = r8(last - c[c.length - 6]);
  const above = last > ma20, below = last < ma20;
  let side = 'WAIT', reason = 'Mixed signs — the price and its recent trend disagree, so Alpi waits.';
  if (above && mom5 > 0) { side = 'BUY'; reason = 'The price is above its 20-day average and has been rising for 5 days.'; }
  else if (below && mom5 < 0) { side = 'SELL'; reason = 'The price is below its 20-day average and has been falling for 5 days.'; }
  return { side, warming: false, price: r8(last), ma20, mom5, reason };
}

export function grade(side, price, exit) {
  if (side === 'WAIT') return 'SKIP';
  if (exit === price) return 'FLAT';
  if (side === 'BUY') return exit > price ? 'RIGHT' : 'WRONG';
  if (side === 'SELL') return exit < price ? 'RIGHT' : 'WRONG';
  return null;
}

// 채점에 쓸 봉: 기록 시각(createdMs) 이후에 **시작한** 첫 봉. 그 봉이 아직 마감 전이면 null (채점 보류).
export function pickExitBar(bars, createdMs, nowMs) {
  const next = (bars || []).filter((b) => b && b.open >= createdMs).sort((a, b) => a.open - b.open)[0];
  if (!next || next.close > nowMs) return null;
  return next;
}
