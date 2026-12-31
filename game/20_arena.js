// ==== 20_arena.js ====
// 可通行区 / 碰撞体 / 地面高度 / 路点图（规格 §5.3、§5.8、§5.9 的单一事实来源）
// 玩家移动、BOT 移动、射线遮挡（LOS / 子弹）全部读这一份数据。
'use strict';

const ARENA = (() => {
  const BOUND = 20.0;      // 玩家/BOT 硬边界（×20 沙盘台面内）
  const RADIUS = 0.32;     // 玩家胶囊半径
  const STEP_MAX = 0.30;   // 台阶容差

  const AABB = [];
  const CIRCLE = [];
  const SEG = [];
  const block = (x0, x1, z0, z1, y0, y1, tag) => AABB.push({
    x0: Math.min(x0, x1), x1: Math.max(x0, x1),
    z0: Math.min(z0, z1), z1: Math.max(z0, z1),
    y0: y0 === undefined ? 0 : y0, y1: y1 === undefined ? 3.0 : y1, tag: tag || 'box',
  });
  const cyl = (x, z, r, y0, y1, tag) => CIRCLE.push({ x, z, r, y0: y0 === undefined ? 0 : y0, y1: y1 === undefined ? 2.4 : y1, tag: tag || 'cyl' });
  const seg = (x0, z0, x1, z1, halfW, y0, y1, tag) => SEG.push({ x0, z0, x1, z1, halfW, y0: y0 === undefined ? 0 : y0, y1: y1 === undefined ? 3.0 : y1, tag: tag || 'seg' });

  // ---- §5.9.B 必做碰撞体（编号与规格表一致） ----
  // 1 园区西墙 / 2 园区北墙 / 3 园区东墙北段
  block(-20.34, -20.06, -20.2, -0.5, 0, 2.92, 'garden-west-wall');
  block(-20.2, -3.5, -20.34, -20.06, 0, 2.92, 'garden-north-wall');
  block(-3.64, -3.36, -20.2, -10.8, 0, 2.87, 'garden-east-wall-n');
  // 4 月洞门墙（x∈[-3.9,-3.1] 且 |z+7.6|≤1.0 留通行廊，实现为 2 段 AABB）
  block(-3.64, -3.36, -10.8, -8.6, 0, 2.87, 'moon-gate-wall-a');
  block(-3.64, -3.36, -6.6, -4.4, 0, 2.87, 'moon-gate-wall-b');
  // 5 园南栏杆
  block(-20.0, -10.7, -0.56, -0.44, 0, 1.22, 'garden-south-railing-w');
  block(-4.3, -3.5, -0.56, -0.44, 0, 1.22, 'garden-south-railing-e');
  // 6 园门 8 门柱 + 2 石狮
  [[-10.05, -0.78], [-10.05, -0.22], [-8.88, -0.78], [-8.88, -0.22],
   [-6.12, -0.78], [-6.12, -0.22], [-4.95, -0.78], [-4.95, -0.22]]
    .forEach(p => cyl(p[0], p[1], 0.21, 0, 2.6, 'gate-pillar'));
  cyl(-9.65, -1.85, 0.45, 0, 1.6, 'stone-lion');
  cyl(-5.35, -1.85, 0.45, 0, 1.6, 'stone-lion');
  // 7 东侧栏杆
  block(-3.56, -3.44, -4.4, -0.5, 0, 1.22, 'east-railing-s');
  block(-3.56, -3.44, -11.2, -10.8, 0, 1.22, 'east-railing-n');
  // 8 池塘（"岸=墙"，y1=0.9：挡人挡路，但 1m 以上弹道可越过水面）
  block(-14.65, -8.67, -8.62, -3.8, 0, 0.9, 'pond-west');
  block(-6.33, -4.95, -8.62, -3.8, 0, 0.9, 'pond-east');
  // 9 拱桥栏板
  block(-8.74, -8.62, -9.15, -3.35, 0.22, 2.3, 'bridge-rail-w');
  block(-6.38, -6.26, -9.15, -3.35, 0.22, 2.3, 'bridge-rail-e');
  // 10 主亭 / 11 方亭 / 12 曲廊
  block(-10.6, -4.4, -16.76, -10.04, 0, 4.2, 'main-pavilion');
  block(-14.45, -11.15, -13.15, -9.85, 0, 4.0, 'square-pavilion');
  block(-17.6, -14.4, -10.4, -10.0, 0, 3.0, 'corridor-a');
  block(-17.6, -17.2, -10.4, -4.3, 0, 3.0, 'corridor-b');
  // 13 假山群
  [[-16.8, -14.8, 1.0], [-18.4, -13.2, 0.8], [-15.2, -15.6, 0.7], [-17.6, -14.6, 0.7], [-16.5, -12.4, 0.6]]
    .forEach(c => cyl(c[0], c[1], c[2], 0, 2.2, 'rockery'));
  // 13b 刻字石「听雨园」
  cyl(-12.8, -1.2, 1.15, 0, 2.0, 'stone-name');
  // 14 观景木平台：不设碰撞（仅 step）
  // 15 便利店外墙（轮廓 [[5.5,-6.8],[12.5,-6.8],[12.5,0],[7.7,0],[5.5,-2.2]]）
  block(5.5, 12.5, -6.8, -6.66, 0, 3.0, 'conv-north');
  block(12.36, 12.5, -6.8, 0, 0, 3.0, 'conv-east');
  block(7.7, 12.5, -0.14, 0, 0, 3.0, 'conv-south-glass');
  block(5.5, 5.64, -6.8, -2.2, 0, 3.0, 'conv-west');
  // 16 便利店斜切入口：门洞 1.6m 居中（中心（6.6,-1.1））→ 两侧斜墙 SEG
  seg(7.7, 0, 7.166, -0.534, 0.07, 0, 3.0, 'conv-diag-a');
  seg(6.034, -1.666, 5.5, -2.2, 0.07, 0, 3.0, 'conv-diag-b');
  // 17 便利店货架 / 收银台（室内掩体，落于 x∈[6.0,11.6] × z∈[-6.3,-1.4]）
  block(6.3, 9.0, -4.6, -4.2, 0, 1.5, 'conv-shelf-a');
  block(9.6, 11.4, -4.6, -4.2, 0, 1.5, 'conv-shelf-b');
  block(8.0, 8.4, -3.4, -1.8, 0, 1.5, 'conv-shelf-c');
  block(10.6, 11.4, -1.8, -1.4, 0, 1.05, 'conv-counter');
  // 18 面馆 / 19 茶室 / 20 烧烤店 / 21 花店 / 22 水果店
  block(12.5, 16.5, -5.6, 0, 0, 3.4, 'noodle-shop');
  block(16.5, 20.5, -5.6, 0, 0, 3.4, 'tea-house');
  block(5.5, 10.5, -12.2, -6.8, 0, 3.2, 'bbq-shop');
  block(5.5, 10.5, -16.6, -12.2, 0, 3.2, 'flower-shop');
  block(5.5, 11.0, -20.5, -16.6, 0, 3.2, 'fruit-shop');
  // 23 车 1 / 24 车 2
  block(-15.33, -11.48, 5.3, 6.8, 0, 1.44, 'car-1');
  block(1.9, 3.54, -17.53, -13.68, 0, 1.44, 'car-2');
  // 25 路灯 ×7 / 26 信号杆 ×2 / 27 路名牌杆
  [[-12.6, 0.32], [-2.72, -6.2], [-2.72, -17.2], [-5.2, 8.85], [9.6, 8.85], [12.95, 0.38], [19.4, 0.38]]
    .forEach(p => cyl(p[0], p[1], 0.13, 0, 4.6, 'street-lamp'));
  cyl(-2.45, 1.1, 0.13, 0, 3.4, 'signal-pole');
  cyl(4.45, 7.85, 0.13, 0, 3.4, 'signal-pole');
  cyl(-2.68, -0.62, 0.09, 0, 3.15, 'road-sign-pole');
  // 28 公交站台
  block(-18.75, -14.65, -0.17, 0.02, 0, 2.7, 'bus-shelter-back');
  [[-18.7, -0.16], [-18.7, 0.8], [-14.7, -0.16], [-14.7, 0.8], [-16.7, -0.16]]
    .forEach(p => cyl(p[0], p[1], 0.06, 0, 2.7, 'bus-post'));
  // 29 报刊亭
  block(1.95, 4.45, 14.5, 16.7, 0, 2.25, 'news-kiosk');
  // 30 夜市长桌 ×6（棚柱 ×12 不做，避免粘滞）
  [[-13.92, 14.45], [-13.68, 16.55], [-10.32, 14.45], [-10.08, 16.55], [-6.72, 14.45], [-6.48, 16.55]]
    .forEach(p => cyl(p[0], p[1], 0.75, 0, 0.8, 'market-table'));
  // 32 口袋公园：大香樟+环形木凳 / 香樟 / 红枫
  cyl(14.3, 15.8, 1.3, 0, 2.2, 'pocket-tree-bench');
  cyl(17.4, 18.0, 1.0, 0, 2.2, 'camphor');
  cyl(11.5, 12.9, 0.8, 0, 2.2, 'red-maple');
  // 32b 配电箱
  block(-3.14, -2.56, -12.68, -11.82, 0, 1.1, 'power-box');
  // 园内石灯笼 ×7、垃圾桶 ×3、自行车等：规格明确不做碰撞

  // ---- groundY（§5.3 单一实现） ----
  const inRect = (x, z, x0, x1, z0, z1) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const CONV_POLY = [[5.5, -6.8], [12.5, -6.8], [12.5, 0], [7.7, 0], [5.5, -2.2]];
  function inPoly(x, z, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
    }
    return inside;
  }
  function groundY(x, z) {
    // 1 拱桥走廊（优先于园区）
    if (x >= -8.67 && x <= -6.33 && z >= -9.15 && z <= -3.35) {
      const t = (-3.35 - z) / 5.8;
      return 0.22 + 1.12 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.88);
    }
    // 2 园区
    if (inRect(x, z, -20.5, -3.5, -20.5, -0.5)) return 0.22;
    // 3 便利店轮廓内
    if (inPoly(x, z, CONV_POLY)) return 0.13;
    // 4 道路（主街 z∈[1.5,7.5]；听雨街 x∈[-2,4], z∈[-20.5,1.5]）
    if ((z >= 1.5 && z <= 7.5) || (x >= -2 && x <= 4 && z >= -20.5 && z <= 1.5)) return 0.0;
    // 5 其余人行道 / 广场
    return 0.12;
  }

  // ---- 平面阻挡（碰撞体忽略 y，仅池塘/玻璃等通过 y 参与射线） ----
  function pointInCollider(c, x, z, r) {
    if (c.x !== undefined && c.r !== undefined) { // CIRCLE
      const dx = x - c.x, dz = z - c.z, rr = c.r + r;
      return dx * dx + dz * dz < rr * rr;
    }
    if (c.x0 !== undefined && c.x1 !== undefined && c.z0 !== undefined && c.z1 !== undefined) { // AABB
      const cx = Math.max(c.x0, Math.min(x, c.x1));
      const cz = Math.max(c.z0, Math.min(z, c.z1));
      const dx = x - cx, dz = z - cz;
      return dx * dx + dz * dz < r * r;
    }
    // SEG
    const vx = c.x1 - c.x0, vz = c.z1 - c.z0;
    const L2 = vx * vx + vz * vz || 1e-9;
    let t = ((x - c.x0) * vx + (z - c.z0) * vz) / L2;
    t = Math.max(0, Math.min(1, t));
    const px = c.x0 + vx * t, pz = c.z0 + vz * t;
    const dx = x - px, dz = z - pz;
    const rr = c.halfW + r;
    return dx * dx + dz * dz < rr * rr;
  }
  const ALL = () => [].concat(AABB, CIRCLE, SEG);
  function blocked(x, z, r) {
    const rad = r === undefined ? RADIUS : r;
    if (x < -BOUND + rad || x > BOUND - rad || z < -BOUND + rad || z > BOUND - rad) return true;
    for (let i = 0; i < AABB.length; i++) if (pointInCollider(AABB[i], x, z, rad)) return true;
    for (let i = 0; i < CIRCLE.length; i++) if (pointInCollider(CIRCLE[i], x, z, rad)) return true;
    for (let i = 0; i < SEG.length; i++) if (pointInCollider(SEG[i], x, z, rad)) return true;
    return false;
  }

  // ---- 2D 线段相交（用于射线遮挡 / LOS） ----
  function segSegHit(ax, az, bx, bz, cx, cz, dx, dz) {
    const r1x = bx - ax, r1z = bz - az, r2x = dx - cx, r2z = dz - cz;
    const den = r1x * r2z - r1z * r2x;
    if (Math.abs(den) < 1e-9) return -1;
    const t = ((cx - ax) * r2z - (cz - az) * r2x) / den;
    const u = ((cx - ax) * r1z - (cz - az) * r1x) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return t;
    return -1;
  }
  // 3D 射线 vs 碰撞体：o→p，返回最近命中参数 t∈[0,1]（未命中 -1）。LOS 与子弹共用。
  // AABB 用 slab 解析解；CIRCLE 为竖直圆柱解析解；SEG 为带厚度的 2D 线段（解析）。
  function raycastWorld(x0, y0, z0, x1, y1, z1) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    let best = -1;
    const take = t => { if (t >= 0 && t <= 1 && (best < 0 || t < best)) best = t; };

    for (let i = 0; i < AABB.length; i++) {
      const c = AABB[i];
      let t0 = 0, t1 = 1;
      // X
      if (Math.abs(dx) < 1e-9) { if (x0 < c.x0 || x0 > c.x1) continue; }
      else { let a = (c.x0 - x0) / dx, b = (c.x1 - x0) / dx; if (a > b) { const s = a; a = b; b = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) continue; }
      // Y
      if (Math.abs(dy) < 1e-9) { if (y0 < c.y0 || y0 > c.y1) continue; }
      else { let a = (c.y0 - y0) / dy, b = (c.y1 - y0) / dy; if (a > b) { const s = a; a = b; b = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) continue; }
      // Z
      if (Math.abs(dz) < 1e-9) { if (z0 < c.z0 || z0 > c.z1) continue; }
      else { let a = (c.z0 - z0) / dz, b = (c.z1 - z0) / dz; if (a > b) { const s = a; a = b; b = s; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) continue; }
      take(t0);
    }

    for (let i = 0; i < CIRCLE.length; i++) {
      const c = CIRCLE[i];
      const ox = x0 - c.x, oz = z0 - c.z;
      const a = dx * dx + dz * dz;
      if (a < 1e-9) continue;
      const b = 2 * (ox * dx + oz * dz);
      const cc = ox * ox + oz * oz - c.r * c.r;
      const disc = b * b - 4 * a * cc;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      for (const cand of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
        if (cand < 0 || cand > 1) continue;
        const y = y0 + dy * cand;
        if (y < c.y0 || y > c.y1) continue;
        take(cand);
        break;
      }
    }

    for (let i = 0; i < SEG.length; i++) {
      const c = SEG[i];
      const vx = c.x1 - c.x0, vz = c.z1 - c.z0;
      const L = Math.hypot(vx, vz);
      if (L < 1e-9) continue;
      const ux = vx / L, uz = vz / L;      // 沿墙
      const nx = -uz, nz = ux;             // 法向
      const ox = x0 - c.x0, oz = z0 - c.z0;
      const ou = ox * ux + oz * uz, ov = ox * nx + oz * nz;
      const du = dx * ux + dz * uz, dv = dx * nx + dz * nz;
      const hw = c.halfW;
      // 两条平行边
      if (Math.abs(dv) > 1e-9) {
        for (const target of [hw, -hw]) {
          const t = (target - ov) / dv;
          if (t < 0 || t > 1) continue;
          const u = ou + du * t;
          if (u < 0 || u > L) continue;
          const y = y0 + dy * t;
          if (y < c.y0 || y > c.y1) continue;
          take(t);
        }
      }
      // 两端半圆
      for (const end of [[c.x0, c.z0], [c.x1, c.z1]]) {
        const ex = x0 - end[0], ez = z0 - end[1];
        const a = dx * dx + dz * dz;
        if (a < 1e-9) continue;
        const b = 2 * (ex * dx + ez * dz);
        const cc = ex * ex + ez * ez - hw * hw;
        const disc = b * b - 4 * a * cc;
        if (disc < 0) continue;
        const sq = Math.sqrt(disc);
        for (const cand of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
          if (cand < 0 || cand > 1) continue;
          const y = y0 + dy * cand;
          if (y < c.y0 || y > c.y1) continue;
          take(cand);
          break;
        }
      }
    }
    return best;
  }
  // 水平视线通视：默认眼高 ground+1.3 → 目标 ground+1.45
  function lineBlocked(x0, z0, x1, z1, y0, y1) {
    const a = y0 === undefined ? groundY(x0, z0) + 1.3 : y0;
    const b = y1 === undefined ? groundY(x1, z1) + 1.45 : y1;
    return raycastWorld(x0, a, z0, x1, b, z1) >= 0;
  }

  // ---- 出生点（§5.8） ----
  const PLAYER_SPAWN = { x: 0.0, z: 12.0, yaw: 180 };
  const BOT_SPAWNS = [[16.5, 4.5], [-16.0, 4.5], [4.7, -6.0], [-11.0, -2.4]];
  function settleSpawn(x, z) {
    // 与碰撞体相交时按"向北 +0.6m/次"确定性顺移，最多 6 次
    let zz = z;
    for (let i = 0; i < 6; i++) {
      if (!blocked(x, zz)) return { x, z: zz, shifts: i };
      zz += 0.6;
    }
    return { x, z: zz, shifts: 6 };
  }

  // ---- 路点图（§5.8，21 节点 / 22 无向边） ----
  const W = {
    W1: [0.0, 8.4], W2: [0.0, 4.5], W3: [-9.2, 4.5], W4: [-7.5, 1.2], W5: [-7.5, -1.4],
    W6: [-7.5, -6.25], W7: [-7.5, -9.55], W8: [-4.25, -9.2], W9: [-4.25, -7.6],
    W10: [-2.7, -7.6], W11: [1.0, -8.0], W12: [1.0, -16.0], W13: [14.0, 4.5],
    W14: [-11.4, -9.2], W15: [-15.6, -9.2], W16: [-16.4, -6.2], W17: [-15.4, -3.3],
    W18: [-12.8, -2.9], W7B: [-10.2, -9.6], W7C: [-5.4, -9.55], W18B: [-9.6, -2.9],
  };
  const EDGES = [
    ['W1', 'W2'], ['W2', 'W3'], ['W2', 'W13'], ['W2', 'W11'], ['W3', 'W4'], ['W4', 'W5'],
    ['W5', 'W6'], ['W6', 'W7'], ['W7', 'W7C'], ['W7C', 'W8'], ['W8', 'W9'], ['W9', 'W10'],
    ['W10', 'W11'], ['W11', 'W12'], ['W7', 'W7B'], ['W7B', 'W14'], ['W14', 'W15'],
    ['W15', 'W16'], ['W16', 'W17'], ['W17', 'W18'], ['W18', 'W18B'], ['W18B', 'W5'],
  ];
  const NODE = {};
  Object.keys(W).forEach(k => { NODE[k] = { id: k, x: W[k][0], z: W[k][1] }; });
  const ADJ = {};
  Object.keys(NODE).forEach(k => { ADJ[k] = []; });
  EDGES.forEach(e => { ADJ[e[0]].push(e[1]); ADJ[e[1]].push(e[0]); });

  function nearestNode(x, z) {
    let best = null, bd = 1e9;
    for (const k of Object.keys(NODE)) {
      const n = NODE[k];
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) { bd = d; best = k; }
    }
    return { id: best, dist: bd };
  }
  // BFS 最短路（节点少；可走过期检查）
  function findPath(fromId, toId) {
    if (fromId === toId) return [fromId];
    const prev = {}, q = [fromId];
    prev[fromId] = null;
    while (q.length) {
      const cur = q.shift();
      for (const nb of ADJ[cur]) {
        if (nb in prev) continue;
        prev[nb] = cur;
        if (nb === toId) {
          const out = [nb];
          let p = cur;
          while (p) { out.unshift(p); p = prev[p]; }
          return out;
        }
        q.push(nb);
      }
    }
    return null;
  }
  function randomNeighbor(id, rnd) {
    const nb = ADJ[id];
    if (!nb || !nb.length) return null;
    return nb[Math.floor(rnd() * nb.length) % nb.length];
  }

  // ---- 自检（§5.9.D / §5.8 末注） ----
  function debug() {
    let total = 0, walk = 0;
    for (let x = -20; x <= 20; x += 0.5) {
      for (let z = -20; z <= 20; z += 0.5) {
        total++;
        if (!blocked(x, z)) walk++;
      }
    }
    const waypointOk = Object.keys(NODE).every(k => !blocked(NODE[k].x, NODE[k].z));
    const spawnOk = BOT_SPAWNS.every(s => !blocked(s[0], s[1])) && !blocked(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
    const edgeFail = [];
    for (const e of EDGES) {
      const a = NODE[e[0]], b = NODE[e[1]];
      const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        if (blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) { edgeFail.push(e.join('-')); break; }
      }
    }
    return {
      colliderCount: AABB.length + CIRCLE.length + SEG.length,
      aabb: AABB.length, circle: CIRCLE.length, seg: SEG.length,
      walkableSampled: +(walk / total).toFixed(3),
      waypointOk, spawnOk, edgeFailures: edgeFail,
      nodes: Object.keys(NODE).length, edges: EDGES.length,
    };
  }

  return {
    BOUND, RADIUS, STEP_MAX, AABB, CIRCLE, SEG, NODE, ADJ, EDGES, PLAYER_SPAWNS: [PLAYER_SPAWN],
    PLAYER_SPAWN, BOT_SPAWNS, groundY, blocked, lineBlocked, raycastWorld, findPath,
    nearestNode, randomNeighbor, settleSpawn, debug, inPoly, CONV_POLY,
  };
})();

if (typeof window !== 'undefined') window.ARENA = ARENA;
