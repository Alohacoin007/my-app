#!/usr/bin/env node
// AI Signal Engine 페이지 계약 (2026-11-30 사장님 "실제 사이트에 올리자").
//
// 왜: 신호·성적은 돈 결정에 쓰이는 숫자다. 엔진(signals 테이블)이 생기기 전에 숫자가 보이면 그건 가짜다
//   (CLAUDE.md "가짜 배당 금지"와 같은 원칙). 그래서 이 페이지는 엔진 연결 전까지:
//   · (1~2단계) 성적표 "—" · 카드 = 상태만 → (3단계 2026-11-30) 받기 전 비움 · 데이터는 signals 읽기만 (동작 = signals-live.test.js)
//   · 로봇 색 바뀜은 데모라고 화면에 적는다 · 리스크 고지(손실 가능 · 자문 아님) 필수
//   · 이메일 가입은 받을 곳(서버)이 없으니 닫아 둔다 — 눌러도 아무 데도 안 가는 폼을 열어 두지 않는다
// 엔진을 연결할 때 이 테스트를 "서버 값만 보인다" 계약으로 바꾼다.
'use strict';
const fs = require('fs'), path = require('path');
const h = fs.readFileSync(path.join(__dirname, '..', 'signals.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const sec = (id) => (h.match(new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?</section>`)) || [''])[0];
// 손님이 보는 글자로 비교한다 (&mdash; 같은 HTML 글자 표기를 풀어서)
const ENT = { mdash: '—', ndash: '–', middot: '·', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', uarr: '↑', darr: '↓', amp: '&', nbsp: ' ' };
const decode = (s) => s.replace(/&(\w+);/g, (m, n) => ENT[n] || m).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n));
const text = (s) => decode(s.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' '));

const board = text(sec('board'));
const score = text((h.match(/<section(?:(?!<section)[\s\S])*?Did Alpi get it right\?[\s\S]*?<\/section>/) || [''])[0]);
ok('성적표 구역이 있다', score.length > 50);
ok('성적표에 숫자가 없다 (엔진 연결 전 = "—")', !/\d/.test(score) && /—/.test(score), score.match(/.{0,30}\d.{0,30}/)?.[0]);
ok('신호 보드에 %·손익·가격 숫자가 없다', !/\d+(\.\d+)?\s*%|[+-]\d|\$\s*\d|\d+\s*pips/i.test(board), board.match(/.{0,30}\d.{0,30}/)?.[0]);
// 3단계(2026-11-30): 보드는 signals 테이블에서 채운다 — 정적 HTML(받기 전)은 비움. 동작은 tests/signals-live.test.js 가 실브라우저로 증명.
ok('정적 보드 = 받기 전 비움 (가짜 "Starting soon" 없음 · 방향 단어 없음)', !/Starting soon/.test(board) && !/class="state[^"]*">\s*(Buy|Sell|Wait)\s*</.test(sec('board')));
ok('로봇 색 바뀜은 데모라고 화면에 적혀 있다', /demo animation — not a real signal/i.test(decode(h)));
// v2 (2026-11-30 "탭 3개로, 주식 기본, 소품도 바꿔서"): 방 3개 · 주식이 기본 · 방마다 Alpi 옷 한 벌 · 9종목
const tabs = [...h.matchAll(/<button class="tab( on)?" role="tab" aria-selected="(true|false)"[^>]*data-room="(\w+)"/g)].map((m) => m[3] + (m[2] === 'true' ? '*' : ''));
ok('탭 3개 = Stocks(기본 선택) · Crypto · Forex', JSON.stringify(tabs) === JSON.stringify(['stocks*', 'crypto', 'forex']), JSON.stringify(tabs));
const dots = fs.readFileSync(path.join(__dirname, '..', 'assets', 'alpi-dots.js'), 'utf8');
ok('방마다 Alpi 옷 한 벌 (stocks · crypto · forex) · 방을 바꾸면 옷도 바뀐다', ['stocks', 'crypto', 'forex'].every((r) => new RegExp('\\n ?' + r + ':\\{h:').test(dots)) && /MINI\.wear\(room\)/.test(h));
ok('9종목이 다 있다', ['NVIDIA', 'SpaceX', 'Anthropic', 'Bitcoin', 'Ethereum', 'Solana', 'EUR/USD', 'USD/JPY', 'XAU/USD'].every((n) => h.includes(n)));
ok('스크립트 없이도 기본 방(주식) 종목이 보인다', /<div id="assets">[\s\S]*NVIDIA[\s\S]*SpaceX[\s\S]*Anthropic[\s\S]*<\/div>/.test(h));
ok('성적표 = 방별 3줄 + 합계', ['Stocks', 'Crypto', 'Forex', 'All markets'].every((w) => score.includes(w)));
// v3 (2026-11-30 "현재 웹사이트 컨셉을 따라가"): 사이트 문법 — 라임 한 점 · Inter · 주황/파랑(앱 문법) 없음 · 오름/내림 = 사이트 초록/빨강
ok('사이트 컨셉: 주황·앱 파랑 없음 · 시스템 글꼴 변수 없음 · 라임 Alpi 눈 · 초록/빨강 오름/내림', !/#FF9F0A|#FF9500|#0A6CFF|#FF3B30|--sys|SF Pro/i.test(h) && /l:\[205,241,56\]/.test(dots) && /#16a34a/.test(h) && /#e5484d/.test(h));
ok('사이트 컨셉: 사이트 공용 구역 틀을 쓴다 (page-hero · sec paper/dark · specs · 밑줄 링크)', /class="page-hero sig-hero"/.test(h) && /class="sec paper"/.test(h) && /class="sec dark"/.test(h) && /class="specs"/.test(h) && /class="link"/.test(h));
ok('리스크 고지: 틀릴 수 있다 · 손실 가능 · 자문 아님', /Alpi can be wrong/.test(h) && /You can lose money/.test(h) && /not financial advice/.test(h));
const form = (h.match(/<form[^>]*id="joinForm"[\s\S]*?<\/form>/) || [''])[0];
ok('이메일 가입은 닫혀 있다 (받을 서버가 없음) — 입력·버튼 disabled + 안내', /<input[^>]*disabled/.test(form) && /<button[^>]*disabled/.test(form) && /opens at launch/.test(h));
ok('데이터는 signals 테이블 읽기만 (GET · 공개 키 · 쓰기 0 · XHR 0)', /\/rest\/v1\/signals\?select=/.test(h) && /sb_publishable_/.test(h) && !/method:\s*['"](POST|PATCH|DELETE)/i.test(h) && !/XMLHttpRequest|service_role/i.test(h));
ok('미리보기 흔적이 없다 (noindex · preview bar)', !/noindex|preview-bar|Design preview/i.test(h));
console.log(`\n${fail ? '🔴' : '🟢'} signals-page — ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
