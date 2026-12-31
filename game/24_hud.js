// ==== 24_hud.js ====
// HUD：DOM 状态同步（规格 §5.11.5 / §5.11.6）、2D 命中与受击反馈、准星/枪身/击杀提示
// 只做展示；所有数值都来自 GAME.getState()，不回写模拟。
'use strict';

const HUD = (() => {
  const $ = (id) => document.getElementById(id);
  const el = {};
  const textCache = Object.create(null);
  const visCache = Object.create(null);

  const fx = {
    hitT: 0, hitKillT: 0, dmgT: 0, dmgAngle: 0, flashT: 0, recoil: 0,
    tracers: [], muzzleT: 0,
  };

  let ov = null, ctx = null, ovW = 0, ovH = 0, ovDpr = 1;
  let ready = false;

  const IDS = {
    hud: 'hud', hp: 'hud-hp', ammo: 'hud-ammo', bots: 'hud-bots', timer: 'hud-timer', round: 'hud-round',
    crosshair: 'hud-crosshair', hitmarker: 'hud-hitmarker', damage: 'hud-damage', killfeed: 'hud-killfeed',
    hint: 'hud-hint', weapon: 'hud-weapon', hpbar: 'hud-hpbar',
    screenMenu: 'screen-menu', screenPause: 'screen-pause', screenResult: 'screen-result',
    resultTitle: 'result-title', resultDetail: 'result-detail',
    btnStart: 'btn-start', btnView: 'btn-view', btnResume: 'btn-resume', btnRestart: 'btn-restart',
    btnToMenu: 'btn-to-menu', btnAgain: 'btn-again', btnMenuResult: 'btn-menu-result',
  };

  function cache() {
    for (const k in IDS) el[k] = $(IDS[k]);
    ov = $('overlay');
    if (ov) ctx = ov.getContext('2d');
    ready = !!(el.hud && el.hp && el.bots && el.screenResult);
  }

  function show(node, on) {
    if (!node) return;
    const key = node.id || node;
    if (visCache[key] === on) return;
    visCache[key] = on;
    node.hidden = !on;
  }

  function setText(key, node, str) {
    if (!node) return;
    if (textCache[key] === str) return;
    textCache[key] = str;
    node.textContent = str;
  }

  function setStyle(key, node, prop, val) {
    if (!node) return;
    if (textCache[key] === val) return;
    textCache[key] = val;
    node.style[prop] = val;
  }

  function setVar(key, node, name, val) {
    if (!node) return;
    if (textCache[key] === val) return;
    textCache[key] = val;
    node.style.setProperty(name, val);
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60), r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  // ---------------------------------------------------------------- DOM 同步
  function sync(state) {
    if (!ready) cache();
    if (!ready || !state) return;
    const ph = state.phase;
    const p = state.player;

    show(el.hud, ph === 'PLAYING' || ph === 'PAUSED' || ph === 'WIN' || ph === 'LOSE');
    show(el.screenMenu, ph === 'MENU');
    show(el.screenPause, ph === 'PAUSED');
    show(el.screenResult, ph === 'WIN' || ph === 'LOSE');

    setText('hp', el.hp, String(Math.max(0, Math.round(p.hp))));
    setText('ammo', el.ammo, p.reloading ? '换弹中…' : (p.ammo + ' / ' + p.reserve));
    let alive = 0;
    for (const b of state.bots) if (b.alive) alive++;
    setText('bots', el.bots, '剩余 BOT ' + alive);
    setText('timer', el.timer, fmtTime(120 - state.elapsed));
    setText('round', el.round, '回合 ' + state.round);

    if (el.hpbar) setStyle('hpbar', el.hpbar, 'width', Math.max(0, Math.min(100, p.hp)) + '%');
    if (el.crosshair) {
      setVar('gap', el.crosshair, '--gap', (4 + Math.max(0, p.spreadDeg) * 2.2).toFixed(1) + 'px');
      setStyle('crossop', el.crosshair, 'opacity', p.reloading && ph === 'PLAYING' ? '0.35' : '1');
    }
    if (el.damage) {
      const low = Math.max(0, Math.min(1, (40 - p.hp) / 40));
      const o = Math.max(fx.dmgT > 0 ? Math.min(0.85, fx.dmgT * 1.6) : 0, low * 0.42);
      setStyle('dmg', el.damage, 'opacity', o.toFixed(2));
    }
    if (el.hitmarker) {
      setStyle('hm', el.hitmarker, 'opacity', (fx.hitT > 0 ? Math.min(1, fx.hitT / 0.18) : 0).toFixed(2));
      if (el.hitmarker) el.hitmarker.classList.toggle('kill', fx.hitKillT > 0);
    }
    if (el.weapon) {
      const kick = (fx.recoil * 10).toFixed(1);
      setStyle('wpkick', el.weapon, 'transform', 'translate3d(0,' + kick + 'px,0)');
    }
    if (el.hint) {
      const HINTS = {
        MENU: '', VIEW: '拍照模式 · 仅供观赏（1 / 2 / 3 切视角，V 自动环绕）',
        PLAYING: '', PAUSED: '已暂停', WIN: '', LOSE: '',
      };
      setText('hint', el.hint, HINTS[ph] === undefined ? '' : HINTS[ph]);
    }

    if (ph === 'WIN' || ph === 'LOSE') {
      const r = state.result || { outcome: ph, reason: '', elapsed: state.elapsed, hpLeft: p.hp, kills: 0 };
      let title, detail;
      if (r.outcome === 'WIN') {
        title = '回合胜利 · 园区清空';
        detail = '用时 ' + r.elapsed.toFixed(1) + 's ｜ 击杀 ' + r.kills + ' ｜ 剩余生命 ' + r.hpLeft;
      } else if (r.reason === 'TIMEOUT') {
        title = '回合失败 · 超时';
        detail = '120s 内未清空 BOT，剩余 ' + alive + ' 个 ｜ 击杀 ' + r.kills + ' ｜ 剩余生命 ' + r.hpLeft;
      } else {
        title = '回合失败 · 被击倒';
        detail = '存活 ' + r.elapsed.toFixed(1) + 's ｜ 击杀 ' + r.kills + ' ｜ 剩余 BOT ' + alive;
      }
      setText('rtitle', el.resultTitle, title);
      setText('rdetail', el.resultDetail, detail);
    }
  }

  // ---------------------------------------------------------------- 事件反馈
  function pushFeed(text, kind) {
    if (!el.killfeed) return;
    const row = document.createElement('div');
    row.className = 'feed-row ' + (kind || '');
    row.textContent = text;
    el.killfeed.appendChild(row);
    while (el.killfeed.childElementCount > 5) el.killfeed.removeChild(el.killfeed.firstChild);
    setTimeout(() => { if (row.parentNode) row.parentNode.removeChild(row); }, 3200);
  }

  function onEvent(type, data) {
    if (type === 'shot') {
      fx.recoil = 1; fx.flashT = 0.06; fx.muzzleT = 0.055;
      if (data && data.hitPoint) fx.tracers.push({ end: data.hitPoint.slice(), t: 0, life: 0.075, hit: !!data.hitBot });
      if (fx.tracers.length > 8) fx.tracers.shift();
    } else if (type === 'hit') {
      fx.hitT = 0.18;
      if (data && data.killed) { fx.hitKillT = 0.32; pushFeed('击倒 BOT ' + (data.botId + 1) + (data.head ? '（爆头）' : ''), 'kill'); }
    } else if (type === 'player_damaged') {
      fx.dmgT = 0.45;
      const b = (typeof BOTS !== 'undefined' && data && data.from !== null && data.from !== undefined)
        ? BOTS.bots[data.from | 0] : null;
      if (b) {
        const P = PLAYER.S;
        fx.dmgAngle = Math.atan2(b.x - P.x, b.z - P.z) * 180 / Math.PI - P.yawDeg;
      } else fx.dmgAngle = 0;
    } else if (type === 'round_end') {
      pushFeed(data && data.outcome === 'WIN' ? '回合胜利' : '回合失败', data && data.outcome === 'WIN' ? 'win' : 'lose');
    } else if (type === 'reset') {
      fx.hitT = fx.dmgT = fx.flashT = fx.recoil = fx.muzzleT = 0;
      fx.tracers.length = 0;
      if (el.killfeed) el.killfeed.textContent = '';
    }
  }

  // ---------------------------------------------------------------- 2D 覆盖层
  function resizeOverlay() {
    if (!ov || !ctx) return;
    const w = ov.clientWidth || 1, h = ov.clientHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === ovW && h === ovH && dpr === ovDpr) return;
    ovW = w; ovH = h; ovDpr = dpr;
    ov.width = Math.round(w * dpr);
    ov.height = Math.round(h * dpr);
  }

  function project(wx, wy, wz) {
    const W = ovW || 1, H = ovH || 1;
    const P = M4.perspective(camCur.fov, W / H, NEAR, FAR);
    const V = M4.lookAt(camCur.pos, camCur.target, [0, 1, 0]);
    const m = M4.mul(P, V);
    const cx = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
    const cy = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
    const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
    if (cw <= 0.05) return null;
    return { x: (cx / cw * 0.5 + 0.5) * W, y: (1 - (cy / cw * 0.5 + 0.5)) * H };
  }

  function frame(dt, state) {
    if (!ready) return;
    fx.hitT = Math.max(0, fx.hitT - dt);
    fx.hitKillT = Math.max(0, fx.hitKillT - dt);
    fx.dmgT = Math.max(0, fx.dmgT - dt);
    fx.flashT = Math.max(0, fx.flashT - dt);
    fx.muzzleT = Math.max(0, fx.muzzleT - dt);
    fx.recoil = Math.max(0, fx.recoil - dt * 7.5);
    for (const t of fx.tracers) t.t += dt;
    while (fx.tracers.length && fx.tracers[0].t > fx.tracers[0].life) fx.tracers.shift();

    if (!ctx) return;
    resizeOverlay();
    if (!ovW || !ovH) return;
    ctx.setTransform(ovDpr, 0, 0, ovDpr, 0, 0);
    ctx.clearRect(0, 0, ovW, ovH);

    const playing = state && state.phase === 'PLAYING';
    if (!playing && state && state.phase !== 'PAUSED') return;

    const cx = ovW / 2, cy = ovH / 2;

    // 1. 弹道曳光（枪口 → 命中点）
    if (state && state.player.alive) {
      const eye = PLAYER.eyePos();
      const f = PLAYER.forward();
      const yaw = PLAYER.S.yawDeg * Math.PI / 180;
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const mx = eye[0] + f[0] * 0.42 + rx * 0.16, my = eye[1] + f[1] * 0.42 - 0.14, mz = eye[2] + f[2] * 0.42 + rz * 0.16;
      for (const tr of fx.tracers) {
        const a = project(mx, my, mz);
        const b = project(tr.end[0], tr.end[1], tr.end[2]);
        if (!a || !b) continue;
        const k = 1 - tr.t / tr.life;
        ctx.save();
        ctx.globalAlpha = Math.max(0, k) * (tr.hit ? 0.95 : 0.55);
        ctx.strokeStyle = tr.hit ? '#ffd98a' : '#bfe3ff';
        ctx.lineWidth = tr.hit ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. 枪口火焰（玩家）
    if (fx.muzzleT > 0) {
      const k = fx.muzzleT / 0.055;
      const gx = cx + ovW * 0.17, gy = ovH * 0.86;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 130 * k);
      g.addColorStop(0, 'rgba(255,236,170,' + (0.85 * k).toFixed(3) + ')');
      g.addColorStop(0.35, 'rgba(255,170,70,' + (0.34 * k).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,120,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(gx - 140, gy - 140, 280, 280);
    }

    // 3. 受击方向弧（低血量红晕与受击红闪由 #hud-damage 负责；命中标记由 #hud-hitmarker 负责）
    if (fx.dmgT > 0) {
      const a = Math.min(1, fx.dmgT / 0.45);
      const ang = (fx.dmgAngle - 90) * Math.PI / 180;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(255,90,70,' + (0.9 * a).toFixed(3) + ')';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(ovW, ovH) * 0.22, -0.34, 0.34);
      ctx.stroke();
      ctx.restore();
    }
  }

  function init() { cache(); resizeOverlay(); }

  return { init, sync, onEvent, frame, pushFeed, get elements() { return el; } };
})();

function syncHudDom(state) { HUD.sync(state); }
