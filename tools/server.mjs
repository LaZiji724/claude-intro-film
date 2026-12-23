// 本地静态服务器：提供影片页面、映射 macOS 系统字体、接收浏览器里生成的音频
import http from 'node:http';
import { createReadStream, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', 'film');
const OUT = process.env.OUT_DIR || join(HERE, '..', 'build');

// New York / SF Pro / SF Mono 是系统隐藏字体，Chrome 不能按名字调用，这里按文件提供
const SYSFONTS = {
  'NewYork.ttf': '/System/Library/Fonts/NewYork.ttf',
  'NewYorkItalic.ttf': '/System/Library/Fonts/NewYorkItalic.ttf',
  'SFNS.ttf': '/System/Library/Fonts/SFNS.ttf',
  'SFNSMono.ttf': '/System/Library/Fonts/SFNSMono.ttf',
  'SFNSMonoItalic.ttf': '/System/Library/Fonts/SFNSMonoItalic.ttf',
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
};

export function startServer(port = Number(process.env.PORT || 4173)) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);

    if (req.method === 'POST' && path.startsWith('/save/')) {
      const name = path.slice(6).replace(/[^\w.-]/g, '');
      const chunks = [];
      req.on('data', c => chunks.push(c));
      req.on('end', () => {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(join(OUT, name), Buffer.concat(chunks));
        res.writeHead(200).end('ok');
      });
      return;
    }

    let file;
    if (path.startsWith('/sysfont/')) file = SYSFONTS[path.slice(9)];
    else if (path === '/soundtrack.wav') file = join(OUT, 'soundtrack.wav'); // 预览时直接用合成好的配乐
    else file = join(ROOT, normalize(path === '/' ? '/index.html' : path));
    if (!file || !existsSync(file) || statSync(file).isDirectory()) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await startServer();
  console.log(`film server → http://127.0.0.1:${server.address().port}/`);
}
