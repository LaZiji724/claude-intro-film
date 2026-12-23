// 02 · 思考 —— 一个问题，被拆成四步；左边是我脑子里的“草稿纸”。
import { css, $, $$, ease, tw, lerp, splitChars, revealChars, scramble, typedCount, spring } from '../core.js';
import { QUESTION, STEPS_AT, DIVE } from '../timeline.js';

const ENTER = 13.75;
const STREAM = [
  [15.0, '› 问题：天空为什么是蓝色的？'],
  [15.75, '› 颜色来自光。先看光从哪里来——'],
  [16.45, '› 阳光是白光，混合了各种波长'],
  [17.85, '› 空气分子比光的波长小得多 → 瑞利散射'],
  [19.25, '› 散射强度 ∝ 1/λ⁴'],
  [19.85, '› 蓝光 450nm 对比红光 700nm：约 5.9 倍'],
  [20.35, '› 等等，紫光更短，为什么不是紫色？'],
  [20.9, '› 阳光里紫光少，人眼对蓝光也更敏感'],
  [21.55, '› 结论：天空呈现蓝色 ✓'],
];
const STEP_TOP = [160, 320, 480, 650];
const DOT = STEP_TOP.map(y => y + 31 - 100); // 每个节点在“脊线”上的位置

let pan, title, sub, stream, q, qText, qCaret, spine, steps = [], card, curveLn, curveArea, curveLen = 0;
let streamKey = '';

export const diveRadius = t => tw(t, DIVE.start, DIVE.dur, ease.inOutQuart) * 2300;

export default {
  id: 's3',
  from: ENTER,
  to: DIVE.start + DIVE.dur,

  build(el) {
    pan = $('.pan', el);
    title = splitChars($('.s3-title .line', el));
    sub = $$('.s3-sub .line', el).map(l => splitChars(l));
    stream = $('.stream-inner', el);
    q = $('.q', el);
    qText = $('.q-text', el);
    qCaret = $('.q .caret', el);
    spine = $('.spine line', el);
    steps = $$('.step', el).map((s, i) => {
      s.style.top = `${STEP_TOP[i]}px`;
      return { el: s, dot: $('.dot', s), n: $('.n', s), st: splitChars($('.st', s)), sd: $('.sd', s) };
    });
    card = document.createElement('div');
    card.className = 'card';
    steps[3].el.prepend(card);
    steps[1].sd.dataset.text = steps[1].sd.textContent;

    // 1/λ⁴ 曲线：380nm → 700nm
    const pts = [];
    for (let k = 0; k <= 64; k++) {
      const lam = 380 + (320 * k) / 64;
      pts.push([(k / 64) * 300, 72 - (380 / lam) ** 4 * 66]);
    }
    const d = pts.map((p, k) => `${k ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    curveLn = $('.curve .ln', el);
    curveArea = $('.curve .area', el);
    curveLn.setAttribute('d', d);
    curveArea.setAttribute('d', `${d}L300,72L0,72Z`);
    curveLen = curveLn.getTotalLength();
    curveLn.style.strokeDasharray = curveLen;
  },

  bg(t, u) {
    u.outL = u.inL = 1;
  },

  render(t) {
    // —— 进场 / 下潜 ——
    const k = tw(t, ENTER, 1.1, ease.outCubic);
    const dive = tw(t, DIVE.start, DIVE.dur, ease.inOutQuart);
    const r = diveRadius(t);
    css(pan, {
      transform: `translate3d(${((1 - k) * 260).toFixed(1)}px,0,0) scale(${(1 + dive * 0.22).toFixed(4)})`,
      transformOrigin: `${DIVE.x}px ${DIVE.y}px`,
      opacity: k.toFixed(3),
      maskImage: r > 0 ? `radial-gradient(circle at ${DIVE.x}px ${DIVE.y}px, transparent ${r.toFixed(1)}px, #000 ${(r + 1).toFixed(1)}px)` : 'none',
    });

    revealChars(title, t, 14.15, { stagger: 0.06, dur: 1.1, blur: 8 });
    sub.forEach((line, i) => revealChars(line, t, 14.5 + i * 0.16, { stagger: 0.024, dur: 0.9 }));

    // —— 左侧的思考草稿：一行行快速流出 ——
    let html = '';
    STREAM.forEach(([at, text], i) => {
      const n = Math.floor((t - at) * 46);
      if (n <= 0) return;
      const shown = [...text].slice(0, n).join('');
      const current = i === STREAM.length - 1 || t < STREAM[i + 1][0];
      const cls = current ? 'cur' : '';
      html += `<div class="${cls}">${shown.replace('✓', '<span class="ok">✓</span>')}</div>`;
    });
    if (html !== streamKey) {
      stream.innerHTML = html;
      streamKey = html;
    }

    // —— 问题胶囊 ——
    const qk = tw(t, 14.75, 0.9, ease.outExpo);
    css(q, { opacity: qk.toFixed(3), transform: `translateY(${((1 - qk) * 24).toFixed(2)}px) scale(${(0.97 + qk * 0.03).toFixed(4)})` });
    qText.textContent = QUESTION.chars.slice(0, typedCount(QUESTION, t)).join('');
    const typing = t < QUESTION.end + 0.3;
    css(qCaret, { opacity: t > 14.9 && t < 16.4 && (typing || t % 1 < 0.5) ? '1' : '0' });

    // —— 推理脊线与四个步骤 ——
    let len = 0;
    DOT.forEach((y, i) => {
      len += tw(t, STEPS_AT[i] - 0.45, 0.45, ease.inOutCubic) * (y - (i ? DOT[i - 1] : 0));
    });
    css(spine, { strokeDashoffset: (700 - len).toFixed(1) });

    steps.forEach((s, i) => {
      const a = STEPS_AT[i];
      const pop = spring(t - a, 2.4, 0.45);
      const done = i < 3 ? tw(t, STEPS_AT[i + 1] - 0.3, 0.3) : tw(t, a, 0.4);
      const pulse = i === 3 ? 1 + 0.7 * tw(t, DIVE.start - 0.55, 0.55, ease.inOutCubic) : 1;
      css(s.dot, {
        transform: `scale(${(Math.max(0, pop) * pulse).toFixed(4)})`,
        background: i === 3 ? (done > 0 ? 'var(--clay)' : 'var(--ivory)') : done > 0.5 ? 'var(--ink)' : 'var(--ivory)',
        borderColor: i === 3 && done > 0 ? 'var(--clay)' : 'var(--ink)',
      });
      css(s.n, { opacity: tw(t, a, 0.4).toFixed(3) });
      revealChars(s.st, t, a + 0.05, { stagger: 0.035, dur: 0.9 });
      const dk = tw(t, a + 0.35, 0.8, ease.outExpo);
      css(s.sd, { opacity: dk.toFixed(3), transform: `translateY(${((1 - dk) * 10).toFixed(2)}px)` });
    });

    // 各步骤里的小细节
    const spec = $('.spectrum', steps[0].sd);
    css(spec, { transform: `scaleX(${tw(t, STEPS_AT[0] + 0.4, 1.0, ease.outExpo).toFixed(4)})` });
    steps[1].sd.textContent = scramble(steps[1].sd.dataset.text, t, STEPS_AT[1] + 0.35, 0.8, 4);
    const ck = tw(t, STEPS_AT[2] + 0.45, 1.1, ease.inOutCubic);
    css(curveLn, { strokeDashoffset: ((1 - ck) * curveLen).toFixed(1) });
    css(curveArea, { opacity: (0.22 * tw(t, STEPS_AT[2] + 0.9, 0.8)).toFixed(3) });

    const lit = tw(t, STEPS_AT[3] + 0.1, 0.75, ease.outExpo);
    css(card, { clipPath: `inset(0 ${((1 - lit) * 100).toFixed(2)}% 0 0 round 22px)` });
    steps[3].el.classList.toggle('lit', lit > 0.35);
  },
};
