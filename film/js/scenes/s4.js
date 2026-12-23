// 03 · 代码 —— 代码一段段流出来，右边的画布同步长出星火；最后揭晓：这支片子本身就是代码。
import { css, $, $$, ease, tw, clamp, splitChars, revealChars, typedCount } from '../core.js';
import { CODE, CODE_STREAM, COMMAND, TERM_LINES_AT, META_AT, DIVE, WIPE } from '../timeline.js';
import { drawSpark } from '../spark.js';
import { diveRadius } from './s3.js';

const KW = new Set(['const', 'let', 'function', 'for', 'return', 'new', 'if', 'else']);
const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
const TERM = [
  ['阅读项目结构', '12 个文件'],
  ['新建 src/Spark.tsx', '+64'],
  ['编写 tests/Spark.test.tsx', '+38'],
  ['运行测试', '8 passed'],
  ['git commit -m "feat: Spark 组件"', ''],
];

let head, title, sub, wins, editor, gutter, src, curline, preview, pctx, live, term, tout;
let meta, wall, m1, m2, stats;
let tokens = [];
let codeKey = -1;
let termKey = '';
let marks = {};

function tokenize(code) {
  const re = /(\/\/[^\n]*)|('(?:[^'\\\n]|\\.)*')|(\d+(?:\.\d+)?)|([A-Za-z_$][\w$]*)|(\n)|([ \t]+)|([^\s\w])/g;
  const out = [];
  let m;
  while ((m = re.exec(code))) {
    const [s, c, str, num, id, , , p] = m;
    let cls = '';
    if (c) cls = 'c';
    else if (str) cls = 's';
    else if (num) cls = 'n';
    else if (id) cls = KW.has(id) ? 'k' : /^\s*\(/.test(code.slice(re.lastIndex)) ? 'f' : '';
    else if (p) cls = 'p';
    out.push({ text: s, cls });
  }
  return out;
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function highlight(n) {
  let html = '';
  let used = 0;
  for (const tk of tokens) {
    if (used >= n) break;
    const part = tk.text.slice(0, n - used);
    used += part.length;
    html += tk.cls ? `<span class="${tk.cls}">${esc(part)}</span>` : esc(part);
  }
  return html;
}

const charsAt = t => {
  let n = 0;
  for (const e of CODE_STREAM.events) if (e.t <= t) n = e.chars;
  return n;
};
const timeAt = chars => (CODE_STREAM.events.find(e => e.chars >= chars) || { t: CODE_STREAM.end }).t;

function drawPreview(t) {
  const g = pctx;
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.clearRect(0, 0, 650, 426);
  g.fillStyle = 'rgba(244,241,234,.07)';
  for (let x = 13; x < 650; x += 26) for (let y = 13; y < 426; y += 26) g.fillRect(x, y, 1.2, 1.2);
  const cx = 325;
  const cy = 213;
  const ring = tw(t, marks.rays, 0.5, ease.outCubic);
  const grown = clamp((t - marks.ray) / 0.75) * 12;
  const breath = tw(t, marks.sin, 0.6);
  const glow = tw(t, marks.glow, 0.9, ease.outCubic);
  const isLive = t >= marks.live;
  const spin = isLive ? (t - marks.live) * 0.6 : 0;
  if (ring > 0 && grown < 12) {
    g.fillStyle = `rgba(244,241,234,${(0.4 * ring).toFixed(3)})`;
    for (let i = 0; i < 12; i++) {
      if (i < grown) continue;
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      g.beginPath();
      g.arc(cx + Math.cos(a) * 120 * ring, cy + Math.sin(a) * 120 * ring, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (glow > 0) {
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, 210);
    grd.addColorStop(0, `rgba(240,180,155,${(0.42 * glow).toFixed(3)})`);
    grd.addColorStop(1, 'rgba(240,180,155,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 650, 426);
  }
  if (grown > 0) {
    drawSpark(g, cx, cy, 128, {
      rot: spin,
      grow: i => clamp(grown - i) * (1 + 0.13 * breath * Math.sin(t * 3 + i * 1.7)),
    });
  }
  g.font = '500 11px "SF Mono"';
  g.fillStyle = 'rgba(244,241,234,.32)';
  g.fillText('canvas · 640 × 480', 18, 408);
  if (isLive) {
    g.textAlign = 'right';
    g.fillText(`60 fps · rays ${12}`, 632, 408);
    g.textAlign = 'left';
  }
}

function termHTML(t) {
  const n = typedCount(COMMAND, t);
  const typing = t < COMMAND.end + 0.2;
  const cursor = t >= COMMAND.times[0] - 0.3 && t < TERM_LINES_AT[0] && (typing || t % 1 < 0.5);
  let html = '<div class="t-h"><span class="acc">✳</span> Claude Code<span class="dim">  ~/spark</span></div><div class="t-sep"></div>';
  html += `<div class="t-cmd"><span class="acc">›</span> ${COMMAND.chars.slice(0, n).join('')}${cursor ? '<span class="cur"></span>' : ''}</div>`;
  TERM.forEach(([text, metaText], i) => {
    const at = TERM_LINES_AT[i];
    if (t < at) return;
    const busy = t < at + 0.3;
    const icon = busy ? `<span class="dim">${SPIN[Math.floor(t * 14) % SPIN.length]}</span>` : '<span class="acc">⏺</span>';
    const mt = busy ? '' : i === 3 ? `<span class="okc">${metaText} ✓</span>` : `<span class="dim">${metaText}</span>`;
    html += `<div class="t-ln">${icon}<span class="${busy ? 'dim' : ''}">${esc(text)}</span><span class="t-mt">${mt}</span></div>`;
  });
  if (t >= TERM_LINES_AT[5]) html += '<div class="t-ln t-done"><span class="okc">✓</span><span>完成 · 用时 41 秒</span></div>';
  return html;
}

export default {
  id: 's4',
  from: DIVE.start,
  to: WIPE.start + WIPE.dur,

  async build(el) {
    head = $('.s4-head', el);
    title = splitChars($('.s4-title .line', el));
    sub = splitChars($('.s4-sub .line', el));
    wins = $$('.win', el);
    [editor, preview, term] = wins;
    gutter = $('.gutter', el);
    src = $('.src', el);
    curline = document.createElement('div');
    curline.className = 'curline';
    $('.code', el).prepend(curline);
    pctx = $('.pv', el).getContext('2d');
    live = $('.live', el);
    tout = $('.tout', el);
    tokens = tokenize(CODE);
    marks = {
      rays: timeAt(CODE.indexOf('RAYS = 12') + 9),
      ray: timeAt(CODE.indexOf('\n', CODE.indexOf('ray(ctx, angle'))),
      sin: timeAt(CODE.indexOf('Math.sin') + 8),
      glow: timeAt(CODE.indexOf('\n', CODE.indexOf('glow(ctx'))),
      live: timeAt(CODE.length),
    };

    meta = $('.meta', el);
    wall = $('.srcwall', el);
    const box = document.createElement('div');
    box.className = 'wallbox';
    wall.replaceWith(box);
    box.appendChild(wall);
    // 背景里滚动的，就是这支短片真正的源代码
    const files = ['js/main.js', 'js/core.js', 'js/timeline.js', 'js/bg.js', 'js/spark.js', 'js/scenes/s1.js', 'js/scenes/s2.js',
      'js/scenes/s3.js', 'js/scenes/s4.js', 'js/scenes/s5.js', 'js/scenes/s6.js', 'js/scenes/s7.js', 'js/audio.js'];
    const texts = await Promise.all(files.map(f => fetch(f).then(r => (r.ok ? r.text() : '')).catch(() => '')));
    wall.textContent = texts.join('\n\n');
    m1 = splitChars($('.m1 .line', el));
    m2 = splitChars($('.m2 .line', el));
    stats = $$('.stats > div', el).map(d => ({ el: d, b: $('b', d), to: Number($('b', d).dataset.to), suffix: $('b', d).dataset.suffix || '' }));
  },

  bg(t, u) {
    if (t < DIVE.start + DIVE.dur) {
      u.shape = 1;
      u.outL = 1;
      u.inL = 0;
      u.p = [DIVE.x, DIVE.y, diveRadius(t)];
      u.edge = [0.95, 16];
    } else {
      u.outL = u.inL = 0;
      u.shape = 0;
    }
    u.aurora = 0.3;
    u.glow = [1435, 335, 330, 0.3 * tw(t, marks.glow, 0.9) * (1 - tw(t, META_AT, 0.6))];
  },

  render(t, { fx }) {
    const r = diveRadius(t);
    const wipe = WIPE.start <= t ? 1080 * (1 - tw(t, WIPE.start, WIPE.dur, ease.inOutCubic)) : null;
    const root = head.parentElement;
    css(root, {
      clipPath: t < DIVE.start + DIVE.dur ? `circle(${r.toFixed(1)}px at ${DIVE.x}px ${DIVE.y}px)` : 'none',
      maskImage: wipe !== null ? `linear-gradient(to bottom, #000 0, #000 ${wipe.toFixed(1)}px, transparent ${(wipe + 1).toFixed(1)}px)` : 'none',
    });

    // —— 标题与窗口 ——
    const recede = tw(t, META_AT, 0.75, ease.inOutCubic);
    const recedeStyle = k => ({
      opacity: (k * (1 - recede)).toFixed(3),
      filter: recede > 0.01 ? `blur(${(recede * 8).toFixed(2)}px)` : 'none',
    });
    revealChars(title, t, 23.85, { stagger: 0.06, dur: 1.0, blur: 8 });
    revealChars(sub, t, 24.2, { stagger: 0.022, dur: 0.9 });
    css(head, { ...recedeStyle(1), transform: `translateY(${(-recede * 30).toFixed(1)}px)` });
    [24.35, 24.55, 28.95].forEach((at, i) => {
      const k = tw(t, at, 1.1, ease.outExpo);
      css(wins[i], {
        ...recedeStyle(k),
        transform: `perspective(1800px) translateY(${((1 - k) * 46 - recede * 30).toFixed(1)}px) rotateX(${((1 - k) * 12).toFixed(2)}deg) scale(${(1 - recede * 0.06).toFixed(4)})`,
      });
    });

    // —— 编辑器：代码按 token 流出 ——
    const n = charsAt(t);
    if (n !== codeKey) {
      codeKey = n;
      const shown = CODE.slice(0, n);
      const line = (shown.match(/\n/g) || []).length;
      src.innerHTML = `${highlight(n)}<span class="cur"></span>`;
      gutter.textContent = Array.from({ length: line + 1 }, (_, i) => i + 1).join('\n');
      css(curline, { transform: `translateY(${line * 31}px)` });
    }
    const streaming = t < CODE_STREAM.end + 0.2;
    css($('.cur', src), { opacity: t > 24.8 && (streaming || t % 1 < 0.5) ? '1' : '0' });

    drawPreview(t);
    css(live, { opacity: t >= marks.live ? (t % 1 < 0.6 ? '1' : '0.35') : '0' });

    const th = termHTML(t);
    if (th !== termKey) {
      tout.innerHTML = th;
      termKey = th;
    }

    // —— 揭晓：这支片子本身 ——
    const wk = tw(t, META_AT + 0.1, 0.9);
    css(wall.parentElement, { opacity: wk.toFixed(3) });
    css(wall, { transform: `translate3d(0,${(-Math.max(0, t - META_AT) * 620).toFixed(1)}px,0)` });
    revealChars(m1, t, META_AT + 0.25, { stagger: 0.03, dur: 0.9 });
    revealChars(m2, t, META_AT + 0.95, { stagger: 0.05, dur: 1.0, blur: 10 });
    stats.forEach((s, i) => {
      const at = META_AT + 1.45 + i * 0.12;
      const k = tw(t, at, 0.8, ease.outExpo);
      css(s.el, { opacity: k.toFixed(3), transform: `translateY(${((1 - k) * 20).toFixed(1)}px)` });
      const v = Math.round(s.to * tw(t, at, 0.9, ease.outExpo));
      s.b.textContent = v.toLocaleString('en-US') + s.suffix;
    });
    css(meta, { transform: `translateY(${(wipe !== null ? -(1080 - wipe) * 0.08 : 0).toFixed(1)}px)` });
  },
};
