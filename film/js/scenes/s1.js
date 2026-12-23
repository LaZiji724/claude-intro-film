// 00 · Hello, World —— 每段程序都从这句话开始；这一次，它化作星火。
import { W, H, css, $, ease, tw, lerp, rng, typedCount, COLORS } from '../core.js';
import { HELLO, DISSOLVE, LOCK, IRIS_OPEN } from '../timeline.js';
import { drawSpark, sparkPoints, spriteRamp, dotSprite, heroSpark } from '../spark.js';

const N = 2600;
const CX = 960;
const CY = 540;
const SPREAD = 0.42; // 文字从左到右依次化开所用的时间

let hello, caret, chars = [], charX = [], parts = [], ramp, white, minX = 0, maxX = 1;

const dissolveAt = x => DISSOLVE + ((x - minX) / (maxX - minX)) * SPREAD;

export default {
  id: 's1',
  from: 0,
  to: IRIS_OPEN.start + IRIS_OPEN.dur,

  build(root) {
    hello = $('.hello', root);
    caret = $('.caret', root);
    const typed = $('.typed', root);
    typed.innerHTML = HELLO.chars.map(c => `<span class="ch">${c}</span>`).join('');
    chars = [...typed.children];
    const width = typed.offsetWidth + 6 + 36;
    const left = Math.round((W - width) / 2);
    hello.style.left = `${left}px`;

    // 用同样的字体把句子画进离屏画布，逐像素取样作为粒子的出发点
    const marker = document.createElement('span');
    marker.style.cssText = 'display:inline-block;width:0;height:0';
    hello.appendChild(marker);
    const baseline = hello.offsetTop + marker.offsetTop;
    marker.remove();
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const g = off.getContext('2d', { willReadFrequently: true });
    g.font = '400 64px "SF Mono"';
    g.letterSpacing = '-0.64px';
    g.fillStyle = '#fff';
    g.fillText(HELLO.chars.join(''), left, baseline);
    const img = g.getImageData(0, 380, W, 320).data;
    const pts = [];
    for (let y = 0; y < 320; y++) {
      for (let x = 0; x < W; x++) if (img[(y * W + x) * 4 + 3] > 110) pts.push([x, y + 380]);
    }
    minX = Math.min(...pts.map(p => p[0]));
    maxX = Math.max(...pts.map(p => p[0]));
    charX = chars.map(c => left + c.offsetLeft + c.offsetWidth / 2);

    const r = rng(7);
    parts = sparkPoints(N, 132, 11).map(tg => {
      const s = pts[Math.floor(r() * pts.length)];
      const sx = s[0] + r() - 0.5;
      const sy = s[1] + r() - 0.5;
      return {
        sx, sy,
        tx: CX + tg[0],
        ty: CY + tg[1],
        delay: dissolveAt(sx) + r() * 0.08,
        swirl: 70 + r() * 260,
        phase: r() * Math.PI * 2,
        spin: (r() < 0.5 ? -1 : 1) * (0.8 + r() * 1.6),
        lift: 30 + r() * 120,
        size: 2.2 + r() * 3.2,
        dust: r() < 0.3,
        dir: r() * Math.PI * 2,
        speed: 40 + r() * 260,
        tw: r() * 20,
      };
    });
    ramp = spriteRamp(COLORS.ivory, COLORS.clay, 10);
    white = dotSprite('255,236,220', 64);
  },

  bg(t, u) {
    const gather = tw(t, DISSOLVE, LOCK - DISSOLVE, ease.inQuad);
    const after = t - LOCK;
    u.aurora = 0.1 + 0.15 * gather + (after > 0 ? 0.32 * tw(t, LOCK, 1.6, ease.outCubic) : 0);
    const glow = after < 0 ? 0.04 + 0.32 * gather : 0.4 + 0.6 * Math.exp(-after * 3.2);
    u.glow = [CX, CY, 420, glow * tw(t, 0, 0.8)];
  },

  render(t, { fx }) {
    // —— 打字 ——
    const n = typedCount(HELLO, t);
    chars.forEach((c, i) => {
      const gone = tw(t, dissolveAt(charX[i]) - 0.02, 0.16, ease.outQuad);
      css(c, { display: i < n ? 'inline-block' : 'none', opacity: (1 - gone).toFixed(3) });
    });
    const typing = t >= HELLO.times[0] && t < HELLO.end + 0.15;
    const blinkOn = typing || (t % 1) < 0.5;
    const caretGone = tw(t, DISSOLVE + SPREAD, 0.12);
    css(caret, { opacity: (t < 0.6 ? 0 : blinkOn ? 1 - caretGone : 0).toFixed(3) });

    // —— 粒子 ——
    fx.save();
    fx.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      if (t < p.delay) continue;
      const tau = (t - p.delay) / (LOCK - p.delay);
      let x, y, a, ci;
      if (tau < 1) {
        const e = ease.inOutQuart(tau);
        const env = tau < 0.8 ? Math.sin((Math.PI * tau) / 0.8) ** 1.2 : 0; // 旋绕在 80% 处收完，星火先显形，再在重拍上点亮
        const ang = p.phase + p.spin * tau * Math.PI;
        x = lerp(p.sx, p.tx, e) + Math.cos(ang) * p.swirl * env;
        y = lerp(p.sy, p.ty, e) + Math.sin(ang) * p.swirl * env * 0.62 - p.lift * Math.sin(Math.PI * Math.min(1, tau * 1.6));
        a = Math.min(1, tau * 12) * (0.6 + 0.4 * tau);
        ci = Math.min(9, Math.floor(tau * 11));
      } else {
        const after = t - LOCK;
        if (p.dust) {
          const d = p.speed * ease.outCubic(Math.min(1, after / 2.2)) + after * 12;
          x = p.tx + Math.cos(p.dir) * d;
          y = p.ty + Math.sin(p.dir) * d;
          a = 0.85 * (1 - tw(t, LOCK + 0.2, 1.9, ease.inQuad)) * (0.6 + 0.4 * Math.sin(p.tw + t * 9));
        } else {
          x = p.tx;
          y = p.ty;
          a = 1 - tw(t, LOCK, 0.4, ease.outQuad);
        }
        ci = 9;
      }
      if (a <= 0.01) continue;
      const s = p.size * (tau < 1 ? 1 : 0.8);
      fx.globalAlpha = a;
      fx.drawImage(ramp[ci], x - s, y - s, s * 2, s * 2);
    }

    // —— 汇聚瞬间：星火、闪光与冲击波 ——
    if (t >= LOCK && t < IRIS_OPEN.start) {
      const after = t - LOCK;
      const flash = Math.exp(-after * 5.5);
      fx.globalAlpha = 0.9 * flash;
      const fr = 160 + 260 * (1 - flash);
      fx.drawImage(white, CX - fr, CY - fr, fr * 2, fr * 2);
      const ring = ease.outCubic(Math.min(1, after / 1.5));
      fx.globalCompositeOperation = 'source-over';
      fx.globalAlpha = 0.55 * (1 - ring);
      fx.strokeStyle = '#F0B49B';
      fx.lineWidth = 1.5;
      fx.beginPath();
      fx.arc(CX, CY, 150 + ring * 780, 0, Math.PI * 2);
      fx.stroke();
    }
    fx.restore();

    if (t >= LOCK && t < IRIS_OPEN.start) {
      const s = heroSpark(t);
      drawSpark(fx, s.x, s.y, s.R, { rot: s.rot, alpha: tw(t, LOCK, 0.08) });
    }
  },
};
