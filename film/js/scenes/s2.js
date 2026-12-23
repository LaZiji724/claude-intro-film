// 01 · 我是谁 —— 圆形光圈打开，像翻开一页纸。
import { css, $, $$, ease, tw, splitChars, revealChars, scramble } from '../core.js';
import { IRIS_OPEN, TRAITS_AT } from '../timeline.js';
import { drawSpark, heroSpark } from '../spark.js';

const OUT = 13.1;
const EN = 'AN AI ASSISTANT, MADE BY ANTHROPIC';
let root, pan, title, sub, en, rule, traits;

export const irisRadius = t => tw(t, IRIS_OPEN.start, IRIS_OPEN.dur, ease.inOutCubic) * 1160;

export default {
  id: 's2',
  from: IRIS_OPEN.start,
  to: 14.1,

  build(el) {
    root = el;
    pan = $('.pan', el);
    title = splitChars($('.s2-title .line', el));
    sub = splitChars($('.s2-sub .line', el));
    en = $('.s2-en', el);
    rule = $('.s2-rule', el);
    traits = $$('.traits li', el).map(li => ({
      li,
      n: $('.n', li),
      cn: splitChars($('.cn .line', li)),
      en: $('.en', li),
      d: $('.d', li),
    }));
  },

  bg(t, u) {
    if (t < IRIS_OPEN.start + IRIS_OPEN.dur) {
      const k = tw(t, IRIS_OPEN.start, IRIS_OPEN.dur, ease.inOutCubic);
      u.shape = 1;
      u.outL = 0;
      u.inL = 1;
      u.p = [960, 540, irisRadius(t)];
      u.edge = [0.9 * (1 - k * 0.4), 10];
    } else {
      u.outL = u.inL = 1;
      u.shape = 0;
    }
    const s = heroSpark(t);
    u.glow = [s.x, s.y, 260, 0.35 * s.alpha];
  },

  render(t, { fx }) {
    const opening = t < IRIS_OPEN.start + IRIS_OPEN.dur;
    css(root, { clipPath: opening ? `circle(${irisRadius(t).toFixed(1)}px at 960px 540px)` : 'none' });
    const out = tw(t, OUT, 0.85, ease.inCubic);
    css(pan, { transform: `translate3d(${(-out * 260).toFixed(1)}px,0,0)`, opacity: (1 - out).toFixed(3) });

    revealChars(title, t, 6.7, { stagger: 0.045, dur: 1.15, blur: 8 });
    revealChars(sub, t, 7.3, { stagger: 0.022, dur: 0.95 });
    en.textContent = scramble(EN, t, 7.7, 0.9, 5);
    css(rule, { transform: `scaleX(${tw(t, 8.15, 1.3, ease.outExpo).toFixed(4)})` });

    traits.forEach((tr, i) => {
      const a = TRAITS_AT[i];
      const k = tw(t, a, 0.7, ease.outExpo);
      css(tr.li, { '--k': tw(t, a - 0.15, 1.0, ease.outExpo).toFixed(4) });
      css(tr.n, { opacity: tw(t, a, 0.35).toFixed(3), transform: `translateY(${((1 - k) * 12).toFixed(2)}px)` });
      revealChars(tr.cn, t, a + 0.04, { stagger: 0.08, dur: 1.0 });
      const k2 = tw(t, a + 0.22, 0.8, ease.outExpo);
      css(tr.en, { opacity: k2.toFixed(3), transform: `translateY(${((1 - k2) * 16).toFixed(2)}px)` });
      const k3 = tw(t, a + 0.36, 0.8, ease.outExpo);
      css(tr.d, { opacity: k3.toFixed(3), transform: `translateY(${((1 - k3) * 16).toFixed(2)}px)` });
    });

    const s = heroSpark(t);
    drawSpark(fx, s.x, s.y, s.R, { rot: s.rot, alpha: s.alpha });
  },
};
