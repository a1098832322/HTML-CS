// ==== 06c_streetlife.js ====
// ============================================================================
// 06c STREET LIFE: paving, curbs, signals, lamps, bus stop, cars, bikes, S-block
// Plus museum miniature plinth + extra atlas entries (registered BEFORE pack)
// ============================================================================
atlas.add('stone_name', 384, 256, (ctx, w, h) => {
  ctx.fillStyle = '#8d887a'; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { ctx.fillStyle = i%2 ? 'rgba(60,55,45,0.15)' : 'rgba(230,225,210,0.14)'; ctx.fillRect(rand(0,w), rand(0,h), rand(2,16), rand(2,8)); }
  ctx.fillStyle = '#a8291e'; ctx.font = `bold 106px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('听雨园', w/2, h/2 - 6);
  ctx.fillStyle = '#3d382e'; ctx.font = `bold 22px ${FONT_SANS}`; ctx.fillText('T I N G Y U   G A R D E N', w/2, h - 40);
});
atlas.add('table_glow', 256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w/2, h/2, 0, w/2, h/2, w/2);
  g.addColorStop(0.0, '#7a4826');
  g.addColorStop(0.22, '#5c361c');
  g.addColorStop(0.40, '#2a180c');
  g.addColorStop(0.62, '#0c0603');
  g.addColorStop(0.82, '#000000');
  g.addColorStop(1.0, '#000000');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
});
atlas.add('door_push', 128, 128, (ctx, w, h) => {
  ctx.fillStyle = '#d62820'; ctx.beginPath(); ctx.arc(w/2, h/2, w/2 - 4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(w/2, h/2, w/2 - 10, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = `bold 66px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('推', w/2, h/2 + 4);
});
atlas.add('sign_2f', 512, 64, (ctx, w, h) => {
  ctx.fillStyle = '#1d4a3a'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#d8b978'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w-8, h-8);
  ctx.fillStyle = '#f7e5b8'; ctx.font = `bold 34px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('2F 咖啡 · 轻食茶歇', w/2, h/2 + 2);
});
atlas.add('ad_boba', 256, 384, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#173f35'); g.addColorStop(0.55, '#276b52'); g.addColorStop(1, '#f2c879');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#f7e2ac'; ctx.lineWidth = 5; ctx.strokeRect(10, 10, w-20, h-20);
  ctx.fillStyle = '#f9e7b5'; ctx.font = `bold 44px ${FONT_KAI}`; ctx.textAlign = 'center';
  ctx.fillText('手作柠檬茶', w/2, 72);
  // cup illustration
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.moveTo(78, 140); ctx.lineTo(178, 140); ctx.lineTo(166, 290); ctx.lineTo(90, 290); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8b94f';
  ctx.beginPath(); ctx.moveTo(84, 178); ctx.lineTo(172, 178); ctx.lineTo(164, 284); ctx.lineTo(92, 284); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2b1b12';
  for (let i = 0; i < 14; i++) { const a = i*2.4, rr = 8 + (i%3)*11; ctx.beginPath(); ctx.arc(128 + Math.cos(a)*rr*2.2, 266 - (i%4)*14, 8, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = '#d9382b'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(134, 178); ctx.lineTo(152, 108); ctx.stroke();
  ctx.fillStyle = '#fff7dc'; ctx.font = `bold 30px ${FONT_SANS}`; ctx.fillText('第二杯半价', w/2, 336);
  ctx.font = `18px ${FONT_SANS}`; ctx.fillText('FRESH LEMON TEA · 24h', w/2, 360);
});

// ----------------------------------------------------------------------------
function curbRun(b, x0, z0, x1, z1, ramps) {
  // runs along straight horizontal or vertical line, curb height 0.15, y from -0.02..0.13 (ramps lower)
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  const step = 0.92;
  const n = Math.max(1, Math.round(len / step));
  const stoneA = C('#8a8f92'), stoneB = C('#767b7f');
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * len, t1 = ((i + 1) / n) * len - 0.012;
    const mx = x0 + ux * (t0 + t1) * 0.5, mz = z0 + uz * (t0 + t1) * 0.5;
    let isRamp = false;
    if (ramps) {
      for (const [r0, r1] of ramps) {
        const mid = Math.abs(dx) > Math.abs(dz) ? mx : mz;
        if (mid > r0 && mid < r1) isRamp = true;
      }
    }
    const h = isRamp ? 0.055 : 0.155;
    const sx = Math.abs(dx) > Math.abs(dz) ? (t1 - t0) : 0.22;
    const sz = Math.abs(dx) > Math.abs(dz) ? 0.22 : (t1 - t0);
    b.box(mx, h * 0.5 - 0.01, mz, sx, h, sz, { col: i % 2 ? stoneA : stoneB, param: 0.42, occ: false });
  }
}

function buildGroundAndCurbs(b, gb, gGround) {
  // Roads (y = 0)
  groundQuad(gGround, -20.5, 1.5, -2.0, 7.5, 0.0, 0);
  groundQuad(gGround, -2.0, 1.5, 4.0, 7.5, 0.0, 8);
  groundQuad(gGround, 4.0, 1.5, 20.5, 7.5, 0.0, 0);
  groundQuad(gGround, -2.0, -20.5, 4.0, 1.5, 0.0, 0);

  // Sidewalks (y = 0.12, zone 1) — strictly non-overlapping
  groundQuad(gGround, -20.5, -0.5, -3.5, 1.5, 0.12, 1);
  groundQuad(gGround, -3.5, -20.5, -2.0, 1.5, 0.12, 1);
  groundQuad(gGround, 4.0, -20.5, 5.5, 1.5, 0.12, 1);
  groundQuad(gGround, 5.5, -0.5, 20.5, 1.5, 0.12, 1);
  groundQuad(gGround, -20.5, 7.5, 20.5, 9.5, 0.12, 1);

  // South plaza (zone 5) and NE under-building slab (y=0.11 < interior floors y=0.13)
  groundQuad(gGround, -20.5, 9.5, 20.5, 20.5, 0.12, 5);
  groundQuad(gGround, 5.5, -20.5, 20.5, -0.5, 0.11, 1);

  // Curbs
  curbRun(b, -20.5, 1.5, -2.0, 1.5, [[-8.4, -6.6]]);
  curbRun(b, 4.0, 1.5, 20.5, 1.5, [[5.8, 7.6]]);
  curbRun(b, -20.5, 7.5, 20.5, 7.5, [[-8.4, -6.6], [5.8, 7.6]]);
  curbRun(b, -2.0, -20.5, -2.0, 1.5, [[-11.4, -9.8], [-1.15, 0.55]]);
  curbRun(b, 4.0, -20.5, 4.0, 1.5, [[-11.4, -9.8], [-1.15, 0.55]]);

  // Tactile warning pavers at curb ramps (small yellow studded tiles)
  for (const [tx, tz, sx, sz] of [[-7.5, 1.28, 1.5, 0.32], [6.7, 1.28, 1.5, 0.32], [-7.5, 7.72, 1.5, 0.32], [6.7, 7.72, 1.5, 0.32]]) {
    b.box(tx, 0.121, tz, sx, 0.004, sz, { col: C('#a88536'), param: 0.4, occ: false });
  }

  // ---- Museum miniature walnut plinth + brass inlays + nameplates + warm tabletop light pool ----
  // Dark polished museum tabletop disc supporting the plinth (no floating look)
  b.cyl(0, -2.04, 0, 0, -1.875, 0, 230, 230, 64, { mode: 0, col: C('#0d131d'), emi: C('#000000'), param: 0.55, occ: false });
  // Soft Gaussian warm gallery light pool on tabletop around the plinth (UVs default to atlas sub-rect!)
  fxBatch.quad([-42, -1.84, -42], [42, -1.84, -42], [42, -1.84, 42], [-42, -1.84, 42], {
    tex: T('table_glow'), mode: 10, param: 0.3, col: C('#ffffff')
  });
  b.box(0, -0.86, 0, 41.6, 1.68, 41.6, { mode: 0, col: C('#4a2d1d'), emi: C('#5a2c14', 0.05), param: 0.62, occ: false });
  b.box(0, -1.78, 0, 42.4, 0.18, 42.4, { mode: 0, col: C('#5c3826'), emi: C('#5a2c14', 0.04), param: 0.6, occ: false });
  // Recessed warm museum LED reveal line along top lip of walnut plinth
  for (const s of [-1, 1]) {
    b.box(0, -0.05, s*20.812, 41.64, 0.026, 0.018, { mode: 5, col: C('#ffc578', 1.25), emi: C('#000000'), param: 0, occ: false });
    b.box(s*20.812, -0.05, 0, 0.018, 0.026, 41.64, { mode: 5, col: C('#ffc578', 1.25), emi: C('#000000'), param: 0, occ: false });
  }
  // brass inlay bands
  const brass = C('#c89a4c');
  for (const yy of [-0.16, -1.56]) {
    const bOpts = { mode: 0, col: brass, emi: C('#b58b44', 0.14), param: 0.3, occ: false };
    b.box(0, yy, 20.805, 41.62, 0.032, 0.012, bOpts);
    b.box(0, yy, -20.805, 41.62, 0.032, 0.012, bOpts);
    b.box(20.805, yy, 0, 0.012, 0.032, 41.62, bOpts);
    b.box(-20.805, yy, 0, 0.012, 0.032, 41.62, bOpts);
  }
  // Brass nameplates on all four faces (correct un-mirrored orientation per face)
  const plaqueFaces = [
    { axis: 'z', sgn: 1 },  // south: right = +X
    { axis: 'z', sgn: -1 }, // north: right = -X
    { axis: 'x', sgn: -1 }, // west: right = +Z
    { axis: 'x', sgn: 1 },  // east: right = -Z
  ];
  for (const pf of plaqueFaces) {
    const hw = 1.72, yt = -0.26, yb = -1.48, yMid = (yt + yb) * 0.5, hBox = (yt - yb) + 0.22;
    if (pf.axis === 'z') {
      const zz = pf.sgn * 20.815, zq = pf.sgn * 20.833;
      b.box(0, yMid, zz, hw*2 + 0.16, hBox, 0.03, { col: C('#7a5828'), emi: C('#b58b44', 0.12), param: 0.25, occ: false });
      const lx = pf.sgn > 0 ? -hw : hw, rx = -lx;
      b.quad([lx, yt, zq], [rx, yt, zq], [rx, yb, zq], [lx, yb, zq], { tex: T('plaque_name'), mode: 2, param: 1.05, col: C('#ffffff') });
    } else {
      const xx = pf.sgn * 20.815, xq = pf.sgn * 20.833;
      b.box(xx, yMid, 0, 0.03, hBox, hw*2 + 0.16, { col: C('#7a5828'), emi: C('#b58b44', 0.12), param: 0.25, occ: false });
      // west (sgn=-1): right = +Z => lx(z start) = -hw ; east (sgn=+1): right = -Z => lx = +hw
      const lz = pf.sgn < 0 ? -hw : hw, rz = -lz;
      b.quad([xq, yt, lz], [xq, yt, rz], [xq, yb, rz], [xq, yb, lz], { tex: T('plaque_name'), mode: 2, param: 1.05, col: C('#ffffff') });
    }
  }
}

// Traffic signal head: local +Z is front lens side
function trafficSignalHead(b, wx, wy, wz, ry, colorState) {
  // colorState: 'red' | 'green' | 'yellow'
  b.pushMat(M4.trs(wx, wy, wz, 0, ry, 0));
  const body = C('#1d2228');
  b.box(0, 0, 0, 0.38, 1.08, 0.24, { col: body, param: 0.35, occ: false });
  b.box(0, 0.56, 0, 0.42, 0.05, 0.28, { col: body, occ: false });
  const ys = [0.33, 0.0, -0.33];
  const hexes = ['#ff2015', '#ffaa12', '#18e87a'];
  for (let i = 0; i < 3; i++) {
    const on = (colorState === 'red' && i === 0) || (colorState === 'yellow' && i === 1) || (colorState === 'green' && i === 2);
    const hc = C(hexes[i]);
    if (on) {
      b.cyl(0, ys[i], 0.1, 0, ys[i], 0.145, 0.118, 0.118, 14, { mode: 5, col: scaleC(hc, 0.5), emi: scaleC(hc, 8.5), param: 0, occ: false });
      b.torus(0, ys[i], 0.14, 0.13, 0.016, 14, 6, { axis: 'z', col: body, occ: false });
    } else {
      b.cyl(0, ys[i], 0.1, 0, ys[i], 0.13, 0.115, 0.115, 12, { col: scaleC(hc, 0.09), param: 0.12, occ: false });
    }
    // visor hood over lens
    b.box(0, ys[i] + 0.135, 0.19, 0.27, 0.028, 0.2, { col: body, param: 0.4, occ: false });
  }
  b.pop();
}

function pedSignal(b, wx, wy, wz, ry, green = true) {
  b.pushMat(M4.trs(wx, wy, wz, 0, ry, 0));
  b.box(0, 0, 0, 0.28, 0.62, 0.2, { col: C('#1d2228'), param: 0.35, occ: false });
  const onC = green ? C('#18e87a') : C('#ff2015');
  const offC = green ? C('#ff2015') : C('#18e87a');
  b.cyl(0, 0.15, 0.09, 0, 0.15, 0.12, 0.082, 0.082, 12, { mode: 5, col: offC, emi: scaleC(offC, green ? 0.08 : 5.5), param: 0, occ: false });
  b.cyl(0, -0.15, 0.09, 0, -0.15, 0.12, 0.082, 0.082, 12, { mode: 5, col: onC, emi: scaleC(onC, green ? 5.5 : 0.08), param: 0, occ: false });
  b.pop();
}

function buildTrafficSignals(b) {
  const poleCol = C('#3a4149');
  // Pole A: west side of branch street, north side of main street (-2.45, 1.1)
  {
    const px = -2.45, pz = 1.1, y0 = 0.12;
    b.cyl(px, y0, pz, px, y0 + 5.5, pz, 0.1, 0.075, 10, { col: poleCol, param: 0.35 });
    b.cyl(px, y0, pz, px, y0 + 0.5, pz, 0.17, 0.14, 10, { col: poleCol });
    // arm along +X over main street approach + arm along +Z for branch
    b.cyl(px, y0 + 5.25, pz, px + 3.3, y0 + 5.25, pz, 0.055, 0.045, 8, { col: poleCol });
    b.cyl(px + 3.2, y0 + 5.25, pz, px + 3.2, y0 + 4.95, pz, 0.02, 0.02, 6, { col: poleCol, occ: false });
    trafficSignalHead(b, px + 3.2, y0 + 4.38, pz, -Math.PI/2, 'red'); // faces -X to eastbound cars
    b.cyl(px, y0 + 5.0, pz, px, y0 + 5.0, pz + 2.3, 0.05, 0.04, 8, { col: poleCol });
    trafficSignalHead(b, px, y0 + 4.1, pz + 2.25, Math.PI, 'red'); // faces -Z to branch traffic
    pedSignal(b, px + 0.18, y0 + 2.25, pz + 0.15, Math.PI/2, true);
  }
  // Pole B: SE corner of intersection (4.45, 7.85) -> bright red visible from SE panorama, reflecting in water
  {
    const px = 4.45, pz = 7.85, y0 = 0.12;
    b.cyl(px, y0, pz, px, y0 + 5.6, pz, 0.1, 0.075, 10, { col: poleCol, param: 0.35 });
    b.cyl(px, y0, pz, px, y0 + 0.5, pz, 0.17, 0.14, 10, { col: poleCol });
    b.cyl(px, y0 + 5.35, pz, px - 3.9, y0 + 5.35, pz, 0.055, 0.045, 8, { col: poleCol });
    trafficSignalHead(b, px - 3.4, y0 + 4.48, pz, Math.PI/2, 'red'); // faces +X (toward SE camera & westbound cars)
    trafficSignalHead(b, px - 1.6, y0 + 4.48, pz, Math.PI/2, 'red');
    pedSignal(b, px - 0.18, y0 + 2.3, pz - 0.12, Math.PI, false);
    addLight(px - 3.4, y0 + 4.2, pz, '#ff2a1a', 1.8, 8.0, 0.65);
  }
  // Pedestrian crossing standalone signal on branch west (crosswalk 4)
  {
    const px = -2.4, pz = -11.55;
    b.cyl(px, 0.12, pz, px, 2.95, pz, 0.055, 0.05, 8, { col: poleCol });
    pedSignal(b, px + 0.1, 2.6, pz, Math.PI/2, true);
  }
}

function streetLamp(b, x, z, baseY, ry, withLight, bannerTex) {
  const m = M4.trs(x, baseY, z, 0, ry, 0);
  b.pushMat(m);
  const metal = C('#333b44');
  b.box(0, 0.18, 0, 0.42, 0.36, 0.42, { col: C('#4d545c'), param: 0.5 });
  b.cyl(0, 0.36, 0, 0, 4.75, 0, 0.105, 0.065, 10, { col: metal, param: 0.35 });
  // curved neck segments toward +Z
  b.cyl(0, 4.75, 0, 0, 5.15, 0.28, 0.06, 0.052, 8, { col: metal, param: 0.35 });
  b.cyl(0, 5.15, 0.28, 0, 5.32, 0.78, 0.052, 0.048, 8, { col: metal, param: 0.35 });
  b.cyl(0, 5.32, 0.78, 0, 5.32, 1.28, 0.048, 0.045, 8, { col: metal, param: 0.35 });
  // Chinese-style square lantern housing at (0, 5.32, 1.25)
  b.box(0, 5.3, 1.25, 0.52, 0.06, 0.52, { col: metal });
  b.cyl(0, 5.55, 1.25, 0, 5.74, 1.25, 0.38, 0.06, 4, { col: C('#252b32'), param: 0.4 });
  b.box(0, 5.42, 1.25, 0.4, 0.26, 0.4, { mode: 5, col: C('#ffe2b0'), emi: C('#ffd18a', 4.6), param: 0, occ: false });
  b.cyl(0, 5.02, 1.25, 0, 5.27, 1.25, 0.07, 0.05, 8, { col: metal, occ: false });
  // double-sided vertical banner lightbox perpendicular to street (normal = local X)
  if (bannerTex) {
    const bt = T(bannerTex);
    b.box(0, 3.3, 0.3, 0.1, 1.24, 0.56, { col: C('#232930'), param: 0.4, occ: false });
    for (const yy of [2.76, 3.84]) b.box(0, yy, 0.17, 0.06, 0.04, 0.38, { col: metal, occ: false });
    for (const side of [1, -1]) {
      const x = side * 0.054;
      if (side > 0) b.quad([x, 3.89, 0.03], [x, 3.89, 0.57], [x, 2.71, 0.57], [x, 2.71, 0.03], { tex: bt, mode: 2, param: 1.15, col: C('#ffffff') });
      else b.quad([x, 3.89, 0.57], [x, 3.89, 0.03], [x, 2.71, 0.03], [x, 2.71, 0.57], { tex: bt, mode: 2, param: 1.15, col: C('#ffffff') });
    }
  }
  b.pop();

  // world pos of lamp head (0, 5.27, 1.25) in local frame
  const wp = M4.xform(m, 0, 5.24, 1.25);
  lightCone(wp[0], wp[1], wp[2], 0.22, 2.05, wp[1] - baseY, C('#ffd38f'), 0.038);
  if (withLight) addLight(wp[0], wp[1] - 0.2, wp[2], '#ffd394', 4.0, 13.0, 0.32);
}

function buildStreetLamps(b) {
  streetLamp(b, -12.6, 0.32, 0.12, 0, true, 'poster_park');
  streetLamp(b, 12.95, 0.38, 0.12, 0, true, 'ad_boba');
  streetLamp(b, 19.4, 0.38, 0.12, 0, false, 'poster_park');
  streetLamp(b, -5.2, 8.85, 0.12, Math.PI, true, 'ad_boba');
  streetLamp(b, 9.6, 8.85, 0.12, Math.PI, true, 'poster_park');
  streetLamp(b, -2.72, -6.2, 0.12, Math.PI/2, true, 'poster_park');
  streetLamp(b, -2.72, -17.2, 0.12, Math.PI/2, false, 'ad_boba');
}

function buildRoadNameSign(b) {
  const px = -2.68, pz = -0.62;
  b.cyl(px, 0.12, pz, px, 3.15, pz, 0.045, 0.04, 8, { col: C('#b8c2cc'), param: 0.3 });
  // 永安路 (blue) parallel to main street (X), normal ±Z
  b.pushMat(M4.trs(px, 2.92, pz, 0, 0, 0));
  b.box(0, 0, 0, 1.2, 0.25, 0.035, { col: C('#d8dee4'), param: 0.3, occ: false });
  b.quad([-0.58, 0.11, 0.019], [0.58, 0.11, 0.019], [0.58, -0.11, 0.019], [-0.58, -0.11, 0.019], { tex: T('road_yongan'), mode: 2, param: 0.72, col: C('#ffffff') });
  b.quad([0.58, 0.11, -0.019], [-0.58, 0.11, -0.019], [-0.58, -0.11, -0.019], [0.58, -0.11, -0.019], { tex: T('road_yongan'), mode: 2, param: 0.72, col: C('#ffffff') });
  b.pop();
  // 听雨街 (green) parallel to branch street (Z), normal ±X
  b.pushMat(M4.trs(px, 2.56, pz, 0, Math.PI/2, 0));
  b.box(0, 0, 0, 1.2, 0.25, 0.035, { col: C('#d8dee4'), param: 0.3, occ: false });
  b.quad([-0.58, 0.11, 0.019], [0.58, 0.11, 0.019], [0.58, -0.11, 0.019], [-0.58, -0.11, 0.019], { tex: T('road_tingyu'), mode: 2, param: 0.72, col: C('#ffffff') });
  b.quad([0.58, 0.11, -0.019], [-0.58, 0.11, -0.019], [-0.58, -0.11, -0.019], [0.58, -0.11, -0.019], { tex: T('road_tingyu'), mode: 2, param: 0.72, col: C('#ffffff') });
  b.pop();
}

function buildBusStop(b, gb) {
  // Located on west north-sidewalk x in [-18.8, -14.6], back z=-0.15, facing road +Z
  const cx = -16.7, cz = 0.32, y0 = 0.12;
  const steel = C('#c2cad2'), dark = C('#3d454e');
  for (const sx of [-2.0, 0, 2.0]) {
    for (const sz of [-0.48, 0.48]) {
      if (sx === 0 && sz > 0) continue; // front middle post omitted for open feel? keep 3 back + 2 front corners
      b.box(cx + sx, y0 + 1.38, cz + sz, 0.075, 2.76, 0.075, { col: dark, param: 0.3, occ: false });
    }
  }
  // roof frame + glass canopy
  b.box(cx, y0 + 2.78, cz - 0.52, 4.45, 0.09, 0.08, { col: steel, param: 0.3 });
  b.box(cx, y0 + 2.9, cz + 0.62, 4.45, 0.09, 0.08, { col: steel, param: 0.3 });
  for (const sx of [-2.2, -1.1, 0, 1.1, 2.2]) {
    b.box(cx + sx, y0 + 2.84, cz + 0.05, 0.06, 0.07, 1.2, { col: steel, param: 0.3, rx: 0.1, occ: false });
  }
  for (const [xa, xb] of [[-2.17, -0.03], [0.03, 2.17]]) {
    gb.quad([cx + xa, y0 + 2.93, cz - 0.52], [cx + xb, y0 + 2.93, cz - 0.52], [cx + xb, y0 + 2.81, cz + 0.62], [cx + xa, y0 + 2.81, cz + 0.62], { group: true, mode: 4, param: 0.09, col: C('#cfe8f0') });
  }
  // back glass panels
  for (const [xa, xb] of [[-1.95, -0.05], [0.05, 1.95]]) {
    gb.quad([cx + xa, y0 + 2.72, cz - 0.46], [cx + xb, y0 + 2.72, cz - 0.46], [cx + xb, y0 + 0.35, cz - 0.46], [cx + xa, y0 + 0.35, cz - 0.46], { group: true, mode: 4, param: 0.1, col: C('#d5ecf4') });
  }
  // warm-cool LED strips under roof
  b.box(cx, y0 + 2.72, cz + 0.42, 4.1, 0.025, 0.05, { mode: 5, col: C('#f2f7ff'), emi: C('#e6f1ff', 4.8), param: 0, occ: false });
  b.box(cx, y0 + 2.72, cz - 0.4, 4.1, 0.025, 0.05, { mode: 5, col: C('#f2f7ff'), emi: C('#e6f1ff', 4.2), param: 0, occ: false });
  // bench facing road
  b.box(cx + 0.1, y0 + 0.44, cz - 0.22, 3.2, 0.05, 0.38, { col: C('#8a5a38'), param: 0.35 });
  for (const bx of [-1.3, 0.1, 1.5]) b.box(cx + bx, y0 + 0.21, cz - 0.22, 0.06, 0.42, 0.34, { col: dark });
  // illuminated ad lightbox at west end (faces ±X)
  const ax = cx - 1.88, az = cz + 0.02;
  b.box(ax, y0 + 1.14, az, 0.22, 2.04, 1.06, { col: C('#dfe6ec'), param: 0.25 });
  b.quad([ax + 0.112, y0 + 2.09, az - 0.48], [ax + 0.112, y0 + 2.09, az + 0.48], [ax + 0.112, y0 + 0.19, az + 0.48], [ax + 0.112, y0 + 0.19, az - 0.48], { tex: T('ad_boba'), mode: 2, param: 1.55, col: C('#ffffff') });
  b.quad([ax - 0.112, y0 + 2.09, az + 0.48], [ax - 0.112, y0 + 2.09, az - 0.48], [ax - 0.112, y0 + 0.19, az - 0.48], [ax - 0.112, y0 + 0.19, az + 0.48], { tex: T('ad_boba'), mode: 2, param: 1.55, col: C('#ffffff') });
  // route plate on east post
  b.box(cx + 2.0, y0 + 2.2, cz - 0.38, 0.86, 0.18, 0.03, { mode: 2, param: 0.85, tex: T('road_yongan'), col: C('#ffffff'), occ: false });
  addLight(cx, y0 + 2.55, cz + 0.1, '#e4f0ff', 3.0, 9.0, 0.25);
  lightCone(cx - 1.0, y0 + 2.7, cz + 0.2, 0.3, 1.7, 2.6, C('#dbeaff'), 0.022);
  lightCone(cx + 1.1, y0 + 2.7, cz + 0.2, 0.3, 1.7, 2.6, C('#dbeaff'), 0.022);
}

function bicycle(b, x, y, z, ry, frameHex) {
  b.pushMat(M4.trs(x, y, z, 0, ry, 0));
  const fc = C(frameHex), tire = C('#181a1c'), chrome = C('#b8c0c8');
  const R = 0.32;
  for (const wz of [-0.52, 0.52]) {
    b.torus(0, R, wz, R, 0.022, 20, 6, { axis: 'x', col: tire, param: 0.7, occ: false });
    b.torus(0, R, wz, R - 0.03, 0.009, 20, 5, { axis: 'x', col: chrome, param: 0.25, occ: false });
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI;
      b.cyl(0, R - Math.sin(a)*(R-0.03), wz - Math.cos(a)*(R-0.03), 0, R + Math.sin(a)*(R-0.03), wz + Math.cos(a)*(R-0.03), 0.004, 0.004, 3, { col: chrome, occ: false });
    }
  }
  const bb = [0, 0.31, -0.06], seatT = [0, 0.83, -0.18], headT = [0, 0.86, 0.36], headB = [0, 0.62, 0.31];
  const tube = (p, q, r) => b.cyl(p[0], p[1], p[2], q[0], q[1], q[2], r, r, 6, { col: fc, param: 0.3, occ: false });
  tube(bb, seatT, 0.018); tube(bb, headB, 0.02); tube(seatT, headT, 0.018);
  tube(headB, headT, 0.02);
  for (const sx of [-0.05, 0.05]) {
    b.cyl(sx, bb[1], bb[2], sx, R, -0.52, 0.012, 0.012, 5, { col: fc, occ: false });
    b.cyl(sx, headB[1], headB[2], sx, R, 0.52, 0.013, 0.013, 5, { col: fc, occ: false });
  }
  // seat & handlebars
  b.cyl(0, 0.83, -0.18, 0, 0.92, -0.2, 0.012, 0.012, 6, { col: chrome, occ: false });
  b.box(0, 0.94, -0.21, 0.14, 0.045, 0.24, { col: C('#241a14'), param: 0.5, occ: false });
  b.cyl(0, 0.86, 0.36, 0, 1.0, 0.35, 0.012, 0.012, 6, { col: chrome, occ: false });
  b.cyl(-0.28, 1.0, 0.35, 0.28, 1.0, 0.35, 0.013, 0.013, 6, { col: chrome, occ: false });
  for (const sx of [-0.26, 0.26]) b.cyl(sx - 0.04, 1.0, 0.35, sx + 0.04, 1.0, 0.35, 0.019, 0.019, 6, { col: C('#1d1d1f'), occ: false });
  // front wire basket
  b.box(0, 0.93, 0.52, 0.3, 0.22, 0.24, { col: C('#6e747a'), param: 0.4, occ: false });
  b.box(0, 1.045, 0.52, 0.27, 0.012, 0.21, { col: C('#222629'), occ: false });
  // kickstand
  b.cyl(0.04, 0.3, -0.08, 0.16, 0.0, -0.14, 0.008, 0.008, 5, { col: chrome, occ: false });
  b.pop();
}

function buildVehiclesAndBikes(b) {
  // Vintage sedan parked on main street south lane facing east (+X)
  car(b, -13.4, 0, 6.05, Math.PI/2, '#5b2d30', { lights: true });
  // Cream sedan driving/parked on branch street heading south (+Z), headlight reflections lead into scene
  car(b, 2.72, 0, -15.6, 0, '#cfc4ab', { lights: true });
  // Two bicycles by convenience west window
  bicycle(b, 4.42, 0.12, -4.48, 0.12, '#3c6e58');
  bicycle(b, 4.45, 0.12, -3.62, -0.09, '#8e3230');
}

// Street small props
function hydrant(b, x, y, z) {
  const red = C('#c8231c'), sil = C('#b8c0c6');
  b.cyl(x, y, z, x, y + 0.08, z, 0.16, 0.15, 10, { col: red });
  b.cyl(x, y + 0.08, z, x, y + 0.54, z, 0.115, 0.105, 10, { col: red });
  b.sphere(x, y + 0.56, z, 0.112, 0.09, 0.112, 10, 6, { col: red });
  b.cyl(x, y + 0.62, z, x, y + 0.69, z, 0.03, 0.03, 6, { col: sil, occ: false });
  for (const s of [-1, 1]) b.cyl(x + s*0.09, y + 0.38, z, x + s*0.17, y + 0.38, z, 0.048, 0.048, 8, { col: sil, occ: false });
  b.cyl(x, y + 0.38, z, x, y + 0.38, z + 0.17, 0.055, 0.055, 8, { col: sil, occ: false });
}

function trashBinPair(b, x, y, z, ry) {
  b.pushMat(M4.trs(x, y, z, 0, ry, 0));
  for (const [dx, hc, lidC] of [[-0.24, '#2b4d3a', '#3f8c5e'], [0.24, '#263a4d', '#3d78b5']]) {
    b.box(dx, 0.42, 0, 0.42, 0.84, 0.4, { col: C(hc), param: 0.5 });
    b.box(dx, 0.86, 0, 0.45, 0.07, 0.43, { col: C(lidC), param: 0.4 });
    b.box(dx, 0.7, 0.202, 0.26, 0.12, 0.01, { col: C('#0f1418'), occ: false });
    b.box(dx, 0.97, 0, 0.22, 0.16, 0.02, { col: C('#e8ecef'), occ: false });
  }
  b.pop();
}

function bollard(b, x, y, z) {
  b.cyl(x, y, z, x, y + 0.74, z, 0.06, 0.052, 10, { col: C('#9aa4ae'), param: 0.2 });
  b.sphere(x, y + 0.74, z, 0.054, 0.04, 0.054, 10, 5, { col: C('#b8c2cc'), param: 0.2 });
  b.cyl(x, y + 0.55, z, x, y + 0.62, z, 0.062, 0.062, 10, { mode: 5, col: C('#e8d060'), emi: C('#d8b840', 0.6), param: 0, occ: false });
}

function parkBench(b, x, y, z, ry) {
  b.pushMat(M4.trs(x, y, z, 0, ry, 0));
  const wood = C('#6b452c'), iron = C('#25292e');
  for (let k = 0; k < 4; k++) b.box(0, 0.43, -0.18 + k*0.12, 1.65, 0.04, 0.09, { col: wood, param: 0.35, occ: false });
  for (let k = 0; k < 3; k++) b.box(0, 0.56 + k*0.12, -0.24, 1.65, 0.085, 0.04, { col: wood, param: 0.35, occ: false });
  for (const sx of [-0.7, 0.7]) {
    b.box(sx, 0.21, 0, 0.07, 0.42, 0.44, { col: iron });
    b.box(sx, 0.62, -0.25, 0.06, 0.5, 0.05, { col: iron, rx: -0.15 });
    b.box(sx, 0.63, 0.02, 0.06, 0.05, 0.46, { col: iron });
  }
  b.pop();
}

// ----------------------------------------------------------------------------
// S-BLOCK (foreground south of main street): night market canopies, kiosk, pocket park
// ----------------------------------------------------------------------------
function plasticStool(b, x, y, z, hex, ry = 0) {
  b.pushMat(M4.trs(x, y, z, 0, ry, 0));
  b.box(0, 0.41, 0, 0.3, 0.05, 0.3, { col: C(hex), param: 0.38, occ: false });
  b.box(0, 0.2, 0, 0.23, 0.39, 0.23, { col: C(hex), param: 0.45, occ: false, skipTop: true });
  b.pop();
}

function marketTable(b, x, y, z, seed) {
  const r = 0.56;
  b.cyl(x, y + 0.76, z, x, y + 0.8, z, r, r, 20, { col: C('#d8d4c8'), param: 0.28 });
  b.cyl(x, y, z, x, y + 0.76, z, 0.035, 0.03, 8, { col: C('#8a929a'), occ: false });
  b.cyl(x, y + 0.06, z, x, y + 0.1, z, 0.26, 0.26, 10, { col: C('#6e767e'), occ: false });
  // dishes, bowls, beer bottles, chopsticks, tissue box, small tray
  for (let i = 0; i < 4; i++) {
    const a = seed + i * (TAU / 4), px = x + Math.cos(a)*0.33, pz = z + Math.sin(a)*0.33;
    b.cyl(px, y + 0.8, pz, px, y + 0.835, pz, 0.095, 0.11, 10, { col: C('#f2efe6'), param: 0.2, occ: false });
    b.sphere(px, y + 0.845, pz, 0.07, 0.025, 0.07, 8, 4, { col: C(i % 2 ? '#c87a32' : '#5c8c38'), occ: false });
    b.box(px + 0.1, y + 0.805, pz + 0.03, 0.2, 0.01, 0.012, { col: C('#d8b078'), ry: a, occ: false });
  }
  // central shared dishes + skewers
  b.cyl(x - 0.06, y + 0.8, z + 0.04, x - 0.06, y + 0.84, z + 0.04, 0.14, 0.15, 12, { col: C('#e8e4d8'), occ: false });
  for (let k = 0; k < 6; k++) b.box(x - 0.14 + k*0.028, y + 0.845, z + 0.04, 0.016, 0.012, 0.18, { col: C('#a45828'), occ: false });
  // green beer bottles
  for (let k = 0; k < 3; k++) {
    const bx = x + 0.16 - k*0.11, bz = z - 0.2 + (k%2)*0.05;
    b.cyl(bx, y + 0.8, bz, bx, y + 0.98, bz, 0.032, 0.032, 8, { col: C('#2b6e34'), param: 0.15, occ: false });
    b.cyl(bx, y + 0.98, bz, bx, y + 1.08, bz, 0.018, 0.012, 8, { col: C('#2b6e34'), param: 0.15, occ: false });
  }
  b.box(x + 0.02, y + 0.855, z - 0.02, 0.15, 0.1, 0.1, { col: C('#c83a2c'), occ: false });
}

function stringLights(x0, y0, z0, x1, y1, z1, n, sag = 0.35) {
  let prev = [x0, y0, z0];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const p = [lerp(x0, x1, t), lerp(y0, y1, t) - Math.sin(Math.PI * t) * sag, lerp(z0, z1, t)];
    mainBatch.cyl(prev[0], prev[1], prev[2], p[0], p[1], p[2], 0.006, 0.006, 3, { col: C('#1c1c1c'), occ: false });
    if (i < n) {
      mainBatch.sphere(p[0], p[1] - 0.045, p[2], 0.032, 0.04, 0.032, 6, 5, { mode: 5, col: C('#ffe0a8'), emi: C('#ffbe58', 4.2), param: 0, occ: false });
    }
    prev = p;
  }
}

function marketCanopy(b, cx, cz, w, d, y0, colHex, index) {
  const h = 3.15, slopeH = 0.42;
  const tarp = C(colHex), tarpDark = scaleC(tarp, 0.72);
  const frame = C('#b8c2cc');
  const x0 = cx - w/2, x1 = cx + w/2, z0 = cz - d/2, z1 = cz + d/2;
  // 4 corner posts + mid posts
  for (const px of [x0, cx, x1]) {
    for (const pz of [z0, z1]) {
      b.cyl(px, y0, pz, px, y0 + h, pz, 0.032, 0.03, 8, { col: frame, param: 0.3, occ: false });
    }
  }
  // roof ribs (arched along Z)
  for (const px of [x0, cx - w/6, cx + w/6, x1]) {
    const segs = 6;
    for (let s = 0; s < segs; s++) {
      const t0 = s/segs, t1 = (s+1)/segs;
      const zz0 = lerp(z0, z1, t0), zz1 = lerp(z0, z1, t1);
      const yy0 = y0 + h + Math.sin(t0*Math.PI)*slopeH, yy1 = y0 + h + Math.sin(t1*Math.PI)*slopeH;
      b.cyl(px, yy0, zz0, px, yy1, zz1, 0.02, 0.02, 5, { col: frame, occ: false });
    }
  }
  // curved tarp roof surface (two-sided via mode 7? mode 6 foliage color solid is two-sided! use mode 6 param 0.55 for cloth-like two-sided)
  b.surface(10, 12, (u, v) => {
    const px = lerp(x0 - 0.12, x1 + 0.12, u);
    const pz = lerp(z0 - 0.18, z1 + 0.18, v);
    const vv = clamp((pz - z0) / (z1 - z0), 0, 1);
    const sag = Math.sin(vv*Math.PI)*slopeH - Math.sin(u*Math.PI)*0.06;
    const overhangDrop = (v < 0.03 || v > 0.97) ? -0.06 : 0;
    return [px, y0 + h + sag + overhangDrop + 0.02, pz];
  }, { col: tarp, mode: 6, param: 0.55, flipNormal: true });
  // valance skirts with warm trim (front & back eaves)
  for (const [zz, sgn] of [[z0 - 0.14, -1], [z1 + 0.14, 1]]) {
    b.box(cx, y0 + h - 0.13, zz, w + 0.24, 0.26, 0.025, { col: tarpDark, param: 0.5, occ: false });
    b.box(cx, y0 + h - 0.265, zz, w + 0.24, 0.028, 0.028, { mode: 5, col: C('#ffdf9e'), emi: C('#ffc25c', 2.2), param: 0, occ: false });
    void sgn;
  }
  // hanging bare bulbs inside canopy
  for (const px of [cx - w*0.25, cx + w*0.25]) {
    for (const pz of [cz - 1.2, cz + 1.2]) {
      b.cyl(px, y0 + h, pz, px, y0 + h - 0.32, pz, 0.006, 0.006, 4, { col: C('#222'), occ: false });
      b.sphere(px, y0 + h - 0.37, pz, 0.05, 0.062, 0.05, 8, 6, { mode: 5, col: C('#ffe4b0'), emi: C('#ffc464', 4.8), param: 0, occ: false });
    }
  }
  void index;
}

function buildNightMarket(b) {
  const y0 = 0.12;
  const spots = [[-13.8, 15.5, '#d8cdb4'], [-10.2, 15.5, '#bcc89e'], [-6.6, 15.5, '#d49a76']];
  spots.forEach(([cx, cz, hex], i) => {
    marketCanopy(b, cx, cz, 3.1, 4.4, y0, hex, i);
    // two tables per canopy
    for (const dz of [-1.05, 1.05]) {
      const tx = cx + (dz > 0 ? 0.12 : -0.12), tz = cz + dz;
      marketTable(b, tx, y0, tz, i + dz);
      for (let s = 0; s < 5; s++) {
        const a = s * TAU / 5 + i*0.6 + dz;
        plasticStool(b, tx + Math.cos(a)*0.86, y0, tz + Math.sin(a)*0.86, s % 2 ? '#d42c22' : '#2468c8', a);
      }
    }
    // stack of spare stools + beer crates beside canopy posts
    for (let s = 0; s < 7; s++) b.box(cx - 1.32, y0 + 0.03 + s*0.065, cz + 1.85, 0.29, 0.06, 0.29, { col: C(s%2 ? '#d42c22' : '#c82820'), ry: s*0.15, occ: false });
    for (let c = 0; c < 3; c++) {
      const bx = cx + 1.32, bz = cz - 1.85, by = y0 + 0.12 + c*0.24;
      b.box(bx, by, bz, 0.46, 0.23, 0.34, { col: C(c%2 ? '#2c6e3c' : '#b82820'), param: 0.45, occ: false });
      for (let k = 0; k < 6; k++) {
        const ox = (k%3 - 1)*0.13, oz = (Math.floor(k/3) - 0.5)*0.14;
        b.cyl(bx + ox, by + 0.1, bz + oz, bx + ox, by + 0.2, bz + oz, 0.025, 0.016, 6, { col: C('#2b6e34'), param: 0.2, occ: false });
      }
    }
  });
  // Festoon string lights zig-zagging above canopies & along front
  for (let i = 0; i < 2; i++) {
    stringLights(spots[i][0] + 1.5, 3.38, 13.35, spots[i+1][0] - 1.5, 3.38, 13.35, 12, 0.28);
    stringLights(spots[i][0] + 1.5, 3.38, 17.65, spots[i+1][0] - 1.5, 3.38, 17.65, 12, 0.28);
  }
  stringLights(-15.2, 3.45, 13.2, -5.0, 3.45, 13.2, 30, 0.4);
  // Main entrance lightbox sign 老城夜排档 facing +Z (toward panorama) and -Z (toward street)
  b.box(-10.2, 3.86, 17.82, 2.75, 0.78, 0.18, { col: C('#241814'), param: 0.4 });
  for (const s of [1, -1]) {
    const zz = 17.82 + s*0.092;
    if (s > 0) b.quad([-11.5, 4.21, zz], [-8.9, 4.21, zz], [-8.9, 3.51, zz], [-11.5, 3.51, zz], { tex: T('sign_paidang'), mode: 2, param: 1.9, col: C('#ffffff') });
    else b.quad([-8.9, 4.21, zz], [-11.5, 4.21, zz], [-11.5, 3.51, zz], [-8.9, 3.51, zz], { tex: T('sign_paidang'), mode: 2, param: 1.9, col: C('#ffffff') });
  }
  for (const sx of [-11.5, -8.9]) b.cyl(sx, 0.12, 17.78, sx, 4.28, 17.78, 0.035, 0.035, 8, { col: C('#6e747c'), occ: false });

  // red lanterns at corners of night market posts
  for (const [lx, lz] of [[-15.15, 13.4], [-5.25, 13.4], [-15.15, 17.6], [-5.25, 17.6]]) {
    b.cyl(lx, 3.15, lz, lx, 3.42, lz, 0.02, 0.02, 6, { col: C('#3a2a1e'), occ: false });
    hangingLantern(b, lx, 2.78, lz, 0.2, 0.32, lx, 3.2, lz, false, 1.5);
  }

  addLight(-10.2, 2.75, 15.5, '#ffbc62', 4.2, 12.5, 0.28);
  addLight(-10.2, 3.4, 18.4, '#ff9d42', 2.0, 8.0, 0.45);
}

function buildNewsKiosk(b, gb, flowerBucketFn) {
  // Center (3.2, 15.6), deep green iron news & flower kiosk
  const cx = 3.2, cz = 15.6, y0 = 0.12;
  const green = C('#1f4b3a'), greenD = C('#153529'), trim = C('#c9a35c');
  const w = 2.5, d = 2.2, H = 2.25;
  b.box(cx, y0 + 0.07, cz, w + 0.24, 0.14, d + 0.24, { col: C('#5f6668'), param: 0.4 });
  // corner posts & lower panels
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(cx + sx*(w/2 - 0.05), y0 + H/2, cz + sz*(d/2 - 0.05), 0.1, H, 0.1, { col: green, param: 0.4 });
  }
  // lower solid panels on all 4 sides (height 0.72)
  b.box(cx, y0 + 0.43, cz, w - 0.06, 0.72, d - 0.06, { col: green, param: 0.45, skipTop: false });
  // interior lit ceiling & warm cream interior backing walls behind magazine racks
  b.box(cx, y0 + H - 0.06, cz, w - 0.12, 0.06, d - 0.12, { mode: 5, col: C('#ffe8bc'), emi: C('#ffd88e', 1.6), param: 0, occ: false });
  b.box(cx, y0 + 1.58, cz - d/2 + 0.025, w - 0.14, 1.36, 0.04, { col: C('#f2e4c8'), mode: 0, param: 0.6, emi: C('#ffd88e', 0.14), occ: false });
  for (const side of [-1, 1]) {
    b.box(cx + side*(w/2 - 0.035), y0 + 1.58, cz, 0.04, 1.36, d - 0.14, { col: C('#efe2c6'), param: 0.5, occ: false });
  }
  // Magazine walls on north & west & east inside: rows of colorful magazines
  const magCols = ['#e8483f', '#3b82d6', '#f5c431', '#36a86b', '#e86ca4', '#f08a2b', '#7d5bd6', '#f4f0e6', '#27b5c8'];
  // North wall interior (facing +Z): place mags at z = cz - d/2 + 0.08 facing +Z
  for (let row = 0; row < 4; row++) {
    const my = y0 + 1.02 + row*0.3;
    b.box(cx, my - 0.13, cz - d/2 + 0.09, w - 0.2, 0.03, 0.14, { col: greenD, occ: false });
    for (let col = 0; col < 8; col++) {
      const mx = cx - 0.98 + col*0.28;
      b.box(mx, my, cz - d/2 + 0.1, 0.22, 0.27, 0.025, { col: C(magCols[(row*3 + col) % magCols.length]), param: 0.35, rx: -0.12, occ: false });
      b.box(mx, my + 0.095, cz - d/2 + 0.118, 0.19, 0.035, 0.006, { col: C('#fff8e8'), rx: -0.12, occ: false });
    }
  }
  // East & West side interior magazine racks (for pedestrians / side views)
  for (const side of [-1, 1]) {
    const mx = cx + side*(w/2 - 0.1);
    for (let row = 0; row < 4; row++) {
      const my = y0 + 1.02 + row*0.3;
      b.box(mx - side*0.03, my - 0.13, cz, 0.12, 0.03, d - 0.24, { col: greenD, occ: false });
      for (let col = 0; col < 6; col++) {
        const mz = cz - 0.8 + col*0.32;
        b.box(mx - side*0.035, my, mz, 0.025, 0.26, 0.25, { col: C(magCols[(row + col*2 + (side>0?3:0)) % magCols.length]), param: 0.35, occ: false });
      }
    }
    // exterior side glass above counter height? Keep open viewing window framed with wood
    b.box(mx + side*0.02, y0 + 2.18, cz, 0.08, 0.08, d - 0.16, { col: greenD, occ: false });
  }
  // Counter ledges around south & east/west openings + newspaper stacks & candy jars on south counter
  b.box(cx, y0 + 0.95, cz + d/2 + 0.06, w + 0.12, 0.05, 0.32, { col: C('#8a5a36'), param: 0.3 });
  for (let k = 0; k < 4; k++) {
    const sx = cx - 0.88 + k*0.46;
    for (let s = 0; s < 5; s++) b.box(sx, y0 + 0.995 + s*0.028, cz + d/2 + 0.08, 0.36, 0.026, 0.26, { col: C(s%2 ? '#e4e0d4' : '#cfcabc'), ry: (s%3 - 1)*0.05, occ: false });
  }
  // candy jars & gumball machine on counter
  for (const [jx, jc] of [[0.75, '#e83848'], [1.0, '#ffb92e']]) {
    b.cyl(cx + jx, y0 + 0.98, cz + d/2 + 0.1, cx + jx, y0 + 1.2, cz + d/2 + 0.1, 0.075, 0.075, 10, { col: C(jc), param: 0.2, occ: false });
    b.cyl(cx + jx, y0 + 1.2, cz + d/2 + 0.1, cx + jx, y0 + 1.24, cz + d/2 + 0.1, 0.08, 0.06, 10, { col: C('#d8dee4'), occ: false });
  }

  // Fascia & hipped pyramidal roof + brass finial
  b.box(cx, y0 + H + 0.04, cz, w + 0.3, 0.16, d + 0.3, { col: greenD, param: 0.4 });
  // rotated 4-sided pyramid roof (vertices along diagonals after 45° Y rotation):
  b.pushMat(M4.trs(cx, y0 + H + 0.12, cz, 0, Math.PI/4, 0));
  b.cyl(0, 0, 0, 0, 0.68, 0, (w + 0.42)*Math.SQRT1_2, 0.04, 4, { col: C('#285a47'), param: 0.32 });
  b.pop();
  b.sphere(cx, y0 + H + 0.86, cz, 0.07, 0.09, 0.07, 10, 6, { col: trim, param: 0.25, occ: false });

  // sign_kiosk lightbox on south eave + north eave
  for (const s of [1, -1]) {
    const zz = cz + s*(d/2 + 0.22);
    b.box(cx, y0 + H - 0.18, zz, 2.28, 0.52, 0.14, { col: C('#f4ecd4'), param: 0.3 });
    const faceZ = zz + s*0.073;
    if (s > 0) b.quad([cx - 1.08, y0 + H + 0.04, faceZ], [cx + 1.08, y0 + H + 0.04, faceZ], [cx + 1.08, y0 + H - 0.4, faceZ], [cx - 1.08, y0 + H - 0.4, faceZ], { tex: T('sign_kiosk'), mode: 2, param: 1.35, col: C('#ffffff') });
    else b.quad([cx + 1.08, y0 + H + 0.04, faceZ], [cx - 1.08, y0 + H + 0.04, faceZ], [cx - 1.08, y0 + H - 0.4, faceZ], [cx + 1.08, y0 + H - 0.4, faceZ], { tex: T('sign_kiosk'), mode: 2, param: 1.35, col: C('#ffffff') });
  }
  // Flower buckets outside kiosk corners & small flower stand
  const fCols = [C('#f2588a'), C('#ffd23e'), C('#f26b3a'), C('#c96be8'), C('#ffffff'), C('#e8342e')];
  for (let i = 0; i < 5; i++) {
    flowerBucketFn(b, cx - 1.55, y0, cz - 0.85 + i*0.48, fCols[i % fCols.length], 1.05, 0.14);
  }
  for (let i = 0; i < 3; i++) {
    flowerBucketFn(b, cx - 0.75 + i*0.65, y0, cz + d/2 + 0.55, fCols[(i + 2) % fCols.length], 1.1, 0.15);
  }
  // glass door/window strip along east side opening for sheen
  gb.quad([cx + w/2 + 0.01, y0 + 2.15, cz - d/2 + 0.12], [cx + w/2 + 0.01, y0 + 2.15, cz + d/2 - 0.12], [cx + w/2 + 0.01, y0 + 0.96, cz + d/2 - 0.12], [cx + w/2 + 0.01, y0 + 0.96, cz - d/2 + 0.12], { group: true, mode: 4, param: 0.07, col: C('#e8f4ee') });

  addLight(cx, y0 + 1.95, cz, '#ffdc96', 3.2, 8.5, 0.35);
  addLight(cx, y0 + 1.8, cz + d/2 + 0.8, '#ffc870', 1.6, 6.5, 0.6);
}

function buildPocketPark(b) {
  const y0 = 0.12;
  // wet lawn rectangle zone 4 (stone SDF paths don't apply here, pure moss/grass + puddles)
  groundQuad(groundBatch, 9.3, 11.3, 19.3, 20.1, 0.135, 4);
  // stone border curbs around lawn
  b.box(14.3, y0 + 0.08, 11.28, 10.1, 0.16, 0.16, { col: C('#7d8486'), param: 0.45 });
  b.box(9.28, y0 + 0.08, 15.7, 0.16, 0.16, 8.9, { col: C('#7d8486'), param: 0.45 });
  b.box(19.32, y0 + 0.08, 15.7, 0.16, 0.16, 8.9, { col: C('#7d8486'), param: 0.45 });
  b.box(14.3, y0 + 0.08, 20.12, 10.1, 0.16, 0.16, { col: C('#7d8486'), param: 0.45 });

  // trees: big camphor + red maple + smaller camphor
  camphorTree(b, 14.3, y0 + 0.02, 15.8, 1.22);
  camphorTree(b, 17.4, y0 + 0.02, 18.0, 0.86);
  redMaple(b, 11.5, y0 + 0.02, 12.9, 0.88);

  // circular wooden bench around big camphor tree
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    const bx = 14.3 + Math.cos(a)*1.08, bz = 15.8 + Math.sin(a)*1.08;
    b.box(bx, y0 + 0.42, bz, 0.56, 0.05, 0.34, { col: C('#7a5134'), param: 0.35, ry: -a + Math.PI/2, occ: false });
    if (k % 2 === 0) b.box(bx, y0 + 0.2, bz, 0.06, 0.4, 0.28, { col: C('#2b2f34'), ry: -a + Math.PI/2 });
  }

  // taihu accent rock & shrubs
  taihuRock(b, 11.3, y0 + 0.02, 17.3, 0.58, 0.78, 0.46, 17);
  shrubBall(b, 10.3, y0 + 0.02, 18.2, 0.42, C('#d43a6a'));
  shrubBall(b, 12.2, y0 + 0.02, 18.6, 0.38);
  shrubBall(b, 18.5, y0 + 0.02, 13.0, 0.45);
  shrubBall(b, 16.1, y0 + 0.02, 12.0, 0.36, C('#e06890'));

  parkBench(b, 11.8, y0, 14.4, -Math.PI/2 + 0.2);
  parkBench(b, 16.6, y0, 12.6, Math.PI);

  // mushroom lawn lamps (warm glowing frosted caps)
  const lampPos = [[9.8, 11.8], [12.6, 11.9], [15.8, 11.9], [18.6, 11.8], [9.8, 15.4], [9.8, 19.4], [13.0, 19.5], [16.4, 19.5], [18.7, 16.4]];
  for (const [lx, lz] of lampPos) {
    b.cyl(lx, y0, lz, lx, y0 + 0.46, lz, 0.045, 0.04, 8, { col: C('#2e353b'), occ: false });
    b.sphere(lx, y0 + 0.48, lz, 0.095, 0.075, 0.095, 10, 6, { mode: 5, col: C('#ffe4b4'), emi: C('#ffcf78', 3.2), param: 0, occ: false });
    b.cyl(lx, y0 + 0.54, lz, lx, y0 + 0.6, lz, 0.13, 0.05, 10, { col: C('#343c42'), param: 0.4, occ: false });
  }
  addLight(12.2, y0 + 0.8, 13.2, '#ffd07a', 1.4, 7.0, 0.7);
}

function buildSBlock(b, gb) {
  buildNightMarket(b);
  buildNewsKiosk(b, gb, flowerBucket);
  buildPocketPark(b);

  // Street trees (small camphors) along south sidewalk tree pits
  for (const tx of [-18.2, -8.9, 4.4, 18.6]) {
    camphorTree(b, tx, 0.12, 8.92, 0.76);
  }
}

function buildStreetFurniture(b) {
  hydrant(b, -11.6, 0.12, 0.36);
  hydrant(b, 11.8, 0.12, 8.92);
  trashBinPair(b, -10.4, 0.12, 0.35, 0);
  trashBinPair(b, -7.1, 0.12, 8.92, Math.PI);
  trashBinPair(b, 15.6, 0.12, 0.35, 0);
  for (let i = 0; i < 5; i++) bollard(b, 8.2 + i*0.68, 0.12, 7.72);
  for (const bz of [-1.85, -2.45, -3.05]) bollard(b, 4.2, 0.12, bz);

  // Utility box on branch west sidewalk (south of crosswalk 4, north of stele)
  b.box(-2.85, 0.12 + 0.55, -12.25, 0.58, 1.1, 0.85, { col: C('#67766c'), param: 0.45 });
  b.box(-2.85, 0.12 + 1.12, -12.25, 0.63, 0.05, 0.9, { col: C('#54635a'), param: 0.4 });
  b.box(-2.55, 0.82, -12.25, 0.015, 0.16, 0.16, { col: C('#e8c832'), param: 0.4, occ: false });

  // fallen wet leaves near curbs & garden wall
  const leafCols = [C('#b8842c'), C('#a84024'), C('#8c6a2a'), C('#c9a038')];
  for (let i = 0; i < 90; i++) {
    const onMain = i % 3 !== 0;
    let lx, lz, ly = 0.122;
    if (onMain) {
      lx = rand(-20, 20);
      lz = rng() < 0.5 ? rand(1.53, 1.85) : rand(7.15, 7.47);
      ly = (lx < -2 && lx > -2.2) ? 0.122 : 0.007;
    } else {
      lx = rng() < 0.5 ? rand(-3.48, -2.04) : rand(4.03, 5.48);
      lz = rand(-20, -0.8); ly = 0.122;
    }
    if (lx > -2 && lx < 4 && onMain) ly = 0.007;
    const s = rand(0.035, 0.065), a = rand(0, TAU), ca = Math.cos(a)*s, sa = Math.sin(a)*s;
    mainBatch.quad([lx - ca, ly, lz - sa], [lx - sa*0.6, ly + 0.004, lz + ca*0.6], [lx + ca, ly, lz + sa], [lx + sa*0.6, ly + 0.004, lz - ca*0.6], { col: pick(leafCols), mode: 6, param: 0.5 });
  }
}

function buildStreetLife(b, gb, gGround) {
  buildGroundAndCurbs(b, gb, gGround);
  buildTrafficSignals(b);
  buildStreetLamps(b);
  buildRoadNameSign(b);
  buildBusStop(b, gb);
  buildVehiclesAndBikes(b);
  buildSBlock(b, gb);
  buildStreetFurniture(b);
}



