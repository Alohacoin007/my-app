/* Alpexa-FX — "Ask Alpi" 사이트 AI 상담 창 (2026-12-10 사장님 시안 승인 → "쳇봇 삽입해")
   · 버튼은 **항상** 그린다 (2026-12-10 사장님 "먼저 보여줘 · 괜찮아 손님이 없어서"). 서버 함수 alpi-chat 준비 여부는 뒤에서 확인(?ping → {ok,ai})하고,
     준비 전이면 창을 열었을 때 알피가 "아직 준비 중"이라고 **사실대로** 말한다(답하는 척하지 않는다). 서버가 준비되면 코드 변경 없이 바로 답한다.
   · 안내만 한다 — 계좌·잔고를 보지 않고 돈을 움직이지 않는다. 이 파일은 Supabase 로그인·DB 를 전혀 쓰지 않는다.
   · 답은 글자로만 넣는다(textContent) · 링크는 서버가 준 것 중 사이트 안 주소/상담 메일 모양만 받는다.
   · 대화는 이 페이지 메모리에만 있다(저장 안 함). sessionStorage 에는 "서버가 준비됐다"는 표시만 둔다(확인을 30분에 한 번만 부르려고).
   계약: tests/alpi-chat-widget.test.js */
(function () {
  'use strict';
  if (window.__alpiChat) return; window.__alpiChat = true;
  var FN = 'https://grxnbgtfnaayeluenvqh.supabase.co/functions/v1/alpi-chat', OK_KEY = 'alpexa.chat.ok', OK_MS = 30 * 60e3;
  var HREF_OK = /^(?:[a-z0-9-]+\.html(?:[?#][\w=&-]*)?|mailto:[\w.+-]+@[\w.-]+\.[a-z]{2,})$/i, MAX_CHARS = 600, MAX_TURNS = 12;
  var CHIPS = ['What is the minimum deposit?', 'How do I open an account?', 'How do deposits and withdrawals work?', 'What is Alpi?'];
  var HELLO = 'Hi, I’m Alpi — the AI assistant at Alpexa-FX. Ask me about accounts, deposits, platforms, or how I work.';
  var DOWN = 'I can’t answer right now. Please try again in a moment.';
  var SETUP = 'Hi, I’m Alpi. I’m still being set up, so I can’t answer questions yet. The Help centre has the answers for now.';
  var live = null;   // true = 서버 준비됨 · false = 준비 전 · null = 아직 모름(준비된 것으로 보고 시도 — 실패하면 DOWN 안내)
  function alpi(c, hs) {
    return '<svg viewBox="0 0 200 172" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="' + c + '" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<line x1="100" y1="12" x2="100" y2="34"/><circle cx="100" cy="9" r="6" stroke-width="5"/><rect x="24" y="36" width="152" height="112" rx="42"/><rect x="44" y="58" width="112" height="70" rx="28"/>' +
      '<ellipse cx="78" cy="91" rx="8" ry="11" fill="' + c + '" stroke="none"/><ellipse cx="122" cy="91" rx="8" ry="11" fill="' + c + '" stroke="none"/><path d="M88 111 Q100 119 112 111" stroke-width="5"/>' +
      '<path d="M16 92 Q16 26 100 26 Q184 26 184 92" stroke="' + hs + '" stroke-width="6"/><rect x="6" y="80" width="20" height="40" rx="9" fill="' + hs + '" stroke="none"/><rect x="174" y="80" width="20" height="40" rx="9" fill="' + hs + '" stroke="none"/>' +
      '<path d="M16 120 Q18 158 66 160" stroke="' + hs + '" stroke-width="5"/><circle cx="72" cy="160" r="7" fill="' + hs + '" stroke="none"/></svg>';
  }
  var CSS = '#ac{position:fixed;right:26px;bottom:26px;z-index:9990;font-family:Inter,"Helvetica Neue",Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;color:#fff}#ac *{box-sizing:border-box}' +
    '#ac button{font:inherit;cursor:pointer}.ac-launch{display:flex;align-items:center;gap:12px;background:none;border:0;padding:0;color:inherit}' +
    '.ac-hint{background:#0a0a0b;color:#fff;border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:11px 18px;font-size:14.5px;font-weight:500;white-space:nowrap;box-shadow:0 8px 30px rgba(0,0,0,.35)}' +
    '.ac-fab{width:66px;height:66px;border-radius:50%;background:#CDF138;display:grid;place-items:center;box-shadow:0 10px 34px rgba(0,0,0,.4)}.ac-fab svg{width:40px;height:auto;display:block;margin-top:-3px}' +
    '.ac-launch:focus-visible .ac-fab{outline:2px solid #fff;outline-offset:3px}' +
    '.ac-panel{display:none;width:392px;height:664px;max-height:calc(100vh - 52px);flex-direction:column;background:#0f0f10;border:1px solid rgba(255,255,255,.18);border-radius:18px;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.55)}' +
    '#ac.open .ac-panel{display:flex}#ac.open .ac-launch{display:none}' +
    '.ac-head{display:flex;align-items:center;gap:12px;padding:16px 16px 14px;border-bottom:1px solid rgba(255,255,255,.1)}.ac-head b{display:block;font-size:17px;font-weight:600;letter-spacing:-.01em}' +
    '.ac-head small{display:block;margin-top:2px;font-size:12.5px;color:#8b8b8f}.ac-head small::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#CDF138;margin-right:7px;vertical-align:1px}' +
    '.ac-x{margin-left:auto;width:36px;height:36px;border-radius:50%;border:0;background:none;color:#8b8b8f;font-size:24px;line-height:1}.ac-x:hover,.ac-x:focus-visible{background:rgba(255,255,255,.1);color:#fff;outline:none}' +
    '.ac-av{flex:none;width:30px;height:30px;border-radius:50%;background:#1b1b1d;display:grid;place-items:center}.ac-av svg{width:68%;height:auto;display:block}.ac-head .ac-av{width:46px;height:46px}' +
    '.ac-body{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:18px 16px 8px;display:flex;flex-direction:column;gap:12px}.ac-body>:first-child{margin-top:auto}' +
    '.ac-row{display:flex;gap:9px;align-items:flex-end}.ac-row.me{justify-content:flex-end}.ac-b{max-width:82%;min-width:0}' +
    '.ac-msg{padding:11px 14px;font-size:14.5px;line-height:1.5;border-radius:16px;white-space:pre-wrap;overflow-wrap:anywhere}.ac-msg.bot{background:#1b1b1d;border-bottom-left-radius:5px}' +
    '.ac-msg.me{background:#CDF138;color:#0a0a0b;font-weight:500;border-bottom-right-radius:5px;max-width:78%}' +
    '.ac-link{display:inline-block;margin-top:9px;background:#fff;color:#0a0a0b;font-size:13.5px;font-weight:600;border-radius:999px;padding:9px 16px;text-decoration:none}.ac-link:focus-visible{outline:2px solid #CDF138;outline-offset:2px}' +
    '.ac-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:11px}.ac-chips button{font-size:13.5px;color:#fff;background:none;border:1px solid rgba(255,255,255,.28);border-radius:999px;padding:8px 13px;text-align:left}' +
    '.ac-chips button:hover,.ac-chips button:focus-visible{background:rgba(255,255,255,.1);outline:none}' +
    '.ac-dots{display:inline-flex;gap:5px;padding:4px 2px}.ac-dots i{width:6px;height:6px;border-radius:50%;background:#8b8b8f;animation:acDot 1.1s infinite ease-in-out}.ac-dots i:nth-child(2){animation-delay:.15s}.ac-dots i:nth-child(3){animation-delay:.3s}' +
    '@keyframes acDot{0%,60%,100%{opacity:.3}30%{opacity:1}}@media (prefers-reduced-motion:reduce){.ac-dots i{animation:none}}' +
    '.ac-foot{padding:10px 14px 12px;border-top:1px solid rgba(255,255,255,.1)}.ac-in{display:flex;align-items:center;gap:10px;background:#1b1b1d;border-radius:999px;padding:6px 6px 6px 17px}' +
    '.ac-in input{flex:1;min-width:0;background:none;border:0;outline:none;color:#fff;font:inherit;font-size:14.5px}.ac-in input::placeholder{color:#77777c}.ac-in:focus-within{box-shadow:0 0 0 1px rgba(255,255,255,.35)}' +
    '.ac-send{flex:none;width:36px;height:36px;border-radius:50%;border:0;background:#CDF138;color:#0a0a0b;font-size:17px;font-weight:700;line-height:1}.ac-send:disabled{opacity:.4;cursor:default}' +
    '.ac-fine{margin-top:9px;text-align:center;font-size:11.5px;color:#77777c}' +
    '@media (max-width:520px){#ac{right:16px;bottom:16px}.ac-hint{display:none}#ac.open{inset:0;right:0;bottom:0}#ac.open .ac-panel{width:100vw;height:100vh;height:100dvh;max-height:none;border-radius:0;border:0}}';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function mount() {
    if (document.getElementById('ac')) return;
    var st = el('style'); st.textContent = CSS; document.head.appendChild(st);
    var root = el('div'); root.id = 'ac';
    var launch = el('button', 'ac-launch'); launch.type = 'button'; launch.setAttribute('aria-label', 'Ask Alpi, the AI assistant'); launch.setAttribute('aria-expanded', 'false');
    launch.appendChild(el('span', 'ac-hint', 'Ask Alpi')); var fab = el('span', 'ac-fab'); fab.innerHTML = alpi('#0a0a0b', '#0a0a0b'); launch.appendChild(fab);
    var panel = el('div', 'ac-panel'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Ask Alpi, the AI assistant');
    var head = el('div', 'ac-head'), av = el('span', 'ac-av'); av.innerHTML = alpi('#fff', '#CDF138'); head.appendChild(av);
    var ttl = el('div'); ttl.appendChild(el('b', '', 'Alpi')); ttl.appendChild(el('small', '', 'AI assistant · Alpexa-FX')); head.appendChild(ttl);
    var x = el('button', 'ac-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close chat'); head.appendChild(x);
    var body = el('div', 'ac-body'); body.setAttribute('aria-live', 'polite');
    var foot = el('div', 'ac-foot'), form = el('form', 'ac-in'), input = el('input'), send = el('button', 'ac-send', '↑');
    input.type = 'text'; input.maxLength = MAX_CHARS; input.placeholder = 'Ask a question…'; input.setAttribute('aria-label', 'Your question'); input.autocomplete = 'off';
    send.type = 'submit'; send.setAttribute('aria-label', 'Send'); form.appendChild(input); form.appendChild(send); foot.appendChild(form);
    foot.appendChild(el('div', 'ac-fine', 'Alpi is an AI and can be wrong. Not financial advice.'));
    panel.appendChild(head); panel.appendChild(body); panel.appendChild(foot); root.appendChild(launch); root.appendChild(panel); document.body.appendChild(root);

    var history = [], busy = false, greeted = false;
    function row(who, text, links, extra) {
      var r = el('div', 'ac-row' + (who === 'me' ? ' me' : ''));
      if (who === 'me') { r.appendChild(el('div', 'ac-msg me', text)); }
      else { var a = el('span', 'ac-av'); a.innerHTML = alpi('#fff', '#CDF138'); r.appendChild(a); var b = el('div', 'ac-b'); b.appendChild(el('div', 'ac-msg bot', text));
        (links || []).forEach(function (l) { if (!l || typeof l.href !== 'string' || !HREF_OK.test(l.href)) return; var k = el('a', 'ac-link', String(l.label || 'Open').slice(0, 40)); k.href = l.href; b.appendChild(k); });
        if (extra) b.appendChild(extra); r.appendChild(b); }
      body.appendChild(r); body.scrollTop = body.scrollHeight; return r;
    }
    function ask(text) {
      text = String(text || '').trim().slice(0, MAX_CHARS); if (!text || busy) return;
      var chips = body.querySelector('.ac-chips'); if (chips) chips.remove();
      row('me', text); history.push({ role: 'user', content: text }); if (history.length > MAX_TURNS) history = history.slice(history.length - MAX_TURNS + (history.length % 2 === 0 ? 1 : 0));
      if (history[0].role !== 'user') history.shift();
      busy = true; send.disabled = true; input.value = '';
      var dots = el('span', 'ac-dots'); dots.appendChild(el('i')); dots.appendChild(el('i')); dots.appendChild(el('i')); var wait = row('bot', ''); wait.querySelector('.ac-msg').appendChild(dots);
      var ctl = ('AbortController' in window) ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, 30000);
      fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history }), signal: ctl ? ctl.signal : undefined })
        .then(function (r) { return r.json().catch(function () { return null; }); })
        .then(function (j) { done(j && typeof j.reply === 'string' && j.reply ? j : null); }, function () { done(null); });
      function done(j) { if (t) clearTimeout(t); wait.remove(); busy = false; send.disabled = false;
        if (j) { row('bot', j.reply, j.links); if (j.ok) history.push({ role: 'assistant', content: j.reply }); else history.pop(); }
        else { history.pop(); row('bot', DOWN, [{ label: 'Help centre', href: 'support.html' }]); }
        try { input.focus(); } catch (e) {} }
    }
    function open() { root.classList.add('open'); launch.setAttribute('aria-expanded', 'true');
      if (!greeted && live === false) { greeted = true; row('bot', SETUP, [{ label: 'Help centre', href: 'support.html' }]); }
      if (!greeted) { greeted = true; var c = el('div', 'ac-chips'); CHIPS.forEach(function (q) { var b = el('button', '', q); b.type = 'button'; b.addEventListener('click', function () { ask(q); }); c.appendChild(b); }); row('bot', HELLO, null, c); }
      try { input.focus(); } catch (e) {} }
    function close() { root.classList.remove('open'); launch.setAttribute('aria-expanded', 'false'); try { launch.focus(); } catch (e) {} }
    launch.addEventListener('click', open); x.addEventListener('click', close);
    form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); });
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root.classList.contains('open')) { e.stopPropagation(); close(); } });
  }
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  function probe() {
    ready(mount);
    try { var v = +sessionStorage.getItem(OK_KEY); if (v && Date.now() - v < OK_MS) { live = true; return; } } catch (e) {}
    var ctl = ('AbortController' in window) ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, 8000);
    fetch(FN + '?ping=1', { signal: ctl ? ctl.signal : undefined }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (t) clearTimeout(t); live = !!(j && j.ok === true && j.ai === true);
      if (live) { try { sessionStorage.setItem(OK_KEY, String(Date.now())); } catch (e) {} }
    }, function () { if (t) clearTimeout(t); live = false; });
  }
  probe();
})();
