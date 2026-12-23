// 05 · 相处 —— 光圈收成一点，分成两束光：一束是我，一束是你。
import { css, $$, ease, tw, lerp, splitChars, revealChars } from '../core.js';
import { IRIS_CLOSE, LINES_AT, MERGE, FINALE } from '../timeline.js';
import { dotSprite } from '../spark.js';
import { closeRadius } from './s5.js';

const BORN = IRIS_CLOSE.start + IRIS_CLOSE.dur;
const TRAIL = 84;
let lines = [], verses = [], sprites;

// 两束光的位置只取决于时间：绕着诗句跳一支双人舞，最后旋进同一点
export function duet(t) {
  const tau = Math.max(0, t - BORN);
  const open = tw(t, BORN, 1.8, ease.outCubic);
  const merge = tw(t, MERGE, FINALE - MERGE, ease.inOutSine);
  const k = open * (1 - merge);
  const cx = 960;
  const cy = lerp(540, 380, merge);
  const th = 0.5 * tau + 2.2 * merge * merge + 2.4;
  const wob = 0.32 * Math.sin(0.9 * tau);
  const a = [cx + 790 * k * Math.cos(th), cy + 352 * k * Math.sin(th)];
  const b = [cx + 760 * k * Math.cos(th + Math.PI + wob), cy + 336 * k * Math.sin(th + Math.PI + wob)];
  return { a, b };
}

export default {
  id: 's6',
  from: IRIS_CLOSE.start,
  to: FINALE + 0.02,

  build(el) {
    verses = $$('.verses p', el);
    lines = verses.map(p => splitChars(p.querySelector('.line')));
    sprites = {
      claude: dotSprite('217,119,87', 128),
      claudeCore: dotSprite('255,214,196', 32),
      you: dotSprite('196,214,226', 128),
      youCore: dotSprite('250,252,255', 32),
    };
  },

  bg(t, u) {
    if (t < BORN) {
      u.shape = 1;
      u.outL = 0;
      u.inL = 1;
      u.p = [960, 540, closeRadius(t)];
      u.edge = [0.9, 10];
    } else {
      u.outL = u.inL = 0;
      u.shape = 0;
    }
    u.aurora = 0.18 + 0.2 * tw(t, MERGE, 0.8);
    const { a } = duet(t);
    u.glow = [a[0], a[1], 300, 0.16 * tw(t, BORN, 1)];
  },

  render(t, { fx }) {
    const exit = tw(t, MERGE - 0.1, 0.75, ease.inCubic);
    lines.forEach((chars, i) => {
      revealChars(chars, t, LINES_AT[i], { stagger: 0.05, dur: 1.15, blur: 10 });
      const dim = i < 3 ? tw(t, LINES_AT[i + 1], 0.7) : 0;
      css(verses[i], {
        opacity: ((1 - 0.52 * dim) * (1 - exit)).toFixed(3),
        transform: `translateY(${(-exit * 26).toFixed(1)}px)`,
        filter: exit > 0.01 ? `blur(${(exit * 8).toFixed(2)}px)` : 'none',
      });
    });

    if (t < BORN) return;
    fx.save();
    fx.globalCompositeOperation = 'lighter';
    fx.lineCap = 'round';
    const born = tw(t, BORN, 0.5);
    for (const who of ['a', 'b']) {
      const color = who === 'a' ? '217,119,87' : '196,214,226';
      let prev = null;
      for (let k = 0; k <= TRAIL; k++) {
        const tk = t - k / 60;
        if (tk < BORN) break;
        const p = duet(tk)[who];
        if (prev) {
          const f = 1 - k / TRAIL;
          fx.strokeStyle = `rgba(${color},${(0.55 * f * f * born).toFixed(3)})`;
          fx.lineWidth = 0.6 + 3.4 * f;
          fx.beginPath();
          fx.moveTo(prev[0], prev[1]);
          fx.lineTo(p[0], p[1]);
          fx.stroke();
        }
        prev = p;
      }
      const [x, y] = duet(t)[who];
      const glow = who === 'a' ? sprites.claude : sprites.you;
      const core = who === 'a' ? sprites.claudeCore : sprites.youCore;
      const pulse = 1 + 0.08 * Math.sin(t * 5 + (who === 'a' ? 0 : 2));
      fx.globalAlpha = 0.55 * born;
      fx.drawImage(glow, x - 70 * pulse, y - 70 * pulse, 140 * pulse, 140 * pulse);
      fx.globalAlpha = born;
      fx.drawImage(core, x - 12, y - 12, 24, 24);
    }
    fx.restore();
  },
};
