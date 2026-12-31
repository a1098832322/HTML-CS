// ==== 22_bots.js ====
// BOT（规格 §5.6）：感知/状态机/路点寻路/交火/受击淘汰 + 角色网格渲染（drawBotsPass）
'use strict';

const BOT_CFG = {
  hp: 60, radius: 0.34, height: 1.78, eye: 1.58,
  speedPatrol: 2.2, speedChase: 3.2, speedStrafe: 2.0,
  turnRate: 360, fovDeg: 120, viewDist: 28,
  hearShot: 22, hearSprint: 8, hearLand: 6, hearJitter: 2.5,
  reactMin: 0.35, reactMax: 0.65, burst: 3, burstGap: 0.12,
  engageMaxDist: 20, fovShootDeg: 20, fireCoolMin: 1.05, fireCoolMax: 1.55,
  dmgBody: 11, dmgHead: 16, protectTime: 1.2,
  deadFallT: 0.4, deadSinkT: 2.0, deadGoneT: 2.4,
};

const BOTS = (() => {
  const DEG = Math.PI / 180;
  const bots = [];

  const norm180 = a => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };
  const yawTo = (dx, dz) => Math.atan2(dx, dz) * 180 / Math.PI;

  function makeBot(id, x, z) {
    return {
      id, x, z, y: ARENA.groundY(x, z), yawDeg: 0, hp: BOT_CFG.hp, maxHp: BOT_CFG.hp,
      alive: true, frozen: false, state: 'IDLE', stateT: 0,
      path: null, pathIdx: 0, pathGoalX: 1e9, pathGoalZ: 1e9, repathT: 0,
      patrolTarget: null, lastKnown: null,
      reactionT: 0, burstLeft: 0, burstT: 0, cooldownT: 0,
      strafeDir: 0, strafeT: 0, armRaise: 0,
      muzzleT: 0, hitT: 0, deathT: 0, waitT: 0, scanDir: 1, scanT: 0,
    };
  }

  function reset(rng, count) {
    bots.length = 0;
    const n = Math.max(1, Math.min(count || 4, 4));
    for (let i = 0; i < n; i++) {
      const s = ARENA.BOT_SPAWNS[i];
      const p = ARENA.settleSpawn(s[0], s[1]);
      const b = makeBot(i, p.x, p.z);
      // 朝向：面向主街/园区中心（确定性，无需 RNG）
      b.yawDeg = yawTo(-p.x * 0.2, -p.z * 0.2);
      bots.push(b);
    }
  }

  function raycast(ox, oy, oz, dx, dy, dz, maxT) {
    let best = null;
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      if (!b.alive) continue;
      const R = BOT_CFG.radius;
      // 二次方程标准形式 |O + tD - C|² = R²，令 d = O - C（必须为"原点减圆心"，
      // 若误写为 C - O 则两根符号全反，只有玩家背后的 BOT 才会被判为命中）
      const cx = ox - b.x, cz = oz - b.z;
      const a = dx * dx + dz * dz;
      if (a < 1e-9) continue;
      const bb = 2 * (cx * dx + cz * dz);
      const cc = cx * cx + cz * cz - R * R;
      const disc = bb * bb - 4 * a * cc;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      for (const t of [(-bb - sq) / (2 * a), (-bb + sq) / (2 * a)]) {
        if (t < 0 || t > maxT) continue;
        const y = oy + dy * t;
        if (y < b.y || y > b.y + BOT_CFG.height) continue;
        if (!best || t < best.t) best = { bot: b, t };
        break;
      }
    }
    return best;
  }

  function damage(b, dmg, head, shot) {
    if (!b.alive) return { dealt: 0, killed: false };
    const real = Math.min(b.hp, dmg);
    b.hp -= dmg;
    b.hitT = 0.10;
    // 受击反应：知道玩家大概位置 + 0.08m 后退（不穿墙）
    if (shot && shot.origin) {
      const dx = b.x - shot.origin[0], dz = b.z - shot.origin[2];
      const d = Math.hypot(dx, dz) || 1;
      const nx = b.x + dx / d * 0.08, nz = b.z + dz / d * 0.08;
      if (!ARENA.blocked(nx, nz, BOT_CFG.radius)) { b.x = nx; b.z = nz; }
      b.lastKnown = { x: shot.origin[0], z: shot.origin[2] };
      if (b.state !== 'ENGAGE') { b.state = 'CHASE'; b.stateT = 0; b.path = null; b.reactionT = 0; }
      else if (b.burstLeft === 0) { b.cooldownT = Math.min(b.cooldownT, 0.25); }
    }
    if (b.hp <= 0) {
      b.hp = 0; b.alive = false; b.state = 'DEAD'; b.deathT = 0; b.burstLeft = 0;
      return { dealt: real, killed: true };
    }
    return { dealt: real, killed: false };
  }

  function hear(x, z, radius, rng) {
    for (const b of bots) {
      if (!b.alive || b.frozen) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d > radius) continue;
      const jx = (rng() * 2 - 1) * BOT_CFG.hearJitter, jz = (rng() * 2 - 1) * BOT_CFG.hearJitter;
      b.lastKnown = { x: x + jx, z: z + jz };
      if (b.state === 'PATROL' || b.state === 'SEARCH' || b.state === 'IDLE') {
        b.state = 'ALERT'; b.stateT = 0; b.path = null;
      }
    }
  }

  // ---- 运动 ----
  function moveToward(b, tx, tz, speed, dt) {
    const dx = tx - b.x, dz = tz - b.z;
    const d = Math.hypot(dx, dz);
    if (d < 1e-4) return true;
    const step = Math.min(d, speed * dt);
    const ux = dx / d, uz = dz / d;
    const nx = b.x + ux * step, nz = b.z + uz * step;
    const R = BOT_CFG.radius;
    const ok = (x, z) => {
      if (ARENA.blocked(x, z, R)) return false;
      const gy = ARENA.groundY(x, z);
      if (Math.abs(gy - b.y) > 0.45) return false;
      return true;
    };
    if (ok(nx, nz)) { b.x = nx; b.z = nz; return d - step < 0.05; }
    if (ok(nx, b.z)) { b.x = nx; return false; }
    if (ok(b.x, nz)) { b.z = nz; return false; }
    b.path = null; b.repathT = 0;
    return false;
  }

  function turnToward(b, targetYaw, dt, rate) {
    const diff = norm180(targetYaw - b.yawDeg);
    const maxStep = (rate || BOT_CFG.turnRate) * dt;
    if (Math.abs(diff) <= maxStep) b.yawDeg = targetYaw;
    else b.yawDeg += Math.sign(diff) * maxStep;
    return Math.abs(diff);
  }

  // 沿路点图走向目标点；返回是否抵达目标附近
  function steerTo(b, tx, tz, speed, dt) {
    const distGoal = Math.hypot(tx - b.x, tz - b.z);
    if (distGoal < 0.55) return true;
    b.repathT -= dt;
    const goalMoved = Math.hypot(tx - b.pathGoalX, tz - b.pathGoalZ) > 1.2;
    if (!b.path || b.repathT <= 0 || goalMoved) {
      b.repathT = 1.5;
      b.pathGoalX = tx; b.pathGoalZ = tz;
      const from = ARENA.nearestNode(b.x, b.z).id;
      const to = ARENA.nearestNode(tx, tz).id;
      const p = ARENA.findPath(from, to);
      b.path = p || [from];
      // 选择尚未抵达的下一节点
      let idx = 1;
      while (idx < b.path.length) {
        const n = ARENA.NODE[b.path[idx]];
        if (Math.hypot(n.x - b.x, n.z - b.z) < 0.75) idx++;
        else break;
      }
      b.pathIdx = idx;
    }
    if (b.pathIdx >= b.path.length) return moveToward(b, tx, tz, speed, dt);
    const n = ARENA.NODE[b.path[b.pathIdx]];
    const arrived = moveToward(b, n.x, n.z, speed, dt);
    if (arrived) b.pathIdx++;
    return false;
  }

  function canSee(b, P, botEyeY, playerEyeY) {
    if (!P.alive) return false;
    const dx = P.x - b.x, dz = P.z - b.z;
    const d = Math.hypot(dx, dz);
    if (d > BOT_CFG.viewDist) return false;
    if (d > 0.001) {
      const diff = Math.abs(norm180(yawTo(dx, dz) - b.yawDeg));
      if (diff > BOT_CFG.fovDeg / 2) return false;
    }
    return ARENA.raycastWorld(b.x, botEyeY, b.z, P.x, playerEyeY, P.z) < 0;
  }

  function botShoot(b, P, rng, ctx) {
    const dx = P.x - b.x, dz = P.z - b.z;
    const dist = Math.hypot(dx, dz);
    const botEye = [b.x, b.y + BOT_CFG.eye, b.z];
    const pEye = [P.x, P.y + (P.crouching ? 1.05 : 1.62), P.z];
    const blocked = ARENA.raycastWorld(botEye[0], botEye[1], botEye[2], pEye[0], pEye[1], pEye[2]) >= 0;
    let p = Math.max(0.10, Math.min(0.42, 0.42 - 0.011 * dist));
    if (P.speed > 2) p *= 0.8;
    let hit = !blocked && rng() < p;
    let head = false;
    if (hit) { head = rng() < 0.15; }
    b.muzzleT = 0.07;
    const dmg = hit ? (head ? BOT_CFG.dmgHead : BOT_CFG.dmgBody) : 0;
    GAME.emit('bot_shot', {
      id: b.id, hit, head, dist: +dist.toFixed(3), dmg,
      from: botEye, to: hit ? pEye : [pEye[0] + (rng() - 0.5) * 1.6, pEye[1] + (rng() - 0.5) * 1.2, pEye[2] + (rng() - 0.5) * 1.6],
    });
  }

  function update(dt, rng, ctx) {
    const P = ctx.player;
    for (const b of bots) {
      b.muzzleT = Math.max(0, b.muzzleT - dt);
      b.hitT = Math.max(0, b.hitT - dt);
      if (!b.alive) {
        b.deathT += dt;
        b.y = ARENA.groundY(b.x, b.z);
        continue;
      }
      b.stateT += dt;
      b.y = ARENA.groundY(b.x, b.z);
      // 抬枪动作（可读性）：ALERT/ENGAGE 时上抬，其余放下
      const raiseWant = (b.state === 'ENGAGE' || b.state === 'ALERT') ? 1 : 0;
      b.armRaise += (raiseWant - b.armRaise) * Math.min(1, dt * 8);

      if (b.frozen) continue;
      if (!P.alive) { b.state = 'PATROL'; b.lastKnown = null; b.burstLeft = 0; }

      const botEyeY = b.y + BOT_CFG.eye;
      const pEyeY = P.y + (P.crouching ? 1.05 : 1.62);
      const dx = P.x - b.x, dz = P.z - b.z;
      const dist = Math.hypot(dx, dz);
      const sees = canSee(b, P, botEyeY, pEyeY);
      if (sees) b.lastKnown = { x: P.x, z: P.z };

      switch (b.state) {
        case 'IDLE': {
          // 开局 1.2s 保护：原地警戒，不开火
          if (b.stateT >= BOT_CFG.protectTime) { b.state = 'PATROL'; b.stateT = 0; b.patrolTarget = null; }
          break;
        }
        case 'PATROL': {
          if (sees) { b.state = 'ALERT'; b.stateT = 0; b.path = null; break; }
          if (b.lastKnown) { b.state = 'CHASE'; b.stateT = 0; b.path = null; break; }
          if (!b.patrolTarget) {
            const cur = ARENA.nearestNode(b.x, b.z).id;
            const nb = ARENA.randomNeighbor(cur, rng);
            b.patrolTarget = nb ? { id: nb, x: ARENA.NODE[nb].x, z: ARENA.NODE[nb].z } : { id: cur, x: ARENA.NODE[cur].x, z: ARENA.NODE[cur].z };
            b.path = null;
          }
          const arrived = steerTo(b, b.patrolTarget.x, b.patrolTarget.z, BOT_CFG.speedPatrol, dt);
          const tgt = b.patrolTarget;
          if (Math.hypot(tgt.x - b.x, tgt.z - b.z) > 0.05) turnToward(b, yawTo(tgt.x - b.x, tgt.z - b.z), dt, 240);
          if (arrived) { b.patrolTarget = null; b.waitT = 0.5; }
          break;
        }
        case 'ALERT': {
          const tgt = b.lastKnown || { x: P.x, z: P.z };
          turnToward(b, yawTo(tgt.x - b.x, tgt.z - b.z), dt);
          if (b.stateT >= 0.25) { b.state = 'CHASE'; b.stateT = 0; b.path = null; }
          break;
        }
        case 'SEARCH': {
          // 原地警戒扫视 4s
          b.scanT -= dt;
          if (b.scanT <= 0) { b.scanT = 0.9; b.scanDir = -b.scanDir; }
          b.yawDeg += b.scanDir * 70 * dt;
          if (sees) { b.state = 'ALERT'; b.stateT = 0; break; }
          if (b.stateT >= 4.0) { b.state = 'PATROL'; b.stateT = 0; b.lastKnown = null; b.patrolTarget = null; break; }
          break;
        }
        case 'CHASE': {
          if (sees) {
            if (dist <= BOT_CFG.engageMaxDist) {
              b.state = 'ENGAGE'; b.stateT = 0;
              b.reactionT = BOT_CFG.reactMin + rng() * (BOT_CFG.reactMax - BOT_CFG.reactMin);
              b.burstLeft = 0; b.cooldownT = 0; b.strafeT = 0;
              break;
            }
          }
          if (!b.lastKnown) { b.state = 'PATROL'; b.stateT = 0; b.patrolTarget = null; break; }
          if (b.stateT > 8.0 && !sees) { b.state = 'PATROL'; b.stateT = 0; b.lastKnown = null; b.patrolTarget = null; break; }
          const lx = sees ? P.x : b.lastKnown.x, lz = sees ? P.z : b.lastKnown.z;
          const arrived = steerTo(b, lx, lz, BOT_CFG.speedChase, dt);
          if (Math.hypot(lx - b.x, lz - b.z) > 0.05) turnToward(b, yawTo(lx - b.x, lz - b.z), dt);
          if (arrived && !sees) { b.state = 'SEARCH'; b.stateT = 0; b.scanT = 0.9; }
          break;
        }
        case 'ENGAGE': {
          if (!P.alive) { b.state = 'PATROL'; b.stateT = 0; b.burstLeft = 0; break; }
          if (!sees || dist > BOT_CFG.engageMaxDist) { b.state = 'CHASE'; b.stateT = 0; b.burstLeft = 0; b.path = null; break; }
          if (b.stateT > 8.0 && !sees) { b.state = 'PATROL'; b.stateT = 0; b.burstLeft = 0; break; }
          // 朝向玩家（转身速率 360°/s）
          const wantYaw = yawTo(dx, dz);
          turnToward(b, wantYaw, dt);
          const yawErr = Math.abs(norm180(wantYaw - b.yawDeg));
          // 横移走位：8–16m 区间内左右移动；过近后撤、过远前压
          b.strafeT -= dt;
          if (b.strafeT <= 0) { b.strafeDir = rng() < 0.5 ? -1 : 1; b.strafeT = 0.8; }
          const ux = dx / (dist || 1), uz = dz / (dist || 1);
          let mx = 0, mz = 0;
          if (dist < 8) { mx = -ux; mz = -uz; }
          else if (dist > 16) { mx = ux; mz = uz; }
          else { mx = -uz * b.strafeDir; mz = ux * b.strafeDir; }
          moveToward(b, b.x + mx * 2.0, b.z + mz * 2.0, BOT_CFG.speedStrafe, dt);
          // 反应时间
          if (b.reactionT > 0) { b.reactionT -= dt; break; }
          if (ctx.elapsed < BOT_CFG.protectTime) break;   // 开局保护期内绝不开火
          if (yawErr > BOT_CFG.fovShootDeg) break;
          // 3 连发 + 冷却
          if (b.burstLeft > 0) {
            b.burstT -= dt;
            if (b.burstT <= 0) {
              botShoot(b, P, rng, ctx);
              b.burstLeft -= 1;
              b.burstT = BOT_CFG.burstGap;
              if (b.burstLeft === 0) b.cooldownT = BOT_CFG.fireCoolMin + rng() * (BOT_CFG.fireCoolMax - BOT_CFG.fireCoolMin);
            }
          } else {
            b.cooldownT -= dt;
            if (b.cooldownT <= 0) { b.burstLeft = BOT_CFG.burst; b.burstT = 0; }
          }
          break;
        }
        default: b.state = 'PATROL';
      }
    }
  }

  function aliveCount() { let n = 0; for (const b of bots) if (b.alive) n++; return n; }
  function allDead() { return aliveCount() === 0; }

  return { bots, reset, update, raycast, damage, hear, aliveCount, allDead };
})();

// ============================================================================
// BOT 渲染：把蓝本的 progMesh（VS_MESH / FS_MESH，mode 0 实心 + mode 5 纯自发光）用于角色网格
// 4 个 BOT = 3 个小模板（身体 / 持枪右臂 / 枪口闪光）在 CPU 端做 yaw+位移+倒地变换后批量上传
// ============================================================================
let botRender = null;

function ensureBotRender() {
  if (botRender) return botRender;
  const suit = C('#39415a'), armor = C('#4d5872'), dark = C('#1b1e27'), skin = C('#b98d6b');
  const red = [1.6, 0.12, 0.08];

  // ---- 身体模板（脚底 y=0，面向 +Z）----
  const body = new Batch('bot_body');
  body.set(suit, 0, 0.62);
  body.box(-0.11, 0.47, 0, 0.17, 0.86, 0.20);          // 左腿
  body.box(0.11, 0.47, 0, 0.17, 0.86, 0.20);           // 右腿
  body.set(dark, 0, 0.7);
  body.box(-0.11, 0.06, 0.03, 0.19, 0.12, 0.27);       // 左靴
  body.box(0.11, 0.06, 0.03, 0.19, 0.12, 0.27);        // 右靴
  body.box(0, 0.93, 0, 0.46, 0.18, 0.26);              // 腰
  body.box(0, 1.24, -0.17, 0.32, 0.32, 0.10);          // 背甲
  body.set(suit, 0, 0.62);
  body.box(0, 1.25, 0, 0.50, 0.48, 0.28);              // 躯干
  body.box(-0.34, 1.16, 0.10, 0.14, 0.42, 0.16);       // 左臂
  body.set(armor, 0, 0.55);
  body.box(0, 1.30, 0.155, 0.36, 0.32, 0.05);          // 胸甲
  body.box(-0.30, 1.44, 0.0, 0.16, 0.14, 0.24);        // 左肩
  body.box(0.30, 1.44, 0.0, 16e-2, 0.14, 0.24);        // 右肩
  body.box(0, 1.74, -0.01, 0.28, 0.12, 0.29);          // 头盔
  body.set(skin, 0, 0.78);
  body.box(0, 1.53, 0, 0.12, 0.10, 0.12);              // 颈
  body.box(0, 1.65, 0.01, 0.24, 0.24, 0.25);           // 头
  // 红色自发光：胸甲灯条 + 头部目镜（20m 内清晰可辨，受击时闪白）
  body.set([0.02, 0.01, 0.01], 5, 1.0, red);
  body.box(0, 1.34, 0.185, 0.26, 0.06, 0.03);          // 胸条
  body.box(0, 1.68, 0.14, 0.20, 0.05, 0.03);           // 目镜

  // ---- 右臂 + 枪模板（肩枢轴 (0.30,1.42,0.02)，绕 X 轴抬起）----
  const arm = new Batch('bot_arm');
  arm.set(suit, 0, 0.62);
  arm.box(0.32, 1.24, 0.10, 0.13, 0.36, 0.14);         // 上臂
  arm.box(0.32, 1.16, 0.30, 0.12, 0.12, 0.34);         // 前臂
  arm.set(dark, 0, 0.5);
  arm.box(0.30, 1.14, 0.46, 0.10, 0.13, 0.50);         // 枪身
  arm.box(0.30, 1.15, 0.76, 0.07, 0.07, 0.16);         // 枪口

  // ---- 枪口闪光模板（1 box，无闪光时坍缩到一点）----
  const flash = new Batch('bot_flash');
  flash.set([0, 0, 0], 5, 1.0, [4.2, 2.4, 0.9]);
  flash.box(0, 0.15, 0.86, 0.16, 0.16, 0.22);

  const pack = (b) => ({ data: b.data.slice(0, b.nFloats), idx: b.idx.slice(0, b.nIdx), nv: (b.nFloats / FLOATS_PER_VERT) | 0 });
  const T = { body: pack(body), arm: pack(arm), flash: pack(flash) };
  const slotVerts = T.body.nv + T.arm.nv + T.flash.nv;
  const slotIdx = T.body.idx.length + T.arm.idx.length + T.flash.idx.length;

  // 多槽位静态索引缓冲（槽 s 的顶点基址 = s*slotVerts）
  const MAXS = 8;
  const idx = new Uint32Array(slotIdx * MAXS);
  let k = 0;
  for (let s = 0; s < MAXS; s++) {
    const base = s * slotVerts;
    for (let i = 0; i < T.body.idx.length; i++) idx[k++] = T.body.idx[i] + base;
    for (let i = 0; i < T.arm.idx.length; i++) idx[k++] = T.arm.idx[i] + base + T.body.nv;
    for (let i = 0; i < T.flash.idx.length; i++) idx[k++] = T.flash.idx[i] + base + T.body.nv + T.arm.nv;
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, MAXS * slotVerts * FLOATS_PER_VERT * 4, gl.DYNAMIC_DRAW);
  const stride = FLOATS_PER_VERT * 4;
  const attrs = [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 3, 36], [4, 2, 48], [5, 2, 56]];
  for (const [loc, size, off] of attrs) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
  }
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  botRender = {
    T, slotVerts, slotIdx, MAXS, vao, vbo, idx: idx.length,
    cpu: new Float32Array(MAXS * slotVerts * FLOATS_PER_VERT),
  };
  return botRender;
}

// 把一个模板按 (yaw, x, y, z, 额外绕X旋转 pivot, emi 增亮) 写入 cpu 缓冲
// 把一个模板按 (yaw, x, y, z, pivot 绕X旋转, scale, emi 增亮) 写入 cpu 缓冲
// 顶点布局与 uploadBatch 一致：pos3 normal3 col3 emi3 uv2 mode param（16 floats）
function _botWriteTemplate(cpu, baseVert, tpl, yaw, tx, ty, tz, pivot, rx, scale, emiBoost) {
  const src = tpl.data, nv = tpl.nv;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cr = Math.cos(rx || 0), sr = Math.sin(rx || 0);
  const sc = scale === undefined ? 1 : scale;
  for (let v = 0; v < nv; v++) {
    const si = v * 16, di = (baseVert + v) * 16;
    let x = src[si], y = src[si + 1], z = src[si + 2];
    let nx = src[si + 3], ny = src[si + 4], nz = src[si + 5];
    if (pivot && rx) {
      const py = y - pivot[1], pz = z - pivot[2];
      y = pivot[1] + py * cr - pz * sr;
      z = pivot[2] + py * sr + pz * cr;
      const tny = ny * cr - nz * sr;
      const tnz = ny * sr + nz * cr;
      ny = tny; nz = tnz;
    }
    if (sc !== 1) { x *= sc; y *= sc; z *= sc; }
    // 绕 Y 轴（yaw）
    const wx = x * cy + z * sy;
    const wz = -x * sy + z * cy;
    const wnx = nx * cy + nz * sy;
    const wnz = -nx * sy + nz * cy;
    cpu[di] = tx + wx; cpu[di + 1] = ty + y; cpu[di + 2] = tz + wz;
    cpu[di + 3] = wnx; cpu[di + 4] = ny; cpu[di + 5] = wnz;
    cpu[di + 6] = src[si + 6]; cpu[di + 7] = src[si + 7]; cpu[di + 8] = src[si + 8];
    cpu[di + 9] = src[si + 9] + (emiBoost ? emiBoost[0] : 0);
    cpu[di + 10] = src[si + 10] + (emiBoost ? emiBoost[1] : 0);
    cpu[di + 11] = src[si + 11] + (emiBoost ? emiBoost[2] : 0);
    cpu[di + 12] = src[si + 12]; cpu[di + 13] = src[si + 13];
    cpu[di + 14] = src[si + 14]; cpu[di + 15] = src[si + 15];
  }
}

// 由 18_engine.js 的 renderFrame 在两个 pass 中调用（主 pass 与平面反射 pass）
function drawBotsPass(VP, camPos, w, h) {
  if (typeof BOTS === 'undefined') return;
  const R = ensureBotRender();
  const DEG = Math.PI / 180;
  let slots = 0;
  for (const b of BOTS.bots) {
    if (!b.alive && b.deathT > BOT_CFG.deadGoneT) continue;
    if (slots >= R.MAXS) break;
    const baseVert = slots * R.slotVerts;
    const yaw = b.yawDeg * DEG;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);

    // 倒地：0.4s 内绕自身横轴倒 90°；之后 2s 内下沉
    let fall = 0, sink = 0, tilt = 0;
    if (!b.alive) {
      const t = Math.min(1, b.deathT / BOT_CFG.deadFallT);
      fall = t * t * (3 - 2 * t) * 90 * DEG;
      sink = Math.max(0, b.deathT - BOT_CFG.deadFallT) * (1.15 / BOT_CFG.deadSinkT);
    }
    // 闪白（受击 100ms）+ 报警闪烁（抬枪待发时缓慢呼吸）
    let boost = null;
    if (b.hitT > 0) {
      const k = b.hitT / 0.10;
      boost = [2.6 * k, 2.3 * k, 2.0 * k];
    }
    const ty = b.y - sink;

    if (fall !== 0) {
      // 整身倒地：绕脚底横轴（局部 X）旋转
      const pivot = [0, 0, 0];
      _botWriteTemplate(R.cpu, baseVert, R.T.body, yaw, b.x, ty, b.z, pivot, fall, 1, boost);
      _botWriteTemplate(R.cpu, baseVert + R.T.body.nv, R.T.arm, yaw, b.x, ty, b.z, pivot, fall, 1, boost);
    } else {
      _botWriteTemplate(R.cpu, baseVert, R.T.body, yaw, b.x, ty, b.z, null, 0, 1, boost);
      // 抬枪：肩枢轴绕 X 抬起（0=垂枪，1=抬枪瞄准）
      const raise = b.armRaise * (-62 * DEG);
      const pivot = [0.30, 1.42, 0.02];
      _botWriteTemplate(R.cpu, baseVert + R.T.body.nv, R.T.arm, yaw, b.x, ty, b.z, pivot, raise, 1, boost);
    }
    // 枪口闪光（无闪光时坍缩为一点）
    const fl = (b.alive && b.muzzleT > 0) ? 1 : 0;
    if (fl) {
      // 枪口世界位置（抬起后的枪口局部坐标 (0,0.15,0.86) 绕肩枢轴）
      const raise = b.armRaise * (-62 * DEG);
      const cr = Math.cos(raise), sr = Math.sin(raise);
      const ly = 0.15 - 1.42, lz = 0.86 - 0.02;
      const ry = 1.42 + ly * cr - lz * sr;
      const rz = 0.02 + ly * sr + lz * cr;
      _botWriteTemplate(R.cpu, baseVert + R.T.body.nv + R.T.arm.nv, R.T.flash, yaw, b.x, ty + (ry - 0.15), b.z, null, 0, 1, null);
    } else {
      _botWriteTemplate(R.cpu, baseVert + R.T.body.nv + R.T.arm.nv, R.T.flash, yaw, b.x, -50, b.z, null, 0, 0.0001, null);
    }
    slots++;
  }
  if (!slots) return;

  gl.useProgram(progMesh.prog);
  gl.uniformMatrix4fv(progMesh.u.uVP, false, VP);
  const flat = R.cpu.subarray(0, slots * R.slotVerts * FLOATS_PER_VERT);
  gl.bindVertexArray(R.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, R.vbo);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, flat);
  gl.drawElements(gl.TRIANGLES, slots * R.slotIdx, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(null);
  void camPos; void w; void h;
}
