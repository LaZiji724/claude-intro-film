// 星火：12 道长短错落、根部略粗的光芒 —— 我在片中的“签名”。
import { rng, lerp, tw, ease, spring } from './core.js';
import { LOCK, IRIS_OPEN } from './timeline.js';

const JITTER = [0, 0.035, -0.02, 0.025, -0.03, 0.015, 0.005, -0.025, 0.03, -0.01, 0.02, -0.035];
const LENGTH = [1, 0.76, 0.93, 0.72, 0.98, 0.8, 0.9, 0.74, 1, 0.82, 0.95, 0.7];
export const RAYS = LENGTH.map((len, i) => ({ a: (i / 12) * Math.PI * 2 - Math.PI / 2 + JITTER[i], len }));
const W0 = 0.1; // 根部半宽（相对半径）
const W1 = 0.064; // 尖端半宽

function rayPath(ctx, a, len, R) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const w0 = R * W0;
  const w1 = R * W1;
  const P = (x, y) => [x * c - y * s, x * s + y * c];
  ctx.moveTo(...P(0, -w0));
  ctx.lineTo(...P(len, -w1));
  ctx.arc(...P(len, 0), w1, a - Math.PI / 2, a + Math.PI / 2);
  ctx.lineTo(...P(0, w0));
  ctx.arc(0, 0, w0, a + Math.PI / 2, a + Math.PI * 1.5);
  ctx.closePath();
}

// grow 可以是数字，也可以是 i => 进度，用来让光芒一道道长出来
export function drawSpark(ctx, x, y, R, { rot = 0, grow = 1, color = '#D97757', alpha = 1 } = {}) {
  if (R <= 0.5 || alpha <= 0.002) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  RAYS.forEach((ray, i) => {
    const g = typeof grow === 'function' ? grow(i) : grow;
    if (g <= 0.001) return;
    rayPath(ctx, ray.a, Math.max(R * ray.len * g, R * W1 * 1.05), R);
  });
  ctx.fill();
  ctx.restore();
}

// 同一颗星火的 SVG 版本，用作文字间的小符号
export function sparkSVG(color = '#D97757') {
  const rays = RAYS.map(r => {
    const deg = (r.a * 180) / Math.PI + 90;
    return `<rect x="-0.1" y="-${r.len.toFixed(3)}" width="0.2" height="${r.len.toFixed(3)}" rx="0.1" transform="rotate(${deg.toFixed(2)})"/>`;
  }).join('');
  return `<svg class="sp" viewBox="-1.05 -1.05 2.1 2.1" fill="${color}">${rays}</svg>`;
}

// 在星火内部均匀取点，作为粒子的目的地
export function sparkPoints(n, R, seed = 1) {
  const r = rng(seed);
  const total = RAYS.reduce((s, x) => s + x.len, 0);
  const pts = [];
  for (let k = 0; k < n; k++) {
    let pick = r() * total;
    let i = 0;
    while (i < 11 && pick > RAYS[i].len) pick -= RAYS[i++].len;
    const ray = RAYS[i];
    const u = r();
    const along = u * R * ray.len;
    const across = (r() * 2 - 1) * lerp(R * W0, R * W1, u) * 0.92;
    const c = Math.cos(ray.a);
    const s = Math.sin(ray.a);
    pts.push([along * c - across * s, along * s + across * c, i, u]);
  }
  return pts;
}

// 柔光点精灵：预先画好，逐帧只需 drawImage
export function dotSprite(rgb, size = 32) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, `rgba(${rgb},1)`);
  grd.addColorStop(0.3, `rgba(${rgb},.6)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  return c;
}

export function spriteRamp(from, to, steps = 8) {
  return Array.from({ length: steps }, (_, i) => {
    const k = i / (steps - 1);
    return dotSprite(from.map((v, j) => Math.round(v + (to[j] - v) * k)).join(','));
  });
}

// 开场那颗星火的位置：在中心诞生，随后飞到标题旁成为标志
export function heroSpark(t) {
  const tau = t - LOCK;
  const wobble = tau > 0 ? 1 + 0.22 * Math.exp(-tau * 5) * Math.cos(tau * 13) : 1;
  const m = tw(t, IRIS_OPEN.start + 0.1, 1.15, ease.inOutCubic);
  const out = tw(t, 13.1, 0.8, ease.inCubic);
  return {
    x: lerp(960, 206, m) - out * 260,
    y: lerp(540, 238, m),
    R: lerp(132, 42, m) * wobble,
    rot: 0.2 * Math.max(0, tau) + spring(tau, 0.9, 0.6) * 0.35,
    alpha: 1 - out,
  };
}
