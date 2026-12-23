// 胶片颗粒：一张运行时生成的噪点贴图，每帧换个位置
import { css, rng, hash, lerp } from './core.js';

export function createGrain(node) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  const r = rng(99);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.round(128 + (r() + r() + r() - 1.5) * 120);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  node.style.backgroundImage = `url(${c.toDataURL()})`;

  return {
    render(t, light) {
      const f = Math.floor(t * 30);
      const x = Math.floor(hash(f * 1.37) * 256);
      const y = Math.floor(hash(f * 2.11 + 5) * 256);
      css(node, { backgroundPosition: `${x}px ${y}px`, opacity: lerp(0.2, 0.17, light).toFixed(3) });
    },
  };
}
