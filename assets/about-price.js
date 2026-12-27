/* About "Prices should be real." 의 블록 그림 = 실제 EUR/USD 시간봉 64개 (홈 첫 화면과 같은 fx-prices ?candles). 2026-12-27.
   한 번만 그리고 3D 는 바로 닫는다. 봉을 못 받거나 3D 가 안 되면 포스터(assets/about-price.webp)와 그 날짜가 적힌 글이 그대로 남는다 — 가격을 지어내지 않는다.
   계약: tests/about-page.test.js · 포스터 다시 만들기: AboutPrice.draw(종가 64개) 의 캔버스를 webp 로 저장하고 글의 날짜도 같이 바꾼다. */
(function(){
  'use strict';
  var fig=document.getElementById('pxPic'), cap=document.getElementById('pxCap'), T3=window.T3; if(!fig||!cap||!T3||window.AboutPrice) return;
  var N=64, S=.128, W=1200, H=760, CUT=[170,195,1030,425];                                                            // CUT = 1200x760 화면에서 그림이 놓이는 자리 [x,y,너비,높이]
  function draw(closes){ var R, cv=document.createElement('canvas'); try{ R=new T3.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:true}); }catch(e){ return null; }
    var lo=Math.min.apply(0,closes), hi=Math.max.apply(0,closes), at=[]; closes.forEach(function(v,i){ var h=2+Math.round((v-lo)/((hi-lo)||1)*16); for(var y=0;y<h;y++) for(var z=0;z<2;z++) at.push([i-31.5,y+.5,z-.5,y===h-1]); });
    R.setPixelRatio(1.5); R.setSize(CUT[2],CUT[3],false); R.toneMapping=T3.NeutralToneMapping; R.shadowMap.enabled=true; R.shadowMap.type=T3.PCFShadowMap;
    var sc=new T3.Scene(), cam=new T3.PerspectiveCamera(26,W/H,.1,120), pm=new T3.PMREMGenerator(R); sc.environment=pm.fromScene(new T3.RoomEnvironment(),.04).texture; sc.environmentIntensity=.5;
    var key=new T3.DirectionalLight(0xffffff,2.7); key.position.set(-5,9,6); key.castShadow=true; key.shadow.mapSize.set(2048,2048); key.shadow.radius=5; key.shadow.normalBias=.03; key.shadow.bias=-.0004; Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7}); sc.add(key);
    var rim=new T3.DirectionalLight(0xCDF138,1.3); rim.position.set(7,3,-6); sc.add(rim);
    var floor=new T3.Mesh(new T3.PlaneGeometry(60,60),new T3.ShadowMaterial({opacity:.6})); floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; sc.add(floor);
    var m=new T3.InstancedMesh(new T3.RoundedBoxGeometry(.93,.93,.93,1,.09),new T3.MeshPhysicalMaterial({color:0xffffff,roughness:.34,metalness:.18,clearcoat:.7,clearcoatRoughness:.22}),at.length), o=new T3.Object3D(), D=new T3.Color(0x3b3b40), L=new T3.Color(0xbfee1c);
    m.castShadow=m.receiveShadow=true; at.forEach(function(q,i){ o.position.set(q[0]*S,q[1]*S,q[2]*S); o.scale.setScalar(S); o.updateMatrix(); m.setMatrixAt(i,o.matrix); m.setColorAt(i,q[3]?L:D); }); m.rotation.y=-.42; sc.add(m);
    cam.position.set(0,4.2,13.4); cam.lookAt(0,1.2,0); cam.setViewOffset(W,H,CUT[0],CUT[1],CUT[2],CUT[3]); cam.updateProjectionMatrix(); R.render(sc,cam);
    var out=document.createElement('canvas'); out.width=cv.width; out.height=cv.height; out.getContext('2d').drawImage(cv,0,0); pm.dispose(); R.dispose(); R.forceContextLoss(); return out; }
  function day(t){ return new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}); }
  function show(bars){ var out=draw(bars.map(function(b){ return +b.c; })); if(!out) return; out.setAttribute('aria-hidden','true'); fig.appendChild(out); fig.classList.add('live');
    var a=day(bars[0].t), z=day(bars[N-1].t); cap.textContent='EUR/USD '+(+bars[N-1].c).toFixed(5)+' \u00b7 '+(a===z?a:a+' \u2013 '+(a.split(' ')[0]===z.split(' ')[0]?z.split(' ')[1]:z))+', hourly'; }
  window.AboutPrice={ draw:draw };
  var BASE='https://grxnbgtfnaayeluenvqh.supabase.co', KEY='sb_publishable_ow1DihBdAAvNtnb1H0Kojw_7vbeMKFu', ac=('AbortController' in window)?new AbortController():null, t=ac&&setTimeout(function(){ ac.abort(); },12000);
  if(!window.fetch) return;
  fetch(BASE+'/functions/v1/fx-prices?candles=EURUSD&tf=H1&n=200',{headers:{apikey:KEY,Authorization:'Bearer '+KEY},signal:ac?ac.signal:undefined}).then(function(r){ return r.ok?r.json():null; }).then(function(j){ clearTimeout(t);
    var b=j&&Array.isArray(j.candles)?j.candles.filter(function(x){ return +x.c>0&&+x.t>0; }).slice(-N):[]; if(b.length===N) show(b); }).catch(function(){ clearTimeout(t); });
})();
