// 成片渲染：几个无头 Chrome 标签页并行逐帧截图 → 按顺序喂给 Swift 编码器 → MP4
//   node tools/render.mjs                 全片
//   node tools/render.mjs --frames=240    只渲染前 240 帧（试渲染）
//   node tools/render.mjs --audio-only    只重新合成配乐
//   可选：--workers=3 --dpr=1 --bitrate=16000000 --out=xxx.mp4 --audio（强制重新合成配乐）
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.mjs';
import { launch } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const BUILD = join(ROOT, 'build');
const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const FPS = 60;
const FRAMES = Number(args.frames || FPS * 60);
const WORKERS = Number(args.workers || 3);
const DPR = Number(args.dpr || 1);
const OUT = args.out || join(ROOT, 'Claude 自我介绍.mp4');
const FORMAT = args.format || 'png';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function soundtrack(page) {
  // 配乐只在 audio.js / timeline.js 改动后才重新合成（约两分钟）
  const wav = join(BUILD, 'soundtrack.wav');
  const mtime = f => statSync(join(ROOT, 'film', 'js', f)).mtimeMs;
  const stale = !existsSync(wav) || statSync(wav).mtimeMs < Math.max(mtime('audio.js'), mtime('timeline.js'));
  if (!args.audio && !args['audio-only'] && !stale) return;
  const t = performance.now();
  const bytes = await page.eval('__film.renderAudio()');
  console.log(`配乐合成完成：${(bytes / 1e6).toFixed(1)} MB，用时 ${((performance.now() - t) / 1000).toFixed(1)}s`);
}

async function frames(pages) {
  const enc = spawn(join(BUILD, 'encode'), [
    '--out', OUT, '--fps', String(FPS), '--width', '1920', '--height', '1080',
    '--bitrate', String(args.bitrate || 16_000_000), '--audio', join(BUILD, 'soundtrack.wav'),
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const encoded = once(enc, 'exit');

  // 各标签页交错领取帧号，截好的帧先暂存，再严格按顺序写给编码器
  const ready = new Map();
  let next = 0;
  let flushing = false;
  const t0 = performance.now();
  const flush = async () => {
    if (flushing) return;
    flushing = true;
    while (ready.has(next)) {
      const img = ready.get(next);
      ready.delete(next);
      const head = Buffer.alloc(4);
      head.writeUInt32LE(img.length);
      if (!enc.stdin.write(Buffer.concat([head, img]))) await once(enc.stdin, 'drain');
      next++;
      if (next % 120 === 0 || next === FRAMES) {
        const s = (performance.now() - t0) / 1000;
        console.log(`  ${next}/${FRAMES} 帧 · ${(next / s).toFixed(1)} fps · 预计还需 ${((FRAMES - next) / (next / s)).toFixed(0)}s`);
      }
    }
    flushing = false;
  };

  await Promise.all(pages.map(async (page, w) => {
    for (let f = w; f < FRAMES; f += WORKERS) {
      while (f - next > WORKERS * 6) await sleep(4);
      await page.eval(`__film.seek(${(f / FPS).toFixed(6)})`);
      ready.set(f, await page.shot({ format: FORMAT, quality: 95 }));
      await flush();
    }
  }));
  await flush();
  enc.stdin.end();
  const [code] = await encoded;
  if (code !== 0) throw new Error(`编码器退出码 ${code}`);
  console.log(`画面用时 ${((performance.now() - t0) / 1000).toFixed(0)}s → ${OUT}`);
}

mkdirSync(BUILD, { recursive: true });
const ENC = join(BUILD, 'encode');
if (!existsSync(ENC) || statSync(ENC).mtimeMs < statSync(join(HERE, 'encode.swift')).mtimeMs) {
  console.log('编译编码器…');
  execFileSync('swiftc', ['-O', join(HERE, 'encode.swift'), '-o', ENC], { stdio: 'inherit' });
}

const server = await startServer(4175);
const browser = await launch({ port: 9335, userDataDir: join(tmpdir(), 'film-render-chrome') });
try {
  const pages = [];
  for (let i = 0; i < (args['audio-only'] ? 1 : WORKERS); i++) {
    const page = await browser.newPage({ dpr: DPR });
    await page.goto('http://127.0.0.1:4175/?capture');
    await page.eval('__film.ready');
    pages.push(page);
  }
  await soundtrack(pages[0]);
  if (!args['audio-only']) await frames(pages);
  for (const p of pages) for (const e of p.errors) console.error('页面错误:', e.exception?.description || e.text);
} finally {
  await browser.close();
  server.close();
}
