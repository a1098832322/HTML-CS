// ==== 02_geometry.js ====
// ============================================================================
// 02 GEOMETRY BUILDER + baked voxel AO
// Vertex layout (16 floats):
//  px py pz | nx ny nz | r g b | er eg eb | u v | mode param
// Modes:
//  0 = solid PBR-ish (param = roughness)
//  1 = texture albedo (param = roughness)
//  2 = colored lit texture (emissive = tex * param; albedo dim)
//  3 = (reserved) / plaque lit: tex albedo + aEmi glow
//  4 = glass (transparent batch; param = alpha)
//  5 = pure emissive (unlit, color = aEmi or aCol*param)
//  6 = foliage / cloth two-sided with gentle wind sway in VS (param = roughness)
//  7 = texture + wind sway cloth (color = aCol*tex, emissive = aEmi*tex)
//  8 = volumetric light cone (additive FX)
//  9 = eave rain water curtain (additive FX)
// ============================================================================

function earClip(pts) {
  // pts: [[x,z], ...] simple polygon. Returns triangle index triples.
  const n = pts.length;
  if (n < 3) return [];
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(i);
  let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0]*b[1] - b[0]*a[1]; }
  const ccw = area > 0;
  const tris = [];
  const cross = (o, a, b) => (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0]);
  let guard = 0;
  while (idx.length > 3 && guard++ < n * n + 50) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i + idx.length - 1) % idx.length], i1 = idx[i], i2 = idx[(i + 1) % idx.length];
      const a = pts[i0], b = pts[i1], c = pts[i2];
      const cr = cross(a, b, c);
      if (ccw ? cr <= 1e-9 : cr >= -1e-9) continue;
      let inside = false;
      for (let j = 0; j < idx.length; j++) {
        const ij = idx[j];
        if (ij === i0 || ij === i1 || ij === i2) continue;
        const p = pts[ij];
        const c1 = cross(a, b, p), c2 = cross(b, c, p), c3 = cross(c, a, p);
        const cond = ccw ? (c1 > 0 && c2 > 0 && c3 > 0) : (c1 < 0 && c2 < 0 && c3 < 0);
        if (cond) { inside = true; break; }
      }
      if (!inside) { tris.push(i0, i1, i2); idx.splice(i, 1); clipped = true; break; }
    }
    if (!clipped) { // fallback fan for degenerate sliver
      tris.push(idx[0], idx[1], idx[2]); idx.splice(1, 1);
    }
  }
  if (idx.length === 3) tris.push(idx[0], idx[1], idx[2]);
  return tris;
}

const FLOATS_PER_VERT = 16;

class Batch {
  constructor(name = 'batch') {
    this.name = name;
    this.cap = 1024 * 1024; // floats
    this.data = new Float32Array(this.cap);
    this.nFloats = 0;
    this.icap = 65536;
    this.idx = new Uint32Array(this.icap);
    this.nIdx = 0;
    // state
    this.col = C('#ffffff');
    this.emi = [0, 0, 0];
    this.mode = 0;
    this.param = 0.75;
    this.tex = null; // {u0,u1,vt,vb}
    this.mat = M4.ident();
    this.matStack = [];
    this.occ = [];   // AABBs for AO
    this.groups = []; // for transparent sorting: {start, count, cx, cy, cz}
  }
  use(col, mode = 0, param = 0.75) {
    if (col) this.col = typeof col === 'string' || (Array.isArray(col) && col.length > 3) ? C(col) : (typeof col[0] === 'number' && col.length === 3 && col[0] <= 1.0001 && col[1] <= 1.0001 && col[2] <= 1.0001 ? col : C(col));
    this.mode = mode; this.param = param; this.emi = [0, 0, 0]; this.tex = null;
    return this;
  }
  // simpler explicit setters
  set(colArr, mode = 0, param = 0.75, emiArr = null, texObj = null) {
    this.col = colArr; this.mode = mode; this.param = param;
    this.emi = emiArr || [0, 0, 0]; this.tex = texObj;
    return this;
  }
  em(colArr, k = 1) { this.emi = [colArr[0]*k, colArr[1]*k, colArr[2]*k]; return this; }
  pushMat(m) { this.matStack.push(this.mat); this.mat = m ? M4.mul(this.mat, m) : this.mat; return this; }
  pushTRS(tx, ty, tz, rx = 0, ry = 0, rz = 0) { this.matStack.push(this.mat); this.mat = M4.mul(this.mat, M4.trs(tx, ty, tz, rx, ry, rz)); return this; }
  pop() { if (this.matStack.length) this.mat = this.matStack.pop(); return this; }

  addVert(x, y, z, nx, ny, nz, u, v, colOverride = null, applyMat = true) {
    let px = x, py = y, pz = z, tnx = nx, tny = ny, tnz = nz;
    const m = applyMat ? this.mat : null;
    if (m) {
      px = m[0]*x + m[4]*y + m[8]*z + m[12];
      py = m[1]*x + m[5]*y + m[9]*z + m[13];
      pz = m[2]*x + m[6]*y + m[10]*z + m[14];
      // inverse-transpose approx for rotation+scale
      const l0 = m[0]*m[0]+m[1]*m[1]+m[2]*m[2] || 1;
      const l1 = m[4]*m[4]+m[5]*m[5]+m[6]*m[6] || 1;
      const l2 = m[8]*m[8]+m[9]*m[9]+m[10]*m[10] || 1;
      const ax = nx/l0, ay = ny/l1, az = nz/l2;
      tnx = m[0]*ax + m[4]*ay + m[8]*az;
      tny = m[1]*ax + m[5]*ay + m[9]*az;
      tnz = m[2]*ax + m[6]*ay + m[10]*az;
    }
    const nl = Math.hypot(tnx, tny, tnz) || 1;
    if (this.nFloats + FLOATS_PER_VERT > this.cap) {
      this.cap *= 2;
      const nd = new Float32Array(this.cap); nd.set(this.data); this.data = nd;
    }
    const d = this.data, i = this.nFloats, c = colOverride || this.col;
    d[i]=px; d[i+1]=py; d[i+2]=pz;
    d[i+3]=tnx/nl; d[i+4]=tny/nl; d[i+5]=tnz/nl;
    d[i+6]=c[0]; d[i+7]=c[1]; d[i+8]=c[2];
    d[i+9]=this.emi[0]; d[i+10]=this.emi[1]; d[i+11]=this.emi[2];
    d[i+12]=u; d[i+13]=v; d[i+14]=this.mode; d[i+15]=this.param;
    this.nFloats += FLOATS_PER_VERT;
    return (i / FLOATS_PER_VERT) | 0;
  }
  addIdx(a, b, c) {
    if (this.nIdx + 3 > this.icap) {
      this.icap *= 2;
      const ni = new Uint32Array(this.icap); ni.set(this.idx); this.idx = ni;
    }
    this.idx[this.nIdx++] = a; this.idx[this.nIdx++] = b; this.idx[this.nIdx++] = c;
  }
  markGroup(startIdx, ptsForCentroid) {
    if (!ptsForCentroid || !ptsForCentroid.length) return;
    let cx = 0, cy = 0, cz = 0;
    for (const p of ptsForCentroid) { const q = this.mat && this._inMat(p) ? this._xform(p) : p; cx += q[0]; cy += q[1]; cz += q[2]; }
    const n = ptsForCentroid.length;
    this.groups.push({ start: startIdx, count: this.nIdx - startIdx, cx: cx/n, cy: cy/n, cz: cz/n });
  }
  _inMat() { return true; }
  _xform(p) { return M4.xform(this.mat, p[0], p[1], p[2]); }
  worldPos(x, y, z) { return M4.xform(this.mat, x, y, z); }
  regOcc(minX, minY, minZ, maxX, maxY, maxZ) {
    // transform 8 corners to world AABB
    const m = this.mat;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < 8; i++) {
      const x = (i & 1) ? maxX : minX, y = (i & 2) ? maxY : minY, z = (i & 4) ? maxZ : minZ;
      const wx = m[0]*x + m[4]*y + m[8]*z + m[12];
      const wy = m[1]*x + m[5]*y + m[9]*z + m[13];
      const wz = m[2]*x + m[6]*y + m[10]*z + m[14];
      if (wx < x0) x0 = wx; if (wx > x1) x1 = wx;
      if (wy < y0) y0 = wy; if (wy > y1) y1 = wy;
      if (wz < z0) z0 = wz; if (wz > z1) z1 = wz;
    }
    if (x1 - x0 > 48 || z1 - z0 > 48) return; // skip giant ground planes
    this.occ.push([x0, y0, z0, x1, y1, z1]);
  }

  // Box centered at (cx, cy, cz), size (sx, sy, sz)
  // opts: {col, emi, mode, param, tex, topCol, faceCols:[6], skipBottom, skipTop, occ, group, ry, rx, rz}
  box(cx, cy, cz, sx, sy, sz, opts = {}) {
    const sMat = (opts.rx || opts.ry || opts.rz) ? M4.mul(this.mat, M4.trs(cx, cy, cz, opts.rx||0, opts.ry||0, opts.rz||0)) : this.mat;
    const localOffset = !(opts.rx || opts.ry || opts.rz);
    const prevMat = this.mat;
    if (!localOffset) this.mat = sMat;
    const hx = sx/2, hy = sy/2, hz = sz/2;
    const x0 = localOffset ? cx - hx : -hx, x1 = localOffset ? cx + hx : hx;
    const y0 = localOffset ? cy - hy : -hy, y1 = localOffset ? cy + hy : hy;
    const z0 = localOffset ? cz - hz : -hz, z1 = localOffset ? cz + hz : hz;
    const t = opts.tex || this.tex;
    const faces = [
      [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[1,0,0]],   // +X (0)
      [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0]],  // -X (1)
      [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],[0,1,0]],   // +Y (2)
      [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0]],  // -Y (3)
      [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1]],   // +Z (4)
      [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[0,0,-1]],  // -Z (5)
    ];
    const groupIdx0 = this.nIdx;
    const quadIdx0 = this.nIdx;
    for (let f = 0; f < 6; f++) {
      if ((f === 3 && opts.skipBottom) || (f === 2 && opts.skipTop)) continue;
      if (opts.onlyFace !== undefined && opts.onlyFace !== f) continue;
      const F = faces[f];
      const uvs = t ? [t.u0,t.vb, t.u1,t.vb, t.u1,t.vt, t.u0,t.vt] : [0,0,1,0,1,1,0,1];
      const savedMode = this.mode, savedCol = this.col, savedParam = this.param, savedTex = this.tex;
      let c = this.col, mode = this.mode, prm = this.param, tx = t;
      if (opts.faceCols && opts.faceCols[f]) { c = opts.faceCols[f]; tx = null; mode = 0; }
      if (f === 2 && opts.topCol) { c = opts.topCol; if (!opts.texTop) { tx = null; mode = 0; } }
      if (opts.tex && opts.texOnFaceOnly !== undefined && opts.texOnFaceOnly !== f) { tx = null; mode = 0; }
      this.col = c; this.mode = mode; this.param = prm; this.tex = tx;
      const base = this.nIdx;
      for (let k = 0; k < 4; k++) {
        this.addVert(F[k][0], F[k][1], F[k][2], F[4][0], F[4][1], F[4][2], uvs[k*2], uvs[k*2+1]);
      }
      this.addIdx(base, base+1, base+2); this.addIdx(base, base+2, base+3);
      void quadIdx0;
    }
    this.col = opts._oldCol || this.col;
    this.mode = savedOr(opts.mode, this.mode);
    // restore batch state
    if (opts.tex) { /* leave caller state clean below */ }
    // restore from saved vars via closure fallback:
    this._restoreAfterBox(prevMat, localOffset);
    if (opts.occ !== false && this.mode !== 4) {
      this.regOcc(x0, y0, z0, x1, y1, z1);
    }
    if (opts.group) {
      this.groups.push({ start: groupIdx0, count: this.nIdx - groupIdx0, cx, cy, cz, local: !localOffset, _mat: this.mat.slice() });
    }
  }
  _restoreAfterBox() {}

  quad(p0, p1, p2, p3, opts = {}) {
    // p0 top-left, p1 top-right, p2 bottom-right, p3 bottom-left
    const g0 = this.nIdx;
    const mode = opts.mode !== undefined ? opts.mode : this.mode;
    const col = opts.col || this.col;
    const emi = opts.emi || this.emi;
    const prm = opts.param !== undefined ? opts.param : this.param;
    const tex = opts.tex !== undefined ? opts.tex : this.tex;
    const om = this.mode, oc = this.col, oe = this.emi, op = this.param, ot = this.tex;
    this.mode = mode; this.col = col; this.emi = emi; this.param = prm; this.tex = tex;
    const t = tex;
    const uv = opts.uv || (t ? [t.u0,t.vt, t.u1,t.vt, t.u1,t.vb, t.u0,t.vb] : [0,0,1,0,1,1,0,1]);
    const e1 = [p1[0]-p0[0], p1[1]-p0[1], p1[2]-p0[2]];
    const e2 = [p3[0]-p0[0], p3[1]-p0[1], p3[2]-p0[2]];
    let nx = e1[1]*e2[2] - e1[2]*e2[1], ny = e1[2]*e2[0] - e1[0]*e2[2], nz = e1[0]*e2[1] - e1[1]*e2[0];
    const pts = [p0, p1, p2, p3];
    const base = this.nFloats / FLOATS_PER_VERT | 0;
    for (let i = 0; i < 4; i++) {
      this.addVert(pts[i][0], pts[i][1], pts[i][2], nx, ny, nz, uv[i*2], uv[i*2+1]);
    }
    this.addIdx(base, base+1, base+2); this.addIdx(base, base+2, base+3);
    this.mode = om; this.col = oc; this.emi = oe; this.param = op; this.tex = ot;
    if (opts.group) this.groups.push({ start: g0, count: this.nIdx - g0, _pts: pts.slice(), _mat: this.mat.slice() });
  }

  // arbitrary quad with explicit normals direction check
  poly(pts3d, nx, ny, nz, opts = {}) {
    const om = this.mode, oc = this.col, oe = this.emi, op = this.param, ot = this.tex;
    if (opts.mode !== undefined) this.mode = opts.mode;
    if (opts.col) this.col = opts.col;
    if (opts.emi) this.emi = opts.emi;
    if (opts.param !== undefined) this.param = opts.param;
    if (opts.tex !== undefined) this.tex = opts.tex;
    const t = this.tex;
    const n = pts3d.length;
    const base = (this.nFloats / FLOATS_PER_VERT) | 0;
    // planar uv projection
    for (let i = 0; i < n; i++) {
      let u = 0, v = 0;
      if (t) {
        u = (i % n) / n; v = 0.5;
      }
      this.addVert(pts3d[i][0], pts3d[i][1], pts3d[i][2], nx, ny, nz, u, v);
    }
    const tris = opts.noTris ? [] : earClip(pts3d.map(p => [p[0], p[2]]));
    void tris;
    for (let i = 1; i < n - 1; i++) this.addIdx(base, base + i, base + i + 1);
    this.mode = om; this.col = oc; this.emi = oe; this.param = op; this.tex = ot;
  }

  // Cylinder / cone frustum from bottom point to top point
  cyl(x0, y0, z0, x1, y1, z1, r0, r1, segs = 12, opts = {}) {
    const g0 = this.nIdx;
    const om = this.mode, oc = this.col, oe = this.emi, op = this.param, ot = this.tex;
    if (opts.mode !== undefined) this.mode = opts.mode;
    if (opts.col) this.col = opts.col;
    if (opts.emi) this.emi = opts.emi;
    if (opts.param !== undefined) this.param = opts.param;
    if (opts.tex !== undefined) this.tex = opts.tex;
    const t = this.tex;
    const dx = x1-x0, dy = y1-y0, dz = z1-z0;
    const len = Math.hypot(dx, dy, dz) || 1e-6;
    const ax = dx/len, ay = dy/len, az = dz/len;
    // tangent basis
    let ux = -az, uy = 0, uz = ax;
    if (Math.hypot(ux, uy, uz) < 1e-4) { ux = 1; uy = 0; uz = 0; }
    const ul = Math.hypot(ux, uy, uz); ux/=ul; uy/=ul; uz/=ul;
    const vx = ay*uz - az*uy, vy = az*ux - ax*uz, vz = ax*uy - ay*ux;
    const slope = (r0 - r1) / len;
    const base = (this.nFloats / FLOATS_PER_VERT) | 0;
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * TAU, c = Math.cos(th), s = Math.sin(th);
      const rx = c*ux + s*vx, ry = c*uy + s*vy, rz = c*uz + s*vz;
      let nx = rx + ax*slope, ny = ry + ay*slope, nz = rz + az*slope;
      const nl = Math.hypot(nx, ny, nz) || 1; nx/=nl; ny/=nl; nz/=nl;
      const u = t ? lerp(t.u0, t.u1, i/segs) : i/segs;
      this.addVert(x0 + rx*r0, y0 + ry*r0, z0 + rz*r0, nx, ny, nz, u, t ? t.vt : 1);
      this.addVert(x1 + rx*r1, y1 + ry*r1, z1 + rz*r1, nx, ny, nz, u, t ? t.vb : 0);
    }
    for (let i = 0; i < segs; i++) {
      const a = base + i*2, b = base + i*2 + 1, c = base + i*2 + 2, d = base + i*2 + 3;
      this.addIdx(a, c, b); this.addIdx(b, c, d);
    }
    const capTop = opts.capTop !== false, capBot = opts.capBottom !== false;
    if (capTop && r1 > 0.0005) {
      const ct = (this.nFloats / FLOATS_PER_VERT) | 0;
      this.addVert(x1, y1, z1, ax, ay, az, t ? (t.u0+t.u1)/2 : 0.5, t ? (t.vt+t.vb)/2 : 0.5);
      for (let i = 0; i <= segs; i++) {
        const th = (i/segs)*TAU, cs = Math.cos(th), sn = Math.sin(th);
        this.addVert(x1 + (cs*ux+sn*vx)*r1, y1 + (cs*uy+sn*vy)*r1, z1 + (cs*uz+sn*vz)*r1, ax, ay, az, 0.5, 0.5);
      }
      for (let i = 0; i < segs; i++) this.addIdx(ct, ct + 1 + i, ct + 2 + i);
    }
    if (capBot && r0 > 0.0005) {
      const cb = (this.nFloats / FLOATS_PER_VERT) | 0;
      this.addVert(x0, y0, z0, -ax, -ay, -az, 0.5, 0.5);
      for (let i = 0; i <= segs; i++) {
        const th = (i/segs)*TAU, cs = Math.cos(th), sn = Math.sin(th);
        this.addVert(x0 + (cs*ux+sn*vx)*r0, y0 + (cs*uy+sn*vy)*r0, z0 + (cs*uz+sn*vz)*r0, -ax, -ay, -az, 0.5, 0.5);
      }
      for (let i = 0; i < segs; i++) this.addIdx(cb, cb + 2 + i, cb + 1 + i);
    }
    this.mode = om; this.col = oc; this.emi = oe; this.param = op; this.tex = ot;
    if (opts.occ !== false && this.mode !== 4) {
      const rmax = Math.max(r0, r1);
      this.regOcc(Math.min(x0,x1)-rmax, Math.min(y0,y1), Math.min(z0,z1)-rmax, Math.max(x0,x1)+rmax, Math.max(y0,y1), Math.max(z0,z1)+rmax);
    }
    if (opts.group) this.groups.push({ start: g0, count: this.nIdx - g0, _cyl: [x0,y0,z0,x1,y1,z1], _mat: this.mat.slice() });
  }

  sphere(cx, cy, cz, rx, ry, rz, segs = 12, rings = 8, opts = {}) {
    const om = this.mode, oc = this.col, oe = this.emi, op = this.param, ot = this.tex;
    if (opts.mode !== undefined) this.mode = opts.mode;
    if (opts.col) this.col = opts.col;
    if (opts.emi) this.emi = opts.emi;
    if (opts.param !== undefined) this.param = opts.param;
    if (opts.tex !== undefined) this.tex = opts.tex;
    const t = this.tex;
    const nzAmt = opts.noise || 0, seed = opts.seed || 1;
    const disp = (px, py, pz) => {
      if (!nzAmt) return 1;
      return 1 + nzAmt * (Math.sin(px*4.3 + seed)*Math.cos(py*5.1 + seed*2) + 0.5*Math.sin(pz*7.3 - seed) + 0.4*Math.cos(py*9.1 + px*3.1));
    };
    const vert = (i, j) => {
      const v = j / rings, u = i / segs;
      const phi = (v - 0.5) * Math.PI, th = u * TAU;
      const cp = Math.cos(phi);
      let px = cp * Math.cos(th), py = Math.sin(phi), pz = cp * Math.sin(th);
      const d = disp(px, py, pz);
      return [cx + px*rx*d, cy + py*ry*d, cz + pz*rz*d, u, v];
    };
    const base = (this.nFloats / FLOATS_PER_VERT) | 0;
    for (let j = 0; j <= rings; j++) {
      for (let i = 0; i <= segs; i++) {
        const [x, y, z, u, v] = vert(i, j);
        // normal via finite differences on ellipsoid
        const eps = 0.01;
        const pA = vert(i + eps, j), pB = vert(i, j + eps);
        let ux = (pA[0]-x)/eps, uy = (pA[1]-y)/eps, uz = (pA[2]-z)/eps;
        let vx = (pB[0]-x)/eps, vy = (pB[1]-y)/eps, vz = (pB[2]-z)/eps;
        let nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
        let nl = Math.hypot(nx, ny, nz) || 1;
        // ensure outward
        if (nx*(x-cx) + ny*(y-cy) + nz*(z-cz) < 0) nl = -nl;
        this.addVert(x, y, z, nx/nl, ny/nl, nz/nl, t ? lerp(t.u0, t.u1, u) : u, t ? lerp(t.vb, t.vt, v) : 1 - v);
      }
    }
    const row = segs + 1;
    for (let j = 0; j < rings; j++) {
      for (let i = 0; i < segs; i++) {
        const a = base + j*row + i, b = a + 1, c = a + row, d = c + 1;
        this.addIdx(a, b, c); this.addIdx(b, d, c);
      }
    }
    this.mode = om; this.col = oc; this.emi = oe; this.param = op; this.tex = ot;
    if (opts.occ !== false && this.mode !== 4) {
      const rmax = Math.max(rx, ry, rz);
      this.regOcc(cx-rx, cy-ry, cz-rz, cx+rx, cy+ry, cz+rz);
      void rmax;
    }
  }

  // profile: [[r, y, v?], ...] revolved around local Y at (cx,cy,cz)
  lathe(profile, cx, cy, cz, segs = 16, opts = {}) {
    const om = this.mode, oc = this.col, oe = this.emi, op = this.param, ot = this.tex;
    if (opts.mode !== undefined) this.mode = opts.mode;
    if (opts.col) this.col = opts.col;
    if (opts.emi) this.emi = opts.emi;
    if (opts.param !== undefined) this.param = opts.param;
    if (opts.tex !== undefined) this.tex = opts.tex;
    const t = this.tex;
    const base = (this.nFloats / FLOATS_PER_VERT) | 0;
    const P = profile.length;
    const totalH = Math.max(1e-5, profile[P-1][1] - profile[0][1]);
    for (let j = 0; j < P; j++) {
      const [r, y, vv] = profile[j];
      // profile tangent
      const j0 = Math.max(0, j - 1), j1 = Math.min(P - 1, j + 1);
      const dr = profile[j1][0] - profile[j0][0], dy = profile[j1][1] - profile[j0][1];
      const nr = dy, ny = -dr; // outward normal for profile going upward (dr,dy): tangent (dr,0,dy)-> normal (dy, -dr)? in (r,y) plane normal is (dy, -dr) rotated check below
      const v = vv !== undefined ? vv : (y - profile[0][1]) / totalH;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs, th = u * TAU, cs = Math.cos(th), sn = Math.sin(th);
        let nX = nr*cs, nY = ny, nZ = nr*sn;
        // ensure outward from axis when normal radial component mismatches
        const nl = Math.hypot(nX, nY, nZ) || 1;
        this.addVert(cx + r*cs, cy + y, cz + r*sn, nX/nl, nY/nl, nZ/nl, t ? lerp(t.u0, t.u1, u) : u, t ? lerp(t.vb, t.vt, v) : v);
      }
    }
    const row = segs + 1;
    for (let j = 0; j < P - 1; j++) {
      for (let i = 0; i < segs; i++) {
        const a = base + j*row + i, b = a + 1, c = a + row, d = c + 1;
        this.addIdx(a, c, b); this.addIdx(b, c, d);
      }
    }
    this.mode = om; this.col = oc; this.emi = oe; this.param = op; this.tex = ot;
  }

  torus(cx, cy, cz, R, r, segsR = 20, segr = 8, opts = {}) {
    const om = this.mode, oc = this.col, oe = this.emi, op = this.param, ot = this.tex;
    if (opts.mode !== undefined) this.mode = opts.mode;
    if (opts.col) this.col = opts.col;
    if (opts.param !== undefined) this.param = opts.param;
    const axis = opts.axis || 'y';
    const base = (this.nFloats / FLOATS_PER_VERT) | 0;
    for (let i = 0; i <= segsR; i++) {
      const u = (i/segsR)*TAU, cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j <= segr; j++) {
        const v = (j/segr)*TAU, cv = Math.cos(v), sv = Math.sin(v);
        let x, y, z, nx, ny, nz;
        const rr = R + r*cv;
        if (axis === 'y') { x = rr*cu; y = r*sv; z = rr*su; nx = cv*cu; ny = sv; nz = cv*su; }
        else if (axis === 'z') { x = rr*cu; y = rr*su; z = r*sv; nx = cv*cu; ny = cv*su; nz = sv; }
        else { x = r*sv; y = rr*cu; z = rr*su; nx = sv; ny = cv*cu; nz = cv*su; }
        this.addVert(cx + x, cy + y, cz + z, nx, ny, nz, i/segsR, j/segr);
      }
    }
    const row = segr + 1;
    for (let i = 0; i < segsR; i++) {
      for (let j = 0; j < segr; j++) {
        const a = base + i*row + j, b = a + row, c = a + 1, d = b + 1;
        this.addIdx(a, b, c); this.addIdx(c, b, d);
      }
    }
    this.mode = om; this.col = oc; this.emi = oe; this.param = op; this.tex = ot;
  }

  // parametric surface: fn(u,v) -> [x,y,z] for u,v in [0,1]
  surface(nu, nv, fn, opts = {}) {
    const om = this.mode, oc = this.col, oe = this.emi, op = this.param, ot = this.tex;
    if (opts.mode !== undefined) this.mode = opts.mode;
    if (opts.col) this.col = opts.col;
    if (opts.emi) this.emi = opts.emi;
    if (opts.param !== undefined) this.param = opts.param;
    if (opts.tex !== undefined) this.tex = opts.tex;
    const t = this.tex;
    const base = (this.nFloats / FLOATS_PER_VERT) | 0;
    const pts = [];
    for (let j = 0; j <= nv; j++) {
      pts.push([]);
      for (let i = 0; i <= nu; i++) pts[j].push(fn(i/nu, j/nv));
    }
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const p = pts[j][i];
        const pa = pts[j][Math.min(nu, i+1)], pb = pts[j][Math.max(0, i-1)];
        const pc = pts[Math.min(nv, j+1)][i], pd = pts[Math.max(0, j-1)][i];
        const ax = pa[0]-pb[0], ay = pa[1]-pb[1], az = pa[2]-pb[2];
        const bx = pc[0]-pd[0], by = pc[1]-pd[1], bz = pc[2]-pd[2];
        let nx = ay*bz - az*by, ny = az*bx - ax*bz, nz = ax*by - ay*bx;
        let nl = Math.hypot(nx, ny, nz) || 1; nx/=nl; ny/=nl; nz/=nl;
        if (opts.flipNormal) { nx=-nx; ny=-ny; nz=-nz; }
        if (opts.colFn) this.col = opts.colFn(i/nu, j/nv);
        this.addVert(p[0], p[1], p[2], nx, ny, nz, t ? lerp(t.u0, t.u1, i/nu) : i/nu, t ? lerp(t.vt, t.vb, j/nv) : j/nv);
      }
    }
    this.col = oc;
    const row = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j*row + i, b = a + 1, c = a + row, d = c + 1;
        if (opts.flipIdx) { this.addIdx(a, b, c); this.addIdx(b, d, c); }
        else { this.addIdx(a, c, b); this.addIdx(b, c, d); }
      }
    }
    this.mode = om; this.col = oc; this.emi = oe; this.param = op; this.tex = ot;
  }

  // Extrude a 2D polygon [[x,z],...] from y0 to y1
  extrudePoly(pts, y0, y1, opts = {}) {
    const om = this.mode, oc = this.col, oe = this.emi, op = this.param, ot = this.tex;
    if (opts.mode !== undefined) this.mode = opts.mode;
    if (opts.col) this.col = opts.col;
    if (opts.emi) this.emi = opts.emi;
    if (opts.param !== undefined) this.param = opts.param;
    if (opts.tex !== undefined) this.tex = opts.tex;
    const n = pts.length;
    // side walls
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i+1)%n];
      const dx = b[0]-a[0], dz = b[1]-a[1], l = Math.hypot(dx, dz) || 1;
      const nx = dz/l, nz = -dx/l;
      const base = (this.nFloats / FLOATS_PER_VERT) | 0;
      const t = this.tex;
      const u0 = t ? t.u0 : 0, u1 = t ? lerp(t.u0, t.u1, Math.min(1, l/4)) : 1;
      this.addVert(a[0], y0, a[1], nx, 0, nz, u0, t?t.vb:0);
      this.addVert(b[0], y0, b[1], nx, 0, nz, u1, t?t.vb:0);
      this.addVert(b[0], y1, b[1], nx, 0, nz, u1, t?t.vt:1);
      this.addVert(a[0], y1, a[1], nx, 0, nz, u0, t?t.vt:1);
      this.addIdx(base, base+2, base+1); this.addIdx(base, base+3, base+2);
      this.addIdx(base, base+1, base+2); this.addIdx(base, base+2, base+3); // double-sided walls for simplicity
    }
    // caps
    const capTris = (y, ny) => {
      const base = (this.nFloats / FLOATS_PER_VERT) | 0;
      for (let i = 0; i < n; i++) this.addVert(pts[i][0], y, pts[i][1], 0, ny, 0, 0.5, 0.5);
      // use earclip indices mapping carefully: compute once outside
    };
    void capTris;
    let area = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i+1)%n]; area += a[0]*b[1] - b[0]*a[1]; }
    const ccw = area > 0;
    // top
    if (opts.skipTop !== true) {
      const base = (this.nFloats / FLOATS_PER_VERT) | 0;
      for (let i = 0; i < n; i++) this.addVert(pts[i][0], y1, pts[i][1], 0, 1, 0, 0.5, 0.5);
      const tr = earClip(pts);
      for (let k = 0; k < tr.length; k += 3) {
        if (ccw) this.addIdx(base + tr[k], base + tr[k+2], base + tr[k+1]);
        else this.addIdx(base + tr[k], base + tr[k+1], base + tr[k+2]);
      }
    }
    if (opts.skipBottom !== true) {
      const base = (this.nFloats / FLOATS_PER_VERT) | 0;
      for (let i = 0; i < n; i++) this.addVert(pts[i][0], y0, pts[i][1], 0, -1, 0, 0.5, 0.5);
      const tr = earClip(pts);
      for (let k = 0; k < tr.length; k += 3) {
        if (ccw) this.addIdx(base + tr[k], base + tr[k+1], base + tr[k+2]);
        else this.addIdx(base + tr[k], base + tr[k+2], base + tr[k+1]);
      }
    }
    this.mode = om; this.col = oc; this.emi = oe; this.param = op; this.tex = ot;
    if (opts.occ !== false && this.mode !== 4) {
      let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9;
      for (const p of pts) { x0=Math.min(x0,p[0]); x1=Math.max(x1,p[0]); z0=Math.min(z0,p[1]); z1=Math.max(z1,p[1]); }
      this.regOcc(x0, y0, z0, x1, y1, z1);
    }
  }
}
function savedOr(a, b) { return a !== undefined ? a : b; }

// helper for flat horizontal polygon (any 3D height via pts3 [x,y,z]) with earclip in XZ
function addFlatPoly(b, ptsXZ, y, opts = {}) {
  const om = b.mode, oc = b.col, oe = b.emi, op = b.param, ot = b.tex;
  if (opts.mode !== undefined) b.mode = opts.mode;
  if (opts.col) b.col = opts.col;
  if (opts.emi) b.emi = opts.emi;
  if (opts.param !== undefined) b.param = opts.param;
  const base = (b.nFloats / FLOATS_PER_VERT) | 0;
  for (const p of ptsXZ) b.addVert(p[0], y, p[1], 0, opts.ny || 1, 0, 0, 0);
  const tr = earClip(ptsXZ);
  for (let k = 0; k < tr.length; k += 3) b.addIdx(base + tr[k], base + tr[k+1], base + tr[k+2]);
  b.mode = om; b.col = oc; b.emi = oe; b.param = op; b.tex = ot;
}

// Fix box state restore cleanly by wrapping: rewrite box to save/restore explicitly
Batch.prototype.box = function(cx, cy, cz, sx, sy, sz, opts = {}) {
  const om = this.mode, oc = this.col, oe = this.emi, op = this.param, ot = this.tex;
  const prevMat = this.mat;
  const rotated = opts.rx || opts.ry || opts.rz;
  if (rotated) {
    this.pushTRS(cx, cy, cz, opts.rx||0, opts.ry||0, opts.rz||0);
    cx = 0; cy = 0; cz = 0;
  }
  const hx = sx/2, hy = sy/2, hz = sz/2;
  const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
  const faces = [
    [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[1,0,0]],
    [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0]],
    [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],[0,1,0]],
    [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0]],
    [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1]],
    [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[0,0,-1]],
  ];
  const g0 = this.nIdx;
  for (let f = 0; f < 6; f++) {
    if (f === 3 && opts.skipBottom) continue;
    if (f === 2 && opts.skipTop) continue;
    if (opts.onlyFace !== undefined && opts.onlyFace !== f) continue;
    const F = faces[f];
    const t = opts.tex !== undefined ? (opts.texOnFaceOnly !== undefined && opts.texOnFaceOnly !== f ? null : opts.tex) : ot;
    this.mode = opts.mode !== undefined ? opts.mode : (t ? (opts.texMode !== undefined ? opts.texMode : 1) : om);
    this.param = opts.param !== undefined ? opts.param : (t ? 0.5 : op);
    this.emi = opts.emi || (opts.emissiveOnly && t ? [0,0,0] : oe);
    this.col = (opts.faceCols && opts.faceCols[f]) ? opts.faceCols[f] : ((f === 2 && opts.topCol) ? opts.topCol : (opts.col || oc));
    if (opts.emissiveOnly && t) this.emi = opts.emissiveOnly === true ? [opts.param||2, opts.param||2, opts.param||2] : opts.emissiveOnly;
    this.tex = t;
    const uvs = t ? [t.u0,t.vb, t.u1,t.vb, t.u1,t.vt, t.u0,t.vt] : [0,0,1,0,1,1,0,1];
    // flip vertex winding for texture consistency? Our face vertex lists: check -X,+X etc.
    const base = (this.nFloats / FLOATS_PER_VERT) | 0;
    for (let k = 0; k < 4; k++) {
      this.addVert(F[k][0], F[k][1], F[k][2], F[4][0], F[4][1], F[4][2], uvs[k*2], uvs[k*2+1]);
    }
    this.addIdx(base, base+1, base+2); this.addIdx(base, base+2, base+3);
  }
  if (rotated) this.pop(); else this.mat = prevMat;
  if (opts.occ !== false && this.mode !== 4 && om !== 4) {
    this.regOcc(cx-hx, cy-hy, cz-hz, cx+hx, cy+hy, cz+hz);
  }
  if (opts.group) {
    let gcx = cx, gcy = cy, gcz = cz;
    if (rotated) { const w = M4.xform(prevMat, cx, cy, cz); gcx=w[0]; gcy=w[1]; gcz=w[2]; }
    else { const w = M4.xform(this.mat, cx, cy, cz); gcx=w[0]; gcy=w[1]; gcz=w[2]; }
    this.groups.push({ start: g0, count: this.nIdx - g0, cx: gcx, cy: gcy, cz: gcz });
  }
  this.mode = om; this.col = oc; this.emi = oe; this.param = op; this.tex = ot;
};

// ---------------- Batch state isolation guards ----------------
// Ensures no geometry helper can leak mode/param/col/emissive/tex/transform into later geometry.
function _saveBState(b) {
  return { col: b.col, emi: b.emi, mode: b.mode, param: b.param, tex: b.tex, mat: b.mat, msl: b.matStack.length };
}
function _restoreBState(b, s) {
  b.col = s.col; b.emi = s.emi; b.mode = s.mode; b.param = s.param; b.tex = s.tex;
  b.matStack.length = s.msl; b.mat = s.mat;
}
function guardBatchSelf(fn) {
  return function(...args) {
    const s = _saveBState(this);
    try { return fn.apply(this, args); }
    finally { _restoreBState(this, s); }
  };
}
function guardBatchArgs(fn) {
  return function(...args) {
    const saved = [];
    for (const a of args) {
      if (a instanceof Batch) saved.push([a, _saveBState(a)]);
    }
    try { return fn.apply(this, args); }
    finally { for (const [b, s] of saved) _restoreBState(b, s); }
  };
}
for (const mName of ['box', 'quad', 'poly', 'cyl', 'sphere', 'lathe', 'torus', 'surface', 'extrudePoly']) {
  if (typeof Batch.prototype[mName] === 'function') {
    Batch.prototype[mName] = guardBatchSelf(Batch.prototype[mName]);
  }
}

// Also wrap quad/cyl group centroids into world coordinates properly
Batch.prototype.groupCentroid = function(g) {
  if (g._mat && g._pts) {
    let cx=0, cy=0, cz=0;
    for (const p of g._pts) { const q = M4.xform(g._mat, p[0], p[1], p[2]); cx+=q[0]; cy+=q[1]; cz+=q[2]; }
    const n = g._pts.length;
    return [cx/n, cy/n, cz/n];
  }
  if (g._mat && g._cyl) {
    const c = g._cyl, m = g._mat;
    const a = M4.xform(m, c[0], c[1], c[2]), d = M4.xform(m, c[3], c[4], c[5]);
    return [(a[0]+d[0])/2, (a[1]+d[1])/2, (a[2]+d[2])/2];
  }
  return [g.cx, g.cy, g.cz];
};

// ---------- GPU buffer upload ----------
function uploadBatch(batch, dynamicIndices = false) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  const sub = batch.data.subarray(0, batch.nFloats);
  gl.bufferData(gl.ARRAY_BUFFER, sub, gl.STATIC_DRAW);
  const stride = FLOATS_PER_VERT * 4;
  const attrs = [
    [0, 3, 0],   // pos
    [1, 3, 12],  // normal
    [2, 3, 24],  // color
    [3, 3, 36],  // emissive
    [4, 2, 48],  // uv
    [5, 2, 56],  // mode, param
  ];
  for (const [loc, size, offset] of attrs) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
  }
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  const fullIdx = batch.idx.subarray(0, batch.nIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, fullIdx, dynamicIndices ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const groups = batch.groups.map(g => {
    const [cx, cy, cz] = batch.groupCentroid(g);
    return { start: g.start, count: g.count, cx, cy, cz };
  });
  return { vao, vbo, ibo, count: batch.nIdx, groups, vertCount: batch.nFloats / FLOATS_PER_VERT, _fullIdx: fullIdx };
}

// ---------- Baked voxel AO ----------
function bakeAO(batches) {
  const cell = 0.38;
  const X0 = -24, Y0 = -2.5, Z0 = -24;
  const NX = Math.ceil(48 / cell), NY = Math.ceil(25 / cell), NZ = NX;
  const grid = new Uint8Array(NX * NY * NZ);
  for (const b of batches) {
    for (const o of b.occ) {
      const i0 = clamp(Math.floor((o[0]-X0)/cell), 0, NX-1), i1 = clamp(Math.floor((o[3]-X0)/cell), 0, NX-1);
      const j0 = clamp(Math.floor((o[1]-Y0)/cell), 0, NY-1), j1 = clamp(Math.floor((o[4]-Y0)/cell), 0, NY-1);
      const k0 = clamp(Math.floor((o[2]-Z0)/cell), 0, NZ-1), k1 = clamp(Math.floor((o[5]-Z0)/cell), 0, NZ-1);
      for (let k = k0; k <= k1; k++) {
        for (let j = j0; j <= j1; j++) {
          let row = (k * NY + j) * NX;
          for (let i = i0; i <= i1; i++) grid[row + i] = 1;
        }
      }
    }
  }
  const occAt = (x, y, z) => {
    const i = ((x - X0) / cell) | 0, j = ((y - Y0) / cell) | 0, k = ((z - Z0) / cell) | 0;
    if (i < 0 || i >= NX || j < 0 || j >= NY || k < 0 || k >= NZ) return 0;
    return grid[(k * NY + j) * NX + i];
  };
  for (const b of batches) {
    const d = b.data;
    const nv = (b.nFloats / FLOATS_PER_VERT) | 0;
    for (let v = 0; v < nv; v++) {
      const o = v * FLOATS_PER_VERT;
      const mode = d[o + 14];
      if (mode === 4 || mode === 5 || mode === 8 || mode === 9 || mode === 2) continue;
      const x = d[o], y = d[o+1], z = d[o+2];
      const nx = d[o+3], ny = d[o+4], nz = d[o+5];
      // tangent basis
      let tx = 1, ty = 0, tz = 0;
      if (Math.abs(nx) > 0.9) { tx = 0; ty = 1; tz = 0; }
      // t = normalize(up x n)
      let ux = ty*nz - tz*ny, uy = tz*nx - tx*nz, uz = tx*ny - ty*nx;
      const ul = Math.hypot(ux, uy, uz) || 1; ux/=ul; uy/=ul; uz/=ul;
      const wx = ny*uz - nz*uy, wy = nz*ux - nx*uz, wz = nx*uy - ny*ux;
      const dirs = [
        [nx, ny, nz, 1.15],
        [nx*0.72 + ux*0.69, ny*0.72 + uy*0.69, nz*0.72 + uz*0.69, 0.85],
        [nx*0.72 - ux*0.69, ny*0.72 - uy*0.69, nz*0.72 - uz*0.69, 0.85],
        [nx*0.72 + wx*0.69, ny*0.72 + wy*0.69, nz*0.72 + wz*0.69, 0.85],
        [nx*0.72 - wx*0.69, ny*0.72 - wy*0.69, nz*0.72 - wz*0.69, 0.85],
      ];
      let occ = 0, wsum = 0;
      for (let k = 0; k < 5; k++) {
        const dir = dirs[k], w = dir[3];
        wsum += w * 1.55;
        if (occAt(x + nx*0.06 + dir[0]*0.26, y + ny*0.06 + dir[1]*0.26, z + nz*0.06 + dir[2]*0.26)) occ += w;
        if (occAt(x + nx*0.06 + dir[0]*0.72, y + ny*0.06 + dir[1]*0.72, z + nz*0.06 + dir[2]*0.72)) occ += w * 0.55;
      }
      const ratio = clamp(occ / wsum, 0, 1);
      const ao = 1 - ratio * 0.68;
      d[o+6] *= ao; d[o+7] *= ao; d[o+8] *= ao;
    }
  }
}



