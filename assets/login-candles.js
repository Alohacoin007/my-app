/* 터미널 로그인(login.html?skin=wt)의 스페이스X 가격과 3D 봉차트 (2026-12-26 사장님 시안 A 승인 "A로 진행해").
   원칙: **서버 값만** — 가격 = prices 의 SPACEX, 봉 = stock-prices 의 1시간 실봉(SPCX) 마지막 28개. 못 받으면 비워 둔다(지어내지 않는다).
   읽기 전용이고 로그인과 무관하다: 입력칸 · 세션 · 저장소를 만지지 않으며, 이 파일이 실패해도 로그인은 그대로 된다.
   3D(vendor/three-lite.js)는 봉을 받은 뒤에만 불러온다 · 데이터 절약 모드나 3D 가 안 되는 기기면 가격만 · 움직임 줄이기 설정이면 정지 그림.
   계약: tests/login-page.test.js */
(function(){
  'use strict';
  var main=document.querySelector('.lg-main'), face=document.getElementById('face'); if(!main||!face||window.LoginCandles) return;
  var BASE='https://grxnbgtfnaayeluenvqh.supabase.co', KEY='sb_publishable_ow1DihBdAAvNtnb1H0Kojw_7vbeMKFu', HEAD={headers:{apikey:KEY,Authorization:'Bearer '+KEY}};
  var lbl=face.querySelector('.lbl'), num=face.querySelector('.num'), POLL=+window.__LOGIN_POLL_MS||3000, KEEP=28, api=window.LoginCandles={count:0,frames:0};
  function get(url,ms){ var c=('AbortController' in window)?new AbortController():null, t=c&&setTimeout(function(){ c.abort(); },ms);
    return fetch(url,Object.assign({signal:c?c.signal:undefined},HEAD)).then(function(r){ return r.ok?r.json():null; }).catch(function(){ return null; }).then(function(j){ clearTimeout(t); return j; }); }

  // ── 가격 ──
  function poll(){ if(document.hidden) return; get(BASE+'/rest/v1/prices?symbol=eq.SPACEX&select=symbol,mid',6000).then(function(j){ var row=Array.isArray(j)?j.filter(function(x){ return x.symbol==='SPACEX'; })[0]:null, m=row?+row.mid:0; if(!(m>0)) return;
    var s=m.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); if(num.textContent===s) return;
    lbl.textContent='SpaceX'; num.innerHTML=s.slice(0,-1)+'<em>'+s.slice(-1)+'</em>'; face.classList.add('ready'); }); }
  poll(); setInterval(poll,POLL); document.addEventListener('visibilitychange',function(){ if(!document.hidden) poll(); });

  // ── 봉 ──
  var net=navigator.connection; if((net&&net.saveData)||!window.WebGLRenderingContext) return;
  get(BASE+'/functions/v1/stock-prices?candles=SPACEX&tf=H1',12000).then(function(j){
    var K=((j&&j.candles)||[]).map(function(c){ return [+c.o,+c.h,+c.l,+c.c]; }).filter(function(k){ return k.every(function(v){ return v>0&&isFinite(v); }); }).slice(-KEEP);
    if(K.length<10) return;
    var s=document.createElement('script'); s.src='vendor/three-lite.js?v=1'; s.onload=function(){ try{ build(K); }catch(e){} }; document.body.appendChild(s); });

  function build(K){
    var T3=window.T3, cv=document.createElement('canvas'), R; if(!T3) return;
    try{ R=new T3.WebGLRenderer({canvas:cv,antialias:true,alpha:true}); }catch(e){ return; }
    var stage=document.createElement('div'), cap=document.createElement('div'); stage.className='wt-stage'; stage.setAttribute('aria-hidden','true'); cap.className='wt-cap'; cap.textContent='Hourly';
    stage.appendChild(cv); main.insertBefore(stage,main.firstChild); main.appendChild(cap);
    var still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches), small=Math.min(innerWidth,innerHeight)<700, N=K.length;
    R.toneMapping=T3.NeutralToneMapping; R.toneMappingExposure=.95; R.shadowMap.enabled=true; R.shadowMap.type=T3.PCFShadowMap;
    var sc=new T3.Scene(), cam=new T3.PerspectiveCamera(30,1,.1,100), pm=new T3.PMREMGenerator(R);
    sc.environment=pm.fromScene(new T3.RoomEnvironment(),.04).texture; sc.environmentIntensity=.45; pm.dispose();
    var key=new T3.DirectionalLight(0xffffff,2.2); key.position.set(-4,9,6); key.castShadow=true; key.shadow.mapSize.set(small?1024:2048,small?1024:2048); key.shadow.radius=6; key.shadow.normalBias=.03;
    Object.assign(key.shadow.camera,{left:-9,right:9,top:8,bottom:-8}); sc.add(key);
    var floor=new T3.Mesh(new T3.PlaneGeometry(60,60),new T3.ShadowMaterial({opacity:.6})); floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; sc.add(floor);
    var mat=function(c,o){ return new T3.MeshPhysicalMaterial(Object.assign({color:c,roughness:.38,clearcoat:.5,clearcoatRoughness:.25},o)); };
    var up=mat(0xc6ee2a,{emissive:0x7fa000,emissiveIntensity:.2,envMapIntensity:.55}), down=mat(0x9a9aa2);      // 오른 봉 = 라임 · 내린 봉 = 회색
    var lo=Math.min.apply(null,K.map(function(k){ return k[2]; })), hi=Math.max.apply(null,K.map(function(k){ return k[1]; })), Y=function(v){ return .35+(v-lo)/((hi-lo)||1)*3.5; };
    var g=new T3.Group(); sc.add(g);
    var bars=K.map(function(k,i){ var o=Y(k[0]), h=Y(k[1]), l=Y(k[2]), c=Y(k[3]), m=k[3]>=k[0]?up:down, bh=Math.max(.05,Math.abs(c-o)), q=new T3.Group();
      var b=new T3.Mesh(new T3.RoundedBoxGeometry(.3,bh,.3,3,Math.min(.03,bh/3)),m), w=new T3.Mesh(new T3.RoundedBoxGeometry(.045,Math.max(.05,h-l),.045,1,.01),m);
      b.position.y=(o+c)/2; w.position.y=(h+l)/2; b.castShadow=w.castShadow=b.receiveShadow=true; q.add(b,w); q.position.x=(i-(N-1)/2)*.42; g.add(q); return q; });
    var W=0, H=0, clock=0, last=0, slow=0, mx=0, my=0, tx=0, ty=0, dead=false, clamp=function(t){ return Math.min(1,Math.max(0,t)); };
    // 처음에 하나씩 솟고, 그 뒤로 천천히 좌우로 돌며 물결이 지나간다. 봉의 높이(가격)는 움직이지 않는다.
    function draw(t){ if(dead||!W) return;
      bars.forEach(function(q,i){ var p=1-Math.pow(1-clamp((t-.1-i*.045)/.8),3), d=Math.abs(((t*.55)%5)*9-6-i); q.scale.y=Math.max(.0001,p); q.position.z=t>2.4&&d<2.4?Math.pow(Math.cos(d/2.4*Math.PI/2),2)*.55:0; });
      mx+=(tx-mx)*.05; my+=(ty-my)*.05; var wide=innerWidth>900; g.rotation.y=(wide?.62:.45)+Math.sin(t*.22)*.13;
      cam.position.set(-mx*1.6,3.6+my*1.2,wide?12.6*Math.max(1,1.12/cam.aspect):16); cam.lookAt(0,1.95,0);
      R.render(sc,cam); api.frames++; }
    function size(){ var w=stage.clientWidth, h=stage.clientHeight; if(!w||!h) return; W=w; H=h; R.setPixelRatio(Math.min(window.devicePixelRatio||1,slow>30?1:2)); R.setSize(W,H,false); cam.aspect=W/H; cam.updateProjectionMatrix(); if(still) draw(9); }
    function loop(now){ if(dead) return; requestAnimationFrame(loop); var dt=last?(now-last)/1000:0; last=now; if(document.hidden) return;
      if(slow<=30&&api.frames>10&&dt>.045&&dt<1){ if(++slow>30){ size(); key.shadow.autoUpdate=false; } }                 // 느린 기기: 해상도를 낮추고 그림자 갱신을 멈춘다
      clock+=Math.min(dt,.1); draw(clock); }
    cv.addEventListener('webglcontextlost',function(){ dead=true; stage.remove(); cap.remove(); });
    if(!still) window.addEventListener('pointermove',function(e){ if(e.pointerType==='mouse'){ tx=e.clientX/innerWidth-.5; ty=e.clientY/innerHeight-.5; } },{passive:true});
    if('ResizeObserver' in window) new ResizeObserver(size).observe(stage); else window.addEventListener('resize',size);
    api.count=N; size(); if(!still) requestAnimationFrame(loop);
  }
})();
