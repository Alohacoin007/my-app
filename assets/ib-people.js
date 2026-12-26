/* IB 페이지 첫 화면의 3D 그림 (2026-12-26 사장님 시안 B 선택 "B 사람들로 진행해" — 예전 궤도 선 그림 자리).
   가운데 라임 = 나(파트너) · 둘레 여덟 = 내가 소개한 손님. 손님이 거래하면(살짝 뛰며 라임) 동전이 나에게 오고 "+$5" 가 뜬다 = 랏당 $5.
   손님이 직접 움직인다 (2026-12-26 사장님 "A 누르기로 진행해"): 둘레 사람을 누르면 그 사람이 거래한다 · 옆으로 밀면 돌아간다. 세로로 미는 것은 페이지 스크롤 그대로(touch-action:pan-y).
   실제 손님 수나 수익 자료가 아니라 뜻을 보여주는 그림이다 — 숫자를 쌓거나 합계를 보여주지 않는다.
   화면 밖·숨은 탭에서는 멈춘다 · 움직임 줄이기 설정이면 정지 그림 한 장 · 3D 가 안 되면 포스터(assets/ib-people.webp)가 그대로 남는다. 계약: tests/ib-page.test.js
   포스터 다시 만들기: 1020×1000 창에서 IbPeople.at(1.62) 을 투명 배경으로 찍어 webp 로 저장. */
(function(){
  'use strict';
  var stage=document.getElementById('ibStage'), T3=window.T3; if(!stage||!T3||window.IbPeople) return;
  var cv=document.createElement('canvas'), R; cv.setAttribute('aria-hidden','true');
  try{ R=new T3.WebGLRenderer({canvas:cv,antialias:true,alpha:true}); }catch(e){ return; }
  var still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches), small=Math.min(innerWidth,innerHeight)<700;
  var clamp=function(t){ return Math.min(1,Math.max(0,t)); }, smooth=function(t){ t=clamp(t); return t*t*(3-2*t); }, bump=function(t){ return t<=0||t>=1?0:Math.sin(Math.PI*t); };
  R.toneMapping=T3.NeutralToneMapping; R.toneMappingExposure=1; R.shadowMap.enabled=true; R.shadowMap.type=T3.PCFShadowMap;
  var sc=new T3.Scene(), cam=new T3.PerspectiveCamera(26,1,.1,100), pm=new T3.PMREMGenerator(R);
  sc.environment=pm.fromScene(new T3.RoomEnvironment(),.04).texture; sc.environmentIntensity=.55; pm.dispose();
  var key=new T3.DirectionalLight(0xffffff,2.4); key.position.set(-4,8,5); key.castShadow=true; key.shadow.mapSize.set(small?1024:2048,small?1024:2048); key.shadow.radius=5; key.shadow.normalBias=.03; key.shadow.bias=-.0004;
  Object.assign(key.shadow.camera,{left:-6,right:6,top:6,bottom:-6}); sc.add(key);
  var rim=new T3.DirectionalLight(0xCDF138,1.1); rim.position.set(6,3,-5); sc.add(rim);
  var floor=new T3.Mesh(new T3.PlaneGeometry(40,40),new T3.ShadowMaterial({opacity:.6})); floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; sc.add(floor);
  var dark=function(){ return new T3.MeshPhysicalMaterial({color:0x4a4a4d,roughness:.3,metalness:.45,clearcoat:.8,clearcoatRoughness:.2}); };
  var lime=new T3.MeshPhysicalMaterial({color:0xc6ee2a,roughness:.36,clearcoat:.5,envMapIntensity:.6,emissive:0x7fa000,emissiveIntensity:.25});
  var g=new T3.Group(), N=8, RING=2.35, TURN=6.4, BIG=1.42, STILL=1.62, people=[], line=new T3.MeshBasicMaterial({color:0x3c3c42}); sc.add(g);
  var body=new T3.LatheGeometry([[0,0],[.36,0],[.4,.06],[.385,.16],[.3,.46],[.2,.72],[.15,.84],[0,.86]].map(function(p){ return new T3.Vector2(p[0],p[1]); }),48), head=new T3.SphereGeometry(.235,40,28), coin=new T3.CylinderGeometry(.17,.17,.05,36);
  function man(m,s){ var o=new T3.Group(), h=new T3.Mesh(head,m); h.position.y=1; [new T3.Mesh(body,m),h].forEach(function(q){ q.castShadow=q.receiveShadow=true; o.add(q); }); o.scale.setScalar(s); g.add(o); return o; }
  function flat(geo,x,z,ry){ var q=new T3.Mesh(geo,line); q.rotation.set(-Math.PI/2,0,ry||0); q.position.set(x||0,.004,z||0); g.add(q); }
  var me=man(lime,BIG); [1.15,RING].forEach(function(r){ flat(new T3.RingGeometry(r-.008,r+.008,120)); });
  for(var i=0;i<N;i++){ var a=i/N*Math.PI*2, m=dark(), p=man(m,.86), c=new T3.Mesh(coin,lime), mid=(RING+.75)/2; p.position.set(Math.cos(a)*RING,0,Math.sin(a)*RING); c.castShadow=true; g.add(c);
    flat(new T3.PlaneGeometry(RING-1.5,.014),Math.cos(a)*mid,Math.sin(a)*mid,-a); people.push({p:p,m:m,c:c,a:a,ph:((i*5)%N)/N}); }
  var grey=new T3.Color(0x45454c), hot=new T3.Color(0xc6ee2a), hit=0, clock=STILL, next=STILL+1.2, turn=0, order=[0,5,2,7,4,1,6,3], used=false, over=null, trades=0;
  function seat(t){ people.forEach(function(q){ q.t0=t-((t/TURN+q.ph)%1)*TURN; q.hov=0; }); }                                             // 첫 장면 = 포스터와 같은 장면
  function trade(q){ if(clock-q.t0>1.1){ q.t0=clock; return true; } return false; }
  /* 거래 한 번: 뛴다 → 동전이 날아온다 → 내가 살짝 커진다. 아무도 안 누르면 1.7초마다, 한 번이라도 누른 뒤에는 3.2초마다 스스로 한 명씩 (누른 것이 잘 보이게) */
  function auto(){ if(clock<next) return; next=clock+(used?3.2:1.7); for(var k=0;k<N;k++){ var q=people[order[turn++%N]]; if(clock-q.t0>2.1){ q.t0=clock; return; } } }
  function pose(){ hit=0; people.forEach(function(q){ var u=clock-q.t0, w=smooth((u-.25)/1.1), r=RING-.35-(RING-.95)*w; q.hov+=((over===q?1:0)-q.hov)*.18;
      q.p.position.y=bump(u/.5)*.24; q.m.color.copy(grey).lerp(hot,Math.max(bump(u/.9)*.9,q.hov*.45));
      q.c.visible=u>.25&&u<1.36; q.c.position.set(Math.cos(q.a)*r,.35+bump(w)*.95,Math.sin(q.a)*r); q.c.rotation.set(w*9,-q.a,0); hit=Math.max(hit,bump((u-1.3)/.75)); });
    me.scale.setScalar(BIG*(1+hit*.06)); }
  var plus=document.getElementById('ibPlus'), you=document.getElementById('ibYou'), hint=document.getElementById('ibHint'), TOP=new T3.Vector3(0,2.05,0), FOOT=new T3.Vector3(0,0,0), v=new T3.Vector3();
  var last=0, rot=STILL*.16, vel=0, drag=null, moved=0, mx=0, my=0, tx=0, ty=0, W=0, H=0, seen=true, dead=false, frames=0, slow=0;
  function tag(el,at,dy,on){ if(!el) return; v.copy(at).project(cam); el.style.opacity=on; el.style.transform='translate('+((v.x+1)/2*W).toFixed(1)+'px,'+((1-v.y)/2*H+dy).toFixed(1)+'px) translate(-50%,-50%)'; }
  function draw(){ if(dead||!W) return; pose(); var far=Math.max(1,1.02/cam.aspect); mx+=(tx-mx)*.05; my+=(ty-my)*.05;
    g.rotation.y=rot+mx*.25; cam.position.set(0,7*far+my*1.6,12.6*far); cam.lookAt(0,.55,0); cam.updateMatrixWorld(); R.render(sc,cam); frames++;
    tag(plus,TOP,-30-hit*10,clamp(hit*1.8)); tag(you,FOOT,W<500?26:36,1); if(hint) hint.style.opacity=still||used?0:1;
    if(!stage.classList.contains('live')) stage.classList.add('live'); }
  function size(){ var w=stage.clientWidth, h=stage.clientHeight; if(!w||!h) return; W=w; H=h; R.setPixelRatio(Math.min(window.devicePixelRatio||1,slow>30?1:2)); R.setSize(W,H,false); cam.aspect=W/H; cam.updateProjectionMatrix(); draw(); }
  function loop(now){ if(dead||still) return; requestAnimationFrame(loop); var dt=last?(now-last)/1000:0; last=now; if(!seen||document.hidden) return;
    if(slow<=30&&frames>10&&dt>.045&&dt<1){ if(++slow>30){ size(); key.shadow.autoUpdate=false; } }                       // 느린 기기: 해상도를 낮추고 그림자 갱신을 멈춘다
    dt=Math.min(dt,.1); clock+=dt; auto(); if(drag===null){ vel*=.94; rot+=vel+dt*(used?.05:.16); } draw(); }
  /* 누른 자리에서 가장 가까운 사람 (사람의 화면 크기 안에서만 · 손가락용 최소 26px) */
  function spot(q){ v.set(q.p.position.x,.55,q.p.position.z); g.localToWorld(v); var far=v.distanceTo(cam.position); v.project(cam); return [(v.x+1)/2*W,(1-v.y)/2*H,far]; }
  function pick(ev){ var b=cv.getBoundingClientRect(), best=null, near=1e9; people.forEach(function(q){ var s=spot(q), d=Math.hypot(ev.clientX-b.left-s[0],(ev.clientY-b.top-s[1])*.7); if(d<Math.max(26,H*1.3/s[2])&&d<near){ near=d; best=q; } }); return best; }
  if(!still){ stage.classList.add('play');
    cv.addEventListener('pointerdown',function(ev){ if(ev.button) return; drag=ev.clientX; moved=0; vel=0; try{ cv.setPointerCapture(ev.pointerId); }catch(_){} });
    cv.addEventListener('pointermove',function(ev){ if(drag!==null){ var d=ev.clientX-drag; moved+=Math.abs(d); drag=ev.clientX; if(moved>5){ vel=d*.006; rot+=vel; } } else if(ev.pointerType==='mouse'){ over=pick(ev); cv.style.cursor=over?'pointer':'grab'; } });
    cv.addEventListener('pointerleave',function(){ over=null; });
    cv.addEventListener('pointercancel',function(){ drag=null; });
    cv.addEventListener('pointerup',function(ev){ if(drag===null) return; drag=null; if(moved>=8) return; var q=pick(ev); if(q){ used=true; if(hint) hint.style.opacity=0; if(trade(q)) trades++; next=Math.max(next,clock+2.4); } }); }
  if(!still) window.addEventListener('pointermove',function(ev){ if(ev.pointerType==='mouse'){ tx=ev.clientX/innerWidth-.5; ty=ev.clientY/innerHeight-.5; } },{passive:true});
  cv.addEventListener('webglcontextlost',function(){ dead=true; stage.classList.remove('live'); [plus,you,hint].forEach(function(t){ if(t){ t.style.opacity=''; t.style.transform=''; } }); });   // 포스터로 되돌아간다
  seat(STILL); stage.appendChild(cv);
  window.IbPeople={ get frames(){ return frames; }, get people(){ return people.length; }, get trades(){ return trades; }, get turn(){ return rot; }, spot:function(i){ var b=cv.getBoundingClientRect(), s=spot(people[i]); return [b.left+s[0],b.top+s[1]]; },
    at:function(t){ still=true; clock=t; rot=t*.16; seat(t); draw(); } };
  if('IntersectionObserver' in window) new IntersectionObserver(function(r){ seen=r[r.length-1].isIntersecting; }).observe(stage);
  if('ResizeObserver' in window) new ResizeObserver(size).observe(stage); else window.addEventListener('resize',size);
  size(); if(!still) requestAnimationFrame(loop);
})();
