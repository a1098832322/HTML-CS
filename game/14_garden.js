// ==== 05_garden.js ====
// ============================================================================
// 05 GARDEN: 听雨园 (Pavilion, pond, arch bridge, rockery, walls, flora)
// ============================================================================

function smoothClosedPoly(ctrl, sub = 8) {
  const out = [], n = ctrl.length;
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let j = 0; j < sub; j++) {
      const t = j / sub, t2 = t*t, t3 = t2*t;
      const x = 0.5*((2*p1[0]) + (-p0[0]+p2[0])*t + (2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2 + (-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3);
      const z = 0.5*((2*p1[1]) + (-p0[1]+p2[1])*t + (2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2 + (-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3);
      out.push([x, z]);
    }
  }
  return out;
}
function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
}
function distToPoly(x, z, poly) {
  let dmin = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j][0], az = poly[j][1], bx = poly[i][0], bz = poly[i][1];
    const dx = bx-ax, dz = bz-az, l2 = dx*dx + dz*dz || 1e-9;
    const t = clamp(((x-ax)*dx + (z-az)*dz)/l2, 0, 1);
    const d = Math.hypot(x - (ax+t*dx), z - (az+t*dz));
    if (d < dmin) dmin = d;
  }
  return dmin;
}
function offsetPoly(poly, d) {
  // outward offset using edge normals average (assumes polygon CCW or CW: test signed area)
  const n = poly.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i+1)%n]; area += a[0]*b[1] - b[0]*a[1]; }
  const s = area > 0 ? 1 : -1; // for CCW (area>0) outward normal of edge (dx,dz) is (dz, -dx)
  const out = [];
  for (let i = 0; i < n; i++) {
    const pPrev = poly[(i-1+n)%n], pCur = poly[i], pNext = poly[(i+1)%n];
    const e1x = pCur[0]-pPrev[0], e1z = pCur[1]-pPrev[1], l1 = Math.hypot(e1x, e1z)||1;
    const e2x = pNext[0]-pCur[0], e2z = pNext[1]-pCur[1], l2 = Math.hypot(e2x, e2z)||1;
    let nx = (e1z/l1 + e2z/l2)*s, nz = -(e1x/l1 + e2x/l2)*s;
    const nl = Math.hypot(nx, nz) || 1; nx/=nl; nz/=nl;
    out.push([pCur[0] + nx*d, pCur[1] + nz*d]);
  }
  return out;
}

function groundQuad(gb, x0, z0, x1, z1, y, zone) {
  const base = (gb.nFloats / FLOATS_PER_VERT) | 0;
  const om = gb.mode; gb.mode = zone;
  gb.addVert(x0, y, z1, 0, 1, 0, 0, 0);
  gb.addVert(x1, y, z1, 0, 1, 0, 0, 0);
  gb.addVert(x1, y, z0, 0, 1, 0, 0, 0);
  gb.addVert(x0, y, z0, 0, 1, 0, 0, 0);
  gb.addIdx(base, base+1, base+2); gb.addIdx(base, base+2, base+3);
  gb.mode = om;
}

// Pitched Chinese tile roof with ridge & ornaments (门楼/牌坊顶)
function pitchedRoof(b, cx, yBase, cz, w, d, hRise, opts = {}) {
  const colTile = opts.col || MAT_TILE, colRidge = MAT_TILE_DARK;
  const overW = 0.36, overD = 0.42;
  const W = w + overW*2, D = d + overD*2;
  for (const side of [-1, 1]) {
    b.surface(48, 6, (u, v) => {
      const lx = lerp(-W/2, W/2, u);
      const lz = side * v * (D/2);
      // concave curve + upturned eaves along ends
      const curve = 1 - Math.pow(v, 0.82);
      const endU = Math.pow(Math.abs(u - 0.5)*2, 4.5);
      const ly = yBase + hRise * curve + endU * (0.16 + v*0.34);
      const rib = Math.cos(u * W * 21) * 0.014 * (0.3 + v*0.7);
      return [cx + lx, ly + rib, cz + lz];
    }, { col: colTile, mode: 0, param: 0.42, flipNormal: side < 0, flipIdx: side < 0 });
    // eave fascia + rafters
    for (let r = 0; r < 18; r++) {
      const u = (r + 0.5)/18;
      const lx = lerp(-W/2 + 0.05, W/2 - 0.05, u);
      const endU = Math.pow(Math.abs(u - 0.5)*2, 4.5);
      const yE = yBase + endU * 0.5 - 0.04;
      b.cyl(cx + lx, yE - 0.1, cz + side*(d/2 - 0.1), cx + lx, yE, cz + side*(D/2 - 0.06), 0.025, 0.025, 4, { col: MAT_RED_DARK, occ: false });
    }
    b.box(cx, yBase + 0.06, cz + side*(D/2), W + 0.04, 0.09, 0.06, { col: colRidge });
  }
  // main ridge with owl-tail ornaments (鸱吻)
  b.box(cx, yBase + hRise + 0.05, cz, W * 0.86, 0.18, 0.22, { col: colRidge });
  for (const side of [-1, 1]) {
    const rx = cx + side * W * 0.43;
    b.box(rx, yBase + hRise + 0.24, cz, 0.18, 0.34, 0.2, { col: colRidge });
    b.cyl(rx, yBase + hRise + 0.36, cz, rx - side*0.16, yBase + hRise + 0.52, cz, 0.09, 0.04, 6, { col: colRidge, occ: false });
  }
  // gable walls (山花/山墙) warm white plaster
  for (const side of [-1, 1]) {
    const gx = cx + side * (w/2);
    b.poly([[gx, yBase, cz - d/2], [gx, yBase, cz + d/2], [gx, yBase + hRise*0.92, cz]], side, 0, 0, { col: MAT_WALL_WHITE, mode: 0, param: 0.85, occ: false });
  }
  // underside wood soffit
  b.box(cx, yBase - 0.03, cz, w + 0.3, 0.06, d + 0.4, { col: C('#3c2418') });
}

// Stone lion statue (门口石狮)
function stoneLion(b, x, y, z, ry, male = true) {
  b.pushMat(M4.trs(x, y, z, 0, ry, 0));
  const st = C('#888e8b'), stD = C('#707774');
  // pedestal (须弥座)
  b.box(0, 0.08, 0, 0.88, 0.16, 0.88, { col: stD, param: 0.45 });
  b.box(0, 0.3, 0, 0.72, 0.28, 0.72, { col: st, param: 0.45 });
  b.box(0, 0.5, 0, 0.86, 0.12, 0.86, { col: stD, param: 0.45 });
  const yb = 0.56;
  // haunches & body seated
  b.sphere(0, yb + 0.32, -0.08, 0.26, 0.34, 0.32, 12, 8, { col: st, param: 0.42 });
  b.sphere(0, yb + 0.62, 0.08, 0.24, 0.3, 0.24, 12, 8, { col: st, param: 0.42 });
  // front legs
  for (const s of [-1, 1]) b.cyl(s*0.16, yb, 0.22, s*0.16, yb + 0.5, 0.18, 0.07, 0.06, 8, { col: st, param: 0.4 });
  // head + mane curls
  b.sphere(0, yb + 0.98, 0.16, 0.25, 0.24, 0.24, 12, 10, { col: st, param: 0.4 });
  for (let k = 0; k < 12; k++) {
    const a = (k/12)*TAU;
    b.sphere(Math.cos(a)*0.23, yb + 1.05 + Math.sin(a)*0.2, 0.06, 0.065, 0.065, 0.065, 6, 4, { col: stD, param: 0.45, occ: false });
  }
  // snout, nose, ears
  b.sphere(0, yb + 0.93, 0.36, 0.14, 0.11, 0.1, 10, 6, { col: st, param: 0.4, occ: false });
  b.sphere(0, yb + 1.02, 0.41, 0.06, 0.045, 0.05, 8, 6, { col: stD, param: 0.4, occ: false });
  for (const s of [-1, 1]) {
    b.sphere(s*0.13, yb + 1.04, 0.33, 0.035, 0.04, 0.03, 6, 4, { col: C('#2b3130'), param: 0.3, occ: false });
    b.sphere(s*0.22, yb + 1.14, 0.12, 0.06, 0.07, 0.05, 6, 4, { col: st, occ: false });
  }
  // ball under paw for male lion
  if (male) b.sphere(0.17, yb + 0.12, 0.34, 0.12, 0.12, 0.12, 10, 8, { col: stD, param: 0.4, occ: false });
  b.pop();
}

// Bottle-style garden railing (仿古水泥宝瓶栏杆)
function bottleRailing(b, x0, z0, x1, z1, y0, h = 1.02) {
  const dx = x1-x0, dz = z1-z0, len = Math.hypot(dx, dz);
  const ry = Math.atan2(-dz, dx);
  b.pushMat(M4.trs((x0+x1)/2, y0, (z0+z1)/2, 0, ry, 0));
  // bottom & top stone rails
  b.box(0, 0.07, 0, len, 0.14, 0.22, { col: C('#7a8280'), param: 0.5 });
  b.box(0, h - 0.05, 0, len + 0.06, 0.11, 0.26, { col: C('#8d9592'), param: 0.42 });
  // posts every ~2.2m
  const nPost = Math.max(1, Math.round(len / 2.2));
  for (let i = 0; i <= nPost; i++) {
    const lx = -len/2 + len*i/nPost;
    b.box(lx, h/2, 0, 0.24, h + 0.12, 0.28, { col: C('#8b9390'), param: 0.45 });
    b.sphere(lx, h + 0.11, 0, 0.12, 0.1, 0.12, 8, 6, { col: C('#9aa19e'), param: 0.4, occ: false });
  }
  // little bottle balusters between posts
  const prof = [[0.045,0],[0.06,0.1],[0.035,0.25],[0.055,0.5],[0.065,0.66],[0.045,0.76],[0.045,0.8]].map(([r,yy])=>[r, yy*(h-0.18)/0.8]);
  for (let i = 0; i < nPost; i++) {
    const a = -len/2 + len*i/nPost, c = -len/2 + len*(i+1)/nPost;
    const cnt = Math.max(3, Math.floor((c-a)/0.24));
    for (let k = 1; k < cnt; k++) {
      const lx = lerp(a+0.14, c-0.14, k/(cnt-1));
      b.lathe(prof, lx, 0.14, 0, 8, { col: C('#9ba39f'), mode: 0, param: 0.42 });
    }
  }
  b.pop();
}

function shrubBall(b, x, y, z, r = 0.38, flowerCol = null) {
  blob(b, x, y + r*0.72, z, r, r*0.82, r, C('#1f3d23'), C('#335c33'), { mode: 6, noise: 0.12, nu: 8, nv: 6, param: 0.85 });
  if (flowerCol) {
    for (let i = 0; i < 8; i++) {
      const a = rand(0, TAU), el = rand(0.2, 1.1);
      const fx = x + Math.cos(a)*Math.cos(el)*r*0.95, fy = y + r*0.72 + Math.sin(el)*r*0.8, fz = z + Math.sin(a)*Math.cos(el)*r*0.95;
      b.sphere(fx, fy, fz, 0.055, 0.045, 0.055, 5, 4, { col: flowerCol, mode: 6, occ: false });
    }
  }
}

function lotusFlower(b, x, y, z, s = 1) {
  // stem from water
  b.cyl(x, 0.02, z, x, y, z, 0.014, 0.011, 5, { col: C('#2d5b2e'), occ: false });
  // receptacle (莲蓬)
  b.cyl(x, y - 0.02*s, z, x, y + 0.06*s, z, 0.03*s, 0.055*s, 8, { col: C('#b6bf4a'), param: 0.5, occ: false });
  const cOuter = C('#e2588a'), cInner = C('#ffc2d8'), cTip = C('#ffe3ec');
  // two rings of petals
  for (let ring = 0; ring < 2; ring++) {
    const nP = ring === 0 ? 7 : 5;
    for (let k = 0; k < nP; k++) {
      const a = (k / nP) * TAU + ring * 0.45;
      const spread = ring === 0 ? 0.16*s : 0.09*s;
      const dirX = Math.cos(a), dirZ = Math.sin(a), px = -dirZ, pz = dirX;
      const petalSurf = (u, v) => {
        // v: 0 base -> 1 tip; u: -1..1 across width
        const uu = u*2 - 1;
        const w = Math.sin(v * Math.PI) * 0.065 * s;
        const rad = 0.04*s + v*spread + Math.pow(v, 2)*0.04*s;
        const h = v * (ring === 0 ? 0.17*s : 0.21*s) - v*v*0.03*s;
        const cup = (uu*uu) * 0.018 * s * Math.sin(v*Math.PI);
        return [x + dirX*rad + px*uu*w, y + h + cup, z + dirZ*rad + pz*uu*w];
      };
      b.surface(4, 5, petalSurf, {
        colFn: (u, v) => mixC(ring === 0 ? cOuter : cInner, cTip, v*0.8),
        mode: 0, param: 0.42, flipNormal: false
      });
    }
  }
}

function lotusLeaf(b, x, z, R, y, tilt = 0.04) {
  const c1 = C('#285b32'), c2 = C('#4d8544');
  const notch = rand(0.1, 0.3);
  b.surface(18, 3, (u, v) => {
    const a = notch*0.5 + u * (TAU - notch);
    const r = v * R;
    const wave = Math.sin(a*5)*0.012*v;
    return [x + Math.cos(a)*r, y + v*v*tilt + wave, z + Math.sin(a)*r];
  }, {
    colFn: (u, v) => mixC(c2, c1, v*0.75),
    mode: 0, param: 0.28, flipNormal: false
  });
  if (y > 0.09) b.cyl(x, 0.02, z, x, y, z, 0.01, 0.008, 4, { col: C('#2b4e28'), occ: false });
}

function buildGarden(b, gb, gGround, wBatch) {
  const gy = 0.22; // garden ground elevation
  const waterY = 0.06;
  // stone_name & door_push textures are registered at top-level in 06c_streetlife.js before atlas.pack()

  // ---- Pond shape (natural kidney/leaf outline) ----
  const pondCtrl = [
    [-14.3, -5.4], [-13.8, -4.25], [-11.2, -3.8], [-8.8, -3.82],
    [-6.2, -3.82], [-5.0, -4.6], [-4.95, -6.7], [-5.65, -8.15],
    [-8.8, -8.62], [-11.4, -8.55], [-14.0, -7.9], [-14.65, -6.5]
  ];
  const pond = smoothClosedPoly(pondCtrl, 8); // ~96 points

  // ---- Garden ground tiles (zone 4 handles moss + stone paths) ----
  const cell = 0.5;
  for (let x = -20.5; x < -3.5 - 1e-4; x += cell) {
    for (let z = -20.5; z < -0.5 - 1e-4; z += cell) {
      const cx = x + cell/2, cz = z + cell/2;
      if (pointInPoly(cx, cz, pond) || distToPoly(cx, cz, pond) < 0.42) continue;
      groundQuad(gGround, x, z, Math.min(x+cell, -3.5), Math.min(z+cell, -0.5), gy, 4);
    }
  }
  // pond floor (dark) & water surface
  addFlatPoly(b, pond, -0.6, { col: C('#0a1512'), param: 0.9 });
  addFlatPoly(wBatch, pond, waterY, {});

  // coping ring + vertical inner wall + outer skirt (hides grid edges seamlessly)
  const outerRing = offsetPoly(pond, 0.54);
  {
    const n = pond.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = pond[i], c = pond[j], ao = outerRing[i], co = outerRing[j];
      // top coping slope from inner (y=0.31) to outer (y=gy+0.01)
      b.quad([a[0], 0.31, a[1]], [c[0], 0.31, c[1]], [co[0], gy + 0.012, co[1]], [ao[0], gy + 0.012, ao[1]], {
        col: mixC(C('#7d8684'), C('#9aa19e'), hash2(i, 3)), param: 0.25, mode: 0
      });
      // inner vertical pond wall into water
      b.quad([a[0], -0.8, a[1]], [a[0], 0.31, a[1]], [c[0], 0.31, c[1]], [c[0], -0.8, c[1]], { col: C('#3d4744'), param: 0.5 });
      // outer skirt down to garden soil
      b.quad([ao[0], gy - 0.05, ao[1]], [ao[0], gy + 0.012, ao[1]], [co[0], gy + 0.012, co[1]], [co[0], gy - 0.05, co[1]], { col: C('#737c7a'), param: 0.5 });
    }
  }

  // Natural boulders along shore (spaced irregularly, leaving bridge axis clear)
  for (let i = 0; i < pond.length; i += 2) {
    const p = pond[i];
    if (Math.abs(p[0] + 7.5) < 1.65) continue;
    if (i % 6 === 0) continue;
    const out = offsetPoly([p], 0); // noop
    void out;
    const bx = p[0] + (p[0] + 9.6)*0.018 + rand(-0.08, 0.08), bz = p[1] + (p[1] + 6.2)*0.018 + rand(-0.08, 0.08);
    const s = rand(0.22, 0.42);
    blob(b, bx, gy + 0.06, bz, s*1.3, s*0.72, s, C('#676d68'), C('#8e9389'), { mode: 0, param: 0.48, noise: 0.26, nu: 8, nv: 6 });
  }

  // Lotus leaves & flowers on pond (keep bridge reflection pool open)
  let leafCount = 0, tries = 0;
  const leafSpots = [];
  while (leafCount < 30 && tries++ < 600) {
    const lx = rand(-14.2, -5.2), lz = rand(-8.3, -4.1);
    if (!pointInPoly(lx, lz, pond) || distToPoly(lx, lz, pond) < 0.45) continue;
    if (Math.abs(lx + 9.4) < 2.5) continue; // wide open mirror channel for bridge arch reflection
    let ok = true;
    for (const s of leafSpots) if (Math.hypot(s[0]-lx, s[1]-lz) < 0.42) { ok = false; break; }
    if (!ok) continue;
    leafSpots.push([lx, lz]);
    lotusLeaf(b, lx, lz, rand(0.22, 0.52), waterY + rand(0.015, 0.03) + (leafCount%5===0 ? 0.16 : 0), 0.05);
    leafCount++;
  }
  for (let k = 0; k < leafSpots.length; k += 3) {
    const [lx, lz] = leafSpots[k];
    lotusFlower(b, lx + 0.22, waterY + rand(0.24, 0.42), lz + 0.15, rand(0.9, 1.25));
  }
  // floating red maple leaves on water
  for (let i = 0; i < 14; i++) {
    const lx = rand(-13, -5.5), lz = rand(-8, -4.3);
    if (!pointInPoly(lx, lz, pond) || Math.abs(lx+7.5) < 1.5) continue;
    const s = 0.06;
    b.quad([lx-s, waterY+0.012, lz], [lx, waterY+0.012, lz-s*1.4], [lx+s, waterY+0.012, lz], [lx, waterY+0.012, lz+s*1.4], { col: C('#c33a22'), mode: 0, param: 0.3 });
  }

  // ---- Main double-eave hexagonal pavilion ----
  buildMainPavilion(b, -7.5, -13.4, gy);

  // ---- Northwest square pavilion + connecting zigzag corridor + rockery ----
  buildSquarePavilion(b, -12.8, -11.5, gy);
  // corridor: from square pavilion west edge (-14.45,-10.2) west to (-17.4,-10.2), then south to (-17.4,-4.4)
  buildCorridorSeg(b, -14.5, -10.2, -17.4, -10.2, gy, -1);
  buildCorridorSeg(b, -17.4, -9.9, -17.4, -4.4, gy, -1);
  // corner pavilion platform link stone slab between square pavilion & corridor
  b.box(-14.45, gy + 0.1, -10.8, 0.9, 0.2, 1.6, { col: C('#858d8a'), param: 0.45 });

  // Taihu rockery mountain cluster (northwest behind square pavilion)
  taihuRock(b, -16.8, gy, -14.8, 1.9, 2.3, 1.5, 3);
  taihuRock(b, -18.4, gy, -13.2, 1.5, 1.6, 1.3, 7);
  taihuRock(b, -15.2, gy, -15.6, 1.3, 1.8, 1.1, 11);
  taihuRock(b, -17.6, gy + 1.4, -14.6, 1.2, 1.4, 1.0, 19);
  taihuRock(b, -16.5, gy, -12.4, 1.1, 0.9, 0.9, 23);
  pineTree(b, -16.7, gy + 3.2, -14.7, 0.85);
  // scholar rock standing stone on south entrance lawn strip (out of bridge-view corridors)
  taihuRock(b, -12.8, gy + 0.12, -1.2, 0.62, 1.15, 0.45, 41);
  b.cyl(-12.8, gy, -1.2, -12.8, gy + 0.12, -1.2, 1.15, 1.1, 16, { col: C('#6e7570'), param: 0.55 });
  shrubBall(b, -13.65, gy + 0.1, -1.2, 0.3);
  shrubBall(b, -11.95, gy + 0.1, -1.15, 0.26);

  // ---- Stone arch bridge across pond ----
  archBridge(b, -7.5, -3.35, -9.15, 2.35, gy, waterY);
  // Stone slabs connecting gate to bridge & bridge to pavilion steps (above ground slightly)
  // handled by zone 4 shader path pavers.

  // ---- Garden main gate (三间三楼式门楼 + 石狮 + 红灯笼 + 抱鼓石) ----
  {
    const gcx = -7.5, gz = -0.5;
    // threshold platform
    b.box(gcx, gy + 0.05, gz, 6.4, 0.12, 1.3, { col: C('#838b88'), param: 0.42 });
    // four front/back main pillars (明间两柱) & side 耳柱
    const posts = [[-1.38, 0, 3.45], [1.38, 0, 3.45], [-2.55, 0, 2.45], [2.55, 0, 2.45]];
    for (const [ox, oz, ph] of posts) {
      for (const dz of [-0.28, 0.28]) {
        const px = gcx + ox, pz = gz + dz + oz;
        b.lathe([[0.17,0],[0.19,0.08],[0.16,0.16],[0.13,0.2]].map(([r,yy])=>[r,yy+gy+0.1]), px, 0, pz, 12, { col: C('#8d9491'), mode: 0, param: 0.45 });
        b.cyl(px, gy + 0.25, pz, px, gy + ph, pz, 0.115, 0.105, 12, { col: MAT_RED_LACQUER, param: 0.3 });
      }
    }
    // beams
    b.box(gcx, gy + 3.3, gz, 3.3, 0.24, 0.62, { col: MAT_RED_DARK });
    b.box(gcx, gy + 3.48, gz, 3.5, 0.08, 0.66, { col: MAT_GOLD });
    for (const s of [-1, 1]) {
      b.box(gcx + s*2.0, gy + 2.4, gz, 1.3, 0.2, 0.56, { col: MAT_RED_DARK });
    }
    // main & side roofs
    pitchedRoof(b, gcx, gy + 3.56, gz, 3.9, 1.25, 1.05);
    pitchedRoof(b, gcx - 2.15, gy + 2.52, gz, 1.5, 1.1, 0.58);
    pitchedRoof(b, gcx + 2.15, gy + 2.52, gz, 1.5, 1.1, 0.58);
    // plaque 听雨园 on both front and back of main gate
    for (const s of [1, -1]) {
      b.box(gcx, gy + 3.02, gz + s*0.36, 2.2, 0.68, 0.08, { col: C('#17110c') });
      const lx = s > 0 ? gcx - 1.05 : gcx + 1.05, rx = s > 0 ? gcx + 1.05 : gcx - 1.05;
      b.quad(
        [lx, gy + 3.33, gz + s*0.41], [rx, gy + 3.33, gz + s*0.41],
        [rx, gy + 2.71, gz + s*0.41], [lx, gy + 2.71, gz + s*0.41],
        { tex: T('plaque_garden'), mode: 3, param: 0.5, col: C('#ffffff'), emi: C('#ffcf80', s > 0 ? 0.32 : 0.2) }
      );
    }
    // Open vermilion door leaves with golden studs & ring handles
    for (const side of [-1, 1]) {
      const hingeX = gcx + side*1.32, hingeZ = gz + 0.25;
      // door swings inward (toward -z) at ~100 degrees open
      b.pushMat(M4.mul(M4.trs(hingeX, gy, hingeZ), M4.trs(0,0,0, 0, side * 1.82, 0)));
      // local door extends from x=0 to -side*1.25
      const dxLocal = -side * 0.64;
      b.box(dxLocal, 1.28, 0, 1.28, 2.4, 0.08, { col: C('#7e1f17'), param: 0.38 });
      // gold door studs (门钉) 4x5 on outer face (+z local)
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
        for (const zz of [-0.045, 0.045]) {
          b.sphere(dxLocal + (c - 1.5)*0.26, 0.5 + r*0.38, zz, 0.025, 0.025, 0.018, 6, 4, { col: MAT_GOLD, param: 0.3, occ: false });
        }
      }
      // brass ring handle
      b.torus(-side*0.2, 1.18, 0.06, 0.07, 0.012, 12, 6, { axis: 'z', col: MAT_BRASS, occ: false });
      b.pop();
    }
    // pair of red lanterns under gate eaves + pillar brackets
    for (const s of [-1, 1]) {
      const lx = gcx + s*1.62, lz = gz + 0.62;
      b.cyl(gcx + s*1.38, gy + 3.1, gz + 0.28, lx, gy + 3.1, lz, 0.03, 0.03, 6, { col: MAT_RED_DARK, occ: false });
      hangingLantern(b, lx, gy + 2.6, lz, 0.27, 0.44, lx, gy + 3.1, lz, true, 1.85);
      // outer side small lanterns
      hangingLantern(b, gcx + s*2.55, gy + 1.85, gz + 0.52, 0.2, 0.32, gcx + s*2.55, gy + 2.42, gz + 0.52, false, 1.6);
    }
    addLight(gcx, gy + 2.5, gz + 0.9, '#ff8f36', 3.2, 10.0);
    addLight(gcx, gy + 4.9, gz + 1.8, '#ffae55', 2.4, 11.0, 0.25);
    // Stone lions inside gate flanking path & drum stones outside
    stoneLion(b, gcx - 2.15, gy, -1.85, 0.18, true);
    stoneLion(b, gcx + 2.15, gy, -1.85, -0.18, false);
    for (const s of [-1, 1]) {
      b.box(gcx + s*1.38, gy + 0.24, gz + 0.56, 0.46, 0.48, 0.2, { col: C('#7f8784'), param: 0.45 });
      b.cyl(gcx + s*1.38, gy + 0.5, gz + 0.48, gcx + s*1.38, gy + 0.5, gz + 0.64, 0.22, 0.22, 14, { col: C('#8f9693'), param: 0.4 });
    }
    // gate eave rain curtains along front & back eaves
    for (const s of [1, -1]) {
      fxBatch.quad(
        [gcx - 2.2, gy + 3.62, gz + s*0.9], [gcx + 2.2, gy + 3.62, gz + s*0.9],
        [gcx + 2.2, gy + 0.2, gz + s*0.9], [gcx - 2.2, gy + 0.2, gz + s*0.9],
        { mode: 9, param: 1, col: [1,1,1], emi: [0.42, 0.5, 0.58], uv: [0, 0, 4.4, 0, 4.4, 3.4, 0, 3.4] }
      );
    }
  }

  // ---- Perimeter walls, moon gate, lattice windows & low balustrades ----
  // West & North tall white walls (with coping)
  whiteWall(b, -20.2, -0.5, -20.2, -20.2, gy, 2.7, 0.28);
  whiteWall(b, -20.2, -20.2, -3.5, -20.2, gy, 2.7, 0.28);
  // leak windows along west wall inner side (face +X)
  for (const wz of [-4.0, -8.0, -12.5, -17.0]) {
    leakWindow(b, -20.04, gy + 1.65, wz, 0.48, Math.PI/2, true);
  }
  for (const wx of [-17.5, -13.5, -6.5, -5.0]) {
    leakWindow(b, wx, gy + 1.65, -20.04, 0.46, 0, wx > -14 && wx < -8 ? false : true);
  }

  // South boundary: low bottle balustrades on left (west of gate) + moon-gate? use bottle rail
  bottleRailing(b, -20.0, -0.5, -10.7, -0.5, gy, 1.0);
  // right of gate to east wall: bottle rail (keeps pond & bridge visible from south street!)
  bottleRailing(b, -4.3, -0.5, -3.5, -0.5, gy, 1.0);
  // East wall along branch street: low rail south part + moon gate in middle + tall wall north part
  // Rotate moonGateWall (built along local X) by 90deg around Y to align with Z
  b.pushMat(M4.trs(-3.5, 0, -7.6, 0, Math.PI/2, 0));
  moonGateWall(b, 0, 0, 6.4, gy + 2.65, 1.12, gy);
  b.pop();
  // Tall white wall segments north of moon gate along east boundary + leak windows
  whiteWall(b, -3.5, -10.8, -3.5, -20.2, gy, 2.65, 0.28);
  for (const wz of [-13.0, -16.0, -18.5]) {
    leakWindow(b, -3.65, gy + 1.6, wz, 0.45, Math.PI/2, false);
    leakWindow(b, -3.35, gy + 1.6, wz, 0.45, -Math.PI/2, false);
  }
  // South segment along east boundary: bottle rail + small lattice screen
  bottleRailing(b, -3.5, -0.5, -3.5, -4.4, gy, 1.0);
  bottleRailing(b, -3.5, -10.8, -3.5, -11.2, gy, 1.0);
  // Inside moon gate: a couple of bamboo and a glowing stone lantern framed inside!
  stoneLantern(b, -4.35, gy, -8.85, 0.85, false);
  // warm point light inside moon gate framing
  addLight(-4.3, gy + 1.3, -7.6, '#ffa850', 1.5, 6.0);

  // Backdrop moon-gate wall behind main pavilion (亭后粉墙月洞门偏东 + 漏窗 + 修竹)
  moonGateWall(b, -8.45, -17.6, 9.9, gy + 2.85, 0.98, gy, 3.85);
  leakWindow(b, -11.6, gy + 1.65, -17.43, 0.46, 0, true);
  leakWindow(b, -11.6, gy + 1.65, -17.77, 0.46, Math.PI, true);

  // Stone lanterns along path (8 total, 3 with real point lights)
  stoneLantern(b, -9.35, gy, -2.35, 0.95, false);
  stoneLantern(b, -5.65, gy, -2.35, 0.95, true);
  stoneLantern(b, -9.45, gy, -10.15, 0.95, false);
  stoneLantern(b, -5.55, gy, -10.15, 0.95, false);
  stoneLantern(b, -14.8, gy, -3.9, 0.88, true);
  stoneLantern(b, -10.5, gy, -15.2, 0.88, false);
  addLight(-9.35, gy + 1.25, -2.35, '#ffae52', 1.2, 5.0);

  // Rest pavilions/stone benches by water & entrance
  // wooden viewing deck by east shore of pond
  b.box(-4.45, gy + 0.05, -5.2, 0.9, 0.12, 2.2, { mode: 0, col: C('#5a3d29'), param: 0.32 });
  // benches outside gate on sidewalk & inside park
  for (const [bx, bz, brot] of [[-13.5, -0.85, 0], [12.0, 0.45, 0], [-10.5, 8.8, Math.PI]]) {
    b.pushMat(M4.trs(bx, gy > 0 && bz < 0 ? gy : 0.12, bz, 0, brot, 0));
    b.box(0, 0.42, 0, 1.7, 0.07, 0.46, { col: C('#6e4530'), param: 0.32 });
    b.box(0, 0.72, -0.2, 1.7, 0.42, 0.05, { col: C('#6e4530'), param: 0.32 });
    for (const s of [-1, 1]) b.box(s*0.72, 0.2, 0, 0.09, 0.4, 0.44, { col: C('#2b2f33'), param: 0.5 });
    b.pop();
  }

  // Flora layout -----------------------------------------------------------
  // Weeping willows (left & right pond framing)
  weepingWillow(b, -15.6, gy, -19.0, 0.85);
  weepingWillow(b, -15.6, gy, -9.8, 0.68); // far NW bank framing left edge in View 2, clear of bridge & arch backdrop
  // Red maples
  redMaple(b, -5.6, gy, -19.1, 0.8);
  redMaple(b, -14.6, gy, -16.8, 0.88);
  redMaple(b, -11.9, gy, -15.0, 1.05);
  redMaple(b, -5.3, gy, -18.8, 0.9);
  redMaple(b, -15.6, gy, -12.0, 0.95);
  // Pines (wall-poking pine by east street + one by main pavilion)
  pineTree(b, -4.45, gy, -12.3, 1.05);
  pineTree(b, -10.9, gy, -15.85, 0.92);
  pineTree(b, -18.9, gy, -1.6, 0.88);
  // Bamboo groves
  bambooClump(b, -6.8, gy, -18.8, 16, 1.3, 1.05);
  bambooClump(b, -11.0, gy, -18.8, 14, 1.2, 0.95);
  bambooClump(b, -4.45, gy, -15.1, 13, 0.7, 0.95);
  bambooClump(b, -19.0, gy, -9.2, 14, 0.85, 1.0);
  bambooClump(b, -18.9, gy, -3.8, 12, 0.8, 0.9);
  bambooClump(b, -18.8, gy, -17.6, 14, 1.1, 1.05);
  bambooClump(b, -3.95, gy, -18.2, 10, 0.6, 0.85); // consolidated in NE back grove, clear of bridge backdrop

  // Shrubs along walls & garden corners
  const shrubs = [
    [-19.4,-2.0],[-19.3,-5.5],[-19.3,-7.0],[-19.4,-12.2],[-19.4,-15.5],[-19.3,-18.8],
    [-14.5,-19.5],[-12.5,-19.5],[-3.95,-18.0],[-3.95,-16.8],[-3.95,-12.2],
    [-10.4,-0.95],[-5.7,-0.95],[-16.5,-18.9],[-8.8,-19.5],[-19.4,-10.8],
    [-10.6,-12.3],[-4.6,-11.2],[-14.8,-12.6],[-18.2,-11.5]
  ];
  for (const [sx, sz] of shrubs) shrubBall(b, sx, gy, sz, rand(0.3, 0.46), rng() < 0.3 ? C('#c73e78') : null);

  // Signature carved stone by east street sidewalk (刻字石 听雨园)
  {
    const sx = -3.72, sz = -13.55; // just inside rail? place outside on sidewalk x=-3.05? sidewalk x in [-3.5,-2]
    void sx; void sz;
    const px = -2.85, pz = -14.3;
    b.pushMat(M4.trs(px, 0.12, pz, 0, Math.PI/2 - 0.35, 0));
    blob(b, 0, 0.55, 0, 0.95, 0.72, 0.28, C('#8a8478'), C('#b0a998'), { mode: 0, noise: 0.14, nu: 12, nv: 8, param: 0.5 });
    // name plaque texture on front face (facing +Z local -> east toward street)
    b.quad([-0.78, 1.08, 0.335], [0.78, 1.08, 0.335], [0.78, 0.12, 0.335], [-0.78, 0.12, 0.335], {
      tex: T('stone_name'), mode: 1, param: 0.5, col: C('#ffffff')
    });
    b.pop();
    void b;
  }
}



