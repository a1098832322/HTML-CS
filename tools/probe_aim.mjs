// 命中链路诊断：node tools/probe_aim.mjs
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium`;
const PORT = 9356;
const child = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cs-aim-${Date.now()}`,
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
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.result && r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text }; return r.result.result.value; };
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: 'http://127.0.0.1:8765/' + encodeURIComponent('雨夜听雨园-CS.html') });
for (let i = 0; i < 300; i++) { if (await ev('!!(window.__game && window.__game.ready)')) break; await sleep(200); }
await sleep(300);
console.log('globals', await ev('({PLAYER: typeof PLAYER, ARENA: typeof ARENA, BOTS: typeof BOTS, api: Object.keys(window.__game)})'));
await ev('window.__game.start ? window.__game.start() : window.__game.reset()');
await sleep(300);
console.log('phase', await ev('window.__game.phase'));
console.log('los', await ev(`(()=>{const e=PLAYER.eyePos();const s=window.__game.getState();
  return s.bots.map(b=>({id:b.id,x:+b.x.toFixed(2),z:+b.z.toFixed(2),y:+b.y.toFixed(2),hp:b.hp,alive:b.alive,
    d:+Math.hypot(b.x-e[0],b.z-e[2]).toFixed(2), blocked:ARENA.lineBlocked(e[0],e[2],b.x,b.z,e[1],b.y+1.15)}));})()`));
console.log('aim1', await ev(`(()=>{const e=PLAYER.eyePos(), P=PLAYER.S, s=window.__game.getState();
  const b=s.bots.find(b=>b.alive); const dx=b.x-e[0], dz=b.z-e[2], d=Math.hypot(dx,dz);
  const wantYaw=Math.atan2(dx,dz)*180/Math.PI, wantPitch=Math.atan2((b.y+1.15)-e[1], d);
  const k=0.0025, DEG=Math.PI/180;
  PLAYER.look(((wantYaw-P.yawDeg+540)%360-180)*DEG/k, -(wantPitch-P.pitch)/k, 1);
  return {eye:e, target:{x:b.x,z:b.z,y:b.y}, wantYaw, wantPitch, yaw:P.yawDeg, pitch:P.pitch, fwd:PLAYER.forward()};})()`));
await sleep(150);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 600, y: 400, button: 'left', buttons: 1, clickCount: 1 });
await sleep(700);
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 600, y: 400, button: 'left', buttons: 0, clickCount: 1 });
await sleep(200);
console.log('after fire', await ev('({shots:window.__game.stats.shots,hits:window.__game.stats.hits,dmg:window.__game.stats.damageDealt,bots:window.__game.getState().bots.map(b=>b.hp)})'));
console.log('hitEvents', await ev('JSON.stringify(window.__game.getLog(200).filter(e=>e.type==="hit"||e.type==="shot").slice(0,6))'));

// 阶段 2：连续瞄准 + 近距离
await ev(`window.__aim=(()=>{const P=PLAYER.S;const k=0.0025,DEG=Math.PI/180;return ()=>{const e=PLAYER.eyePos();
  const bs=window.__game.getState().bots.filter(b=>b.alive&&!ARENA.lineBlocked(e[0],e[2],b.x,b.z,e[1],b.y+1.15));
  if(!bs.length)return 'noLOS'; bs.sort((a,b)=>Math.hypot(a.x-e[0],a.z-e[2])-Math.hypot(b.x-e[0],b.z-e[2]));
  const b=bs[0],dx=b.x-e[0],dz=b.z-e[2],d=Math.hypot(dx,dz);
  const wy=Math.atan2(dx,dz)*180/Math.PI, wp=Math.atan2((b.y+1.15)-e[1],d);
  PLAYER.look(((wy-P.yawDeg+540)%360-180)*DEG/k, -(wp-P.pitch)/k, 1); return b.id;};})()`);
await ev('window.__game.reset(); window.__game.start ? window.__game.start() : 0');
await sleep(200);
console.log('closeTeleport', await ev(`(()=>{const ok=window.__game.teleport ? 1 : 0; window.__game.teleport(14.5, 6.5); return ok;})()`));
await ev('window.__aimTimer=setInterval(window.__aim, 16)');
await sleep(200);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 600, y: 400, button: 'left', buttons: 1, clickCount: 1 });
await sleep(1200);
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 600, y: 400, button: 'left', buttons: 0, clickCount: 1 });
await sleep(200);
console.log('phase2', await ev('({stats:window.__game.stats,bots:window.__game.getState().bots.map(b=>b.hp),aim:window.__aim()})'));
console.log('hitEv', await ev('JSON.stringify(window.__game.getLog(300).filter(e=>e.type==="hit").slice(0,8))'));
console.log('errors', await ev('JSON.stringify(window.__errors||[])'));
ws.close(); child.kill('SIGKILL'); process.exit(0);
