// 页面实拍（只读）：加载 雨夜听雨园.html，切到 VIEW 2（微缩全景），渲染后截图。
// 用法：node docs/evidence/shot.mjs docs/evidence/听雨园-页面实拍.jpg
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium';
const TARGET = '/Users/zhenglong/Downloads/html-cs/' + encodeURIComponent('雨夜听雨园.html');
const OUT = process.argv[2] || 'docs/evidence/听雨园-页面实拍.jpg';
const PORT = 9341;
const child = spawn(CHROME, ['--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--hide-scrollbars',
  '--window-size=1440,900', `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/cdp-profile-shot', TARGET], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 100 && !wsUrl; i++) {
  try { const j = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = j.find(t => t.type === 'page' && t.url.includes('html')); if (p) wsUrl = p.webSocketDebuggerUrl; } catch {}
  if (!wsUrl) await sleep(200);
}
const ws = new WebSocket(wsUrl); let id = 0; const pend = new Map();
ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
await new Promise(r => ws.addEventListener('open', r));
const send = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result?.result?.value;
for (let i = 0; i < 200; i++) { if (await ev('!!(window.__app && window.__app.ready)')) break; await sleep(250); }
await ev('__app.setAutoLoop(false); __app.setView(2, true); __app.setRain(0.78); void 0');
await sleep(300); await ev('__app.renderAt(3.0); void 0'); await sleep(300);
const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
writeFileSync(OUT, Buffer.from(shot.result.data, 'base64'));
console.log('saved', OUT, 'view2', await ev('JSON.stringify(curViewIdx)'));
ws.close(); child.kill();
