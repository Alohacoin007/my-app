/* 도움말 페이지 맨 위의 블록 물음표 (2026-12-27 사장님 시안 승인. 같은 날 주제 6개의 작은 그림은 "이 그림 빼고 나머지는 본래대로" 로 뺐다 — 되살리려면 커밋 07f6b87).
   누르거나 검색에 답이 있으면 블록이 날아가 연두색 체크가 되고, 답이 없으면 물음표로 돌아온다. 숫자나 시세를 흉내 내지 않는다.
   화면 밖 · 숨은 탭에서는 멈춘다 · 움직임 줄이기면 정지 그림 · 3D 가 안 되면 포스터(assets/support-ask.webp).
   계약: tests/support-acts.test.js · 포스터 다시 만들기: SupActs.poster() 의 캔버스를 webp 로 저장. */
(function(){'use strict';
var T3=window.T3,figs=document.querySelectorAll('.pic3'),slow=0,dead=false,frames=0;if(!T3||!figs.length||window.SupActs)return;var src=document.createElement('canvas'),R;try{R=new T3.WebGLRenderer({canvas:src,antialias:true,alpha:true,preserveDrawingBuffer:true})}catch(e){return}
var still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);R.toneMapping=T3.NeutralToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T3.PCFShadowMap;
  var clamp=function(t){return Math.min(1,Math.max(0,t))},ease=function(t){t=clamp(t);return 1-Math.pow(1-t,3)},io2=function(t){t=clamp(t);return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2},bump=function(t){return t<=0||t>=1?0:Math.sin(Math.PI*t)},rnd=function(i,k){var s=Math.sin(i*127.1+k*311.7)*43758.5453;return s-Math.floor(s)};
  var pm=new T3.PMREMGenerator(R),env=pm.fromScene(new T3.RoomEnvironment(),.04).texture,geo=new T3.RoundedBoxGeometry(.93,.93,.93,1,.09),mat=new T3.MeshPhysicalMaterial({color:0xffffff,roughness:.34,metalness:.18,clearcoat:.7,clearcoatRoughness:.22}),D=new T3.Color(0x3b3b40),L=new T3.Color(0xbfee1c),M=new T3.Color(0x8d8d92),o=new T3.Object3D(),v=new T3.Vector3(),c=new T3.Color();
  function box(w,h,d,col){var a=[];for(var x=0;x<w;x++)for(var y=0;y<h;y++)for(var z=0;z<d;z++)a.push([x-(w-1)/2,y+.5,z-(d-1)/2,col]);return a}
var W=new T3.Color(0xf1f0ea),A=[];
function scene(c,shade){var s=new T3.Scene(),k=new T3.PerspectiveCamera(24,1,.1,120);s.environment=env;s.environmentIntensity=.55;var key=new T3.DirectionalLight(0xffffff,2.6);key.position.set(-5,9,7);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.radius=5;key.shadow.normalBias=.03;key.shadow.bias=-.0004;Object.assign(key.shadow.camera,{left:-6,right:6,top:7,bottom:-6});s.add(key);var rim=new T3.DirectionalLight(0xCDF138,1.2);rim.position.set(7,3,-6);s.add(rim);
 var f=new T3.Mesh(new T3.PlaneGeometry(60,60),new T3.ShadowMaterial({opacity:shade}));f.rotation.x=-Math.PI/2;f.receiveShadow=true;s.add(f);var g=new T3.Group();g.rotation.y=c.r;s.add(g);k.position.set(0,c.h,c.d);k.lookAt(0,c.y,0);return {s:s,k:k,g:g,c:c,t:0,seen:false,go:-9,parts:[]}}
/* 덩어리: cells=[x,y,z,색] , 스스로 쌓인다 */
function part(S,cells,u,par){var m=new T3.InstancedMesh(geo,mat,cells.length),h=new T3.Group();m.castShadow=m.receiveShadow=true;m.frustumCulled=false;cells.forEach(function(q,i){m.setColorAt(i,q[3])});h.add(m);(par||S.g).add(h);var P={m:m,h:h,c:cells,u:u,done:false};S.parts.push(P);return P}
function set(P,i,x,y,z,s,rx){o.position.set(x*P.u,y*P.u,z*P.u);o.rotation.set(rx||0,rx||0,0);o.scale.setScalar(Math.max(.0001,s*P.u));o.updateMatrix();P.m.setMatrixAt(i,o.matrix)}
function land(P,t){if(P.done)return;var all=true;P.c.forEach(function(q,i){var k=ease((t-q[1]*.05-rnd(i,4)*.25)/.6);if(k<1)all=false;set(P,i,q[0]+(rnd(i,2)-.5)*5*(1-k),q[1]+(7+rnd(i,1)*9)*(1-k),q[2]+(rnd(i,3)-.5)*5*(1-k),clamp(k*2.5))});P.m.instanceMatrix.needsUpdate=true;P.done=all}
function at(b,x,y,z){return b.map(function(q){return [q[0]+x,q[1]+y,q[2]+z,q[3]]})}
function shape(w,h,d,fn,col){var a=[];for(var y=0;y<h;y++)for(var x=0;x<w;x++)if(fn(x-(w-1)/2,y+.5))for(var z=0;z<d;z++)a.push([x-(w-1)/2,y+.5,z-(d-1)/2,col]);return a}
function seg(x,y,a,b,c,e){var dx=c-a,dy=e-b,t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy));return Math.hypot(x-a-dx*t,y-b-dy*t)}

/* 큰 물음표: 누르거나, 검색에 답이 있으면 블록이 날아가 연두색 체크가 된다 */
function ask(){var S=scene({d:16.6,h:3.1,y:2.72,r:-.42},.6),u=.232,w=2.05;
 var Q=shape(21,24,4,function(x,y){var r=Math.hypot(x,y-16.6),g=Math.atan2(y-16.6,x);return (Math.abs(r-5.2)<w&&(g>-.72||g>2.9))||(y<14.2&&seg(x,y,3.6,13,0,9.6)<w)||(Math.abs(x)<w&&y>6.4&&y<=10.2)||(Math.abs(x)<w&&y<4.05)},D);
 Q.forEach(function(q){if(q[1]<4.05)q[3]=L});
 var C=shape(27,24,4,function(x,y){return seg(x,y,-9,11.2,-3,5.2)<w+.15||seg(x,y,-3,5.2,9.5,17.7)<w+.15},L);
 var n=Math.max(Q.length,C.length),P=part(S,Array.from({length:n},function(_,i){return Q[i%Q.length]}),u),to=0,mix=0,hold=0,asked=0;P.m.count=n;
 var pair=Array.from({length:n},function(_,i){return C[Math.floor(i*C.length/n)]});
 S.want=null;S.go=0;S.tick=function(t,d){land(P,t);if(!still)S.g.rotation.y=S.c.r+Math.sin(t*.5)*.16;if(!P.done)return;if(S.want===null){if(asked){asked=0;to=0;hold=0;S.go=t}if(hold&&t>hold){hold=0;to=0}else if(!hold&&t-S.go>6){S.go=t;to=1;hold=t+2.6}}else{asked=1;to=S.want;hold=0;S.go=t}
  if(mix===to)return;mix=to>mix?Math.min(1,mix+d/1.15):Math.max(0,mix-d/1.15);
  for(var i=0;i<n;i++){var a=P.c[i],b=pair[i],k=io2((mix*1.5-rnd(i,5)*.5)),e=bump(k);set(P,i,a[0]+(b[0]-a[0])*k+(rnd(i,6)-.5)*7*e,a[1]+(b[1]-a[1])*k+(rnd(i,7)-.2)*5*e,a[2]+(b[2]-a[2])*k+(rnd(i,8)-.3)*9*e,1-.25*e,e*2.2);P.m.setColorAt(i,c.copy(a[3]).lerp(L,k))}P.m.instanceMatrix.needsUpdate=true;P.m.instanceColor.needsUpdate=true};
 S.tap=function(){S.go=S.t;if(hold||to){to=0;hold=0}else{to=1;hold=S.t+2.6}};S.info=function(){return mix};return S}

function size(S){var b=S.cv.parentNode.getBoundingClientRect(),r=Math.min(window.devicePixelRatio||1,slow>30?1:2);S.w=Math.round(b.width*r);S.h=Math.round(b.height*r);if(!S.w||!S.h)return;S.cv.width=S.w;S.cv.height=S.h;S.k.aspect=S.w/S.h;S.k.fov=2*Math.atan(Math.tan(12*Math.PI/180)*Math.max(1,1.1/S.k.aspect))*180/Math.PI;S.k.updateProjectionMatrix()}
function draw(S){if(dead||!S.w||!S.h)return;if(src.width!==S.w||src.height!==S.h)R.setSize(S.w,S.h,false);R.render(S.s,S.k);S.g2.clearRect(0,0,S.w,S.h);S.g2.drawImage(src,0,0);frames++;if(!S.f.classList.contains('live'))S.f.classList.add('live')}
function rest(S){while(S.t<2.5){S.t+=1/30;S.tick(S.t,1/30)}}
figs.forEach(function(f,i){var S=ask();var cv=document.createElement('canvas');S.f=f;S.cv=cv;cv.setAttribute('aria-hidden','true');S.g2=cv.getContext('2d');f.appendChild(cv);A[i]=S;size(S);rest(S);draw(S);
 if(window.ResizeObserver)new ResizeObserver(function(){size(S);draw(S)}).observe(f);if(still)return;f.addEventListener('click',function(){S.tap()});
 if('IntersectionObserver' in window)new IntersectionObserver(function(r){S.seen=r[r.length-1].isIntersecting},{threshold:.3}).observe(f);else S.seen=true});
var last=0;function loop(n){if(dead)return;requestAnimationFrame(loop);var d=last?(n-last)/1000:0;last=n;if(document.hidden||api.hold||!A.some(function(S){return S.seen}))return;
 if(slow<=30&&frames>10&&d>.045&&d<1&&++slow===31)A.forEach(size);d=Math.min(d,.05);      // 느린 기기: 해상도를 낮춘다
 A.forEach(function(S){if(!S.seen)return;S.t+=d;S.tick(S.t,d);draw(S)})}
/* 검색과 이어진다: 답이 있으면 체크, 없으면 물음표 */
var q=document.getElementById('hcQ'),no=document.getElementById('hcNone');function look(){A[0].want=q.value.trim()?(no.style.display==='block'?0:1):null;if(still){rest(A[0]);for(var k=0;k<45;k++)A[0].tick(A[0].t,1/30);draw(A[0])}}
if(q&&no){q.addEventListener('input',function(){setTimeout(look,0)});if(q.value)look()}
src.addEventListener('webglcontextlost',function(){dead=true;A.forEach(function(S){S.f.classList.remove('live');S.cv.style.display='none'})});   // 포스터로 되돌아간다
var api=window.SupActs={A:A,hold:false,get frames(){return frames},lose:function(){R.forceContextLoss()},go:function(i,s){for(var k=0;k<s*30;k++){A[i].t+=1/30;A[i].tick(A[i].t,1/30)}draw(A[i])},poster:function(){api.hold=true;A[0].want=0;A[0].g.rotation.y=A[0].c.r;draw(A[0]);return A[0].cv}};
if(!still)requestAnimationFrame(loop)})();
