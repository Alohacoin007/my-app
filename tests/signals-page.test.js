#!/usr/bin/env node
// AI Signal Engine 페이지 계약 (2026-11-30 사장님 "실제 사이트에 올리자").
//
// 왜: 신호·성적은 돈 결정에 쓰이는 숫자다. 엔진(signals 테이블)이 생기기 전에 숫자가 보이면 그건 가짜다
//   (CLAUDE.md "가짜 배당 금지"와 같은 원칙). 그래서 이 페이지는 엔진 연결 전까지:
//   · 성적표 = "—" 만 · 신호 카드 = "Starting soon / Warming up" 만 (%·손익·적중 숫자 0개)
//   · 로봇 색 바뀜은 데모라고 화면에 적는다 · 리스크 고지(손실 가능 · 자문 아님) 필수
//   · 이메일 가입은 받을 곳(서버)이 없으니 닫아 둔다 — 눌러도 아무 데도 안 가는 폼을 열어 두지 않는다
// 엔진을 연결할 때 이 테스트를 "서버 값만 보인다" 계약으로 바꾼다.
'use strict';
const fs = require('fs'), path = require('path');
const h = fs.readFileSync(path.join(__dirname, '..', 'signals.html'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; console.log(`  ${c ? '✅' : '❌'} ${n}${!c && x ? '  ' + x : ''}`); };
const sec = (id) => (h.match(new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?</section>`)) || [''])[0];
const text = (s) => s.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');

const board = text(sec('board'));
const score = text((h.match(/<section class="sec paper">\s*<div class="sec-head"><h2>Did Alpi get it right\?[\s\S]*?<\/section>/) || [''])[0]);
ok('성적표 구역이 있다', score.length > 50);
ok('성적표에 숫자가 없다 (엔진 연결 전 = "—")', !/\d/.test(score) && /—/.test(score), score.match(/.{0,30}\d.{0,30}/)?.[0]);
ok('신호 보드에 %·손익·가격 숫자가 없다', !/\d+(\.\d+)?\s*%|[+-]\d|\$\s*\d|\d+\s*pips/i.test(board), board.match(/.{0,30}\d.{0,30}/)?.[0]);
ok('신호 보드 = 아직 상태만 (Starting soon / Warming up)', /Starting soon/.test(board) && /Warming up/.test(board));
ok('로봇 색 바뀜은 데모라고 화면에 적혀 있다', /demo animation — not a real signal/.test(h));
ok('리스크 고지: 틀릴 수 있다 · 손실 가능 · 자문 아님', /Alpi can be wrong/.test(h) && /You can lose money/.test(h) && /not financial advice/.test(h));
const form = (h.match(/<form id="joinForm"[\s\S]*?<\/form>/) || [''])[0];
ok('이메일 가입은 닫혀 있다 (받을 서버가 없음) — 입력·버튼 disabled + 안내', /<input[^>]*disabled/.test(form) && /<button[^>]*disabled/.test(form) && /opens at launch/.test(h));
ok('페이지가 아무 데이터도 읽거나 보내지 않는다 (fetch·supabase 0)', !/fetch\(|supabase|XMLHttpRequest/i.test(h));
ok('미리보기 흔적이 없다 (noindex · preview bar)', !/noindex|preview-bar|Design preview/i.test(h));
console.log(`\n${fail ? '🔴' : '🟢'} signals-page — ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
