// 가입 축하 GIF: 파티 모자 쓴 알피가 손을 흔들며 "Welcome" 카드를 보여 준다 + 색종이. 첫 장면 = 정면(멈춰도 메시지가 보인다).
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const T = 4800, FPS = 10, N = Math.round(T / 1000 * FPS), W = 480, H = 318, DIR = 'fa';
const conf = Array.from({ length: 16 }, (_, i) => { const x = 14 + (i * 61) % 452, col = ['#CDF138', '#ffffff', '#8b8b8f', '#CDF138'][i % 4], d = -(i * T / 16).toFixed(0), s = 5 + (i % 3) * 2;
  return `<b style="left:${x}px;width:${s}px;height:${s + (i % 2) * 4}px;background:${col};animation-delay:${d}ms;--r:${(i % 2 ? 1 : -1) * (200 + i * 30)}deg"></b>`; }).join('');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;background:#0a0a0b;font-family:Helvetica,Arial,sans-serif}
.stage{position:relative;width:${W}px;height:${H}px;perspective:1100px;overflow:hidden}
.stage b{position:absolute;top:0;display:block;animation:fall ${T}ms linear infinite}
@keyframes fall{0%{transform:translateY(-24px) rotate(0deg)}100%{transform:translateY(${H + 24}px) rotate(var(--r))}}
.bot{position:absolute;left:36px;top:42px;width:200px;height:280px;transform:scale(.8);transform-origin:50% 0;transform-style:preserve-3d}
.bot i{position:absolute;display:block;border:3px solid #fff}.bot .back{border-width:2px;border-color:rgba(255,255,255,.26)}
.head{position:absolute;left:20px;top:50px;width:160px;height:118px;transform-style:preserve-3d;transform-origin:50% 100%;animation:look ${T}ms ease-in-out infinite}
.head .shell,.head .back{inset:0;border-radius:44px}.head .back{transform:translateZ(-50px)}.head .visor{left:20px;top:22px;width:120px;height:76px;border-radius:30px;transform:translateZ(22px)}
.head .eye{top:46px;width:18px;height:24px;border:0;border-radius:50%;background:#fff;transform:translateZ(40px);animation:blink ${T}ms linear infinite}.head .eye.a{left:47px}.head .eye.b{left:95px}
.head .mouth{left:62px;top:74px;width:36px;height:16px;border:0;border-bottom:3px solid #fff;border-radius:0 0 36px 36px / 0 0 18px 18px;transform:translateZ(40px)}
.head .hat{left:47px;top:-46px;width:66px;height:48px;border:0;background:#CDF138;clip-path:polygon(50% 0,100% 100%,0 100%);transform:translateZ(-6px)}
.head .tip{left:71.5px;top:-58px;width:17px;height:17px;border-radius:50%;background:#0a0a0b;transform:translateZ(-6px)}
.bot .neck{left:86px;top:168px;width:28px;height:11px;border-radius:4px}
.torso{position:absolute;left:36px;top:178px;width:128px;height:90px;transform-style:preserve-3d}.torso .shell,.torso .back{inset:0;border-radius:34px}.torso .back{transform:translateZ(-40px)}
.torso .core{left:42px;top:23px;width:44px;height:44px;border-radius:50%;transform:translateZ(16px);border-color:#CDF138;font:bold 17px/38px Helvetica,Arial,sans-serif;font-style:normal;letter-spacing:1px;text-align:center;color:#CDF138}.torso .arm{top:12px;width:20px;height:60px;border-radius:10px;transform:translateZ(-18px)}.torso .arm.a{left:-26px}
.torso .arm.b{left:134px;transform-origin:50% 8px;animation:wave ${T / 4}ms ease-in-out infinite}
.bot .floor{left:-20px;top:154px;width:240px;height:240px;border:1.5px solid rgba(255,255,255,.22);border-radius:50%;transform:rotateX(77deg)}.bot .floor.in{left:30px;top:204px;width:140px;height:140px;border-color:rgba(255,255,255,.4)}
.cap{position:absolute;left:36px;top:298px;width:200px;text-align:center;font-size:10px;font-weight:bold;letter-spacing:2.5px;color:#8b8b8f}.cap u{display:inline-block;width:6px;height:6px;border-radius:50%;background:#CDF138;margin-right:8px;vertical-align:1px}.card{position:absolute;left:266px;top:66px;width:184px;height:176px;border:1px solid #fff;background:#111112;padding:16px 16px 0;transform-style:preserve-3d;animation:card ${T}ms ease-in-out infinite}
.card .tag{display:flex;justify-content:space-between;align-items:center;font-size:10px;font-weight:bold;letter-spacing:2px;color:#8b8b8f}.card .tag u{width:7px;height:7px;border-radius:50%;background:#CDF138}
.card .big{margin-top:16px;font-size:27px;line-height:31px;letter-spacing:-1px;color:#fff}.card .ok{margin-top:11px;font-size:14px;font-weight:bold;color:#CDF138}
.card .ln{margin-top:14px;border-top:1px solid #2a2a2d;padding-top:10px;font-size:11px;color:#8b8b8f}
@keyframes look{0%,14%,74%,100%{transform:rotateY(0) rotateZ(0)}28%,60%{transform:rotateY(34deg) rotateZ(3deg)}}
@keyframes card{0%,14%,74%,100%{transform:rotateY(-16deg) translateZ(-10px)}28%,60%{transform:rotateY(-6deg) translateZ(46px)}}
@keyframes wave{0%,100%{transform:translateZ(-18px) rotateZ(-150deg)}50%{transform:translateZ(-18px) rotateZ(-172deg)}}
@keyframes blink{0%,84%,88%,100%{transform:translateZ(40px) scaleY(1)}86%{transform:translateZ(40px) scaleY(.12)}}
</style></head><body><div class="stage">${conf}
<div class="bot"><i class="floor"></i><i class="floor in"></i>
<div class="torso"><i class="back"></i><i class="arm a"></i><i class="arm b"></i><i class="shell"></i><i class="core">AI</i></div><i class="neck"></i>
<div class="head"><i class="back"></i><i class="hat"></i><i class="tip"></i><i class="shell"></i><i class="visor"></i><i class="eye a"></i><i class="eye b"></i><i class="mouth"></i></div></div>
<div class="cap"><u></u>AI SIGNAL ROBOT</div><div class="card"><div class="tag"><span>ALPEXA-FX</span><u></u></div><div class="big">Come trade<br>with me.</div><div class="ok">Open account &nbsp;&rarr;</div><div class="ln">from Alpi &middot; AI Signal Engine</div></div>
</div></body></html>`;
(async () => { fs.mkdirSync(DIR, { recursive: true }); for (const x of fs.readdirSync(DIR)) fs.unlinkSync(path.join(DIR, x));
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5 })).newPage();
  await p.setContent(html); await p.waitForTimeout(300);
  for (let i = 0; i < N; i++) { await p.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), i * T / N); await p.screenshot({ path: `${DIR}/${String(i).padStart(3, '0')}.png` }); }
  await b.close(); console.log('frames', N); })();
