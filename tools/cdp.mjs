// 极简 Chrome DevTools Protocol 客户端：零依赖，直接用 Node 内置的 WebSocket
import { spawn } from 'node:child_process';

export const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function launch({ port = 9333, userDataDir, args = [] }) {
  const proc = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--mute-audio',
    '--force-color-profile=srgb',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--ignore-gpu-blocklist',
    ...args,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let log = '';
    const timer = setTimeout(() => reject(new Error('Chrome 启动超时\n' + log)), 30000);
    proc.stderr.on('data', d => {
      log += d;
      const m = log.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    proc.on('exit', code => { clearTimeout(timer); reject(new Error(`Chrome 退出 (${code})\n` + log)); });
  });

  const conn = await connect(wsUrl);
  return {
    conn,
    newPage: opts => newPage(conn, opts),
    async close() {
      try { await conn.send('Browser.close'); } catch {}
      setTimeout(() => proc.kill('SIGKILL'), 2000).unref();
    },
  };
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const pending = new Map();
    const listeners = new Set();
    let seq = 0;
    const api = {
      send(method, params = {}, sessionId) {
        const id = ++seq;
        ws.send(JSON.stringify({ id, method, params, sessionId }));
        return new Promise((res, rej) => pending.set(id, { res, rej, method }));
      },
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    };
    ws.onopen = () => resolve(api);
    ws.onerror = e => reject(e.error || new Error('CDP 连接失败'));
    ws.onmessage = ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej, method } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? rej(new Error(`${method}: ${msg.error.message}`)) : res(msg.result);
      } else {
        for (const fn of listeners) fn(msg);
      }
    };
  });
}

async function newPage(conn, { width = 1920, height = 1080, dpr = 1 } = {}) {
  const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => conn.send(method, params, sessionId);
  const waitEvent = name => new Promise(res => {
    const off = conn.on(msg => {
      if (msg.sessionId === sessionId && msg.method === name) { off(); res(msg.params); }
    });
  });
  const errors = [];
  conn.on(msg => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails);
    if (msg.method === 'Runtime.consoleAPICalled' && process.env.CDP_CONSOLE) {
      console.log('[page]', msg.params.args.map(a => a.value ?? a.description).join(' '));
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });

  return {
    send,
    errors,
    async goto(url) {
      const loaded = waitEvent('Page.loadEventFired');
      await send('Page.navigate', { url });
      await loaded;
    },
    async eval(expression) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) {
        const d = r.exceptionDetails;
        throw new Error(d.exception?.description || d.text);
      }
      return r.result.value;
    },
    async shot({ format = 'jpeg', quality = 95 } = {}) {
      const params = { format, optimizeForSpeed: true };
      if (format !== 'png') params.quality = quality;
      const { data } = await send('Page.captureScreenshot', params);
      return Buffer.from(data, 'base64');
    },
    close: () => conn.send('Target.closeTarget', { targetId }),
  };
}
