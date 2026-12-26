/* 로그인 화면(login.html — WebTrade · My Account · 바로 들어옴 공용) 왼쪽 시세 (2026-12-26 사장님 시안 A 승인): 다섯 종목이 차례로 — 가격 · 변동 % · 당일 고가 · 당일 저가.
   원칙: **서버 값만.** 가격 = prices, 전일 종가와 고저 = 일봉(fx-prices / stock-prices ?tf=D1). 못 받은 칸은 "—", 가격이 하나도 없으면 통째로 비워 둔다(지어내지 않는다).
   변동 % = 전일 종가 대비. FX 일요일 밤의 짧은 봉은 월요일에 합친다(안 합치면 월요일의 "전일"이 두 시간짜리 봉이 된다).
   읽기 전용이고 로그인과 무관하다: 입력칸 · 세션 · 저장소를 만지지 않으며, 이 파일이 실패해도 로그인은 그대로 된다. 계약: tests/login-page.test.js */
(function(){
  'use strict';
  var face=document.getElementById('face'); if(!face||face.dataset.quotes) return; face.dataset.quotes='1';
  var BASE='https://grxnbgtfnaayeluenvqh.supabase.co', KEY='sb_publishable_ow1DihBdAAvNtnb1H0Kojw_7vbeMKFu', HEAD={headers:{apikey:KEY,Authorization:'Bearer '+KEY}};
  var LIST=[['SPACEX','SpaceX',2,'stock'],['XAUUSD','Gold',2,'fx'],['EURUSD','EUR/USD',5,'fx'],['NVDA','NVIDIA',2,'stock'],['GBPUSD','GBP/USD',5,'fx']];
  var POLL=+window.__LOGIN_POLL_MS||3000, TURN=+window.__LOGIN_TURN_MS||3600, DAY_MS=300000, DASH='\u2014';
  var box=face.querySelector('.num'), out=box.querySelector('span'), cell=face.querySelectorAll('.kv b'), tabs=face.querySelectorAll('.tabs button');
  var px={}, day={}, cur=0, shown='', turn=0, auto=!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
  function get(url,ms){ var c=('AbortController' in window)?new AbortController():null, t=c&&setTimeout(function(){ c.abort(); },ms);
    return fetch(url,Object.assign({signal:c?c.signal:undefined},HEAD)).then(function(r){ return r.ok?r.json():null; }).catch(function(){ return null; }).then(function(j){ clearTimeout(t); return j; }); }
  function fmt(v,d){ return v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}); }

  // 큰 숫자를 칸에 맞춘다. 줄 높이는 바깥 칸이 갖고 있어서 글자가 작아져도 아래가 밀리지 않는다.
  function fit(){ out.style.fontSize=''; var r=document.createRange(); r.selectNodeContents(out); var w=r.getBoundingClientRect().width, max=face.clientWidth; if(max>0&&w>max) out.style.fontSize=Math.floor(parseFloat(getComputedStyle(out).fontSize)*max/w)+'px'; }
  function put(el,text,cls){ if(el.textContent!==text) el.textContent=text; el.className=cls||''; }
  function render(){ var q=LIST[cur], p=px[q[0]], d=day[q[0]]; if(!p) return;
    var s=fmt(p,q[2]), key=q[0]+s, cut=q[2]===5?s.length-1:s.indexOf('.');
    if(shown!==key){ var turned=shown.indexOf(q[0])!==0; shown=key; out.innerHTML=s.slice(0,cut)+'<small>'+s.slice(cut)+'</small>'; fit();
      if(turned){ out.classList.remove('in'); void out.offsetWidth; out.classList.add('in'); } }
    var pct=d&&d.prev?(p/d.prev-1)*100:null, r=pct==null?null:Math.round(pct*100)/100;
    put(cell[0],r==null?DASH:(r>0?'+':r<0?'\u2212':'')+Math.abs(r).toFixed(2)+'%',!r?'':r>0?'up':'dn');
    put(cell[1],d?fmt(Math.max(d.h,p),q[2]):DASH); put(cell[2],d?fmt(Math.min(d.l,p),q[2]):DASH);          // 지금 가격이 고저 밖에 있을 수는 없다
    tabs.forEach(function(b,i){ b.setAttribute('aria-pressed',i===cur); }); face.classList.add('ready'); }
  function next(){ for(var i=1;i<=LIST.length;i++){ var k=(cur+i)%LIST.length; if(px[LIST[k][0]]){ cur=k; break; } } render(); }
  tabs.forEach(function(b,i){ b.addEventListener('click',function(){ auto=false; if(px[LIST[i][0]]){ cur=i; render(); } }); });   // 직접 고르면 자동 넘김을 멈춘다

  function poll(){ if(document.hidden) return; get(BASE+'/rest/v1/prices?symbol=in.('+LIST.map(function(q){ return q[0]; }).join(',')+')&select=symbol,mid',6000).then(function(j){
    if(!Array.isArray(j)) return; j.forEach(function(x){ if(+x.mid>0) px[x.symbol]=+x.mid; });
    if(!px[LIST[cur][0]]) next(); else render();
    if(!turn&&shown) turn=setInterval(function(){ if(auto&&!document.hidden) next(); },TURN); }); }
  // 일봉 → 오늘 고저 + 전일 종가
  function fold(rows,fx){ var o=[]; rows.forEach(function(k){ var b={t:+k.t,h:+k.h,l:+k.l,c:+k.c}, last=o[o.length-1]; if(!(b.h>0&&b.l>0&&b.c>0)) return;
      if(fx&&last&&new Date(last.t).getUTCDay()===0){ b.h=Math.max(b.h,last.h); b.l=Math.min(b.l,last.l); o.pop(); } o.push(b); });
    var n=o.length; return n>1?{h:o[n-1].h,l:o[n-1].l,prev:o[n-2].c}:null; }
  function days(){ if(document.hidden) return; LIST.forEach(function(q){ get(BASE+'/functions/v1/'+q[3]+'-prices?candles='+q[0]+'&tf=D1&n=200',12000).then(function(j){
    var d=j&&Array.isArray(j.candles)?fold(j.candles.slice(-6),q[3]==='fx'):null; if(d){ day[q[0]]=d; render(); } }); }); }
  poll(); days(); setInterval(poll,POLL); setInterval(days,DAY_MS);
  document.addEventListener('visibilitychange',function(){ if(!document.hidden) poll(); }); window.addEventListener('resize',function(){ if(shown) fit(); });
  if(document.fonts&&document.fonts.ready) document.fonts.ready.then(function(){ if(shown) fit(); });
})();
