// Real Chromium, WebGL and game.html. Node 22+ (native fetch and WebSocket).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';

const {values:{suite, report: reportArg}} = parseArgs({ options: { suite:{type:'string'}, report:{type:'string'} } });
const root = fileURLToPath(new URL('..',import.meta.url));
const suites = { combat:'A1', input:'A2', weapon:'A3', models:'A4', results:'A5', e2e:'A6' };
if (suite && !Object.hasOwn(suites,suite)) throw new Error('Unknown suite: '+suite);
const reportPath = resolve(reportArg || join(root,`docs/evidence/local-match-${suite || 'all'}.json`));
const report = { entry:'game.html', seed:43, command:['node','tools/verify_cdp.mjs',...process.argv.slice(2)].join(' '), checks:[], browserErrors:[], evidence:[] };
const save = () => {
  report.unverified=Object.values(suites).filter(id=>!report.checks.some(c=>c.id===id&&c.status==='PASS'));
  mkdirSync(dirname(reportPath),{recursive:true}); writeFileSync(reportPath, JSON.stringify(report,null,2)+'\n');
};
const abort = new AbortController();
const {signal} = abort;
const timer = setTimeout(() => abort.abort(new Error('Global deadline exceeded')), 210_000);
const signals = new Map(['SIGINT','SIGTERM'].map(name => [name, () => abort.abort(new Error(name))]));
for (const [name,fn] of signals) process.once(name,fn);
function bounded(p) {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve,reject) => {
    const cancel = () => reject(signal.reason);
    signal.addEventListener('abort',cancel,{once:true});
    Promise.resolve(p).then(resolve,reject).finally(() => signal.removeEventListener('abort',cancel));
  });
}
class CDP {
  constructor(ws) {
    this.ws=ws; this.id=0; this.pending=new Map(); this.handlers=new Map();
    ws.addEventListener('message', ({data}) => {
      const m=JSON.parse(data);
      if (!m.id) { this.handlers.get(m.method)?.(m.params); return; }
      const p=this.pending.get(m.id);
      if (p) m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
    });
    ws.addEventListener('close', () => { for (const p of this.pending.values()) p.reject(new Error('CDP disconnected')); });
  }
  async send(method,params={}) {
    const id=++this.id;
    try { return await bounded(new Promise((resolve,reject) => {
      this.pending.set(id,{resolve,reject}); this.ws.send(JSON.stringify({id,method,params}));
    })); } finally { this.pending.delete(id); }
  }
  on(method,f) { this.handlers.set(method,f); }
}

let profile,child,childExit,server,ws,cdp;
const findChrome = () => process.env.CHROME_BIN || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  join(homedir(),'Library/Caches/ms-playwright/chromium-1169/chrome-mac/Chromium.app/Contents/MacOS/Chromium'),
  '/usr/bin/chromium','/usr/bin/google-chrome',
].find(existsSync);
async function launch() {
  const chrome=findChrome();
  if (!chrome) throw Error('Chromium unavailable; set CHROME_BIN');
  const html=readFileSync(join(root,'game.html'));
  server=createServer((req,res) => {
    if (new URL(req.url,'http://localhost').pathname !== '/game.html') { res.writeHead(404).end(); return; }
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(html);
  });
  server.listen(0,'127.0.0.1'); await bounded(once(server,'listening'));
  report.url=`http://127.0.0.1:${server.address().port}/game.html?seed=43`;
  profile=mkdtempSync(join(tmpdir(),'local-match-'));
  child=spawn(chrome,[...(process.platform==='darwin'?[]:['--headless=new']),'--remote-debugging-port=0',`--user-data-dir=${profile}`,
    '--window-size=1000,700','--force-device-scale-factor=1','--hide-scrollbars','--no-first-run','--no-default-browser-check',
    '--disable-extensions','--enable-unsafe-swiftshader','--ignore-gpu-blocklist',
    ...(process.platform==='darwin'?['--use-angle=metal']:['--use-gl=angle','--use-angle=swiftshader',...(process.getuid?.()===0?['--no-sandbox']:[])]),
    'about:blank'], {stdio:'ignore'});
  childExit=new Promise(resolve => { child.once('exit',resolve); child.once('error',resolve); });
  const portFile=join(profile,'DevToolsActivePort');
  while (!existsSync(portFile)) {
    await bounded(Promise.race([sleep(100),childExit.then(code=>{throw Error(`Chromium exited: ${code}`);})]));
  }
  const port=readFileSync(portFile,'utf8').split('\n')[0];
  const meta=async path => (await fetch(`http://127.0.0.1:${port}/json/${path}`,{signal})).json();
  report.browser=(await meta('version')).Browser;
  const page=(await meta('list')).find(p=>p.type==='page');
  ws=new WebSocket(page.webSocketDebuggerUrl);
  await bounded(new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});}));
  cdp=new CDP(ws);
  cdp.on('Runtime.exceptionThrown',p=>report.browserErrors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text));
  cdp.on('Runtime.consoleAPICalled',p=>{if(p.type==='error') report.browserErrors.push(p.args.map(x=>x.description||x.value).join(' '));});
  cdp.on('Log.entryAdded',p=>{if(p.entry.level==='error') report.browserErrors.push(p.entry.text);});
  for (const d of ['Page','Runtime','Log']) await cdp.send(`${d}.enable`);
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:1000,height:700,deviceScaleFactor:1,mobile:false});
}
async function loadGame() {
  await cdp.send('Page.bringToFront');
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await cdp.send('Page.navigate',{url:report.url});
  for (let i=0;;i++) {
    const status=await ev('({ready: window.__app?.ready, error: window.__initError || window.__errors?.[0]})');
    assert.ok(!status.error,status.error);
    if (status.ready) break;
    if(i>=100) throw Error('Timed out waiting for actual page initialization');
    await sleep(120,undefined,{signal});
  }
  await ev('__app.setAutoLoop(false); GAME.manual=true');
}
async function ev(expression) {
  const r=await cdp.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
const step=(s)=>ev(`GAME.step(${s})`);
const state=()=>ev('GAME.getState()');
async function until(fn,message) {
  for(let i=0;i<45;i++) { const value=await fn(); if(value) return value; await sleep(35,undefined,{signal}); }
  throw Error(message);
}
const mouse=(type,x=500,y=350)=>cdp.send('Input.dispatchMouseEvent',{type,x,y,
  ...(type==='mouseMoved'?{}:{button:'left',buttons:type==='mousePressed'?1:0,clickCount:1})});
async function click(x,y) { await mouse('mousePressed',x,y); await mouse('mouseReleased',x,y); }
async function button(id) { const [x,y]=await ev(`(()=>{const r=document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); await click(x,y); }
const key=(code,type,autoRepeat=false)=>cdp.send('Input.dispatchKeyEvent',{type,code,key:code.startsWith('Key')?code[3].toLowerCase():code==='Space'?' ':code,autoRepeat});
async function tap(code){await key(code,'keyDown');await key(code,'keyUp');}
async function start(mode) {
  await cdp.send('Page.bringToFront');
  await ev('GAME.backToMenu()');
  await ev(`document.pointerLockElement ? new Promise(resolve=>{
    document.addEventListener('pointerlockchange',resolve,{once:true}); document.exitPointerLock();
  }) : undefined`);
  await render();
  await button(mode==='team'?'btn-team':'btn-start');
  assert.equal((await state()).mode,mode); assert.equal((await state()).phase,'PLAYING');
}
async function denyLock() { await ev('if(!window.lockOrig) window.lockOrig=canvas.requestPointerLock; canvas.requestPointerLock=()=>Promise.reject(new DOMException("CDP denial fixture","NotAllowedError"));'); }
async function capture(name,clip) {
  const {data}=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,...(clip?{clip:{...clip,scale:1}}:{})});
  const path=join(dirname(reportPath),`local-match-${name}.png`);
  writeFileSync(path,Buffer.from(data,'base64')); if(!report.evidence.includes(path))report.evidence.push(path); return data;
}
const render=()=>ev('tick(0); ({actors:actorDraws,weapon:weaponDraws, info:__app.info()})');
const fixture = `window.fx = {
  freeze(){ for(const b of BOTS.bots) b.frozen=true; },
  place(a,x,z,yaw=90){ if(ARENA.blocked(x,z,0.34)) throw Error('blocked fixture '+[x,z]); Object.assign(a,{x,z,y:ARENA.groundY(x,z),yawDeg:yaw,pitch:0,vx:0,vz:0,vy:0,air:0,onGround:true}); },
  range(){ this.freeze(); BOTS.bots.forEach((b,i)=>this.place(b,...[[18,4.5],[-16,4.5],[4.7,-6],[-11,-2.4],[0,8.4]][i])); this.place(PLAYER.S,14,4.5); },
  aim(a){ const p=PLAYER.S; p.yawDeg=Math.atan2(a.x-p.x,a.z-p.z)*180/Math.PI; p.pitch=Math.atan2(a.y+1.37-p.y-PLAYER.EYE,Math.hypot(a.x-p.x,a.z-p.z)); }
};`;
async function shoot(s=1/60) { await click(500,350); return step(s); }
async function assertGL(){ const w=await ev('({errors:window.__errors,gl:gl.getError(),lost:gl.isContextLost()})'); assert.deepEqual(w,{errors:[],gl:0,lost:false}); }
const cases={
  async combat(){
    const starts=[];
    for(let i=0;i<4;i++) {
      await start('solo');
      starts.push(await ev(`(() => {
        const a=[PLAYER.S,...BOTS.bots];
        if(a.some((p,i)=>ARENA.blocked(p.x,p.z,.34)||a.slice(i+1).some(q=>Math.hypot(p.x-q.x,p.z-q.z)<2.4))) throw Error('invalid solo spawn');
        return a.map(p=>p.spawnId);
      })()`));
    }
    for(let i=1;i<starts.length;i++) assert.ok(starts[i].every((id,j)=>id!==starts[i-1][j]));
    await start('solo'); let s=await state(); assert.equal(s.bots.length,5);
    assert.equal(new Set(s.bots.map(b=>`${b.x},${b.z}`)).size,5);
    let r=await render(); assert.deepEqual(r.actors.map(a=>a.id),[1,2,3,4,5]);
    s=await step(42);
    const hits=await ev('GAME.getLog(8192).filter(e=>e.type==="damage")');
    assert.ok(hits.some(e=>e.by>0 && e.victim>0),'solo BOT→BOT');
    assert.ok(hits.some(e=>e.by>0 && e.victim===0),'solo BOT→player');
    await start('solo'); await denyLock(); await ev('fx.range();fx.aim(BOTS.bots[0])');
    s=await shoot(); assert.ok(s.bots[0].hp<60,'player→BOT');
    await start('team'); s=await state(); assert.deepEqual(s.aliveTeams,[3,3]);
    const teamSpawnPairs=await ev(`(() => {
      const a=[PLAYER.S,...BOTS.bots]; let pairs=0;
      if(a.some(p=>ARENA.blocked(p.x,p.z,.34))) throw Error('blocked team spawn');
      for(const p of a.filter(p=>p.team===0)) for(const q of a.filter(q=>q.team===1)) {
        for(const h of [1.05,1.58,1.62]) for(const j of [1.05,1.58,1.62]) {
          if(!ARENA.lineBlocked(p.x,p.z,q.x,q.z,p.y+h,q.y+j)) throw Error('opposing teams see each other at spawn');
        }
        pairs++;
      }
      return pairs;
    })()`);
    assert.equal(teamSpawnPairs,9);
    await ev('fx.range(); fx.aim(BOTS.bots[0])'); s=await shoot(); assert.equal(s.bots[0].hp,60,'friendly absorbs ray without HP loss');
    await start('team');
    let teamHits=[];
    for(let i=0;i<10;i++) {
      s=await step(6);
      const teams=[s.player,...s.bots].map(a=>a.team);
      assert.ok(s.bots.every(b=>b.target===null||teams[b.target]!==b.team),'BOT never locks friendly');
      teamHits=await ev('GAME.getLog(8192).filter(e=>e.type==="damage")');
      assert.ok(teamHits.every(e=>teams[e.by]!==teams[e.victim]),'no friendly damage');
    }
    assert.ok(teamHits.some(e=>e.victim>0&&e.by>0),'team BOT→BOT');
    assert.ok(teamHits.some(e=>e.victim===0&&e.by>0),'team BOT→player');
    assert.ok(teamHits.some(e=>e.killed),'team death');
    return {soloHits:hits.length,teamHits:teamHits.length,soloStarts:starts,teamSpawnPairs};
  },
  async input(){
    await start('solo'); await ev('fx.freeze()');
    await ev(`window.lockTrace=[]; const nativeLock=canvas.requestPointerLock; canvas.requestPointerLock=function(){window.lockTrace.push({active:navigator.userActivation.isActive,focus:document.hasFocus()});return nativeLock.call(this).catch(e=>{window.lockTrace.push(String(e));throw e;})};`);
    await mouse('mouseMoved',450,320); await mouse('mousePressed',450,320);
    for(let i=0;i<30&&!await ev('document.pointerLockElement===canvas');i++) await sleep(40,undefined,{signal});
    assert.ok(await ev('document.pointerLockElement===canvas'),'real pointer lock: '+JSON.stringify(await ev('window.lockTrace')));
    await ev('canvas.requestPointerLock=nativeLock');
    let s=await state(); await mouse('mouseMoved',490,338); await key('KeyW','keyDown');
    let a=await step(0.22); await key('KeyW','keyUp'); await mouse('mouseReleased',490,338);
    assert.notEqual(a.player.yaw,s.player.yaw); assert.notEqual(a.player.x,s.player.x); assert.ok(a.player.ammo<30);
    assert.equal((await step(.3)).player.ammo,a.player.ammo);
    await ev('document.exitPointerLock()');
    await until(()=>ev('!document.pointerLockElement && !lockHeld && GAME.phase==="PAUSED"'),'native pointer lock exit did not settle');
    await start('solo'); await denyLock(); await ev('fx.range()');
    s=await state(); await mouse('mouseMoved',420,300); await mouse('mouseMoved',465,322);
    const aim=await state();
    assert.notEqual(aim.player.yaw,s.player.yaw,'actual unlocked pointer motion changes yaw: '+JSON.stringify({phase:aim.phase,focus:await ev('document.hasFocus()')}));
    await key('KeyW','keyDown'); await click(465,322); a=await step(.22); await key('KeyW','keyUp');
    assert.equal(a.phase,'PLAYING'); assert.ok(Math.hypot(a.player.x-s.player.x,a.player.z-s.player.z)>.3);
    assert.equal(a.player.ammo,29); assert.equal((await step(.3)).player.ammo,29);
    assert.equal(await ev('document.pointerLockElement'),null);
    await mouse('mousePressed',465,322); await tap('Escape');
    assert.equal((await state()).phase,'PAUSED'); await button('btn-resume');
    assert.equal((await step(.3)).player.ammo,29); await mouse('mouseReleased',465,322);
    await mouse('mousePressed',465,322); await ev('window.dispatchEvent(new Event("blur"))');
    assert.equal((await state()).phase,'PAUSED'); await button('btn-resume');
    assert.equal((await step(.3)).player.ammo,29); await mouse('mouseReleased',465,322);
    return {lock:true,denial:true};
  },
  async weapon(){
    await start('solo'); await denyLock(); await ev('fx.range()');
    await tap('KeyR'); assert.equal((await state()).player.reloading,false);
    const before=await render();
    const readyPixels=await capture('weapon-ready',{x:540,y:430,width:460,height:270}); assert.ok(before.weapon.some(w=>w.part==='receiver'&&w.count>0));
    assert.ok(before.actors.every(a=>a.parts.some(w=>w.part==='receiver'&&w.count>0)));
    const rain=await until(async()=>{ const a=await ev('window.audioLevel?.()'); return a?.running && a.rms>0.001 ? a : null; },'ambient Web Audio output did not start');
    await ev('BOTS.bots[0].hp=1;fx.aim(BOTS.bots[0])');
    // Sample in the browser to capture the audio transient independently of CDP latency.
    await ev(`window.peaks=[]; window.listen=()=>{window.peaks=[]; let n=0; const i=setInterval(()=>{window.peaks.push(audioLevel().rms); if(++n===72)clearInterval(i);},4);}`);
    await ev('listen()');
    const fired=await shoot(); assert.equal(fired.player.ammo,29); assert.equal(fired.player.score,1);
    const shotFrame=await render();
    assert.ok(shotFrame.weapon.some(w=>w.part==='flash'));
    assert.notDeepEqual(shotFrame.weapon.find(w=>w.part==='receiver').matrix,before.weapon.find(w=>w.part==='receiver').matrix);
    assert.ok(await ev('document.querySelector("#hud-hitmarker").classList.contains("kill")'));
    await capture('weapon-shot',{x:380,y:270,width:600,height:420});
    await sleep(350,undefined,{signal});
    const shotRms=await ev('Math.max(...peaks)'); assert.ok(shotRms>rain.rms*2,JSON.stringify({shotRms,rain}));
    await step(.3); await ev('PLAYER.S.reserve=1'); const s=await state();
    await ev('listen()'); await tap('KeyR'); let a=await state(); assert.equal(a.elapsed,s.elapsed); assert.equal(a.player.score,s.player.score);
    assert.ok(a.player.reloading,`reload input did not reach PLAYING: ${a.phase}`); assert.match(await ev('document.querySelector("#hud-ammo").textContent'),/换弹/);
    await tap('KeyR'); a=await shoot(.8); assert.equal(a.player.ammo,29);
    assert.equal((await ev('GAME.getLog().filter(e=>e.type==="reloadStart")')).length,1);
    await sleep(350,undefined,{signal});
    const reloadRms=await ev('Math.max(...peaks)'); assert.ok(reloadRms>rain.rms*1.3,JSON.stringify({reloadRms,rain}));
    const mid=await render();
    assert.notDeepEqual(mid.weapon.find(w=>w.part==='mag').matrix,before.weapon.find(w=>w.part==='mag').matrix);
    const reloadPixels=await capture('weapon-reload',{x:540,y:430,width:460,height:270});
    assert.notEqual(readyPixels,reloadPixels);
    a=await step(1.05); assert.equal(a.player.ammo,30); assert.equal(a.player.reserve,0);
    assert.deepEqual((await render()).weapon,before.weapon);
    await shoot(); await tap('KeyR'); assert.equal((await state()).player.reloading,false);
    await ev('Object.assign(PLAYER.S,{ammo:1,reserve:3})'); await step(.2);
    a=await shoot(); assert.equal(a.player.ammo,0); assert.ok(a.player.reloading);
    a=await step(1.9); assert.equal(a.player.ammo,3); assert.equal(a.player.reserve,0);
    assert.match(await ev('document.querySelector("#hud-ammo").textContent'),/3 \/ 0/);
    await tap('Escape'); await button('btn-pause-sound');
    assert.equal(await ev('document.querySelector("#btn-sound").getAttribute("aria-pressed")'),'false');
    await button('btn-restart'); a=await state();
    await sleep(420,undefined,{signal});
    const mutedRms=await ev('audioLevel().rms'); assert.ok(mutedRms<0.0001,JSON.stringify({mutedRms}));
    await tap('Escape'); await button('btn-pause-sound'); await button('btn-resume');
    assert.equal(a.elapsed,0); assert.equal(a.player.ammo,30); assert.equal(a.player.reserve,120);
    return {meshParts:before.weapon.map(x=>x.part),partialReload:a.player.ammo===30, audioRms:{rain:rain.rms,shot:shotRms,reload:reloadRms,muted:mutedRms}, feedback:['muzzle mesh','weapon kick matrix','kill marker']};
  },
  async models(){
    await start('team'); await denyLock(); await ev('fx.range(); fx.place(BOTS.bots[0],18,3.6,270); fx.place(BOTS.bots[2],18,5.4,270)');
    const stand=await render(), blue=stand.actors.find(x=>x.id===1), red=stand.actors.find(x=>x.id===3);
    assert.notEqual(blue.parts.find(p=>p.part==='helmet').count,red.parts.find(p=>p.part==='helmet').count);
    await capture('teams',{x:290,y:250,width:420,height:340});
    await ev('BOTS.bots[2].frozen=false'); let run,jump,land,fire;
    for(let i=0;i<180&&!(run&&jump&&land&&fire);i++) {
      const m=await ev(`GAME.step(0.05); (()=>{const b=BOTS.bots[2];return {speed:b.speed,air:b.air,land:b.jumpLandedT,fire:b.muzzleT}})()`);
      let label;
      if(!run&&m.speed>.8&&m.air===0) label='run';
      else if(!jump&&m.air>.12) label='jump';
      else if(!land&&m.land>.09) label='land';
      else if(!fire&&m.fire>.015) label='fire';
      if(label) {
        const a=(await render()).actors.find(x=>x.id===3); assert.ok(a);
        await capture('pose-'+label,{x:260,y:200,width:480,height:450});
        if(label==='run') run=a;
        if(label==='jump') jump=a;
        if(label==='land') land=a;
        if(label==='fire') fire=a;
      }
    }
    assert.ok(run&&jump&&land&&fire,'actual locomotion/jump/land/fire');
    const matrix=(x,k)=>x.parts.find(p=>p.part===k).matrix;
    assert.notDeepEqual(matrix(red,'legL').slice(0,12),matrix(run,'legL').slice(0,12));
    assert.notDeepEqual(matrix(jump,'legL').slice(0,12),matrix(land,'legL').slice(0,12));
    assert.ok(fire.parts.some(p=>p.part==='flash'&&p.count>0));
    await ev('fx.range(); fx.place(BOTS.bots[2],18,4.5,270); fx.place(BOTS.bots[0],18,3.6,270); fx.aim(BOTS.bots[2])');
    const ready=await step(.3); assert.ok(ready.player.alive);
    const idle=(await render()).actors.find(x=>x.id===3); await shoot();
    const hit=(await render()).actors.find(x=>x.id===3);
    await capture('pose-hit',{x:290,y:250,width:420,height:340});
    assert.notDeepEqual(matrix(hit,'torso').slice(0,12),matrix(idle,'torso').slice(0,12));
    await ev('BOTS.bots[2].hp=1'); await step(.15); await ev('fx.aim(BOTS.bots[2])'); await shoot(.24);
    const dead=(await render()).actors.find(x=>x.id===3); assert.ok(!(await state()).bots[2].alive);
    assert.notDeepEqual(matrix(dead,'torso').slice(0,12),matrix(idle,'torso').slice(0,12));
    await capture('fall',{x:290,y:250,width:420,height:340});
    return {actions:['run','jump','land','fire','hit','fall']};
  },
  async results(){
    await start('solo'); await denyLock();
    let s;
    for(let point=1;point<=49;point++) {
      await ev('fx.range();fx.aim(BOTS.bots[0]);BOTS.bots[0].hp=1');
      s=await shoot(); assert.equal(s.player.score,point); assert.equal(s.result,null);
      if(point<49) await step(3.1);
    } assert.equal(s.player.score,49); assert.equal(s.result,null);
    // Fixture controls HP, position and inactivity only; all points come from real hits.
    await ev('PLAYER.S.hp=1; Object.assign(BOTS.bots[1],{frozen:false}); fx.place(BOTS.bots[1],17,4.5,270)');
    for(let i=0;i<55&&s.player.alive;i++)s=await step(.1);
    assert.equal(s.player.alive,false); assert.equal(s.player.score,49);
    const oldSpawn=await ev('PLAYER.S.spawnId');
    await ev('fx.freeze()'); s=await step(3.1); assert.ok(s.player.alive);
    assert.notEqual(await ev('PLAYER.S.spawnId'),oldSpawn);
    assert.equal(s.player.score,49); assert.equal(s.player.ammo,30);
    await ev('fx.range();fx.aim(BOTS.bots[0]);BOTS.bots[0].hp=1'); s=await shoot(1);
    assert.equal(s.result.reason,'FIFTY'); assert.equal(s.result.board[0].score,50);
    assert.ok(await ev('!document.querySelector("#screen-result").hidden'));
    await start('solo'); await ev('fx.range();fx.aim(BOTS.bots[0]);BOTS.bots[0].hp=1'); await shoot();
    s=await step(1800); assert.equal(s.elapsed,1800); assert.equal(s.result.reason,'TIMEOUT');
    assert.deepEqual(s.result.board.map(r=>[r.id,r.score,r.rank]),[[0,1,1],[1,0,2],[2,0,2],[3,0,2],[4,0,2],[5,0,2]]);
    assert.equal((await ev('document.querySelector("#result-detail").textContent')).split('\n').length,6);
    await start('team');
    for(let round=1;round<=9;round++) {
      await ev('fx.freeze()'); s=await step(300);
      assert.equal(s.elapsed,300); assert.equal(s.lastRound.reason,'DRAW'); assert.deepEqual(s.wins,[0,0]);
      assert.deepEqual(s.aliveTeams,[3,3]); assert.equal(s.round,round); assert.equal(s.result,null);
      s=await step(2.5); assert.equal(s.round,round+1);
    }
    for(let win=1;win<=5;win++) {
      await takeTeamRound(); s=await state(); assert.deepEqual(s.wins,[win,0]); assert.equal(s.lastRound.reason,'ELIMINATION');
      if(win<5) { assert.equal(s.result,null); s=await step(2.5); assert.equal(s.player.ammo,30); }
    }
    assert.equal(s.result.reason,'FIVE_WINS'); assert.equal(s.result.round,14); assert.equal(s.result.winner,0);
    await render(); await capture('result');
    return {soloPoints:50,soloTimeout:1800,teamDraws:9,teamWins:s.result.wins,teamRounds:s.result.round};
  },
  async e2e(){
    await ev('GAME.backToMenu()'); await button('btn-view'); assert.equal((await state()).phase,'VIEW');
    const map=await render(); assert.ok(map.info.verts.main>10000 && map.info.verts.ground>100);
    await tap('Digit2'); await ev('tick(.8)'); assert.notDeepEqual((await render()).info.cam.pos,map.info.cam.pos);
    const scene=await capture('garden'); assert.ok(scene.length>12000,'nonblank Chromium capture');
    await tap('Escape'); assert.equal((await state()).phase,'MENU');
    await start('solo'); await denyLock(); await ev('fx.range()');
    const walk=await state(); await key('KeyW','keyDown'); let s=await step(.3);
    assert.ok(s.player.x>walk.player.x+.5); s=await step(3); await key('KeyW','keyUp');
    assert.ok(s.player.blockedByMap,'movement stopped by real map collision');
    await ev('fx.range();fx.aim(BOTS.bots[0]);BOTS.bots[0].hp=1'); await shoot();
    s=await step(1800); assert.ok(s.result?.board[0].score===1);
    await render(); assert.ok(await ev('!document.querySelector("#screen-result").hidden'));
    await button('btn-menu-result'); assert.equal((await state()).phase,'MENU');
    await start('team'); for(let i=0;i<5;i++){ await takeTeamRound(); if(i<4)await step(2.5); }
    s=await state(); assert.equal(s.result?.winner,0); assert.deepEqual(s.result?.wins,[5,0]);
    await render(); assert.ok(await ev('!document.querySelector("#screen-result").hidden'));
    return {sceneVertices:map.info.verts.main,modes:['solo','team'],mapCollision:true};
  },
};
async function takeTeamRound() {
  await ev('fx.range(); fx.place(BOTS.bots[0],18,3.6,270)');
  for(const i of [2,3,4]) {
    await ev(`fx.place(BOTS.bots[${i}],18,4.5,270); BOTS.bots[${i}].hp=1; fx.aim(BOTS.bots[${i}]);`);
    await shoot(.2); assert.equal((await state()).bots[i].alive,false,'real lethal ray');
  }
}

async function instrumentAudio() {
  // Tap the real final Web Audio output in parallel without replacing the destination.
  await ev(`(() => {
    const connect=GainNode.prototype.connect;
    GainNode.prototype.connect=function(dest,...args) {
      if(dest===this.context.destination) {
        const tap=this.context.createAnalyser(), silent=this.context.createGain();
        tap.fftSize=512; silent.gain.value=0;
        connect.call(this,tap); tap.connect(silent); connect.call(silent,dest);
        window.audioLevel=()=>{
          const data=new Float32Array(tap.fftSize); tap.getFloatTimeDomainData(data);
          return {running:this.context.state==='running',rms:Math.sqrt(data.reduce((sum,x)=>sum+x*x,0)/data.length)};
        };
      }
      return connect.call(this,dest,...args);
    };
  })()`);
}
try {
  await launch();
  for (const name of suite?[suite]:Object.keys(suites)) {
    const id=suites[name];
    try {
      await loadGame(); await ev(fixture);
      if(name==='weapon') await instrumentAudio();
      const detail=await cases[name]();
      await assertGL(); assert.deepEqual(report.browserErrors,[]);
      report.checks.push({id,name,status:'PASS',detail}); console.log(`PASS ${id} ${name}`);
    } catch(error) {
      report.checks.push({id,name,status:'FAIL',error:String(error.stack||error)}); process.exitCode=1;
      console.error(`FAIL ${id} ${name}:`,error.message);
    }
    save();
    if(signal.aborted)break;
  }
} catch(error) {
  report.fatal=String(error.stack||error); console.error(report.fatal); process.exitCode=1;
} finally {
  clearTimeout(timer);
  for(const [name,fn] of signals)process.removeListener(name,fn);
  ws?.close();
  if(child) {
    child.kill('SIGTERM'); await Promise.race([childExit,sleep(1400)]);
    if(child.exitCode===null&&child.signalCode===null){ child.kill('SIGKILL'); await Promise.race([childExit,sleep(1400)]); }
  }
  if(server) { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); }
  try { if(profile)rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:100}); }
  catch(error){ report.cleanupError=String(error); process.exitCode=1; }
  report.unverified=Object.values(suites).filter(id=>!report.checks.some(c=>c.id===id&&c.status==='PASS'));
  save();
}
