/* Alpexa-FX — "Alpi" 버튼식 도움말 창 (2026-12-25 사장님 시안 A "대화식" 승인 · "A로 진행해")
   · AI 를 쓰지 않는다: 주제 → 질문 → 정해 둔 답. 서버를 부르지 않고(사용료 0) 아무것도 저장하지 않는다. AI 라고 말하지도 않는다.
   · 답 = 사이트(fx.html · support.html)에 적힌 말. 거래시간만 서버 규칙(fx_market_open · fx_symbol_open)에서 — 사이트나 규칙이 바뀌면 테스트가 🔴.
   · 손실 답(입금액까지만)의 근거 = supabase/sql/fx_negative_balance.sql (사장님 정책 2026-12-25).
   · 안내만 한다 — 계좌·잔고를 보지 않고 돈을 움직이지 않는다. 글은 textContent 로만 넣는다.
   · AI 로 바꾸려면: 이전 버전(커밋 eb94ed7 의 이 파일) + 함수 supabase/functions/alpi-chat (미배포).
   계약: tests/alpi-chat-widget.test.js */
(function () {
  'use strict';
  if (window.__alpiChat) return; window.__alpiChat = true;
  var MAIL = 'support@alpexa.com', HELLO = 'Hi, I’m Alpi. Pick a topic and I’ll show you the answer.';
  var LINKS = { 'Open account': 'signup.html', 'Account types': 'fx.html#vip', 'Help centre': 'support.html', 'Email support': 'mailto:' + MAIL, 'Markets': 'markets.html', 'Risk disclosure': 'fx-risk.html', 'Open WebTrade': 'login.html?skin=wt', 'See Alpi’s calls': 'signals.html', 'IB program': 'ib.html' };
  var TOPICS = [   // [질문, 답, 버튼(LINKS 의 이름)]
    { name: 'Accounts', qs: [
      ['How do I open an account?', 'Choose Open account, enter your details, confirm the 6-digit code we email you and set a password. One account holds FX, stocks and crypto on one balance.', 'Open account'],
      ['What is the minimum deposit?', 'The Standard account starts from $5,000. The Pro account starts from $100,000.', 'Account types'],
      ['Which account types are there?', 'Standard: spreads from 0.8 pips, no commission. Raw ECN: spreads from 0.0 pips, $3.50 per lot. Pro: custom leverage, a dedicated manager, VPS and API tools.', 'Account types']] },
    { name: 'Deposits & withdrawals', qs: [
      ['How do I deposit?', 'Log in and choose Deposit in your account panel. We accept crypto (USDT and major coins) and card on-ramp. It shows as pending and is credited once our team confirms it. Deposits are free on our side.', 'Help centre'],
      ['How long do withdrawals take?', 'Our team reviews every request and pays it out within 1–3 business days, back to your own bank account or wallet.', 'Help centre'],
      ['Do I need to verify my ID?', 'Yes, before your first withdrawal. We ask for a government-issued ID and, in some cases, proof of address.', 'Email support']] },
    { name: 'Trading', qs: [
      ['What are the trading hours?', 'FX runs Sunday 5 PM to Friday 5 PM ET. Gold and silver also pause daily from 5:00 to 6:02 PM ET. US stocks trade 9:30 AM to 4 PM ET on weekdays. Crypto is open 24/7. Holiday hours are shorter.', 'Markets'],
      ['How much is the spread?', 'It depends on the account: from 0.8 pips on Standard, from 0.0 pips plus commission on Raw ECN. WebTrade shows the live spread before you place an order.', 'Account types'],
      ['Can I lose more than I deposit?', 'No. You can lose everything you deposit, but never more than that. If a sudden price move takes your balance below zero, it is reset to zero once your positions are closed.', 'Risk disclosure'],
      ['Do I need to install anything?', 'No. WebTrade runs in your browser, and the full platform works in your phone’s browser too.', 'Open WebTrade']] },
    { name: 'Alpi signals', qs: [
      ['What is Alpi?', 'Alpi is our signal robot. Every day it looks at stocks, crypto and forex and says Buy, Sell or Wait for each, and writes every call down before the price moves. Not financial advice.', 'See Alpi’s calls'],
      ['Is Alpi always right?', 'No. Wrong calls stay in the record too. You can see all of them on the signals page.', 'See Alpi’s calls']] },
    { name: 'Partners (IB)', qs: [
      ['How much do partners earn?', '$5 per lot on trades your referred clients close, tracked in your IB Portal.', 'IB program'],
      ['When can I get paid?', 'You can request a payout from the IB Portal once you have $50 or more. Our team reviews it and pays it out.', 'IB program']] }];
  function alpi(c, hs) {
    return '<svg viewBox="0 0 200 172" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="' + c + '" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<line x1="100" y1="12" x2="100" y2="34"/><circle cx="100" cy="9" r="6" stroke-width="5"/><rect x="24" y="36" width="152" height="112" rx="42"/><rect x="44" y="58" width="112" height="70" rx="28"/>' +
      '<ellipse cx="78" cy="91" rx="8" ry="11" fill="' + c + '" stroke="none"/><ellipse cx="122" cy="91" rx="8" ry="11" fill="' + c + '" stroke="none"/><path d="M88 111 Q100 119 112 111" stroke-width="5"/>' +
      '<path d="M16 92 Q16 26 100 26 Q184 26 184 92" stroke="' + hs + '" stroke-width="6"/><rect x="6" y="80" width="20" height="40" rx="9" fill="' + hs + '" stroke="none"/><rect x="174" y="80" width="20" height="40" rx="9" fill="' + hs + '" stroke="none"/>' +
      '<path d="M16 120 Q18 158 66 160" stroke="' + hs + '" stroke-width="5"/><circle cx="72" cy="160" r="7" fill="' + hs + '" stroke="none"/></svg>';
  }
  var CSS = '#ac{position:fixed;right:26px;bottom:26px;z-index:9990;font-family:Inter,"Helvetica Neue",Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#fff}#ac *{box-sizing:border-box}' +
    '#ac button{font-family:inherit;cursor:pointer}.ac-launch{display:grid;place-items:center;width:62px;height:62px;padding:0;border:0;border-radius:50%;background:#CDF138;color:#0a0a0b;box-shadow:0 10px 34px rgba(0,0,0,.4)}' +
    '.ac-fab{display:grid;place-items:center}.ac-fab svg{width:38px;height:auto;display:block;margin-top:-2px}' +
    '.ac-launch:focus-visible{outline:2px solid #fff;outline-offset:3px}' +
    '.ac-panel{display:none;width:392px;height:664px;max-height:calc(100vh - 52px);flex-direction:column;background:#0f0f10;border:1px solid rgba(255,255,255,.18);border-radius:18px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.55)}' +
    '#ac.open .ac-panel{display:flex}#ac.open .ac-launch{display:none}' +
    '.ac-head{display:flex;align-items:center;gap:12px;padding:16px 16px 14px;border-bottom:1px solid rgba(255,255,255,.1)}.ac-head b{display:block;font-size:17px;font-weight:600;letter-spacing:-.01em}' +
    '.ac-head small{display:block;margin-top:2px;font-size:13px;color:#9b9ba1}' +
    '.ac-x{margin-left:auto;width:40px;height:40px;border-radius:50%;border:0;background:none;color:#9b9ba1;font-size:24px;line-height:1}.ac-x:hover,.ac-x:focus-visible{background:rgba(255,255,255,.1);color:#fff;outline:none}' +
    '.ac-av{flex:none;width:30px;height:30px;border-radius:50%;background:#1b1b1d;display:grid;place-items:center}.ac-av svg{width:68%;height:auto;display:block}.ac-head .ac-av{width:46px;height:46px}' +
    '.ac-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:18px 16px;display:flex;flex-direction:column;gap:12px}.ac-body>*{flex:none}.ac-body>:first-child{margin-top:auto}' +
    '.ac-row{display:flex;gap:9px;align-items:flex-end}.ac-row.me{justify-content:flex-end}' +
    '.ac-msg{max-width:84%;padding:11px 14px;font-size:15px;line-height:1.5;border-radius:16px;overflow-wrap:anywhere}.ac-msg.bot{background:#1b1b1d;border-bottom-left-radius:5px}' +
    '.ac-msg.me{background:#CDF138;color:#0a0a0b;font-weight:500;border-bottom-right-radius:5px}' +
    '.ac-link{display:table;margin-top:11px;background:#fff;color:#0a0a0b;font-size:14px;font-weight:600;line-height:20px;border-radius:999px;padding:10px 18px;text-decoration:none}.ac-link:focus-visible{outline:2px solid #CDF138;outline-offset:2px}' +
    '.ac-keys{display:flex;flex-wrap:wrap;gap:8px;padding:12px 14px;border-top:1px solid rgba(255,255,255,.1)}.ac-keys:focus{outline:none}.ac-keys button{min-height:40px;font-size:14px;color:#fff;background:none;border:1px solid rgba(255,255,255,.28);border-radius:999px;padding:0 14px;text-align:left}' +
    '.ac-keys .ac-top{border-color:transparent;color:#9b9ba1;padding:0 8px}.ac-keys button:hover,.ac-keys button:focus-visible{background:rgba(255,255,255,.1);outline:none}' +
    '.ac-fine{padding:10px 14px 12px;border-top:1px solid rgba(255,255,255,.1);text-align:center;font-size:13px;color:#9b9ba1}.ac-fine a{color:#fff}' +
    '@media (max-width:520px){#ac{right:16px;bottom:16px}.ac-launch{width:56px;height:56px}.ac-fab svg{width:34px}#ac.open{inset:0;right:0;bottom:0}#ac.open .ac-panel{width:100vw;height:100vh;height:100dvh;max-height:none;border-radius:0;border:0}}';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function link(cls, text, href) { var a = el('a', cls, text); a.href = href; return a; }
  function mount() {
    if (document.getElementById('ac')) return;
    var st = el('style'); st.textContent = CSS; document.head.appendChild(st);
    var root = el('div'); root.id = 'ac';
    var launch = btn('ac-launch', null, open); launch.setAttribute('aria-label', 'Quick help from Alpi'); launch.setAttribute('aria-expanded', 'false');
    var fab = el('span', 'ac-fab'); fab.innerHTML = alpi('#0a0a0b', '#0a0a0b'); launch.appendChild(fab);   // 버튼 하나 = 알피 얼굴만 (글자 없음)
    var panel = el('div', 'ac-panel'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Quick help from Alpi');
    var head = el('div', 'ac-head'), av = el('span', 'ac-av'), ttl = el('div'); av.innerHTML = alpi('#fff', '#CDF138');
    ttl.appendChild(el('b', '', 'Alpi')); ttl.appendChild(el('small', '', 'Quick help from Alpexa-FX'));
    var x = btn('ac-x', '×', close); x.setAttribute('aria-label', 'Close help'); head.appendChild(av); head.appendChild(ttl); head.appendChild(x);
    var body = el('div', 'ac-body'); body.setAttribute('aria-live', 'polite');
    var keys = el('div', 'ac-keys'), fine = el('div', 'ac-fine', 'Can’t find it? '); keys.tabIndex = -1; fine.appendChild(link('', MAIL, 'mailto:' + MAIL));
    [head, body, keys, fine].forEach(function (n) { panel.appendChild(n); }); root.appendChild(launch); root.appendChild(panel); document.body.appendChild(root);

    function say(me, text, label) {
      var r = el('div', 'ac-row' + (me ? ' me' : '')), m = el('div', 'ac-msg ' + (me ? 'me' : 'bot'), text);
      if (!me) { var a = el('span', 'ac-av'); a.innerHTML = alpi('#fff', '#CDF138'); r.appendChild(a); }
      if (label) m.appendChild(link('ac-link', label, LINKS[label]));
      r.appendChild(m); body.appendChild(r);
    }
    function show(list, e) {   // 버튼 줄을 갈아 끼운다 · 누른 버튼이 사라지므로 초점을 창 안에 남긴다(안 그러면 Esc 가 안 먹는다): 키보드 → 새 첫 버튼, 마우스 → 버튼 줄
      keys.textContent = ''; list.forEach(function (b) { keys.appendChild(b); }); body.scrollTop = body.scrollHeight;
      if (e) (e.detail === 0 ? keys.firstChild : keys).focus({ preventScroll: true });
    }
    function topics(e) { show(TOPICS.map(function (t) { return btn('', t.name, function (ev) { questions(t, ev); }); }), e); }
    function questions(t, e) {
      show(t.qs.map(function (q) { return btn('', q[0], function (ev) { say(true, q[0]); say(false, q[1], q[2]); questions(t, ev); }); }).concat(btn('ac-top', 'All topics', topics)), e);
    }
    function open() { root.classList.add('open'); launch.setAttribute('aria-expanded', 'true'); if (!body.firstChild) { say(false, HELLO); topics(); } body.scrollTop = body.scrollHeight; keys.firstChild.focus({ preventScroll: true }); }
    function close() { root.classList.remove('open'); launch.setAttribute('aria-expanded', 'false'); launch.focus({ preventScroll: true }); }
    body.addEventListener('click', function (e) { if (e.target.closest('a[href]')) close(); });   // 같은 쪽 안(#vip)으로 가도 창이 화면을 덮고 있지 않게
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root.classList.contains('open')) { e.stopPropagation(); close(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
