/* About 네 가지 약속 그림의 움직임 (2026-12-27 사장님 "지구 밑에 그림들에게도 액션을 넣어" → 시안 승인).
   화면에 들어오면 블록이 내려앉으며 쌓이고, 그다음은 저마다 뜻에 맞게 움직인다. 누르거나 가리키면 바로 반응한다.
     가격 = 실제 EUR/USD 시간봉 64개 (홈 첫 화면과 같은 fx-prices ?candles) · 가리킨 시간의 실제 종가가 글로 뜬다. 봉을 못 받으면 포스터와 그 날짜가 남는다 — 가격을 지어내지 않는다.
     저울 = 작은 돈도 큰돈도 똑같이 뛰고 저울은 다시 수평이 된다 · 내 돈 = 한쪽이 움직여도 다른 쪽은 그대로 · 한 계좌 = 세 층이 맞물려 한 덩어리.
   3D 엔진은 하나만 켜서 보이는 그림만 그리고, 그 결과를 각 그림의 캔버스에 옮긴다. 화면 밖·숨은 탭에서는 멈춘다 · 움직임 줄이기면 정지 그림 · 3D 가 안 되면 포스터(assets/about-*.webp).
   계약: tests/about-page.test.js · 포스터 다시 만들기: AboutActs.poster(i) 의 캔버스를 webp 로 저장 (가격은 글의 날짜도 같이 바꾼다). */
(function(){
  'use strict';
  var wrap=document.getElementById('vows'), cap=document.getElementById('pxCap'), T3=window.T3; if(!wrap||!cap||!T3||window.AboutActs) return;
  var figs=wrap.querySelectorAll('.pic'), POSTER=cap.textContent, src=document.createElement('canvas'), R; try{ R=new T3.WebGLRenderer({canvas:src,antialias:true,alpha:true,preserveDrawingBuffer:true}); }catch(e){ return; }
  var clamp=function(t){return Math.min(1,Math.max(0,t))},ease=function(t){t=clamp(t);return 1-Math.pow(1-t,3)},io2=function(t){t=clamp(t);return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2},bump=function(t){return t<=0||t>=1?0:Math.sin(Math.PI*t)},rnd=function(i,k){var s=Math.sin(i*127.1+k*311.7)*43758.5453;return s-Math.floor(s)};
  var still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches),slow=0,dead=false;R.toneMapping=T3.NeutralToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T3.PCFShadowMap;
  var pm=new T3.PMREMGenerator(R),env=pm.fromScene(new T3.RoomEnvironment(),.04).texture,geo=new T3.RoundedBoxGeometry(.93,.93,.93,1,.09),mat=new T3.MeshPhysicalMaterial({color:0xffffff,roughness:.34,metalness:.18,clearcoat:.7,clearcoatRoughness:.22}),D=new T3.Color(0x3b3b40),L=new T3.Color(0xbfee1c),M=new T3.Color(0x8d8d92),o=new T3.Object3D(),v=new T3.Vector3(),c=new T3.Color();
  function box(w,h,d,col){var a=[];for(var x=0;x<w;x++)for(var y=0;y<h;y++)for(var z=0;z<d;z++)a.push([x-(w-1)/2,y+.5,z-(d-1)/2,col]);return a}
  function scene(cam,view){var s=new T3.Scene(),k=new T3.PerspectiveCamera(26,1200/760,.1,120);s.environment=env;s.environmentIntensity=.5;var key=new T3.DirectionalLight(0xffffff,2.7);key.position.set(-5,9,6);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.radius=5;key.shadow.normalBias=.03;key.shadow.bias=-.0004;Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7});s.add(key);
    var rim=new T3.DirectionalLight(0xCDF138,1.3);rim.position.set(7,3,-6);s.add(rim);var f=new T3.Mesh(new T3.PlaneGeometry(60,60),new T3.ShadowMaterial({opacity:.6}));f.rotation.x=-Math.PI/2;f.receiveShadow=true;s.add(f);var g=new T3.Group();g.rotation.y=cam[3];s.add(g);
    k.position.set(0,cam[1],cam[0]);k.lookAt(0,cam[2],0);k.setViewOffset(1200,760,view[0],view[1],view[2],view[3]);k.updateProjectionMatrix();k.updateMatrixWorld();return {s:s,k:k,g:g,parts:[],view:view,t:0,seen:false,base:cam[3]}}
  /* 덩어리 하나: cells 를 자기 자리(p)에 두고, 들어올 때 하나씩 내려앉는다 */
  function part(S,cells,u,p,wait){var m=new T3.InstancedMesh(geo,mat,cells.length),h=new T3.Group();m.castShadow=m.receiveShadow=true;m.frustumCulled=false;h.add(m);h.position.set(p[0],p[1],p[2]);cells.forEach(function(q,i){m.setColorAt(i,q[3])});var P={m:m,h:h,cells:cells,u:u,wait:wait,done:false,at:0,p:p};S.parts.push(P);return P}
  function set(P,i,x,y,z,s){o.position.set(x*P.u,y*P.u,z*P.u);o.scale.setScalar(Math.max(.0001,s*P.u));o.updateMatrix();P.m.setMatrixAt(i,o.matrix)}
  function land(P,t){if(P.done)return;var all=true;P.cells.forEach(function(q,i){var k=ease((t-P.wait(q,i))/.62);if(k<1)all=false;set(P,i,q[0]+(rnd(i,2)-.5)*5*(1-k),q[1]+(9+rnd(i,1)*12)*(1-k),q[2]+(rnd(i,3)-.5)*5*(1-k),clamp(k*2.5))});P.m.instanceMatrix.needsUpdate=true;P.done=all}
  function where(S,x,y,z,par){v.set(x,y,z);(par||S.g).localToWorld(v).project(S.k);return [(v.x+1)/2,(1-v.y)/2]}

  /* 1 가격: 왼쪽부터 쌓인다 → 물결이 한 번씩 지나간다 → 가리키는 시간의 막대가 솟고 그 시간의 실제 가격이 뜬다 */
  function price(bars){var S=scene([13.4,4.2,1.2,-.42],[170,150,1030,520]),cl=bars.map(function(b){return b.c}),lo=Math.min.apply(0,cl),hi=Math.max.apply(0,cl),cells=[],col=[];cl.forEach(function(x,i){var h=2+Math.round((x-lo)/(hi-lo)*16);col.push([cells.length,h*2]);for(var y=0;y<h;y++)for(var z=0;z<2;z++)cells.push([i-31.5,y+.5,z-.5,y===h-1?L:D])});
    var P=part(S,cells,.128,[0,0,0],function(q,i){return (q[0]+31.5)*.022+q[1]*.02+rnd(i,4)*.12});S.g.add(P.h);var up=cl.map(function(){return 0}),was=cl.map(function(){return 0}),over=-1,rel=0,def=span(bars),txt='';
    S.tick=function(t,d){land(P,t);if(txt===''){cap.textContent=txt=def}if(!P.done)return;if(rel&&t>rel){rel=0;over=-1}var w=((t-3)%5)/2.6*78-7;for(var i=0;i<64;i++){var g=over>=0?(i===over?1:Math.abs(i-over)===1?.35:0):t>3?Math.exp(-Math.pow((i-w)/2.6,2))*.55:0;up[i]+=(g-up[i])*Math.min(1,d*(over>=0?16:9));if(Math.abs(up[i]-was[i])<.004)continue;was[i]=up[i];for(var j=0;j<col[i][1];j++){var n=col[i][0]+j,q=cells[n];set(P,n,q[0],q[1]+up[i]*3,q[2]+up[i]*1.2,1);P.m.setColorAt(n,c.copy(q[3]).lerp(L,clamp(up[i]*1.1)))}}P.m.instanceMatrix.needsUpdate=true;P.m.instanceColor.needsUpdate=true;
      var s=over<0?def:'EUR/USD '+bars[over].c.toFixed(5)+' \u00b7 '+new Date(bars[over].t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',timeZone:'UTC'})+' UTC';if(s!==txt)cap.textContent=txt=s};
    S.move=function(x){var b=-1,m=.03;for(var i=0;i<64;i++){var e=Math.abs(where(S,(i-31.5)*.128,1,0)[0]-x);if(e<m){m=e;b=i}}over=b;rel=0};S.leave=function(touch){if(touch)rel=S.t+2.5;else over=-1};S.tap=function(x){S.move(x);rel=S.t+2.5};S.info=function(){return over};return S}

  /* 2 저울: 작은 돈도 큰돈도 똑같이 뛰고, 저울은 늘 다시 수평이 된다 */
  function fair(){var S=scene([14.6,3.5,1.5,-.32],[190,60,990,600]),u=.2,base=[],y,x,z;for(y=0;y<8;y++){var r=Math.max(1,Math.round((8-y)*.62)),q=Math.min(2,r);for(x=-r;x<=r;x++)for(z=-q;z<=q;z++)base.push([x,y+.5,z,D])}
    S.g.add(part(S,base,u,[0,0,0],function(q,i){return q[1]*.05+rnd(i,4)*.1}).h);var B=new T3.Group();B.position.y=8*u;S.g.add(B);B.add(part(S,box(39,1,3,M),u,[0,0,0],function(q,i){return .45+Math.abs(q[0])*.012+rnd(i,4)*.1}).h);
    var a=part(S,box(2,2,2,L),u,[-15.5*u,u,0],function(q,i){return 1.1+q[1]*.05}),b=part(S,box(8,8,8,D),u,[14.5*u,u,0],function(q,i){return .9+q[1]*.05+rnd(i,4)*.1});B.add(a.h);B.add(b.h);var ang=0,av=0,next=2.6,who=0,hop=[-9,-9],hit=[1,1];
    function jump(k,t){if(t-hop[k]>.9){hop[k]=t;hit[k]=0;next=t+2.8;who=1-k}}
    S.tick=function(t,d){S.parts.forEach(function(P){land(P,t)});if(t>next)jump(who,t);[a,b].forEach(function(P,k){var q=(t-hop[k])/.62;P.h.position.y=u+bump(q)*.62;if(q>=1&&!hit[k]){hit[k]=1;av+=k?-.62:.62}});for(var n=0;n<4;n++){av+=(-46*ang-4.2*av)*d/4;ang+=av*d/4}B.rotation.z=ang};
    S.tap=function(x,y,t){jump(x<.5?0:1,t)};S.info=function(){return [hop[0],hop[1],ang]};return S}

  /* 3 내 돈: 두 덩어리가 따로 쌓이고, 하나를 건드려도 다른 하나는 꿈쩍하지 않는다 */
  function funds(){var S=scene([14.2,4.7,1.05,-.36],[230,110,830,503]),u=.2,P=[-1,1].map(function(s,k){var q=part(S,box(8,9,8,k?D:L),u,[s*10.5*u,0,0],function(c,i){return k*.35+c[1]*.09+rnd(i,4)*.12});S.g.add(q.h);return q}),t0=[-9,-9],turn=[0,0],next=3,who=0;
    function go(k,t){if(t-t0[k]>1.15){if(t0[k]>0)turn[k]+=1;t0[k]=t;next=t+2.6;who=1-k}}
    S.tick=function(t){P.forEach(function(q){land(q,t)});if(t>next)go(who,t);P.forEach(function(q,k){var w=(t-t0[k])/1.05;q.h.position.y=bump(w)*.75;q.h.rotation.y=(turn[k]+(t0[k]>0?io2(w):0))*Math.PI/2})};
    S.tap=function(x,y,t){go(x<.5?0:1,t)};S.info=function(){return P.map(function(q){return +q.h.position.y.toFixed(3)})};return S}

  /* 4 한 계좌: 세 층이 한 층씩 돌고, 딱 맞물려 한 덩어리가 된다 */
  function one(){var S=scene([13.6,5.6,1.25,-.62],[250,125,830,503]),u=.24,P=[L,M,D].map(function(col,k){var q=part(S,box(11,3,11,col),u,[0,k*4*u,0],function(c,i){return k*.4+c[1]*.05+rnd(i,4)*.2});S.g.add(q.h);return q}),spin=[-9,-9,-9],n=[0,0,0],from=3,CY=6.4;
    function go(k,t){if(t-spin[k]>1){if(spin[k]>0)n[k]+=1;spin[k]=t}}
    S.tick=function(t){P.forEach(function(q){land(q,t)});var q=t-from,w=q>0?q%CY:-1,cyc=Math.floor(q/CY);if(w>=0)for(var k=0;k<3;k++)if(w>k*.45&&w<k*.45+.12)go(k,t);var shut=w<0?0:io2((w-2)/.7)*(1-io2((w-4.7)/.8));P.forEach(function(h,k){h.h.rotation.y=(n[k]+(spin[k]>0?io2((t-spin[k])/1):0))*Math.PI/2;h.h.position.y=(k*4-k*shut)*u});S.shut=shut};
    S.tap=function(x,y,t){var b=0,m=9;P.forEach(function(q,k){var e=Math.abs(where(S,0,k*4*u+1.5*u,0)[1]-y);if(e<m){m=e;b=k}});go(b,t)};S.info=function(){return S.shut};return S}

  function day(t){return new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})}
  function span(b){var a=day(b[0].t),z=day(b[63].t);return 'EUR/USD '+b[63].c.toFixed(5)+' \u00b7 '+(a===z?a:a+' \u2013 '+(a.split(' ')[0]===z.split(' ')[0]?z.split(' ')[1]:z))+', hourly'}

  var A=[],last=0,frames=0,REST=2.45;                                                                                 // REST = 다 쌓이고 아직 아무도 안 움직인 때 (포스터 · 정지 그림)
  function draw(S){var w=S.cv.clientWidth,h=S.cv.clientHeight,r=Math.min(window.devicePixelRatio||1,slow>30?1:2);if(dead||!w||!h)return;var W=Math.round(w*r),H=Math.round(h*r);if(S.cv.width!==W||S.cv.height!==H){S.cv.width=W;S.cv.height=H}if(src.width!==W||src.height!==H)R.setSize(W,H,false);R.render(S.s,S.k);S.g2.clearRect(0,0,W,H);S.g2.drawImage(src,0,0);frames++;if(!S.f.classList.contains('live'))S.f.classList.add('live')}
  function rest(S){while(S.t<REST){S.t+=1/30;S.tick(S.t,1/30)}}
  function add(i,S){if(dead)return;var f=figs[i],cv=document.createElement('canvas'),b=f.getBoundingClientRect(),inside=b.bottom>0&&b.top<innerHeight;S.f=f;S.cv=cv;S.g2=cv.getContext('2d');cv.setAttribute('aria-hidden','true');A[i]=S;f.appendChild(cv);
    if(still||inside)rest(S);else S.tick(0,0);draw(S);                                                               // 이미 보고 있는 그림은 무너뜨리지 않는다. 아직 안 보이는 그림만 처음부터 쌓는다
    if(window.ResizeObserver)new ResizeObserver(function(){draw(S)}).observe(cv);if(still)return;
    function xy(e){var q=cv.getBoundingClientRect();return [(e.clientX-q.left)/q.width,(e.clientY-q.top)/q.height]}
    cv.style.cursor='pointer';if(S.move){cv.addEventListener('pointermove',function(e){S.move(xy(e)[0])});cv.addEventListener('pointerleave',function(e){S.leave(e.pointerType!=='mouse')});cv.addEventListener('pointercancel',function(){S.leave()})}
    cv.addEventListener('click',function(e){if(S.move&&e.pointerType==='mouse')return;var q=xy(e);S.tap(q[0],q[1],S.t)});
    if('IntersectionObserver' in window)new IntersectionObserver(function(r){S.seen=r[r.length-1].isIntersecting},{threshold:.25}).observe(cv);else S.seen=true}
  function loop(n){if(dead)return;requestAnimationFrame(loop);var d=last?(n-last)/1000:0;last=n;if(document.hidden||api.hold)return;var on=A.filter(function(S){return S.seen});if(!on.length)return;
    if(slow<=30&&frames>10&&d>.045&&d<1)slow++;d=Math.min(d,.05);on.forEach(function(S){S.t+=d;S.tick(S.t,d);draw(S)})}      // 느린 기기: 해상도를 낮춘다
  src.addEventListener('webglcontextlost',function(){dead=true;A.forEach(function(S){S.f.classList.remove('live');S.cv.style.pointerEvents='none'});cap.textContent=POSTER});   // 포스터와 그 날짜로 되돌아간다
  var api=window.AboutActs={A:A,hold:false,get frames(){return frames},lose:function(){R.forceContextLoss()},go:function(i,s){for(var k=0;k<s*30;k++){A[i].t+=1/30;A[i].tick(A[i].t,1/30)}draw(A[i])},
    poster:function(i,bars){api.hold=true;if(!i&&!A[0])add(0,price(bars));rest(A[i]);draw(A[i]);return A[i].cv}};
  add(1,fair());add(2,funds());add(3,one());if(!still)requestAnimationFrame(loop);

  var BASE='https://grxnbgtfnaayeluenvqh.supabase.co', KEY='sb_publishable_ow1DihBdAAvNtnb1H0Kojw_7vbeMKFu', ac=('AbortController' in window)?new AbortController():null, tm=ac&&setTimeout(function(){ac.abort()},12000);
  if(!window.fetch)return;
  fetch(BASE+'/functions/v1/fx-prices?candles=EURUSD&tf=H1&n=200',{headers:{apikey:KEY,Authorization:'Bearer '+KEY},signal:ac?ac.signal:undefined}).then(function(r){return r.ok?r.json():null}).then(function(j){clearTimeout(tm);
    var b=j&&Array.isArray(j.candles)?j.candles.map(function(x){return {t:+x.t,c:+x.c}}).filter(function(x){return x.c>0&&x.t>0}).slice(-64):[];if(b.length===64&&!A[0])add(0,price(b))}).catch(function(){clearTimeout(tm)});
})();
