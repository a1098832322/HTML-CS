// ==== 26_boot.js ====
// 启动、主循环、玩家第一人称相机、键鼠与指针锁绑定、DOM 按钮接线（规格 §6.3）
'use strict';

let lastRAF = 0;
let deathAnimT = 0;
let camPhaseSeen = '';
let lockHeld = false;
let lockFailed = false;
let lockAt = 0;
const SENS = 1.0;

function isGameKey(code) {
  return code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' ||
    code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight' ||
    code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyC' ||
    code === 'KeyR' || code === 'Enter' || code === 'Escape';
}

function requestLock() {
  if (lockFailed || !canvas.requestPointerLock) return;
  if (document.pointerLockElement === canvas) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.then === 'function') {
      p.then(() => { lockHeld = true; lockAt = performance.now(); }).catch(() => { lockFailed = true; });
    }
  } catch (err) {
    lockFailed = true;
  }
}

function releaseAllInput() {
  for (const k in GAME._INP) if (typeof GAME._INP[k] === 'boolean') GAME._INP[k] = false;
}

// ---------------------------------------------------------------- 相机
function onPhaseCamera(ph) {
  if (ph === 'MENU') {
    autoOrbit = true;
    setView(0, true);
  } else if (ph === 'VIEW') {
    autoOrbit = false;
  } else if (ph === 'PLAYING') {
    autoOrbit = false;
    camTrans.active = false;
    deathAnimT = 0;
  }
}

function applyPlayerOrCamera(dt) {
  const P = PLAYER.S;
  camTrans.active = false;
  if (P.alive) {
    const e = P.crouching ? PLAYER.EYE_CROUCH : PLAYER.EYE;
    const bobAmp = Math.min(1, P.speed / 4.5) * 0.026;
    const bob = P.onGround ? Math.sin(simTime * 9.5) * bobAmp : 0;
    const ex = P.x, ey = P.y + e + bob, ez = P.z;
    const f = PLAYER.forward();
    camCur.pos[0] = ex; camCur.pos[1] = ey; camCur.pos[2] = ez;
    camCur.target[0] = ex + f[0] * 12;
    camCur.target[1] = ey + f[1] * 12;
    camCur.target[2] = ez + f[2] * 12;
    camCur.fov = (68 + (P.sprinting ? 4 : 0)) * Math.PI / 180;
    camCur.dofStrength = 0;
    camCur.focusRange = 0.001;
    camCur.focusBias = 0;
    camCur.bloomStrength = 0.44;
    camCur.exposure = 1.12;
  } else {
    // 倒地镜头：0.55s 内视点降到 0.32m 并侧倾
    deathAnimT = Math.min(0.55, deathAnimT + dt);
    const k = deathAnimT / 0.55;
    const e = Math.max(0.32, 1.62 - 1.30 * k);
    const yaw = (P.yawDeg + 22 * k) * Math.PI / 180;
    const ex = P.x, ey = P.y + e, ez = P.z;
    camCur.pos[0] = ex; camCur.pos[1] = ey; camCur.pos[2] = ez;
    camCur.target[0] = ex + Math.sin(yaw) * 8;
    camCur.target[1] = ey + 0.95 - 0.75 * k;
    camCur.target[2] = ez + Math.cos(yaw) * 8;
    camCur.fov = 72 * Math.PI / 180;
    camCur.dofStrength = 0.18;
    camCur.focusRange = 26;
    camCur.focusBias = 0;
    camCur.bloomStrength = 0.5;
    camCur.exposure = 1.05;
  }
}

// ---------------------------------------------------------------- 主循环
function tick(dt) {
  simTime += dt;
  rainCur += (rainTarget - rainCur) * Math.min(1, dt * 2.5);

  const ph = GAME.phase;
  if (ph !== camPhaseSeen) { camPhaseSeen = ph; onPhaseCamera(ph); }

  if (ph === 'PLAYING' && !GAME.manual) GAME.loopUpdate(dt);

  if (ph === 'VIEW' || ph === 'MENU') {
    if (camTrans.active) updateCamTransition(dt);
    else if (autoOrbit) orbitBy(-dt * 0.11, 0);
  } else {
    applyPlayerOrCamera(dt);
  }

  const st = GAME.getState();
  syncHudDom(st);
  HUD.frame(dt, st);
  renderFrame();
}

function loop(ts) {
  if (!autoLoop) { lastRAF = 0; return; }
  const now = ts * 0.001;
  if (!lastRAF) lastRAF = now;
  let dt = now - lastRAF;
  lastRAF = now;
  if (!(dt > 0)) dt = 1 / 60;
  if (dt > 0.1) dt = 0.1;
  try {
    tick(dt);
  } catch (err) {
    if (window.__errors) window.__errors.push('tick: ' + String(err && err.stack || err));
    else console.error(err);
  }
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- 输入绑定
function bindGameControls() {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyH') { const h = document.getElementById('hud'); if (h) h.classList.toggle('hide-all'); return; }
    if (GAME.phase === 'VIEW' || GAME.phase === 'MENU') {
      if (e.code === 'KeyV') { autoOrbit = !autoOrbit; return; }
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') { setView(Number(e.code.slice(5)) - 1); return; }
    }
    if (isGameKey(e.code)) e.preventDefault();
    GAME.handleKey(e.code, true, e.repeat === true);
  });

  window.addEventListener('keyup', (e) => {
    if (isGameKey(e.code)) e.preventDefault();
    GAME.handleKey(e.code, false, false);
  });

  window.addEventListener('blur', () => {
    releaseAllInput();
    if (GAME.phase === 'PLAYING') GAME.pause();
  });

  canvas.addEventListener('mousedown', (e) => {
    if (GAME.phase !== 'PLAYING') return;
    if (e.button === 0) {
      e.preventDefault();
      requestLock();
      GAME.setFire(true);
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) GAME.setFire(false);
  });

  document.addEventListener('mousemove', (e) => {
    if (GAME.phase !== 'PLAYING') return;
    const dx = e.movementX || 0, dy = e.movementY || 0;
    if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;   // 丢弃锁定瞬间的跳变
    if (dx || dy) PLAYER.look(dx, dy, SENS);
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (locked) { lockHeld = true; lockAt = performance.now(); }
    else {
      const wasHeld = lockHeld;
      lockHeld = false;
      // Esc 退出指针锁时暂停（避免松开鼠标后被 BOT 单方面打死）；锁定后短暂失锁不暂停
      if (wasHeld && GAME.phase === 'PLAYING' && performance.now() - lockAt > 350) GAME.pause();
    }
  });

  const click = (id, fn) => {
    const node = document.getElementById(id);
    if (node) node.addEventListener('click', (e) => { e.preventDefault(); fn(); });
  };
  click('btn-start', () => { GAME.start(); requestLock(); });
  click('btn-view', () => { GAME.toView(); });
  click('btn-resume', () => { GAME.resume(); requestLock(); });
  click('btn-restart', () => { GAME.reset(); requestLock(); });
  click('btn-to-menu', () => { GAME.backToMenu(); releaseAllInput(); });
  click('btn-again', () => { GAME.reset(); requestLock(); });
  click('btn-menu-result', () => { GAME.backToMenu(); releaseAllInput(); });

  canvas.addEventListener('click', () => {
    if (GAME.phase === 'PLAYING') requestLock();
  });
}

// ---------------------------------------------------------------- 启动
function stage(fn, msg) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        if (msg) { const lm = document.getElementById('loader-msg'); if (lm) lm.textContent = msg; }
        fn();
        resolve();
      } catch (err) {
        console.error(err);
        window.__initError = String(err && err.stack || err);
        if (window.__errors) window.__errors.push('init: ' + window.__initError);
        const lm = document.getElementById('loader-msg');
        if (lm) { lm.textContent = '初始化出错: ' + (err && err.message || err); lm.style.color = '#ff8a7a'; }
        reject(err);
      }
    }, 25);
  });
}

(async function initApp() {
  try {
    window.__game = GAME;
    HUD.init();

    await stage(() => {}, '正在调配雨夜霓虹与匾额色彩…');
    await stage(() => { buildAllSceneGeometry(); }, '正在烘焙环境光与雨幕光锥…');
    await stage(() => {
      ensureFBOs();
      setView(0, true);
      bindGameControls();
      GAME.initMenu();
      camPhaseSeen = 'MENU';
      onPhaseCamera('MENU');
      syncHudDom(GAME.getState());
      renderFrame();
    });

    window.__app.ready = true;
    GAME.ready = true;

    const l = document.getElementById('loader');
    if (l) {
      l.classList.add('fade');
      setTimeout(() => { l.style.display = 'none'; }, 950);
    }
    requestAnimationFrame(loop);
  } catch (err) {
    // 错误已记录在 window.__errors / window.__initError
  }
})();
