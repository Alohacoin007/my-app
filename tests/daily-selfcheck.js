#!/usr/bin/env node
// Alpexa — 일일 자가검진 (2026-07-19 사장님 지시: "알림은 사후 — 니가 매일 자체 확인해라")
//
// 아침·저녁 루틴이 이 한 방으로 돈다. 커버(사장님 지정 4종 + 시세):
//   ① 스케줄·오즈 — 오늘/내일 경기 수, 실배당/잠금, 가짜라인 노출 여부 (live_games)
//   ② 주문·결제·미청산 — sports-audit(C1~C9) verdict + 미정산 건수/최대 노출/홀드
//   ②b PAMM 펀드 — 유령 open 행·유닛 불변식·롤오버 잠김 (pamm_health)
//   ③ 시세 라이브니스 — 서버 prices 크립토 갱신 주기 실측 (3s 스펙)
// 원칙: 전부 읽기 전용. 돈/쓰기 0. RED가 하나라도 있으면 exit 1 (루틴이 원인 추적 모드로).
// 토큰: WELCOME_SECRET(이미 repo 공개·실고객 전 교체 예정 — 리마인드 등록됨). env로 덮어쓰기 가능.
'use strict';
const URL = process.env.ALPEXA_URL || 'https://grxnbgtfnaayeluenvqh.supabase.co';
const KEY = process.env.ALPEXA_ANON || 'sb_publishable_ow1DihBdAAvNtnb1H0Kojw_7vbeMKFu';
const AUDIT_TOKEN = process.env.ALPEXA_AUDIT_TOKEN || 'alpexa-welcome-2026';
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
// 요청마다 시간 상한 + 검진 전체 상한 (2026-11-21 DB 4시간 장애: 상한이 없어 검진이 끝나지 않았다 —
// 빨강도 초록도 못 냈고, 같은 스크립트를 도는 GitHub 무음 게이트는 매달린 채 메일도 못 보낸다).
// 핀: tests/selfcheck-timeout.test.js (답 안 하는 서버를 세워 실제로 돌려 본다).
const REQ_MS = +process.env.ALPEXA_SELFCHECK_TIMEOUT_MS || 20000;
const TOTAL_MS = +process.env.ALPEXA_SELFCHECK_TOTAL_MS || 150000;
const _fetch = globalThis.fetch;
const fetch = (u, o) => _fetch(u, Object.assign({ signal: AbortSignal.timeout(REQ_MS) }, o || {}))
  .catch((e) => { throw (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) ? new Error(`응답 없음 — 시간 초과 ${Math.round(REQ_MS / 1000)}초`) : e; })
  // 서버 오류(5xx)는 여기서 한 번에 원인으로 바꾼다 (2026-11-25~26 DB 18시간 장애).
  // 그때 Cloudflare 522(HTML)·PostgREST 503 PGRST002(JSON)를 각 점검이 제각각 읽어서
  // PAMM·RUM 은 "미배포 — SQL 실행 대기"(거짓 안내), 나머지는 "Unexpected token '<'"·"map is not a function" 을 냈다.
  // REST 5xx = DB 가 답을 못 함. 그 밖(Edge)은 JSON 오류 본문이면 상세가 들어 있으니 그대로 넘긴다.
  // 핀: tests/selfcheck-5xx.test.js
  .then(async (r) => {
    if (r.status < 500) return r;
    const isJson = /json/i.test(r.headers.get('content-type') || '');
    if (!String(u).includes('/rest/v1/') && isJson) return r;
    let code = '';
    if (isJson) { try { code = ' ' + ((await r.clone().json()).code || ''); } catch (_) {} }
    throw new Error(`${String(u).includes('/rest/v1/') ? 'DB 응답 불가' : '서버 연결 불가'} — HTTP ${r.status}${code.trim() ? code : ''}`);
  });
setTimeout(() => {
  console.log(`  🔴 전체 상한 ${Math.round(TOTAL_MS / 1000)}초 초과 — 서버가 응답하지 않아 검진을 끝내지 못했다`);
  console.log('\n🔴 자가검진 중단 (응답 없음)'); process.exit(1);
}, TOTAL_MS).unref();
let red = 0;
const flag = (bad, line) => { console.log((bad ? '  🔴 ' : '  ✅ ') + line); if (bad) red++; };

const vegasYMD = (t) => new Date(t - 7 * 3600e3).toISOString().slice(0, 10);   // PDT
const { slotGap } = require('./feed-slot-gap');
function oddsStatus(g) {
  if (g.lg === 'GOLF') { const oc = g.outright || []; return (g.oddsReal === true && oc.length >= 2) ? 'REAL' : 'LOCK'; }
  if (g.lg === 'SOC') { const tw = g.threeWay || []; if (tw.length < 3) return 'LOCK'; return g.oddsReal === true ? 'REAL' : (+tw[1].am === 230 ? 'FAKE' : 'REAL'); }
  const ml = g.ml || []; if (ml.length < 2) return 'LOCK';
  // 🚨 판정 기준 (2026-08-27 오탐 수정). 예전엔 **머니라인 숫자 두 개만** 보고
  //    (-140,120)이면 가짜로 몰았다. 그런데 -140/+120 은 실제로 흔한 NFL 라인이라
  //    진짜 북메이커 가격이 매번 🚨로 잡혔다 (Patriots @ Browns 실측: spread ±2.5 @
  //    -105/-105, total 34.5 @ -113/-102 — 명백한 실배당인데 빨강). 정상 상태에 울리는
  //    경보는 무시당하고, 그러면 진짜 가짜라인까지 같이 묻힌다.
  //  · 권위는 서버의 oddsReal 이다 — place_bet 이 이 플래그로 leg 를 수락/거절한다.
  //  · 그래도 "서버가 실배당이라 하는데 실은 조작된 기본값"인 경우를 위한 카나리아는 남긴다:
  //    옛 가짜 라인의 **완전한 지문**(ml -140/120 + spread ±3.5 둘 다 -110 + total 45.5
  //    둘 다 -110)이 전부 맞을 때만 가짜로 본다. 하나라도 다르면 진짜 북이다.
  //  · 반대로 oddsReal 이 아닌데 **가격이 노출돼 있으면** 그 자체가 이상 → 🚨.
  const am = (x) => +((x || {}).am);
  const pair = (arr, v, j) => Array.isArray(arr) && arr.length >= 2 &&
    Math.abs(Math.abs(parseFloat(String(arr[0].ln).replace(/[^\d.]/g, ''))) - v) < 1e-9 &&
    am(arr[0]) === j && am(arr[1]) === j;
  const a = am(ml[0]), b = am(ml[1]);
  const mlPlaceholder = (a === -140 && b === 120) || (a === 120 && b === -140);
  if (g.oddsReal === true) {
    const full = mlPlaceholder && pair(g.spread, 3.5, -110) && pair(g.total, 45.5, -110);
    return full ? 'FAKE' : 'REAL';     // 지문이 전부 맞을 때만 가짜 (숫자 두 개로는 판정 안 함)
  }
  return 'FAKE';                        // oddsReal 아닌데 가격 노출 = 잠겨야 할 게 안 잠김
}

(async () => {
  console.log('══ ALPEXA 일일 자가검진 ══  (' + new Date().toISOString() + ')');

  // ── ① 스케줄 · 오즈 ──
  try {
    const r = await fetch(`${URL}/rest/v1/live_games?id=eq.all&select=data,updated_at`, { headers: H });
    const row = (await r.json())[0]; const all = row.data || [];
    const ageMin = Math.round((Date.now() - Date.parse(row.updated_at)) / 60000);
    // ⚠️ 나이만 보면 **빈 피드를 못 잡는다** (2026-08-19 실측 사고): sports-games 가 상류(ESPN)
    //    실패 후 sticky 이월분 2경기만으로 441경기 행을 덮어썼는데, 크론은 계속 돌아 updated_at 은
    //    1분 전이었다 → 신선도 검사는 내내 🟢. 고객 스포츠북은 비어 있었는데 우리는 몰랐다.
    //    **내용(경기 수)까지** 본다. 4개 리그 7일 창에서 20경기 미만이면 시즌 무관하게 붕괴다.
    const BLACKOUT_FLOOR = 20;
    flag(ageMin > 10, `피드 신선도: live_games ${all.length}경기 · ${ageMin}분 전 갱신` + (ageMin > 10 ? ' — 크론 확인 필요' : ''));
    flag(all.length < BLACKOUT_FLOOR,
      `피드 내용: ${all.length}경기` + (all.length < BLACKOUT_FLOOR
        ? ` — 🚨 블랙아웃 (기준 ${BLACKOUT_FLOOR}경기 미만). 크론은 돌지만 빈 목록을 쓰고 있다 → sports-games 상류(ESPN) 확인`
        : ' (블랙아웃 아님)'));
    // 🔀 독립 출처 대조 (2026-09-16 실사고). 20경기 바닥은 **자기 정합성**이라 축소를 못 잡았다:
    //    ESPN 범위 400 으로 484→113→16 경기까지 줄었는데 UTC 날짜가 바뀌어 오늘 NFL 16 이 들어오자
    //    30경기로 바닥을 넘어 🟢 — 정상의 6% 인 피드가 "이상무" 였다. 프로바이더(sports_odds)가
    //    앞 8일에 가격을 낸 경기 수를 리그별 **기대치**로 삼아 live_games 와 대조한다. 두 출처가
    //    독립이라 우리 피드가 줄면 반드시 벌어진다. 판정: 기대 ≥10 인 리그에서 실제 < 기대의 50%.
    //    (축구는 **우리가 ESPN 에서 실제로 받는 4개 리그 키만** — 다른 soccer_* 키는 미취급이라 기대치가
    //     부풀어 오탐. 2026-09-16 아침 실측: 프로바이더 MLS 15·EPL 10 vs live_games SOC 2 — 이것도 축소였다.)
    try {
      const KEY_LG = { americanfootball_nfl: 'NFL', americanfootball_nfl_preseason: 'NFL', basketball_nba: 'NBA', basketball_ncaab: 'NCAAB', baseball_mlb: 'MLB', icehockey_nhl: 'NHL',
        soccer_epl: 'SOC', soccer_usa_mls: 'SOC', soccer_uefa_champs_league: 'SOC', soccer_fifa_world_cup: 'SOC' };
      const ro = await fetch(`${URL}/rest/v1/sports_odds?select=sport,data`, { headers: H });
      const rows = ro.ok ? await ro.json() : [];
      const now = Date.now(), hi = now + 8 * 86400e3, expect = {}, have = {};
      rows.forEach(r => { const lg = KEY_LG[r.sport]; if (!lg) return;
        (Array.isArray(r.data) ? r.data : []).forEach(e => { const t = Date.parse(e && e.commence_time || ''); if (t > now && t <= hi) expect[lg] = (expect[lg] || 0) + 1; }); });
      all.forEach(g => { const t = Date.parse(g.iso || ''); if (expect[g.lg] != null && t > now - 6 * 3600e3 && t <= hi) have[g.lg] = (have[g.lg] || 0) + 1; });
      const short = Object.keys(expect).filter(lg => expect[lg] >= 10 && (have[lg] || 0) < expect[lg] * 0.5);
      const parts = Object.keys(expect).sort().map(lg => `${lg} ${have[lg] || 0}/${expect[lg]}`);
      if (!rows.length) flag(false, '피드 대조: sports_odds 읽기 불가 — 검사 불가 (정상 아님)');
      else flag(short.length > 0, `피드 대조(live_games/프로바이더 8일): ` + (parts.join(' · ') || '기대치 없음') +
        (short.length ? ` — 🚨 ${short.join(',')} 가 프로바이더 기대치의 절반 미만 → sports-games 상류(ESPN URL 모양·배포 버전) 확인` : ''));
      // 🏟️ 지금 진행 중·곧 시작할 경기가 목록에 있나 (2026-12-31 실사고). 위 대조는 앞 8일 **합계**라, 월말 저녁에
      //    진행 중이던 경기가 전부 빠져도 다음 날 경기 수로 초록이었다.
      if (rows.length) { const s = slotGap(rows, all, now, KEY_LG);
        flag(s.bad, `지금 경기 대조(90분 전~3시간 뒤): 프로바이더 ${s.n} · 목록에 있음 ${s.n - s.miss.length}` +
          (s.bad ? ` — 🚨 빠진 경기: ${s.miss.slice(0, 4).join(' / ')} → sports-games 가 받아 오는 달(espnMonths)·상류 확인` : '')); }
    } catch (e) { flag(false, '피드 대조 실패(검사 불가): ' + e.message); }
    // 🧾 정산 2차 출처 키 커버리지 (2026-09-17 배포 확인 158/158): 실배당 팀 경기는 매칭된 Odds 이벤트라
    //    oid 가 반드시 있어야 한다. 없으면 sports-games 가 옛 버전으로 되돌아간 것 = 그 경기 베팅은 ESPN 전용
    //    (2차 출처 없음). 표시엔 영향 없어 화면으론 절대 안 보인다 — 여기서만 잡힌다.
    {
      const real = all.filter(g => g.oddsReal === true && g.lg !== 'GOLF');
      const oid = real.filter(g => g.oid).length;
      flag(real.length >= 10 && oid < real.length * 0.9, `정산 2차 출처 키(oid): 실배당 팀경기 ${oid}/${real.length}` + (real.length >= 10 && oid < real.length * 0.9 ? ' — 🚨 sports-games 배포 버전 확인 (oid 도장 누락)' : ''));
    }
    const today = vegasYMD(Date.now()), tomorrow = vegasYMD(Date.now() + 86400e3);
    for (const dk of [today, tomorrow]) {
      const day = all.filter(g => { const t = Date.parse(g.iso || ''); return !isNaN(t) && vegasYMD(t) === dk; });
      const by = {};
      day.forEach(g => { const s = oddsStatus(g); const e = by[g.lg] || (by[g.lg] = { n: 0, REAL: 0, FAKE: 0, LOCK: 0 }); e.n++; e[s]++; });
      const parts = Object.keys(by).sort().map(lg => `${lg} ${by[lg].n}(실${by[lg].REAL}/잠${by[lg].LOCK}${by[lg].FAKE ? '/🚨가짜' + by[lg].FAKE : ''})`);
      const fake = Object.values(by).reduce((a, e) => a + e.FAKE, 0);
      flag(fake > 0, `${dk === today ? '오늘' : '내일'}(베가스): ` + (parts.join(' · ') || '경기 없음') + (fake ? ' — 가짜라인 베팅가능 노출!' : ''));
    }
  } catch (e) { flag(true, '스케줄·오즈 점검 실패: ' + e.message); }

  // ── ② 주문 · 결제 · 미청산 (돈-상태 감사 C1~C9) ──
  try {
    const r = await fetch(`${URL}/functions/v1/sports-audit?token=${encodeURIComponent(AUDIT_TOKEN)}`);
    const a = await r.json();
    if (!a || a.ok !== true) { flag(true, '돈-상태 감사 호출 실패: ' + JSON.stringify(a).slice(0, 120)); }
    else {
      flag(a.verdict === 'red', `돈-상태 감사: ${a.verdict === 'red' ? '🔴 RED' : a.verdict === 'yellow' ? '🟡 YELLOW' : 'GREEN'}` +
        ` · 미청산 ${a.open_bets}건 · 최대 단건 지급 $${(+a.biggest_exposure || 0).toLocaleString()} · 홀드 ${a.hold_pct}%` +
        (a.emailed ? ' · 이메일 발송됨' : ''));
      if (a.verdict === 'red') console.log('     ↳ 이메일 상세(C1~C9) 확인 + 미청산 나이/원인 추적할 것 (settle 규칙 A/B 배포 여부 포함)');
    }
  } catch (e) { flag(true, '돈-상태 감사 실패: ' + e.message); }

  // ── ②b PAMM 펀드 건전성 (2026-08-23 신설) ──
  // 왜 생겼나: 사장님이 "PAMM 포지션 다 닫혔어?"라고 물어봐서야 펀드에 EURUSD 8.1랏이
  // 17일째 열려 있다는 걸 알았다. 그동안 이 검진은 스포츠 미청산만 보고 PAMM 은 아무도
  // 안 보고 있었다 — 2026-08-19 블랙아웃과 똑같은 "조용한 쪽" 구조. 화면에 안 뜨는 곳이
  // 진짜 위험한 곳이다.
  //   🔴 판정: 유령 open 행(정산됐는데 status='open') · 유닛 불변식 깨짐 — 둘 다 돈 문제.
  //   그 외는 **사실만 표시하고 경고하지 않는다** (2026-08-23 사장님 지시 ⓐ).
  //     첫 버전은 "7일 초과 — 롤오버 계획 확인 권장"을 매 3시간 붙였는데, 펀드 매니저가
  //     포지션을 18일 들고 있는 건 지극히 정상적인 트레이딩이다. 정상 상태에 경고를 달면
  //     그 알람은 무시당하고, 그러면 진짜 경보(유령 행·유닛 불일치)까지 같이 묻힌다
  //     — CLAUDE.md "오탐 체크는 무시당해 더 해롭다". 잠김은 **상태**지 문제가 아니다.
  //     (참여/회수는 롤오버 창에서 잠깐 플랫으로 만들면 처리된다 — 영구 청산이 아니다.)
  try {
    const r = await fetch(`${URL}/rest/v1/rpc/pamm_health`, {
      method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: '{}',
    });
    if (!r.ok) console.log('  ⏭️  PAMM: pamm_health() 미배포 — supabase/sql/pamm_health.sql 실행 대기');
    else {
      const h = await r.json();
      const funds = (h && h.funds) || [];
      if (!funds.length) console.log('  ⏭️  PAMM: 등록된 펀드 없음');
      for (const f of funds) {
        const ghost = +f.ghost_positions || 0;
        const unitsBad = f.units_ok === false;
        // 시세가 늙으면 서버가 float_pct·nav 를 **null** 로 준다 (fail-open 폐쇄, 2026-08-30).
        // 여기서 그대로 찍으면 "NAV null" 이라 오히려 못 읽으니, 왜 모르는지를 쓴다.
        // 절대 0%/1.0 으로 바꾸지 않는다 — 그게 원래 사고였다(84% 물린 펀드가 정상으로 보임).
        const noPx = f.priced === false || f.float_pct === null;
        const navTxt = (f.nav === null || f.nav === undefined)
          ? `NAV — (거래용 ${f.nav_trade})` : `NAV ${f.nav}`;
        const fltTxt = noPx
          ? `플로팅 산출 불가 (시세 없는 포지션 ${f.unpriced_positions ?? '?'}건 — FX 마감/피드 정지)`
          : `플로팅 ${f.float_pct}%`;
        flag(ghost > 0 || unitsBad,
          `PAMM ${f.name}(${f.fund_acct}): ${f.status} · ${navTxt} · 열린 ${f.open_positions}건 ${f.open_lots}랏` +
          (f.open_positions > 0 ? ` · ${fltTxt} · ${f.oldest_open_days}일째 · 참여/회수 잠김` : '') +
          ` · 투자자 ${f.members}명` +
          (ghost > 0 ? ` — 🚨 유령 행 ${ghost}건 (정산 기록이 있는데 status=open) → Equity·NAV 왜곡 + join/leave 영구 잠김` : '') +
          (unitsBad ? ` — 🚨 유닛 불변식 깨짐: total ${f.total_units} ≠ 회원합 ${f.members_units}` : ''));
      }
    }
  } catch (e) { console.log('  ⏭️  PAMM 점검 생략: ' + e.message); }

  // ── ③ 시세 라이브니스 (서버 prices — 크립토는 24/7이라 항상 신선해야) ──
  try {
    const q = () => fetch(`${URL}/rest/v1/prices?select=symbol,mid,updated_at&symbol=in.(BTC,ETH)`, { headers: H }).then(r => r.json());
    const probe = async () => { const t0 = await q(); await new Promise(r => setTimeout(r, 4000)); const t1 = await q();
      const age = Math.min(...t1.map(x => (Date.now() - Date.parse(x.updated_at)) / 1000));
      const moved = t1.some((x, i) => t0[i] && (x.updated_at !== t0[i].updated_at));
      return { age, moved, ok: age < 15 && moved }; };
    let p = await probe();
    if (!p.ok) { await new Promise(r => setTimeout(r, 6000)); p = await probe(); }   // 크론 틱 1회 늦은 블립 필터(2026-07-19 오탐)
    flag(!p.ok, `시세(크립토 서버): 신선도 ${p.age.toFixed(1)}s · 4s 내 갱신 ${p.moved ? '확인' : '없음'}` + (!p.ok ? ' — 펌프/크론 확인(재시도 후에도)' : ''));
  } catch (e) { flag(true, '시세 점검 실패: ' + e.message); }

  // ── ③b 주식 시세 라이브니스 (2026-07-27 사장님 지적 "하네스가 못 잡아?" — 크립토만 보던 구멍 폐쇄) ──
  //     장중에만 검사 — 장외 정지는 정상이라 오탐 금지.
  //     2026-09-07: "장중" 판정을 UTC 고정 창(13:35~19:55)에서 **뉴욕 현지 달력**으로 바꿈.
  //     노동절에 "WS 펌프 퇴행 의심"을 두 번 띄웠다 — 값이 완전히 고정된 걸 실측하니 펌프가 아니라
  //     휴장이었다. 게다가 UTC 고정 창은 서머타임이 끝나는 11~3월엔 한 시간 어긋난다.
  //     휴장일·조기폐장·서머타임 = tests/nyse-calendar.js (규칙 기반, 핀: nyse-calendar.test.js).
  try {
    const sess = require('./nyse-calendar').nyseSession(new Date());
    if (!sess.open) console.log(`  ⏭️  주식 시세: ${sess.reason} — 검사 생략 (정지가 정상)`);
    else {
      const r = await fetch(`${URL}/rest/v1/prices?select=symbol,updated_at&symbol=in.(AAPL,NVDA,MSFT)`, { headers: H });
      const rows = await r.json();
      const age = Math.min(...rows.map((x) => (Date.now() - Date.parse(x.updated_at)) / 1000));
      flag(!(rows.length >= 3 && age < 120), `시세(주식 장중): ${rows.length}종 · 최신 ${isFinite(age) ? age.toFixed(0) : '?'}s 전` +
        ((rows.length >= 3 && age < 120) ? '' : ' — stock-stream/stock-prices 크론 확인'));
      // WS 폴백 퇴행 감지 (2026-07-31: stock-stream WS가 9일간 죽어 1분 폴백만 돌았는데 120s
      // 기준을 통과해 못 잡았음). WS 정상 = AAPL이 장중 수 초마다 갱신 → 20초 뒤에도 같은
      // updated_at이면 폴백-온리 의심. 경고만(폴백은 설계된 안전망 — 빨강 아님).
      if (rows.length >= 3 && age < 120) {
        const t0 = (rows.find((x) => x.symbol === 'AAPL') || {}).updated_at;
        await new Promise((res) => setTimeout(res, 20000));
        const r2 = await fetch(`${URL}/rest/v1/prices?select=updated_at&symbol=eq.AAPL`, { headers: H });
        const t1 = ((await r2.json())[0] || {}).updated_at;
        if (t0 && t1 && t0 === t1) console.log('  ⚠️  주식 WS 펌프 퇴행 의심 — AAPL 20초간 무갱신 (1분 폴백만 동작?). stock-stream 재배포 검토');
      }
    }
  } catch (e) { flag(true, '주식 시세 점검 실패: ' + e.message); }

  // ── ④ Odds API 쿼터 (2026-07-25 소진 사고의 사전 경보 — 90% 소진 = 🔴, 70% = ⚠️) ──
  try {
    const r = await fetch(`${URL}/rest/v1/api_usage?select=remaining,used,updated_at&provider=eq.odds_api`, { headers: H });
    const u = (await r.json())[0];
    if (!u) flag(false, '배당 쿼터: api_usage 행 없음 (크론 첫 보고 대기)');
    else {
      const total = (+u.remaining || 0) + (+u.used || 0);
      const pct = total > 0 ? Math.round((+u.used || 0) / total * 100) : 0;
      const line = `배당 쿼터(Odds API): 사용 ${pct}% · 잔량 ${(+u.remaining || 0).toLocaleString()}`;
      if (pct >= 90) flag(true, line + ' — 소진 임박! 플랜/폴링 확인');
      else flag(false, line + (pct >= 70 ? ' ⚠️ 70% 초과 — 추이 주시' : ''));
    }
  } catch (e) { flag(true, '배당 쿼터 점검 실패: ' + e.message); }

  // ── ⑤ 고객 체감속도 (RUM p95 — P2 관측성. 뷰 미배포면 조용히 생략) ──
  try {
    const r = await fetch(`${URL}/rest/v1/rum_stats?select=page,n,p95_app&order=n.desc&limit=5`, { headers: H });
    if (!r.ok) console.log('  ⏭️  체감속도(RUM): rum_stats 뷰 미배포 — SQL 실행 대기');
    else {
      const rows = await r.json();
      if (!rows.length) console.log('  ⏭️  체감속도(RUM): 아직 수집 데이터 없음');
      else {
        const slow = rows.filter((x) => +x.p95_app > 4000);
        flag(slow.length > 0, '체감속도 p95: ' + rows.map((x) => `${String(x.page).replace('.html', '')} ${x.p95_app ? (x.p95_app / 1000).toFixed(1) + 's' : '—'}(${x.n})`).join(' · ') +
          (slow.length ? ' — 4s 초과 페이지 있음! 퇴행 추적' : ''));
      }
    }
  } catch (e) { console.log('  ⏭️  체감속도(RUM) 점검 생략: ' + e.message); }

  console.log(red ? `\n🔴 자가검진: ${red}건 이상 — 원인 추적 후 보고할 것` : '\n🟢 자가검진 전부 정상');
  process.exit(red ? 1 : 0);
})().catch(e => { console.error('🔴 자가검진 크래시: ' + e.message); process.exit(1); });
