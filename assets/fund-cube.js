/* Alpha Fund 첫 화면의 3D 큐브 (2026-12-25 사장님 시안 A 승인 "A로 진행해").
   큰 큐브 = 펀드 전체 · 라임 큐브 = 내 몫. **부피 비율이 실제 지분과 같다** (지분은 fund.html 이 서버 값으로 계산해 넘긴다 — 여기서는 숫자를 만들지 않는다).
   한 바퀴 10초: 나온다 → 떠서 한 바퀴 돈다 → 다시 끼워진다 → 물결. 작은 칸이 들락날락 = 데스크가 거래를 열고 닫는 모습.
   수익이 오르는 것처럼 보이는 움직임은 넣지 않는다. 화면 밖·숨은 탭에서는 멈춘다 · 움직임 줄이기 설정이면 정지 그림 한 장 · 3D 가 안 되면 포스터 그림이 그대로 남는다.
   쓰는 법: FundCube.set(지분 0~1, 둘째 줄 글자). 계약: tests/fund-page.test.js */
(function(){
  'use strict';
  var stage=document.getElementById('cubeStage'), T3=window.T3; if(!stage||!T3||window.FundCube) return;
  var cv=document.createElement('canvas'), R; cv.setAttribute('aria-hidden','true');
  try{ R=new T3.WebGLRenderer({canvas:cv,antialias:true,alpha:true}); }catch(e){ return; }
  var still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches), small=Math.min(innerWidth,innerHeight)<700;
  var clamp=function(t){ return Math.min(1,Math.max(0,t)); }, smooth=function(t){ t=clamp(t); return t*t*(3-2*t); }, bump=function(t){ return t<=0||t>=1?0:Math.pow(Math.sin(Math.PI*t),2); }, ease=function(t){ return 1-Math.pow(1-clamp(t),3); };
  R.toneMapping=T3.NeutralToneMapping; R.toneMappingExposure=.92; R.shadowMap.enabled=true; R.shadowMap.type=T3.PCFShadowMap;
  var sc=new T3.Scene(), cam=new T3.PerspectiveCamera(28,1,.1,100), pm=new T3.PMREMGenerator(R);
  sc.environment=pm.fromScene(new T3.RoomEnvironment(),.04).texture; sc.environmentIntensity=.42; pm.dispose();
  var key=new T3.DirectionalLight(0xffffff,2.1); key.position.set(-3.5,8,5); key.castShadow=true; key.shadow.mapSize.set(small?1024:2048,small?1024:2048); key.shadow.radius=6; key.shadow.normalBias=.04; key.shadow.bias=-.0004;
  Object.assign(key.shadow.camera,{left:-6,right:6,top:6,bottom:-6}); sc.add(key);
  var rim=new T3.DirectionalLight(0xCDF138,.9); rim.position.set(-6,3,-5); sc.add(rim);
  var floor=new T3.Mesh(new T3.PlaneGeometry(40,40),new T3.ShadowMaterial({opacity:.55})); floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; sc.add(floor);
  var dark=new T3.MeshPhysicalMaterial({color:0x3a3a40,roughness:.32,metalness:.3,clearcoat:.8,clearcoatRoughness:.2});
  var lime=new T3.MeshPhysicalMaterial({color:0xc6ee2a,roughness:.42,clearcoat:.35,envMapIntensity:.55,emissive:0x7fa000,emissiveIntensity:.22});
  var g=new T3.Group(), N=12, S=.27, L=N*S, CY=10, cells=[], pops=[], vis=[], o=new T3.Object3D(); sc.add(g);
  var mine=new T3.Mesh(new T3.RoundedBoxGeometry(1,1,1,4,.03),lime); mine.castShadow=mine.receiveShadow=true; g.add(mine);
  for(var x=0;x<N;x++) for(var y=0;y<N;y++) for(var z=0;z<N;z++) cells.push([x,y,z]);
  cells.forEach(function(c,i){ var f=[c[0]===N-1,c[2]===N-1,c[1]===N-1], r=Math.sin(i*127.1)*43758.5, q=r-Math.floor(r); pops.push(f.filter(Boolean).length===1&&q<.17?{ax:f[0]?0:f[2]?1:2,ph:q*80}:null); });
  var inst=new T3.InstancedMesh(new T3.RoundedBoxGeometry(S*.95,S*.95,S*.95,1,.026),dark,cells.length); inst.castShadow=inst.receiveShadow=true; inst.frustumCulled=false; g.add(inst);
  var share=0, side=1, e=.5, up=.75, clock=0, last=0, rot=-.62, vel=0, drag=null, mx=0, my=0, tx=0, ty=0, W=0, H=0, seen=true, dead=false, frames=0, slow=0, v=new T3.Vector3(), UP=new T3.Vector3(0,1,0);
  function setShare(s){ share=Math.min(.6,Math.max(.004,s)); side=L*Math.cbrt(share); var a=N-Math.ceil(side/S-.02); vis=[];
    cells.forEach(function(c,i){ if(c.every(function(q){ return q>=a; })) return; if(c.some(function(q){ return q===0||q===N-1; })||c.every(function(q){ return q>=a-1; })) vis.push(i); }); }   // 안 보이는 속 칸은 그리지 않는다
  function pose(t){ var u=t<1.2?0:(t-1.2)%CY, out=smooth(u/1.1)*(1-smooth(u-7.4)), spin=smooth((u-2.2)/2.6), air=bump((u-1.9)/3.2), hit=t>9.2?u-8.35:-1;
    for(var n=0;n<vis.length;n++){ var i=vis[n], c=cells[i], p=ease(t*1.1-c[1]*.05), far=Math.hypot(N-1-c[0],N-1-c[1],N-1-c[2])/N, k=1+(hit>=0?bump((hit-far*.55)/.5)*.075:0);
      var d=[(c[0]-(N-1)/2)*S*k,L/2+(c[1]*S+S/2-L/2)*k,(c[2]-(N-1)/2)*S*k], q=pops[i]; if(q&&t>2) d[q.ax]+=bump(((t+q.ph)%5.5)/1.7)*S*.8;
      o.position.set(d[0],d[1]+(1-p)*2.4,d[2]); o.scale.setScalar(p<=0?.0001:1); o.updateMatrix(); inst.setMatrixAt(n,o.matrix); }
    inst.count=vis.length; inst.instanceMatrix.needsUpdate=true;
    var h=side/2; e=out*.5+air*.22; up=out*.75+air*.35+Math.sin(t*1.7)*.05*out;
    mine.visible=t>.9; mine.scale.setScalar(side*(.985+.015*out)); mine.rotation.y=spin*Math.PI*2; mine.position.set(L/2-h+e,L-h+up,L/2-h+e); }
  var tagM=document.getElementById('cubeMine'), tagF=document.getElementById('cubeFund');
  function tag(el,px,py,pz,dx,dy,on){ if(!el) return; v.set(px,py,pz).applyAxisAngle(UP,g.rotation.y).project(cam); var X=(v.x+1)/2*W+dx, Y=(1-v.y)/2*H+dy;
    el.style.opacity=on; el.style.transform='translate('+Math.max(0,Math.min(W-el.offsetWidth,X)).toFixed(1)+'px,'+Math.max(0,Math.min(H-el.offsetHeight,Y)).toFixed(1)+'px)'; }
  function draw(t){ if(dead||!W) return; pose(t); var far=Math.max(1,1.15/cam.aspect); mx+=(tx-mx)*.05; my+=(ty-my)*.05;
    cam.position.set(-mx*2.2,5.7*(.6+.4*far)+my*1.4,10.9*far); cam.lookAt(0,1.95,0); g.rotation.y=Math.sin(t*.45)*.22+rot; R.render(sc,cam); frames++;
    var on=clamp((t-1.5)*2), h=side/2; tag(tagM,L/2-h+e,L+up,L/2-h+e,-62,-92,on); tag(tagF,0,0,0,-Math.min(W*.47,300),Math.min(W*.12,44),on);
    if(!stage.classList.contains('live')) stage.classList.add('live'); }
  function size(){ var w=stage.clientWidth, h=stage.clientHeight; if(!w||!h) return; W=w; H=h; R.setPixelRatio(Math.min(window.devicePixelRatio||1,slow>30?1:2)); R.setSize(W,H,false); cam.aspect=W/H; cam.updateProjectionMatrix(); if(still) draw(3); }
  function loop(now){ if(dead) return; requestAnimationFrame(loop); var dt=last?(now-last)/1000:0; last=now; if(!seen||document.hidden) return;
    if(slow<=30&&frames>10&&dt>.045&&dt<1){ if(++slow>30){ size(); key.shadow.autoUpdate=false; } }                       // 느린 기기: 해상도를 낮추고 그림자 갱신을 멈춘다
    clock+=Math.min(dt,.1); if(drag===null){ vel*=.94; rot+=vel; } draw(clock); }
  cv.addEventListener('pointerdown',function(ev){ drag=ev.clientX; vel=0; try{ cv.setPointerCapture(ev.pointerId); }catch(_){} });
  cv.addEventListener('pointermove',function(ev){ if(drag===null) return; vel=(ev.clientX-drag)*.008; rot+=vel; drag=ev.clientX; if(still) draw(3); });
  ['pointerup','pointercancel'].forEach(function(n){ cv.addEventListener(n,function(){ drag=null; }); });
  if(!still) window.addEventListener('pointermove',function(ev){ if(ev.pointerType==='mouse'){ tx=ev.clientX/innerWidth-.5; ty=ev.clientY/innerHeight-.5; } },{passive:true});
  cv.addEventListener('webglcontextlost',function(){ dead=true; stage.classList.remove('live'); [tagM,tagF].forEach(function(t){ if(t){ t.style.opacity=''; t.style.transform=''; } }); });   // 포스터로 되돌아간다
  setShare(.07); stage.appendChild(cv);
  window.FundCube={ set:function(s){ setShare(s); if(still) draw(3); }, get frames(){ return frames; }, get share(){ return share; }, at:function(t){ still=true; draw(t); } };
  if('IntersectionObserver' in window) new IntersectionObserver(function(r){ seen=r[r.length-1].isIntersecting; }).observe(stage);
  if('ResizeObserver' in window) new ResizeObserver(size).observe(stage); else window.addEventListener('resize',size);
  size(); if(!still) requestAnimationFrame(loop);
})();
