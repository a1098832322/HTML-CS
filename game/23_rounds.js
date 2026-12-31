// ==== 23_rounds.js ====
// 回合与状态机（规格 §5.1）、确定性模拟推进（§5.11.5）、事件日志（§5.11.7）、验收接口（§5.11.1）
// 所有渲染以外的规则都在这里：reset/step/input/teleport/setPlayerHp/getState/snapshot/getLog/stats
'use strict';

const ROUND_TIME = 120.0;
const SIM_DT = 1 / 60;
const PITCH_LIMIT = 85 * Math.PI / 180;

const GAME = (() => {
  const DT = SIM_DT;
  const r4 = (v) => (typeof v === 'number' && isFinite(v)) ? Math.round(v * 1e4) / 1e4 : 0;
  const wrapDeg = (d) => { d = (d + 180) % 360; if (d < 0) d += 360; return d - 180; };

  let manualFlag = false;
  let stepCarry = 0;
  let sprintNoiseT = 0;

  const S = {
    phase: 'LOADING',                 // LOADING | MENU | VIEW | PLAYING | PAUSED | WIN | LOSE
    round: 0, seed: 777, roundSeed: 777, baseSeed: 777,
    steps: 0, elapsed: 0, result: null,
    session: { roundsPlayed: 0, roundsWon: 0, roundsLost: 0 },
    rng: null, log: [],
    stats: {
      shots: 0, hits: 0, headshots: 0, kills: 0, damageDealt: 0, damageTaken: 0,
      botShots: 0, botHits: 0, reloads: 0, frames: 0, simSeconds: 0,
    },
  };

  // 输入状态：真实键鼠与验收注入共用同一个对象（规格 §5.11.2）
  const INP = {
    forward: false, back: false, left: false, right: false,
    sprint: false, crouch: false, jump: false, fire: false,
    lookDX: 0, lookDY: 0, sens: 1,
  };

  const KEY_TO_INP = {
    KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
    KeyC: 'crouch', ControlLeft: 'crouch', ControlRight: 'crouch',
    Space: 'jump',
  };

  function logEvent(type, data) {
    const e = { t: r4(S.elapsed), type };
    if (data) for (const k in data) if (k !== 't' && k !== 'type') e[k] = data[k];
    S.log.push(e);
    return e;
  }

  function hudEvent(type, data) {
    if (typeof HUD !== 'undefined' && HUD && typeof HUD.onEvent === 'function') HUD.onEvent(type, data);
  }

  function syncHud() {
    if (typeof syncHudDom === 'function') syncHudDom(getState());
  }

  // ---------------------------------------------------------------- 事件出口
  function onPlayerEvent(type, payload) {
    if (type === 'shot') {
      const shot = payload;
      const P = PLAYER.S;
      S.stats.shots++;
      logEvent('shot', { ammo: P.ammo, spread: r4(shot.spreadDeg), pitch: r4(P.pitch), recoil: r4(P.recoilPitchDeg) });
      if (shot.hitBot) {
        const b = BOTS.bots[shot.botId];
        S.stats.hits++;
        if (shot.head) S.stats.headshots++;
        S.stats.damageDealt += shot.damage;
        logEvent('hit', {
          target: shot.botId, part: shot.head ? 'head' : 'body', dmg: r4(shot.damage),
          hpLeft: r4(b ? b.hp : 0), dist: r4(shot.hitDist), blocked: false,
        });
        if (shot.killed) {
          S.stats.kills++;
          logEvent('kill', { target: shot.botId, elapsed: r4(S.elapsed), byHead: !!shot.head });
        }
        hudEvent('hit', { botId: shot.botId, killed: !!shot.killed, head: !!shot.head, dmg: shot.damage });
      } else {
        logEvent('hit', {
          target: -1, part: 'world', dmg: 0, hpLeft: 0,
          dist: r4(shot.hitDist), blocked: !!shot.hitWorld,
        });
      }
      BOTS.hear(P.x, P.z, BOT_CFG.hearShot, S.rng);
      hudEvent('shot', shot);
    } else if (type === 'reloadStart') {
      logEvent('reload_start', {});
      hudEvent('reload_start');
    } else if (type === 'reloaded') {
      S.stats.reloads++;
      logEvent('reload_end', { take: payload });
    } else if (type === 'dry') {
      logEvent('dry', {});
    } else if (type === 'jump') {
      logEvent('jump', {});
    } else if (type === 'land') {
      logEvent('land', { fall: r4(payload) });
      if (payload > 3) BOTS.hear(PLAYER.S.x, PLAYER.S.z, BOT_CFG.hearLand, S.rng);
    }
  }

  // 22_bots.js 的 botShoot() 通过 GAME.emit('bot_shot', ...) 上报（唯一的 BOT 开火出口）
  function emit(type, payload) {
    if (type === 'bot_shot') {
      S.stats.botShots++;
      if (payload.hit) S.stats.botHits++;
      logEvent('bot_fire', { id: payload.id, hit: !!payload.hit, dist: payload.dist });
      hudEvent('bot_fire', payload);
      if (payload.hit) {
        const res = PLAYER.damage(payload.dmg);
        S.stats.damageTaken += res.dealt;
        logEvent('player_damaged', { hp: r4(PLAYER.S.hp), from: payload.id, dmg: r4(res.dealt), head: !!payload.head });
        hudEvent('player_damaged', { from: payload.id, dmg: res.dealt });
        if (!PLAYER.S.alive && S.phase === 'PLAYING') endRound('LOSE', 'KILLED');
      }
      return;
    }
    logEvent(type, payload);
  }

  // ---------------------------------------------------------------- 回合推进
  function gameUpdate(dt) {
    if (S.phase !== 'PLAYING') return;
    S.steps++;
    S.elapsed = S.steps / 60;
    S.stats.frames = S.steps;
    S.stats.simSeconds = S.steps / 60;

    PLAYER.update(dt, INP, S.rng, onPlayerEvent);
    BOTS.update(dt, S.rng, { player: PLAYER.S, elapsed: S.elapsed });

    if (PLAYER.S.sprinting) {
      sprintNoiseT -= dt;
      if (sprintNoiseT <= 0) { sprintNoiseT = 0.5; BOTS.hear(PLAYER.S.x, PLAYER.S.z, BOT_CFG.hearSprint, S.rng); }
    } else sprintNoiseT = 0;

    if (S.phase !== 'PLAYING') return;
    if (!PLAYER.S.alive) endRound('LOSE', 'KILLED');
    else if (BOTS.aliveCount() === 0) endRound('WIN', 'CLEAR');
    else if (S.elapsed >= ROUND_TIME - 1e-9) endRound('LOSE', 'TIMEOUT');
  }

  // 真实帧循环用的推进器：把 dt 切成 1/60 定长子步，单帧最多 3 步（规格 §6.3）
  function loopUpdate(dt) {
    if (S.phase !== 'PLAYING') { stepCarry = 0; return 0; }
    stepCarry += Math.min(Math.max(dt, 0), 0.05);
    let n = 0;
    while (stepCarry >= DT - 1e-9 && n < 3) {
      stepCarry -= DT;
      n++;
      gameUpdate(DT);
      if (S.phase !== 'PLAYING') { stepCarry = 0; break; }
    }
    if (n >= 3 && stepCarry > DT) stepCarry = DT;   // 丢弃积压，避免追帧螺旋
    return n;
  }

  function endRound(outcome, reason) {
    if (S.phase !== 'PLAYING') return;
    const prev = S.phase;
    const result = {
      outcome, reason,
      elapsed: r4(S.elapsed),
      hpLeft: Math.max(0, Math.round(PLAYER.S.hp)),
      kills: S.stats.kills,
    };
    S.result = result;
    S.phase = outcome;
    if (outcome === 'WIN') S.session.roundsWon += 1; else S.session.roundsLost += 1;
    stepCarry = 0;
    INP.fire = false;
    logEvent('phase', { from: prev, to: outcome });
    logEvent('round_end', { result: outcome, reason, elapsed: result.elapsed, hpLeft: result.hpLeft, kills: result.kills });
    hudEvent('round_end', result);
    syncHud();
  }

  function reset(seed, opts) {
    opts = opts || {};
    const prevPhase = S.phase;

    if (opts.newSession === true) S.session = { roundsPlayed: 0, roundsWon: 0, roundsLost: 0 };
    S.session.roundsPlayed += 1;
    S.round = S.session.roundsPlayed;
    S.roundSeed = (seed !== undefined && seed !== null) ? (seed >>> 0) : ((S.baseSeed + S.session.roundsPlayed) >>> 0);
    S.seed = S.roundSeed;
    S.rng = mulberry32(S.roundSeed);

    S.steps = 0; S.elapsed = 0; S.result = null;
    stepCarry = 0; sprintNoiseT = 0;
    for (const k in S.stats) S.stats[k] = 0;

    for (const k in INP) if (typeof INP[k] === 'boolean') INP[k] = false;
    INP.lookDX = 0; INP.lookDY = 0;

    PLAYER.reset(ARENA.PLAYER_SPAWN);
    BOTS.reset(S.rng, 4);
    S.phase = 'PLAYING';

    logEvent('round_start', {
      seed: S.seed, round: S.round,
      playerPos: [r4(PLAYER.S.x), r4(PLAYER.S.z)],
      bots: BOTS.bots.map((b) => [r4(b.x), r4(b.z)]),
    });
    if (prevPhase === 'WIN' || prevPhase === 'LOSE') logEvent('restart', { round: S.round, seed: S.seed });
    logEvent('phase', { from: prevPhase, to: 'PLAYING' });

    hudEvent('reset');
    syncHud();
    return getState();
  }

  // 验收/自动化用的手动推进（规格 §5.11.5）
  function step(seconds) {
    if (!(seconds > 0)) { syncHud(); return getState(); }
    stepCarry += seconds;
    let guard = 0;
    while (stepCarry >= DT - 1e-9 && guard < 300000) {
      stepCarry -= DT;
      guard++;
      gameUpdate(DT);
      if (S.phase !== 'PLAYING') { stepCarry = 0; break; }
    }
    syncHud();
    return getState();
  }

  // ---------------------------------------------------------------- 阶段切换
  // 初始化完成后由 26_boot 调用：LOADING → MENU（phase 只读，外部不得直接赋值）
  function initMenu() {
    if (S.phase !== 'LOADING') return getState();
    S.phase = 'MENU';
    logEvent('phase', { from: 'LOADING', to: 'MENU' });
    syncHud();
    return getState();
  }

  function start() {
    if (S.phase === 'PLAYING' || S.phase === 'PAUSED') return getState();
    return reset();
  }

  function pause() {
    if (S.phase !== 'PLAYING') return getState();
    S.phase = 'PAUSED';
    INP.fire = false;
    stepCarry = 0;
    logEvent('phase', { from: 'PLAYING', to: 'PAUSED' });
    syncHud();
    return getState();
  }

  function resume() {
    if (S.phase !== 'PAUSED') return getState();
    S.phase = 'PLAYING';
    stepCarry = 0;
    logEvent('phase', { from: 'PAUSED', to: 'PLAYING' });
    syncHud();
    return getState();
  }

  function backToMenu() {
    const prev = S.phase;
    for (const k in INP) if (typeof INP[k] === 'boolean') INP[k] = false;
    S.phase = 'MENU';
    stepCarry = 0;
    logEvent('phase', { from: prev, to: 'MENU' });
    syncHud();
    return getState();
  }

  function toView() {
    const prev = S.phase;
    for (const k in INP) if (typeof INP[k] === 'boolean') INP[k] = false;
    S.phase = 'VIEW';
    stepCarry = 0;
    logEvent('phase', { from: prev, to: 'VIEW' });
    autoOrbit = false;
    setView(0, true);
    syncHud();
    return getState();
  }

  // ---------------------------------------------------------------- 输入注入
  const KEY_FOR_CODE = {
    KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyR: 'r', KeyC: 'c', KeyH: 'h',
    Space: ' ', Enter: 'Enter', Escape: 'Escape', ShiftLeft: 'Shift', ShiftRight: 'Shift',
    ControlLeft: 'Control', ControlRight: 'Control', Digit1: '1', Digit2: '2', Digit3: '3',
  };

  // 与真实键盘完全等价：派发 KeyboardEvent 到当前焦点（冒泡到 window 上的同一个处理函数）
  function keyInject(code, down) {
    const target = (typeof document !== 'undefined')
      ? (document.activeElement || document.body)
      : null;
    if (!target || typeof target.dispatchEvent !== 'function') return false;
    const key = KEY_FOR_CODE[code] || (code && code.indexOf('Key') === 0 ? code.slice(3).toLowerCase() : code);
    target.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {
      code: code, key: key, bubbles: true, cancelable: true,
    }));
    return true;
  }

  // 真实键盘事件与注入共用的处理函数
  function handleKey(code, down, repeat) {
    const prop = KEY_TO_INP[code];
    if (prop) INP[prop] = !!down;
    if (!down || repeat) return;
    switch (code) {
      case 'KeyR':
        if (S.phase === 'PLAYING' || S.phase === 'PAUSED' || S.phase === 'WIN' || S.phase === 'LOSE') reset();
        break;
      case 'Enter':
        if (S.phase === 'WIN' || S.phase === 'LOSE') reset();
        break;
      case 'Escape':
        if (S.phase === 'PLAYING') pause();
        else if (S.phase === 'PAUSED') resume();
        break;
      default: break;
    }
  }

  // 与 mousedown/mouseup 左键共用的开火开关
  function setFire(down) {
    if (down) { if (S.phase !== 'PLAYING') return false; INP.fire = true; }
    else INP.fire = false;
    return true;
  }

  // 增量视角注入（规格 §5.11.2：yaw 弧度→度，pitch 弧度，夹紧 ±85°，不乘 dt、不按灵敏度缩放）
  function lookRad(dxRad, dyRad) {
    const P = PLAYER.S;
    if (dxRad) {
      P.yawDeg += dxRad * 180 / Math.PI;
      if (P.yawDeg > 360 || P.yawDeg < -360) P.yawDeg = ((P.yawDeg % 360) + 360) % 360;
    }
    if (dyRad) {
      P.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, P.pitch + dyRad));
    }
    return { yaw: r4(wrapDeg(P.yawDeg)), pitch: r4(P.pitch) };
  }

  // ---------------------------------------------------------------- 摆位与数值注入
  function teleport(x, z, yawDeg) {
    const P = PLAYER.S;
    const cx = Math.max(-20, Math.min(20, x));
    const cz = Math.max(-20, Math.min(20, z));
    if (ARENA.blocked(cx, cz)) return false;
    P.x = cx; P.z = cz;
    P.y = ARENA.groundY(cx, cz);
    P.vx = 0; P.vz = 0; P.vy = 0; P.onGround = true;
    if (yawDeg !== undefined && yawDeg !== null) P.yawDeg = yawDeg;
    P.pitch = 0;
    logEvent('player_teleport', { x: r4(cx), z: r4(cz), yaw: r4(wrapDeg(P.yawDeg)) });
    return true;
  }

  function teleportBot(id, x, z, yawDeg) {
    const b = BOTS.bots[id | 0];
    if (!b || b.alive === false) return false;
    const cx = Math.max(-20, Math.min(20, x));
    const cz = Math.max(-20, Math.min(20, z));
    if (ARENA.blocked(cx, cz)) return false;
    const P = PLAYER.S;
    b.x = cx; b.z = cz;
    b.y = ARENA.groundY(cx, cz);
    b.yawDeg = (yawDeg === undefined || yawDeg === null)
      ? Math.atan2(P.x - cx, P.z - cz) * 180 / Math.PI
      : yawDeg;
    b.path = null; b.pathIdx = 0; b.pathGoalX = 1e9; b.pathGoalZ = 1e9;
    b.patrolTarget = null; b.lastKnown = null;
    b.state = 'PATROL'; b.stateT = 0; b.repathT = 0; b.reactionT = 0;
    b.burstLeft = 0; b.burstT = 0; b.cooldownT = 0; b.strafeT = 0; b.waitT = 0;
    logEvent('bot_teleport', { id: b.id, x: r4(cx), z: r4(cz), yaw: r4(wrapDeg(b.yawDeg)) });
    return true;
  }

  function setPlayerHp(n) {
    const P = PLAYER.S;
    P.hp = Math.max(0, Math.min(100, Math.round(n)));
    if (P.hp <= 0) {
      P.hp = 0; P.alive = false;
      if (S.phase === 'PLAYING') endRound('LOSE', 'KILLED');
    } else {
      P.alive = true;
    }
    syncHud();
    return P.hp;
  }

  function damagePlayer(n) {
    const res = PLAYER.damage(n);
    S.stats.damageTaken += res.dealt;
    logEvent('player_damaged', { hp: r4(PLAYER.S.hp), from: null, dmg: r4(res.dealt) });
    if (!PLAYER.S.alive && S.phase === 'PLAYING') endRound('LOSE', 'KILLED');
    return PLAYER.S.hp;
  }

  function setBotHp(id, n) {
    const b = BOTS.bots[id | 0];
    if (!b) return null;
    b.hp = Math.max(1, Math.min(BOT_CFG.hp, Math.round(n)));
    return b.hp;
  }

  function setBotFrozen(id, flag) {
    const b = BOTS.bots[id | 0];
    if (!b) return false;
    b.frozen = !!flag;
    logEvent('bot_frozen', { id: b.id, flag: !!flag });
    return true;
  }

  // ---------------------------------------------------------------- 观察接口
  function playerView(full) {
    const P = PLAYER.S;
    const o = {
      alive: !!P.alive,
      x: r4(P.x), y: r4(P.y), z: r4(P.z),
      yaw: r4(wrapDeg(P.yawDeg)), pitch: r4(P.pitch),
      hp: r4(P.hp), ammo: P.ammo, reserve: P.reserve,
      reloading: !!P.reloading, grounded: !!P.onGround,
      spreadDeg: r4(PLAYER.currentSpreadDeg()), recoilPitchDeg: r4(P.recoilPitchDeg),
    };
    if (full) { o.vx = r4(P.vx); o.vz = r4(P.vz); }
    return o;
  }

  function botView(b, full) {
    const o = {
      id: b.id, alive: !!b.alive, frozen: !!b.frozen, state: b.state,
      x: r4(b.x), y: r4(b.y), z: r4(b.z), hp: r4(b.hp), yaw: r4(wrapDeg(b.yawDeg)),
    };
    if (full) o.lastKnownPlayer = b.lastKnown ? { x: r4(b.lastKnown.x), z: r4(b.lastKnown.z) } : null;
    return o;
  }

  function statsCopy() {
    const o = {};
    for (const k in S.stats) o[k] = S.stats[k];
    return o;
  }

  function getState() {
    return {
      phase: S.phase,
      seed: S.seed,
      round: S.round,
      elapsed: r4(S.elapsed),
      session: {
        roundsPlayed: S.session.roundsPlayed,
        roundsWon: S.session.roundsWon,
        roundsLost: S.session.roundsLost,
      },
      player: playerView(true),
      bots: BOTS.bots.map((b) => botView(b, true)),
      result: S.result ? {
        outcome: S.result.outcome, reason: S.result.reason,
        elapsed: S.result.elapsed, hpLeft: S.result.hpLeft, kills: S.result.kills,
      } : null,
      stats: statsCopy(),
      logHead: S.log.length,
    };
  }

  // 判等子集：不含 session/round/logHead（规格 §5.11.4）
  function snapshot() {
    return {
      phase: S.phase,
      seed: S.seed,
      elapsed: r4(S.elapsed),
      player: playerView(false),
      bots: BOTS.bots.map((b) => botView(b, false)),
      result: S.result ? {
        outcome: S.result.outcome, reason: S.result.reason,
        elapsed: S.result.elapsed, hpLeft: S.result.hpLeft, kills: S.result.kills,
      } : null,
      stats: statsCopy(),
    };
  }

  function getLog(n) {
    const len = S.log.length;
    const cnt = (n === undefined || n === null) ? 200 : (n | 0);
    const from = (cnt <= 0) ? 0 : Math.max(0, len - cnt);
    const out = [];
    for (let i = from; i < len; i++) out.push(Object.assign({}, S.log[i]));
    return out;
  }

  const api = {
    ready: false,
    reset, step, gameUpdate, loopUpdate, initMenu, start, pause, resume, backToMenu, toView, endRound, emit,
    getState, snapshot, getLog,
    teleport, teleportBot, setPlayerHp, damagePlayer, setBotHp, setBotFrozen,
    input: { key: keyInject, look: lookRad, fire: setFire },
    setFire, handleKey,
    arena: {
      debug: () => ARENA.debug(),
      groundY: (x, z) => ARENA.groundY(x, z),
      blocked: (x, z, r) => ARENA.blocked(x, z, r),
      lineBlocked: (x0, z0, x1, z1, y0, y1) => ARENA.lineBlocked(x0, z0, x1, z1, y0, y1),
    },
    get manual() { return manualFlag; },
    set manual(v) { manualFlag = !!v; stepCarry = 0; },
    get phase() { return S.phase; },
    get round() { return S.round; },
    get seed() { return S.seed; },
    get elapsed() { return r4(S.elapsed); },
    get stats() { return S.stats; },
    get session() { return S.session; },
    get result() { return S.result; },
    _S: S,
    _INP: INP,
  };

  return api;
})();

if (typeof window !== 'undefined') window.GAME = GAME;
