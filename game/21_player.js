// ==== 21_player.js ====
// 第一人称玩家控制器（规格 §5.3 / §5.4 / §5.5）：移动、碰撞、跳跃、瞄准、射击、换弹
'use strict';

const WEAPON = {
  magSize: 30, reserveStart: 120, interval: 0.10,        // 600 RPM
  dmgBody: 22, dmgHead: 34,
  falloffStart: 14, falloffEnd: 28, falloffMin: 0.7,
  reloadTime: 1.8, maxRange: 80,
  spreadStatic: 1.2, spreadMove: 2.2, spreadAir: 4.0, spreadCrouch: 0.8, spreadCrouchMul: 0.7,
  bloomPerShot: 0.35, bloomMax: 4.5, bloomRecover: 8.0, bloomDelay: 0.30,
  recoilPitchPerShot: 0.55, recoilPitchMax: 6.0, recoilYawPerShot: 0.35, recoilRecover: 8.0, recoilDelay: 0.25,
};

const PLAYER = (() => {
  const EYE = 1.62, EYE_CROUCH = 1.05, RADIUS = 0.32;
  const WALK = 4.0, SPRINT = 6.0, ACCEL = 40.0, AIR_ACCEL = 24.0, GRAVITY = 18.0, JUMP_V = 5.2;
  const PITCH_LIMIT = 85 * Math.PI / 180;
  const DEG = Math.PI / 180;

  const S = {
    x: 0, z: 12, y: 0.12, vx: 0, vz: 0, vy: 0, onGround: true,
    yawDeg: 180, pitch: 0,          // pitch 为弧度（向上为正）
    hp: 100, alive: true,
    ammo: WEAPON.magSize, reserve: WEAPON.reserveStart,
    reloading: false, reloadLeft: 0,
    fireCooldown: 0, sinceShot: 99, sinceDry: 99,
    bloom: 0, recoilPitchDeg: 0, recoilYawDeg: 0,
    speed: 0, sprinting: false, crouching: false, eye: EYE,
    jumpLandedT: 0,
  };

  function reset(spawn) {
    S.x = spawn.x; S.z = spawn.z; S.y = ARENA.groundY(spawn.x, spawn.z);
    S.vx = S.vz = S.vy = 0; S.onGround = true;
    S.yawDeg = spawn.yaw; S.pitch = 0;
    S.hp = 100; S.alive = true;
    S.ammo = WEAPON.magSize; S.reserve = WEAPON.reserveStart;
    S.reloading = false; S.reloadLeft = 0;
    S.fireCooldown = 0; S.sinceShot = 99; S.sinceDry = 99; S.sinceShot = 99;
    S.bloom = 0; S.recoilPitchDeg = 0; S.recoilYawDeg = 0;
    S.speed = 0; S.sprinting = false; S.crouching = false; S.eye = EYE; S.jumpLandedT = 0;
  }

  function eyeHeight() { return S.crouching ? EYE_CROUCH : EYE; }
  function eyePos() { return [S.x, S.y + eyeHeight(), S.z]; }

  // 相机前向（yaw 约定：0=+Z，90=+X，180=-Z；出生 yaw=180 面向 -Z；右向 = +90° 即 [cos, -sin]）
  function forward() {
    const yaw = S.yawDeg * DEG, pitch = S.pitch;
    const cp = Math.cos(pitch);
    return [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
  }

  function look(dxPx, dyPx, sens) {
    const k = 0.0025 * (sens === undefined ? 1 : sens);
    S.yawDeg += dxPx * k / DEG;
    S.pitch -= dyPx * k;
    if (S.pitch > PITCH_LIMIT) S.pitch = PITCH_LIMIT;
    if (S.pitch < -PITCH_LIMIT) S.pitch = -PITCH_LIMIT;
    if (S.yawDeg > 360 || S.yawDeg < -360) S.yawDeg = ((S.yawDeg % 360) + 360) % 360;
  }

  // 轴分离 + 台阶容差碰撞
  function tryMove(nx, nz) {
    const stepOk = (ox, oz, tx, tz) => {
      if (ARENA.blocked(tx, tz, RADIUS)) return false;
      const gyNew = ARENA.groundY(tx, tz);
      const rise = gyNew - S.y;
      if (rise > ARENA.STEP_MAX && S.vy <= 0.01) return false;
      return true;
    };
    let movedX = false, movedZ = false;
    if (nx !== S.x && stepOk(S.x, S.z, nx, S.z)) { S.x = nx; movedX = true; }
    if (nz !== S.z && stepOk(S.x, S.z, S.x, nz)) { S.z = nz; movedZ = true; }
    return movedX || movedZ;
  }

  // 单条射线命中：世界最近 vs BOT 最近（BOTS.raycast 由 22_bots.js 提供）
  function shootOnce(rng) {
    const eye = eyePos();
    const f = forward();
    // 右手/上方向，用于扩散锥偏移
    const yaw = S.yawDeg * DEG;
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const up0 = [0, 1, 0];
    const spreadDeg = currentSpreadDeg();
    const ang = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * spreadDeg * DEG;
    // dir = normalize(f + tan(rad)*(right*cos(ang) + up*sin(ang)))
    const t = Math.tan(rad);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let dx = f[0] + t * (right[0] * ca + up0[0] * sa);
    let dy = f[1] + t * (right[1] * ca + up0[1] * sa);
    let dz = f[2] + t * (right[2] * ca + up0[2] * sa);
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;

    const far = [eye[0] + dx * WEAPON.maxRange, eye[1] + dy * WEAPON.maxRange, eye[2] + dz * WEAPON.maxRange];
    const tw = ARENA.raycastWorld(eye[0], eye[1], eye[2], far[0], far[1], far[2]);
    const tWorld = tw >= 0 ? tw * WEAPON.maxRange : WEAPON.maxRange;
    const bh = (typeof BOTS !== 'undefined') ? BOTS.raycast(eye[0], eye[1], eye[2], dx, dy, dz, Math.min(tWorld, WEAPON.maxRange)) : null;

    const shot = {
      index: 0, spreadDeg, origin: eye, dir: [dx, dy, dz],
      hitBot: false, botId: -1, head: false, damage: 0, killed: false,
      hitDist: tWorld, hitPoint: [eye[0] + dx * tWorld, eye[1] + dy * tWorld, eye[2] + dz * tWorld],
      hitWorld: tw >= 0,
    };
    if (bh) {
      const dist = bh.t;
      const y = eye[1] + dy * dist;
      const head = y > (bh.bot.y + 1.55);
      const falloff = dist <= WEAPON.falloffStart ? 1
        : (dist >= WEAPON.falloffEnd ? WEAPON.falloffMin
          : 1 - (1 - WEAPON.falloffMin) * (dist - WEAPON.falloffStart) / (WEAPON.falloffEnd - WEAPON.falloffStart));
      const dmg = (head ? WEAPON.dmgHead : WEAPON.dmgBody) * falloff;
      shot.hitBot = true; shot.botId = bh.bot.id; shot.head = head; shot.damage = dmg;
      shot.hitDist = dist;
      shot.hitPoint = [eye[0] + dx * dist, y, eye[2] + dz * dist];
      const res = BOTS.damage(bh.bot, dmg, head, shot);
      shot.killed = res.killed;
      shot.damage = res.dealt;
    }
    return shot;
  }

  function currentSpreadDeg() {
    let base;
    if (!S.onGround) base = WEAPON.spreadAir;
    else if (S.crouching) base = WEAPON.spreadCrouch;
    else if (S.speed > 0.6) base = WEAPON.spreadMove;
    else base = WEAPON.spreadStatic;
    let s = (base + S.bloom) * (S.crouching ? WEAPON.spreadCrouchMul : 1);
    return Math.min(Math.max(s, 0), 12);
  }

  // 主更新：dt 为子步长（1/60）
  function update(dt, inp, rng, onEvent) {
    if (!S.alive) return;
    // ---- 视角 ----
    if (inp.lookDX || inp.lookDY) look(inp.lookDX || 0, inp.lookDY || 0, inp.sens);
    inp.lookDX = 0; inp.lookDY = 0;

    // ---- 蹲/冲刺 ----
    S.crouching = !!inp.crouch && S.onGround;
    const wantFwd = (inp.forward ? 1 : 0) - (inp.back ? 1 : 0);
    const wantRight = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    S.sprinting = !!inp.sprint && wantFwd > 0 && !S.crouching && S.onGround;

    // ---- 期望速度（相对朝向）----
    const yaw = S.yawDeg * DEG;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);   // forward（水平）
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);  // right（水平）
    let wishX = 0, wishZ = 0;
    const baseSpeed = S.sprinting ? SPRINT : WALK;
    const fMul = wantFwd < 0 ? 0.8 : 1.0;
    const sMul = 0.85;
    const cMul = S.crouching ? 0.55 : 1.0;
    wishX = fx * wantFwd * fMul * baseSpeed * cMul + rx * wantRight * sMul * baseSpeed * cMul;
    wishZ = fz * wantFwd * fMul * baseSpeed * cMul + rz * wantRight * sMul * baseSpeed * cMul;
    // 斜向合速度归一到 baseSpeed
    const wlen = Math.hypot(wishX, wishZ);
    const maxSpd = baseSpeed * cMul;
    if (wlen > maxSpd && wlen > 1e-6) { wishX = wishX / wlen * maxSpd; wishZ = wishZ / wlen * maxSpd; }

    // 加速度/摩擦（松键用同加速度急停）
    const acc = S.onGround ? ACCEL : AIR_ACCEL;
    let dvx = wishX - S.vx, dvz = wishZ - S.vz;
    const dvl = Math.hypot(dvx, dvz);
    const maxDv = acc * dt;
    if (dvl > maxDv && dvl > 1e-6) { dvx = dvx / dvl * maxDv; dvz = dvz / dvl * maxDv; }
    S.vx += dvx; S.vz += dvz;

    // ---- 跳跃 ----
    if (inp.jump && S.onGround) { S.vy = JUMP_V; S.onGround = false; if (onEvent) onEvent('jump'); }

    // ---- 位移 + 碰撞 ----
    tryMove(S.x + S.vx * dt, S.z + S.vz * dt);
    // 越界硬夹取
    S.x = Math.max(-ARENA.BOUND + RADIUS, Math.min(ARENA.BOUND - RADIUS, S.x));
    S.z = Math.max(-ARENA.BOUND + RADIUS, Math.min(ARENA.BOUND - RADIUS, S.z));

    // ---- 垂直 ----
    const gy = ARENA.groundY(S.x, S.z);
    if (S.onGround) {
      if (gy < S.y - 0.02) { S.onGround = false; }       // 走下台阶/桥面 → 开始下落
      else S.y = gy;
    }
    if (!S.onGround) {
      S.vy -= GRAVITY * dt;
      S.y += S.vy * dt;
      if (S.y <= gy && S.vy <= 0) {
        const fall = -S.vy;
        S.y = gy; S.vy = 0; S.onGround = true;
        S.jumpLandedT = 0.12;
        if (onEvent) onEvent('land', fall);
      }
    }
    S.speed = Math.hypot(S.vx, S.vz);
    S.eye = eyeHeight();

    // ---- 武器 ----
    S.fireCooldown = Math.max(0, S.fireCooldown - dt);
    S.sinceShot += dt; S.sinceDry += dt;
    if (S.jumpLandedT > 0) S.jumpLandedT -= dt;

    // 扩散/后坐回收
    if (S.sinceShot > WEAPON.bloomDelay && S.bloom > 0) S.bloom = Math.max(0, S.bloom - WEAPON.bloomRecover * dt);
    if (S.sinceShot > WEAPON.recoilDelay && S.recoilPitchDeg > 0) {
      const back = Math.min(S.recoilPitchDeg, WEAPON.recoilRecover * dt);
      S.recoilPitchDeg -= back;
      S.pitch -= back * DEG;
      if (S.pitch < -PITCH_LIMIT) S.pitch = -PITCH_LIMIT;
    }

    // 换弹（仅自动）
    if (S.reloading) {
      S.reloadLeft -= dt;
      if (S.reloadLeft <= 0) {
        S.reloading = false; S.reloadLeft = 0;
        const need = WEAPON.magSize - S.ammo;
        const take = Math.min(need, S.reserve);
        S.ammo += take; S.reserve -= take;
        if (onEvent) onEvent('reloaded', take);
      }
    }

    // 开火
    if (inp.fire && !S.reloading && S.fireCooldown <= 0 && S.ammo > 0) {
      S.ammo -= 1;
      S.fireCooldown = WEAPON.interval;
      S.bloom = Math.min(WEAPON.bloomMax, S.bloom + WEAPON.bloomPerShot);
      S.recoilPitchDeg = Math.min(WEAPON.recoilPitchMax, S.recoilPitchDeg + WEAPON.recoilPitchPerShot);
      S.pitch += WEAPON.recoilPitchPerShot * DEG;
      if (S.pitch > PITCH_LIMIT) S.pitch = PITCH_LIMIT;
      const yawJit = (rng() * 2 - 1) * WEAPON.recoilYawPerShot;
      S.yawDeg += yawJit;
      S.sinceShot = 0; S.sinceDry = 0;
      const shot = shootOnce(rng);
      if (onEvent) onEvent('shot', shot);
      if (S.ammo === 0) {
        if (S.reserve > 0) { S.reloading = true; S.reloadLeft = WEAPON.reloadTime; if (onEvent) onEvent('reloadStart'); }
        else if (onEvent) onEvent('dry');
      }
      return; // 本子步已开火，不再连射
    }
    if (inp.fire && S.ammo === 0 && !S.reloading && S.reserve <= 0) {
      // 空枪：仅首次进入时提示
      if (S.sinceDry > 0.5) { S.sinceDry = 0; if (onEvent) onEvent('dry'); }
    }
  }

  function damage(amount) {
    if (!S.alive) return { dealt: 0, killed: false };
    const d = Math.max(0, amount);
    S.hp = Math.max(0, S.hp - d);
    if (S.hp <= 0) { S.alive = false; return { dealt: d, killed: true }; }
    return { dealt: d, killed: false };
  }

  return {
    S, reset, update, damage, look, eyePos, forward, currentSpreadDeg,
    EYE, EYE_CROUCH, RADIUS, DEG,
  };
})();
