// 04 · 能力 —— 先是滚动的各国“你好”，再拼出一面能力便当盒。
import { css, $, $$, ease, tw, lerp, clamp, rng, spring, splitChars, revealChars } from '../core.js';
import { WIPE, BENTO_AT, TILE_DELAY, IRIS_CLOSE } from '../timeline.js';
import { sparkSVG } from '../spark.js';

const HELLOS = [
  ['你好', 'zh'], ['Hello', 'en'], ['Bonjour', 'fr'], ['こんにちは', 'ja'], ['안녕하세요', 'ko'], ['Hola', 'es'],
  ['Ciao', 'it'], ['Olá', 'pt'], ['Hallo', 'de'], ['Привет', 'ru'], ['مرحبا', 'ar'], ['שלום', 'he'],
  ['नमस्ते', 'hi'], ['สวัสดี', 'th'], ['Γειά σου', 'el'], ['Merhaba', 'tr'], ['Xin chào', 'vi'], ['Jambo', 'sw'],
  ['Hej', 'sv'], ['Cześć', 'pl'], ['Halo', 'id'], ['Kia ora', 'mi'], ['Aloha', 'haw'], ['Salam', 'fa'],
];
const ROWS = 5;
const SPEED = [70, 95, 60, 110, 80];
const POEM = ['一扇门半掩着，', '光从缝隙里漏出来——', '我们推开它。'];
const PROMPT = '› 写一首关于好奇心的短诗';
const CAPTION = '“日落时分，群山环抱着一片安静的湖。”';
const BARS = [0.3, 0.4, 0.36, 0.5, 0.45, 0.58, 0.54, 0.66, 0.6, 0.74, 0.82, 1];
const TOOLS = [['搜索', 58, 52], ['终端', 287, 52], ['浏览器', 58, 182], ['文件', 287, 182]];

let root, marquee, rows = [], head, hTitle, hSub, bento, bTitle, tiles = [];
let poemEls, promptEl, kpi, bars, scanEl, boxes, caption, morph, codes, arc, vec, tip, eq, pulses;

export const wipeY = t => 1080 * (1 - tw(t, WIPE.start, WIPE.dur, ease.inOutCubic));
export const closeRadius = t => (1 - tw(t, IRIS_CLOSE.start, IRIS_CLOSE.dur, ease.inOutCubic)) * 1160;

function buildMarquee() {
  const r = rng(5);
  const sp = sparkSVG();
  for (let i = 0; i < ROWS; i++) {
    const row = document.createElement('div');
    row.className = 'row';
    const words = [];
    for (let j = 0; j < 12; j++) words.push(HELLOS[(i * 7 + j * 5) % HELLOS.length]);
    if (i === 2) words[4] = ['你好', 'zh'];
    row.innerHTML = [...words, ...words].map(([w, lang], j) => {
      const cls = w === '你好' ? 'hl' : (i + j + (r() < 0.25 ? 1 : 0)) % 2 ? 'o' : '';
      return `<span class="w ${cls}" lang="${lang}" dir="auto">${w}</span>${sp}`;
    }).join('');
    marquee.appendChild(row);
    rows.push(row);
  }
}

function buildAgentGraph(svg) {
  const C = [172, 117];
  let html = '';
  for (const [, x, y] of TOOLS) html += `<line class="edge" x1="${C[0]}" y1="${C[1]}" x2="${x}" y2="${y}"/>`;
  for (const [name, x, y] of TOOLS) {
    html += `<rect class="node" x="${x - 46}" y="${y - 19}" width="92" height="38" rx="19"/><text x="${x}" y="${y + 5}">${name}</text>`;
  }
  html += `<circle class="hub" cx="${C[0]}" cy="${C[1]}" r="34" fill="#FFF8F2"/>`;
  html += `<g fill="#D97757" transform="translate(${C[0]} ${C[1]}) scale(22)">${sparkSVG().replace(/<\/?svg[^>]*>/g, '')}</g>`;
  html += TOOLS.map(() => '<circle class="pulse" r="3.5"/>').join('');
  svg.innerHTML = html;
  return { C, dots: [...svg.querySelectorAll('.pulse')], edges: [...svg.querySelectorAll('.edge')], nodes: [...svg.querySelectorAll('.node, text')] };
}

const typeIn = (text, t, at, cps) => [...text].slice(0, Math.max(0, Math.floor((t - at) * cps))).join('');

export default {
  id: 's5',
  from: WIPE.start,
  to: IRIS_CLOSE.start + IRIS_CLOSE.dur,

  build(el) {
    root = el;
    marquee = $('.marquee', el);
    buildMarquee();
    head = $('.s5-head', el);
    hTitle = splitChars($('.s5-title .line', el));
    hSub = splitChars($('.s5-sub .line', el));
    bento = $('.bento', el);
    bTitle = splitChars($('.b-title .line', el));
    tiles = $$('.tile', el);
    poemEls = $$('.poem p', el);
    promptEl = $('.prompt', el);
    kpi = $('.kpi b', el);
    const barBox = $('.bars', el);
    barBox.innerHTML = BARS.map((_, i) => `<i class="${i === BARS.length - 1 ? 'top' : ''}"></i>`).join('');
    bars = [...barBox.children];
    bars.forEach((b, i) => { b.style.height = `${BARS[i] * 100}%`; });
    scanEl = $('.scan', el);
    boxes = $$('.box', el);
    caption = $('.caption', el);
    morph = $$('.morph span', el);
    codes = $$('.codes span', el);
    arc = $('.arc', el);
    vec = $('.vec', el);
    tip = $('.tip', el);
    eq = $('.eq', el);
    pulses = buildAgentGraph($('.graph', el));
  },

  bg(t, u) {
    if (t < WIPE.start + WIPE.dur) {
      u.shape = 2;
      u.outL = 0;
      u.inL = 1;
      u.p = [wipeY(t), 0, 0];
      u.edge = [1, 34];
      u.edgeK = 5;
    } else {
      u.outL = u.inL = 1;
      u.shape = 0;
    }
  },

  render(t) {
    const wiping = t < WIPE.start + WIPE.dur;
    const closing = t >= IRIS_CLOSE.start;
    css(root, {
      clipPath: wiping ? `inset(${wipeY(t).toFixed(1)}px 0 0 0)` : closing ? `circle(${closeRadius(t).toFixed(1)}px at 960px 540px)` : 'none',
    });

    // —— 滚动的“你好” ——
    css(marquee, { display: t >= BENTO_AT + 0.2 ? 'none' : 'block' });
    rows.forEach((row, i) => {
      const dir = i % 2 ? 1 : -1;
      const enter = tw(t, WIPE.start + 0.1 + i * 0.05, 1.2, ease.outExpo);
      const x = (dir > 0 ? -2000 : -600) + dir * (t - WIPE.start) * SPEED[i] - dir * (1 - enter) * 500;
      const lift = tw(t, BENTO_AT - 0.62 + i * 0.05, 0.5, ease.inCubic);
      css(row, {
        transform: `translate3d(${x.toFixed(1)}px,${(-lift * 160).toFixed(1)}px,0)`,
        opacity: (enter * (1 - lift)).toFixed(3),
      });
    });
    const hOut = BENTO_AT - 0.45;
    revealChars(hTitle, t, 36.5, { stagger: 0.05, dur: 1.0, blur: 8, out: hOut, outStagger: 0.012 });
    revealChars(hSub, t, 36.9, { stagger: 0.02, dur: 0.9, out: hOut + 0.05, outStagger: 0.008 });
    css(head, { opacity: (1 - tw(t, hOut, 0.6)).toFixed(3) });

    // —— 能力便当盒 ——
    const show = t >= BENTO_AT - 0.1;
    css(bento, { display: show ? 'block' : 'none' });
    if (!show) return;
    const shrink = tw(t, IRIS_CLOSE.start - 0.25, IRIS_CLOSE.dur + 0.25, ease.inOutCubic);
    css(bento, { transform: `scale(${(1 - shrink * 0.28).toFixed(4)})`, transformOrigin: '960px 540px' });
    revealChars(bTitle, t, BENTO_AT + 0.15, { stagger: 0.05, dur: 1.0, blur: 8 });
    tiles.forEach((tile, i) => {
      const at = BENTO_AT + 0.15 + TILE_DELAY[i];
      const s = spring(t - at, 1.35, 0.62);
      css(tile, {
        opacity: tw(t, at, 0.35).toFixed(3),
        transform: `translate3d(0,${((1 - s) * 90).toFixed(1)}px,0) scale(${(0.9 + 0.1 * s).toFixed(4)})`,
      });
    });
    const T = i => t - (BENTO_AT + 0.15 + TILE_DELAY[i]);

    // A · 写作
    const ta = T(0);
    promptEl.textContent = typeIn(PROMPT, ta, 0.3, 34);
    let at = 1.0;
    let caretLine = -1;
    POEM.forEach((line, i) => {
      const shown = typeIn(line, ta, at, 9.5);
      poemEls[i].innerHTML = shown;
      if (ta >= at) caretLine = i;
      at += [...line].length / 9.5 + 0.25;
    });
    if (caretLine >= 0 && (ta < at || ta % 1 < 0.5)) poemEls[caretLine].insertAdjacentHTML('beforeend', '<span class="cur"></span>');

    // B · 数据分析
    const tb = T(1);
    kpi.textContent = `+${(38.2 * tw(tb, 0.4, 1.5, ease.outExpo)).toFixed(1)}%`;
    bars.forEach((b, i) => css(b, { transform: `scaleY(${clamp(spring(tb - 0.35 - i * 0.05, 1.2, 0.7)).toFixed(4)})` }));

    // C · 看懂图片
    const tc = T(2);
    const scan = tw(tc, 0.35, 1.4, ease.inOutCubic);
    css(scanEl, { top: `${(scan * 470).toFixed(1)}px`, opacity: (scan > 0 && scan < 1 ? 1 : 0).toString() });
    boxes.forEach((b, i) => {
      const k = tw(tc, 0.75 + i * 0.28, 0.6, ease.outExpo);
      css(b, { opacity: k.toFixed(3), transform: `scale(${(1.08 - 0.08 * k).toFixed(4)})` });
    });
    caption.textContent = typeIn(CAPTION, tc, 1.75, 20);

    // D · 翻译
    const td = T(3) - 0.35;
    const step = 0.72;
    const idx = Math.max(0, Math.floor(td / step)) % morph.length;
    const local = td - Math.floor(td / step) * step;
    morph.forEach((m, i) => {
      if (td < 0 || i !== idx) return css(m, { opacity: '0' });
      const kin = tw(local, 0, 0.28, ease.outCubic);
      const kout = tw(local, step - 0.2, 0.2, ease.inCubic);
      css(m, {
        opacity: Math.min(kin, 1 - kout).toFixed(3),
        transform: `translateY(${((1 - kin) * 24 - kout * 18).toFixed(1)}px)`,
        filter: `blur(${((1 - kin) * 8 + kout * 6).toFixed(2)}px)`,
      });
    });
    codes.forEach((c, i) => c.classList.toggle('on', td >= 0 && i === idx));

    // E · 数学：单位圆上转过 π
    const te = T(4);
    const th = Math.PI * tw(te, 0.45, 1.8, ease.inOutCubic);
    const x = 70 * Math.cos(th);
    const y = -70 * Math.sin(th);
    arc.setAttribute('d', th > 0.001 ? `M70,0 A70,70 0 0 0 ${x.toFixed(2)},${y.toFixed(2)}` : '');
    vec.setAttribute('x2', x.toFixed(2));
    vec.setAttribute('y2', y.toFixed(2));
    tip.setAttribute('cx', x.toFixed(2));
    tip.setAttribute('cy', y.toFixed(2));
    const ek = tw(te, 1.5, 0.9, ease.outExpo);
    css(eq, { opacity: ek.toFixed(3), transform: `translateY(${((1 - ek) * 14).toFixed(1)}px)` });

    // F · 使用工具：信号从中心流向各个工具
    const tf = T(5);
    pulses.edges.forEach((e, i) => css(e, { opacity: tw(tf, 0.3 + i * 0.1, 0.5).toFixed(3) }));
    pulses.nodes.forEach((n, i) => css(n, { opacity: tw(tf, 0.4 + Math.floor(i / 2) * 0.1, 0.5).toFixed(3) }));
    pulses.dots.forEach((d, i) => {
      const [, nx, ny] = TOOLS[i];
      const f = (tf * 0.9 + i * 0.27) % 1;
      const vis = tf > 1.0 ? Math.sin(Math.PI * f) : 0;
      d.setAttribute('cx', lerp(pulses.C[0], nx, f).toFixed(2));
      d.setAttribute('cy', lerp(pulses.C[1], ny, f).toFixed(2));
      css(d, { opacity: vis.toFixed(3) });
    });
  },
};
