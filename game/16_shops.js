// ==== 06b_shops.js ====
// ============================================================================
// 06b NEIGHBORING SHOPS: 面馆 / 茶舍 / 烧烤夜市 / 花店 / 水果店 + neon signage
// ============================================================================

atlas.add('menu_wood', 512, 384, (ctx, w, h) => {
  ctx.fillStyle = '#2b1b12'; ctx.fillRect(0, 0, w, h);
  const items = [['牛肉面', '18'], ['阳春面', '12'], ['小馄饨', '10'], ['葱油拌面', '14'], ['卤蛋', '2']];
  for (let i = 0; i < 5; i++) {
    const px = 18 + i*98;
    ctx.fillStyle = '#5c3c22'; ctx.fillRect(px, 16, 84, h - 32);
    ctx.strokeStyle = '#8f653b'; ctx.lineWidth = 3; ctx.strokeRect(px+4, 20, 76, h - 40);
    ctx.fillStyle = '#f5e8c8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `bold 42px ${FONT_KAI}`;
    ctx.fillText(items[i][0][0], px + 42, 78);
    ctx.fillText(items[i][0][1], px + 42, 132);
    ctx.fillText(items[i][0][2] || '', px + 42, 186);
    if (items[i][0].length > 3) ctx.fillText(items[i][0][3], px + 42, 238);
    ctx.fillStyle = '#ffb35c'; ctx.font = `bold 34px ${FONT_SANS}`;
    ctx.fillText('¥' + items[i][1], px + 42, h - 62);
  }
});
atlas.add('menu_bbq', 512, 320, (ctx, w, h) => {
  ctx.fillStyle = '#181114'; ctx.fillRect(0, 0, w, h);
  neonRect(ctx, 8, 8, w - 16, h - 16, 12, '#ff4b3a', 3, 14);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  neonGlowText(ctx, '烧 烤 菜 单', w/2, 52, `bold 44px ${FONT_KAI}`, '#ff5c3d', '#ffe8d0', 14);
  const rows = [['羊肉串', '3元', '烤茄子', '12元'], ['牛肉串', '4元', '烤生蚝', '10元'], ['烤鸡翅', '6元', '烤韭菜', '8元'], ['五花肉', '4元', '冰啤酒', '6元']];
  ctx.font = `bold 30px ${FONT_KAI}`;
  rows.forEach((r, i) => {
    const yy = 112 + i*50;
    ctx.fillStyle = '#ffe2a8'; ctx.textAlign = 'left'; ctx.fillText(r[0], 44, yy);
    ctx.fillStyle = '#5ff2d8'; ctx.fillText(r[1], 172, yy);
    ctx.fillStyle = '#ffe2a8'; ctx.fillText(r[2], 278, yy);
    ctx.fillStyle = '#ff7db6'; ctx.fillText(r[3], 410, yy);
  });
});
atlas.add('sign_paidang', 512, 144, (ctx, w, h) => {
  ctx.fillStyle = '#b52518'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#ffe8a8'; ctx.shadowColor = '#ffb84d'; ctx.shadowBlur = 16;
  ctx.font = `bold 76px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('老城夜排档', w/2, h/2 + 2);
});
atlas.add('sign_kiosk', 512, 112, (ctx, w, h) => {
  ctx.fillStyle = '#1d4d3b'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f5ead0'; ctx.font = `bold 60px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('书报 · 花亭', w/2, h/2 + 2);
});

// Double-sided projecting sign box. (cx,cy,cz) center, ry = facing normal azimuth atan2(nx,nz)
function projectingSign(b, cx, cy, cz, ry, w, h, texName, glow = 2.3, thick = 0.2, anchor = null) {
  const tex = T(texName);
  b.pushMat(M4.trs(cx, cy, cz, 0, ry, 0));
  b.box(0, 0, 0, w + 0.08, h + 0.08, thick, { col: C('#1d232b'), param: 0.45, occ: false });
  b.quad([-w/2, h/2, thick/2 + 0.002], [w/2, h/2, thick/2 + 0.002], [w/2, -h/2, thick/2 + 0.002], [-w/2, -h/2, thick/2 + 0.002], { tex, mode: 2, param: glow, col: C('#ffffff') });
  b.quad([w/2, h/2, -thick/2 - 0.002], [-w/2, h/2, -thick/2 - 0.002], [-w/2, -h/2, -thick/2 - 0.002], [w/2, -h/2, -thick/2 - 0.002], { tex, mode: 2, param: glow, col: C('#ffffff') });
  // border rim highlight metal frame
  b.box(0, h/2 + 0.05, 0, w + 0.12, 0.04, thick + 0.04, { col: C('#3a434e'), occ: false });
  b.box(0, -h/2 - 0.05, 0, w + 0.12, 0.04, thick + 0.04, { col: C('#3a434e'), occ: false });
  b.pop();
  if (anchor) {
    // steel brackets from wall anchor point to sign back corners
    const topY = cy + h/2 + 0.04, botY = cy - h/2 - 0.04;
    const bx1 = cx + Math.sin(ry)*0.1, bz1 = cz + Math.cos(ry)*0.1;
    for (const yy of [topY - 0.12, botY + 0.12]) {
      b.cyl(anchor[0], yy + (yy===topY-0.12 ? 0.28 : -0.22), anchor[1], bx1, yy, bz1, 0.032, 0.032, 6, { col: C('#2c333b'), occ: false });
    }
    // diagonal tension tie rod
    b.cyl(anchor[0], topY + 0.65, anchor[1], bx1, topY, bz1, 0.02, 0.02, 5, { col: C('#3c4550'), occ: false });
  }
}

// Red lantern cluster hanging under eave along a line
function lanternRow(b, x0, z0, x1, z1, yHook, drop, r, n, char = false) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : (i / (n - 1));
    const lx = lerp(x0, x1, t), lz = lerp(z0, z1, t);
    hangingLantern(b, lx, yHook - drop, lz, r, r*1.58, lx, yHook, lz, char, 1.7);
  }
}

// Square dining table + benches + tableware (面馆桌椅)
function diningSet(b, x, y, z, s = 1) {
  const wood = C('#6e2e1e'), woodD = C('#4e2014');
  b.box(x, y + 0.76*s, z, 0.86*s, 0.05*s, 0.86*s, { col: wood, param: 0.32, occ: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + sx*0.36*s, y + 0.37*s, z + sz*0.36*s, 0.05*s, 0.74*s, 0.05*s, { col: woodD, occ: false });
  for (const sz of [-1, 1]) {
    b.box(x, y + 0.44*s, z + sz*0.66*s, 0.92*s, 0.045*s, 0.22*s, { col: wood, param: 0.35, occ: false });
    for (const sx of [-1, 1]) b.box(x + sx*0.38*s, y + 0.22*s, z + sz*0.66*s, 0.05*s, 0.44*s, 0.18*s, { col: woodD, occ: false });
  }
  // tabletop: chopstick holder, chili jar, vinegar bottle, two small bowls
  b.cyl(x + 0.2*s, y + 0.785*s, z + 0.1*s, x + 0.2*s, y + 0.91*s, z + 0.1*s, 0.035*s, 0.035*s, 8, { col: C('#c8a46e'), occ: false });
  for (let k = 0; k < 5; k++) b.cyl(x + 0.2*s + (k-2)*0.009, y + 0.85*s, z + 0.1*s, x + 0.2*s + (k-2)*0.012, y + 1.06*s, z + 0.1*s, 0.003, 0.003, 3, { col: C('#5a3a1c'), occ: false });
  b.cyl(x + 0.08*s, y + 0.785*s, z + 0.2*s, x + 0.08*s, y + 0.9*s, z + 0.2*s, 0.025, 0.022, 8, { col: C('#2b1810'), occ: false });
  b.cyl(x - 0.05*s, y + 0.785*s, z + 0.18*s, x - 0.05*s, y + 0.86*s, z + 0.18*s, 0.028, 0.026, 8, { col: C('#c8321e'), occ: false });
  for (const [ox, oz] of [[-0.18, -0.15], [0.16, -0.2]]) {
    b.cyl(x + ox*s, y + 0.785*s, z + oz*s, x + ox*s, y + 0.84*s, z + oz*s, 0.035*s, 0.055*s, 10, { col: C('#f2efe8'), param: 0.25, occ: false });
  }
}

// Wooden lattice window with warm interior glow behind
function woodLatticeWindow(b, cx, cy, cz, w, h, ry) {
  b.pushMat(M4.trs(cx, cy, cz, 0, ry, 0));
  // warm lit paper interior behind lattice
  b.box(0, 0, 0, w, h, 0.03, { mode: 2, param: 0.75, tex: T('win_1'), col: C('#ffffff'), occ: false });
  // wooden frame
  const fc = C('#4a2618');
  b.box(0, h/2, 0.025, w + 0.12, 0.09, 0.08, { col: fc, occ: false });
  b.box(0, -h/2, 0.025, w + 0.12, 0.09, 0.08, { col: fc, occ: false });
  b.box(-w/2, 0, 0.025, 0.09, h, 0.08, { col: fc, occ: false });
  b.box(w/2, 0, 0.025, 0.09, h, 0.08, { col: fc, occ: false });
  // vertical mullions & horizontal bars
  for (let i = 1; i < 7; i++) b.box(-w/2 + w*i/7, 0, 0.03, 0.025, h, 0.04, { col: fc, occ: false });
  for (let j = 1; j < 4; j++) b.box(0, -h/2 + h*j/4, 0.03, w, 0.022, 0.04, { col: fc, occ: false });
  b.pop();
}

// ============================================================================
// 1. 陈记面馆 (x 12.5..16.5, z -5.6..0, facing +Z south to main street)
// ============================================================================
function buildNoodleShop(b, gb, gGround) {
  const x0 = 12.5, x1 = 16.5, z0 = -5.6, z1 = 0, yF = 0.13;
  b.box(14.5, 0.07, -2.8, 4.0, 0.12, 5.6, { col: C('#5a3824') });
  addFlatPoly(gGround, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], yF, { mode: 9 });

  // Interior walls & warm ceiling
  b.box(14.5, 1.6, z0 + 0.06, 4.0, 3.1, 0.12, { col: C('#c9ad84'), param: 0.85 });
  b.box(14.5, 3.18, -2.8, 4.0, 0.14, 5.6, { col: C('#3d2416'), param: 0.8 });
  // Menu wood plaques on back wall (lit softly)
  b.quad([13.25, 2.62, z0 + 0.13], [15.75, 2.62, z0 + 0.13], [15.75, 0.95, z0 + 0.13], [13.25, 0.95, z0 + 0.13], {
    tex: T('menu_wood'), mode: 3, param: 0.4, col: C('#ffffff'), emi: C('#ffd28a', 0.42)
  });
  // Kitchen pass counter & steaming pot & stacked bowls on back
  b.box(14.5, yF + 0.45, -4.95, 3.4, 0.9, 0.75, { col: C('#b8bec4'), param: 0.3 });
  b.cyl(13.6, yF + 0.9, -4.95, 13.6, yF + 1.32, -4.95, 0.3, 0.32, 14, { col: C('#cfd6dc'), param: 0.2 });
  b.cyl(13.6, yF + 1.32, -4.95, 13.6, yF + 1.35, -4.95, 0.28, 0.28, 14, { col: C('#c9a26e'), param: 0.25 }); // soup surface
  for (let k = 0; k < 5; k++) b.cyl(15.3, yF + 0.9 + k*0.045, -4.85, 15.3, yF + 0.95 + k*0.045, -4.85, 0.055, 0.085, 10, { col: C('#f5f2ea'), occ: false });
  // 3 square tables with stools & condiments
  diningSet(b, 13.4, yF, -2.2, 0.95);
  diningSet(b, 15.5, yF, -2.2, 0.95);
  diningSet(b, 14.45, yF, -3.6, 0.95);
  // warm pendant paper lamps inside
  for (const [lx, lz] of [[13.4, -2.2], [15.5, -2.2], [14.5, -4.2]]) {
    b.cyl(lx, 2.68, lz, lx, 3.12, lz, 0.008, 0.008, 4, { col: C('#222'), occ: false });
    b.lathe([[0.05,0],[0.16,0.06],[0.18,0.16],[0.14,0.26],[0.06,0.3]].map(([r,yy])=>[r,yy+2.4]), lx, 0, lz, 12, { col: C('#ffd48a'), mode: 2, param: 0.0, emi: [0,0,0], tex: null });
    b.sphere(lx, 2.53, lz, 0.15, 0.16, 0.15, 12, 8, { mode: 5, col: C('#ffcf7a'), emi: C('#ffc45e', 2.4), param: 0, occ: false });
  }

  // Ground floor timber facade
  const postXs = [12.58, 13.88, 14.92, 16.42];
  for (const px of postXs) b.box(px, 1.72, 0.06, 0.14, 3.3, 0.2, { col: C('#4a2719'), param: 0.45 });
  b.box(14.5, 2.55, 0.06, 4.0, 0.26, 0.2, { col: C('#4a2719') });
  // Left & right wooden-framed lattice windows (lower wood panel + glass)
  for (const [wx, ww] of [[13.23, 1.2], [15.67, 1.38]]) {
    b.box(wx, yF + 0.28, 0.04, ww, 0.56, 0.1, { col: C('#5c3020'), param: 0.5 });
    // upper mullions with clear glass (see interior tables!)
    b.box(wx, 2.48, 0.06, ww, 0.06, 0.12, { col: C('#4a2719') });
    for (let k = -2; k <= 2; k++) b.box(wx + k*ww/5.5, 1.62, 0.06, 0.035, 1.68, 0.06, { col: C('#5c3020'), occ: false });
    gb.quad([wx - ww/2, 2.44, 0.03], [wx + ww/2, 2.44, 0.03], [wx + ww/2, yF + 0.56, 0.03], [wx - ww/2, yF + 0.56, 0.03], { group: true, mode: 4, param: 0.1, col: C('#ffe8c8') });
  }
  // Open door (glass wooden door opened inward slightly)
  gb.quad([14.0, 2.4, 0.0], [14.86, 2.4, 0.0], [14.86, yF, 0.0], [14.0, yF, 0.0], { group: true, mode: 4, param: 0.06, col: C('#ffe8c8') });
  // Noren curtain: single continuous cloth with 5 scalloped lower tails (text mapped once, sways in breeze)
  b.surface(40, 10, (u, v) => {
    const lx = 13.98 + u*0.96;
    const scallop = Math.pow(Math.abs(Math.sin(u * Math.PI * 5)), 0.7) * 0.09;
    const ly = 2.42 - v*0.62 + v*scallop;
    const lz = 0.2 + Math.sin(u*Math.PI)*0.025 + Math.sin(u*18.0)*0.012*v;
    return [lx, ly, lz];
  }, {
    tex: T('curtain_noodle'), mode: 7, param: 0.72, col: C('#ffffff'), emi: C('#ffb86b', 0.14)
  });

  // Plaque above door (陈记面馆)
  b.box(14.5, 2.95, 0.14, 2.5, 0.72, 0.12, { col: C('#1d0f0a') });
  b.quad([13.3, 3.28, 0.205], [15.7, 3.28, 0.205], [15.7, 2.62, 0.205], [13.3, 2.62, 0.205], { tex: T('plaque_noodle'), mode: 3, param: 0.5, col: C('#ffffff'), emi: C('#ffcf7a', 0.25) });

  // Red lanterns flanking door (2 big + 2 small)
  hangingLantern(b, 13.65, 2.02, 0.36, 0.22, 0.34, 13.65, 2.55, 0.36, true, 1.8);
  hangingLantern(b, 15.35, 2.02, 0.36, 0.22, 0.34, 15.35, 2.55, 0.36, true, 1.8);
  hangingLantern(b, 12.62, 2.1, 0.34, 0.18, 0.28, 12.62, 2.52, 0.34, false, 1.7);
  hangingLantern(b, 16.38, 2.1, 0.34, 0.18, 0.28, 16.38, 2.52, 0.34, false, 1.7);
  addLight(14.5, 2.6, 0.9, '#ff9d42', 3.4, 10.0, 0.2);

  // Exterior props: bamboo steamer stack (left), A-frame chalkboard (right), outdoor table set
  for (let s = 0; s < 5; s++) {
    b.cyl(13.0, yF + s*0.105, 0.56, 13.0, yF + (s+1)*0.105 - 0.005, 0.56, 0.25, 0.25, 14, { col: C('#c4a062'), param: 0.65 });
    b.torus(13.0, yF + (s+1)*0.105 - 0.01, 0.56, 0.245, 0.012, 14, 5, { col: C('#9c7c42'), occ: false });
  }
  b.cyl(13.0, yF + 0.525, 0.56, 13.0, yF + 0.62, 0.56, 0.25, 0.06, 14, { col: C('#b89452'), param: 0.7 });
  // chalkboard A-frame
  b.pushMat(M4.trs(15.95, 0.12, 0.82, 0, 0.32, 0));
  b.pushTRS(0, 0.5, 0.12, -0.24, 0, 0);
  b.box(0, 0, 0, 0.54, 0.92, 0.03, { col: C('#5a3a22') });
  b.quad([-0.24, 0.42, 0.017], [0.24, 0.42, 0.017], [0.24, -0.42, 0.017], [-0.24, -0.42, 0.017], { tex: T('menu_board'), mode: 1, param: 0.5, col: C('#ffffff') });
  b.pop();
  b.pushTRS(0, 0.5, -0.12, 0.24, 0, 0);
  b.box(0, 0, 0, 0.54, 0.92, 0.03, { col: C('#5a3a22') });
  b.pop();
  b.pop();

  // Upper 2F Chinese facade (y 3.4..7.5) + tiled skirt roof + main roof
  b.box(14.5, 5.45, -2.8, 4.0, 4.1, 5.6, { col: C('#cfc6b4'), param: 0.85 }); // solid core 3.4..7.5
  // skirt eave at y=3.42 across front
  b.pushMat(M4.trs(14.5, 3.4, 0.18, 0, 0, 0));
  b.surface(30, 4, (u, v) => [lerp(-2.15, 2.15, u), 0.45*(1-v) + Math.pow(Math.abs(u-0.5)*2, 5)*0.1, lerp(-0.7, 0.55, v)], { col: MAT_TILE, mode: 0, param: 0.35, flipNormal: true, flipIdx: true });
  b.box(0, 0.02, 0.56, 4.3, 0.08, 0.06, { col: MAT_TILE_DARK });
  b.pop();
  // 2F wooden lattice windows (glowing warm paper) + wooden railing apron below
  for (const wx of [13.25, 14.5, 15.75]) {
    woodLatticeWindow(b, wx, 5.45, 0.02, 0.98, 1.35, 0);
    // carved apron panel below window
    b.box(wx, 4.52, 0.05, 1.05, 0.42, 0.06, { col: C('#5c3020'), param: 0.5 });
  }
  // Chinese tiled pitched roof on top of noodle shop (屋脊 ~ 8.6m)
  pitchedRoof(b, 14.5, 7.5, -2.7, 4.1, 5.7, 1.25);
  // Side wall windows facing west? (wall adjacent to convenience store hidden)
  // Vertical neon sign projecting: 陈记面馆
  projectingSign(b, 12.9, 6.2, 1.05, 0.42, 0.86, 3.45, 'neon_mian', 2.4, 0.22, [12.5, 1.05]);
}

// ============================================================================
// 2. 永安茶舍 (x 16.5..20.5, z -5.6..0)
// ============================================================================
function buildTeaHouse(b, gb, gGround) {
  const yF = 0.13, x0 = 16.5, x1 = 20.5, z0 = -5.6;
  b.box(18.5, 0.07, -2.8, 4.0, 0.12, 5.6, { col: C('#4e3120') });
  addFlatPoly(gGround, [[x0,z0],[x1,z0],[x1,0],[x0,0]], yF, { mode: 9 });
  // back & ceiling
  b.box(18.5, 1.6, z0 + 0.08, 4.0, 3.1, 0.16, { col: C('#b89f78'), param: 0.85 });
  b.box(18.5, 3.12, -2.8, 4.0, 0.14, 5.6, { col: C('#3a2418') });
  // bogu shelf (博古架) against back wall with teapots, vases, tea tins
  {
    const bx = 18.5, bz = -5.25, bw = 3.2, bh = 2.3;
    b.box(bx, yF + bh/2, bz - 0.16, bw, bh, 0.04, { col: C('#3b2316') });
    for (let r = 0; r <= 4; r++) b.box(bx, yF + 0.15 + r*0.53, bz, bw, 0.035, 0.36, { col: C('#5a351f'), occ: false });
    for (let c = 0; c <= 5; c++) b.box(bx - bw/2 + c*(bw/5), yF + bh/2 + 0.07, bz, 0.035, bh - 0.1, 0.36, { col: C('#5a351f'), occ: false });
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        const gx = bx - bw/2 + (c + 0.5)*(bw/5), gy = yF + 0.17 + r*0.53, gz = bz + 0.03;
        const kind = (r*5 + c) % 3;
        if (kind === 0) {
          // tiny Yixing teapot
          b.sphere(gx, gy + 0.09, gz, 0.08, 0.065, 0.08, 10, 6, { col: C('#6e3522'), param: 0.3, occ: false });
          b.cyl(gx + 0.06, gy + 0.09, gz, gx + 0.13, gy + 0.14, gz, 0.018, 0.01, 5, { col: C('#6e3522'), occ: false });
        } else if (kind === 1) {
          // celadon vase (青瓷瓶)
          b.lathe([[0.03,0],[0.075,0.06],[0.085,0.14],[0.04,0.23],[0.05,0.28]].map(([rr,hh])=>[rr,hh]), gx, gy, gz, 10, { col: C('#6fa38c'), mode: 0, param: 0.2, occ: false });
        } else {
          // tea tin (gold / jade / red)
          b.cyl(gx, gy, gz, gx, gy + 0.2, gz, 0.065, 0.065, 10, { col: C([C('#c9a24b'), C('#2f6b52'), C('#a82a22')][(r+c)%3]), param: 0.3, occ: false });
        }
      }
    }
  }
  // tea table + 4 chairs inside
  {
    const tx = 18.5, tz = -2.7;
    b.box(tx, yF + 0.72, tz, 1.9, 0.07, 0.8, { col: C('#5e3a22'), param: 0.35 });
    for (const sx of [-0.8, 0.8]) b.box(tx + sx, yF + 0.35, tz, 0.08, 0.7, 0.68, { col: C('#4a2d1a') });
    // tea tray & tea set
    b.box(tx, yF + 0.78, tz, 0.65, 0.04, 0.4, { col: C('#3b2416'), occ: false });
    b.sphere(tx, yF + 0.85, tz, 0.065, 0.055, 0.065, 10, 6, { col: C('#5c2d1d'), occ: false });
    for (let k = 0; k < 4; k++) b.cyl(tx - 0.22 + k*0.15, yF + 0.76, tz + 0.26, tx - 0.22 + k*0.15, yF + 0.82, tz + 0.26, 0.025, 0.032, 8, { col: C('#e8e0ce'), occ: false });
    // chairs
    for (const [cx, cz, crot] of [[tx - 0.6, tz - 0.65, 0], [tx + 0.6, tz - 0.65, 0], [tx - 0.6, tz + 0.65, Math.PI], [tx + 0.6, tz + 0.65, Math.PI]]) {
      b.pushMat(M4.trs(cx, yF, cz, 0, crot, 0));
      b.box(0, 0.43, 0, 0.45, 0.04, 0.42, { col: C('#5a351f'), occ: false });
      b.box(0, 0.72, -0.19, 0.45, 0.52, 0.04, { col: C('#5a351f'), occ: false });
      for (const sx of [-0.19, 0.19]) for (const sz of [-0.18, 0.18]) b.box(sx, 0.21, sz, 0.04, 0.42, 0.04, { col: C('#4a2b19'), occ: false });
      b.pop();
    }
    // vertical hanging landscape scroll on side interior wall (UV sub-rect of poster_park mountains)
    const pt = T('poster_park');
    const su0 = lerp(pt.u0, pt.u1, 0.28), su1 = lerp(pt.u0, pt.u1, 0.92);
    const svt = lerp(pt.vt, pt.vb, 0.2), svb = lerp(pt.vt, pt.vb, 0.74);
    b.cyl(16.72, 2.65, -3.3, 16.72, 2.65, -2.5, 0.018, 0.018, 6, { col: C('#3b2416'), occ: false });
    b.cyl(16.72, 0.95, -3.3, 16.72, 0.95, -2.5, 0.02, 0.02, 6, { col: C('#3b2416'), occ: false });
    b.quad([16.73, 2.62, -3.28], [16.73, 2.62, -2.52], [16.73, 0.98, -2.52], [16.73, 0.98, -3.28], { tex: pt, uv: [su0, svt, su1, svt, su1, svb, su0, svb], mode: 1, param: 0.7, col: C('#ffffff') });
  }
  // warm paper lanterns hanging inside
  for (const [lx, lz] of [[17.6, -2.7], [19.4, -2.7]]) {
    b.sphere(lx, 2.55, lz, 0.18, 0.2, 0.18, 12, 8, { tex: T('lantern_plain'), mode: 2, param: 1.3, col: C('#ffffff'), occ: false });
  }

  // Facade: 4 wooden columns & lattice windows & central glass door
  for (const px of [16.56, 17.85, 19.15, 20.44]) b.box(px, 1.62, 0.06, 0.14, 3.15, 0.2, { col: C('#4d2c1b') });
  b.box(18.5, 2.55, 0.06, 4.0, 0.22, 0.2, { col: C('#4d2c1b') });
  woodLatticeWindow(b, 17.2, 1.7, 0.06, 1.12, 1.52, 0); // warm paper lit window (茶舍窗纸暖光)
  woodLatticeWindow(b, 19.8, 1.7, 0.06, 1.12, 1.52, 0);
  // center door glass + wooden frame
  b.box(18.5, yF + 0.26, 0.05, 1.18, 0.5, 0.1, { col: C('#5a351f') });
  gb.quad([17.92, 2.42, 0.05], [19.08, 2.42, 0.05], [19.08, yF+0.5, 0.05], [17.92, yF+0.5, 0.05], { group: true, mode: 4, param: 0.1, col: C('#ffe8c8') });
  b.box(18.5, 2.42, 0.06, 1.2, 0.06, 0.1, { col: C('#4d2c1b') });
  // plaque 永安茶舍
  b.box(18.5, 2.98, 0.14, 2.45, 0.72, 0.12, { col: C('#16211c') });
  b.quad([17.32, 3.31, 0.205], [19.68, 3.31, 0.205], [19.68, 2.65, 0.205], [17.32, 2.65, 0.205], { tex: T('plaque_tea'), mode: 3, param: 0.5, col: C('#ffffff'), emi: C('#ffe0a0', 0.24) });

  // Bamboo pole with wine/tea flag (茶旗 酒旗) projecting from left pillar
  {
    const px = 16.68, py = 3.25, pz = 0.16;
    b.cyl(px, py, pz, px, py + 0.55, pz + 1.95, 0.028, 0.02, 8, { col: C('#a89558'), param: 0.5 });
    // flag cloth hanging right along bamboo pole slope
    b.surface(8, 10, (u, v) => {
      const zz = pz + 1.36 + u*0.5;
      const topLineY = py + ((zz - pz)/1.95)*0.55;
      const yy = topLineY - v * 1.8;
      const xx = px + 0.03 + Math.sin(u*4.0 + v*2.5)*0.06*v;
      return [xx, yy, zz];
    }, { tex: T('flag_cha'), mode: 7, param: 0.65, col: C('#ffffff'), emi: C('#ffd58a', 0.2) });
  }

  // Second floor balcony + wooden windows + lanterns + big tiled roof
  b.box(18.5, 4.0, 0.32, 4.05, 0.12, 0.72, { col: C('#5a351f') }); // balcony deck
  // wooden railing on balcony
  b.box(18.5, 4.72, 0.64, 4.05, 0.06, 0.08, { col: C('#6b3d24') });
  b.box(18.5, 4.32, 0.64, 4.05, 0.04, 0.06, { col: C('#5a351f') });
  for (let k = 0; k < 22; k++) b.box(16.55 + k*0.187, 4.52, 0.64, 0.03, 0.38, 0.04, { col: C('#5a351f'), occ: false });
  // upper floor body & windows
  b.box(18.5, 5.65, -2.8, 4.0, 3.2, 5.6, { col: C('#d2c8b4'), param: 0.85 }); // y 4.05..7.25
  for (const wx of [17.2, 18.5, 19.8]) woodLatticeWindow(b, wx, 5.65, 0.02, 0.98, 1.38, 0);
  // plants on balcony
  shrubBall(b, 16.85, 4.06, 0.34, 0.26);
  shrubBall(b, 20.1, 4.06, 0.34, 0.26);
  lanternRow(b, 17.05, 0.42, 19.95, 0.42, 4.02, 0.42, 0.15, 4, false);
  pitchedRoof(b, 18.5, 7.25, -2.7, 4.2, 5.8, 1.35);
  addLight(18.5, 2.6, 0.8, '#ffc270', 2.4, 8.5, 0.3);

  // Tea neon vertical sign projecting
  projectingSign(b, 16.75, 6.05, 1.12, 0.48, 0.84, 3.35, 'neon_tea', 2.4, 0.2, [16.55, 1.12]);
}

// ============================================================================
// 3. 烧烤夜市 · 小酒馆 (west facade x=5.5 facing -X, z -12.2..-6.8)
// ============================================================================
function buildBBQShop(b, gb, gGround) {
  const z0 = -12.2, z1 = -6.8, yF = 0.13, xFront = 5.5;
  // interior floor (warm tile)
  addFlatPoly(gGround, [[xFront,z0],[10.5,z0],[10.5,z1],[xFront,z1]], yF, { mode: 9 });
  // interior back wall & ceiling
  b.box(10.4, 1.7, (z0+z1)/2, 0.2, 3.3, 5.4, { col: C('#7c6250'), param: 0.85 });
  b.box(8.0, 3.25, (z0+z1)/2, 5.0, 0.14, 5.4, { col: C('#3a2a22') });
  // interior warm string bulbs / hanging tube lights
  for (let i = 0; i < 5; i++) {
    b.sphere(7.2, 2.75, -11.2 + i*1.0, 0.065, 0.075, 0.065, 8, 6, { mode: 5, col: C('#ffcf78'), emi: C('#ffbb55', 4.0), param: 0, occ: false });
  }
  // BBQ menu lightbox on interior back wall
  b.quad([10.28, 2.6, -11.4], [10.28, 2.6, -7.6], [10.28, 0.95, -7.6], [10.28, 0.95, -11.4], { tex: T('menu_bbq'), mode: 2, param: 1.7, col: C('#ffffff') });
  // interior stainless square tables + red plastic stools
  for (const [tx, tz] of [[7.1, -10.6], [8.8, -10.6], [7.1, -8.3], [8.8, -8.3]]) {
    b.box(tx, yF + 0.72, tz, 0.76, 0.04, 0.76, { col: C('#c8d0d8'), param: 0.2 });
    for (const sx of [-0.32, 0.32]) for (const sz of [-0.32, 0.32]) b.box(tx + sx, yF + 0.35, tz + sz, 0.035, 0.7, 0.035, { col: C('#9ea8b2'), occ: false });
    for (let k = 0; k < 4; k++) {
      const a = k*Math.PI/2;
      const sx = tx + Math.cos(a)*0.62, sz = tz + Math.sin(a)*0.62;
      b.box(sx, yF + 0.43, sz, 0.31, 0.05, 0.31, { col: C('#d82c22'), param: 0.4, occ: false });
      b.box(sx, yF + 0.21, sz, 0.24, 0.4, 0.24, { col: C('#b8221a'), param: 0.5, occ: false });
    }
    // beer bottles & plate on table
    b.cyl(tx + 0.12, yF + 0.74, tz + 0.08, tx + 0.12, yF + 0.96, tz + 0.08, 0.032, 0.032, 8, { col: C('#2d6b2e'), param: 0.15, occ: false });
    b.cyl(tx + 0.12, yF + 0.96, tz + 0.08, tx + 0.12, yF + 1.08, tz + 0.08, 0.028, 0.016, 8, { col: C('#2d6b2e'), param: 0.15, occ: false });
  }
  // beer fridge inside corner (glowing green/amber bottles)
  {
    const fx = 9.9, fz = -7.35;
    b.box(fx, yF + 1.0, fz, 0.7, 2.0, 0.9, { col: C('#c82720'), param: 0.35 });
    b.box(fx - 0.33, yF + 1.2, fz, 0.04, 1.4, 0.76, { mode: 5, col: C('#e8f4ff'), emi: C('#d8ecff', 0.7), param: 0, occ: false });
    for (let s = 0; s < 4; s++) for (let k = 0; k < 6; k++) {
      b.cyl(fx - 0.2, yF + 0.52 + s*0.36, fz - 0.3 + k*0.12, fx - 0.2, yF + 0.76 + s*0.36, fz - 0.3 + k*0.12, 0.035, 0.035, 6, { col: k%3===0 ? C('#7a4418') : C('#1f6e32'), param: 0.2, occ: false });
    }
    gb.quad([fx - 0.38, yF+1.9, fz - 0.38], [fx - 0.38, yF+1.9, fz + 0.38], [fx - 0.38, yF+0.42, fz + 0.38], [fx - 0.38, yF+0.42, fz - 0.38], { group: true, mode: 4, param: 0.1, col: C('#ffffff') });
  }

  // Ground facade: open door bay in middle (z -11.1..-7.9), side display windows
  for (const pz of [z0 + 0.08, -11.15, -7.85, z1 - 0.08]) b.box(xFront + 0.06, 1.75, pz, 0.22, 3.35, 0.16, { col: C('#2a2e34'), param: 0.4 });
  b.box(xFront + 0.06, 3.3, (z0+z1)/2, 0.24, 0.3, 5.4, { col: C('#2a2e34') });
  // side low sill + glass
  for (const [za, zb] of [[z0 + 0.16, -11.22], [-7.78, z1 - 0.16]]) {
    b.box(xFront + 0.06, yF + 0.3, (za+zb)/2, 0.14, 0.6, zb-za, { col: C('#3c424a') });
    gb.quad([xFront, 3.15, za], [xFront, 3.15, zb], [xFront, yF+0.6, zb], [xFront, yF+0.6, za], { group: true, mode: 4, param: 0.12, col: C('#ffe0c8') });
  }
  // Main sign: light_skewer horizontal neon above door
  b.box(xFront - 0.12, 3.92, -9.5, 0.28, 1.02, 4.2, { col: C('#161018') });
  b.quad([xFront - 0.265, 4.38, -11.54], [xFront - 0.265, 4.38, -7.46], [xFront - 0.265, 3.46, -7.46], [xFront - 0.265, 3.46, -11.54], {
    tex: T('light_skewer'), mode: 2, param: 2.5, col: C('#ffffff')
  });

  // Charcoal grill outside right of door + skewers + glowing coals + exhaust hood & duct
  {
    const gx = 4.95, gz = -11.62;
    b.box(gx, 0.68, gz, 0.48, 0.24, 1.3, { col: C('#8e979e'), param: 0.3 });
    for (const sz of [-0.52, 0.52]) b.box(gx, 0.32, gz + sz, 0.42, 0.56, 0.05, { col: C('#5c646b') });
    // glowing charcoal bed (mixed red/orange blocks)
    for (let i = 0; i < 22; i++) {
      const c = i%3===0 ? C('#ffb43b', 3.5) : (i%3===1 ? C('#ff5218', 3.2) : C('#d92612', 2.2));
      b.box(gx + rand(-0.15, 0.15), 0.79, gz - 0.56 + i*0.053, 0.08, 0.04, 0.05, { mode: 5, col: c, emi: c, param: 0, occ: false });
    }
    // 16 skewers laid across grill
    for (let i = 0; i < 16; i++) {
      const sz = gz - 0.56 + i*0.073;
      b.cyl(gx - 0.3, 0.83, sz, gx + 0.25, 0.83, sz, 0.004, 0.004, 4, { col: C('#d8b87c'), occ: false });
      for (let m = 0; m < 3; m++) b.box(gx - 0.12 + m*0.09, 0.845, sz, 0.065, 0.045, 0.05, { col: C('#8c4a24'), param: 0.4, occ: false });
    }
    // stainless exhaust hood above grill & duct up wall to roof
    b.box(gx, 2.35, gz, 0.85, 0.36, 1.55, { col: C('#aab2ba'), param: 0.3 });
    b.cyl(gx + 0.1, 2.53, gz, gx + 0.1, 3.5, gz, 0.17, 0.17, 10, { col: C('#a0a8b0'), param: 0.35 });
    b.cyl(gx + 0.1, 3.5, gz, 5.45, 3.85, gz, 0.17, 0.17, 10, { col: C('#a0a8b0'), param: 0.35 });
    b.cyl(5.42, 3.85, gz, 5.42, 11.6, gz, 0.17, 0.17, 10, { col: C('#9aa2aa'), param: 0.35 });
  }

  // Outdoor big red patio umbrella + round table & stools on sidewalk / setback patio
  // Place slightly recessed patio corner in front of window side
  {
    const ux = 4.55, uz = -8.35; // on sidewalk edge (sidewalk x 4..5.5)
    b.cyl(ux, 0.12, uz, ux, 2.75, uz, 0.032, 0.028, 8, { col: C('#5a6068') });
    // 8-ribbed red canopy surface
    b.surface(32, 6, (u, v) => {
      const a = u * TAU;
      const r = v * 1.28;
      const rib = Math.cos(a * 8); // peaks along ribs
      const sag = (1 - rib*0.5) * 0.06 * v;
      const yy = 2.78 - Math.pow(v, 0.85)*0.46 - sag;
      return [ux + Math.cos(a)*r, yy, uz + Math.sin(a)*r];
    }, { col: C('#c92b20'), mode: 0, param: 0.32, flipNormal: true, flipIdx: true });
    // underside ribs
    for (let k = 0; k < 8; k++) {
      const a = k*TAU/8;
      b.cyl(ux, 2.74, uz, ux + Math.cos(a)*1.25, 2.3, uz + Math.sin(a)*1.25, 0.012, 0.012, 4, { col: C('#3b2f28'), occ: false });
    }
    // round table under umbrella with beer bottles & skewer plate
    b.cyl(ux, 0.72, uz, ux, 0.77, uz, 0.48, 0.48, 16, { col: C('#d8dde2'), param: 0.22 });
    b.cyl(ux, 0.12, uz, ux, 0.72, uz, 0.035, 0.035, 8, { col: C('#4a5258'), occ: false });
    for (let k = 0; k < 3; k++) {
      const a = k*2.0;
      b.cyl(ux + Math.cos(a)*0.25, 0.77, uz + Math.sin(a)*0.25, ux + Math.cos(a)*0.25, 0.99, uz + Math.sin(a)*0.25, 0.032, 0.032, 8, { col: C('#2c6b2e'), param: 0.15, occ: false });
    }
    for (let k = 0; k < 3; k++) {
      const a = k*TAU/3 + 0.5;
      b.box(ux + Math.cos(a)*0.72, 0.53, uz + Math.sin(a)*0.72, 0.3, 0.05, 0.3, { col: C('#d82c22'), occ: false });
      b.box(ux + Math.cos(a)*0.72, 0.32, uz + Math.sin(a)*0.72, 0.24, 0.4, 0.24, { col: C('#b8241c'), occ: false });
    }
    // stack of spare red stools against window sill
    for (let s = 0; s < 6; s++) b.box(5.28, 0.15 + s*0.07, -12.0, 0.3, 0.06, 0.3, { col: C('#cf2b20'), ry: s*0.12, occ: false });
  }

  // Upper stories (y 4.45..11.3) along branch street (x=5.5 west face)
  b.box(8.05, 7.9, -9.5, 5.1, 6.85, 5.4, { col: C('#8f8b86'), param: 0.85 }); // y 4.47..11.33
  // horizontal floor bands
  for (const yy of [4.55, 7.0, 9.4, 11.3]) b.box(5.44, yy, -9.5, 0.18, 0.16, 5.44, { col: C('#6d6a67'), param: 0.6, occ: false });
  for (const yy of [5.75, 8.2, 10.3]) {
    for (const wz of [-11.2, -9.5, -7.8]) {
      facadeWindow(b, 5.48, yy, wz, 1.05, 1.25, -Math.PI/2, { winType: (Math.round(Math.abs(wz)*11 + yy*3)) % 5 });
    }
    acUnit(b, 5.3, yy - 0.4, -10.35, -Math.PI/2);
  }
  // Exterior wall big vertical art lightbox (山水海报发光灯箱)
  b.box(5.36, 8.6, -7.45, 0.16, 2.5, 1.4, { col: C('#1c2228') });
  b.quad([5.275, 9.78, -8.08], [5.275, 9.78, -6.82], [5.275, 7.42, -6.82], [5.275, 7.42, -8.08], { tex: T('poster_park'), mode: 2, param: 1.4, col: C('#ffffff') });

  // ---- Neon cluster over the shop ----
  // Big projecting "夜市" neon sign high over sidewalk
  projectingSign(b, 4.05, 6.75, -10.2, 0.38, 2.75, 1.48, 'neon_yeshi', 2.6, 0.24, [5.5, -10.2]);
  // Vertical neon 小酒馆 (pink/blue) lower & to left
  projectingSign(b, 4.55, 5.4, -7.15, 0.32, 0.86, 3.4, 'neon_jiu', 2.5, 0.22, [5.5, -7.15]);
  // Vertical neon 24小时 cyan on upper right
  projectingSign(b, 4.75, 8.95, -11.95, 0.5, 0.8, 3.2, 'neon_24', 2.4, 0.2, [5.5, -11.95]);
  // Separate orange neon 烧烤 box mounted perpendicular mid-level
  projectingSign(b, 4.75, 4.7, -10.85, 0.55, 1.75, 1.25, 'neon_shaokao', 2.4, 0.2, [5.5, -10.85]);

  // lights: pink neon & cyan neon glow onto wet street below + warm BBQ interior
  addLight(4.4, 3.6, -9.3, '#ff3d9a', 3.4, 9.5, 0.0);
  addLight(4.5, 6.2, -11.5, '#35e8ff', 2.8, 10.0, 0.1);
  addLight(7.2, 2.5, -9.5, '#ffae55', 3.0, 8.5, 0.2);
}

// ============================================================================
// 4. 花间集 Flower Shop (west facade x=5.5 facing -X, z -16.6..-12.2)
// ============================================================================
function flowerBucket(b, x, y, z, colFlower, scale = 1, rBucket = 0.13) {
  b.cyl(x, y, z, x, y + 0.26*scale, z, rBucket*0.75*scale, rBucket*scale, 10, { col: C('#9fa8b2'), param: 0.35, occ: false });
  const hTop = y + 0.42*scale;
  for (let k = 0; k < 6; k++) {
    const a = (k/6)*TAU + rand(-0.3, 0.3), rr = k === 0 ? 0 : 0.08*scale;
    const fx = x + Math.cos(a)*rr, fz = z + Math.sin(a)*rr, fy = hTop + rand(-0.03, 0.06);
    b.cyl(x + Math.cos(a)*rr*0.4, y + 0.15*scale, z + Math.sin(a)*rr*0.4, fx, fy, fz, 0.006, 0.005, 4, { col: C('#2e5e2d'), occ: false });
    b.sphere(fx, fy, fz, 0.052*scale, 0.045*scale, 0.052*scale, 7, 5, { col: colFlower, mode: 6, param: 0.6, occ: false });
  }
  // foliage puff at base of bouquet
  blob(b, x, hTop - 0.05*scale, z, rBucket*1.05*scale, 0.06*scale, rBucket*1.05*scale, C('#245229'), C('#3d7a3a'), { mode: 6, noise: 0.15, nu: 7, nv: 4 });
}

function buildFlowerShop(b, gb, gGround) {
  const z0 = -16.6, z1 = -12.2, yF = 0.13, xFront = 5.5;
  addFlatPoly(gGround, [[xFront,z0],[10.5,z0],[10.5,z1],[xFront,z1]], yF, { mode: 9 });
  b.box(10.4, 1.7, (z0+z1)/2, 0.2, 3.3, 4.4, { col: C('#e2d5ce'), param: 0.85 });
  b.box(8.0, 3.22, (z0+z1)/2, 5.0, 0.14, 4.4, { col: C('#f2ece6') });
  // warm pendant lights inside flower shop
  for (const lz of [-15.3, -13.3]) {
    b.sphere(6.6, 2.75, lz, 0.09, 0.09, 0.09, 10, 8, { mode: 5, col: C('#ffe6d8'), emi: C('#ffd8c8', 3.5), param: 0, occ: false });
  }
  // interior tiered white flower stands with colorful flower buckets
  const flowers = [C('#f27ea8'), C('#f6d36b'), C('#e84855'), C('#fff5ee'), C('#b17ae8'), C('#ff9a5c'), C('#f4b8d0')];
  for (const [sx, sz, lenS] of [[6.05, -15.1, 2.2], [6.05, -12.85, 0.0]]) {
    void sx; void sz; void lenS;
  }
  // Stand along back-left window (facing -X): 3 step tiers
  for (let tier = 0; tier < 3; tier++) {
    const tx = 6.15 + tier*0.28, ty = yF + 0.3 + tier*0.34;
    b.box(tx, ty - 0.14, -14.9, 0.3, 0.28, 2.3, { col: C('#f4f0ea'), param: 0.6 });
    for (let k = 0; k < 5; k++) {
      flowerBucket(b, tx - 0.03, ty, -15.85 + k*0.47, flowers[(k + tier*2) % flowers.length], 1.0);
    }
  }
  // wrapping paper rolls in a cylinder bin inside (花店包花纸筒)
  {
    const px = 8.2, pz = -15.6;
    b.cyl(px, yF, pz, px, yF + 0.45, pz, 0.22, 0.24, 12, { col: C('#d8cfc4'), occ: false });
    const paperCols = [C('#f4b6c8'), C('#f7efe2'), C('#c8a87e'), C('#a8d8c0'), C('#b8a8e0'), C('#f2c96b')];
    for (let k = 0; k < 12; k++) {
      const a = k*0.5;
      b.cyl(px + Math.cos(a)*0.08, yF + 0.1, pz + Math.sin(a)*0.08, px + Math.cos(a)*0.2, yF + 1.05 + (k%3)*0.12, pz + Math.sin(a)*0.2, 0.028, 0.028, 8, { col: paperCols[k%6], occ: false });
    }
  }
  // Wooden counter with small register inside right side
  b.box(6.4, yF + 0.45, -12.95, 0.55, 0.9, 1.1, { col: C('#d8c3a5'), param: 0.5 });

  // Facade: dark wood frames + large window z -16.2..-13.7 + glass door z -13.4..-12.45
  for (const pz of [z0 + 0.08, -13.65, -13.4, z1 - 0.08]) b.box(xFront + 0.04, 1.7, pz, 0.16, 3.25, 0.14, { col: C('#4a2e1e') });
  b.box(xFront + 0.04, yF + 0.26, -14.95, 0.12, 0.52, 2.5, { col: C('#4a2e1e') });
  b.box(xFront + 0.04, 3.0, -14.4, 0.16, 0.36, 4.4, { col: C('#4a2e1e') });
  gb.quad([xFront, 2.84, -16.2], [xFront, 2.84, -13.72], [xFront, yF+0.52, -13.72], [xFront, yF+0.52, -16.2], { group: true, mode: 4, param: 0.12, col: C('#ffe8f0') });
  gb.quad([xFront, 2.84, -13.36], [xFront, 2.84, -12.32], [xFront, yF, -12.32], [xFront, yF, -13.36], { group: true, mode: 4, param: 0.12, col: C('#ffe8f0') });

  // Flower shop neon/pink sign
  b.box(xFront - 0.08, 3.46, -14.4, 0.24, 0.86, 3.5, { col: C('#22151c') });
  b.quad([xFront - 0.205, 3.85, -16.1], [xFront - 0.205, 3.85, -12.7], [xFront - 0.205, 3.07, -12.7], [xFront - 0.205, 3.07, -16.1], {
    tex: T('neon_flower'), mode: 2, param: 2.1, col: C('#ffffff')
  });

  // Outdoor flower ladder stand on sidewalk by wall + big flower buckets
  {
    const fx = 5.16, fz = -12.78;
    for (let tier = 0; tier < 3; tier++) {
      b.box(fx + tier*0.06 - 0.08, 0.3 + tier*0.28, fz, 0.26, 0.04, 0.9, { col: C('#9c7448'), param: 0.6 });
      for (let k = 0; k < 3; k++) {
        const pz = fz - 0.28 + k*0.28;
        const yy = 0.32 + tier*0.28;
        b.cyl(fx - 0.08 + tier*0.06, yy, pz, fx - 0.08 + tier*0.06, yy + 0.12, pz, 0.06, 0.085, 8, { col: C('#c4744c'), occ: false });
        blob(b, fx - 0.08 + tier*0.06, yy + 0.18, pz, 0.11, 0.1, 0.11, C('#285e2e'), C('#45843e'), { mode: 6, noise: 0.15, nu: 6, nv: 4 });
      }
    }
    flowerBucket(b, 4.85, 0.12, -12.28, C('#ffd34d'), 1.2, 0.16);
    flowerBucket(b, 4.85, 0.12, -12.62, C('#ff7da8'), 1.15, 0.16);
  }

  // Upper 2F (y 3.9..7.2) cream facade, French windows, wrought-iron balcony with flowers
  b.box(8.05, 5.55, -14.4, 5.1, 3.3, 4.4, { col: C('#d8cfc4'), param: 0.85 });
  for (const wz of [-15.4, -14.4, -13.4]) {
    facadeWindow(b, 5.49, 5.5, wz, 0.72, 1.45, -Math.PI/2, { winType: wz === -14.4 ? 0 : 4, frameCol: C('#3d3028'), sillCol: C('#e8e2d8') });
  }
  // narrow wrought iron balcony rail across
  b.box(5.32, 4.68, -14.4, 0.32, 0.05, 3.2, { col: C('#2d2a28') });
  b.box(5.16, 5.25, -14.4, 0.04, 0.04, 3.2, { col: C('#2d2a28') });
  for (let k = 0; k < 17; k++) b.box(5.16, 4.96, -15.95 + k*0.194, 0.025, 0.56, 0.025, { col: C('#2d2a28'), occ: false });
  // flower boxes hanging on balcony with pink blooms
  for (const fz of [-15.2, -13.6]) {
    b.box(5.24, 4.82, fz, 0.24, 0.18, 0.95, { col: C('#8c4e2e'), occ: false });
    shrubBall(b, 5.24, 4.88, fz, 0.2);
    b.sphere(5.2, 5.05, fz - 0.2, 0.06, 0.05, 0.06, 6, 4, { col: C('#f26d9d'), mode: 6, occ: false });
    b.sphere(5.2, 5.06, fz + 0.22, 0.06, 0.05, 0.06, 6, 4, { col: C('#f26d9d'), mode: 6, occ: false });
  }
  // cornice roof trim
  b.box(8.05, 7.3, -14.4, 5.3, 0.2, 4.6, { col: C('#6e6660') });
  // background mass above flower shop to match neighbor height? Keep 7.2 low charming 2-story contrast.
  addLight(4.75, 2.4, -14.6, '#ffb4c8', 2.4, 7.5, 0.5);
}

// ============================================================================
// 5. 鲜果坊 Fruit Shop (west facade x=5.5 facing -X, z -20.5..-16.6)
// ============================================================================
function fruitPile(b, cx, y, cz, col, r = 0.05, nBase = 4) {
  // pyramid stack of fruit spheres
  for (let layer = 0; layer < nBase - 1; layer++) {
    const n = nBase - layer;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const fx = cx + (i - (n-1)/2)*r*1.85, fz = cz + (j - (n-1)/2)*r*1.85;
        b.sphere(fx, y + r*0.85 + layer*r*1.55, fz, r, r, r, 6, 4, { col, param: 0.3, occ: false });
      }
    }
  }
}

function buildFruitShop(b, gb, gGround) {
  const z0 = -20.5, z1 = -16.6, yF = 0.13, xFront = 5.5;
  addFlatPoly(gGround, [[xFront,z0],[11.0,z0],[11.0,z1],[xFront,z1]], yF, { mode: 9 });
  b.box(10.8, 1.6, (z0+z1)/2, 0.2, 3.1, 3.9, { col: C('#e4d8c4'), param: 0.85 });
  b.box(8.2, 3.05, (z0+z1)/2, 5.2, 0.14, 3.9, { col: C('#f0e6d4') });
  // hanging bulb string inside shop (wire + warm bulbs)
  b.cyl(5.8, 2.85, -19.8, 5.8, 2.85, -17.0, 0.008, 0.008, 4, { col: C('#222'), occ: false });
  for (let k = 0; k < 5; k++) {
    const lz = -19.6 + k*0.62;
    b.sphere(5.8, 2.8, lz, 0.055, 0.065, 0.055, 8, 6, { mode: 5, col: C('#ffe2a8'), emi: C('#ffcf70', 4.2), param: 0, occ: false });
  }
  // interior sloped fruit racks along back wall
  const fCols = [C('#ff8c1a'), C('#e83324'), C('#a8d838'), C('#7b3fb5'), C('#ffd02b'), C('#2e8a3e')];
  for (let k = 0; k < 5; k++) {
    const fz = -19.85 + k*0.7;
    b.box(6.4, yF + 0.5, fz, 0.75, 1.0, 0.62, { col: C('#b58c58'), param: 0.6 });
    fruitPile(b, 6.4, yF + 1.0, fz, fCols[k % 6], 0.048, 4);
  }

  // Facade posts & awning & orange lit sign
  for (const pz of [z0 + 0.08, -17.5, z1 - 0.08]) b.box(xFront + 0.05, 1.6, pz, 0.2, 3.1, 0.16, { col: C('#5c432c') });
  b.box(xFront + 0.05, 3.05, (z0+z1)/2, 0.22, 0.26, 3.9, { col: C('#5c432c') });
  b.box(xFront - 0.08, 3.46, -18.55, 0.24, 0.76, 3.3, { col: C('#fff4dc') });
  b.quad([xFront - 0.205, 3.8, -20.14], [xFront - 0.205, 3.8, -16.96], [xFront - 0.205, 3.12, -16.96], [xFront - 0.205, 3.12, -20.14], {
    tex: T('light_fruit'), mode: 2, param: 1.25, col: C('#ffffff')
  });
  // Awning orange stripes projecting toward sidewalk
  b.pushMat(M4.trs(5.12, 2.98, -18.55));
  b.box(0, 0, 0, 0.76, 0.05, 3.7, { col: C('#ff8a1e'), param: 0.4 });
  b.pop();

  // Outdoor fruit stalls on sidewalk by wall (wooden bins + foam boxes + watermelons + hanging grapes)
  {
    const bx = 5.05;
    for (let i = 0; i < 3; i++) {
      const fz = -19.7 + i*1.05;
      // wooden bin box
      b.box(bx, 0.46, fz, 0.75, 0.68, 0.95, { col: C('#a87e4e'), param: 0.6 });
      b.box(bx, 0.78, fz, 0.72, 0.05, 0.92, { col: C('#8c6438') });
      fruitPile(b, bx - 0.1, 0.8, fz - 0.2, fCols[(i*2)%6], 0.048, 3);
      fruitPile(b, bx - 0.1, 0.8, fz + 0.22, fCols[(i*2+1)%6], 0.048, 3);
      // foam box stack beside
      b.box(5.18, 0.98, fz + 0.42, 0.42, 0.28, 0.32, { col: C('#f2f4f6'), param: 0.7, occ: false });
    }
    // watermelons row on ground near door
    for (let k = 0; k < 5; k++) {
      const wz = -17.75 - k*0.24;
      b.sphere(4.95, 0.26, wz, 0.13, 0.12, 0.15, 10, 6, { col: C('#245c2a'), param: 0.25 });
      b.torus(4.95, 0.26, wz, 0.125, 0.012, 10, 4, { axis: 'z', col: C('#6ca848'), occ: false });
    }
    // hanging grape clusters from awning bar
    b.cyl(4.88, 2.55, -20.0, 4.88, 2.55, -19.0, 0.015, 0.015, 6, { col: C('#6e4c2e'), occ: false });
    for (let k = 0; k < 4; k++) {
      const gz = -19.9 + k*0.28;
      b.cyl(4.88, 2.55, gz, 4.88, 2.32, gz, 0.004, 0.004, 4, { col: C('#4e7a32'), occ: false });
      for (let m = 0; m < 9; m++) {
        const a = m*2.4, rr = 0.035*(1 - m*0.06);
        b.sphere(4.88 + Math.cos(a)*rr, 2.31 - m*0.025, gz + Math.sin(a)*rr, 0.024, 0.024, 0.024, 6, 4, { col: C('#5e2e82'), param: 0.3, occ: false });
      }
    }
  }

  // Upper 2~3F simple apartments (y 3.8..8.6)
  b.box(8.05, 6.2, -18.55, 5.1, 4.8, 3.9, { col: C('#9aa0a6'), param: 0.85 });
  for (const yy of [5.2, 7.4]) {
    for (const wz of [-19.7, -18.5, -17.3]) facadeWindow(b, 5.48, yy, wz, 0.85, 1.2, -Math.PI/2);
    acUnit(b, 5.3, yy - 0.38, -17.95, -Math.PI/2);
  }
  addLight(4.8, 2.4, -18.6, '#ffb85c', 2.2, 7.0, 0.5);

  // Rooftop signage & skyline neon fill for north-east backdrop
  // Back buildings deeper in NE block (x 11.8..20.5, z -20.5..-7.5): urban backdrop towers
  const towers = [
    [15.0, -14.5, 8.0, 11.5, 13.2, C('#565e6b')],
    [18.4, -9.2, 4.2, 7.5, 10.8, C('#6b665f')],
    [14.8, -19.0, 9.0, 3.4, 11.5, C('#5e6672')],
    [18.4, -17.2, 4.2, 6.4, 14.6, C('#4f5763')],
  ];
  for (const [tx, tz, tw, td, th, tc] of towers) {
    b.box(tx, th/2 + 0.06, tz, tw, th, td, { col: tc, param: 0.85 });
    b.box(tx, th + 0.15, tz, tw + 0.1, 0.3, td + 0.1, { col: scaleC(tc, 0.7) });
    // windows on west & south faces
    const xw = tx - tw/2 - 0.01, zs = tz + td/2 + 0.01;
    for (let y = 1.8; y < th - 1.2; y += 2.5) {
      for (let z = tz - td/2 + 1.1; z < tz + td/2 - 0.8; z += 1.8) {
        facadeWindow(b, xw, y, z, 0.95, 1.3, -Math.PI/2);
      }
      for (let x = tx - tw/2 + 1.1; x < tx + tw/2 - 0.8; x += 1.8) {
        facadeWindow(b, x, y, zs, 0.95, 1.3, 0);
      }
    }
    // rooftop red aviation beacon light
    b.sphere(tx + tw*0.35, th + 0.55, tz + td*0.3, 0.1, 0.1, 0.1, 8, 6, { mode: 5, col: C('#ff2a20'), emi: C('#ff2418', 4.0), param: 0, occ: false });
    b.cyl(tx + tw*0.35, th + 0.3, tz + td*0.3, tx + tw*0.35, th + 0.5, tz + td*0.3, 0.05, 0.05, 6, { col: C('#333') });
  }
}



