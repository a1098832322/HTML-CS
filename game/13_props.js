// ==== 04_lib_props.js ====
// ============================================================================
// 04 PROPS & ARCHITECTURAL COMPONENT LIBRARY
// ============================================================================
const lights = [];
function addLight(x, y, z, hexCol, intensity, range, prio = 1.0) {
  const c = C(hexCol, intensity);
  const L = { pos: [x, y, z], col: c, range, prio };
  lights.push(L);
  return L;
}

const MAT_RED_LACQUER = C('#8f241b');
const MAT_RED_DARK = C('#6e1c15');
const MAT_WOOD_DARK = C('#3e281b');
const MAT_WOOD = C('#6b4430');
const MAT_GOLD = C('#d8a848');
const MAT_TILE = C('#2a3b48');
const MAT_TILE_DARK = C('#1f2c37');
const MAT_WALL_WHITE = C('#dcd8ce');
const MAT_STONE = C('#6d7373');
const MAT_STONE_LIGHT = C('#8d9290');
const MAT_STONE_DARK = C('#4a5152');
const MAT_BRASS = C('#c79a44');

// Organic blob (foliage cluster / rock) using parametric sphere with color variation
function blob(b, cx, cy, cz, rx, ry, rz, colA, colB, opts = {}) {
  const nu = opts.nu || 10, nv = opts.nv || 7;
  const seed = opts.seed !== undefined ? opts.seed : rand(0, 100);
  const nz = opts.noise !== undefined ? opts.noise : 0.18;
  const sq = opts.squashBottom || 0;
  b.surface(nu, nv, (u, v) => {
    const phi = v * Math.PI - Math.PI * 0.5, th = u * TAU;
    let x = Math.cos(phi) * Math.cos(th), y = Math.sin(phi), z = Math.cos(phi) * Math.sin(th);
    const n = Math.sin(x*3.7 + seed)*Math.cos(y*4.3 - seed)*0.6 + Math.sin(z*5.1 + y*3.3 + seed*1.7)*0.4 + 0.4*Math.cos(x*7.7 - z*5.5 + seed);
    const d = 1 + n * nz;
    let yy = y * ry * d;
    if (sq > 0 && yy < 0) yy *= (1 - sq);
    return [cx + x*rx*d, cy + yy, cz + z*rz*d];
  }, {
    colFn: (u, v) => {
      const t = clamp(v*0.7 + noise2(u*5 + seed, v*5)*0.5, 0, 1);
      return mixC(colA, colB, t);
    },
    mode: opts.mode !== undefined ? opts.mode : 6,
    param: opts.param !== undefined ? opts.param : 0.85,
    flipNormal: true,
    flipIdx: true
  });
}

// Taihu scholar rock with hollows
function taihuRock(b, cx, cy, cz, rx, ry, rz, seed = 1) {
  const cA = C('#5c6462'), cB = C('#8e948e'), cDark = C('#3c4342');
  b.surface(18, 14, (u, v) => {
    const phi = v*Math.PI - Math.PI*0.5, th = u*TAU;
    let x = Math.cos(phi)*Math.cos(th), y = Math.sin(phi), z = Math.cos(phi)*Math.sin(th);
    // twist & protrusions
    const n1 = Math.sin(th*3 + seed + y*2)*0.22 + Math.cos(th*5 - y*4 + seed*2)*0.14;
    // cavities along specific directions
    let cav = 0;
    const holes = [[0.3, 0.3, 0.9], [1.8, -0.1, 0.7], [3.6, 0.45, 0.85], [4.8, -0.35, 0.8], [2.5, 0.6, 0.7]];
    for (const [ha, hy, hr] of holes) {
      const hth = ha + seed*0.7;
      const hx = Math.cos(hy)*Math.cos(hth), hz = Math.cos(hy)*Math.sin(hth), hyc = Math.sin(hy);
      const dotp = x*hx + y*hyc + z*hz;
      if (dotp > 0.78) cav += Math.pow((dotp - 0.78)/0.22, 1.6) * 0.58 * hr;
    }
    const d = Math.max(0.3, 1 + n1 - cav);
    let yy = y*ry*d;
    if (yy < -ry*0.65) yy = -ry*0.65 + (yy + ry*0.65)*0.2;
    // slightly leaning
    return [cx + x*rx*d + y*rx*0.15, cy + yy + ry*0.65, cz + z*rz*d];
  }, {
    colFn: (u, v) => {
      const n = noise2(u*14 + seed, v*10);
      return mixC(cA, n > 0.55 ? cB : cDark, Math.abs(n - 0.5)*1.4);
    },
    mode: 0, param: 0.58, flipNormal: true, flipIdx: true
  });
}

// Chinese red lantern; (x,y,z) = center of lantern body
function lantern(b, x, y, z, r = 0.24, h = 0.36, opts = {}) {
  const hookY = opts.hookY !== undefined ? opts.hookY : (y + h/2 + 0.35);
  const prof = [
    [0.42, -0.50], [0.72, -0.44], [0.92, -0.30], [1.0, -0.12], [1.02, 0.0],
    [1.0, 0.12], [0.92, 0.30], [0.72, 0.44], [0.42, 0.50]
  ].map(([pr, py]) => [pr*r, py*h]);
  b.set(opts.plain ? C('#ffffff') : C('#ffffff'), 2, opts.glow !== undefined ? opts.glow : 1.6, null, T(opts.char ? 'lantern_fu' : 'lantern_plain'));
  // use simple profile scaling
  b.lathe(prof, x, y, z, 18, { mode: 2, param: opts.glow !== undefined ? opts.glow : 1.6, tex: T(opts.char ? 'lantern_fu' : 'lantern_plain'), col: C('#ffffff'), occ: false });
  b.mode = 0; b.tex = null;
  // brass caps top & bottom
  b.set(MAT_GOLD, 0, 0.38);
  b.cyl(x, y - h*0.5 - 0.025, z, x, y - h*0.5 + 0.02, z, r*0.46, r*0.44, 12, { occ: false });
  b.cyl(x, y + h*0.5 - 0.02, z, x, y + h*0.5 + 0.03, z, r*0.44, r*0.46, 12, { occ: false });
  // hanging cord
  b.set(C('#5a120c'), 0, 0.8);
  b.cyl(x, y + h*0.5 + 0.03, z, x, hookY, z, 0.009, 0.009, 5, { occ: false });
  // red tassel (sways gently -> mode 6)
  b.set(C('#c82319'), 6, 0.8);
  b.cyl(x, y - h*0.5 - 0.03, z, x, y - h*0.5 - 0.13, z, 0.014, 0.014, 6, { occ: false });
  b.set(C('#d4261b'), 6, 0.75);
  b.cyl(x, y - h*0.5 - 0.13, z, x, y - h*0.5 - r*0.95, z, r*0.075, r*0.19, 8, { occ: false });
  // gold tie ring on tassel
  b.set(MAT_GOLD, 0, 0.4);
  b.cyl(x, y - h*0.5 - 0.15, z, x, y - h*0.5 - 0.175, z, r*0.095, r*0.095, 8, { occ: false });
  b.set(MAT_GOLD, 0, 0.4);
}

// Hexagonal double-curved upturned roof (攒尖顶) with tile ribs & hip ridges
// opts: {cx, cz, y, R, H, lift, sides (6 or 4), rot, col, inner}
function curvedRoof(b, opts) {
  const cx = opts.cx, cz = opts.cz, y0 = opts.y, R = opts.R, H = opts.H;
  const sides = opts.sides || 6;
  const lift = opts.lift !== undefined ? opts.lift : 0.5;
  const rot = opts.rot !== undefined ? opts.rot : 0;
  const colMain = opts.col || MAT_TILE;
  const colRidge = opts.ridgeCol || MAT_TILE_DARK;
  // corner world positions (unlifted base ring)
  const corners = [];
  for (let k = 0; k < sides; k++) {
    const th = rot + k * TAU / sides;
    corners.push([Math.cos(th)*R, Math.sin(th)*R]);
  }
  const pointAt = (u, v) => {
    // u in [0,1] around; find sector
    const su = u * sides;
    let k = Math.floor(su);
    if (k >= sides) k = sides - 1;
    const s = (su - k) * 2 - 1; // -1..1 along edge
    const p0 = corners[k], p1 = corners[(k+1)%sides];
    const f = (s + 1) * 0.5;
    const ex = lerp(p0[0], p1[0], f), ez = lerp(p0[1], p1[1], f);
    // concave Chinese roof curve: flatter near eave, steeper near apex
    const tR = 1 - v; // 1 at eave -> 0 at top
    const radialScale = Math.max(0.025, Math.pow(tR, 0.96));
    // corner lift weight
    const cornerW = Math.pow(Math.max(0, (Math.abs(s) - 0.32) / 0.68), 2.4);
    const eaveOut = R * 0.17 * cornerW * Math.pow(tR, 2.2);
    const scaleX = radialScale + (eaveOut / Math.max(R, 0.1));
    let px = ex * scaleX, pz = ez * scaleX;
    let py = y0 + H * Math.pow(v, 1.62) + lift * cornerW * Math.pow(tR, 2.6);
    // tile ribs (筒瓦垄)
    const ribs = Math.cos(u * sides * 22.0);
    const ribAmp = 0.017 * Math.min(1, R/2.5) * tR;
    py += ribs * ribAmp;
    return [cx + px, py, cz + pz, ribs];
  };
  const nu = sides * 36, nv = 14;
  // build mesh with custom per-vertex shading for ribs
  const om = b.mode, oc = b.col, op = b.param, ot = b.tex, oe = b.emi;
  b.mode = 0; b.param = 0.36; b.tex = null;
  const base = (b.nFloats / FLOATS_PER_VERT) | 0;
  const pts = [];
  for (let j = 0; j <= nv; j++) { pts.push([]); for (let i = 0; i <= nu; i++) pts[j].push(pointAt(i/nu, j/nv)); }
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const p = pts[j][i];
      const pa = pts[j][Math.min(nu, i+1)], pb = pts[j][Math.max(0, i-1)];
      const pc = pts[Math.min(nv, j+1)][i], pd = pts[Math.max(0, j-1)][i];
      const ax = pa[0]-pb[0], ay = pa[1]-pb[1], az = pa[2]-pb[2];
      const bx = pc[0]-pd[0], by = pc[1]-pd[1], bz = pc[2]-pd[2];
      let nx = ay*bz - az*by, ny = az*bx - ax*bz, nz = ax*by - ay*bx;
      let nl = Math.hypot(nx, ny, nz) || 1; nx/=nl; ny/=nl; nz/=nl;
      // ensure normal points upward
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const shade = 0.76 + 0.48 * (p[3]*0.5 + 0.5);
      b.col = [colMain[0]*shade, colMain[1]*shade, colMain[2]*shade];
      b.addVert(p[0], p[1], p[2], nx, ny, nz, 0, 0);
    }
  }
  b.col = oc;
  const row = nu + 1;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = base + j*row + i, b2 = a + 1, c = a + row, d = c + 1;
      b.addIdx(a, c, b2); b.addIdx(b2, c, d);
    }
  }

  // hip ridges (垂脊) along corners with upturned ends & finial ornaments
  for (let k = 0; k < sides; k++) {
    const segs = 9;
    let prevP = null, eaveTip = null;
    const p0 = corners[k];
    for (let s = 0; s <= segs; s++) {
      const v = (s / segs) * 0.97;
      const tR = 1 - v;
      const radialScale = Math.max(0.025, Math.pow(tR, 0.96)) + 0.17 * Math.pow(tR, 2.2);
      const py = y0 + H*Math.pow(v, 1.62) + lift*Math.pow(tR, 2.6) + 0.055;
      const cur = [cx + p0[0]*radialScale, py, cz + p0[1]*radialScale];
      if (s === 0) eaveTip = cur;
      if (prevP) {
        b.set(colRidge, 0, 0.36);
        b.cyl(prevP[0], prevP[1], prevP[2], cur[0], cur[1], cur[2], lerp(0.055, 0.095, tR), lerp(0.055, 0.095, tR)*0.96, 6, { occ: false });
      }
      prevP = cur;
    }
    // upturned corner tip ornament (翘角兽饰) at eave corner
    const tip = eaveTip;
    const outX = tip[0] - cx, outZ = tip[2] - cz, ol = Math.hypot(outX, outZ) || 1;
    const dx = outX/ol, dz = outZ/ol;
    b.set(colRidge, 0, 0.35);
    b.cyl(tip[0] - dx*0.05, tip[1], tip[2] - dz*0.05, tip[0] + dx*0.2, tip[1] + 0.24, tip[2] + dz*0.2, 0.065, 0.025, 6, { occ: false });
    b.sphere(tip[0] + dx*0.03, tip[1] + 0.11, tip[2] + dz*0.03, 0.065, 0.08, 0.065, 6, 4, { occ: false });
    // small bronze wind bell under eave corner (风铎/风铃!)
    const bx = tip[0] + dx*0.08, bz = tip[2] + dz*0.08, by = tip[1] - 0.18;
    b.set(MAT_BRASS, 0, 0.35);
    b.cyl(bx, by + 0.2, bz, bx, by, bz, 0.008, 0.008, 4, { occ: false });
    b.lathe([[0.015, -0.13], [0.06, -0.09], [0.085, -0.02], [0.09, 0], [0.02, 0]], bx, by, bz, 8, { mode: 0, param: 0.35, col: MAT_BRASS, occ: false });
  }

  // eave fascia board + rafter tails (椽子) under eave perimeter
  for (let k = 0; k < sides; k++) {
    const uA = (k + 0.002) / sides, uB = (k + 0.998) / sides;
    // sample eave curve along this edge
    const rafterCount = Math.max(7, Math.round(R * 3.4));
    for (let r = 0; r <= rafterCount; r++) {
      const uu = lerp(uA, uB, r / rafterCount);
      const pe = pointAt(uu, 0.005), pi = pointAt(uu, 0.09);
      b.set(MAT_RED_DARK, 0, 0.5);
      b.cyl(pe[0], pe[1] - 0.075, pe[2], lerp(pe[0], pi[0], 0.7), pe[1] - 0.055, lerp(pe[2], pi[2], 0.7), 0.028, 0.028, 4, { occ: false });
    }
    // fascia connecting corner points
    const cA = pointAt(uA, 0), cB = pointAt(uB, 0);
    const segsE = 16;
    for (let s = 0; s < segsE; s++) {
      const u1 = lerp(uA, uB, s/segsE), u2 = lerp(uA, uB, (s+1)/segsE);
      const q1 = pointAt(u1, 0), q2 = pointAt(u2, 0);
      b.set(colRidge, 0, 0.4);
      // small horizontal bar
      b.cyl(q1[0], q1[1]-0.05, q1[2], q2[0], q2[1]-0.05, q2[2], 0.055, 0.055, 4, { occ: false });
      void q1; void q2;
    }
    void cA; void cB;
  }

  // underside ceiling (望板) dark warm wood cone inside
  b.set(C('#3c2419'), 0, 0.85);
  b.surface(sides*6, 6, (u, v) => {
    const th = rot + u * TAU;
    const rr = R * 0.93 * (1 - v*0.9);
    // hexagonal inner interpolation approximate circle slightly inset
    const polyScale = 1 / Math.max(Math.cos((th - rot) % (TAU/sides) - Math.PI/sides), 0.5);
    const rad = rr * polyScale * 0.96;
    const yy = y0 - 0.06 + H * 0.82 * Math.pow(v, 1.5);
    return [cx + Math.cos(th)*rad, yy, cz + Math.sin(th)*rad];
  }, { col: C('#3c2419'), mode: 0, param: 0.85, flipNormal: false, flipIdx: true });

  b.mode = om; b.param = op; b.tex = ot; b.col = oc; b.emi = oe;
}

// Gourd-shaped finial (宝顶) with lotus base
function finial(b, x, y, z, s = 1) {
  const prof = [[0.01,0],[0.28,0.02],[0.34,0.10],[0.25,0.22],[0.20,0.30],[0.27,0.42],[0.26,0.54],[0.16,0.66],[0.07,0.74],[0.05,0.84],[0.01,0.95]].map(([r, h]) => [r*s, h*s]);
  b.lathe(prof, x, y, z, 16, { col: C('#2f3b40'), mode: 0, param: 0.32 });
  b.set(MAT_GOLD, 0, 0.3);
  b.lathe([[0.12*s, 0.68*s],[0.15*s, 0.72*s],[0.10*s, 0.78*s]].map(p=>[p[0],p[1]]), x, y, z, 12, { col: MAT_GOLD, mode: 0, param: 0.3, occ: false });
}

// Dougong bracket set (simplified 3-tier) at position with orientation ry
function dougong(b, x, y, z, ry, s = 1) {
  b.pushTRS(x, y, z, 0, ry, 0);
  const c1 = C('#8b2a1e'), c2 = C('#5c1b14'), cg = C('#b88a3a');
  // base cap block (栌斗)
  b.box(0, 0.05*s, 0, 0.22*s, 0.10*s, 0.22*s, { col: c2, param: 0.6 });
  for (let tier = 0; tier < 3; tier++) {
    const w = (0.36 + tier*0.18)*s, d = (0.36 + tier*0.18)*s;
    const yy = (0.14 + tier*0.11)*s;
    // crossed gong arms
    b.box(0, yy, 0, w, 0.085*s, 0.10*s, { col: c1, param: 0.55 });
    b.box(0, yy, 0, 0.10*s, 0.085*s, d, { col: c1, param: 0.55 });
    // small dou blocks at arm ends
    for (const sx of [-1, 1]) b.box(sx*w*0.42, yy + 0.06*s, 0, 0.085*s, 0.05*s, 0.095*s, { col: c2, param: 0.6 });
    for (const sz of [-1, 1]) b.box(0, yy + 0.06*s, sz*d*0.42, 0.095*s, 0.05*s, 0.085*s, { col: c2, param: 0.6 });
  }
  // gold trim accent on top
  b.box(0, 0.44*s, 0, 0.72*s, 0.03*s, 0.72*s, { col: cg, param: 0.5 });
  b.pop();
}

// Meirenkao bench-railing (美人靠) between two points along XZ
function meirenkao(b, x0, z0, x1, z1, floorY) {
  const dx = x1-x0, dz = z1-z0, len = Math.hypot(dx, dz);
  const mx = (x0+x1)/2, mz = (z0+z1)/2;
  const ang = Math.atan2(dx, dz); // local z along segment? use rotate about Y so local X = segment
  b.pushMat(M4.mul(M4.trs(mx, floorY, mz), M4.trs(0,0,0, 0, Math.atan2(-dz, dx), 0)));
  // bench seat (width along local X = len, depth along local Z = 0.4)
  b.box(0, 0.44, 0.03, len, 0.055, 0.42, { col: C('#8c2c20'), param: 0.32 });
  b.box(0, 0.20, 0.03, len - 0.05, 0.42, 0.30, { col: C('#6c2018'), param: 0.5, skipTop: true });
  // outward curved back (leans toward -Z)
  const spindles = Math.max(4, Math.floor(len / 0.16));
  for (let i = 0; i <= spindles; i++) {
    const lx = -len/2 + 0.06 + (len - 0.12) * (i / spindles);
    b.cyl(lx, 0.46, -0.14, lx, 0.76, -0.23, 0.018, 0.018, 4, { col: MAT_RED_LACQUER, occ: false });
    b.cyl(lx, 0.76, -0.23, lx, 0.92, -0.36, 0.018, 0.018, 4, { col: MAT_RED_LACQUER, occ: false });
  }
  // top curved handrail (鹅颈扶手)
  b.cyl(-len/2, 0.93, -0.37, len/2, 0.93, -0.37, 0.035, 0.035, 8, { col: C('#9e3325'), param: 0.3 });
  b.cyl(-len/2, 0.76, -0.24, len/2, 0.76, -0.24, 0.024, 0.024, 6, { col: MAT_RED_LACQUER, param: 0.35 });
  void ang;
  b.pop();
}

// Stone lantern (石灯笼) hollow glowing chamber
function stoneLantern(b, x, y, z, s = 1, warmLight = false) {
  const st = C('#767c78'), stD = C('#5b6260');
  b.box(x, y + 0.08*s, z, 0.78*s, 0.16*s, 0.78*s, { col: stD, param: 0.6 });
  b.lathe([[0.34*s, 0], [0.30*s, 0.08*s], [0.22*s, 0.16*s], [0.18*s, 0.20*s]].map(p=>[p[0], p[1]+y+0.16*s]), x, 0, z, 12, { col: st, mode: 0, param: 0.6 });
  b.cyl(x, y + 0.34*s, z, x, y + 1.02*s, z, 0.125*s, 0.11*s, 10, { col: st, param: 0.6 });
  b.lathe([[0.14*s, 0], [0.28*s, 0.06*s], [0.30*s, 0.14*s], [0.22*s, 0.2*s]].map(p=>[p[0], p[1]+y+1.0*s]), x, 0, z, 12, { col: stD, mode: 0, param: 0.6 });
  // fire box with 4 corner posts and glowing core
  const fy = y + 1.2*s;
  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    b.box(x + sx*0.18*s, fy + 0.17*s, z + sz*0.18*s, 0.075*s, 0.34*s, 0.075*s, { col: st, param: 0.55 });
  }
  b.box(x, fy + 0.17*s, z, 0.16*s, 0.24*s, 0.16*s, { mode: 5, emi: C('#ffb347', 3.5), col: C('#ffb347'), param: 0, occ: false });
  b.box(x, fy + 0.37*s, z, 0.52*s, 0.07*s, 0.52*s, { col: st, param: 0.55 });
  // upturned hexagonal stone cap
  b.cyl(x, fy + 0.40*s, z, x, fy + 0.68*s, z, 0.48*s, 0.10*s, 6, { col: stD, param: 0.6 });
  b.sphere(x, fy + 0.74*s, z, 0.095*s, 0.11*s, 0.095*s, 10, 6, { col: st, param: 0.5 });
  if (warmLight) addLight(x, fy + 0.17*s, z, '#ffb35c', 1.2, 4.5);
}

// White wall section with grey tile coping (白粉墙 + 黛瓦墙帽)
// along from (x0,z0) to (x1,z1), height h, thickness t
function whiteWall(b, x0, z0, x1, z1, y0, h, t = 0.28) {
  const dx = x1-x0, dz = z1-z0, len = Math.hypot(dx, dz);
  const ang = Math.atan2(dx, dz); // local Z along segment if rotate Y by ang? local X along segment -> atan2(-dz, dx)
  const ry = Math.atan2(-dz, dx);
  b.pushMat(M4.trs((x0+x1)/2, y0, (z0+z1)/2, 0, ry, 0));
  // base plinth (青石勒脚)
  b.box(0, 0.22, 0, len, 0.44, t + 0.07, { col: C('#8a8f8c'), param: 0.5 });
  // main white plaster wall (slightly darker base band)
  b.box(0, (h + 0.44)/2, 0, len, h - 0.44, t, { col: MAT_WALL_WHITE, param: 0.8, skipBottom: true });
  b.box(0, 0.55, 0, len + 0.004, 0.22, t + 0.004, { col: C('#bab8b0'), param: 0.8, occ: false });
  // tile coping: two pitched slopes + ridge
  b.pushTRS(0, h, 0);
  // ridge board
  b.box(0, 0.22, 0, len + 0.18, 0.09, 0.12, { col: MAT_TILE_DARK, param: 0.45 });
  for (const side of [-1, 1]) {
    const wSlope = t/2 + 0.16;
    b.surface(30, 2, (u, v) => {
      const lx = lerp(-len/2 - 0.09, len/2 + 0.09, u);
      const lz = side * v * wSlope;
      const ly = lerp(0.22, 0.02, v);
      const rib = Math.cos(u * len * 22) * 0.012 * v;
      return [lx, ly + rib, lz];
    }, { col: MAT_TILE, mode: 0, param: 0.4, flipNormal: side > 0 ? false : true, flipIdx: side > 0 });
    // eave drip edge board
    b.box(0, 0.01, side*(t/2 + 0.16), len + 0.2, 0.05, 0.04, { col: MAT_TILE_DARK, param: 0.45 });
  }
  b.pop(); // coping
  b.pop(); // wall
  void ang;
}

// Lattice leak window (漏窗) mounted on wall (decorative dark frame + lattice bars)
function leakWindow(b, x, y, z, r, rotY, round = true) {
  b.pushMat(M4.trs(x, y, z, 0, rotY, 0));
  const dk = C('#323b3d');
  if (round) {
    // ring frame torus axis z
    b.torus(0, 0, 0, r, 0.055, 24, 8, { axis: 'z', col: dk, param: 0.5, occ: false });
    // radial lattice bars inside
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 4 + Math.PI/4;
      const dx = Math.cos(a)*r, dy = Math.sin(a)*r;
      b.cyl(-dx, -dy, 0, dx, dy, 0, 0.018, 0.018, 4, { col: dk, occ: false });
    }
    b.torus(0, 0, 0, r*0.52, 0.018, 18, 6, { axis: 'z', col: dk, occ: false });
  } else {
    // square ice-crack / swastika-less lattice grid
    b.box(0, 0, 0, r*2 + 0.1, 0.06, 0.08, { col: dk });
    b.box(0, r, 0, r*2 + 0.1, 0.07, 0.08, { col: dk });
    b.box(0, -r, 0, r*2 + 0.1, 0.07, 0.08, { col: dk });
    b.box(r, 0, 0, 0.07, r*2, 0.08, { col: dk });
    b.box(-r, 0, 0, 0.07, r*2, 0.08, { col: dk });
    for (let k = -1; k <= 1; k++) {
      b.box(k*r*0.5, 0, 0, 0.028, r*2, 0.05, { col: dk, occ: false });
      b.box(0, k*r*0.5, 0, r*2, 0.028, 0.05, { col: dk, occ: false });
    }
  }
  b.pop();
}

// Moon gate wall (月洞门墙) along X axis centered at (cx, z), opening radius r, wall height H
function moonGateWall(b, cx, z, width, H, r, y0 = 0.2, holeOffset = 0) {
  const t = 0.3;
  const hcx = cx + holeOffset;
  const ccY = y0 + r;
  const minX = cx - width/2, maxX = cx + width/2;
  const nx = 90;
  const cellW = width / nx;
  for (let i = 0; i < nx; i++) {
    const x0 = minX + i*cellW, x1 = x0 + cellW;
    const xm = (x0 + x1)/2;
    const dx = xm - hcx;
    if (Math.abs(dx) >= r) {
      b.box(xm, y0 + (H - y0)/2, z, cellW + 0.002, H - y0, t, { col: MAT_WALL_WHITE, param: 0.8, occ: false });
    } else {
      const hh = Math.sqrt(Math.max(0, r*r - dx*dx));
      const yTopHole = ccY + hh, yBotHole = ccY - hh;
      if (yTopHole < H) b.box(xm, (yTopHole + H)/2, z, cellW + 0.002, H - yTopHole, t, { col: MAT_WALL_WHITE, param: 0.8, occ: false });
      if (yBotHole > y0 + 0.005) b.box(xm, (y0 + yBotHole)/2, z, cellW + 0.002, yBotHole - y0, t, { col: MAT_WALL_WHITE, param: 0.8, occ: false });
    }
  }
  // plinth along left/right wall panels
  const leftW = (hcx - r) - minX, rightW = maxX - (hcx + r);
  if (leftW > 0.05) b.box(minX + leftW/2, y0 + 0.18, z, leftW, 0.36, t + 0.06, { col: C('#8a8f8c'), occ: false });
  if (rightW > 0.05) b.box(hcx + r + rightW/2, y0 + 0.18, z, rightW, 0.36, t + 0.06, { col: C('#8a8f8c'), occ: false });
  // stone circular architrave rings on both faces
  b.torus(hcx, ccY, z + t/2 + 0.02, r + 0.06, 0.095, 48, 8, { axis: 'z', col: C('#5c6365'), param: 0.45, occ: false });
  b.torus(hcx, ccY, z - t/2 - 0.02, r + 0.06, 0.095, 48, 8, { axis: 'z', col: C('#5c6365'), param: 0.45, occ: false });
  // inner soffit ring
  const segs = 48;
  for (let i = 0; i < segs; i++) {
    const a0 = (i/segs)*TAU, a1 = ((i+1)/segs)*TAU;
    const p0 = [hcx + Math.cos(a0)*r, ccY + Math.sin(a0)*r], p1 = [hcx + Math.cos(a1)*r, ccY + Math.sin(a1)*r];
    const base = (b.nFloats / FLOATS_PER_VERT) | 0;
    const nx = -Math.cos((a0+a1)/2), ny = -Math.sin((a0+a1)/2);
    b.addVert(p0[0], p0[1], z - t/2, nx, ny, 0, 0, 0);
    b.addVert(p1[0], p1[1], z - t/2, nx, ny, 0, 1, 0);
    b.addVert(p1[0], p1[1], z + t/2, nx, ny, 0, 1, 1);
    b.addVert(p0[0], p0[1], z + t/2, nx, ny, 0, 0, 1);
    b.addIdx(base, base+1, base+2); b.addIdx(base, base+2, base+3);
  }
  // coping tiles on top
  b.box(cx, H + 0.06, z, width + 0.12, 0.12, t + 0.3, { col: MAT_TILE_DARK, param: 0.4 });
  for (const side of [-1, 1]) {
    b.surface(40, 2, (u, v) => [lerp(cx - width/2 - 0.06, cx + width/2 + 0.06, u), H + 0.26 - v*0.2, side*v*(t/2 + 0.17)], {
      col: MAT_TILE, mode: 0, param: 0.4, flipNormal: side < 0
    });
  }
  b.box(cx, H + 0.3, z, width + 0.1, 0.08, 0.12, { col: MAT_TILE_DARK });
  if (leftW > 0.05) b.regOcc(minX, y0, z - t/2, hcx - r, H, z + t/2);
  if (rightW > 0.05) b.regOcc(hcx + r, y0, z - t/2, maxX, H, z + t/2);
  b.regOcc(hcx - r, ccY + r, z - t/2, hcx + r, H, z + t/2);
}

// Tree builders -------------------------------------------------------------
function redMaple(b, x, y, z, s = 1) {
  const bark = C('#3b2a22');
  const top = [x + 0.15*s, y + 1.6*s, z];
  b.cyl(x, y, z, top[0], top[1], top[2], 0.16*s, 0.11*s, 8, { col: bark, param: 0.8 });
  const branches = 5;
  const cols = [C('#8c1d1a'), C('#b32a1f'), C('#cf4024'), C('#da5b28'), C('#9c221c')];
  for (let i = 0; i < branches; i++) {
    const a = (i / branches) * TAU + rand(-0.3, 0.3);
    const reach = rand(0.9, 1.5) * s;
    const end = [top[0] + Math.cos(a)*reach, top[1] + rand(0.6, 1.3)*s, top[2] + Math.sin(a)*reach];
    b.cyl(top[0], top[1], top[2], end[0], end[1], end[2], 0.075*s, 0.03*s, 6, { col: bark, occ: false });
    for (let k = 0; k < 4; k++) {
      const bx = end[0] + rand(-0.65, 0.65)*s, by = end[1] + rand(-0.15, 0.55)*s, bz = end[2] + rand(-0.65, 0.65)*s;
      const c = pick(cols);
      blob(b, bx, by, bz, rand(0.55, 0.85)*s, rand(0.3, 0.45)*s, rand(0.55, 0.85)*s, c, mixC(c, C('#ef7a35'), 0.35), { mode: 6, noise: 0.22, nu: 9, nv: 6 });
    }
  }
  // fallen red leaves on ground below canopy
  for (let i = 0; i < 28; i++) {
    const a = rand(0, TAU), r = rand(0.4, 2.1)*s;
    const lx = x + Math.cos(a)*r, lz = z + Math.sin(a)*r;
    const sz = rand(0.05, 0.11);
    const rot = rand(0, TAU), cr = Math.cos(rot), sr = Math.sin(rot);
    b.quad([lx - sz*cr, y + 0.015, lz - sz*sr], [lx + sz*sr*0.6, y + 0.016, lz - sz*cr*0.6], [lx + sz*cr, y + 0.015, lz + sz*sr], [lx - sz*sr*0.6, y + 0.016, lz + sz*cr*0.6], { col: pick(cols), mode: 6, param: 0.4 });
  }
}

function pineTree(b, x, y, z, s = 1) {
  const bark = C('#3e3128');
  const p0 = [x, y, z], p1 = [x + 0.35*s, y + 1.3*s, z + 0.1*s], p2 = [x - 0.1*s, y + 2.5*s, z - 0.1*s];
  b.cyl(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], 0.2*s, 0.14*s, 8, { col: bark, param: 0.85 });
  b.cyl(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], 0.14*s, 0.08*s, 8, { col: bark, param: 0.85 });
  const pads = [
    [p1[0] - 1.1*s, p1[1] + 0.45*s, p1[2] + 0.3*s, 0.95*s],
    [p1[0] + 1.0*s, p1[1] + 0.85*s, p1[2] - 0.4*s, 0.9*s],
    [p2[0] - 0.6*s, p2[1] + 0.45*s, p2[2] + 0.6*s, 0.85*s],
    [p2[0] + 0.7*s, p2[1] + 0.3*s, p2[2] + 0.5*s, 0.8*s],
    [p2[0] + 0.05*s, p2[1] + 0.95*s, p2[2] + 0.05*s, 1.05*s],
  ];
  for (const [px, py, pz, pr] of pads) {
    b.cyl(p1[0], p1[1] + 0.3*s, p1[2], px, py - 0.1*s, pz, 0.06*s, 0.025*s, 5, { col: bark, occ: false });
    for (let k = 0; k < 5; k++) {
      const a = (k/5)*TAU;
      blob(b, px + Math.cos(a)*pr*0.42, py + rand(-0.04, 0.08)*s, pz + Math.sin(a)*pr*0.42, pr*0.52, pr*0.22, pr*0.52, C('#1b3325'), C('#2d5238'), { mode: 6, noise: 0.16, nu: 8, nv: 5, param: 0.9 });
    }
  }
}

function bambooClump(b, x, y, z, count = 14, spread = 0.9, hScale = 1) {
  const greens = [C('#3e6e38'), C('#4f803f'), C('#5c8c47'), C('#356230'), C('#6b944b')];
  for (let i = 0; i < count; i++) {
    const ox = x + rand(-spread, spread), oz = z + rand(-spread, spread);
    const h = rand(4.2, 6.6) * hScale;
    const leanX = rand(-0.5, 0.5), leanZ = rand(-0.5, 0.5);
    const c = pick(greens);
    const segs = 6;
    for (let s = 0; s < segs; s++) {
      const t0 = s/segs, t1 = (s+1)/segs;
      const r0 = lerp(0.042, 0.016, t0), r1 = lerp(0.042, 0.016, t1);
      b.cyl(ox + leanX*t0, y + h*t0, oz + leanZ*t0, ox + leanX*t1, y + h*t1, oz + leanZ*t1, r0, r1, 6, { col: c, param: 0.45, occ: false });
      // bamboo node ring
      b.cyl(ox + leanX*t1, y + h*t1 - 0.012, oz + leanZ*t1, ox + leanX*t1, y + h*t1 + 0.012, oz + leanZ*t1, r1*1.14, r1*1.14, 6, { col: C('#8fa862'), param: 0.5, occ: false });
    }
    // leaf clusters on upper nodes
    for (let cl = 0; cl < 4; cl++) {
      const t = rand(0.55, 0.98);
      const bx = ox + leanX*t, by = y + h*t, bz = oz + leanZ*t;
      const ba = rand(0, TAU);
      // small twig
      b.cyl(bx, by, bz, bx + Math.cos(ba)*0.35, by + 0.12, bz + Math.sin(ba)*0.35, 0.008, 0.004, 4, { col: c, occ: false });
      for (let lf = 0; lf < 9; lf++) {
        const la = ba + rand(-1.1, 1.1);
        const lx0 = bx + Math.cos(ba)*rand(0.05, 0.32), lz0 = bz + Math.sin(ba)*rand(0.05, 0.32);
        const ly0 = by + rand(0.0, 0.18);
        const L = rand(0.22, 0.36), W = rand(0.024, 0.036);
        const dx = Math.cos(la), dz = Math.sin(la), px = -dz, pz = dx;
        const mid = [lx0 + dx*L*0.5, ly0 - L*0.12, lz0 + dz*L*0.5];
        const tip = [lx0 + dx*L, ly0 - L*0.55, lz0 + dz*L];
        const lc = pick(greens);
        // two angled quads forming drooping pointed leaf
        const base = (b.nFloats / FLOATS_PER_VERT) | 0;
        b.col = lc; b.mode = 6; b.param = 0.7; b.tex = null;
        b.addVert(lx0, ly0, lz0, 0, 1, 0, 0, 1);
        b.addVert(mid[0] + px*W, mid[1], mid[2] + pz*W, 0, 1, 0, 0, 0.5);
        b.addVert(tip[0], tip[1], tip[2], 0, 1, 0, 0, 0);
        b.addVert(mid[0] - px*W, mid[1], mid[2] - pz*W, 0, 1, 0, 0, 0.5);
        b.addIdx(base, base+1, base+2); b.addIdx(base, base+2, base+3);
        b.addIdx(base, base+2, base+1); b.addIdx(base, base+3, base+2);
      }
    }
  }
}

function weepingWillow(b, x, y, z, s = 1) {
  const bark = C('#47372b');
  const p1 = [x + 0.28*s, y + 2.0*s, z - 0.12*s];
  b.cyl(x, y, z, p1[0], p1[1], p1[2], 0.23*s, 0.14*s, 8, { col: bark, param: 0.8 });
  const cDark = C('#1e3f23'), cMid = C('#315e30'), cLight = C('#4f8040');
  for (let br = 0; br < 8; br++) {
    const a = (br/8)*TAU + rand(-0.2, 0.2);
    const reach = rand(1.45, 2.3)*s;
    const bx = p1[0] + Math.cos(a)*reach, by = p1[1] + rand(1.1, 1.8)*s, bz = p1[2] + Math.sin(a)*reach;
    b.cyl(p1[0], p1[1], p1[2], bx, by, bz, 0.075*s, 0.028*s, 5, { col: bark, occ: false });
    // airy irregular inner canopy puffs at branch ends
    for (let tf = 0; tf < 3; tf++) {
      const ox = rand(-0.35, 0.35)*s, oz = rand(-0.35, 0.35)*s, oy = rand(0.0, 0.28)*s;
      blob(b, bx + ox, by + oy, bz + oz, 0.32*s, 0.28*s, 0.32*s, cDark, cMid, { mode: 6, noise: 0.3, nu: 6, nv: 4, param: 0.85, occ: false });
    }
    // drooping fronds made of chains of small leaf-cluster puffs (soft willow foliage, no ribbon noodles)
    for (let st = 0; st < 9; st++) {
      const sx = bx + rand(-0.5, 0.5)*s, sz = bz + rand(-0.5, 0.5)*s, sy = by + rand(0, 0.3)*s;
      const len = Math.min(sy - (y + 0.45), rand(1.4, 2.6)*s);
      const nP = 4;
      const driftX = Math.cos(a)*0.25*s, driftZ = Math.sin(a)*0.25*s;
      for (let k = 0; k < nP; k++) {
        const t = (k + 0.5) / nP;
        const px = sx + driftX*t*t + rand(-0.05, 0.05)*s, pz = sz + driftZ*t*t + rand(-0.05, 0.05)*s, py = sy - len*t;
        const rr = (0.145 - 0.055*t)*s;
        const lc = mixC(cDark, cLight, rand(0.15, 0.75)*(1 - t*0.3));
        blob(b, px, py, pz, rr, rr*1.95, rr, cDark, lc, { mode: 6, noise: 0.32, nu: 5, nv: 4, param: 0.8, occ: false });
      }
    }
  }
}

function camphorTree(b, x, y, z, s = 1) {
  const bark = C('#443b33');
  b.cyl(x, y, z, x, y + 2.3*s, z, 0.2*s, 0.13*s, 8, { col: bark, param: 0.85 });
  const cA = C('#1f3b28'), cB = C('#355b3b');
  for (let i = 0; i < 12; i++) {
    const a = (i/12)*TAU, r = (i % 2 ? 1.15 : 0.75)*s;
    const bx = x + Math.cos(a)*r, by = y + (2.8 + (i%3)*0.35)*s, bz = z + Math.sin(a)*r;
    if (i % 2 === 0) b.cyl(x, y + 1.9*s, z, bx, by, bz, 0.07*s, 0.03*s, 5, { col: bark, occ: false });
    blob(b, bx, by, bz, 1.0*s, 0.75*s, 1.0*s, cA, cB, { mode: 6, noise: 0.2, nu: 9, nv: 6 });
  }
  // square tree pit with wooden grate border
  b.box(x, y + 0.06, z, 1.5*s, 0.14, 1.5*s, { col: C('#3b332b'), param: 0.8 });
  b.box(x, y + 0.09, z, 1.25*s, 0.14, 1.25*s, { col: C('#1b2318'), param: 0.85 });
}

// Air conditioner outdoor unit on wall
function acUnit(b, x, y, z, ry) {
  b.pushMat(M4.trs(x, y, z, 0, ry, 0));
  const c = C('#bfc3be');
  b.box(0, 0, 0.16, 0.78, 0.54, 0.30, { col: c, param: 0.45 });
  b.cyl(0.14, 0, 0.31, 0.14, 0, 0.315, 0.20, 0.20, 14, { col: C('#2a2d2e'), param: 0.6, occ: false });
  b.torus(0.14, 0, 0.32, 0.2, 0.015, 16, 5, { axis: 'z', col: c, occ: false });
  b.box(-0.24, 0, 0.31, 0.18, 0.44, 0.01, { col: C('#9fa5a0'), occ: false });
  b.box(0, -0.32, 0.1, 0.8, 0.04, 0.35, { col: C('#55595a') });
  b.pop();
}

// Framed window with emissive or dark glass + sill
function facadeWindow(b, x, y, z, w, h, ry, opts = {}) {
  b.pushMat(M4.trs(x, y, z, 0, ry, 0));
  // dark frame recess box
  b.box(0, 0, 0.03, w + 0.12, h + 0.12, 0.07, { col: opts.frameCol || C('#2a3036'), param: 0.5, occ: false });
  const winType = opts.winType !== undefined ? opts.winType : randi(0, 4);
  if (winType === 4) {
    b.box(0, 0, 0.07, w, h, 0.02, { col: C('#ffffff'), mode: 1, param: 0.12, tex: T('win_4'), occ: false });
  } else if (winType === 3) {
    b.box(0, 0, 0.07, w, h, 0.02, { col: C('#ffffff'), mode: 1, param: 0.1, tex: T('win_3'), occ: false });
  } else {
    const glowK = winType === 0 ? 1.25 : (winType === 1 ? 0.85 : 1.15);
    b.box(0, 0, 0.07, w, h, 0.02, { col: C('#ffffff'), mode: 2, param: glowK, tex: T('win_' + winType), occ: false });
  }
  // sill ledge
  b.box(0, -h/2 - 0.08, 0.09, w + 0.22, 0.06, 0.2, { col: opts.sillCol || C('#8c8f92'), param: 0.5, occ: false });
  b.pop();
}

// Hanging / pole red lantern with bracket
function hangingLantern(b, x, y, z, r, h, hookX, hookY, hookZ, char = false, glow = 1.7) {
  lantern(b, x, y, z, r, h, { char, glow, hookY });
  if (hookX !== undefined) {
    // cord from lantern hook point to actual bracket point
    b.cyl(x, y + h*0.5, z, hookX, hookY, hookZ, 0.01, 0.01, 5, { col: C('#3a0d09'), occ: false });
  }
}



// ==== 04b_props2.js ====
// ============================================================================
// 04b ASSEMBLIES: pavilions, corridor, arch bridge, car, vending machine
// ============================================================================

function placeMeirenkaoOutward(b, cx, cz, x0, z0, x1, z1, floorY) {
  // meirenkao local -Z is back direction -> ensure local -Z points away from (cx,cz)
  const dx = x1 - x0, dz = z1 - z0;
  // in meirenkao: ry = atan2(-dz, dx); local -Z world = (-sin(ry), 0, -cos(ry)) = (dz/len, 0, -dx/len)
  const mx = (x0+x1)/2 - cx, mz = (z0+z1)/2 - cz;
  const backX = dz, backZ = -dx;
  if (backX*mx + backZ*mz < 0) meirenkao(b, x1, z1, x0, z0, floorY);
  else meirenkao(b, x0, z0, x1, z1, floorY);
}

function stoneTableSet(b, x, y, z, s = 1, teaSet = true) {
  // drum stool & round table via lathe
  const st = C('#7f8682'), stD = C('#646b68');
  // table pedestal + top
  b.lathe([[0.26*s,0],[0.22*s,0.12*s],[0.18*s,0.45*s],[0.24*s,0.68*s],[0.26*s,0.72*s]].map(([r,yy])=>[r,yy]), x, y, z, 12, { col: stD, mode: 0, param: 0.5 });
  b.cyl(x, y + 0.72*s, z, x, y + 0.80*s, z, 0.64*s, 0.62*s, 20, { col: st, param: 0.4 });
  for (let i = 0; i < 4; i++) {
    const a = i*Math.PI/2 + Math.PI/4;
    const sx = x + Math.cos(a)*0.95*s, sz = z + Math.sin(a)*0.95*s;
    b.lathe([[0.2*s,0],[0.26*s,0.12*s],[0.27*s,0.24*s],[0.22*s,0.40*s],[0.19*s,0.44*s]].map(([r,yy])=>[r,yy]), sx, y, sz, 12, { col: st, mode: 0, param: 0.45 });
  }
  if (teaSet) {
    // tiny teapot + two cups catching warm light
    b.sphere(x, y + 0.87*s, z, 0.075*s, 0.06*s, 0.075*s, 10, 6, { col: C('#d8cfc0'), param: 0.25, occ: false });
    b.cyl(x + 0.06*s, y + 0.88*s, z, x + 0.12*s, y + 0.92*s, z, 0.016*s, 0.01*s, 5, { col: C('#d8cfc0'), occ: false });
    b.cyl(x - 0.03*s, y + 0.92*s, z, x - 0.03*s, y + 0.95*s, z, 0.02*s, 0.018*s, 6, { col: C('#d8cfc0'), occ: false });
    for (const [ox, oz] of [[0.24, 0.12], [-0.2, 0.2]]) {
      b.cyl(x + ox*s, y + 0.80*s, z + oz*s, x + ox*s, y + 0.86*s, z + oz*s, 0.028*s, 0.036*s, 8, { col: C('#e8e2d5'), param: 0.25, occ: false });
    }
  }
}

function buildMainPavilion(b, cx, cz, groundY) {
  const floorY = groundY + 0.54;
  // Hexagonal 2-tier stone platform
  b.cyl(cx, groundY - 0.05, cz, cx, groundY + 0.28, cz, 3.1, 3.05, 6, { col: C('#666e6d'), param: 0.5 });
  b.cyl(cx, groundY + 0.28, cz, cx, floorY, cz, 2.74, 2.7, 6, { col: C('#858c8a'), param: 0.38 });
  // steps north & south (6-sided platform flat sides: theta_k = k*60deg -> south side at z = cz + R*cos30)
  const stepCount = 3;
  for (const dir of [1, -1]) {
    for (let s = 0; s < stepCount; s++) {
      const sh = floorY - (s+1)*(0.54/stepCount);
      const dOff = 2.7*0.866 + (s + 0.5)*0.34;
      b.box(cx, (groundY + sh)/2, cz + dir*dOff, 2.1, sh - groundY, 0.36, { col: C('#8c9390'), param: 0.4 });
    }
  }
  // Column ring
  const Rc = 2.02, Hcol = 3.05;
  for (let k = 0; k < 6; k++) {
    const th = k * Math.PI/3;
    const px = cx + Math.cos(th)*Rc, pz = cz + Math.sin(th)*Rc;
    // column base stone drum
    b.lathe([[0.2,0],[0.22,0.05],[0.2,0.12],[0.16,0.16]].map(([r,yy])=>[r,yy+floorY]), px, 0, pz, 12, { col: C('#8d9290'), mode: 0, param: 0.4 });
    b.cyl(px, floorY + 0.12, pz, px, floorY + Hcol, pz, 0.125, 0.115, 14, { col: MAT_RED_LACQUER, param: 0.32 });
    // bracket set above column facing outward
    dougong(b, px, floorY + Hcol, pz, -th, 1.05);
  }
  // Ring beams (额枋) & lattice valances (挂落) + meirenkao on non-axis sides
  const sidePts = [];
  for (let k = 0; k < 6; k++) {
    const thA = k*Math.PI/3, thB = (k+1)*Math.PI/3;
    const ax = cx + Math.cos(thA)*Rc, az = cz + Math.sin(thA)*Rc;
    const bx = cx + Math.cos(thB)*Rc, bz = cz + Math.sin(thB)*Rc;
    sidePts.push([[ax,az],[bx,bz]]);
    const yBeam = floorY + Hcol - 0.12;
    b.cyl(ax, yBeam, az, bx, yBeam, bz, 0.11, 0.11, 4, { col: MAT_RED_DARK, param: 0.5 });
    b.cyl(ax, yBeam + 0.16, az, bx, yBeam + 0.16, bz, 0.09, 0.09, 4, { col: MAT_RED_LACQUER, param: 0.45 });
    // gold trim line along beam
    b.cyl(ax, yBeam + 0.05, az, bx, yBeam + 0.05, bz, 0.035, 0.035, 4, { col: MAT_GOLD, param: 0.4, occ: false });
    // hanging valance lattice below beam (diamond pattern strips)
    const mx = (ax+bx)/2, mz = (az+bz)/2, segL = Rc;
    const ang = Math.atan2(-(bz-az), bx-ax);
    b.pushMat(M4.trs(mx, yBeam - 0.11, mz, 0, ang, 0));
    const vN = 9;
    for (let i = 0; i <= vN; i++) {
      const lx = -segL/2 + (segL*i/vN)*0.92;
      b.box(lx, -0.16, 0, 0.03, 0.32, 0.04, { col: MAT_RED_DARK, occ: false });
    }
    b.box(0, -0.32, 0, segL*0.92, 0.04, 0.05, { col: MAT_RED_DARK, occ: false });
    b.box(0, -0.02, 0, segL*0.94, 0.04, 0.05, { col: MAT_RED_LACQUER, occ: false });
    b.pop();

    // mid-bay dougong along beam
    for (const t of [0.33, 0.67]) {
      const px = lerp(ax, bx, t), pz = lerp(az, bz, t);
      const thMid = (thA + thB)/2;
      dougong(b, px, floorY + Hcol, pz, -thMid, 0.8);
    }

    // k=0: edge from angle 0 to 60 -> midpoint angle 30 (NE-ish in +x,+z? sin60>0 so +z south half!)
    // compute midpoint angle directly
    const thMid = (thA + thB)/2;
    const isNorthSouth = Math.abs(Math.sin(thMid)) > 0.95; // south (90) or north (270)
    if (!isNorthSouth) {
      // shorten slightly so it fits between posts
      const ix0 = lerp(ax, bx, 0.08), iz0 = lerp(az, bz, 0.08);
      const ix1 = lerp(ax, bx, 0.92), iz1 = lerp(az, bz, 0.92);
      placeMeirenkaoOutward(b, cx, cz, ix0, iz0, ix1, iz1, floorY);
    } else {
      // low stone threshold curb on open sides
      b.cyl(ax, floorY, az, bx, floorY, bz, 0.06, 0.06, 4, { col: C('#8a908e'), param: 0.5 });
    }
  }

  // Lower eave roof
  const yEave1 = floorY + Hcol + 0.48;
  curvedRoof(b, { cx, cz, y: yEave1, R: 3.5, H: 1.55, lift: 0.52, sides: 6, rot: 0 });

  // Upper clerestory story (阁层): balcony ring + lit lattice windows + columns
  const yPlat = floorY + 1.95 + Hcol*0.55; // ~ floorY + 3.62 -> set explicit below
  const yStory = yEave1 + 0.92;
  void yPlat;
  const Rstory = 1.42, Hstory = 1.32;
  // balcony floor & trim
  b.cyl(cx, yStory - 0.14, cz, cx, yStory, cz, Rstory + 0.42, Rstory + 0.44, 6, { col: MAT_RED_DARK, param: 0.45 });
  b.cyl(cx, yStory - 0.05, cz, cx, yStory + 0.01, cz, Rstory + 0.45, Rstory + 0.45, 6, { col: MAT_GOLD, param: 0.4 });
  // balcony small balustrade & warm glowing window walls between upper columns
  const cWarmWin = C('#ffcf7a');
  for (let k = 0; k < 6; k++) {
    const th = k*Math.PI/3;
    const px = cx + Math.cos(th)*Rstory, pz = cz + Math.sin(th)*Rstory;
    b.cyl(px, yStory, pz, px, yStory + Hstory, pz, 0.085, 0.08, 10, { col: MAT_RED_LACQUER, param: 0.35 });
    b.cyl(px, yStory + Hstory - 0.05, pz, px, yStory + Hstory + 0.1, pz, 0.12, 0.12, 6, { col: C('#6e1d15'), occ: false });
  }
  for (let k = 0; k < 6; k++) {
    const thA = k*Math.PI/3, thB = (k+1)*Math.PI/3;
    const ax = cx + Math.cos(thA)*Rstory, az = cz + Math.sin(thA)*Rstory;
    const bx = cx + Math.cos(thB)*Rstory, bz = cz + Math.sin(thB)*Rstory;
    // glowing rice-paper window panel recessed
    b.cyl(ax, yStory + 0.45, az, bx, yStory + 0.45, bz, 0.02, 0.02, 4, { col: MAT_RED_DARK, occ: false });
    const mx = (ax+bx)/2, mz = (az+bz)/2;
    const lenW = Rstory - 0.12;
    const ry = Math.atan2(-(bz-az), bx-ax);
    b.pushMat(M4.trs(mx, yStory, mz, 0, ry, 0));
    // warm lit panel
    b.box(0, Hstory*0.52, 0, lenW*0.82, Hstory*0.6, 0.05, { mode: 5, col: cWarmWin, emi: C('#ffc96e', 1.5), param: 0, occ: false });
    // lattice bars over glowing panel (both faces via thickness)
    for (let j = -3; j <= 3; j++) b.box(j*lenW*0.11, Hstory*0.52, 0, 0.026, Hstory*0.62, 0.07, { col: MAT_RED_DARK, occ: false });
    for (let j = 0; j < 3; j++) b.box(0, yStory*0 + Hstory*0.28 + j*Hstory*0.22, 0, lenW*0.86, 0.026, 0.07, { col: MAT_RED_DARK, occ: false });
    // base wall board & top beam
    b.box(0, Hstory*0.15, 0, lenW, Hstory*0.26, 0.08, { col: MAT_RED_LACQUER, param: 0.4, occ: false });
    b.box(0, Hstory - 0.06, 0, lenW + 0.05, 0.12, 0.1, { col: MAT_RED_DARK, occ: false });
    b.pop();
    // upper dougong
    const thMid = (thA + thB)/2;
    dougong(b, mx, yStory + Hstory, mz, -thMid, 0.85);
    void ax; void bx;
  }

  // Upper pyramidal roof
  const yEave2 = yStory + Hstory + 0.44;
  const H2 = 1.95;
  curvedRoof(b, { cx, cz, y: yEave2, R: 2.62, H: H2, lift: 0.44, sides: 6, rot: 0 });

  // Finial (golden glazed 宝顶) + thunder god hanging post (雷公柱) inside
  finial(b, cx, yEave2 + H2 - 0.06, cz, 1.35);
  b.cyl(cx, yStory + 0.3, cz, cx, yEave2 + H2, cz, 0.11, 0.08, 10, { col: MAT_RED_DARK, param: 0.5 });
  b.lathe([[0.11,0],[0.15,0.08],[0.11,0.18],[0.04,0.26]].map(([r,yy])=>[r,yy+yStory+0.12]), cx, 0, cz, 10, { col: MAT_GOLD, mode: 0, param: 0.35 });

  // Plaque on south eave (facing pool & garden gate)
  b.box(cx, yEave1 + 0.22, cz + 3.05, 1.52, 0.48, 0.06, { col: C('#1a1410') });
  b.quad([cx - 0.74, yEave1 + 0.44, cz + 3.085], [cx + 0.74, yEave1 + 0.44, cz + 3.085], [cx + 0.74, yEave1 - 0.01, cz + 3.085], [cx - 0.74, yEave1 - 0.01, cz + 3.085], {
    tex: T('plaque_ting'), mode: 3, param: 0.5, col: C('#ffffff'), emi: C('#ffcf78', 0.28)
  });

  // Eave red lanterns at 6 corners + central big lantern
  for (let k = 0; k < 6; k++) {
    const th = k*Math.PI/3;
    const lx = cx + Math.cos(th)*3.62, lz = cz + Math.sin(th)*3.62;
    const ly = yEave1 + 0.22 - 0.62;
    hangingLantern(b, lx, ly, lz, 0.24, 0.38, lx, yEave1 + 0.15, lz, k % 2 === 0, 1.65);
  }
  hangingLantern(b, cx, floorY + 2.35, cz, 0.34, 0.54, cx, floorY + 3.25, cz, true, 1.8);

  // Interior stone table set
  stoneTableSet(b, cx, floorY, cz, 1.05, true);

  // Interior warm lights + eave wash lights so double roofs read clearly on rainy night
  addLight(cx, floorY + 2.15, cz, '#ff9b3d', 5.0, 13.5);
  addLight(cx, yStory + 0.8, cz, '#ffb457', 3.0, 9.0, 0.15);
  addLight(cx, yEave1 + 0.45, cz + 3.4, '#ffbd68', 2.6, 8.5, 0.15);
  addLight(cx, yEave1 + 0.45, cz - 3.4, '#ffbd68', 2.2, 8.5, 0.2);
  addLight(cx - 3.6, yEave1 + 2.0, cz - 1.2, '#82b4ff', 2.0, 10.0, 0.25);
  addLight(cx + 3.4, yEave1 + 1.8, cz + 1.4, '#82b4ff', 1.8, 10.0, 0.25);

  // Eave drip water curtains (6 sides)
  fxRainCurtainHex(cx, cz, yEave1 - 0.06, 3.44, 2.2, 6, 0);
  fxRainCurtainHex(cx, cz, yEave2 - 0.06, 2.58, 1.9, 6, 0);
}

function fxRainCurtainHex(cx, cz, yTop, R, dropLen, sides, rot) {
  for (let k = 0; k < sides; k++) {
    const thA = rot + k*TAU/sides, thB = rot + (k+1)*TAU/sides;
    const ax = cx + Math.cos(thA)*R, az = cz + Math.sin(thA)*R;
    const bx = cx + Math.cos(thB)*R, bz = cz + Math.sin(thB)*R;
    // subdivide edge into 4 segments for curve fidelity
    const nSub = 4;
    for (let s = 0; s < nSub; s++) {
      const x0 = lerp(ax, bx, s/nSub), z0 = lerp(az, bz, s/nSub);
      const x1 = lerp(ax, bx, (s+1)/nSub), z1 = lerp(az, bz, (s+1)/nSub);
      fxBatch.quad([x0, yTop, z0], [x1, yTop, z1], [x1, yTop - dropLen, z1], [x0, yTop - dropLen, z0], {
        mode: 9, param: 1, col: [1,1,1], emi: [0.42, 0.50, 0.58], uv: [0, 0, 1.2, 0, 1.2, dropLen, 0, dropLen]
      });
    }
  }
}

// Quad light cone (soft additive volumetric cone under lamp)
function lightCone(x, yTop, z, rTop, rBot, h, colArr, strength = 0.06) {
  fxBatch.cyl(x, yTop - h, z, x, yTop, z, rBot, rTop, 20, { mode: 8, param: strength, col: [0,0,0], emi: colArr, capTop: false, capBottom: false, occ: false });
}

function buildSquarePavilion(b, cx, cz, groundY) {
  const floorY = groundY + 0.42;
  b.box(cx, groundY + 0.12, cz, 3.3, 0.26, 3.3, { col: C('#68706e'), param: 0.5 });
  b.box(cx, groundY + 0.32, cz, 2.95, 0.18, 2.95, { col: C('#8b9290'), param: 0.4 });
  const Rc = 1.32, Hcol = 2.55; // columns at 45,135,225,315 deg radius Rc*sqrt2
  const rPos = Rc * Math.SQRT2;
  for (let k = 0; k < 4; k++) {
    const th = Math.PI/4 + k*Math.PI/2;
    const px = cx + Math.cos(th)*rPos, pz = cz + Math.sin(th)*rPos;
    b.cyl(px, floorY, pz, px, floorY + Hcol, pz, 0.105, 0.098, 12, { col: MAT_RED_LACQUER, param: 0.35 });
    b.cyl(px, floorY, pz, px, floorY + 0.12, pz, 0.16, 0.14, 10, { col: C('#8d9290'), param: 0.45 });
    dougong(b, px, floorY + Hcol, pz, -th, 0.85);
  }
  for (let k = 0; k < 4; k++) {
    const thA = Math.PI/4 + k*Math.PI/2, thB = Math.PI/4 + (k+1)*Math.PI/2;
    const ax = cx + Math.cos(thA)*rPos, az = cz + Math.sin(thA)*rPos;
    const bx = cx + Math.cos(thB)*rPos, bz = cz + Math.sin(thB)*rPos;
    b.cyl(ax, floorY + Hcol - 0.12, az, bx, floorY + Hcol - 0.12, bz, 0.09, 0.09, 4, { col: MAT_RED_DARK });
    if (k !== 2 && k !== 0) { // keep south-ish & east-ish open? k=0 mid at 90deg? mid of 45..135 is 90 (+z south): open k=0 and k=2 (270 north)
    }
    const thMid = (thA + thB)/2;
    if (Math.abs(Math.sin(thMid)) < 0.95) {
      placeMeirenkaoOutward(b, cx, cz, lerp(ax,bx,0.09), lerp(az,bz,0.09), lerp(ax,bx,0.91), lerp(az,bz,0.91), floorY);
    }
    // eave lanterns at corners
    const yEave = floorY + Hcol + 0.42;
    const lx = cx + Math.cos(thA)*2.02, lz = cz + Math.sin(thA)*2.02;
    hangingLantern(b, lx, yEave - 0.48, lz, 0.19, 0.3, lx, yEave - 0.1, lz, false, 1.55);
  }
  const yEave = floorY + Hcol + 0.42;
  curvedRoof(b, { cx, cz, y: yEave, R: 1.98, H: 1.42, lift: 0.38, sides: 4, rot: Math.PI/4 });
  finial(b, cx, yEave + 1.4, cz, 0.95);
  stoneTableSet(b, cx, floorY, cz, 0.78, false);
  addLight(cx, floorY + 1.85, cz, '#ffa242', 2.2, 8.5);
  fxRainCurtainHex(cx, cz, yEave - 0.05, 1.92, 1.5, 4, Math.PI/4);
}

// Curved double-pitched roof along a corridor segment (length L along local X, width W along local Z)
function corridorRoof(b, len, W, hRise, yBase) {
  for (const side of [-1, 1]) {
    b.surface(40, 4, (u, v) => {
      const lx = lerp(-len/2 - 0.25, len/2 + 0.25, u);
      const lz = side * v * (W/2 + 0.32);
      const curve = 1 - Math.pow(v, 0.8);
      // upturn at both ends
      const endLift = Math.pow(Math.abs(u - 0.5)*2, 5) * 0.14;
      const ly = yBase + hRise * curve + endLift;
      const rib = Math.cos(u * (len + 0.5) * 20) * 0.012;
      return [lx, ly + rib, lz];
    }, { col: MAT_TILE, mode: 0, param: 0.36, flipNormal: side < 0, flipIdx: side < 0 });
    b.box(0, yBase - 0.02, side*(W/2 + 0.32), len + 0.5, 0.08, 0.05, { col: MAT_TILE_DARK });
  }
  // ridge
  b.box(0, yBase + hRise + 0.04, 0, len + 0.55, 0.12, 0.16, { col: MAT_TILE_DARK });
  // underside warm wood ceiling
  b.box(0, yBase + 0.02, 0, len + 0.3, 0.05, W + 0.35, { col: C('#3c261b'), skipBottom: false });
}

function buildCorridorSeg(b, x0, z0, x1, z1, y0, innerSign) {
  const dx = x1-x0, dz = z1-z0, len = Math.hypot(dx, dz);
  const ry = Math.atan2(-dz, dx);
  b.pushMat(M4.trs((x0+x1)/2, y0, (z0+z1)/2, 0, ry, 0));
  // stone base platform
  b.box(0, 0.11, 0, len, 0.22, 1.85, { col: C('#7d8482'), param: 0.45 });
  const W = 1.52, Hcol = 2.5;
  const nBay = Math.max(2, Math.round(len / 2.15));
  // two rows of columns at local z = +-W/2
  for (let i = 0; i <= nBay; i++) {
    const lx = -len/2 + (len * i / nBay);
    for (const sz of [-1, 1]) {
      b.cyl(lx, 0.22, sz*W/2, lx, Hcol, sz*W/2, 0.085, 0.08, 10, { col: MAT_RED_LACQUER, param: 0.35 });
      b.cyl(lx, 0.22, sz*W/2, lx, 0.3, sz*W/2, 0.12, 0.11, 8, { col: C('#8a908e'), param: 0.4 });
    }
  }
  // beams, benches, rafters, lanterns
  for (const sz of [-1, 1]) {
    b.box(0, Hcol - 0.08, sz*W/2, len, 0.16, 0.14, { col: MAT_RED_DARK });
    b.box(0, Hcol + 0.04, sz*W/2, len, 0.06, 0.16, { col: MAT_GOLD });
  }
  for (let i = 0; i < nBay; i++) {
    const lx0 = -len/2 + len*i/nBay, lx1 = -len/2 + len*(i+1)/nBay;
    const lxm = (lx0 + lx1)/2;
    // meirenkao on the outer side (away from pond), open rail on pond side
    const benchSideZ = -innerSign * W/2;
    // use direct bench aligned local X
    b.box(lxm, 0.44, benchSideZ, lx1 - lx0 - 0.18, 0.05, 0.38, { col: C('#8c2c20'), param: 0.35 });
    b.box(lxm, 0.74, benchSideZ - innerSign*0.17, lx1 - lx0 - 0.2, 0.5, 0.035, { col: MAT_RED_LACQUER, param: 0.4 });
    // open side low balustrade bar
    const openZ = innerSign * W/2;
    b.box(lxm, 0.72, openZ, lx1 - lx0 - 0.18, 0.045, 0.08, { col: C('#9e3325'), param: 0.35 });
    for (let r = 0; r < 5; r++) b.box(lerp(lx0+0.12, lx1-0.12, r/4), 0.47, openZ, 0.03, 0.48, 0.04, { col: MAT_RED_DARK, occ: false });
    // rafters across width
    for (let r = 0; r < 5; r++) {
      const rx = lerp(lx0+0.1, lx1-0.1, r/4);
      b.box(rx, Hcol + 0.12, 0, 0.06, 0.08, W + 0.65, { col: MAT_RED_DARK, occ: false });
    }
    // small hanging lantern under each bay center
    hangingLantern(b, lxm, Hcol - 0.34, 0, 0.15, 0.24, lxm, Hcol, 0, i % 2 === 0, 1.5);
  }
  corridorRoof(b, len, W + 0.3, 0.72, Hcol + 0.15);
  b.pop();
  // world light along corridor center
  addLight((x0+x1)/2, y0 + Hcol - 0.4, (z0+z1)/2, '#ff9b40', 2.0, 7.5);
}

// Stone arch bridge along Z from zSouth (>zNorth) to zNorth at x=cx
function archBridge(b, cx, zSouth, zNorth, width, groundY, waterY) {
  const L = zSouth - zNorth;
  const spanArch = (t) => {
    // bridge walking surface height
    return groundY + 1.12 * Math.pow(Math.sin(Math.PI * clamp(t, 0, 1)), 0.88);
  };
  // under-arch soffit curve (ellipse-like arch opening)
  const archUnder = (t) => {
    const s = Math.max(0, Math.sin(Math.PI * clamp(t, 0, 1)));
    return (waterY - 0.35) + (1.12 + 0.52) * Math.pow(s, 0.72);
  };
  const steps = 26, hw = width/2;
  // side walls with real arch opening (left & right)
  for (const side of [-1, 1]) {
    const x = cx + side*hw;
    for (let i = 0; i < steps; i++) {
      const t0 = i/steps, t1 = (i+1)/steps;
      const za = lerp(zSouth, zNorth, t0), zb = lerp(zSouth, zNorth, t1);
      const yaTop = spanArch(t0) - 0.03, ybTop = spanArch(t1) - 0.03;
      const yaBot = Math.min(yaTop - 0.12, archUnder(t0)), ybBot = Math.min(ybTop - 0.12, archUnder(t1));
      const col = mixC(C('#7d8583'), C('#98a09d'), noise2(i*0.4, side));
      // outer side quad
      b.quad([x, yaTop, za], [x, ybTop, zb], [x, ybBot, zb], [x, yaBot, za], { col, param: 0.38, mode: 0 });
      // inner side quad (bridge interior thickness)
      const xi = cx + side*(hw - 0.22);
      b.quad([xi, yaTop, za], [xi, yaBot, za], [xi, ybBot, zb], [xi, ybTop, zb], { col, param: 0.38, mode: 0 });
      // arch barrel underside strip between xi and x along soffit
      if (yaBot > waterY + 0.02 || ybBot > waterY + 0.02) {
        b.quad([xi, yaBot, za], [xi, ybBot, zb], [x, ybBot, zb], [x, yaBot, za], { col: C('#59615f'), param: 0.45, mode: 0 });
      }
      // arch ring voussoir face band (券脸石 lighter strip)
      const dA = archUnder(t0) + 0.14, dB = archUnder(t1) + 0.14;
      if (yaBot > waterY - 0.2) {
        b.quad([x + side*0.015, dA, za], [x + side*0.015, dB, zb], [x + side*0.015, yaBot, zb], [x + side*0.015, yaBot, za], { col: C('#a6ada8'), param: 0.4, mode: 0 });
      }
    }
    // bridge end spandrel walls below bank
    b.box(cx + side*(hw - 0.11), (groundY + waterY - 0.6)/2, zSouth + 0.35, 0.22, groundY - waterY + 0.6, 0.8, { col: C('#737b79'), param: 0.45 });
    b.box(cx + side*(hw - 0.11), (groundY + waterY - 0.6)/2, zNorth - 0.35, 0.22, groundY - waterY + 0.6, 0.8, { col: C('#737b79'), param: 0.45 });
  }
  // stone steps on bridge deck (treads + risers)
  for (let i = 0; i < steps; i++) {
    const t0 = i/steps, t1 = (i+1)/steps, tm = (t0+t1)/2;
    const za = lerp(zSouth, zNorth, t0), zb = lerp(zSouth, zNorth, t1);
    const hA = spanArch(t0), hB = spanArch(t1), hM = spanArch(tm);
    const segLen = Math.abs(zb - za);
    // tread block top at max of hA,hB for climbing feel
    const topH = Math.max(hA, hB);
    const tone = 0.85 + 0.25*hash2(i, 7);
    b.box(cx, (topH + 0.05)/2, (za+zb)/2, width - 0.3, topH - 0.05, segLen + 0.015, { col: scaleC(C('#8e9592'), tone), param: 0.28 });
    void hM;
  }
  // side curbs & balustrades (posts + panels following arch)
  const postsPerSide = 7;
  for (const side of [-1, 1]) {
    const xr = cx + side*(hw - 0.12);
    const postTops = [];
    for (let i = 0; i <= postsPerSide; i++) {
      const t = i / postsPerSide;
      const z = lerp(zSouth, zNorth, t), yb = spanArch(t);
      b.box(xr, yb + 0.42, z, 0.15, 0.84, 0.15, { col: C('#949b98'), param: 0.38 });
      // lotus bud finial on post (望柱头)
      b.lathe([[0.09,0],[0.105,0.06],[0.07,0.15],[0.02,0.21]].map(([r,yy])=>[r,yy + yb + 0.84]), xr, 0, z, 10, { col: C('#a8aeaa'), mode: 0, param: 0.35 });
      postTops.push([xr, yb, z]);
    }
    for (let i = 0; i < postsPerSide; i++) {
      const a = postTops[i], c = postTops[i+1];
      // handrail (寻杖)
      b.cyl(a[0], a[1] + 0.74, a[2], c[0], c[1] + 0.74, c[2], 0.055, 0.055, 6, { col: C('#a2a8a5'), param: 0.35 });
      // panel (栏板)
      const ya0 = a[1] + 0.1, ya1 = a[1] + 0.64, yb0 = c[1] + 0.1, yb1 = c[1] + 0.64;
      b.quad([xr - side*0.035, ya1, a[2]], [xr - side*0.035, yb1, c[2]], [xr - side*0.035, yb0, c[2]], [xr - side*0.035, ya0, a[2]], { col: C('#858d8a'), param: 0.4 });
      b.quad([xr + side*0.035, ya0, a[2]], [xr + side*0.035, yb0, c[2]], [xr + side*0.035, yb1, c[2]], [xr + side*0.035, ya1, a[2]], { col: C('#858d8a'), param: 0.4 });
    }
  }
  // Carved keystone (龙门石) at arch crown on both sides
  for (const side of [-1, 1]) {
    b.box(cx + side*(hw + 0.02), spanArch(0.5) - 0.45, (zSouth+zNorth)/2, 0.08, 0.42, 0.32, { col: C('#b2b7b0'), param: 0.4 });
  }
  // Four red lanterns on poles at bridge entrances
  for (const [zz, idx] of [[zSouth + 0.28, 0], [zNorth - 0.28, 1]]) {
    for (const side of [-1, 1]) {
      const px = cx + side*(hw + 0.32), pz = zz;
      b.cyl(px, groundY, pz, px, groundY + 2.75, pz, 0.055, 0.045, 8, { col: C('#33251d'), param: 0.55 });
      b.cyl(px, groundY, pz, px, groundY + 0.22, pz, 0.16, 0.14, 8, { col: C('#5f6765'), param: 0.5 });
      // curved hook arm toward bridge
      b.cyl(px, groundY + 2.72, pz, px - side*0.32, groundY + 2.72, pz, 0.028, 0.024, 6, { col: C('#33251d'), occ: false });
      hangingLantern(b, px - side*0.28, groundY + 2.36, pz, 0.22, 0.34, px - side*0.28, groundY + 2.72, pz, idx === 0, 1.75);
    }
  }
  addLight(cx, groundY + 2.5, zSouth + 0.2, '#ff9540', 3.2, 11.0);
  addLight(cx, groundY + 2.5, zNorth - 0.2, '#ff9540', 2.8, 10.0);
  // warm side-lantern wash on west arch face + cool moon sheen on pond for readable stone arch & reflections
  addLight(cx - hw - 0.5, groundY + 2.1, (zSouth + zNorth) * 0.5 + 0.4, '#ffb15c', 2.2, 8.5, 0.15);
  addLight(cx - 3.4, waterY + 3.4, (zSouth + zNorth) * 0.5 - 0.4, '#82bcff', 2.0, 12.0, 0.22);
  b.regOcc(cx - hw, waterY, zNorth, cx + hw, groundY + 1.3, zSouth);
}

// Retro rounded car via lofted superellipse sections
function car(b, cx, cy, cz, ry, bodyHex, opts = {}) {
  b.pushMat(M4.trs(cx, cy, cz, 0, ry, 0));
  const col = C(bodyHex);
  const L = 3.85;
  const profile = (u) => {
    // u: 0 rear -> 1 front, returns [halfW, centerY, halfH]
    // hood at u>0.74, cabin 0.28..0.74, trunk u<0.28
    const bell = (a, b, x) => smoothstep(a, b, x);
    const cab = bell(0.18, 0.34, u) * (1 - bell(0.66, 0.84, u));
    const taper = 0.88 + 0.12 * Math.sin(Math.PI * clamp(u*0.85 + 0.08, 0, 1));
    const hw = 0.82 * taper * (1 - 0.06*cab);
    const yBot = 0.3, yBelt = 0.86 + 0.06*Math.sin(u*Math.PI);
    const yRoof = lerp(yBelt, 1.44, cab);
    const yc = (yBot + yRoof)/2, hh = (yRoof - yBot)/2;
    return [hw, yc, hh, cab];
  };
  const nU = 24, nT = 24;
  const base = (b.nFloats / FLOATS_PER_VERT) | 0;
  const ring = (i, j, inset, colOverride) => {
    const u = i / nU, th = (j / nT) * TAU;
    const [hw, yc, hh] = profile(u);
    const ct = Math.cos(th), st = Math.sin(th);
    let x = Math.sign(ct)*Math.pow(Math.abs(ct), 0.52)*(hw - inset);
    let y = yc + Math.sign(st)*Math.pow(Math.abs(st), 0.55)*(hh - inset*0.6);
    const z = (u - 0.5) * L;
    b.col = colOverride || col;
    b.addVert(x, y, z, x/(hw*hw), (y-yc)/(hh*hh), 0, u, j/nT);
  };
  for (let i = 0; i <= nU; i++) for (let j = 0; j <= nT; j++) ring(i, j, 0);
  b.col = col;
  for (let i = 0; i < nU; i++) {
    for (let j = 0; j < nT; j++) {
      const a = base + i*(nT+1) + j, b2 = a + 1, c = a + (nT+1), d = c + 1;
      b.addIdx(a, c, b2); b.addIdx(b2, c, d);
    }
  }
  // cap front & rear bumpers (approx plates)
  for (const [uEnd, sgn] of [[0, -1], [1, 1]]) {
    const [hw, yc, hh] = profile(uEnd);
    const zc = (uEnd - 0.5)*L;
    const c0 = (b.nFloats / FLOATS_PER_VERT) | 0;
    b.addVert(0, yc, zc, 0, 0, sgn, 0.5, 0.5);
    for (let j = 0; j <= nT; j++) {
      const th = (j/nT)*TAU, ct = Math.cos(th), st = Math.sin(th);
      b.addVert(Math.sign(ct)*Math.pow(Math.abs(ct), 0.52)*hw, yc + Math.sign(st)*Math.pow(Math.abs(st), 0.55)*hh, zc, 0, 0, sgn, 0.5, 0.5);
    }
    for (let j = 0; j < nT; j++) b.addIdx(c0, c0 + 2 + j, c0 + 1 + j);
    void sgn;
  }
  // window glass band slightly offset on cabin side + roof (draw dark glossy glass panels over body)
  b.set(C('#101b24'), 0, 0.06);
  for (const side of [-1, 1]) {
    // side windows: u 0.32..0.70, upper band angle where sin(th)>0.35
    const nuW = 10, nvW = 4;
    b.surface(nuW, nvW, (u, v) => {
      const uu = lerp(0.31, 0.70, u);
      const [hw, yc, hh] = profile(uu);
      const th = lerp(0.22*Math.PI, 0.72*Math.PI, side > 0 ? v : 1 - v); // hmm handle both sides explicitly below
      void th; void hw; void yc; void hh; return [0,0,0];
    }, { skip: true });
    // manual side window quads: two windows (front & rear door glass) placed on side slope
    for (const [uA, uB] of [[0.33, 0.49], [0.515, 0.68]]) {
      const pt = (uu, yy) => {
        const [hw, yc, hh] = profile(uu);
        // find x at height yy: superellipse inverse
        const ny = clamp(Math.abs(yy - yc)/hh, 0, 0.999);
        const ct = Math.pow(1 - Math.pow(ny, 1/0.55), 1/0.52);
        return [side*(hw*ct + 0.012), yy, (uu - 0.5)*L];
      };
      const yLow = 0.93, yHigh = 1.3;
      b.quad(pt(uA, yHigh), pt(uB, yHigh), pt(uB, yLow), pt(uA, yLow), { col: C('#0e1922'), param: 0.06, mode: 0 });
    }
  }
  // front & rear windshields
  const windPt = (u, v) => {
    const [hw, yc, hh] = profile(u);
    const th = lerp(0.16*Math.PI, 0.84*Math.PI, v); // across top
    const ct = Math.cos(th), st = Math.sin(th);
    return [Math.sign(ct)*Math.pow(Math.abs(ct), 0.52)*hw + Math.sign(ct)*0.012, yc + Math.sign(st)*Math.pow(Math.abs(st), 0.55)*hh + 0.015, (u-0.5)*L];
  };
  b.surface(8, 5, (u, v) => windPt(lerp(0.66, 0.815, u), lerp(0, 1, v)), { col: C('#0e1922'), param: 0.06, mode: 0, flipNormal: false });
  b.surface(8, 5, (u, v) => windPt(lerp(0.185, 0.33, u), lerp(0, 1, v)), { col: C('#0e1922'), param: 0.06, mode: 0 });

  // chrome bumpers
  b.set(C('#c8ced2'), 0, 0.15);
  b.box(0, 0.38, L/2 - 0.01, 1.52, 0.11, 0.14, { col: C('#c8ced2'), param: 0.15 });
  b.box(0, 0.38, -L/2 + 0.01, 1.52, 0.11, 0.14, { col: C('#c8ced2'), param: 0.15 });
  // grille bars
  for (let g = -2; g <= 2; g++) b.box(g*0.09, 0.58, L/2 - 0.015, 0.02, 0.2, 0.04, { col: C('#b8c0c6'), param: 0.15, occ: false });
  // headlights & taillights
  for (const side of [-1, 1]) {
    b.sphere(side*0.56, 0.7, L/2 - 0.05, 0.14, 0.13, 0.09, 12, 8, { col: C('#ffe9b8'), mode: 5, emi: C('#ffe2a6', 5.5), occ: false });
    b.torus(side*0.56, 0.7, L/2 - 0.03, 0.14, 0.018, 14, 6, { axis: 'z', col: C('#d0d6da'), param: 0.2, occ: false });
    b.box(side*0.58, 0.68, -L/2 + 0.015, 0.24, 0.14, 0.05, { col: C('#ff2a20'), mode: 5, emi: C('#ff2d1e', 4.0), param: 0, occ: false });
    // mirrors
    b.box(side*0.86, 1.0, 0.62, 0.14, 0.1, 0.12, { col, param: 0.2, occ: false });
  }
  // license plates
  b.box(0, 0.38, L/2 + 0.065, 0.46, 0.14, 0.01, { mode: 1, col: C('#ffffff'), param: 0.5, tex: T('car_license'), occ: false });
  b.box(0, 0.4, -L/2 - 0.065, 0.46, 0.14, 0.01, { mode: 1, col: C('#ffffff'), param: 0.5, tex: T('car_license'), occ: false });
  // wheels (axis X)
  for (const wx of [-0.78, 0.78]) {
    for (const wz of [-1.2, 1.2]) {
      b.torus(wx, 0.33, wz, 0.22, 0.105, 18, 10, { axis: 'x', col: C('#161819'), param: 0.8 });
      b.cyl(wx - 0.06, 0.33, wz, wx + 0.06, 0.33, wz, 0.16, 0.16, 12, { col: C('#9aa2a8'), param: 0.25 });
      for (let sp = 0; sp < 5; sp++) {
        const a = sp*TAU/5;
        b.box(wx + Math.sign(wx)*0.065, 0.33 + Math.cos(a)*0.08, wz + Math.sin(a)*0.08, 0.01, 0.16, 0.03, { col: C('#c8cfd4'), param: 0.2, ry: 0, rx: -a, occ: false });
      }
    }
  }
  b.pop();

  if (opts.lights !== false) {
    // world positions of headlights & taillights
    const m = M4.trs(cx, cy, cz, 0, ry, 0);
    const hl = M4.xform(m, 0, 0.7, L/2 + 0.5);
    const tl = M4.xform(m, 0, 0.7, -L/2 - 0.35);
    addLight(hl[0], hl[1], hl[2], '#ffdf9e', 3.0, 10.0);
    addLight(tl[0], tl[1], tl[2], '#ff2b1e', 1.6, 5.0);
  }
  b.regOcc(cx - 1.3, cy, cz - 2.2, cx + 1.3, cy + 1.5, cz + 2.2);
}

// Vending machine with 3D bottles behind glass
function vendingMachine(b, glassB, x, y, z, ry, kind = 'blue') {
  b.pushMat(M4.trs(x, y, z, 0, ry, 0));
  glassB.pushMat(M4.trs(x, y, z, 0, ry, 0));
  const bodyC = kind === 'blue' ? C('#1d5fd6') : C('#cf2c24');
  const w = 1.08, h = 1.95, d = 0.8;
  b.box(0, h/2, 0, w, h, d, { col: bodyC, param: 0.28 });
  b.box(0, 0.03, 0, w + 0.02, 0.06, d + 0.02, { col: C('#22262b'), param: 0.6 });
  // interior back panel (lit) & side inner walls
  const fz = d/2 + 0.005;
  b.box(-0.14, 1.13, fz - 0.02, 0.72, 0.95, 0.02, { mode: 5, col: C('#e8f4ff'), emi: C('#e3f1ff', 2.2), param: 0, occ: false });
  // shelf rows + bottles
  const drinkCols = [C('#d8261c'), C('#1f9e45'), C('#ff8c1a'), C('#2477e8'), C('#5a3416'), C('#4fa3d9'), C('#f2c324')];
  for (let row = 0; row < 3; row++) {
    const sy = 0.72 + row*0.29;
    b.box(-0.14, sy, fz + 0.08, 0.72, 0.02, 0.18, { col: C('#c8d2dc'), param: 0.4, occ: false });
    // small price tag strip
    b.box(-0.14, sy - 0.025, fz + 0.172, 0.7, 0.025, 0.008, { mode: 5, col: C('#ffffff'), emi: C('#ffffff', 0.9), param: 0, occ: false });
    for (let k = 0; k < 6; k++) {
      const bx = -0.43 + k*0.115, bz = fz + 0.09;
      const dc = drinkCols[(k + row*3 + (kind==='red'?2:0)) % drinkCols.length];
      b.cyl(bx, sy + 0.01, bz, bx, sy + 0.17, bz, 0.041, 0.041, 8, { col: dc, param: 0.25, occ: false });
      b.cyl(bx, sy + 0.06, bz, bx, sy + 0.11, bz, 0.042, 0.042, 8, { col: C('#f5f2ea'), param: 0.4, occ: false });
      b.cyl(bx, sy + 0.17, bz, bx, sy + 0.205, bz, 0.022, 0.022, 6, { col: dc, occ: false });
      b.cyl(bx, sy + 0.205, bz, bx, sy + 0.22, bz, 0.023, 0.023, 6, { col: C('#ffffff'), occ: false });
    }
  }
  // display window glass
  glassB.set(C('#d8ecff'), 4, 0.12);
  glassB.quad([-0.5, 1.62, fz + 0.185], [0.22, 1.62, fz + 0.185], [0.22, 0.65, fz + 0.185], [-0.5, 0.65, fz + 0.185], { group: true, mode: 4, param: 0.12, col: C('#d8ecff') });
  // window frame bezel
  b.set(C('#1b1f24'), 0, 0.4);
  b.box(-0.14, 1.64, fz + 0.185, 0.76, 0.035, 0.04, { col: C('#1b1f24') });
  b.box(-0.14, 0.64, fz + 0.185, 0.76, 0.035, 0.04, { col: C('#1b1f24') });
  b.box(-0.515, 1.14, fz + 0.185, 0.035, 1.0, 0.04, { col: C('#1b1f24') });
  b.box(0.235, 1.14, fz + 0.185, 0.035, 1.0, 0.04, { col: C('#1b1f24') });
  // control panel on right
  b.box(0.38, 1.2, fz + 0.01, 0.26, 0.75, 0.03, { col: C('#2b3138'), param: 0.4 });
  // LCD screen
  b.box(0.38, 1.46, fz + 0.03, 0.2, 0.11, 0.01, { mode: 5, col: C('#4fd8ff'), emi: C('#38c8ff', 2.0), param: 0, occ: false });
  // selection buttons (lit green/amber)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      const lit = (r + c) % 3 === 0;
      b.box(0.33 + c*0.1, 1.3 - r*0.085, fz + 0.03, 0.07, 0.045, 0.015, { mode: lit ? 5 : 0, col: lit ? C('#7dffb0') : C('#e8a33b'), emi: lit ? C('#5dff9c', 2.0) : [0,0,0], param: lit ? 0 : 0.3, occ: false });
    }
  }
  // coin slot
  b.box(0.38, 0.92, fz + 0.03, 0.04, 0.12, 0.02, { col: C('#b5bcc2'), param: 0.25, occ: false });
  // top lit banner
  const tex = T(kind === 'blue' ? 'vend_blue_top' : 'vend_red_top');
  b.quad([-w/2 + 0.03, h - 0.02, fz + 0.012], [w/2 - 0.03, h - 0.02, fz + 0.012], [w/2 - 0.03, h - 0.37, fz + 0.012], [-w/2 + 0.03, h - 0.37, fz + 0.012], {
    tex, mode: 2, param: 1.55, col: C('#ffffff')
  });
  // pickup slot (dark recess with flap)
  b.box(0, 0.25, fz + 0.005, 0.72, 0.26, 0.03, { col: C('#111316'), param: 0.8 });
  b.box(0, 0.33, fz + 0.03, 0.66, 0.12, 0.01, { col: C('#2c333b'), param: 0.35 });
  b.pop();
  glassB.pop();
}

// Global scene batches (shared by garden & street builders)
const mainBatch = new Batch('opaque');
const glassBatch = new Batch('glass');
const groundBatch = new Batch('ground');
const waterBatch = new Batch('water');
const fxBatch = new Batch('fx');



