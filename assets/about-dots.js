/* About 의 점 그림 하나 (2026-12-27 사장님 "밑에 들어간 3d 그림 다 지워 … 심플하게 … 간단한 액션그림 하나" → 시안 승인).
   옆의 글 네 줄마다 같은 점 260개가 자리를 바꿔 모양을 만든다: 실제 EUR/USD 가격 · 수평인 저울 · 따로 있는 두 돈 · 셋이 하나로. 납작한 2D 캔버스 — 3D 엔진 없음.
   가만두면 차례로 바뀌고, 글이나 그림을 누르거나 글을 가리키면 바로 바뀐다. 화면 밖 · 숨은 탭에서는 멈춘다 · 움직임 줄이기면 저절로 바뀌지 않고, 누르면 움직임 없이 바뀐다.
   가격 = 홈 첫 화면과 같은 fx-prices 시간봉 52개. 못 받으면 아래에 적어 둔 실제 종가(2026-12-23 ~ 25)로 그린다 — 지어내지 않는다.
   계약: tests/about-page.test.js */
(function(){'use strict';
var box=document.getElementById('dots'),list=document.getElementById('four');if(!box||!list||window.AboutDots)return;var rows=[].slice.call(list.querySelectorAll('button')),cv=document.createElement('canvas'),g=cv.getContext('2d');box.appendChild(cv);
var still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches),N=260,LIME=[205,241,56],GREY=[142,142,148],DARK=[74,74,80];
function rnd(i,k){var s=Math.sin(i*127.1+k*311.7)*43758.5453;return s-Math.floor(s)}
function disc(cx,cy,r,n,col){var o=[];for(var i=0;i<n;i++){var a=i*2.399963,q=r*Math.sqrt((i+.5)/n);o.push([cx+q*Math.cos(a),cy+q*Math.sin(a),col])}return o}
function line(x0,y0,x1,y1,n,col){var o=[];for(var i=0;i<n;i++){var t=n>1?i/(n-1):0;o.push([x0+(x1-x0)*t,y0+(y1-y0)*t,col])}return o}
var REAL=[1.0702,1.07032,1.07035,1.07027,1.07002,1.0699,1.07023,1.0697,1.06946,1.06913,1.06863,1.06791,1.06771,1.06786,1.06835,1.06863,1.06842,1.06831,1.06821,1.06758,1.06675,1.06639,1.06687,1.06723,1.06751,1.06738,1.06728,1.06746,1.06754,1.06728,1.06726,1.06752,1.0686,1.0689,1.0687,1.06827,1.06871,1.06849,1.06875,1.06758,1.06822,1.06861,1.06909,1.06927,1.07014,1.07124,1.0703,1.07093,1.07085,1.071,1.071,1.0729];
/* 1 실제 EUR/USD 시간봉: 위의 연두 점 = 그 시간의 가격, 아래 회색 점 = 기둥 */
function price(b){var o=[],M=52,lo=Math.min.apply(0,b),hi=Math.max.apply(0,b);b.forEach(function(c,i){var x=-.92+1.84*i/(M-1),y=.42-.86*(c-lo)/((hi-lo)||1);o.push([x,y,LIME]);for(var k=1;k<=4;k++)o.push([x,y+k*.085,k<3?GREY:DARK])});return o}
/* 2 작은 돈과 큰돈이 같은 높이로 놓인 저울 */
var fair=line(-.86,.2,.86,.2,70,GREY).concat(disc(-.66,.08,.085,14,LIME),disc(.52,-.17,.335,128,GREY),line(0,.24,-.17,.62,16,DARK),line(0,.24,.17,.62,16,DARK),line(-.17,.62,.17,.62,16,DARK));
/* 3 손님 돈과 회사 돈은 따로 */
var yours=disc(-.47,0,.36,130,LIME).concat(disc(.47,0,.36,130,DARK));
/* 4 셋이 하나로 */
var one=disc(0,0,.62,260,LIME);
var three=disc(-.62,0,.27,87,GREY).concat(disc(0,0,.27,87,LIME),disc(.62,0,.27,86,DARK));
function fit(s){var o=[];for(var i=0;i<N;i++)o.push(s[Math.floor(i*s.length/N)]);return o}var S=[price(REAL),fair,yours,one,three].map(fit);
var at=0,next=0,D=S[0].map(function(p,i){return {x:p[0],y:p[1],c:p[2].slice()}}),t=0,since=0,W=0,H=0,frames=0,seen=false,held=false;
function target(i){var s=S[at];if(at===3&&since<1.15)s=S[4];var p=s[i],x=p[0],y=p[1];if(still)return [x,y,p[2]];
 if(at===0){var w=((since*.55)%1.5)*2-1.2;y-=.07*Math.exp(-Math.pow((x-w)/.13,2))}
 if(at===1){var a=.075*Math.exp(-since*1.1)*Math.sin(since*5.2);if(y<.23)y+=x*a}
 if(at===2&&x<0)y-=Math.abs(Math.sin(Math.min(1,Math.max(0,(since-1.2)%3/.7))*Math.PI))*.16;
 if(at===3&&since>=1.15){var k=1+.035*Math.sin(since*2.2);x*=k;y*=k}return [x,y,p[2]]}
function step(d){t+=d;since+=d;for(var i=0;i<N;i++){var q=target(i),o=D[i],k=1-Math.exp(-d*(5+rnd(i,1)*5));o.x+=(q[0]-o.x)*k;o.y+=(q[1]-o.y)*k;for(var j=0;j<3;j++)o.c[j]+=(q[2][j]-o.c[j])*k}
 if(!held&&!still&&since>5.2)pick((at+1)%4)}
function draw(){if(!W)return;g.clearRect(0,0,W,H);var u=Math.min(W/2,H/1.42),r=Math.max(1.6,u*.0125);for(var i=0;i<N;i++){var o=D[i];g.fillStyle='rgb('+(o.c[0]|0)+','+(o.c[1]|0)+','+(o.c[2]|0)+')';g.beginPath();g.arc(W/2+o.x*u*.96,H/2+o.y*u*.96,r,0,7);g.fill()}frames++}
function pick(i){at=i;since=0;rows.forEach(function(b,k){b.setAttribute('aria-pressed',k===i)});if(still){for(var k=0;k<90;k++)step(1/30);draw()}}
function size(){var b=box.getBoundingClientRect(),r=Math.min(window.devicePixelRatio||1,2);W=cv.width=Math.round(b.width*r);H=cv.height=Math.round(b.height*r);draw()}
rows.forEach(function(b,i){b.addEventListener('click',function(){pick(i)});b.addEventListener('pointerenter',function(e){if(e.pointerType==='mouse'){held=true;if(at!==i)pick(i)}});b.addEventListener('pointerleave',function(){held=false;since=Math.max(since,1.2)})});
box.addEventListener('click',function(){pick((at+1)%4)});
if(window.ResizeObserver)new ResizeObserver(size).observe(box);else window.addEventListener('resize',size);size();
var api=window.AboutDots={hold:false,go:function(n){for(var k=0;k<n*30;k++)step(1/30);draw()},get at(){return at},get frames(){return frames},pos:function(){return D.map(function(o){return [o.x,o.y,o.c[0]>190&&o.c[2]<90?'lime':'grey']})}};
/* 가격은 그림이 가까워졌을 때 한 번만 받는다 */
var asked=false;function ask(){if(asked||!window.fetch)return;asked=true;var K='sb_publishable_ow1DihBdAAvNtnb1H0Kojw_7vbeMKFu',ac=('AbortController' in window)?new AbortController():null,tm=ac&&setTimeout(function(){ac.abort()},12000);
 fetch('https://grxnbgtfnaayeluenvqh.supabase.co/functions/v1/fx-prices?candles=EURUSD&tf=H1&n=200',{headers:{apikey:K,Authorization:'Bearer '+K},signal:ac?ac.signal:undefined}).then(function(r){return r.ok?r.json():null}).then(function(j){clearTimeout(tm);var b=j&&Array.isArray(j.candles)?j.candles.map(function(x){return +x.c}).filter(function(c){return c>0}).slice(-52):[];if(b.length!==52)return;S[0]=fit(price(b));if(still&&at===0)pick(0)}).catch(function(){clearTimeout(tm)})}
if('IntersectionObserver' in window){new IntersectionObserver(function(r){seen=r[r.length-1].isIntersecting},{threshold:.2}).observe(box);var near=new IntersectionObserver(function(r){if(r[r.length-1].isIntersecting){near.disconnect();ask()}},{rootMargin:'300px'});near.observe(box)}else{seen=true;ask()}
var last=0;if(!still)requestAnimationFrame(function f(n){requestAnimationFrame(f);var d=last?Math.min(.05,(n-last)/1000):0;last=n;if(!seen||document.hidden||api.hold)return;step(d);draw()})})();
