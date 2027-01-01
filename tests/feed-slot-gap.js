// 지금 진행 중이거나 곧 시작할 경기(90분 전 ~ 3시간 뒤)가 live_games 에 있는지 프로바이더와 대조한다. 순수 함수.
// NCAAB 제외: ESPN 기본 목록은 주요 팀만이고, Odds 전용 경기는 시작하면 목록에서 빠지는 것이 설계다.
// 시각 오차 35분: 프로바이더는 시작된 경기의 commence_time 을 실제 시작 시각으로 바꾼다 (실측 7~16분).
'use strict';
function slotGap(rows, games, now, KEY_LG) {
  const ev = [], used = new Set(), miss = [];
  (rows || []).forEach(r => { const lg = KEY_LG[r.sport]; if (!lg || lg === 'NCAAB') return;
    (Array.isArray(r.data) ? r.data : []).forEach(e => { const t = Date.parse(e && e.commence_time || '');
      if (t >= now - 90 * 60e3 && t <= now + 3 * 3600e3) ev.push({ lg, t, nm: `${e.away_team} @ ${e.home_team}` }); }); });
  ev.sort((a, b) => a.t - b.t).forEach(e => {
    let best = -1, gap = 35 * 60e3 + 1;
    (games || []).forEach((g, i) => { if (!g || g.lg !== e.lg || used.has(i)) return;
      const d = Math.abs(Date.parse(g.iso || '') - e.t); if (d < gap) { gap = d; best = i; } });
    if (best < 0) miss.push(`${e.lg} ${e.nm}`); else used.add(best);
  });
  // 한 경기만 빠진 것은 연기·취소일 수 있다. 둘 이상이면서 절반 이상일 때만 고장으로 본다.
  return { n: ev.length, miss, bad: miss.length >= 2 && miss.length * 2 >= ev.length };
}
module.exports = { slotGap };
