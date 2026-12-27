/* 도움말 페이지 맨 위의 물음표 (2026-12-27 사장님: 네모 블록 "이상해" → "지금 웹사이트 컨셉에 맞춰줘" → 시안 "이대로 진행해").
   About 의 지구처럼 작은 점으로 그린다. 연두색은 아래 공 하나. 납작한 2D 캔버스 — 3D 엔진도 포스터도 없다 (받을 것이 적고, 다른 그림이 먼저 비치지 않는다).
   누르거나 검색에 답이 있으면 공이 몸통으로 들어가고 물음표가 펴지며 연두색 체크가 된다. 답이 없거나 검색을 지우면 물음표로 돌아온다. 가만두면 가끔 스스로 바뀐다.
   화면 밖 · 숨은 탭에서는 멈춘다 · 움직임 줄이기면 정지 그림. 계약: tests/support-ask.test.js */
(function(){'use strict';
var box=document.querySelector('.pic3');if(!box||window.SupAsk||!window.HTMLCanvasElement)return;var still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
var cl=function(t){return Math.min(1,Math.max(0,t))},ss=function(t){t=cl(t);return t*t*(3-2*t)},PI=Math.PI,LIME=[205,241,56],WH=[244,243,238],R=.31,N=84,F=26,B=[];
/* 가운데 선: 물음표와 체크를 '방향의 목록'으로 바꿔 두면, 사이를 이으면 관이 휘어진다 */
function heads(P){var d=[0],o=[],k=0,h=[],i;for(i=1;i<P.length;i++)d.push(d[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));var L=d[d.length-1];for(i=0;i<=N;i++){var t=L*i/N;while(k<d.length-2&&d[k+1]<t)k++;var f=(t-d[k])/((d[k+1]-d[k])||1);o.push([P[k][0]+(P[k+1][0]-P[k][0])*f,P[k][1]+(P[k+1][1]-P[k][1])*f])}
 for(i=0;i<N;i++){var x=Math.atan2(o[i+1][1]-o[i][1],o[i+1][0]-o[i][0]);while(i&&x-h[i-1]>PI)x-=2*PI;while(i&&x-h[i-1]<-PI)x+=2*PI;h.push(x)}
 var c=[0,0];o.forEach(function(p){c[0]+=p[0]/(N+1);c[1]+=p[1]/(N+1)});return {h:h,l:L/N,c:c}}
function bez(a,b,c,d,n){var o=[];for(var i=0;i<=n;i++){var t=i/n,u=1-t;o.push([0,1].map(function(k){return d?u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k]:u*u*a[k]+2*u*t*b[k]+t*t*c[k]}))}return o}
var P=[],a0=184*PI/180,a1=-38*PI/180,i;for(i=0;i<=60;i++){var t=a0+(a1-a0)*i/60;P.push([Math.cos(t),3.3+Math.sin(t)])}var e=P[60];P=P.concat(bez(e,[e[0]+Math.sin(a1)*.72,e[1]-Math.cos(a1)*.72],[0,2.15],[0,1.58],40).slice(1),[[0,1.47]]);
var Q=heads(P),C=heads([[-1.42,2.42]].concat(bez([-.78,1.78],[-.36,1.36],[-.03,1.82],null,24),[[1.38,3.8]]));
function line(m){var x=0,y=0,o=[[0,0,0]],l=Q.l+(C.l-Q.l)*m,g=[0,0];for(var i=0;i<N;i++){var h=Q.h[i]+(C.h[i]-Q.h[i])*m;x+=l*Math.cos(h);y+=l*Math.sin(h);o[i][2]=h;o.push([x,y,h])}o.forEach(function(p){g[0]+=p[0]/(N+1);g[1]+=p[1]/(N+1)});o.forEach(function(p){p[0]+=Q.c[0]+(C.c[0]-Q.c[0])*m-g[0];p[1]+=Q.c[1]+(C.c[1]-Q.c[1])*m-g[1]});return o}
/* 점의 자리: 관 겉면(고리마다 반 칸씩 어긋나게) + 둥근 두 끝 + 아래 공 */
var D=[];for(i=0;i<=N;i++)for(var j=0;j<F;j++)D.push([i,2*PI*(j+(i%2)/2)/F,0]);
[0,N].forEach(function(e){for(var k=1;k<=5;k++){var u=k*PI/2/5.4,n=Math.max(1,Math.round(F*Math.cos(u)));for(var j=0;j<n;j++)D.push([e,2*PI*(j+k%2/2)/n,(e?1:-1)*u])}});
var GA=PI*(3-Math.sqrt(5)),BN=330;for(i=0;i<BN;i++){var y=1-2*(i+.5)/BN,r=Math.sqrt(1-y*y);B.push([r*Math.cos(GA*i),y,r*Math.sin(GA*i)])}
var cv=document.createElement('canvas'),g=cv.getContext('2d'),W=0,H=0,T=0,mix=0,to=0,seen=false,frames=0,want=null,asked=false,next=5.5,back=0,hop=1.2;cv.setAttribute('aria-hidden','true');box.appendChild(cv);
function size(){var r=Math.min(window.devicePixelRatio||1,2);W=box.clientWidth;H=box.clientHeight;if(!W||!H)return;cv.width=W*r;cv.height=H*r;g.setTransform(r,0,0,r,0,0);draw()}
function draw(){if(!W||!H)return;g.clearRect(0,0,W,H);var k=Math.min(H/5.15,W/3.9),cx=W/2,cy=H/2+2.27*k,ry=-.42+(still?0:Math.sin(T*.55)*.34),c=Math.cos(ry),s=Math.sin(ry),m=ss((mix-.16)/.84),L=line(m),lk=ss((mix-.22)/.5),dot=k*.0215,up=(still?0:.05*Math.sin(T*1.1))-.28*m,tx=c,tz=s;
 function put(x,y,z,nx,ny,nz,col,sc,lo){var X=x*c+z*s,Z=-x*s+z*c,NZ=-nx*s+nz*c,NX=nx*c+nz*s;if(NZ<.03)return;var q=1/(1-Z*.045),li=cl(.5*ny-.42*NX+.55*NZ+.12),a=(lo+(1-lo)*li*li)*cl(NZ*4);g.globalAlpha=a;g.fillStyle=col;g.beginPath();g.arc(cx+X*k*q,cy-(y+up)*k*q,dot*sc*(.62+.38*NZ)*q,0,7);g.fill()}
 var col='rgb('+WH.map(function(v,i){return Math.round(v+(LIME[i]-v)*lk)}).join()+')';
 for(var i=0;i<D.length;i++){var d=D[i],p=L[d[0]],h=p[2]===undefined||d[0]===N?L[N-1][2]:p[2],cu=Math.cos(d[2]),su=Math.sin(d[2]),cf=Math.cos(d[1])*cu,sf=Math.sin(d[1])*cu,nx=-Math.sin(h)*cf+Math.cos(h)*su,ny=Math.cos(h)*cf+Math.sin(h)*su;put(p[0]+R*nx,p[1]+R*ny,R*sf,nx,ny,sf,col,1,.16+.2*lk)}
 /* 공: 가끔 한 번 튄다. 체크가 될 때는 위로 올라가 관 속으로 들어간다 */
 var b=(T-hop)/.62,z=still||b<0||b>1?0:.34*4*b*(1-b),u=ss(mix/.3),br=.35*(1-ss((mix-.14)/.16)),sp=still?0:T*.6;if(br>.01)for(i=0;i<BN;i++){var v=B[i],x=v[0]*Math.cos(sp)+v[2]*Math.sin(sp),w=-v[0]*Math.sin(sp)+v[2]*Math.cos(sp);put(br*x,.36+z+.95*u+br*v[1]-up*(1-u),br*w,x,v[1],w,'rgb(205,241,56)',1,.42)}
 g.globalAlpha=1;frames++}
function step(d){T+=d;if(T-hop>3)hop=T;if(want===null){if(asked){asked=false;to=0;back=0;next=T+5.5}if(back&&T>back){to=0;back=0;next=T+5.5}else if(!back&&T>next){to=1;back=T+3.4}}else{asked=true;to=want;back=0}if(mix!==to)mix=to>mix?Math.min(1,mix+d/1.25):Math.max(0,mix-d/1.25)}
function jump(){mix=to;draw()}
box.addEventListener('click',function(){if(to){to=0;back=0;next=T+5.5}else{to=1;back=T+3.4}if(still)jump()});
var q=document.getElementById('hcQ'),no=document.getElementById('hcNone');function look(){want=q.value.trim()?(no.style.display==='block'?0:1):null;if(still){to=want||0;jump()}}if(q&&no){q.addEventListener('input',function(){setTimeout(look,0)});if(q.value)look()}
if(window.ResizeObserver)new ResizeObserver(size).observe(box);else window.addEventListener('resize',size);size();
if('IntersectionObserver' in window)new IntersectionObserver(function(r){seen=r[r.length-1].isIntersecting},{threshold:.2}).observe(box);else seen=true;
var api=window.SupAsk={hold:false,go:function(s){for(var k=0;k<s*30;k++)step(1/30);draw()},get seen(){return seen},get mix(){return mix},get frames(){return frames}};
var last=0;if(!still)requestAnimationFrame(function f(n){requestAnimationFrame(f);var d=last?Math.min(.05,(n-last)/1000):0;last=n;if(!seen||document.hidden||api.hold)return;step(d);draw()})})();
