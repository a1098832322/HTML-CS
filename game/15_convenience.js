// ==== 06a_convenience.js ====
// ============================================================================
// 06a CONVENIENCE STORE (好邻里 24h) — full interior & signage
// Footprint pentagon (SW chamfer):
//   A(5.5,-6.8) B(12.5,-6.8) C(12.5,0) D(7.7,0) E(5.5,-2.2)
// ============================================================================

function texDisc(b, cx, cy, cz, nx, ny, nz, r, tex, mode = 1, param = 0.5, col = C('#ffffff')) {
  // 12-gon disc in plane with normal n, UV mapped to rect
  let ux = -nz, uy = 0, uz = nx;
  if (Math.hypot(ux, uy, uz) < 1e-4) { ux = 1; uy = 0; uz = 0; }
  const ul = Math.hypot(ux, uy, uz); ux/=ul; uy/=ul; uz/=ul;
  const vx = ny*uz - nz*uy, vy = nz*ux - nx*uz, vz = nx*uy - ny*ux;
  const base = (b.nFloats / FLOATS_PER_VERT) | 0;
  const om = b.mode, oc = b.col, op = b.param, ot = b.tex;
  b.mode = mode; b.col = col; b.param = param; b.tex = tex;
  b.addVert(cx, cy, cz, nx, ny, nz, (tMid(tex,0)), (tMidY(tex)));
  const segs = 14;
  for (let i = 0; i <= segs; i++) {
    const a = (i/segs)*TAU, ca = Math.cos(a), sa = Math.sin(a);
    const u = 0.5 + ca*0.48, v = 0.5 - sa*0.48;
    const uu = tex ? lerp(tex.u0, tex.u1, u) : u, vv = tex ? lerp(tex.vt, tex.vb, v) : v;
    b.addVert(cx + (ux*ca + vx*sa)*r, cy + (uy*ca + vy*sa)*r, cz + (uz*ca + vz*sa)*r, nx, ny, nz, uu, vv);
  }
  for (let i = 0; i < segs; i++) b.addIdx(base, base + 1 + i, base + 2 + i);
  b.mode = om; b.col = oc; b.param = op; b.tex = ot;
}
function tMid(t, k) { return t ? (t.u0+t.u1)/2 : 0.5; }
function tMidY(t) { return t ? (t.vt+t.vb)/2 : 0.5; }

function bottle(b, x, y, z, bodyCol, capCol, s = 1, labelCol = C('#f6f3ea')) {
  // bottle with body, label band, neck & cap (height ~0.24*s)
  b.cyl(x, y, z, x, y + 0.155*s, z, 0.036*s, 0.036*s, 8, { col: bodyCol, param: 0.22, occ: false });
  if (labelCol) b.cyl(x, y + 0.045*s, z, x, y + 0.105*s, z, 0.037*s, 0.037*s, 8, { col: labelCol, param: 0.4, occ: false });
  b.cyl(x, y + 0.155*s, z, x, y + 0.195*s, z, 0.034*s, 0.017*s, 8, { col: bodyCol, param: 0.22, occ: false });
  b.cyl(x, y + 0.195*s, z, x, y + 0.218*s, z, 0.019*s, 0.019*s, 8, { col: capCol || C('#ffffff'), param: 0.35, occ: false });
}

function paperCup(b, x, y, z, s = 1) {
  b.cyl(x, y, z, x, y + 0.11*s, z, 0.028*s, 0.039*s, 10, { col: C('#f4efe6'), param: 0.4, occ: false });
  b.cyl(x, y + 0.035*s, z, x, y + 0.075*s, z, 0.033*s, 0.036*s, 10, { col: C('#a26a3c'), param: 0.6, occ: false });
  b.cyl(x, y + 0.11*s, z, x, y + 0.124*s, z, 0.042*s, 0.04*s, 10, { col: C('#3b2a20'), param: 0.35, occ: false });
}

function stoolHigh(b, x, y, z) {
  b.cyl(x, y + 0.68, z, x, y + 0.74, z, 0.19, 0.19, 12, { col: C('#23262a'), param: 0.4, occ: false });
  b.cyl(x, y, z, x, y + 0.68, z, 0.022, 0.02, 8, { col: C('#b8c0c6'), param: 0.25, occ: false });
  b.torus(x, y + 0.24, z, 0.14, 0.012, 14, 5, { col: C('#b8c0c6'), param: 0.25, occ: false });
  for (let k = 0; k < 4; k++) {
    const a = k*Math.PI/2 + 0.4;
    b.cyl(x, y + 0.66, z, x + Math.cos(a)*0.19, y + 0.01, z + Math.sin(a)*0.19, 0.014, 0.014, 6, { col: C('#aeb6bc'), param: 0.3, occ: false });
  }
}

// Small product box on shelf
function prodBox(b, x, y, z, sx, sy, sz, col, bandCol, ry = 0) {
  b.box(x, y + sy/2, z, sx, sy, sz, { col, param: 0.5, ry, occ: false });
  if (bandCol) {
    b.box(x, y + sy*0.58, z, sx + 0.003, sy*0.28, sz + 0.003, { col: bandCol, param: 0.45, ry, occ: false });
  }
}

function buildConvenience(b, gb, gGround) {
  const yF = 0.13, ceilY = 3.32;
  const poly = [[5.5, -6.8], [12.5, -6.8], [12.5, 0], [7.7, 0], [5.5, -2.2]];
  // interior raised floor slab (zone 3 glossy tile)
  b.extrudePoly(poly, 0.04, yF - 0.005, { col: C('#d9d5cb'), param: 0.4 });
  addFlatPoly(gGround, poly, yF, { mode: 3 });

  // ceiling slab & grid & LED strip lights
  b.extrudePoly(poly, ceilY, ceilY + 0.16, { col: C('#ecebe6'), param: 0.8 });
  for (let gx = 5.9; gx < 12.4; gx += 0.6) {
    b.box(gx, ceilY - 0.006, -3.4, 0.012, 0.012, 6.6, { col: C('#c8c7c0'), occ: false });
  }
  for (let gz = -6.5; gz < 0; gz += 0.6) {
    b.box(9.0, ceilY - 0.006, gz, 6.6, 0.012, 0.012, { col: C('#c8c7c0'), occ: false });
  }
  // bright parallel LED luminaires (offset so they shine nicely on shelves)
  const lampPositions = [
    [6.7, -4.8, 1.6], [7.8, -4.8, 1.6], [8.9, -5.0, 1.6],
    [7.4, -1.9, 1.6], [9.5, -2.9, 2.0], [9.5, -4.4, 2.0],
    [10.6, -1.8, 1.5], [10.6, -5.6, 1.4], [6.8, -2.2, 1.4], [11.5, -2.9, 1.8]
  ];
  for (const [lx, lz, ll] of lampPositions) {
    b.box(lx, ceilY - 0.025, lz, 0.11, 0.035, ll, { col: C('#eef6ff'), mode: 5, emi: C('#f2f7ff', 3.4), param: 0, occ: false });
    b.box(lx, ceilY - 0.01, lz, 0.15, 0.02, ll + 0.05, { col: C('#d8dde2'), occ: false });
  }
  // AC ceiling cassettes
  for (const [ax, az] of [[8.6, -3.6], [11.0, -2.4]]) {
    b.box(ax, ceilY - 0.015, az, 0.58, 0.03, 0.58, { col: C('#f2f2ee'), occ: false });
    b.box(ax, ceilY - 0.02, az, 0.38, 0.02, 0.38, { col: C('#5d6368'), occ: false });
  }

  // Walls behind (opaque outer building envelope) except glass fronts:
  // North wall (z=-6.8), East wall (x=12.5), upper bulkheads, lower window sills, pillars
  b.box(9.0, 1.7, -6.74, 7.0, 3.3, 0.14, { col: C('#d8d5ce'), param: 0.8 }); // north wall (indoor side warm cream)
  b.box(12.44, 1.7, -3.4, 0.14, 3.3, 6.8, { col: C('#e2dfd6'), param: 0.8 }); // east wall
  // indoor decorative wall band on north wall (brand green stripe)
  b.box(9.0, 2.75, -6.66, 6.9, 0.16, 0.01, { col: C('#009e60'), param: 0.5, occ: false });

  // Sill walls (height 0.62) + top fascia beams (y 2.98 to 3.32) along glass fronts
  // South face z=0 from x=8.05 to 12.2
  b.box(10.125, yF + 0.31, -0.08, 4.15, 0.62, 0.16, { col: C('#aeb6be'), param: 0.5 });
  b.box(10.125, yF + 0.04, -0.08, 4.15, 0.08, 0.18, { col: C('#4a5058'), param: 0.4 }); // skirting
  b.box(10.125, 3.15, -0.08, 4.3, 0.34, 0.18, { col: C('#aeb6be'), param: 0.5 });
  // South columns
  b.box(7.88, 1.72, -0.08, 0.34, 3.3, 0.34, { col: C('#b4bcc4'), param: 0.45 });
  b.box(12.35, 1.72, -0.08, 0.3, 3.3, 0.3, { col: C('#b4bcc4'), param: 0.45 });
  // West face x=5.5 from z=-5.4 to -2.2
  b.box(5.58, yF + 0.31, -3.8, 0.16, 0.62, 3.2, { col: C('#aeb6be'), param: 0.5 });
  b.box(5.58, yF + 0.04, -3.8, 0.18, 0.08, 3.2, { col: C('#4a5058'), param: 0.4 });
  b.box(5.58, 3.15, -3.8, 0.18, 0.34, 3.3, { col: C('#aeb6be'), param: 0.5 });
  // West north solid wall section (for vending machine outside) z -6.8..-5.4
  b.box(5.56, 1.72, -6.1, 0.14, 3.3, 1.4, { col: C('#e2e4e2'), param: 0.5 });
  // Corner pillar at E (5.5,-2.2)
  b.box(5.55, 1.72, -2.24, 0.28, 3.3, 0.28, { col: C('#b4bcc4'), param: 0.45 });

  // ---- GLASS FRONTS ----
  // South window glass (2 large panes)
  gb.quad([8.06, 3.0, 0], [10.13, 3.0, 0], [10.13, yF + 0.62, 0], [8.06, yF + 0.62, 0], { group: true, mode: 4, param: 0.12, col: C('#d5ebf2') });
  gb.quad([10.17, 3.0, 0], [12.2, 3.0, 0], [12.2, yF + 0.62, 0], [10.17, yF + 0.62, 0], { group: true, mode: 4, param: 0.12, col: C('#d5ebf2') });
  b.box(10.15, 1.9, 0, 0.04, 2.2, 0.06, { col: C('#c2c8ce'), param: 0.25, occ: false }); // center mullion
  // West window glass (2 panes)
  gb.quad([5.5, 3.0, -5.4], [5.5, 3.0, -3.81], [5.5, yF + 0.62, -3.81], [5.5, yF + 0.62, -5.4], { group: true, mode: 4, param: 0.12, col: C('#d5ebf2') });
  gb.quad([5.5, 3.0, -3.79], [5.5, 3.0, -2.2], [5.5, yF + 0.62, -2.2], [5.5, yF + 0.62, -3.79], { group: true, mode: 4, param: 0.12, col: C('#d5ebf2') });
  b.box(5.5, 1.9, -3.8, 0.06, 2.2, 0.04, { col: C('#c2c8ce'), param: 0.25, occ: false });

  // Tri-color glass waist stripe decals (green, red, orange thin bands)
  const stripes = [C('#009e60'), C('#e4232a'), C('#ff8a00')];
  stripes.forEach((sc, i) => {
    const yy = 0.80 + (1 - i)*0.048; // below bar counter top (y=1.07) so window items stay unobstructed
    b.box(10.13, yy, 0.004, 4.1, 0.04, 0.004, { col: sc, param: 0.3, occ: false });
    b.box(5.496, yy, -3.8, 0.004, 0.04, 3.15, { col: sc, param: 0.3, occ: false });
  });

  // ---- CHAMFER FACADE: double glass doors + side glass ----
  const Ex = 5.5, Ez = -2.2, Dx = 7.7, Dz = 0;
  const tDx = (Dx - Ex) / Math.hypot(Dx - Ex, Dz - Ez), tDz = (Dz - Ez) / Math.hypot(Dx - Ex, Dz - Ez);
  const nOutX = tDz, nOutZ = -tDx; // for t=(+0.707,+0.707): nOut = (+0.707, -0.707)? we need outward (-0.707, +0.707)
  void nOutX; void nOutZ;
  const outNx = -0.70710678, outNz = 0.70710678;
  const ptOn = (s, y, off = 0) => [Ex + tDx*s + outNx*off, y, Ez + tDz*s + outNz*off];
  // chamfer sill segments s in [0,0.6] & [2.5,3.111]
  const chamferBox = (s0, s1, y0, y1, off, thick, col) => {
    // build a box aligned with chamfer direction centered at mid s
    const sm = (s0+s1)/2, lenS = s1 - s0;
    const p = ptOn(sm, (y0+y1)/2, off);
    b.pushMat(M4.trs(p[0], p[1], p[2], 0, Math.atan2(tDx, tDz), 0));
    // local Z along tangent? M4 Ry(ry) maps local X to (cos ry,0,-sin ry). Want local X = (tDx,0,tDz) => cos ry=tDx, -sin ry=tDz => ry = atan2(-tDz, tDx)
    b.pop();
    b.pushMat(M4.trs(p[0], p[1], p[2], 0, Math.atan2(-tDz, tDx), 0));
    b.box(0, 0, 0, lenS, y1 - y0, thick, { col, param: 0.45, occ: false });
    b.pop();
  };
  chamferBox(0, 0.62, yF, yF + 0.62, 0, 0.14, C('#aeb6be'));
  chamferBox(2.48, 3.111, yF, yF + 0.62, 0, 0.14, C('#aeb6be'));
  // transom above door & chamfer fascia
  b.pushMat(M4.trs(Ex + (Dx-Ex)/2, 2.85, Ez + (Dz-Ez)/2, 0, Math.atan2(-tDz, tDx), 0));
  b.box(0, 0, 0, 3.35, 0.94, 0.2, { col: C('#aeb6be'), param: 0.5 }); // covers y 2.38..3.32
  b.pop();
  // side glass on chamfer (s 0.05..0.6 and 2.5..3.06 above sill)
  const qSide1 = [ptOn(0.04, 2.38, 0), ptOn(0.6, 2.38, 0), ptOn(0.6, yF+0.62, 0), ptOn(0.04, yF+0.62, 0)];
  const qSide2 = [ptOn(2.5, 2.38, 0), ptOn(3.07, 2.38, 0), ptOn(3.07, yF+0.62, 0), ptOn(2.5, yF+0.62, 0)];
  gb.quad(qSide1[0], qSide1[1], qSide1[2], qSide1[3], { group: true, mode: 4, param: 0.12, col: C('#d5ebf2') });
  gb.quad(qSide2[0], qSide2[1], qSide2[2], qSide2[3], { group: true, mode: 4, param: 0.12, col: C('#d5ebf2') });
  // door frame posts & top rail
  for (const s of [0.63, 1.545, 2.46]) {
    chamferBox(s - 0.025, s + 0.025, yF, 2.42, 0, 0.08, C('#b8bfc6'));
  }
  chamferBox(0.63, 2.46, 2.36, 2.42, 0, 0.08, C('#b8bfc6'));
  // two glass door leaves (slightly offset opening feel: both closed)
  const doorL = [ptOn(0.66, 2.35, 0), ptOn(1.52, 2.35, 0), ptOn(1.52, yF + 0.02, 0), ptOn(0.66, yF + 0.02, 0)];
  const doorR = [ptOn(1.57, 2.35, 0), ptOn(2.43, 2.35, 0), ptOn(2.43, yF + 0.02, 0), ptOn(1.57, yF + 0.02, 0)];
  gb.quad(doorL[0], doorL[1], doorL[2], doorL[3], { group: true, mode: 4, param: 0.14, col: C('#d5ebf2') });
  gb.quad(doorR[0], doorR[1], doorR[2], doorR[3], { group: true, mode: 4, param: 0.14, col: C('#d5ebf2') });
  // stainless pull handles + push stickers + tri-color door waist
  for (const s of [1.43, 1.66]) {
    const pb = ptOn(s, 1.25, 0.055), pt = ptOn(s, 0.75, 0.055);
    b.cyl(pb[0], pb[1], pb[2], pt[0], pt[1], pt[2], 0.016, 0.016, 8, { col: C('#d8dee4'), param: 0.18, occ: false });
    for (const yy of [0.75, 1.25]) {
      const pA = ptOn(s, yy, 0.005), pB = ptOn(s, yy, 0.055);
      b.cyl(pA[0], pA[1], pA[2], pB[0], pB[1], pB[2], 0.012, 0.012, 6, { col: C('#d8dee4'), param: 0.18, occ: false });
    }
  }
  for (const s of [1.06, 2.03]) {
    const p = ptOn(s, 1.38, 0.008);
    texDisc(b, p[0], p[1], p[2], outNx, 0, outNz, 0.085, T('door_push'), 1, 0.4);
  }
  // door header neon OPEN 24h sign (double-sided)
  const opTex = T('neon_open');
  {
    const c = ptOn(1.555, 2.66, 0.16);
    b.pushMat(M4.trs(c[0], c[1], c[2], 0, Math.atan2(outNx, outNz), 0));
    b.box(0, 0, 0, 1.0, 0.5, 0.06, { col: C('#161c24') });
    // local +Z faces outward (ry = atan2(outNx, outNz) maps local +Z to (outNx, 0, outNz)!). local -X to viewer left?
    // viewer looking at face (standing outside) has left = local -X? Local +Z toward viewer => local -X is viewer's left. correct!
    b.quad([-0.48, 0.23, 0.032], [0.48, 0.23, 0.032], [0.48, -0.23, 0.032], [-0.48, -0.23, 0.032], { tex: opTex, mode: 2, param: 2.4, col: C('#ffffff') });
    b.quad([0.48, 0.23, -0.032], [-0.48, 0.23, -0.032], [-0.48, -0.23, -0.032], [0.48, -0.23, -0.032], { tex: opTex, mode: 2, param: 1.6, col: C('#ffffff') });
    b.pop();
  }
  // doormats inside & outside door
  {
    const pIn = ptOn(1.555, yF + 0.004, -0.45), pOut = ptOn(1.555, yF + 0.004, 0.52);
    for (const [p, yy] of [[pIn, yF + 0.004], [pOut, 0.124]]) {
      b.pushMat(M4.trs(p[0], yy, p[2], 0, Math.atan2(outNx, outNz), 0));
      b.box(0, 0, 0, 1.5, 0.012, 0.72, { col: C('#252f38'), param: 0.9, occ: false });
      b.quad([-0.72, 0.008, -0.33], [0.72, 0.008, -0.33], [0.72, 0.008, 0.33], [-0.72, 0.008, 0.33], { tex: T('doormat'), mode: 1, param: 0.8, col: C('#ffffff') });
      b.pop();
    }
  }

  // ---- AWNING (canopy) with tri-color front stripes & recessed spotlights ----
  const canopyPoly = [[4.45, -6.95], [12.6, -6.95], [12.6, 1.05], [7.265, 1.05], [4.45, -1.765]];
  b.extrudePoly(canopyPoly, 3.38, 3.52, { col: C('#0d7c50'), param: 0.35 });
  // front vertical fascia strip + three color bands along 3 segments
  const segsC = [
    [[4.45, -6.95], [4.45, -1.765], [-1, 0]],
    [[4.45, -1.765], [7.265, 1.05], [-0.7071, 0.7071]],
    [[7.265, 1.05], [12.6, 1.05], [0, 1]],
  ];
  for (const [a, c, n] of segsC) {
    const mx = (a[0]+c[0])/2 + n[0]*0.02, mz = (a[1]+c[1])/2 + n[1]*0.02;
    const lenS = Math.hypot(c[0]-a[0], c[1]-a[1]);
    const ry = Math.atan2(n[0], n[1]); // local +Z = n
    b.pushMat(M4.trs(mx, 3.46, mz, 0, ry, 0));
    b.box(0, 0, 0, lenS, 0.22, 0.04, { col: C('#f7f5ef'), param: 0.4 });
    // viewer facing local +Z: local X left->right reversed? local +Z toward viewer means local -X is viewer's left. Stripes order doesn't matter horizontally.
    const colsB = [C('#009e60'), C('#e4232a'), C('#ff8a00')];
    colsB.forEach((cc, k) => b.box(0, -0.065 + k*0.065, 0.024, lenS, 0.055, 0.012, { col: cc, param: 0.35, occ: false }));
    b.pop();
    // rain curtain along canopy front edge
    fxBatch.quad(
      [a[0] + n[0]*0.05, 3.35, a[1] + n[1]*0.05], [c[0] + n[0]*0.05, 3.35, c[1] + n[1]*0.05],
      [c[0] + n[0]*0.05, 0.12, c[1] + n[1]*0.05], [a[0] + n[0]*0.05, 0.12, a[1] + n[1]*0.05],
      { mode: 9, param: 1, col: [1,1,1], emi: [0.28, 0.34, 0.42], uv: [0, 0, lenS, 0, lenS, 3.2, 0, 3.2] }
    );
  }
  // recessed canopy downlights (warm white bright discs)
  const dlPts = [[4.65,-6.3], [4.65,-4.5], [4.65,-2.8], [5.4,-1.0], [6.9,0.5], [8.8,0.75], [11.2,0.75]];
  for (const [lx, lz] of dlPts) {
    b.cyl(lx, 3.365, lz, lx, 3.38, lz, 0.09, 0.09, 10, { mode: 5, col: C('#fff1d6'), emi: C('#fff0d2', 3.0), param: 0, occ: false });
    lightCone(lx, 3.35, lz, 0.08, 0.85, 2.9, C('#ffe6bd'), 0.045);
  }

  // ---- MAIN LIT SIGNBOARDS ----
  // South big lightbox (width 6.38, height 1.1 -> ratio 5.8 matching texture)
  const signMain = T('cv_sign_main');
  b.box(9.09, 4.26, 0.14, 6.46, 1.16, 0.26, { col: C('#2e353b'), param: 0.4 });
  b.quad([9.09 - 3.19, 4.81, 0.275], [9.09 + 3.19, 4.81, 0.275], [9.09 + 3.19, 3.71, 0.275], [9.09 - 3.19, 3.71, 0.275], {
    tex: signMain, mode: 2, param: 1.12, col: C('#ffffff')
  });
  // West lightbox (width 4.2, height 0.74 ratio ~5.7)
  b.box(5.36, 4.12, -4.55, 0.26, 0.8, 4.26, { col: C('#2e353b'), param: 0.4 });
  b.quad([5.225, 4.48, -6.65], [5.225, 4.48, -2.45], [5.225, 3.76, -2.45], [5.225, 3.76, -6.65], {
    tex: signMain, mode: 2, param: 1.08, col: C('#ffffff')
  });
  // Hanging vertical 24h lightbox projecting from chamfer corner toward intersection
  {
    const vx = 4.55, vz = -0.95, vy = 4.9;
    // bracket pole from building corner to sign
    b.cyl(5.5, 5.6, -1.3, vx, 5.6, vz, 0.035, 0.035, 6, { col: C('#2b3138'), occ: false });
    b.cyl(5.5, 4.2, -1.3, vx, 4.2, vz, 0.035, 0.035, 6, { col: C('#2b3138'), occ: false });
    const vt = T('cv_sign_vert');
    b.pushMat(M4.trs(vx, vy, vz, 0, Math.PI/4 + 0.25, 0)); // face diagonal SW so visible from street & overview
    b.box(0, 0, 0, 0.86, 2.95, 0.22, { col: C('#23303a') });
    b.quad([-0.41, 1.43, 0.112], [0.41, 1.43, 0.112], [0.41, -1.43, 0.112], [-0.41, -1.43, 0.112], { tex: vt, mode: 2, param: 1.45, col: C('#ffffff') });
    b.quad([0.41, 1.43, -0.112], [-0.41, 1.43, -0.112], [-0.41, -1.43, -0.112], [0.41, -1.43, -0.112], { tex: vt, mode: 2, param: 1.45, col: C('#ffffff') });
    b.pop();
  }

  // =========================================================================
  // INTERIOR FURNISHINGS & DETAILS (yF = 0.13)
  // =========================================================================

  // 1. TOBACCO CABINET on north wall (x 9.2..12.15, behind cashier)
  {
    const x0 = 9.22, x1 = 12.12, zBack = -6.64, zFront = -6.28;
    const cw = x1 - x0;
    // lower white drawers cabinet
    b.box((x0+x1)/2, yF + 0.42, (zBack+zFront)/2, cw, 0.84, 0.36, { col: C('#eceae2'), param: 0.5 });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
      b.box(x0 + 0.18 + c*0.35, yF + 0.18 + r*0.25, zFront + 0.005, 0.3, 0.2, 0.01, { col: C('#dcd9d0'), occ: false });
      b.box(x0 + 0.18 + c*0.35, yF + 0.24 + r*0.25, zFront + 0.012, 0.09, 0.02, 0.015, { col: C('#8f959b'), occ: false });
    }
    // cigarette rack back board (slightly warm dark wood)
    b.box((x0+x1)/2, yF + 1.52, zBack + 0.04, cw, 1.36, 0.06, { col: C('#5a4632'), param: 0.7 });
    const cigColors = ['#c92c22','#d8a944','#2858a8','#2d7d4c','#82489e','#ece8dd','#4b3528','#dc6b24','#22262b','#c43850'].map(h=>C(h));
    const colsN = 10, rowsN = 7;
    for (let c = 0; c < colsN; c++) {
      for (let r = 0; r < rowsN; r++) {
        const cx = x0 + 0.16 + c*( (cw-0.3)/(colsN-1) );
        const cy = yF + 0.95 + r*0.185;
        // 2 packs per slot
        for (let k = 0; k < 2; k++) {
          const baseC = cigColors[(c + (r===3?1:0)) % cigColors.length];
          const tone = 0.85 + 0.2*hash2(c*3+k, r*5);
          b.box(cx + (k-0.5)*0.095, cy, zFront - 0.06, 0.085, 0.115, 0.055, {
            col: scaleC(baseC, tone), param: 0.4, occ: false,
            faceCols: [null, null, null, null, [baseC[0]*0.9+0.08, baseC[1]*0.85+0.08, baseC[2]*0.8+0.05], null]
          });
          // white cap band on pack front
          b.box(cx + (k-0.5)*0.095, cy + 0.042, zFront - 0.031, 0.086, 0.026, 0.004, { col: C('#f4efe4'), occ: false });
        }
      }
    }
    // shelf dividers (thin horizontal shelves + vertical strips)
    for (let r = 0; r <= rowsN; r++) {
      b.box((x0+x1)/2, yF + 0.87 + r*0.185, zFront - 0.05, cw - 0.02, 0.018, 0.14, { col: C('#e8e4da'), param: 0.5, occ: false });
    }
    for (let c = 0; c <= colsN; c++) {
      const vx = x0 + 0.06 + c*((cw - 0.12)/colsN);
      b.box(vx, yF + 1.52, zFront - 0.05, 0.016, 1.3, 0.13, { col: C('#e8e4da'), occ: false });
    }
    // top illuminated header bar of tobacco cabinet
    b.box((x0+x1)/2, yF + 2.32, zFront - 0.02, cw + 0.04, 0.22, 0.34, { col: C('#c42b1f'), param: 0.4 });
    b.box((x0+x1)/2, yF + 2.32, zFront + 0.155, cw - 0.1, 0.1, 0.01, { mode: 5, col: C('#ffe6a3'), emi: C('#ffd98a', 1.6), param: 0, occ: false });
  }

  // 2. CASHIER COUNTER (in front of tobacco cabinet)
  {
    const cx = 10.7, cz = -5.6, cw = 2.85, cd = 0.78, ch = 0.92;
    b.box(cx, yF + ch/2, cz, cw, ch, cd, { col: C('#f1efe8'), param: 0.45 });
    // front green panel + red/orange stripes facing south (toward door/windows)
    b.box(cx, yF + 0.48, cz + cd/2 + 0.005, cw - 0.06, 0.62, 0.01, { col: C('#0d8a58'), param: 0.5, occ: false });
    b.box(cx, yF + 0.2, cz + cd/2 + 0.006, cw - 0.06, 0.08, 0.01, { col: C('#e4232a'), occ: false });
    b.box(cx, yF + 0.11, cz + cd/2 + 0.006, cw - 0.06, 0.05, 0.01, { col: C('#ff8a00'), occ: false });
    b.box(cx, yF + ch + 0.03, cz, cw + 0.06, 0.06, cd + 0.08, { col: C('#d8d4ca'), param: 0.25 }); // counter top
    const ty = yF + ch + 0.06;

    // Cash register (left)
    b.box(cx - 0.95, ty + 0.06, cz - 0.05, 0.42, 0.12, 0.4, { col: C('#ecebe6'), param: 0.4 });
    b.pushTRS(cx - 0.95, ty + 0.28, cz - 0.08, -0.28, 0, 0);
    b.box(0, 0, 0, 0.38, 0.28, 0.035, { col: C('#202428'), param: 0.3, occ: false });
    b.box(0, 0, 0.02, 0.33, 0.22, 0.006, { mode: 2, param: 0.9, tex: T('win_2'), col: C('#ffffff'), occ: false });
    b.pop();
    // customer pole display
    b.cyl(cx - 0.95, ty + 0.12, cz - 0.2, cx - 0.95, ty + 0.34, cz - 0.2, 0.015, 0.015, 6, { col: C('#2a2e33'), occ: false });
    b.box(cx - 0.95, ty + 0.37, cz - 0.2, 0.2, 0.08, 0.05, { col: C('#1d2126'), occ: false });
    b.box(cx - 0.95, ty + 0.37, cz - 0.17, 0.16, 0.045, 0.008, { mode: 5, col: C('#4dff88'), emi: C('#3dff7a', 2.2), param: 0, occ: false });
    // scanner pad (red light window)
    b.box(cx - 0.62, ty + 0.025, cz + 0.12, 0.18, 0.05, 0.2, { col: C('#22262a'), occ: false });
    b.box(cx - 0.62, ty + 0.052, cz + 0.12, 0.1, 0.005, 0.06, { mode: 5, col: C('#ff3b2f'), emi: C('#ff2a20', 2.0), param: 0, occ: false });

    // COFFEE MACHINE (center-right) + paper cup tower
    b.box(cx + 0.42, ty + 0.31, cz - 0.12, 0.42, 0.62, 0.44, { col: C('#23282d'), param: 0.25 });
    b.box(cx + 0.42, ty + 0.33, cz + 0.105, 0.34, 0.34, 0.02, { col: C('#b8c2cc'), param: 0.2, occ: false });
    b.box(cx + 0.42, ty + 0.14, cz + 0.13, 0.38, 0.03, 0.14, { col: C('#9ea8b2'), param: 0.2, occ: false });
    for (const ox of [-0.08, 0.08]) {
      b.cyl(cx + 0.42 + ox, ty + 0.26, cz + 0.11, cx + 0.42 + ox, ty + 0.19, cz + 0.15, 0.018, 0.016, 6, { col: C('#c8d0d8'), occ: false });
      b.box(cx + 0.42 + ox, ty + 0.44, cz + 0.118, 0.04, 0.025, 0.01, { mode: 5, col: C('#4fc3ff'), emi: C('#38b6ff', 2.2), param: 0, occ: false });
    }
    // paper cup tower next to coffee machine
    for (let k = 0; k < 6; k++) {
      b.cyl(cx + 0.74, ty + k*0.035, cz + 0.05, cx + 0.74, ty + 0.11 + k*0.035, cz + 0.05, 0.03, 0.042, 10, { col: C('#f2ede2'), param: 0.4, occ: false });
    }

    // ODEN MACHINE (left-center of counter) with broth & skewers
    {
      const ox = cx - 0.2, oz = cz + 0.08;
      b.box(ox, ty + 0.11, oz, 0.58, 0.22, 0.44, { col: C('#c2c8ce'), param: 0.22 });
      // broth surface
      b.box(ox, ty + 0.215, oz, 0.5, 0.01, 0.36, { col: C('#9c662e'), param: 0.15 });
      // divider grid
      b.box(ox, ty + 0.225, oz, 0.5, 0.015, 0.012, { col: C('#cfd5da'), occ: false });
      b.box(ox, ty + 0.225, oz, 0.012, 0.015, 0.36, { col: C('#cfd5da'), occ: false });
      // 12 skewers with fish balls & radish
      for (let i = 0; i < 12; i++) {
        const sx = ox - 0.2 + (i % 4)*0.13, sz = oz - 0.1 + Math.floor(i/4)*0.095;
        b.cyl(sx, ty + 0.18, sz, sx + 0.015, ty + 0.4, sz, 0.004, 0.004, 4, { col: C('#e0c48c'), occ: false });
        b.sphere(sx + 0.002, ty + 0.245, sz, 0.026, 0.024, 0.026, 6, 5, { col: C('#f0dca8'), param: 0.35, occ: false });
        b.sphere(sx + 0.006, ty + 0.295, sz, 0.025, 0.023, 0.025, 6, 5, { col: i%3===0 ? C('#d88b45') : C('#f2d9a0'), param: 0.35, occ: false });
        if (i % 2 === 0) b.box(sx + 0.01, ty + 0.335, sz, 0.04, 0.03, 0.04, { col: C('#fff3d9'), param: 0.4, ry: 0.4, occ: false });
      }
      // glass sneeze guard above oden
      b.box(ox, ty + 0.36, oz - 0.21, 0.6, 0.32, 0.012, { col: C('#d8eef5'), mode: 0, param: 0.08, occ: false }); // use shiny thin panel
      gb.quad([ox-0.3, ty+0.52, oz+0.22], [ox+0.3, ty+0.52, oz+0.22], [ox+0.3, ty+0.22, oz+0.22], [ox-0.3, ty+0.22, oz+0.22], { group: true, mode: 4, param: 0.08, col: C('#d8eef5') });
      // price sign card
      b.box(ox, ty + 0.52, oz - 0.21, 0.22, 0.12, 0.01, { col: C('#c92b1e'), occ: false });
    }

    // SAUSAGE ROLLER GRILL (left of oden)
    {
      const gx = cx - 0.76, gz = cz + 0.14;
      b.box(gx, ty + 0.055, gz, 0.34, 0.11, 0.38, { col: C('#b8c0c8'), param: 0.2 });
      for (let k = 0; k < 4; k++) {
        const rz = gz - 0.13 + k*0.085;
        b.cyl(gx - 0.14, ty + 0.125, rz, gx + 0.14, ty + 0.125, rz, 0.011, 0.011, 6, { col: C('#d8dfe6'), param: 0.2, occ: false });
        // sausages on rollers
        if (k < 3) {
          b.cyl(gx - 0.11, ty + 0.152, rz + 0.04, gx + 0.11, ty + 0.152, rz + 0.04, 0.022, 0.022, 8, { col: C('#c8522a'), param: 0.22, occ: false });
        }
      }
    }

    // BAIGUO / STEAMED BUN warmer cabinet at counter left end
    {
      const bx = cx - 1.42, bz = cz - 0.1;
      b.box(bx, ty + 0.1, bz, 0.42, 0.2, 0.4, { col: C('#d0b48a'), param: 0.5 }); // wooden steamer base
      for (let layer = 0; layer < 2; layer++) {
        for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
          b.sphere(bx - 0.12 + c*0.12, ty + 0.24 + layer*0.11, bz - 0.1 + r*0.18, 0.045, 0.038, 0.045, 8, 6, { col: C('#fbf5e6'), param: 0.55, occ: false });
        }
        b.box(bx, ty + 0.19 + layer*0.11, bz, 0.4, 0.02, 0.38, { col: C('#c8a878'), occ: false });
      }
      gb.quad([bx-0.21, ty+0.44, bz+0.2], [bx+0.21, ty+0.44, bz+0.2], [bx+0.21, ty+0.2, bz+0.2], [bx-0.21, ty+0.2, bz+0.2], { group: true, mode: 4, param: 0.12, col: C('#ffffff') });
      b.box(bx, ty + 0.45, bz, 0.44, 0.04, 0.42, { col: C('#d8b040'), param: 0.4 });
      b.box(bx, ty + 0.43, bz, 0.36, 0.01, 0.34, { mode: 5, col: C('#ffe2a8'), emi: C('#ffd88a', 2.2), param: 0, occ: false });
    }
  }

  // 3. THREE GLASS-DOOR DRINK COOLERS along East wall (facing -X into store)
  {
    const coolerZ = [-4.75, -3.42, -2.09]; // centers; width 1.26 each along Z
    const drinkBody = [C('#c9241b'), C('#208c3c'), C('#ff8a18'), C('#1f68d8'), C('#543012'), C('#45a3d8'), C('#e9c11e'), C('#8a3fb0')];
    const drinkCap = [C('#e8e8e8'), C('#1f5c2e'), C('#ffffff'), C('#d8e4f0'), C('#e02a20'), C('#204a88')];
    for (let ci = 0; ci < 3; ci++) {
      const cz = coolerZ[ci], cwZ = 1.26, depth = 0.68, cxBack = 12.42;
      const cxFront = cxBack - depth; // ~11.74
      const hC = 2.16;
      // back lit panel (cool white)
      b.box(cxBack - 0.04, yF + hC/2, cz, 0.05, hC - 0.2, cwZ - 0.1, { mode: 5, col: C('#eaf4ff'), emi: C('#d6ecff', 0.75), param: 0, occ: false });
      // top & bottom & side metal frames
      b.box((cxBack + cxFront)/2, yF + hC - 0.13, cz, depth, 0.26, cwZ, { col: C('#aeb6be'), param: 0.3 });
      // top lightbox price banner
      b.box(cxFront + 0.02, yF + hC - 0.13, cz, 0.02, 0.2, cwZ - 0.08, { mode: 5, col: C('#f0f8ff'), emi: C('#d8f0ff', 1.8), param: 0, occ: false });
      b.box((cxBack + cxFront)/2, yF + 0.1, cz, depth, 0.2, cwZ, { col: C('#9fa8b2'), param: 0.4 });
      for (const sz of [-1, 1]) {
        b.box((cxBack + cxFront)/2, yF + hC/2, cz + sz*(cwZ/2 - 0.03), depth, hC, 0.06, { col: C('#b8c0c8'), param: 0.3 });
        // vertical LED tube inside cooler front corners!
        b.box(cxFront + 0.08, yF + 1.02, cz + sz*(cwZ/2 - 0.08), 0.025, 1.7, 0.025, { mode: 5, col: C('#eaf6ff'), emi: C('#dff4ff', 3.2), param: 0, occ: false });
      }
      // 4 shelves with 9 bottles each
      for (let s = 0; s < 4; s++) {
        const sy = yF + 0.24 + s*0.43;
        b.box((cxBack + cxFront)/2 + 0.03, sy, cz, depth - 0.12, 0.022, cwZ - 0.14, { col: C('#dce6ee'), param: 0.35, occ: false });
        for (let k = 0; k < 9; k++) {
          const bz = cz - 0.5 + k*0.125;
          const dc = drinkBody[(k + s*3 + ci*2) % drinkBody.length];
          bottle(b, cxFront + 0.2, sy + 0.011, bz, dc, drinkCap[(k + s) % drinkCap.length], 1.12);
          // second row slightly behind for fullness
          bottle(b, cxFront + 0.31, sy + 0.011, bz, dc, drinkCap[(k + s + 1) % drinkCap.length], 1.12);
        }
        // shelf price strip
        b.box(cxFront + 0.11, sy + 0.01, cz, 0.012, 0.03, cwZ - 0.14, { col: C('#fff4c2'), param: 0.4, occ: false });
      }
      // two glass cooler doors with silver handles
      for (const sz of [-1, 1]) {
        const zA = cz + (sz < 0 ? -cwZ/2 + 0.05 : 0.01), zB = cz + (sz < 0 ? -0.01 : cwZ/2 - 0.05);
        const p0 = [cxFront + 0.02, yF + 1.88, zA], p1 = [cxFront + 0.02, yF + 1.88, zB], p2 = [cxFront + 0.02, yF + 0.2, zB], p3 = [cxFront + 0.02, yF + 0.2, zA];
        gb.quad(p0, p1, p2, p3, { group: true, mode: 4, param: 0.1, col: C('#cfeaff') });
        b.cyl(cxFront + 0.04, yF + 0.8, zA + (sz<0 ? 0.04 : -0.04), cxFront + 0.04, yF + 1.3, zA + (sz<0 ? 0.04 : -0.04), 0.012, 0.012, 6, { col: C('#d0d8e0'), param: 0.2, occ: false });
      }
      // posters above coolers on east wall
      const pTex = ci === 1 ? T('poster_coffee') : T('poster_oden');
      b.quad([12.36, 2.98, cz - 0.42], [12.36, 2.98, cz + 0.42], [12.36, 2.38, cz + 0.42], [12.36, 2.38, cz - 0.42], { tex: pTex, mode: 2, param: 1.1, col: C('#ffffff') });
      b.box(12.38, 2.68, cz, 0.04, 0.64, 0.88, { col: C('#2a2f35'), occ: false });
    }
  }

  // 4. TWO TALL SHELVING UNITS against north-west wall (milk / snacks / instant noodles)
  {
    for (const ux of [6.45, 7.95]) {
      const uw = 1.35, ud = 0.52, uz = -6.48, uh = 2.12;
      b.box(ux, yF + uh/2, uz - ud/2 + 0.02, uw, uh, 0.04, { col: C('#d8d4ca'), param: 0.7 });
      for (const sx of [-1, 1]) b.box(ux + sx*(uw/2 - 0.025), yF + uh/2, uz, 0.05, uh, ud, { col: C('#e8e5dc'), param: 0.6 });
      for (let s = 0; s < 5; s++) {
        const sy = yF + 0.08 + s*0.49;
        b.box(ux, sy, uz, uw, 0.025, ud, { col: C('#ece9e0'), param: 0.5, occ: false });
        if (s === 4) continue;
        const palette = s === 0 ? [C('#f2f2ee'), C('#4d8fe8')] : (s === 1 ? [C('#e83828'), C('#f5a623')] : (s === 2 ? [C('#3b8c40'), C('#f0d040')] : [C('#7b4fb5'), C('#e05a8b')]));
        for (let k = 0; k < 7; k++) {
          const bx = ux - 0.56 + k*0.187;
          const c = palette[(k >> 1) % 2];
          prodBox(b, bx, sy + 0.013, uz + 0.02, 0.165, rand(0.24, 0.33), 0.3, c, C('#ffffff'));
        }
      }
    }
  }

  // 5. TWO CENTRAL DOUBLE-SIDED ISLAND SHELVES (detailed goods + price tags + hanging sachets)
  {
    const shelvesZ = [-3.05, -4.32], lenX = 3.15, xMid = 8.65, wZ = 0.82, hSh = 1.56;
    // candy/chips/noodle/cookie palettes (grouped by color like real store planograms!)
    const L1 = [C('#ffcf24'), C('#ffcf24'), C('#ff7b1c'), C('#ff7b1c'), C('#2d9ce8'), C('#2d9ce8'), C('#e8433a'), C('#e8433a'), C('#49b848'), C('#49b848'), C('#a34fd0'), C('#a34fd0'), C('#ffcf24'), C('#2d9ce8')];
    const L2 = [C('#d42b1e'), C('#d42b1e'), C('#e85d1f'), C('#e85d1f'), C('#763ca8'), C('#763ca8'), C('#3c9b46'), C('#3c9b46'), C('#e6b82a'), C('#e6b82a'), C('#d42b1e'), C('#e85d1f'), C('#3c9b46'), C('#d42b1e')];
    const L3 = [C('#2b62b8'), C('#2b62b8'), C('#6b3f24'), C('#6b3f24'), C('#d4a548'), C('#d4a548'), C('#ef5d8f'), C('#ef5d8f'), C('#6bc24a'), C('#6bc24a'), C('#f0eee8'), C('#f0eee8'), C('#2b62b8'), C('#d4a548')];
    const L4 = [C('#39a8c8'), C('#39a8c8'), C('#e8688c'), C('#e8688c'), C('#f2d03b'), C('#f2d03b'), C('#7bc95c'), C('#7bc95c'), C('#b478e8'), C('#b478e8'), C('#f4f2ec'), C('#f4f2ec'), C('#39a8c8'), C('#e8688c')];
    for (let si = 0; si < 2; si++) {
      const cz = shelvesZ[si];
      // bottom kick base
      b.box(xMid, yF + 0.06, cz, lenX, 0.12, wZ, { col: C('#8b9096'), param: 0.5 });
      // central back spine
      b.box(xMid, yF + hSh/2, cz, lenX, hSh, 0.035, { col: C('#bfc4c8'), param: 0.6 });
      // end uprights & center uprights
      for (const ox of [-lenX/2, 0, lenX/2]) b.box(xMid + ox, yF + hSh/2, cz, 0.04, hSh, wZ, { col: C('#d8dce0'), param: 0.5 });
      for (let s = 0; s < 4; s++) {
        const sy = yF + 0.13 + s*0.355;
        b.box(xMid, sy, cz, lenX, 0.022, wZ, { col: C('#f2f2ee'), param: 0.45, occ: false });
        for (const side of [-1, 1]) {
          // price tag strip along shelf edge (yellow/cream)
          b.box(xMid, sy - 0.004, cz + side*(wZ/2 - 0.004), lenX - 0.04, 0.03, 0.01, { col: s%2===0 ? C('#ffe14d') : C('#fff2b8'), param: 0.4, occ: false });
          const pal = [L1, L2, L3, L4][s];
          for (let k = 0; k < 14; k++) {
            const px = xMid - lenX/2 + 0.17 + k*0.214;
            const pz = cz + side*(wZ/2 - 0.11);
            const pc = pal[(k + si*2) % pal.length];
            if (s === 0) {
              // big snack bags / big bottles
              if (k % 3 === 0) {
                b.cyl(px, sy + 0.011, pz, px, sy + 0.29, pz, 0.055, 0.05, 8, { col: C('#2b78d4'), param: 0.3, occ: false });
                b.cyl(px, sy + 0.29, pz, px, sy + 0.32, pz, 0.028, 0.028, 6, { col: C('#ffffff'), occ: false });
              } else {
                prodBox(b, px, sy + 0.011, pz, 0.17, 0.27, 0.15, pc, C('#fff4d8'));
              }
            } else if (s === 1) {
              // instant noodle cartons (stacked 2 high small square bowls)
              prodBox(b, px, sy + 0.011, pz, 0.17, 0.13, 0.16, pc, C('#ffffff'));
              prodBox(b, px, sy + 0.14, pz, 0.16, 0.12, 0.15, scaleC(pc, 1.08), C('#ffe88a'));
            } else if (s === 2) {
              // cookies/chocolate boxes
              prodBox(b, px, sy + 0.011, pz, 0.17, 0.2, 0.1, pc, C('#f8e8b8'));
            } else {
              // top shelf: Pringles-style cylinders & tissue packs
              if (k % 2 === 0) {
                b.cyl(px, sy + 0.011, pz, px, sy + 0.23, pz, 0.042, 0.042, 8, { col: pc, param: 0.35, occ: false });
                b.cyl(px, sy + 0.23, pz, px, sy + 0.242, pz, 0.043, 0.043, 8, { col: C('#d8b45a'), occ: false });
              } else {
                prodBox(b, px, sy + 0.011, pz, 0.18, 0.14, 0.15, C('#e8f2ff'), pc);
              }
            }
          }
        }
      }
      // TOP OF SHELF: hanging promo tags & carton display on top panel
      b.box(xMid, yF + hSh + 0.012, cz, lenX, 0.024, wZ, { col: C('#d8dce0'), occ: false });
      for (let k = 0; k < 8; k++) {
        prodBox(b, xMid - 1.3 + k*0.37, yF + hSh + 0.024, cz, 0.28, 0.22, 0.32, k%2 ? C('#e83b2c') : C('#1b8f56'), C('#ffe066'));
      }
      // END CAP hanging snack strips (挂条小零食) facing south toward window!
      for (const endS of [-1, 1]) {
        const ex = xMid + endS*(lenX/2 + 0.03);
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 3; c++) {
            const cc = [C('#e83228'), C('#ff9d1e'), C('#4cc94c'), C('#f062b0'), C('#4d9fff')][(r+c)%5];
            b.box(ex, yF + 0.28 + r*0.23, cz - 0.24 + c*0.24, 0.025, 0.18, 0.16, { col: cc, param: 0.4, occ: false });
          }
        }
      }
    }
  }

  // 6. SOUTH WINDOW BAR COUNTER + HIGH STOOLS + LIVED-IN ITEMS
  {
    const zBar = -0.46, x0 = 8.25, x1 = 11.95, len = x1 - x0, xm = (x0+x1)/2;
    b.box(xm, yF + 0.98, zBar, len, 0.055, 0.38, { col: C('#b8824e'), param: 0.28 });
    b.box(xm, yF + 0.94, zBar, len - 0.04, 0.03, 0.32, { col: C('#3a2c22'), occ: false });
    for (const lx of [x0 + 0.15, xm, x1 - 0.15]) {
      b.box(lx, yF + 0.48, zBar, 0.035, 0.96, 0.32, { col: C('#252a30'), param: 0.4 });
    }
    for (const sx of [8.6, 9.55, 10.5, 11.45]) stoolHigh(b, sx, yF, zBar - 0.34);
    // items left on bar: 2 lidded coffee cups, oden bowl with skewers, magazine, tissue box
    paperCup(b, 9.42, yF + 1.01, zBar + 0.03, 1.05);
    paperCup(b, 11.3, yF + 1.01, zBar - 0.04, 1.0);
    // oden bowl
    b.cyl(10.42, yF + 1.01, zBar + 0.02, 10.42, yF + 1.11, zBar + 0.02, 0.042, 0.068, 12, { col: C('#e8482e'), param: 0.35, occ: false });
    b.cyl(10.42, yF + 1.07, zBar + 0.02, 10.42, yF + 1.112, zBar + 0.02, 0.062, 0.064, 12, { col: C('#f8efe0'), param: 0.4, occ: false });
    b.cyl(10.40, yF + 1.08, zBar + 0.03, 10.47, yF + 1.25, zBar + 0.0, 0.004, 0.004, 4, { col: C('#d8b878'), occ: false });
    b.cyl(10.44, yF + 1.08, zBar + 0.02, 10.51, yF + 1.25, zBar - 0.01, 0.004, 0.004, 4, { col: C('#d8b878'), occ: false });
    // magazine (colorful cover flat on bar)
    b.box(9.0, yF + 1.016, zBar + 0.02, 0.26, 0.01, 0.2, { col: C('#3a78c8'), param: 0.5, ry: 0.3, occ: false });
    // tissue box (red)
    b.box(8.52, yF + 1.06, zBar, 0.2, 0.1, 0.12, { col: C('#c92c22'), param: 0.5, occ: false });
  }

  // 7. WEST WINDOW: MAGAZINE RACK + PROMO FLOWER/CART DISPLAY
  {
    // sloped magazine display rack facing -X (west window)
    const mx = 6.02, mz = -3.8, mLen = 2.4;
    b.box(mx, yF + 0.65, mz, 0.36, 1.3, mLen, { col: C('#d8d3c8'), param: 0.6 });
    const magCols = ['#e8443a','#3a8ee8','#f2c531','#4cb86a','#d858a8','#f28c28','#7a5ce0','#2bb8b0','#f0ece4'].map(h=>C(h));
    for (let row = 0; row < 4; row++) {
      const yBase = yF + 0.22 + row*0.29;
      b.box(mx - 0.22, yBase - 0.02, mz, 0.22, 0.025, mLen - 0.08, { col: C('#b8b2a6'), rx: 0, occ: false });
      for (let k = 0; k < 9; k++) {
        const mz2 = mz - mLen/2 + 0.2 + k*0.255;
        // upright magazine cover facing west
        b.box(mx - 0.27, yBase + 0.12, mz2, 0.03, 0.24, 0.2, {
          col: magCols[(k + row*2) % magCols.length], param: 0.5, rz: -0.16, occ: false,
          faceCols: [null, magCols[(k + row*2 + 3) % magCols.length], null, null, null, null]
        });
      }
    }
    // Promo cart (促销花车) near west window south side
    const px = 6.25, pz = -1.65;
    b.box(px, yF + 0.52, pz, 0.78, 0.08, 0.95, { col: C('#d92b20'), param: 0.5 });
    b.box(px, yF + 0.4, pz, 0.72, 0.2, 0.9, { col: C('#c8ccd0'), param: 0.5 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.cyl(px + sx*0.36, yF, pz + sz*0.44, px + sx*0.36, yF + 1.48, pz + sz*0.44, 0.018, 0.018, 6, { col: C('#c8ccd0'), occ: false });
    }
    // canopy roof of cart (yellow/red)
    b.box(px, yF + 1.5, pz, 0.88, 0.05, 1.06, { col: C('#ffd43b'), param: 0.5 });
    b.box(px, yF + 1.47, pz + 0.53, 0.88, 0.12, 0.02, { col: C('#d92b20'), occ: false });
    // goods piled on cart (orange juice cartons & gift boxes)
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) {
      prodBox(b, px - 0.22 + r*0.22, yF + 0.56, pz - 0.3 + k*0.2, 0.18, 0.22, 0.17, (r+k)%2 ? C('#ff8a1e') : C('#e83828'), C('#ffffff'));
    }
  }

  // 8. ENTRANCE PROMOTION STACKS, SHOPPING BASKETS, UMBRELLA STAND, TRASH BINS
  {
    // Drink carton stacks near chamfer inside
    for (const [sx, sz] of [[8.15, -1.85], [8.62, -1.65]]) {
      for (let layer = 0; layer < 4; layer++) {
        const yb = yF + layer*0.22;
        b.box(sx, yb + 0.11, sz, 0.42, 0.215, 0.3, { col: layer%2 ? C('#d93426') : C('#1b8e56'), param: 0.5, ry: layer*0.05, occ: false });
        b.box(sx, yb + 0.13, sz + 0.152, 0.3, 0.08, 0.005, { col: C('#ffffff'), occ: false });
      }
    }
    // Stack of red shopping baskets (5 nested baskets)
    const bx = 7.65, bz = -2.35;
    for (let s = 0; s < 5; s++) {
      const yy = yF + 0.04 + s*0.065;
      // 4 thin walls of open basket
      b.box(bx, yy, bz - 0.19, 0.46, 0.1, 0.025, { col: C('#d8291e'), param: 0.4, occ: false });
      b.box(bx, yy, bz + 0.19, 0.46, 0.1, 0.025, { col: C('#d8291e'), param: 0.4, occ: false });
      b.box(bx - 0.22, yy, bz, 0.025, 0.1, 0.38, { col: C('#d8291e'), param: 0.4, occ: false });
      b.box(bx + 0.22, yy, bz, 0.025, 0.1, 0.38, { col: C('#d8291e'), param: 0.4, occ: false });
      b.box(bx, yy - 0.04, bz, 0.42, 0.02, 0.36, { col: C('#b82218'), occ: false });
    }
    // black handles on top basket
    b.cyl(bx - 0.2, yF + 0.34, bz, bx + 0.2, yF + 0.34, bz, 0.012, 0.012, 6, { col: C('#1e2226'), occ: false });
    // small stand for baskets
    b.box(bx, yF + 0.03, bz, 0.48, 0.06, 0.4, { col: C('#9aa0a6') });

    // Umbrella stand inside near door (round metal stand with 4 umbrellas) & 2 umbrellas leaning by outside rack
    const ux = 6.75, uz = -2.05;
    b.cyl(ux, yF, uz, ux, yF + 0.5, uz, 0.16, 0.16, 12, { col: C('#5e6872'), param: 0.3 });
    const umbCols = [C('#1d4e89'), C('#8f1d24'), C('#2a2d32'), C('#3b7a57')];
    for (let k = 0; k < 4; k++) {
      const a = k*1.4 + 0.3, ox = ux + Math.cos(a)*0.08, oz = uz + Math.sin(a)*0.08;
      b.cyl(ox, yF + 0.05, oz, ox + 0.02, yF + 0.78, oz, 0.022, 0.03, 8, { col: umbCols[k], param: 0.25, occ: false });
      b.torus(ox + 0.025, yF + 0.8, oz, 0.03, 0.007, 10, 5, { axis: 'z', col: C('#d8b468'), occ: false });
    }
    // Classified trash bins near door
    for (const [tx, tz, tc] of [[11.85, -0.95, C('#2b7a4b')], [12.02, -1.45, C('#2e6fb0')]]) {
      b.box(tx, yF + 0.32, tz, 0.36, 0.64, 0.34, { col: tc, param: 0.4 });
      b.box(tx, yF + 0.66, tz, 0.38, 0.06, 0.36, { col: C('#2b3036'), param: 0.3 });
      b.box(tx, yF + 0.54, tz + 0.17, 0.22, 0.07, 0.01, { col: C('#15181c'), occ: false });
    }

    // Standing illuminated posters flanking inside chamfer & south window ends
    // Poster stand 1 (oden) & 2 (coffee) on floor inside windows
    for (const [px, pz, ry, texName] of [[8.28, -0.62, 0, 'poster_oden'], [11.9, -0.62, -0.15, 'poster_coffee']]) {
      b.pushMat(M4.trs(px, yF, pz, 0, ry, 0));
      b.box(0, 0.04, 0, 0.72, 0.08, 0.42, { col: C('#2a2f35'), param: 0.4 });
      b.box(0, 0.78, 0, 0.72, 1.36, 0.1, { col: C('#2a2f35'), param: 0.4 });
      b.quad([-0.33, 1.42, 0.053], [0.33, 1.42, 0.053], [0.33, 0.14, 0.053], [-0.33, 0.14, 0.053], { tex: T(texName), mode: 2, param: 0.92, col: C('#ffffff') });
      b.pop();
    }
  }

  // ---- OUTSIDE STORE PROPS (umbrella stand rack, outdoor ice freezer, vending machines) ----
  {
    // Outdoor white chest freezer (卧式冰柜) beside west window on sidewalk edge near pillar
    // Keep sidewalk clear enough: place right against west wall north section beside vending machine
    // Vending machine 1 (blue drinks) outside west solid wall
    vendingMachine(b, gb, 5.02, 0.12, -6.12, -Math.PI/2, 'blue');
    // A-frame chalkboard promo outside near chamfer on south sidewalk? Put A-frame by door on east side
    // A-frame menu / promo board next to south entrance
    b.pushMat(M4.trs(8.05, 0.12, 0.95, 0, 0.25, 0));
    b.pushTRS(0, 0.52, 0, -0.22, 0, 0);
    b.box(0, 0, 0, 0.56, 0.86, 0.03, { col: C('#5a3c24') });
    b.quad([-0.26, 0.4, 0.018], [0.26, 0.4, 0.018], [0.26, -0.4, 0.018], [-0.26, -0.4, 0.018], { tex: T('poster_coffee'), mode: 1, param: 0.5, col: C('#ffffff') });
    b.pop();
    b.pushTRS(0, 0.52, -0.22, 0.22, 0, 0);
    b.box(0, 0, 0, 0.56, 0.86, 0.03, { col: C('#5a3c24') });
    b.pop();
    b.pop();
    // Umbrella rack outside under awning near west window pillar: 2 folded umbrellas leaning
    b.cyl(4.62, 0.12, -2.5, 4.62, 0.45, -2.5, 0.16, 0.16, 10, { col: C('#3a4248') });
    b.cyl(4.62, 0.14, -2.5, 4.7, 0.98, -2.44, 0.025, 0.035, 8, { col: C('#8f1d24'), param: 0.3 });
    b.cyl(4.58, 0.14, -2.56, 4.5, 0.95, -2.6, 0.025, 0.035, 8, { col: C('#1d4e89'), param: 0.3 });
  }

  // Interior point lights (bright, crisp convenience-store glow)
  addLight(8.3, 2.95, -3.1, '#fff4e2', 4.3, 8.8, 0.0);
  addLight(10.7, 2.95, -4.6, '#fff1dc', 3.9, 8.6, 0.0);
  addLight(8.2, 2.85, -1.0, '#fff5e8', 3.2, 8.0, 0.1);
  // Spill light onto sidewalk & wet road outside entrance
  addLight(7.8, 3.05, 1.95, '#ffe9c8', 2.5, 9.5, 0.0);

  // =========================================================================
  // UPPER STORIES above convenience store (2F & 3F) + Rooftop 永安里 neon landmark
  // =========================================================================
  {
    const upPoly = [[5.55, -6.75], [12.45, -6.75], [12.45, -0.05], [7.75, -0.05], [5.55, -2.25]];
    // 2F block (y 4.85 to 7.95)
    b.extrudePoly(upPoly, 4.85, 7.95, { col: C('#b3a28a'), param: 0.85 });
    b.extrudePoly(upPoly, 7.95, 8.12, { col: C('#5d6268'), param: 0.6 });
    // 3F block (y 8.12 to 11.1)
    b.extrudePoly(upPoly, 8.12, 11.1, { col: C('#969ea5'), param: 0.85 });
    // roof parapet ring (approx by extrude ring walls)
    b.extrudePoly(upPoly, 11.1, 11.55, { col: C('#7d858c'), param: 0.7, skipBottom: true });
    // parapet inner cut look: place dark rooftop slab on top & slightly smaller parapet caps
    b.extrudePoly(upPoly, 11.1, 11.56, { col: C('#3d444c'), param: 0.6, skipTop: false, skipBottom: true, occ: false });
    void upPoly;
  }
  // Windows on south face (z = -0.05) and west face (x = 5.55) of upper floors
  for (const yy of [6.4, 9.55]) {
    for (const wx of [6.55, 8.35, 10.15, 11.75]) {
      facadeWindow(b, wx, yy, -0.04, 1.08, 1.42, 0, { winType: (Math.round(wx*10 + yy)) % 5 });
    }
    for (const wz of [-6.05, -4.75, -3.45]) {
      facadeWindow(b, 5.54, yy, wz, 0.95, 1.42, -Math.PI/2, { winType: (Math.round(Math.abs(wz)*7 + yy)) % 5 });
    }
    // AC units beside windows
    acUnit(b, 7.42, yy - 0.35, 0.05, 0);
    acUnit(b, 11.15, yy - 0.35, 0.05, 0);
    acUnit(b, 5.45, yy - 0.35, -5.35, -Math.PI/2);
  }
  // 2F horizontal signboard (茶餐厅 / 休闲茶吧 lit box between 2F windows? place below windows on fascia)
  b.box(9.2, 5.12, 0.06, 5.6, 0.38, 0.14, { col: C('#1f3a32'), param: 0.5 });
  b.quad([6.55, 5.28, 0.135], [11.85, 5.28, 0.135], [11.85, 4.96, 0.135], [6.55, 4.96, 0.135], { tex: T('sign_2f'), mode: 2, param: 1.35, col: C('#ffffff') });

  // Drainpipes & conduits on corners
  b.cyl(12.5, 0.12, -0.1, 12.5, 11.4, -0.1, 0.055, 0.055, 8, { col: C('#a8aeb4'), param: 0.5 });
  b.cyl(5.52, 0.12, -6.76, 5.52, 11.4, -6.76, 0.055, 0.055, 8, { col: C('#a8aeb4'), param: 0.5 });

  // Rooftop equipment & big neon characters 永安里
  b.box(10.8, 11.85, -4.5, 1.6, 0.8, 1.4, { col: C('#8d959c'), param: 0.5 }); // HVAC rooftop box
  b.cyl(7.2, 11.1, -5.0, 7.2, 12.1, -5.0, 0.7, 0.7, 14, { col: C('#b8c2cc'), param: 0.4 }); // water tank
  b.cyl(7.2, 12.1, -5.0, 7.2, 12.22, -5.0, 0.72, 0.72, 14, { col: C('#d0d8e0'), param: 0.4 });
  const roofChars = ['永', '安', '里'];
  for (let i = 0; i < 3; i++) {
    const rx = 6.45 + i*2.42, rw = 2.12, rh = 2.12, by = 11.62;
    // support steel frame (behind & below)
    for (const ox of [-0.82, 0.82]) {
      b.cyl(rx + ox, by, -0.2, rx + ox, by + rh, -0.2, 0.045, 0.045, 6, { col: C('#2b3138') });
      b.cyl(rx + ox, by, -1.45, rx + ox, by + rh*0.85, -0.2, 0.04, 0.04, 6, { col: C('#2b3138'), occ: false });
      b.cyl(rx + ox, by, -1.45, rx + ox, by, -0.2, 0.04, 0.04, 6, { col: C('#2b3138'), occ: false });
    }
    b.box(rx, by + rh/2, -0.12, rw + 0.1, rh + 0.1, 0.22, { col: C('#1b2028'), param: 0.5 });
    b.quad([rx - rw/2, by + rh, 0.0], [rx + rw/2, by + rh, 0.0], [rx + rw/2, by, 0.0], [rx - rw/2, by, 0.0], {
      tex: T('roof_' + roofChars[i]), mode: 2, param: 2.05, col: C('#ffffff')
    });
  }
}



