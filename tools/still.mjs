// 抽帧预览：node tools/still.mjs 1.5 4.2 7 —— 把指定时刻渲染成 PNG，方便检查画面
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startServer } from './server.mjs';
import { launch } from './cdp.mjs';

const times = process.argv.slice(2).map(Number);
const OUT = process.env.STILLS || join(tmpdir(), 'film-stills');
const DPR = Number(process.env.DPR || 1);
mkdirSync(OUT, { recursive: true });

const server = await startServer(4174);
const browser = await launch({ port: 9334, userDataDir: join(OUT, '.chrome') });
try {
  const page = await browser.newPage({ dpr: DPR });
  await page.goto('http://127.0.0.1:4174/?capture');
  await page.eval('__film.ready');
  for (const t of times) {
    await page.eval(`__film.seek(${t})`);
    const file = join(OUT, `t${t.toFixed(2).padStart(5, '0')}.png`);
    writeFileSync(file, await page.shot({ format: 'png' }));
    console.log(file);
  }
  for (const e of page.errors) console.error('页面错误:', e.exception?.description || e.text);
} finally {
  await browser.close();
  server.close();
}
