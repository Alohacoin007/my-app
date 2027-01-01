#!/usr/bin/env node
// Alpexa — 월말 저녁 경기 실종 핀 (2026-12-31 실사고)
// 표준시로 1일이 되는 순간(베가스 전날 오후 4~5시) 지난달 목록을 안 받아서, 진행 중이던 NFL·NBA·NHL 이 전부 사라졌다.
// 실제 fetchLeague 를 가짜 ESPN(경기를 미국 동부 날짜의 달에 넣는다)으로 돌린다. FEED_SRC 로 다른 버전을 넣어 RED 를 볼 수 있다.
'use strict';
const fs = require('fs'), path = require('path'), mod = require('module');
const { slotGap } = require('./feed-slot-gap');
let failed = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  🔴 ') + m); if (!c) failed++; };
const SRC = fs.readFileSync(process.env.FEED_SRC || path.join(__dirname, '..', 'supabase/functions/sports-games/index.ts'), 'utf8');

console.log('── (A) 지금 경기 대조 (daily-selfcheck) ──');
const LG = { americanfootball_nfl: 'NFL', basketball_nba: 'NBA', icehockey_nhl: 'NHL', basketball_ncaab: 'NCAAB' };
const now = Date.parse('2027-01-01T03:02:00Z');
const E = (away_team, home_team, commence_time) => ({ away_team, home_team, commence_time });
const rows = [   // 그날 밤 sports_odds 실제 값
  { sport: 'basketball_nba', data: [E('Lakers', 'Pelicans', '2027-01-01T01:11:00Z'), E('Knicks', 'Suns', '2027-01-01T02:11:00Z')] },
  { sport: 'icehockey_nhl', data: [E('Rangers', 'Stars', '2027-01-01T02:08:44Z')] },
  { sport: 'basketball_ncaab', data: [E('UCSB', 'Cal Baptist', '2027-01-01T02:02:12Z'), E('Utah Tech', 'Idaho', '2027-01-01T02:02:58Z')] }];
const tomorrow = [{ lg: 'NHL', iso: '2027-01-01T19:00Z' }, { lg: 'NBA', iso: '2027-01-01T22:00Z' }];
const on = [{ lg: 'NBA', iso: '2027-01-01T02:00Z' }, { lg: 'NHL', iso: '2027-01-01T02:00Z' }];
ok(slotGap(rows, tomorrow, now, LG).bad, '내일 경기만 있고 진행 중 경기가 없으면 빨강 (그날 밤 실제 상태)');
ok(!slotGap(rows, tomorrow.concat(on), now, LG).bad, '진행 중 경기가 있으면 초록 (시작 시각이 8~11분 달라도)');
ok(!slotGap(rows, tomorrow.concat(on[0]), now, LG).bad, '한 경기만 빠지면 초록 (연기·취소일 수 있음)');
ok(!slotGap([rows[2]], tomorrow, now, LG).bad, '대학농구만 빠진 것은 설계라 초록');
ok(/slotGap\(rows, all, now, KEY_LG\)/.test(fs.readFileSync(path.join(__dirname, 'daily-selfcheck.js'), 'utf8')), 'daily-selfcheck 가 이 검사를 실제로 쓴다');

const TS = require('./ts-strip-guard');
if (!TS.canStrip) { console.log('── (B) ⏭️  TS 스트립 없음 → 행위 절 생략 (배포 게이트 Node 22 에서 강제)'); process.exit(failed ? 1 : 0); }
const js = mod.stripTypeScriptTypes(SRC, { mode: 'strip' });
const fn = (name) => { const m = new RegExp('(async )?function ' + name + '\\(').exec(js); if (!m) return '';
  const r = /\)\s*\{/g; r.lastIndex = m.index; const q = r.exec(js); let j = q.index + q[0].length - 1, d = 0; for (; j < js.length; j++) { if (js[j] === '{') d++; else if (js[j] === '}' && !--d) break; }
  return js.slice(m.index, j + 1); };

// 가짜 ESPN: 경기는 미국 동부 날짜의 달에만 들어 있다.
const etYM = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).slice(0, 7).replace('-', '');
const team = (homeAway, n) => ({ homeAway, score: '7', team: { abbreviation: n, shortDisplayName: n } });
const ev = (id, date, state) => ({ id, date, status: { type: { state, shortDetail: 'Q2' } }, competitions: [{ competitors: [team('home', 'H' + id), team('away', 'A' + id)] }] });

async function run(nowIso, events, endMs) {
  const t0 = Date.parse(nowIso), asked = [];
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(t0); } static now() { return t0; } }
  const espnFetch = async (u) => { const m = (/dates=(\d{6})&/.exec(u) || [])[1]; asked.push(m || 'plain');
    return { ok: true, status: 200, json: async () => ({ events: events.filter(e => m && etYM(e.date) === m) }) }; };
  const f = new Function('Date', 'espnFetch', 'withUAs', 'mkCore', 'fmtTime', 'DIAG', fn('espnMonths') + '\n' + fn('fetchLeague') + '\nreturn fetchLeague;')(
    D, espnFetch, (d) => d.map(u => ['ua', u, {}]), () => ({ spread: [], total: [], ml: [], real: false }), (x) => x, []);
  const out = []; await f({ lg: 'NFL', sport: 'Football', path: 'football/nfl' }, out, endMs);
  return { ids: out.map(g => g.gid.replace('NFL_', '')), asked, live: out.filter(g => g.live).length };
}
(async () => {
  console.log('── (B) 실제 fetchLeague ──');
  const nye = [ev('nye', '2027-01-01T01:15Z', 'in'), ev('sun', '2027-01-03T18:00Z', 'pre')];
  let r = await run('2027-01-01T03:02:00Z', nye);
  ok(r.ids.includes('nye') && r.live === 1, `12/31 저녁 7시(베가스): 진행 중인 경기가 목록에 있다 (요청한 달 ${r.asked})`);
  ok(r.ids.includes('sun'), '다음 달 경기도 그대로 있다');
  r = await run('2027-01-01T00:00:30Z', nye); ok(r.ids.includes('nye'), '표준시 1일 00:00 직후에도 안 사라진다');
  r = await run('2027-01-01T06:30:00Z', nye); ok(r.ids.includes('nye'), '베가스 밤 10시 30분에도 남아 있다');
  const oct = [ev('pdt', '2026-11-01T02:30Z', 'in')];
  r = await run('2026-11-01T03:00:00Z', oct); ok(r.ids.includes('pdt'), '서머타임 달(10/31 저녁)도 같다');
  r = await run('2027-01-15T03:00:00Z', []); ok(r.asked.slice(0, 2).join() === '202701,plain', `평소에는 요청이 늘지 않는다 (${r.asked})`);
  r = await run('2027-01-01T13:00:00Z', nye); ok(r.asked[0] === '202701', '1일 낮부터는 지난달을 더 받지 않는다');
  const far = Date.parse('2027-03-01T00:00:00Z'); r = await run('2027-01-01T03:02:00Z', [ev('mar', '2027-03-01T20:00Z', 'pre')], far);
  ok(r.ids.includes('mar'), `가장 먼 경기(60일)도 잘리지 않는다 (${r.asked})`);
  r = await run('2027-01-01T03:02:00Z', [ev('end', '2027-01-01T01:15Z', 'post'), ev('old', '2026-12-20T18:00Z', 'pre')]);
  ok(!r.ids.length, '끝난 경기와 지난 경기는 들어오지 않는다');
  console.log(failed ? `\n🔴 feed-month-edge FAIL — ${failed}건` : '\n🟢 feed-month-edge 통과'); process.exit(failed ? 1 : 0);
})();
