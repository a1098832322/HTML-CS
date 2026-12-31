// 地图蓝本核对脚本（只读验证）：无头 Chromium + CDP 加载 雨夜听雨园.html，采集运行时事实。
// 用法：node docs/evidence/blueprint_check.mjs > docs/evidence/blueprint_check.json
// 依赖：本机已安装 Playwright 缓存的 Chromium（~ /Library/Caches/ms-playwright/chromium-1169），Node >= 22（内置 WebSocket）。
import { spawn } from 'node:child_process';

const CHROME = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium';
const TARGET = '/Users/zhenglong/Downloads/html-cs/' + encodeURIComponent('雨夜听雨园.html');
const PORT = 9340;

const t0 = Date.now();
const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader', '--hide-scrollbars',
  '--window-size=1440,900', `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/cdp-profile-blueprint', TARGET,
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 100 && !wsUrl; i++) {
  try {
    const j = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const p = j.find(t => t.type === 'page' && t.url.includes('html'));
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
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); return r.result?.result?.value; };

let ready = false, readyAfterMs = null;
for (let i = 0; i < 200; i++) {
  if (await ev('!!(window.__app && window.__app.ready)')) { ready = true; readyAfterMs = Date.now() - t0; break; }
  await sleep(250);
}

const facts = {
  check: 'blueprint-runtime',
  target: '雨夜听雨园.html (file://, 无服务器)',
  headlessFlags: '--headless=new --disable-gpu --enable-unsafe-swiftshader --window-size=1440,900',
  ready,
  readyAfterMsIncludeBrowserLaunch: readyAfterMs,
  errors: await ev('JSON.stringify(window.__errors)'),
  initError: await ev('String(window.__initError || "")'),
  title: await ev('document.title'),
  headChildCount: await ev('document.head.children.length'),
  bodyFirstTextNode: await ev('JSON.stringify((document.body.childNodes[0] && document.body.childNodes[0].nodeType === 3 ? document.body.childNodes[0].textContent : "").slice(0, 60))'),
  elementAtTopLeft: await ev('(function(){var e=document.elementFromPoint(8,8);return e? e.tagName+"#"+e.id : "null"})()'),
  canvas: await ev('(function(){var c=document.getElementById("gl");return c? {w:c.width,h:c.height,cssW:c.clientWidth,cssH:c.clientHeight}:null})()'),
  dpr: await ev('window.devicePixelRatio'),
  loaderDisplay: await ev('(function(){var l=document.getElementById("loader");return l?l.style.display:"none-el"})()'),
  uiIds: await ev('Array.from(document.querySelectorAll("header,aside,footer,section,button")).length'),
  appInfo: await ev('JSON.stringify(window.__app.info())'),
  atlasCount: await ev('atlas.items.length'),
  atlasNames: await ev('atlas.items.map(function(i){return i.name}).join(",")'),
  glError: await ev('gl.getError()'),
  hasGameIdentifiers: await ev('["player","bot","shoot","bullet","hp","health","weapon"].map(function(k){return k+":"+(new RegExp("\\\\b"+k+"\\\\b","i").test(document.documentElement.innerHTML))}).join(",")'),
  appApiKeys: await ev('Object.keys(window.__app).join(",")'),
  world: await ev('JSON.stringify({NEAR:NEAR,FAR:FAR,ATLAS_SIZE:ATLAS_SIZE,REFL_Y:typeof REFL_Y!=="undefined"?REFL_Y:null})'),
};

console.log(JSON.stringify(facts, null, 2));
ws.close();
child.kill();
