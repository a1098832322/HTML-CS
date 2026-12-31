// 平衡性与规格 A-06/A-08 口径核查：node tools/probe_balance.mjs
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium`;
const PORT = 9358;
const child = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cs-bal-${Date.now()}`,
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

// A-06 场景：站在 (0,4.5) 静止不动，BOT 全部激活，测存活到 LOSE 的 elapsed
console.log('A06', JSON.stringify(await ev(`(()=>{
  const G = window.__game; G.manual = true;
  G.reset(777); G.teleport(0, 4.5, 180); G.step(0);
  let n = 0, s = null, hpDropAt = -1, minHp = 100;
  for (let i = 1; i <= 450; i++) { s = G.step(0.1); n = i; if (s.player.hp < minHp) { minHp = s.player.hp; if (hpDropAt < 0) hpDropAt = s.elapsed; } if (s.phase === 'LOSE') break; }
  const st = G.getState();
  return { steps: n, elapsedEnd: s.elapsed, phase: s.phase, minHp, hpDropAt: hpDropAt, botShots: st.stats.botShots, botHits: st.stats.botHits };
})()`)));

// 站立但玩家开火/瞄准：模拟"边打边站"的存活时长（多次采样）
console.log('standAndFight', JSON.stringify(await ev(`(()=>{
  const G = window.__game; G.manual = true;
  const out = [];
  for (const seed of [777, 20261226, 4242]) {
    G.reset(seed); G.teleport(0, 4.5, 180); G.step(0);
    const DEG = Math.PI/180, k = 0.0025;
    let s = null;
    for (let i = 1; i <= 450; i++) {
      const e = PLAYER.eyePos();
      const alive = G.getState().bots.filter(b => b.alive && !ARENA.lineBlocked(e[0], e[2], b.x, b.z, e[1], b.y + 1.15));
      alive.sort((a, b) => Math.hypot(a.x - e[0], a.z - e[2]) - Math.hypot(b.x - e[0], b.z - e[2]));
      if (alive.length) {
        const b = alive[0], dx = b.x - e[0], dz = b.z - e[2], d = Math.hypot(dx, dz);
        const wy = Math.atan2(dx, dz) * 180 / Math.PI, wp = Math.atan2((b.y + 1.15) - e[1], d);
        PLAYER.look(((wy - PLAYER.S.yawDeg + 540) % 360 - 180) * DEG / k, -(wp - PLAYER.S.pitch) / k, 1);
        G.input.fire(true);
      } else G.input.fire(false);
      s = G.step(0.1);
      const st = G.getState();
      if (st.phase === 'WIN' || st.phase === 'LOSE') break;
    }
    const st = G.getState();
    out.push({ seed, phase: s.phase, elapsed: s.elapsed, kills: st.stats.kills, hits: st.stats.hits, hpLeft: s.player.hp, botsAlive: st.bots.filter(b => b.alive).length });
    G.input.fire(false);
  }
  G.manual = false;
  return out;
})()`)));

console.log('errors', JSON.stringify(await ev('window.__errors||[]')));
ws.close(); child.kill('SIGKILL'); process.exit(0);
