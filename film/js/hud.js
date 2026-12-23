// 取景框：角标、场景名、时间码、进度条 —— 像在看一份正在剪辑的工程文件。
import { css, $, scramble, tw, ease, FPS, DURATION } from './core.js';
import { SCENES } from './timeline.js';

export function createHud(root) {
  const title = $('.h-title', root);
  const scene = $('.h-scene', root);
  const tc = $('.h-tc', root);
  const rec = $('.h-rec', root);
  const spec = $('.h-spec', root);
  const fill = $('.h-fill', root);
  const head = $('.h-head', root);
  const bar = $('.h-bar', root);
  for (const s of SCENES.slice(1)) {
    const tick = document.createElement('i');
    tick.className = 'tick';
    tick.style.left = `${(s.start / DURATION) * 980}px`;
    bar.appendChild(tick);
  }
  const SPEC = `1920 × 1080 · ${FPS} FPS · HTML / CSS / JS`;

  return {
    render(t) {
      const show = tw(t, 0.1, 1.0, ease.outCubic) * (1 - tw(t, 58.95, 0.9, ease.inOutSine));
      css(root, { opacity: show.toFixed(3) });
      title.textContent = scramble('SELF-INTRODUCTION', t, 0.25, 0.9, 2);
      spec.textContent = scramble(SPEC, t, 0.45, 1.1, 3);
      const idx = Math.max(0, SCENES.findIndex(s => t >= s.start && t < s.end));
      const s = SCENES[idx];
      scene.textContent = scramble(s.label, t, s.start + (idx === 0 ? 0.35 : 0.08), 0.75, idx + 9);
      const f = Math.floor(t * FPS + 1e-6);
      const sec = Math.floor(f / FPS);
      tc.textContent = `00:00:${String(sec).padStart(2, '0')}:${String(f % FPS).padStart(2, '0')}`;
      css(rec, { opacity: Math.floor(t * 2) % 2 === 0 ? '1' : '0.25' });
      const k = t / DURATION;
      css(fill, { transform: `scaleX(${k.toFixed(5)})` });
      css(head, { left: `${(k * 980).toFixed(2)}px` });
    },
  };
}
