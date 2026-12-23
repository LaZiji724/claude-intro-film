// 06 · 你好 —— 两束光汇成星火，名字落下，留一句邀请。
import { css, $, ease, tw, rng, hash, spring, splitChars, revealChars, scramble, COLORS } from '../core.js';
import { FINALE } from '../timeline.js';
import { drawSpark, dotSprite, spriteRamp } from '../spark.js';

const SX = 960;
const SY = 380;
const R = 128;
let word, wordChars, tag, credits, creditText, burst = [], orbit = [], white, ramp;

export default {
  id: 's7',
  from: FINALE,
  to: 60,

  build(el) {
    word = $('.wordmark', el);
    wordChars = splitChars(word);
    tag = splitChars($('.tagline .line', el));
    credits = $('.credits', el);
    creditText = credits.textContent;
    const r = rng(21);
    burst = Array.from({ length: 760 }, () => ({
      dir: r() * Math.PI * 2,
      speed: 260 + r() ** 1.6 * 1500,
      drag: 1.8 + r() * 1.6,
      size: 1.4 + r() * 3,
      c: Math.floor(r() * 10),
      life: 0.9 + r() * 1.8,
    }));
    orbit = Array.from({ length: 300 }, () => ({
      a: r() * Math.PI * 2,
      rad: 170 + r() ** 0.7 * 330,
      w: (0.08 + r() * 0.22) * (r() < 0.5 ? 1 : -1) * 0.6 + 0.12,
      size: 1 + r() * 2.4,
      tw: r() * 10,
      tilt: 0.42 + r() * 0.16,
    }));
    white = dotSprite('255,236,220', 64);
    ramp = spriteRamp(COLORS.ivory, COLORS.clay, 10);
  },

  bg(t, u) {
    const tau = t - FINALE;
    u.outL = u.inL = 0;
    u.shape = 0;
    u.aurora = 0.38 + 0.12 * Math.exp(-tau * 2);
    u.glow = [SX, SY, 430, 0.42 + 0.6 * Math.exp(-tau * 3)];
  },

  render(t, { fx }) {
    const tau = t - FINALE;

    fx.save();
    fx.globalCompositeOperation = 'lighter';
    // 冲击闪光
    const flash = Math.exp(-tau * 4.5);
    fx.globalAlpha = 0.95 * flash;
    const fr = 200 + 520 * (1 - flash);
    fx.drawImage(white, SX - fr, SY - fr, fr * 2, fr * 2);
    // 迸发的粒子
    for (const p of burst) {
      if (tau > p.life) continue;
      const d = (p.speed / p.drag) * (1 - Math.exp(-p.drag * tau));
      const x = SX + Math.cos(p.dir) * d;
      const y = SY + Math.sin(p.dir) * d * 0.86;
      fx.globalAlpha = (1 - tau / p.life) ** 1.5;
      fx.drawImage(ramp[p.c], x - p.size, y - p.size, p.size * 2, p.size * 2);
    }
    // 环绕的尘埃
    const ob = tw(t, FINALE + 0.4, 1.4, ease.outCubic);
    for (const p of orbit) {
      const a = p.a + p.w * tau;
      const x = SX + Math.cos(a) * p.rad * (0.6 + 0.4 * ob);
      const y = SY + Math.sin(a) * p.rad * p.tilt * (0.6 + 0.4 * ob);
      fx.globalAlpha = ob * (0.25 + 0.35 * (0.5 + 0.5 * Math.sin(p.tw + t * 3)));
      fx.drawImage(ramp[7], x - p.size, y - p.size, p.size * 2, p.size * 2);
    }
    fx.globalCompositeOperation = 'source-over';
    const ring = ease.outCubic(Math.min(1, tau / 1.6));
    fx.globalAlpha = 0.5 * (1 - ring);
    fx.strokeStyle = '#F0B49B';
    fx.lineWidth = 1.5;
    fx.beginPath();
    fx.ellipse(SX, SY, 150 + ring * 900, (150 + ring * 900) * 0.9, 0, 0, Math.PI * 2);
    fx.stroke();
    fx.restore();

    drawSpark(fx, SX, SY, R, {
      rot: 0.18 * tau + 0.4 * (1 - spring(tau, 0.8, 0.7)),
      grow: i => Math.max(0, spring(tau, 1.7 + hash(i * 3.7) * 0.5, 0.42)),
    });

    // 名字：字距从松到紧，像镜头对焦
    const k = tw(t, FINALE + 0.65, 1.9, ease.outExpo);
    css(word, { letterSpacing: `${(0.32 - 0.34 * k).toFixed(4)}em` });
    revealChars(wordChars, t, FINALE + 0.65, { stagger: 0.06, dur: 1.4, blur: 16, y: 0 });
    revealChars(tag, t, FINALE + 1.9, { stagger: 0.045, dur: 1.0, blur: 8 });
    credits.textContent = scramble(creditText, t, FINALE + 2.6, 1.0, 13);
  },
};
