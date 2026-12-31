// 帧率探针：node tools/probe_fps.mjs [swiftshader|metal] [w] [h]
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const mode = process.argv[2] || 'metal';
const W = Number(process.argv[3] || 900), H = Number(process.argv[4] || 600);
const CHROME = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium`;
const PORT = 9344;
const glFlags = mode === 'swiftshader'
  ? ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader']
  : ['--use-gl=angle', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];

const child = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cs-fps-${Date.now()}`,
  `--window-size=${W},${H}`, '--force-device-scale-factor=1', '--hide-scrollbars',
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', ...glFlags, 'about:blank',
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
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result && r.result.result.value; };
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: 'http://127.0.0.1:8765/' + encodeURIComponent('雨夜听雨园-CS.html') });
let ok = false;
for (let i = 0; i < 400; i++) { if (await evaluate('!!(window.__game && window.__game.ready)')) { ok = true; break; } await sleep(300); }
if (!ok) { console.log('NOT READY', await evaluate('JSON.stringify(window.__errors||[])')); child.kill('SIGKILL'); process.exit(1); }
// 点击开始对战
await evaluate(`document.getElementById('btn-start').click()`);
await sleep(300);
const frames = await evaluate(`new Promise(res=>{let n=0;const t0=performance.now();
  function f(){n++; if(performance.now()-t0 < 6000) requestAnimationFrame(f); else res({frames:n, ms:performance.now()-t0});}
  requestAnimationFrame(f);})`);
const st = await evaluate('(()=>{const s=window.__game.getState();return {elapsed:s.elapsed,frames:s.stats.frames,phase:s.phase};})()');
const info = await evaluate('(()=>{const i=window.__app.info();return {canvas:[document.getElementById("gl").width,document.getElementById("gl").height], glError:i.glError, renderer:(()=>{const c=document.createElement("canvas");const g=c.getContext("webgl2");const e=g.getExtension("WEBGL_debug_renderer_info");return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):"?";})()};})()');
console.log(JSON.stringify({ mode, W, H, fps: +(frames.frames / (frames.ms / 1000)).toFixed(2), frames, sim: st, info }, null, 2));
ws.close(); child.kill('SIGKILL'); process.exit(0);
