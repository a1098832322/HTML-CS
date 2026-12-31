// 命中链路定点诊断：node tools/probe_hit.mjs
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium`;
const PORT = 9357;
const child = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cs-hit-${Date.now()}`,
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
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) pend.get(m.id)(m); });
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.result && r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text };
  return r.result.result.value;
};
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: 'http://127.0.0.1:8765/' + encodeURIComponent('雨夜听雨园-CS.html') });
for (let i = 0; i < 300; i++) { if (await ev('!!(window.__game && window.__game.ready)')) break; await sleep(200); }
await sleep(300);
await ev('window.__game.reset()');
await sleep(200);

// 直接把玩家放到 bot0 正前方 3m，瞄准，然后检查 BOTS.raycast 与真实开火
console.log('place', await ev(`(()=>{const s=window.__game.getState();const b=s.bots[0];
  PLAYER.S.x = b.x - 3; PLAYER.S.z = b.z; PLAYER.S.y = ARENA.groundY(PLAYER.S.x, PLAYER.S.z);
  const e = PLAYER.eyePos(); const dx = b.x-e[0], dz = b.z-e[2], d = Math.hypot(dx,dz);
  PLAYER.S.yawDeg = Math.atan2(dx,dz)*180/Math.PI; PLAYER.S.pitch = 0;
  return {bot:{x:b.x,z:b.z,y:b.y,alive:b.alive}, eye:e, yaw:PLAYER.S.yawDeg, fwd:PLAYER.forward(), d:+d.toFixed(2)};})()`));

console.log('raycastDirect', await ev(`(()=>{const e=PLAYER.eyePos(), f=PLAYER.forward();
  const r = BOTS.raycast(e[0],e[1],e[2], f[0],f[1],f[2], 80);
  const w = ARENA.raycastWorld(e[0],e[1],e[2], e[0]+f[0]*80, e[1]+f[1]*80, e[2]+f[2]*80);
  return {bot: r ? {id:r.bot.id, t:+r.t.toFixed(3)} : null, worldT: w, worldDist: w>=0? +(w*80).toFixed(2): 80};})()`));

// 手工单发：调用真实输入通道开火
await ev('window.__game.input.fire(true)');
await sleep(400);
await ev('window.__game.input.fire(false)');
await sleep(200);
console.log('singleFire', await ev('({stats:window.__game.stats, bots:window.__game.getState().bots.map(b=>({id:b.id,hp:b.hp}))})'));
console.log('shotsLog', await ev('JSON.stringify(window.__game.getLog(50).filter(e=>e.type==="shot"||e.type==="hit").slice(0,8))'));

// 再测：连续瞄准 + 开火
await ev(`window.__aimFn=()=>{const e=PLAYER.eyePos();const bs=window.__game.getState().bots.filter(b=>b.alive);
  bs.sort((a,b)=>Math.hypot(a.x-e[0],a.z-e[2])-Math.hypot(b.x-e[0],b.z-e[2]));
  const b=bs[0]; const dx=b.x-e[0], dz=b.z-e[2], d=Math.hypot(dx,dz);
  const wy=Math.atan2(dx,dz)*180/Math.PI, wp=Math.atan2((b.y+1.15)-e[1], d);
  const k=0.0025, DEG=Math.PI/180;
  PLAYER.look(((wy-PLAYER.S.yawDeg+540)%360-180)*DEG/k, -(wp-PLAYER.S.pitch)/k, 1);
  return b.id;}`);
await ev('window.__t=setInterval(window.__aimFn, 16)');
await ev('window.__game.input.fire(true)');
await sleep(1500);
await ev('window.__game.input.fire(false)'); await ev('clearInterval(window.__t)');
await sleep(200);
console.log('burst', await ev('({stats:window.__game.stats, bots:window.__game.getState().bots.map(b=>({id:b.id,hp:b.hp,alive:b.alive})), phase:window.__game.phase})'));
console.log('hitLog', await ev('JSON.stringify(window.__game.getLog(80).filter(e=>e.type==="hit").slice(0,6))'));
console.log('errors', await ev('JSON.stringify(window.__errors||[])'));
ws.close(); child.kill('SIGKILL'); process.exit(0);
