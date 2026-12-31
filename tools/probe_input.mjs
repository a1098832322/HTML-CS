// 输入通道诊断：node tools/probe_input.mjs
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium`;
const PORT = 9355;
const child = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cs-inp-${Date.now()}`,
  '--window-size=1200,760', '--force-device-scale-factor=1', '--hide-scrollbars', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--use-gl=angle', '--use-angle=metal', '--enable-gpu',
  '--ignore-gpu-blocklist', 'about:blank',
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
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); } });
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.result && r.result.exceptionDetails) return { __err: r.result.exceptionDetails.exception.description }; return r.result && r.result.result && r.result.result.value; };
await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: 'http://127.0.0.1:8765/' + encodeURIComponent('雨夜听雨园-CS.html') });
for (let i = 0; i < 300; i++) { if (await ev('!!(window.__game && window.__game.ready)')) break; await sleep(200); }
await sleep(300);
console.log('viewport', await ev('({w:innerWidth,h:innerHeight,dpr:devicePixelRatio,focus:document.hasFocus(),active:(document.activeElement&&document.activeElement.id)||document.activeElement&&document.activeElement.tagName})'));
console.log('canvasRect', await ev('(()=>{const r=document.getElementById("gl").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};})()'));

// 真实点击开始
const rect = await ev('(()=>{const r=document.getElementById("btn-start").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
console.log('startBtn', rect);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x, y: rect.y });
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', buttons: 1, clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', buttons: 0, clickCount: 1 });
await sleep(500);
console.log('after start', await ev('({phase:window.__game.phase, manual:window.__game.manual, elapsed:window.__game.elapsed})'));

// 真实 keydown W
await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87, text: 'w' });
await sleep(200);
console.log('after keyDown W', await ev('({fwd:window.__game._INP.forward, elapsed:window.__game.elapsed, x:window.__game.getState().player.x, z:window.__game.getState().player.z, focus:document.hasFocus()})'));
await sleep(600);
console.log('after 800ms W', await ev('({fwd:window.__game._INP.forward, elapsed:window.__game.elapsed, x:window.__game.getState().player.x, z:window.__game.getState().player.z})'));
await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
await sleep(200);
console.log('after keyUp', await ev('({fwd:window.__game._INP.forward, x:window.__game.getState().player.x, z:window.__game.getState().player.z})'));

// 真实 mousedown 开火
const cr = await ev('(()=>{const r=document.getElementById("gl").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cr.x, y: cr.y, button: 'left', buttons: 1, clickCount: 1 });
await sleep(500);
console.log('after mousePressed', await ev('({fire:window.__game._INP.fire, shots:window.__game.stats.shots, ammo:window.__game.getState().player.ammo, lock: !!document.pointerLockElement})'));
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cr.x, y: cr.y, button: 'left', buttons: 0, clickCount: 1 });
await sleep(200);
console.log('after mouseReleased', await ev('({fire:window.__game._INP.fire, shots:window.__game.stats.shots})'));
console.log('fps', await ev(`new Promise(res=>{let n=0;const t0=performance.now();(function f(){n++; if(performance.now()-t0<2000) requestAnimationFrame(f); else res(+(n/((performance.now()-t0)/1000)).toFixed(1));})();})`));
console.log('errors', await ev('JSON.stringify(window.__errors||[])'));
ws.close(); child.kill('SIGKILL'); process.exit(0);
