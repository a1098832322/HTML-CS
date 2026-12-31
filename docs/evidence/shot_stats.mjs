// shot_stats.mjs —— 对实拍 JPG 做客观内容统计，证明截图是「有内容的真实渲染」而非空白/纯色。
// 用法：node docs/evidence/shot_stats.mjs docs/evidence/听雨园-页面实拍.jpg > docs/evidence/shot_stats.json
// 依赖：本机 Playwright 缓存的 Chromium（chromium-1169）、Node >= 22（内置 WebSocket）。
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const CHROME = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium';
const FILE = resolve(process.argv[2] || 'docs/evidence/听雨园-页面实拍.jpg');
const PORT = 9342;
const TARGET = 'file://' + FILE.split('/').map(encodeURIComponent).join('/');

const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--hide-scrollbars',
  '--window-size=1440,900', `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/cdp-profile-shotstats', TARGET,
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 100 && !wsUrl; i++) {
  try {
    const j = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const p = j.find(t => t.type === 'page' && t.url.includes('%E5%90%AC'));
    if (p) wsUrl = p.webSocketDebuggerUrl;
  } catch {}
  if (!wsUrl) await sleep(200);
}
if (!wsUrl) { console.log(JSON.stringify({ error: 'CDP endpoint not available' })); process.exit(1); }

const ws = new WebSocket(wsUrl);
let id = 0; const pend = new Map();
ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
await new Promise(r => ws.addEventListener('open', r));
const send = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result?.result?.value; };

for (let i = 0; i < 60; i++) { if (await ev('document.images.length > 0 && document.images[0].complete')) break; await sleep(200); }

const json = await ev(`(async function(){
  const img = document.images[0];
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const { width: W, height: H } = c;
  const d = g.getImageData(0, 0, W, H).data;
  const gw = 3, gh = 3, grid = new Array(gw * gh).fill(0), gridN = new Array(gw * gh).fill(0);
  let sum = 0, sum2 = 0, bright = 0, dark = 0, sat = 0, redDom = 0, blueDom = 0;
  const q = new Set(), hist = new Array(8).fill(0);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      const lum = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
      sum += lum; sum2 += lum * lum;
      const gi = Math.floor(y * gh / H) * gw + Math.floor(x * gw / W);
      grid[gi] += lum; gridN[gi]++;
      if (lum > 190) bright++;
      if (lum < 12) dark++;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
      if (mx - mn > 45) sat++;
      if (r - Math.max(gg, b) > 35) redDom++;
      if (b - Math.max(r, gg) > 25) blueDom++;
      hist[Math.min(7, Math.floor(lum / 32))]++;
      if (((x | 0) % 4 === 0) && ((y | 0) % 4 === 0)) q.add((r >> 3 << 10) | (gg >> 3 << 5) | (b >> 3));
    }
  }
  const n = W * H;
  const mean = sum / n, std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  return JSON.stringify({
    file: '${FILE}',
    naturalWidth: W, naturalHeight: H,
    meanLum: +mean.toFixed(2), stdLum: +std.toFixed(2),
    pctBrightOver190: +(bright * 100 / n).toFixed(2),
    pctDarkUnder12: +(dark * 100 / n).toFixed(2),
    pctSaturated: +(sat * 100 / n).toFixed(2),
    pctRedDominant: +(redDom * 100 / n).toFixed(2),
    pctBlueDominant: +(blueDom * 100 / n).toFixed(2),
    uniqueQuantizedColors: q.size,
    lumHistogram8: hist.map(v => +(v * 100 / n).toFixed(1)),
    gridMeanLum3x3: grid.map((v, i) => +(v / gridN[i]).toFixed(1)),
    gridSpread: +(Math.max(...grid.map((v, i) => v / gridN[i])) - Math.min(...grid.map((v, i) => v / gridN[i]))).toFixed(1),
  });
})()`);

const out = { check: 'shot-stats', capturedAtLocal: new Date().toISOString(), ...JSON.parse(json) };
console.log(JSON.stringify(out, null, 2));
ws.close(); child.kill();
