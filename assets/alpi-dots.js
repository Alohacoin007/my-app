/* 점으로 그린 알피 (2026-12-27 사장님 "알피 업그레이드 버젼 … 컨셉에 맞게" → 시안 → "알피 이대로 진행해"). About 의 지구 · Support 의 물음표와 같은 점 디자인.
   쓰는 법: var a=AlpiDots(상자); a.mood('buy'|'sell'|'wait') 표정 · 팔 · 가슴 화살표 · 안테나 색 · a.wear('stocks'|'crypto'|'forex') 옷 한 벌.
   AlpiDots(상자, {mood:'hi', room, calm:1, floor:1, turn}) — hi = 신호 없는 인사 얼굴(라임 불빛) · calm = 뛰지 않는 자리에서 꽉 차게 · floor = 바닥 고리 · turn() = [고개, 몸] 각도를 밖에서 준다.
   홈 Meet Alpi(fx.html) · 알피 페이지 첫 화면 · 시장 탭 · 레이더가 이 파일 하나를 쓴다. 작은 상자에서는 점을 크고 성기게 그린다.
   납작한 2D 캔버스 — 3D 엔진도 포스터도 없다. PC 에서는 마우스를 바라보고, 누르면 손을 흔든다.
   화면 밖 · 숨은 탭에서는 멈춘다 · 움직임 줄이기면 정지 그림(색과 옷은 바뀐다) · 느린 기기에서는 해상도를 낮춘다. 신호를 만들지 않는다 — 시키는 모습만 그린다.
   계약: tests/alpi-dots.test.js */
window.AlpiDots=function(box,opt){'use strict';if(!box||!window.HTMLCanvasElement)return null;opt=opt||{};var Q=box.clientWidth<130?1.9:box.clientWidth<215?1.25:1;
var PI=Math.PI,cl=function(t){return Math.min(1,Math.max(0,t))},ss=function(t){t=cl(t);return t*t*(3-2*t)},G=.05,still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
var COL={w:[244,243,238],g:[168,168,176],l:[205,241,56],k:[74,74,80],m:[139,139,143]},MOOD={buy:[34,190,92],sell:[240,84,90],wait:[165,165,172],hi:[205,241,56]};
/* ── 모양: [x,y,z, nx,ny,nz, 색, 크기] ── */
function norm(p,a,b,c,r){var q=[a-r,b-r,c-r].map(function(m,i){return p[i]-Math.max(-m,Math.min(m,p[i]))}),l=Math.hypot(q[0],q[1],q[2])||1;return [q[0]/l,q[1]/l,q[2]/l]}
function ring(o,y,A,C,R,s,off){ /* 모서리가 둥근 네모 둘레를 같은 간격으로 */ A=Math.max(A,.001);C=Math.max(C,.001);R=Math.min(R,A,C);var sx=2*(A-R),sz=2*(C-R),q=PI*R/2,L=2*sx+2*sz+4*q,n=Math.max(1,Math.round(L/s));
 for(var i=0;i<n;i++){var t=((i+off)/n%1)*L,seg=[sx,q,sz,q,sx,q,sz,q],k=0;while(k<7&&t>seg[k]){t-=seg[k];k++}var u=t/(R||1),x,z,X=A-R,Z=C-R;
  if(k===0){x=-X+t;z=C}else if(k===1){x=X+R*Math.sin(u);z=Z+R*Math.cos(u)}else if(k===2){x=A;z=Z-t}else if(k===3){x=X+R*Math.cos(u);z=-Z-R*Math.sin(u)}else if(k===4){x=X-t;z=-C}else if(k===5){x=-X-R*Math.sin(u);z=-Z-R*Math.cos(u)}else if(k===6){x=-A;z=-Z+t}else{x=-X-R*Math.cos(u);z=Z+R*Math.sin(u)}o.push([x,y,z])}}
function rbox(a,b,c,r,s,col,cut){s*=Q;var o=[],i,j,n=Math.max(2,Math.round(PI*r/2/s)),m=Math.round(2*(b-r)/s);
 [1,-1].forEach(function(e){for(i=1;i<=n;i++){var f=i/n*PI/2,d=r-r*Math.cos(f);ring(o,e*(b-r+r*Math.sin(f)),a-d,c-d,r-d,s,i%2/2)}for(j=1;;j++){var A=a-r-j*s,C=c-r-j*s;if(A<0||C<0)break;ring(o,e*b,A,C,0,s,j%2/2)}});
 for(j=0;j<=m;j++)ring(o,-(b-r)+2*(b-r)*j/(m||1),a,c,r,s,j%2/2);
 return o.filter(function(p){return !(cut&&p[2]>0&&cut(p[0],p[1]))}).map(function(p){return p.concat(norm(p,a,b,c,r),col,1)})}
function ball(r,n,col,s){n=Math.round(n/Q/Q);var o=[],g=PI*(3-Math.sqrt(5));for(var i=0;i<n;i++){var y=1-2*(i+.5)/n,q=Math.sqrt(1-y*y),x=q*Math.cos(g*i),z=q*Math.sin(g*i);o.push([r*x,r*y,r*z,x,y,z,col,s||1])}return o}
function at(P,x,y,z){return P.map(function(p){return [p[0]+x,p[1]+y,p[2]+z].concat(p.slice(3))})}
function disc(r,s,z,col,ok,sz){var o=[];for(var y=-Math.floor(r/s);y<=r/s;y++)for(var x=-Math.ceil(r/s);x<=r/s;x++){var X=(x+(y&1)/2)*s,Y=y*s*.87;if(Math.hypot(X,Y)<=r&&(!ok||ok(X,Y)))o.push([X,Y,z,0,0,1,col,sz||1])}return o}
function tube(f,n,m,r,col,s){n=Math.round(n/Q);m=Math.max(5,Math.round(m/Q));var o=[];for(var i=0;i<=n;i++){var p=f(i/n),q=f(Math.min(1,i/n+.001)),h=Math.atan2(q[1]-p[1],q[0]-p[0]);if(i===n)h=Math.atan2(p[1]-f(.999)[1],p[0]-f(.999)[0]);for(var j=0;j<m;j++){var a=2*PI*(j+i%2/2)/m,nx=-Math.sin(h)*Math.cos(a),ny=Math.cos(h)*Math.cos(a),nz=Math.sin(a);o.push([p[0]+r*nx,p[1]+r*ny,r*nz,nx,ny,nz,col,s||1])}}return o}
function rr(x,y,a,b,r){return Math.hypot(Math.max(Math.abs(x)-a+r,0),Math.max(Math.abs(y)-b+r,0))<r}
var HEAD=rbox(.80,.59,.52,.44,G,'w',function(x,y){return rr(x,y,.62,.40,.30)}),BODY=rbox(.64,.46,.42,.33,G,'w',function(x,y){return Math.hypot(x,y)<.29}),ARM=rbox(.11,.31,.11,.109,.044,'g'),NECK=rbox(.15,.09,.15,.05,.045,'g');
/* 글자 ₿ 는 캔버스로 한 번 찍어 점을 고른다 */
var gl=document.createElement('canvas');gl.width=gl.height=64;var gg=gl.getContext('2d',{willReadFrequently:true});function glyph(t){gg.clearRect(0,0,64,64);gg.font='700 52px Arial,sans-serif';gg.textAlign='center';gg.textBaseline='middle';gg.fillText(t,32,35);var d=gg.getImageData(0,0,64,64).data;return function(x,y){var i=Math.round(32+x*150),j=Math.round(32-y*150);return !(i<0||j<0||i>63||j>63||d[(j*64+i)*4+3]<110)}}
function coin(r){var B=glyph('₿'),o=disc(r-.02,.024,.04,'l',function(x,y){return !B(x,y)},.62);return o}
function cyl(r,y0,y1,s,col){s*=Q;var o=[],m=Math.round((y1-y0)/s);for(var j=0;j<=m;j++){var n=Math.round(2*PI*r/s);for(var i=0;i<n;i++){var a=2*PI*(i+j%2/2)/n;o.push([r*Math.cos(a),y0+(y1-y0)*j/m,r*Math.sin(a),Math.cos(a),0,Math.sin(a),typeof col==='function'?col(j/m):col,.9])}}return o}
function flat(r0,r1,y,s,col){s*=Q;var o=[];for(var r=r1;r>r0;r-=s){var n=Math.max(1,Math.round(2*PI*r/s));for(var i=0;i<n;i++){var a=2*PI*i/n;o.push([r*Math.cos(a),y,r*Math.sin(a),0,1,0,col,.9])}}return o}
/* 헤드폰 띠: 머리 윤곽(.80 × .59, 모서리 .44)에서 똑같이 .075 떨어진 길 — 뜨거나 파고드는 데가 없다 */
var BAND=tube(function(t){var g=t<.5?-1:1,d=Math.abs(t-.5)*2*1.349,R=.515;return d<.36?[g*d,.665]:d<.36+R*PI/2?[g*(.36+R*Math.sin((d-.36)/R)),.15+R*Math.cos((d-.36)/R)]:[g*.875,.15-(d-.36-R*PI/2)]},60,11,.055,'l');
/* 옷: 머리에 쓰는 것(h) · 몸 앞(b) · 손에 든 것(a) */
var WEAR={none:{h:[],up:.10,b:[],a:[]},
 stocks:{h:[{p:flat(0,.47,.60,.045,'g').concat(cyl(.47,.555,.605,.025,'g'))},{p:cyl(.30,.62,1.0,.042,function(t){return t<.3?'l':'g'}).concat(flat(0,.29,1.0,.045,'g'))}],up:.36,
  b:function(){var o=[];for(var x=-9;x<=9;x++)for(var y=-6;y<=6;y++){var X=x*.022,Y=y*.022;if(Math.abs(Y)<=Math.abs(X)*.55+.012)o.push([X,Y+.40,.45,0,.15,.98,'l',.75])}return o}(),
  a:rbox(.21,.15,.07,.04,.036,'g').map(function(p){return Math.abs(p[1])<.02?p.slice(0,6).concat('l',.9):p}).concat(tube(function(t){var a=PI*(1-t);return [.075*Math.cos(a),.15+.075*Math.sin(a)]},12,5,.016,'g',.7))},
 crypto:{h:[{s:-1,thin:1,p:BAND.filter(function(p){return p[0]<0})},{s:1,thin:1,p:BAND.filter(function(p){return p[0]>=0})},{s:-1,p:at(rbox(.10,.21,.17,.09,.043,'l'),-.89,-.03,0)},{s:1,p:at(rbox(.10,.21,.17,.09,.043,'l'),.89,-.03,0)}],up:.10,b:[],a:coin(.27)},
 forex:{h:[{p:function(){var o=[];for(var j=0;j<=9;j++){var f=j/9*PI/2,r=.56*Math.cos(f),n=Math.max(1,Math.round(2*PI*r/.047));for(var i=0;i<n;i++){var a=2*PI*(i+j%2/2)/n;o.push([r*Math.cos(a),.56+.34*Math.sin(f),r*Math.sin(a)*.86,Math.cos(a)*Math.cos(f),Math.sin(f),Math.sin(a)*Math.cos(f),j===1?'l':'g',.95])}}return o}()},{p:function(){var o=[];for(var j=0;j<5;j++)for(var i=0;i<=22;i++){var a=PI*(.12+.76*i/22),r=.50+j*.04;o.push([r*Math.cos(a)*1.1,.545-j*.018,r*Math.sin(a)*.98+.02,0,.55,.83,'g',.95])}return o}()},{p:at(ball(.062,40,'l',.8),0,.71,.45)}],up:.24,
  b:function(){var o=[];for(var j=0;j<7;j++)for(var i=0;i<=8;i++){var w=.19-.02*j;o.push([-w+2*w*i/8,.45-j*.022,.43,0,.2,.98,'l',.72])}return o}(),
  a:function(){var o=[],n=24,i,j;[-.6,0,.6].forEach(function(f){for(i=0;i<34;i++){var a=2*PI*i/34,c=Math.cos(f);o.push([.26*c*Math.cos(a),.26*Math.sin(f),.26*c*Math.sin(a),c*Math.cos(a),Math.sin(f),c*Math.sin(a),'l',.72])}});for(j=0;j<4;j++)for(i=0;i<34;i++){var u=2*PI*i/34,v=PI*j/4,x=Math.cos(u)*Math.cos(v),z=Math.cos(u)*Math.sin(v);o.push([.26*x,.26*Math.sin(u),.26*z,x,Math.sin(u),z,'g',.72])}return o}()}};
/* 표정과 가슴 화살표: 점의 수가 같은 모양 셋을 오간다 */
function fit(P,n){var o=[];P=P.slice().sort(function(a,b){return a[0]-b[0]||a[1]-b[1]});for(var i=0;i<n;i++)o.push(P[Math.floor(i*P.length/n)]);return o}
function oval(a,b){var o=[];[28,22,16,11,6,1].forEach(function(n,k){for(var i=0;i<n;i++){var u=2*PI*i/n,q=1-k*.2;o.push([a*q*Math.cos(u),b*q*Math.sin(u)])}});return o}
function arc(w,h,n,t){var o=[];for(var j=0;j<t;j++)for(var i=0;i<=n;i++){var x=-1+2*i/n;o.push([x*w,h*(1-x*x)-h/2+(j-(t-1)/2)*.027])}return o}
var OPEN=fit(oval(.10,.135),84),EYE={hi:OPEN,buy:fit(arc(.125,.12,11,3),84),wait:OPEN,sell:fit(oval(.10,.062),84)},LIP={hi:fit(arc(.15,-.085,16,2),34),buy:fit(arc(.16,-.10,16,2),34),wait:fit(arc(.13,-.045,16,2),34),sell:fit(arc(.10,-.004,16,2),34)};
function arrow(e){var o=[],i,j;for(j=0;j<3;j++){for(i=0;i<=9;i++)o.push([(j-1)*.026,e*(-.14+.27*i/9)]);for(i=1;i<=6;i++)[-1,1].forEach(function(s){o.push([s*i*.021,e*(.15-i*.021-j*.027)])})}return o}
var CORE={buy:arrow(1),sell:arrow(-1),wait:(function(){var o=[];for(var j=0;j<4;j++)for(var i=0;i<16;i++)o.push([-.135+.27*i/15,(j-1.5)*.027]);return o})()},CN=66;CORE.hi=[];[26,20,13,6,1].forEach(function(n,k){for(var i=0;i<n;i++){var u=2*PI*i/n,q=.145*(1-k*.25);CORE.hi.push([q*Math.cos(u),q*Math.sin(u)])}});for(var kk in CORE)CORE[kk]=fit(CORE[kk],CN);
/* ── 그리기 ── */
var cv=document.createElement('canvas'),g=cv.getContext('2d'),W=0,H=0,K=1,CX=0,CY=0,T=0,mood=opt.mood||'buy',from=mood,mt=9,room=opt.room||'stocks',old=null,wt=9,look=[0,0],aim=[0,0],seen=false,frames=0,slow=0,wave=9;cv.setAttribute('aria-hidden','true');box.appendChild(cv);
function mat(yaw,pitch,roll,px,py,pz,tx,ty,tz,par,sc){var a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch),e=Math.cos(roll),f=Math.sin(roll);sc=sc||1;
 return function(p,n){var x=(p[0]-px)*sc,y=(p[1]-py)*sc,z=((p[2]||0)-pz)*sc;if(n){x=p[0];y=p[1];z=p[2]}var X=x*e-y*f,Y=x*f+y*e,Y2=Y*c-z*d,Z2=Y*d+z*c,X2=X*a+Z2*b,Z3=-X*b+Z2*a;if(!n){X2+=px+tx;Y2+=py+ty;Z3+=pz+tz}return par?par([X2,Y2,Z3],n):[X2,Y2,Z3]}}
function scr(p){var q=1/(1-p[2]*.06);return [CX+p[0]*K*q,CY-p[1]*K*q,q]}
function hull(P){P.sort(function(a,b){return a[0]-b[0]||a[1]-b[1]});var L=[],U=[],i,cr=function(o,a,b){return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])};for(i=0;i<P.length;i++){while(L.length>1&&cr(L[L.length-2],L[L.length-1],P[i])<=0)L.pop();L.push(P[i])}for(i=P.length-1;i>=0;i--){while(U.length>1&&cr(U[U.length-2],U[U.length-1],P[i])<=0)U.pop();U.push(P[i])}return L.concat(U)}
function solid(P,M,opt){opt=opt||{};var S=[],o=[],i;for(i=0;i<P.length;i++){var p=P[i],v=scr(M(p));S.push(v);o.push(v)}
 if(!opt.thin){var h=hull(o.slice());g.globalAlpha=opt.a===undefined?1:opt.a;g.fillStyle='#0a0a0b';g.strokeStyle='#0a0a0b';g.lineWidth=K*.05;g.lineJoin='round';g.beginPath();h.forEach(function(q,j){j?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])});g.closePath();g.fill();g.stroke()}
 for(i=0;i<P.length;i++){var p2=P[i],n=M([p2[3],p2[4],p2[5]],true);if(n[2]<.03)continue;dot(S[i],n,opt.c||COL[p2[6]],p2[7],opt.a===undefined?1:opt.a,p2[6]==='w'?.2:.36)}}
function dot(s,n,c,z,a,lo){var li=cl(.42*n[1]-.30*n[0]+.62*n[2]+.24);g.globalAlpha=(lo+(1-lo)*li*li)*cl(n[2]*4)*a;g.fillStyle='rgb('+c+')';g.beginPath();g.arc(s[0],s[1],K*.0148*Q*z*(.62+.38*n[2])*s[2],0,7);g.fill()}
function lit(P,M,c,z,a){g.fillStyle='rgb('+c+')';g.globalAlpha=a;for(var i=0;i<P.length;i++){var s=scr(M(P[i]));g.beginPath();g.arc(s[0],s[1],K*.0155*(1+(Q-1)*.45)*z*s[2],0,7);g.fill()}}
function mix(A,B,t){return A.map(function(p,i){return [p[0]+(B[i][0]-p[0])*t,p[1]+(B[i][1]-p[1])*t]})}
function draw(){if(!W||!H)return;g.clearRect(0,0,W,H);var u=ss(mt/.55),mc=MOOD[from].map(function(v,i){return Math.round(v+(MOOD[mood][i]-v)*u)}),is=function(m){return (mood===m?u:0)+(from===m?1-u:0)};if(from===mood)is=function(m){return m===mood?1:0};
 var b=is('buy'),s=is('sell'),w=is('wait'),t=still?0:T,hop=mood==='buy'&&!still?Math.max(0,Math.sin(PI*cl(mt/.5)))*.13+Math.max(0,Math.sin(PI*cl((mt-.55)/.4)))*.05:0,fl=Math.sin(t*1.5)*.03+hop-.05*s;
 var tn=opt.turn?opt.turn():null,all=mat(tn?tn[1]:-.15+look[0]*.18+Math.sin(t*.6)*.10,.10,0,0,0,0,0,fl,0),hm=mat(tn?tn[0]-tn[1]:look[0]*.26+Math.sin(t*.9)*.05*w,-look[1]*.22+.13*s-.07*b,.07*w*Math.sin(t*1.1+.6)+.03*s,0,.0,0,0,.41-.05*s,0,all),bm=mat(0,0,0,0,0,0,0,-.72,0,all);
 var wv=wave<1.6?Math.sin(PI*cl(wave/1.6)):0,ra=.12+.62*b,la=.12+2.3*b+.02*Math.sin(t*2)+wv*(.28*Math.sin(t*9)+2.2*(1-b));
 if(b>0){var k=.06*Math.sin(t*7)*b;la+=k;ra+=k}
 var aL=mat(0,0,-la,0,.24,0,-.80,-.70,0,all),aR=mat(0,0,ra*(1-0),0,.24,0,.80,-.70,0,all);
 if(opt.floor)[1.2,.74].forEach(function(R,q){var F=[],n=Math.round((q?46:72)/Q);for(var i=0;i<n;i++){var a=2*PI*i/n;F.push([R*Math.cos(a),-1.28+.18*R*Math.sin(a),0])}lit(F,function(p){return p},COL.g,.62,q?.62:.34)});
 /* 안테나 */
 var wr=WEAR[room],up=(old?WEAR[old].up:wr.up)+(wr.up-(old?WEAR[old].up:wr.up))*ss(wt/.5),st=[];for(var i=0;i<14;i++)st.push([0,.56+(.20+up)*i/13,0]);
 lit(st,hm,COL.g,.9,.7);
 /* 팔 → 목 → 몸 → 머리 */
 solid(ARM,aL);solid(ARM,aR);solid(at(NECK,0,.53,0),bm);solid(BODY,bm);
 var ck=mix(CORE[from],CORE[mood],u).map(function(p){return [p[0],p[1],.42]}),halo=[];for(i=0;i<44;i++){var a=2*PI*i/44;halo.push([.235*Math.cos(a),.235*Math.sin(a),.42])}lit(halo,bm,mc,.62,.45+.25*Math.sin(t*3));lit(ck,bm,mc,1,1);
 function clothes(R,q,where,far){var e=1-ss(q),X=WEAR[R];if(q<=0)return;function ex(P){return e<.01?P:P.map(function(p,i){var f=Math.sin(i*12.99)*43758.5,r=f-Math.floor(f);return [p[0]+p[3]*e*(.1+.3*r),p[1]+p[4]*e*(.1+.3*r)+e*.1,p[2]+p[5]*e*(.1+.3*r)].concat(p.slice(3))})}
  if(where==='h')X.h.forEach(function(z){ /* 고개를 돌리면 먼 쪽은 머리 뒤로 (far) · 가까운 쪽은 앞으로 */ if(!!far===!!(z.s&&hm([z.s,0,0],true)[2]<0))solid(ex(z.p),hm,{thin:z.thin||e>.01,a:1-e})});if(where==='b')solid(ex(X.b),bm,{thin:1,a:1-e});
  if(where==='a'){var hp=aR([.02,-.42,.14]),A=mat(R==='forex'?t*.8:Math.sin(t*1.3)*.22,0,0,0,0,0,hp[0],hp[1]-(R==='stocks'?.13:.03),hp[2]+.1);solid(ex(X.a),A,{a:1-e,thin:e>.01})}}
 clothes(room,wt/.6,'b');if(old)clothes(old,1-wt/.35,'b');
 clothes(room,wt/.6,'h',1);if(old)clothes(old,1-wt/.35,'h',1);solid(HEAD,hm);
 /* 얼굴 */
 var bl=still?1:(function(){var c=t%4.6;return c<.16?Math.abs(1-c/.08):1})(),ey=mix(EYE[from],EYE[mood],u),lp=mix(LIP[from],LIP[mood],u),ex2=look[0]*.07+.05*w*Math.sin(t*.9),ey2=look[1]*.05;
 [-.24,.24].forEach(function(x){lit(ey.map(function(p){return [p[0]+x+ex2,p[1]*bl+.03+ey2,.53]}),hm,COL.l,1,1)});lit(lp.map(function(p){return [p[0]+ex2*.6,p[1]-.21+ey2*.6,.53]}),hm,COL.l,.95,1);
 clothes(room,wt/.6,'h');if(old)clothes(old,1-wt/.35,'h');
 solid(at(ball(.125,130,'m',.95),0,.78+up,0),hm,{c:mc});clothes(room,wt/.6,'a');if(old)clothes(old,1-wt/.35,'a');
 g.globalAlpha=1;frames++}
function size(){var r=Math.min(window.devicePixelRatio||1,slow>30?1:2);W=box.clientWidth;H=box.clientHeight;if(!W||!H)return;cv.width=W*r;cv.height=H*r;g.setTransform(r,0,0,r,0,0);K=opt.calm?Math.min(H/3.34,W/2.8)*(Q>1.5?.95:1):Math.min(H/3.42,W/3.02);CX=W/2+(opt.calm?.09:-.09)*K;CY=H/2+(opt.calm?.12:.14)*K;draw()}
function step(d){T+=d;mt+=d;wt+=d;wave+=d;if(old&&wt>.6)old=null;for(var i=0;i<2;i++)look[i]+=(aim[i]-look[i])*Math.min(1,d*5)}
if(window.ResizeObserver)new ResizeObserver(size).observe(box);else window.addEventListener('resize',size);size();
if(!still&&window.matchMedia&&matchMedia('(hover:hover)').matches)window.addEventListener('pointermove',function(e){var b=box.getBoundingClientRect();aim=[Math.max(-1,Math.min(1,(e.clientX-b.left-b.width/2)/(innerWidth*.5))),Math.max(-1,Math.min(1,-(e.clientY-b.top-b.height*.4)/(innerHeight*.5)))]},{passive:true});
box.addEventListener('click',function(){wave=0;if(still)draw()});
if('IntersectionObserver' in window)new IntersectionObserver(function(r){seen=r[r.length-1].isIntersecting},{threshold:.1}).observe(box);else seen=true;
var api=box.alpi={hold:false,mood:function(m){if(m===mood)return;from=mood;mood=m;mt=still?9:0;if(still)draw()},wear:function(r){if(r===room)return;old=still?null:room;room=r;wt=still?9:0;if(still)draw()},go:function(s){for(var k=0;k<s*30;k++)step(1/30);draw()},get frames(){return frames},get state(){return [mood,room]},aim:function(x,y){aim=[x,y]}};
var last=0;if(!still)requestAnimationFrame(function f(n){requestAnimationFrame(f);var d=last?(n-last)/1000:0;last=n;if(!seen||document.hidden||api.hold)return;if(slow<=30&&frames>10&&d>.045&&d<1&&++slow===31)size();d=Math.min(d,.05);step(d);draw()});
return api};
