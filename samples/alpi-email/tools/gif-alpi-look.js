// 이메일용 알피 GIF: 흰 선 알피가 정면 → 왼쪽 → 정면 → 오른쪽 → 정면. 첫 장면 = 정면(옛 아웃룩은 첫 장면만 보인다).
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const T = 4800, FPS = 12, N = Math.round(T / 1000 * FPS), W = 240, H = 266;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;background:#0a0a0b}
.stage{width:${W}px;height:${H}px;perspective:1100px;overflow:hidden}.bot{position:relative;width:200px;height:280px;margin:14px auto 0;transform:scale(.8);transform-origin:50% 0;transform-style:preserve-3d}
.bot i{position:absolute;display:block;border:3px solid #fff}.bot .back{border-width:2px;border-color:rgba(255,255,255,.26)}
.head{position:absolute;left:20px;top:50px;width:160px;height:118px;transform-style:preserve-3d;transform-origin:50% 100%;animation:look ${T}ms ease-in-out infinite}
.head .shell,.head .back{inset:0;border-radius:44px}.head .back{transform:translateZ(-50px)}.head .visor{left:20px;top:22px;width:120px;height:76px;border-radius:30px;transform:translateZ(22px)}
.head .eye{top:46px;width:18px;height:24px;border:0;border-radius:50%;background:#fff;transform:translateZ(40px);animation:blink ${T}ms linear infinite}.head .eye.a{left:47px}.head .eye.b{left:95px}
.head .mouth{left:66px;top:78px;width:28px;height:10px;border:0;border-bottom:3px solid #fff;border-radius:0 0 28px 28px / 0 0 12px 12px;transform:translateZ(40px)}
.head .ant{left:78.5px;top:-28px;width:3px;height:28px;border:0;background:#fff;transform:translateZ(-14px)}.head .tip{left:71.5px;top:-44px;width:17px;height:17px;border-radius:50%;transform:translateZ(-14px)}
.bot .neck{left:86px;top:168px;width:28px;height:11px;border-radius:4px}
.torso{position:absolute;left:36px;top:178px;width:128px;height:90px;transform-style:preserve-3d;animation:lean ${T}ms ease-in-out infinite}.torso .shell,.torso .back{inset:0;border-radius:34px}.torso .back{transform:translateZ(-40px)}
.torso .core{left:42px;top:23px;width:44px;height:44px;border-radius:50%;transform:translateZ(16px)}.torso .arm{top:12px;width:20px;height:60px;border-radius:10px;transform:translateZ(-18px)}.torso .arm.a{left:-26px}.torso .arm.b{left:134px}
.bot .floor{left:-20px;top:154px;width:240px;height:240px;border:1.5px solid rgba(255,255,255,.22);border-radius:50%;transform:rotateX(77deg)}.bot .floor.in{left:30px;top:204px;width:140px;height:140px;border-color:rgba(255,255,255,.4)}
@keyframes look{0%,12%,46%,56%,90%,100%{transform:rotateY(0) rotateZ(0)}22%,36%{transform:rotateY(-36deg) rotateZ(-3deg)}66%,80%{transform:rotateY(36deg) rotateZ(3deg)}}
@keyframes lean{0%,12%,46%,56%,90%,100%{transform:rotateY(0)}22%,36%{transform:rotateY(-11deg)}66%,80%{transform:rotateY(11deg)}}
@keyframes blink{0%,49%,53%,100%{transform:translateZ(40px) scaleY(1)}51%{transform:translateZ(40px) scaleY(.12)}}
</style></head><body><div class="stage"><div class="bot"><i class="floor"></i><i class="floor in"></i>
<div class="torso"><i class="back"></i><i class="arm a"></i><i class="arm b"></i><i class="shell"></i><i class="core"></i></div><i class="neck"></i>
<div class="head"><i class="back"></i><i class="ant"></i><i class="tip"></i><i class="shell"></i><i class="visor"></i><i class="eye a"></i><i class="eye b"></i><i class="mouth"></i></div></div></div></body></html>`;
(async () => { fs.mkdirSync('f', { recursive: true }); for (const x of fs.readdirSync('f')) fs.unlinkSync(path.join('f', x));
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })).newPage();
  await p.setContent(html); await p.waitForTimeout(300);
  for (let i = 0; i < N; i++) { await p.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), i * T / N); await p.screenshot({ path: `f/${String(i).padStart(3, '0')}.png` }); }
  await b.close(); console.log('frames', N, W * 2 + 'x' + H * 2); })();
