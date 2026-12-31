// 核对 file:// 直接双击打开是否也能跑（文档据此写准确）：node tools/probe_file_url.mjs
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium`;
const PORT = 9361;
const child = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cs-file-${Date.now()}`,
  '--window-size=1200,760', '--no-first-run', '--no-default-browser-check',
  '--use-gl=angle', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', 'about:blank',
], { stdio: 'ignore' });

let ver = null;
for (let i = 0; i < 100 && !ver; i++) {
  try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) ver = await r.json(); } catch (e) {}
  if (!ver) await sleep(200);
}
const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = pages.find((p) => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pend = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) pend.get(m.id)(m); });
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.result && r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text };
  return r.result.result.value;
};
await send('Runtime.enable'); await send('Page.enable');
const url = 'file:///Users/zhenglong/Downloads/html-cs/' + encodeURIComponent('雨夜听雨园-CS.html');
await send('Page.navigate', { url });
let ready = false;
for (let i = 0; i < 200; i++) { if (await ev('!!(window.__game && window.__game.ready)')) { ready = true; break; } await sleep(200); }
await sleep(500);
const out = await ev(`(()=>{ if(!window.__game) return {noGame:true};
  try { window.__game.reset(777); window.__game.step(0.5); } catch(e) { return {ready:false, err:String(e)}; }
  const s = window.__game.getState();
  return { ready: window.__game.ready, phase: s.phase, hp: s.player.hp, bots: s.bots.length, errors: (window.__errors||[]).slice(0,3) };
})()`);
console.log('FILEURL', JSON.stringify({ ready, out }));
ws.close(); child.kill('SIGKILL'); process.exit(0);
