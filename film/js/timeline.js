// 全片时间轴：画面和配乐共用同一份时间表，所以声音和动作永远对得上。
import { typing, rng } from './core.js';

export const BPM = 120;
export const BEAT = 60 / BPM;

export const SCENES = [
  { id: 's1', start: 0, end: 6, label: '00 — HELLO, WORLD' },
  { id: 's2', start: 6, end: 14, label: '01 — 我是谁 · WHO' },
  { id: 's3', start: 14, end: 24, label: '02 — 思考 · THINK' },
  { id: 's4', start: 24, end: 36, label: '03 — 代码 · CODE' },
  { id: 's5', start: 36, end: 46, label: '04 — 能力 · SKILLS' },
  { id: 's6', start: 46, end: 54, label: '05 — 相处 · VALUES' },
  { id: 's7', start: 54, end: 60, label: '06 — 你好 · HELLO' },
];

// —— 第一幕：Hello, World ——
export const HELLO = typing('Hello, World.', 1.15, 11, 3);
export const DISSOLVE = 2.75; // 文字开始化作粒子
export const LOCK = 4.0; // 粒子汇聚成星火（正好落在第 3 小节的重拍）

// —— 第二幕：我是谁 ——
export const IRIS_OPEN = { start: 6.0, dur: 0.95 };
export const TRAITS_AT = [9.0, 9.5, 10.0, 10.5];

// —— 第三幕：思考 ——
export const QUESTION = typing('为什么天空是蓝色的？', 15.0, 15, 11);
export const STEPS_AT = [16.3, 17.7, 19.1, 20.7];
export const DIVE = { start: 23.1, dur: 0.9, x: 1002, y: 821 }; // 结论节点放大，带我们进入下一幕

// —— 第四幕：代码 ——
export const CODE = `// spark.js — 画一颗会呼吸的星火
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const RAYS = 12;

function draw(t) {
  ctx.clearRect(0, 0, 640, 480);
  for (let i = 0; i < RAYS; i++) {
    const angle = (i / RAYS) * Math.PI * 2;
    const len = 150 + 30 * Math.sin(t / 400 + i);
    ray(ctx, angle, len, '#D97757');
  }
  glow(ctx, { radius: 200, color: '#F0B49B' });
  requestAnimationFrame(draw);
}

requestAnimationFrame(draw);`;

// 代码像大模型输出 token 一样一小段一小段地流出来
export const CODE_STREAM = (() => {
  const tokens = CODE.match(/\s+|[A-Za-z_$][\w$]*|\d+|[^\s\w]/g);
  const r = rng(42);
  const chunks = [];
  let i = 0;
  while (i < tokens.length) {
    const n = 1 + Math.floor(r() * 3);
    chunks.push(tokens.slice(i, i + n).join(''));
    i += n;
  }
  const start = 25.0;
  const end = 28.8;
  const weights = chunks.map(c => c.length + (c.includes('\n') ? 6 : 1.5) * (0.6 + r() * 0.8));
  const total = weights.reduce((a, b) => a + b, 0);
  let t = start;
  let chars = 0;
  const events = chunks.map((c, k) => {
    const e = { t, chars: (chars += c.length) };
    t += (weights[k] / total) * (end - start);
    return e;
  });
  return { events, start, end };
})();

export const COMMAND = typing('把它封装成组件，补上测试，然后提交', 29.25, 14, 5);
export const TERM_LINES_AT = [30.75, 31.1, 31.45, 31.8, 32.15, 32.5];
export const META_AT = 32.75;

// —— 第五幕：能力 ——
export const WIPE = { start: 35.75, dur: 0.75 };
export const BENTO_AT = 39.3;
export const TILE_DELAY = [0, 0.1, 0.2, 0.1, 0.2, 0.3];

// —— 第六幕：相处 ——
export const IRIS_CLOSE = { start: 45.35, dur: 0.75 };
export const LINES_AT = [46.7, 48.3, 49.9, 51.5];
export const MERGE = 53.2;

// —— 终幕 ——
export const FINALE = 54.0;
export const END_FADE = 59.05;
