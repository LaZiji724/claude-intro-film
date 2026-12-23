// 影片的地基：每个画面都只由时间 t 决定 —— 同一个 t，永远画出同一帧。
export const W = 1920;
export const H = 1080;
export const FPS = 60;
export const DURATION = 60;

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const range = (t, a, b) => clamp((t - a) / (b - a));

export const ease = {
  linear: x => x,
  inQuad: x => x * x,
  outQuad: x => 1 - (1 - x) * (1 - x),
  inOutQuad: x => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2),
  inCubic: x => x * x * x,
  outCubic: x => 1 - (1 - x) ** 3,
  inOutCubic: x => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  outQuart: x => 1 - (1 - x) ** 4,
  inOutQuart: x => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2),
  outQuint: x => 1 - (1 - x) ** 5,
  inOutQuint: x => (x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2),
  inExpo: x => (x === 0 ? 0 : 2 ** (10 * x - 10)),
  outExpo: x => (x === 1 ? 1 : 1 - 2 ** (-10 * x)),
  inOutExpo: x => (x === 0 ? 0 : x === 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2),
  outSine: x => Math.sin((x * Math.PI) / 2),
  inOutSine: x => -(Math.cos(Math.PI * x) - 1) / 2,
  outBack: x => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2,
};

// 缓动进度：t 在 [start, start + dur] 之间时从 0 走到 1
export const tw = (t, start, dur, fn = ease.outCubic) => fn(clamp((t - start) / dur));

// 进场 + 出场合成的可见度
export const inOut = (t, a, da, b, db, fin = ease.outCubic, fout = ease.inCubic) =>
  Math.min(tw(t, a, da, fin), 1 - tw(t, b, db, fout));

// 阻尼弹簧的解析解：不需要逐帧模拟，任意时刻都能直接求值
export function spring(tau, freq = 1.6, damping = 0.5) {
  if (tau <= 0) return 0;
  const w = 2 * Math.PI * freq;
  const z = damping;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * tau) * (Math.cos(wd * tau) + ((z * w) / wd) * Math.sin(wd * tau));
}

// 可复现的伪随机数
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = n => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// 一维平滑噪声，返回 [-1, 1]
export function noise1(x) {
  const i = Math.floor(x);
  const f = x - i;
  return lerp(hash(i), hash(i + 1), f * f * (3 - 2 * f)) * 2 - 1;
}

export const mix = (c1, c2, k) => c1.map((v, i) => v + (c2[i] - v) * k);
export const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export const COLORS = {
  ink: [20, 20, 19],
  ink0: [14, 13, 12],
  ivory: [244, 241, 234],
  clay: [217, 119, 87],
  clayLight: [240, 180, 155],
  clayDeep: [184, 85, 58],
  mist: [196, 214, 226],
};

// 只在值变化时才写 DOM 样式
export function css(node, props) {
  const cache = node.__css || (node.__css = {});
  for (const k in props) {
    const v = props[k];
    if (cache[k] !== v) {
      cache[k] = v;
      if (k.startsWith('--')) node.style.setProperty(k, v);
      else node.style[k] = v;
    }
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// 把文字拆成逐字的 <span class="ch">，保留里面的 <i>、<b> 等标签
export function splitChars(root) {
  const spans = [];
  const walk = node => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const ch of child.textContent) {
          const s = document.createElement('span');
          s.className = '，、；：'.includes(ch) ? 'ch pp' : 'ch';
          s.textContent = ch;
          frag.appendChild(s);
          spans.push(s);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child);
      }
    }
  };
  walk(root);
  return spans;
}

// 逐字进场 / 出场：字从遮罩下方升起，带一点模糊
export function revealChars(spans, t, start, o = {}) {
  const {
    stagger = 0.035, dur = 0.9, fn = ease.outExpo, y = 105, blur = 0, fade = true,
    out = Infinity, outDur = 0.55, outStagger = 0.015, outY = -105,
  } = o;
  const n = spans.length;
  spans.forEach((s, i) => {
    const p = tw(t, start + i * stagger, dur, fn);
    const q = tw(t, out + i * outStagger, outDur, ease.inCubic);
    const ty = (1 - p) * y + q * outY;
    const b = blur ? (1 - p) * blur + q * blur : 0;
    css(s, {
      transform: `translate3d(0,${ty.toFixed(2)}%,0)`,
      opacity: fade ? Math.min(p * 1.4, 1 - q).toFixed(3) : '1',
      filter: b > 0.05 ? `blur(${b.toFixed(2)}px)` : 'none',
    });
  });
  return n;
}

// 解码式文字：随机字符逐渐“锁定”成目标文字
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=<>/\\';
export function scramble(text, t, start, dur, seed = 1) {
  const p = clamp((t - start) / dur);
  if (p <= 0) return '';
  if (p >= 1) return text;
  const frame = Math.floor(t * 30);
  const n = text.length;
  let out = '';
  for (let i = 0; i < n; i++) {
    const appear = (i / n) * 0.6;
    if (p < appear) break;
    const locked = p >= appear + 0.4 || text[i] === ' ';
    out += locked ? text[i] : GLYPHS[Math.floor(hash(seed * 31 + i * 7 + frame) * GLYPHS.length)];
  }
  return out;
}

// 打字时间表：模拟人手的不均匀节奏（确定性）
export function typing(text, start, cps, seed = 1) {
  const r = rng(seed);
  const chars = [...text];
  const times = [];
  let t = start;
  for (let i = 0; i < chars.length; i++) {
    times.push(t);
    const ch = chars[i];
    let gap = (1 / cps) * (0.55 + r() * 0.9);
    if (ch === ',' || ch === '，' || ch === ' ') gap *= 1.6;
    t += gap;
  }
  return { chars, times, end: t };
}

export const typedCount = (sched, t) => {
  let n = 0;
  while (n < sched.times.length && sched.times[n] <= t) n++;
  return n;
};

// 2D 画布：内部分辨率跟随设备像素比
export function makeCanvas(node, dpr = window.devicePixelRatio || 1) {
  node.width = Math.round(W * dpr);
  node.height = Math.round(H * dpr);
  const ctx = node.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}
