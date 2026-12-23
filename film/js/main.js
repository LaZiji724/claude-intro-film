// 总控：按时间把所有场景、背景、取景框、颗粒组合成一帧。
// 预览模式下实时播放（含配乐）；?capture 模式下由渲染脚本逐帧驱动。
import { W, H, FPS, DURATION, css, $, clamp, lerp, tw, ease, makeCanvas } from './core.js';
import { END_FADE } from './timeline.js';
import { createBackground, bgDefaults } from './bg.js';
import { createHud } from './hud.js';
import { createGrain } from './grain.js';
import s1 from './scenes/s1.js';
import s2 from './scenes/s2.js';
import s3 from './scenes/s3.js';
import s4 from './scenes/s4.js';
import s5 from './scenes/s5.js';
import s6 from './scenes/s6.js';
import s7 from './scenes/s7.js';

const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');
const DPR = window.devicePixelRatio || 1;
document.documentElement.classList.toggle('capture', CAPTURE);

const scenes = [s1, s2, s3, s4, s5, s6, s7];
const stage = $('#stage');
const vignette = $('#vignette');
const fade = $('#fade');
const env = { fx: null, dpr: DPR };
let bg, hud, grain;

const FONTS = [
  '400 64px "New York"', 'italic 400 64px "New York"', '400 64px "SF Pro"', '400 64px "SF Mono"', 'italic 400 64px "SF Mono"',
  '300 64px "Songti SC"', '400 64px "Songti SC"', '300 64px "PingFang SC"', '400 64px "Hiragino Mincho ProN"', '400 64px "AppleMyungjo"',
];

async function boot() {
  await Promise.all(FONTS.map(f => document.fonts.load(f, '你好Claude')));
  await document.fonts.ready;
  bg = createBackground($('#bg'), DPR);
  env.fx = makeCanvas($('#fx'), DPR);
  hud = createHud($('#hud'));
  grain = createGrain($('#grain'));
  for (const s of scenes) {
    s.root = document.getElementById(s.id);
    s.root.style.display = 'block';
    await s.build(s.root, env);
    s.root.style.display = 'none';
  }
  fit();
}

// 估算当前画面整体是“亮”还是“暗”，用来调暗角和颗粒
function lightness(u) {
  if (u.shape === 0) return u.outL;
  const cover = u.shape === 1 ? Math.min(1, (Math.PI * u.p[2] ** 2) / (W * H)) : clamp((H - u.p[0]) / H);
  return lerp(u.outL, u.inL, cover);
}

function render(time) {
  const t = clamp(time, 0, DURATION - 1e-6);
  const fx = env.fx;
  fx.setTransform(DPR, 0, 0, DPR, 0, 0);
  fx.globalAlpha = 1;
  fx.globalCompositeOperation = 'source-over';
  fx.clearRect(0, 0, W, H);
  const u = bgDefaults();
  const active = scenes.filter(s => t >= s.from && t < s.to);
  for (const s of scenes) css(s.root, { display: active.includes(s) ? 'block' : 'none' });
  for (const s of active) s.bg?.(t, u);
  for (const s of active) s.render(t, env);
  bg.render(u, t);
  const light = lightness(u);
  hud.render(t);
  grain.render(t, light);
  css(vignette, { opacity: lerp(1, 0.28, light).toFixed(3) });
  css(fade, { opacity: Math.max(1 - tw(t, 0, 0.4), tw(t, END_FADE, 0.85, ease.inOutSine)).toFixed(3) });
}

function fit() {
  if (CAPTURE) return;
  const k = Math.min(innerWidth / W, innerHeight / H);
  stage.style.transform = `translate(${(innerWidth - W * k) / 2}px, ${(innerHeight - H * k) / 2}px) scale(${k})`;
}

const ready = boot();

// —— 逐帧渲染接口（给 tools/render.mjs 用）——
window.__film = {
  ready,
  fps: FPS,
  duration: DURATION,
  seek(t) { render(t); },
  async renderAudio() {
    const { renderSoundtrack } = await import('./audio.js');
    const wav = await renderSoundtrack();
    await fetch('/save/soundtrack.wav', { method: 'POST', body: wav });
    return wav.byteLength;
  },
};

// —— 预览播放 ——
if (!CAPTURE) {
  ready.then(() => {
    addEventListener('resize', fit);
    const still = params.get('t');
    const playBox = $('#play');
    if (still !== null) {
      playBox.remove();
      render(Number(still));
      return;
    }
    render(0);
    let audio = null;
    let source = null;
    let offset = 0;
    let startedAt = 0;
    let playing = false;
    const now = () => (playing ? (audio ? audio.currentTime : performance.now() / 1000) - startedAt : offset);
    const play = async from => {
      offset = clamp(from, 0, DURATION - 0.01);
      if (!audio) {
        audio = new AudioContext();
        // 优先用渲染脚本合成好的配乐；没有的话就在浏览器里现场合成
        const res = await fetch('soundtrack.wav').catch(() => null);
        const wav = res?.ok ? await res.arrayBuffer() : await (await import('./audio.js')).renderSoundtrack();
        audio.buffer = await audio.decodeAudioData(wav);
      }
      source?.stop();
      source = audio.createBufferSource();
      source.buffer = audio.buffer;
      source.connect(audio.destination);
      startedAt = audio.currentTime + 0.05 - offset;
      source.start(audio.currentTime + 0.05, offset);
      playing = true;
    };
    const pause = () => {
      offset = now();
      playing = false;
      source?.stop();
      source = null;
    };
    playBox.querySelector('button').addEventListener('click', async e => {
      e.target.textContent = '正在合成配乐…';
      await play(0);
      playBox.remove();
    });
    addEventListener('keydown', e => {
      if (!audio) return;
      if (e.code === 'Space') playing ? pause() : play(offset);
      if (e.code === 'ArrowRight') play(now() + 5);
      if (e.code === 'ArrowLeft') play(now() - 5);
    });
    const loop = () => {
      const t = now();
      if (playing && t >= DURATION) pause();
      render(Math.min(t, DURATION - 0.001));
      requestAnimationFrame(loop);
    };
    loop();
  });
}
