// ==== 01_core.js ====
// ============================================================================
// 01 CORE: math, RNG, noise, WebGL helpers, procedural Canvas texture atlas
// ============================================================================
const TAU = Math.PI * 2;
const clamp = (x, a, b) => x < a ? a : (x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261226);
const rand = (a = 1, b) => b === undefined ? rng() * a : a + rng() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

// hash noise
function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}
function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm2(x, y, oct = 4) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f, y * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}

// sRGB hex -> linear rgb array
function C(hex, mul = 1) {
  let r, g, b;
  if (typeof hex === 'string') {
    hex = hex.replace('#', '');
    r = parseInt(hex.substr(0, 2), 16) / 255;
    g = parseInt(hex.substr(2, 2), 16) / 255;
    b = parseInt(hex.substr(4, 2), 16) / 255;
  } else { r = hex[0]; g = hex[1]; b = hex[2]; }
  return [Math.pow(r, 2.2) * mul, Math.pow(g, 2.2) * mul, Math.pow(b, 2.2) * mul];
}
function mixC(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
function scaleC(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }

// ---------- Mat4 (column major) ----------
const M4 = {
  ident() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
      }
    }
    return o;
  },
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    const o = new Float32Array(16);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
    return o;
  },
  ortho(l, r, b, t, n, f) {
    const o = new Float32Array(16);
    o[0] = 2/(r-l); o[5] = 2/(t-b); o[10] = -2/(f-n); o[12] = -(r+l)/(r-l); o[13] = -(t+b)/(t-b); o[14] = -(f+n)/(f-n); o[15] = 1;
    return o;
  },
  lookAt(eye, center, up) {
    let zx = eye[0]-center[0], zy = eye[1]-center[1], zz = eye[2]-center[2];
    let zl = Math.hypot(zx, zy, zz) || 1; zx/=zl; zy/=zl; zz/=zl;
    let xx = up[1]*zz - up[2]*zy, xy = up[2]*zx - up[0]*zz, xz = up[0]*zy - up[1]*zx;
    let xl = Math.hypot(xx, xy, xz) || 1; xx/=xl; xy/=xl; xz/=xl;
    const yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
    const o = new Float32Array(16);
    o[0]=xx; o[1]=yx; o[2]=zx; o[3]=0;
    o[4]=xy; o[5]=yy; o[6]=zy; o[7]=0;
    o[8]=xz; o[9]=yz; o[10]=zz; o[11]=0;
    o[12]=-(xx*eye[0]+xy*eye[1]+xz*eye[2]);
    o[13]=-(yx*eye[0]+yy*eye[1]+yz*eye[2]);
    o[14]=-(zx*eye[0]+zy*eye[1]+zz*eye[2]); o[15]=1;
    return o;
  },
  invert(m) {
    const inv = new Float32Array(16);
    inv[0] = m[5]*m[10]*m[15] - m[5]*m[11]*m[14] - m[9]*m[6]*m[15] + m[9]*m[7]*m[14] + m[13]*m[6]*m[11] - m[13]*m[7]*m[10];
    inv[4] = -m[4]*m[10]*m[15] + m[4]*m[11]*m[14] + m[8]*m[6]*m[15] - m[8]*m[7]*m[14] - m[12]*m[6]*m[11] + m[12]*m[7]*m[10];
    inv[8] = m[4]*m[9]*m[15] - m[4]*m[11]*m[13] - m[8]*m[5]*m[15] + m[8]*m[7]*m[13] + m[12]*m[5]*m[11] - m[12]*m[7]*m[9];
    inv[12] = -m[4]*m[9]*m[14] + m[4]*m[10]*m[13] + m[8]*m[5]*m[14] - m[8]*m[6]*m[13] - m[12]*m[5]*m[10] + m[12]*m[6]*m[9];
    inv[1] = -m[1]*m[10]*m[15] + m[1]*m[11]*m[14] + m[9]*m[2]*m[15] - m[9]*m[3]*m[14] - m[13]*m[2]*m[11] + m[13]*m[3]*m[10];
    inv[5] = m[0]*m[10]*m[15] - m[0]*m[11]*m[14] - m[8]*m[2]*m[15] + m[8]*m[3]*m[14] + m[12]*m[2]*m[11] - m[12]*m[3]*m[10];
    inv[9] = -m[0]*m[9]*m[15] + m[0]*m[11]*m[13] + m[8]*m[1]*m[15] - m[8]*m[3]*m[13] - m[12]*m[1]*m[11] + m[12]*m[3]*m[9];
    inv[13] = m[0]*m[9]*m[14] - m[0]*m[10]*m[13] - m[8]*m[1]*m[14] + m[8]*m[2]*m[13] + m[12]*m[1]*m[10] - m[12]*m[2]*m[9];
    inv[2] = m[1]*m[6]*m[15] - m[1]*m[7]*m[14] - m[5]*m[2]*m[15] + m[5]*m[3]*m[14] + m[13]*m[2]*m[7] - m[13]*m[3]*m[6];
    inv[6] = -m[0]*m[6]*m[15] + m[0]*m[7]*m[14] + m[4]*m[2]*m[15] - m[4]*m[3]*m[14] - m[12]*m[2]*m[7] + m[12]*m[3]*m[6];
    inv[10] = m[0]*m[5]*m[15] - m[0]*m[7]*m[13] - m[4]*m[1]*m[15] + m[4]*m[3]*m[13] + m[12]*m[1]*m[7] - m[12]*m[3]*m[5];
    inv[14] = -m[0]*m[5]*m[14] + m[0]*m[6]*m[13] + m[4]*m[1]*m[14] - m[4]*m[2]*m[13] - m[12]*m[1]*m[6] + m[12]*m[2]*m[5];
    inv[3] = -m[1]*m[6]*m[11] + m[1]*m[7]*m[10] + m[5]*m[2]*m[11] - m[5]*m[3]*m[10] - m[9]*m[2]*m[7] + m[9]*m[3]*m[6];
    inv[7] = m[0]*m[6]*m[11] - m[0]*m[7]*m[10] - m[4]*m[2]*m[11] + m[4]*m[3]*m[10] + m[8]*m[2]*m[7] - m[8]*m[3]*m[6];
    inv[11] = -m[0]*m[5]*m[11] + m[0]*m[7]*m[9] + m[4]*m[1]*m[11] - m[4]*m[3]*m[9] - m[8]*m[1]*m[7] + m[8]*m[3]*m[5];
    inv[15] = m[0]*m[5]*m[10] - m[0]*m[6]*m[9] - m[4]*m[1]*m[10] + m[4]*m[2]*m[9] + m[8]*m[1]*m[6] - m[8]*m[2]*m[5];
    let det = m[0]*inv[0] + m[1]*inv[4] + m[2]*inv[8] + m[3]*inv[12];
    if (!det) return M4.ident();
    det = 1 / det;
    for (let i = 0; i < 16; i++) inv[i] *= det;
    return inv;
  },
  trs(tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    // R = Ry * Rx * Rz
    const cx = Math.cos(rx), sxn = Math.sin(rx), cy = Math.cos(ry), syn = Math.sin(ry), cz = Math.cos(rz), szn = Math.sin(rz);
    // Rz
    const r00=cz, r01=-szn, r02=0, r10=szn, r11=cz, r12=0, r20=0, r21=0, r22=1;
    // Rx * Rz
    const a00=r00, a01=r01, a02=r02,
          a10=cx*r10 - sxn*r20, a11=cx*r11 - sxn*r21, a12=cx*r12 - sxn*r22,
          a20=sxn*r10 + cx*r20, a21=sxn*r11 + cx*r21, a22=sxn*r12 + cx*r22;
    // Ry * (Rx*Rz)
    const b00=cy*a00 + syn*a20, b01=cy*a01 + syn*a21, b02=cy*a02 + syn*a22,
          b10=a10, b11=a11, b12=a12,
          b20=-syn*a00 + cy*a20, b21=-syn*a01 + cy*a21, b22=-syn*a02 + cy*a22;
    return new Float32Array([
      b00*sx, b10*sx, b20*sx, 0,
      b01*sy, b11*sy, b21*sy, 0,
      b02*sz, b12*sz, b22*sz, 0,
      tx, ty, tz, 1
    ]);
  },
  xform(m, x, y, z) {
    return [m[0]*x+m[4]*y+m[8]*z+m[12], m[1]*x+m[5]*y+m[9]*z+m[13], m[2]*x+m[6]*y+m[10]*z+m[14]];
  },
  xdir(m, x, y, z) {
    return [m[0]*x+m[4]*y+m[8]*z, m[1]*x+m[5]*y+m[9]*z, m[2]*x+m[6]*y+m[10]*z];
  }
};

// ---------- WebGL helpers ----------
const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
if (!gl) {
  document.getElementById('loader-msg').textContent = '当前浏览器不支持 WebGL2，请更换现代浏览器打开';
  throw new Error('WebGL2 not supported');
}
gl.getExtension('OES_texture_float_linear');
const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');

function compileShader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    console.error('Shader compile error:', log, '\n', src.split('\n').map((l, i) => (i+1) + ': ' + l).join('\n'));
    throw new Error('Shader error: ' + log);
  }
  return s;
}
function createProgram(vsSrc, fsSrc) {
  const p = gl.createProgram();
  const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(p, vs); gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Link error: ' + gl.getProgramInfoLog(p));
  }
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    const name = info.name.replace(/\[0\]$/, '');
    uniforms[name] = gl.getUniformLocation(p, info.name);
  }
  return { prog: p, u: uniforms };
}
function createFBO(w, h, withDepth = true, wantDepthTex = false) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let depthTex = null, rb = null;
  if (wantDepthTex) {
    depthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  } else if (withDepth) {
    rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
  }
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (depthTex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
  else if (rb) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, depthTex, rb, w, h };
}
function resizeFBO(t, w, h) {
  if (t.w === w && t.h === h) return;
  t.w = w; t.h = h;
  gl.bindTexture(gl.TEXTURE_2D, t.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  if (t.depthTex) {
    gl.bindTexture(gl.TEXTURE_2D, t.depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  }
  if (t.rb) {
    gl.bindRenderbuffer(gl.RENDERBUFFER, t.rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
  }
}

// ============================================================================
// Procedural Canvas Texture Atlas (2048x2048)
// ============================================================================
const ATLAS_SIZE = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
const atlasCanvas = document.createElement('canvas');
atlasCanvas.width = ATLAS_SIZE; atlasCanvas.height = ATLAS_SIZE;
const actx = atlasCanvas.getContext('2d');
actx.fillStyle = '#000'; actx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

class AtlasPacker {
  constructor(w, h) { this.w = w; this.h = h; this.map = {}; this.items = []; this.packed = false; this.dirty = true; }
  add(name, w, h, drawFn, pad = 4) {
    this.items.push({ name, w, h, drawFn, pad });
    this.dirty = true; this.packed = false;
    const r = { u0: 0, u1: 1, vt: 1, vb: 0, w, h };
    this.map[name] = r;
    return r;
  }
  pack() {
    if (this.packed && !this.dirty) return;
    // Height-descending shelf packing (deterministic, compact)
    const list = this.items.slice().sort((a, b) => (b.h - a.h) || (b.w - a.w));
    let x = 0, y = 0, rowH = 0;
    actx.setTransform(1, 0, 0, 1, 0, 0);
    actx.globalAlpha = 1; actx.shadowBlur = 0;
    actx.fillStyle = '#000'; actx.fillRect(0, 0, this.w, this.h);
    for (const it of list) {
      if (x + it.w + it.pad > this.w) { x = 0; y += rowH + it.pad; rowH = 0; }
      if (y + it.h > this.h) throw new Error('Atlas full: ' + it.name);
      const px = Math.round(x), py = Math.round(y);
      actx.save();
      actx.translate(px, py);
      actx.beginPath(); actx.rect(0, 0, it.w, it.h); actx.clip();
      it.drawFn(actx, it.w, it.h);
      actx.restore();
      actx.setTransform(1, 0, 0, 1, 0, 0);
      actx.shadowBlur = 0; actx.globalAlpha = 1;
      x += it.w + it.pad;
      if (it.h > rowH) rowH = it.h;
      const r = { u0: px / this.w, u1: (px + it.w) / this.w, vt: 1 - py / this.h, vb: 1 - (py + it.h) / this.h, w: it.w, h: it.h };
      this.map[it.name] = r;
    }
    this.packed = true; this.dirty = false;
  }
}
const atlas = new AtlasPacker(ATLAS_SIZE, ATLAS_SIZE);
const T = (name) => atlas.map[name];

const FONT_KAI = '"KaiTi","STKaiti","Kaiti SC","SimSun",serif';
const FONT_SONG = '"Songti SC","SimSun","Noto Serif CJK SC",serif';
const FONT_SANS = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';

function neonGlowText(ctx, text, x, y, font, color, coreColor = '#ffffff', blur = 22, lw = 2) {
  ctx.save();
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = color; ctx.shadowBlur = blur * 2;
  ctx.strokeStyle = color; ctx.lineWidth = lw * 3.2; ctx.globalAlpha = 0.5;
  ctx.strokeText(text, x, y);
  ctx.globalAlpha = 0.95; ctx.shadowBlur = blur;
  ctx.lineWidth = lw * 1.6; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
  ctx.shadowBlur = blur * 0.45;
  ctx.fillStyle = coreColor; ctx.globalAlpha = 0.92;
  ctx.fillText(text, x, y);
  ctx.restore();
}
function neonRect(ctx, x, y, w, h, r, color, lw = 3, blur = 16) {
  ctx.save();
  ctx.shadowColor = color; ctx.shadowBlur = blur;
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.stroke();
  ctx.stroke();
  ctx.shadowBlur = blur * 0.3; ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.55; ctx.lineWidth = lw * 0.4;
  ctx.stroke();
  ctx.restore();
}
function verticalText(ctx, text, cx, startY, gap, font, color, blur = 18) {
  let y = startY;
  for (const ch of text) { neonGlowText(ctx, ch, cx, y, font, color, '#fff6ec', blur); y += gap; }
}

// ---- 1. Convenience store main sign (lit lightbox) ----
atlas.add('cv_sign_main', 1024, 176, (ctx, w, h) => {
  ctx.fillStyle = '#fbfaf5'; ctx.fillRect(0, 0, w, h);
  // top & bottom brand stripes: green, red, orange
  const bands = (y0, bh, skew) => {
    ctx.save(); ctx.beginPath(); ctx.rect(0, y0, w, bh); ctx.clip();
    const cols = ['#009e60', '#e4232a', '#ff8a00'];
    cols.forEach((c, i) => {
      ctx.fillStyle = c; ctx.beginPath();
      const seg = w / 3;
      const x0 = i * seg - 40;
      ctx.moveTo(x0 + skew, y0); ctx.lineTo(x0 + seg + skew, y0);
      ctx.lineTo(x0 + seg, y0 + bh); ctx.lineTo(x0, y0 + bh); ctx.closePath(); ctx.fill();
    });
    ctx.restore();
  };
  bands(0, 15, 30); bands(h - 15, 15, -30);
  ctx.fillStyle = '#0b5c3f';
  ctx.font = `bold 86px ${FONT_SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('好邻里', 285, h/2 + 2);
  ctx.fillStyle = '#e4232a';
  ctx.font = `900 92px ${FONT_SANS}`;
  ctx.fillText('24h', 560, h/2);
  ctx.fillStyle = '#14432f';
  ctx.font = `bold 70px ${FONT_SANS}`;
  ctx.fillText('便利店', 805, h/2 + 2);
  ctx.font = `600 16px ${FONT_SANS}`; ctx.fillStyle = '#557067';
  ctx.fillText('GOOD NEIGHBOR · 24 HOURS CONVENIENCE STORE', 285, h - 32);
});

// ---- 2. Convenience vertical lightbox (double-sided pole sign) ----
atlas.add('cv_sign_vert', 160, 560, (ctx, w, h) => {
  ctx.fillStyle = '#0d7a50'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f8f7f0'; ctx.fillRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = '#e4232a';
  ctx.font = `900 76px ${FONT_SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('24', w/2, 78); ctx.fillText('h', w/2, 152);
  ctx.fillStyle = '#0d7a50';
  ctx.font = `bold 68px ${FONT_SANS}`;
  ctx.fillText('便', w/2, 262); ctx.fillText('利', w/2, 340); ctx.fillText('店', w/2, 418);
  ctx.fillStyle = '#e4232a'; ctx.fillRect(26, h - 64, w - 52, 40);
  ctx.fillStyle = '#fff'; ctx.font = `bold 26px ${FONT_SANS}`; ctx.fillText('营业中', w/2, h - 43);
});

// ---- 3. Neon signs (colored tubes on dark) ----
function makeNeonVert(name, chars, color, sub, frameColor) {
  atlas.add(name, 150, 600, (ctx, w, h) => {
    ctx.fillStyle = '#0b0e15'; ctx.fillRect(0, 0, w, h);
    neonRect(ctx, 8, 8, w - 16, h - 16, 18, frameColor, 4, 18);
    neonRect(ctx, 17, 17, w - 34, h - 34, 13, color, 2, 12);
    verticalText(ctx, chars, w/2, 100, (h - 190) / Math.max(chars.length, 1) * 1.05, `bold 86px ${FONT_KAI}`, color, 22);
    if (sub) {
      ctx.fillStyle = frameColor; ctx.shadowColor = frameColor; ctx.shadowBlur = 14;
      ctx.font = `bold 24px ${FONT_SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(sub, w/2, h - 56); ctx.fillText(sub, w/2, h - 56);
    }
  });
}
makeNeonVert('neon_mian', '陈记面馆', '#ff4d3d', '面 · 粉', '#ffbe3d');
makeNeonVert('neon_tea', '听雨茶舍', '#35f0d0', 'TEA', '#35f0d0');
makeNeonVert('neon_jiu', '小酒馆', '#ff42a8', 'BAR', '#4db8ff');
makeNeonVert('neon_24', '24小时', '#42d9ff', 'OPEN', '#ff3d9a');
makeNeonVert('neon_cha', '茶', '#ffbf36', '春茶', '#ff5d3b');

atlas.add('neon_yeshi', 560, 300, (ctx, w, h) => {
  ctx.fillStyle = '#0a0c14'; ctx.fillRect(0, 0, w, h);
  neonRect(ctx, 10, 10, w - 20, h - 20, 24, '#ff3d9a', 5, 24);
  neonRect(ctx, 24, 24, w - 48, h - 48, 18, '#31e8ff', 3, 16);
  neonGlowText(ctx, '夜 市', w/2, h/2 - 16, `bold 136px ${FONT_KAI}`, '#ff48a8', '#ffe6f5', 30);
  neonGlowText(ctx, 'NIGHT MARKET · 永安里', w/2, h - 62, `bold 26px ${FONT_SANS}`, '#35ecff', '#eaffff', 12);
});
atlas.add('neon_shaokao', 420, 300, (ctx, w, h) => {
  ctx.fillStyle = '#0c0b12'; ctx.fillRect(0, 0, w, h);
  neonRect(ctx, 10, 10, w - 20, h - 20, 20, '#ff7a1a', 4, 20);
  neonGlowText(ctx, '烧烤', w/2, h/2 - 22, `bold 120px ${FONT_KAI}`, '#ff7726', '#fff2d8', 26);
  neonGlowText(ctx, '烤串 · 啤酒 · 宵夜', w/2, h - 56, `bold 26px ${FONT_SANS}`, '#3df2e2', '#e8fffb', 12);
});

// Rooftop giant characters: 永 安 里
['永', '安', '里'].forEach((ch, idx) => {
  atlas.add('roof_' + ch, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#121018'; ctx.fillRect(0, 0, w, h);
    neonRect(ctx, 12, 12, w - 24, h - 24, 14, idx === 1 ? '#ffb43b' : '#ffd05a', 5, 20);
    neonGlowText(ctx, ch, w/2, h/2 + 4, `bold 196px ${FONT_KAI}`, '#ffc247', '#fff6dc', 26);
  });
});

// 24H round/hanging shop neon
atlas.add('neon_open', 320, 160, (ctx, w, h) => {
  ctx.fillStyle = '#0a0d14'; ctx.fillRect(0, 0, w, h);
  neonRect(ctx, 8, 8, w - 16, h - 16, 80, '#39f3d2', 4, 18);
  neonGlowText(ctx, 'OPEN 24h', w/2, h/2, `bold 58px ${FONT_SANS}`, '#39f3d2', '#f0fffc', 20);
});
atlas.add('neon_flower', 512, 160, (ctx, w, h) => {
  ctx.fillStyle = '#160f14'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#e8b4a8'; ctx.lineWidth = 3; ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.shadowColor = '#ff9ec4'; ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffdce8'; ctx.font = `bold 88px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('花 间 集', w/2 - 30, h/2);
  ctx.fillStyle = '#ffb3cc'; ctx.font = `italic 24px Georgia, serif`; ctx.fillText('FLEUR', w - 78, h/2 + 8);
});

// ---- Traditional plaques (黑底金字匾额) ----
function plaque(name, text, sub, bg = '#17120e', fg1 = '#f6d88b', fg2 = '#b88a35', border = '#c89e4b') {
  atlas.add(name, 640, 192, (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    // wood grain subtle
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 40; i++) { ctx.fillStyle = i % 2 ? '#000' : '#fff'; ctx.fillRect(0, i * 5, w, 2); }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = border; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.lineWidth = 2; ctx.strokeRect(20, 20, w - 40, h - 40);
    // corner ornaments
    ctx.fillStyle = border;
    [[20,20],[w-20,20],[20,h-20],[w-20,h-20]].forEach(([x,y]) => { ctx.beginPath(); ctx.arc(x,y,5,0,TAU); ctx.fill(); });
    const g = ctx.createLinearGradient(0, 35, 0, h - 35);
    g.addColorStop(0, fg1); g.addColorStop(0.5, '#fff0bf'); g.addColorStop(1, fg2);
    ctx.fillStyle = g; ctx.font = `bold 112px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
    const spaced = text.split('').join(' ');
    ctx.fillText(spaced, w/2, h/2 + (sub ? -12 : 4));
    if (sub) {
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.fillStyle = border;
      ctx.font = `18px ${FONT_SANS}`; ctx.fillText(sub, w/2, h - 36);
    }
  });
}
plaque('plaque_garden', '听雨园', 'TING YU YUAN', '#16110d');
plaque('plaque_ting', '听雨亭', '', '#16110d');
plaque('plaque_noodle', '陈记面馆', '创始于一九八六', '#2a1410', '#f6d88b', '#c9973f', '#d9a85a');
plaque('plaque_tea', '永安茶舍', '一盏清欢', '#1b2420', '#f3dfa6', '#b89245', '#c8a254');
plaque('plaque_fruit', '鲜果坊', '每日鲜达 · 产地直采', '#20391f', '#fff3c4', '#ffd05a', '#ffb43b');

// ---- Warm curtain (暖帘) & Wine flag (酒旗) ----
atlas.add('curtain_noodle', 256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#1d2d4f'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#172543';
  for (let i = 0; i < 8; i++) ctx.fillRect(i * 32, 0, 3, h);
  ctx.fillStyle = '#f2ece0'; ctx.beginPath(); ctx.arc(w/2, h*0.46, 66, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1d2d4f'; ctx.font = `bold 86px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('面', w/2, h*0.47);
  ctx.fillStyle = '#f2ece0'; ctx.font = `bold 22px ${FONT_KAI}`;
  ctx.fillText('陈', 42, 36); ctx.fillText('记', w - 42, 36);
});
atlas.add('flag_jiu', 192, 512, (ctx, w, h) => {
  ctx.fillStyle = '#e8d9b0'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(120,90,40,0.15)';
  for (let i = 0; i < 30; i++) ctx.fillRect(rand(0, w), 0, rand(1, 4), h);
  ctx.strokeStyle = '#23201c'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = '#9e231d'; ctx.fillRect(22, 22, w - 44, 44);
  ctx.fillStyle = '#1d1a16'; ctx.font = `bold 124px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('酒', w/2, h * 0.47);
  ctx.font = `bold 30px ${FONT_KAI}`; ctx.fillText('陈年老酿', w/2, h * 0.77);
  ctx.fillStyle = '#a82b26'; ctx.fillRect(w - 66, h - 120, 34, 34);
  ctx.fillStyle = '#fff'; ctx.font = `bold 22px ${FONT_KAI}`; ctx.fillText('陈', w - 49, h - 102);
});
atlas.add('flag_cha', 192, 512, (ctx, w, h) => {
  ctx.fillStyle = '#dcd3b8'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#2b3a2e'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = '#253c2e'; ctx.font = `bold 124px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('茶', w/2, h * 0.42);
  ctx.font = `bold 34px ${FONT_KAI}`; ctx.fillText('明前龙井', w/2, h * 0.68);
  ctx.fillStyle = '#a82b26'; ctx.fillRect(w - 66, h - 110, 34, 34);
});

// ---- A-frame chalkboard menu ----
atlas.add('menu_board', 256, 384, (ctx, w, h) => {
  ctx.fillStyle = '#3a2618'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1e2421'; ctx.fillRect(14, 14, w - 28, h - 28);
  ctx.strokeStyle = 'rgba(240,236,220,0.5)'; ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, w - 48, h - 48);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166'; ctx.font = `bold 36px ${FONT_KAI}`;
  ctx.fillText('今日推荐', w/2, 62);
  ctx.fillStyle = '#f4efe4'; ctx.font = `26px ${FONT_KAI}`;
  ctx.fillText('红烧牛肉面', w/2 - 14, 128); ctx.fillStyle = '#ffd166'; ctx.fillText('18', w - 46, 128);
  ctx.fillStyle = '#f4efe4'; ctx.fillText('阳春小面', w/2 - 14, 178); ctx.fillStyle = '#ffd166'; ctx.fillText('12', w - 46, 178);
  ctx.fillText('热豆浆', w/2 - 14, 228); ctx.fillStyle = '#ffd166'; ctx.fillText('4', w - 46, 228);
  // draw small noodle bowl sketch
  ctx.strokeStyle = '#ff9d6c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(w/2, 290, 34, 0, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w/2 - 44, 290); ctx.lineTo(w/2 + 44, 290); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(w/2 + i*14, 280); ctx.bezierCurveTo(w/2 + i*14 - 8, 266, w/2 + i*14 + 8, 258, w/2 + i*14, 246); ctx.stroke(); }
  ctx.fillStyle = '#9ef0c0'; ctx.font = `22px ${FONT_KAI}`; ctx.fillText('热汤暖心 · 欢迎光临', w/2, 348);
});

// ---- Convenience posters (in-window & door lightboxes) ----
atlas.add('poster_oden', 256, 384, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#ffcf6e'); g.addColorStop(1, '#e8581c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // bowl illustration
  ctx.fillStyle = '#b8321e'; ctx.beginPath(); ctx.arc(w/2, 210, 86, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#7c1c12'; ctx.fillRect(w/2 - 50, 210 + 84, 100, 10);
  ctx.fillStyle = '#f9c957'; ctx.beginPath(); ctx.ellipse(w/2, 210, 86, 20, 0, 0, TAU); ctx.fill();
  // oden ingredients
  ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(w/2 - 34, 196, 24, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8a349'; ctx.beginPath(); ctx.ellipse(w/2 + 26, 198, 28, 20, 0.3, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d8b57c'; ctx.fillRect(w/2 - 4, 168, 10, 36);
  // steam
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(w/2 + i*32, 152); ctx.bezierCurveTo(w/2 + i*32 - 14, 130, w/2 + i*32 + 14, 116, w/2 + i*32, 94); ctx.stroke(); }
  ctx.fillStyle = '#8f1b10'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 66px ${FONT_KAI}`; ctx.fillText('关东煮', w/2, 62);
  ctx.fillStyle = '#fff'; ctx.font = `bold 28px ${FONT_SANS}`; ctx.fillText('暖冬限定 · 热气腾腾', w/2, 290);
  ctx.fillStyle = '#c92a18'; ctx.beginPath(); ctx.roundRect(38, 316, w - 76, 50, 25); ctx.fill();
  ctx.fillStyle = '#fff6d8'; ctx.font = `bold 32px ${FONT_SANS}`; ctx.fillText('暖心价 ¥2 起', w/2, 341);
});
atlas.add('poster_coffee', 256, 384, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#3d2216'); g.addColorStop(1, '#7a3f21');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f3e4cf'; ctx.beginPath(); ctx.roundRect(w/2 - 62, 136, 124, 120, [8, 8, 44, 44]); ctx.fill();
  ctx.strokeStyle = '#f3e4cf'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(w/2 + 66, 186, 26, -1.2, 1.2); ctx.stroke();
  ctx.fillStyle = '#4a2412'; ctx.beginPath(); ctx.ellipse(w/2, 142, 56, 13, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e5c18c'; ctx.beginPath(); ctx.ellipse(w/2, 142, 36, 8, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d9b98c'; ctx.beginPath(); ctx.ellipse(w/2, 270, 92, 14, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,236,205,0.7)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(w/2 + i*26, 118); ctx.bezierCurveTo(w/2 + i*26 - 10, 100, w/2 + i*26 + 10, 86, w/2 + i*26, 70); ctx.stroke(); }
  ctx.fillStyle = '#ffe6b8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `bold 48px ${FONT_KAI}`; ctx.fillText('现磨热咖啡', w/2, 40);
  ctx.font = `bold 30px ${FONT_SANS}`; ctx.fillStyle = '#ffd166'; ctx.fillText('第二杯半价', w/2, 322);
  ctx.fillStyle = '#f6e7d0'; ctx.font = `18px ${FONT_SANS}`; ctx.fillText('暖手暖胃 · 24h 供应', w/2, 358);
});

// ---- Bus stop art poster (山水海报) ----
atlas.add('poster_park', 320, 560, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0e2433'); g.addColorStop(0.45, '#2a5a63'); g.addColorStop(1, '#d9cfb8');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // moon
  ctx.fillStyle = '#f5e6c4'; ctx.shadowColor = '#f5e6c4'; ctx.shadowBlur = 40;
  ctx.beginPath(); ctx.arc(w*0.68, h*0.22, 36, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  // mountains
  const mtn = (yc, amp, col) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) { ctx.lineTo(x, yc - Math.abs(Math.sin(x*0.021 + yc)) * amp - noise2(x*0.05, yc)*30); }
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  };
  mtn(h*0.45, 70, 'rgba(36,80,88,0.75)');
  mtn(h*0.53, 85, 'rgba(26,62,68,0.85)');
  mtn(h*0.63, 70, '#183b3e');
  // mist band
  const mg = ctx.createLinearGradient(0, h*0.5, 0, h*0.72);
  mg.addColorStop(0, 'rgba(233,226,208,0)'); mg.addColorStop(0.5, 'rgba(233,226,208,0.55)'); mg.addColorStop(1, 'rgba(233,226,208,0)');
  ctx.fillStyle = mg; ctx.fillRect(0, h*0.5, w, h*0.22);
  // tiny pavilion silhouette
  ctx.fillStyle = '#102628';
  const px = w*0.34, py = h*0.59;
  ctx.beginPath(); ctx.moveTo(px-32, py); ctx.quadraticCurveTo(px, py-18, px, py-22); ctx.quadraticCurveTo(px, py-18, px+32, py); ctx.lineTo(px+24, py+4); ctx.lineTo(px-24, py+4); ctx.closePath(); ctx.fill();
  ctx.fillRect(px-16, py+4, 3, 16); ctx.fillRect(px+13, py+4, 3, 16); ctx.fillRect(px-20, py+20, 40, 4);
  // calligraphy
  ctx.fillStyle = '#f7eed6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `bold 64px ${FONT_KAI}`; ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 8;
  ctx.fillText('听', 72, 86); ctx.fillText('雨', 72, 158); ctx.fillText('园', 72, 230);
  ctx.shadowBlur = 0; ctx.fillStyle = '#a82b26'; ctx.fillRect(56, 278, 32, 32);
  ctx.fillStyle = '#f8efe0'; ctx.font = `20px ${FONT_KAI}`; ctx.fillText('园', 72, 294);
  ctx.fillStyle = '#20383a'; ctx.font = `bold 22px ${FONT_KAI}`;
  ctx.fillText('城市山林 · 一园烟雨', w/2, h - 62);
  ctx.font = `12px ${FONT_SANS}`; ctx.fillText('TINGYU PARK · OPEN ALL DAY', w/2, h - 34);
});

// ---- Window interior curtain texture variants (for apartment windows) ----
const winPalette = [
  ['#ffd38a', '#c9833b'], // warm bright
  ['#ffbe6b', '#8c5227'], // warm dim
  ['#d8ecff', '#6689a8'], // cool bright
  ['#283a52', '#172232'], // dark unlit
  ['#e8c088', '#4c3a2c'], // warm half-curtain
];
winPalette.forEach((cols, i) => {
  atlas.add('win_' + i, 96, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (i === 0 || i === 4) {
      // curtain folds on sides
      ctx.fillStyle = i === 0 ? 'rgba(170,95,40,0.35)' : 'rgba(60,38,25,0.55)';
      for (let x = 0; x < w; x += 12) {
        const cw = (i === 4) ? (x < 32 || x > w - 32 ? 10 : 0) : 8;
        if (cw) ctx.fillRect(x, 0, cw * 0.7, h);
      }
    }
    if (i === 3) {
      ctx.fillStyle = 'rgba(140,190,230,0.16)';
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(46, 0); ctx.lineTo(0, 90); ctx.lineTo(0, 40); ctx.closePath(); ctx.fill();
    }
    // mullion cross
    ctx.fillStyle = i === 3 ? '#101820' : 'rgba(40,32,24,0.65)';
    ctx.fillRect(w/2 - 3, 0, 6, h); ctx.fillRect(0, h*0.36, w, 5);
  });
});

// ---- Red lantern texture (with vertical ribs + optional character) ----
['lantern_plain', 'lantern_fu'].forEach((name) => {
  atlas.add(name, 256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#7d0f0a'); g.addColorStop(0.2, '#e02416'); g.addColorStop(0.5, '#ff5222'); g.addColorStop(0.8, '#e02416'); g.addColorStop(1, '#7d0f0a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // golden top/bottom bands
    ctx.fillStyle = '#e6b450'; ctx.fillRect(0, 0, w, 14); ctx.fillRect(0, h - 14, w, 14);
    // vertical ribs
    for (let i = 0; i < 12; i++) {
      const x = (i / 12) * w;
      ctx.strokeStyle = 'rgba(110,10,5,0.55)'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(x, 10); ctx.lineTo(x, h - 10); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,190,120,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 4, 10); ctx.lineTo(x + 4, h - 10); ctx.stroke();
    }
    if (name === 'lantern_fu') {
      // 4 repeats around circumference
      for (let k = 0; k < 4; k++) {
        const cx = (k + 0.5) * (w / 4);
        ctx.fillStyle = '#3b0804'; ctx.globalAlpha = 0.3;
        ctx.beginPath(); ctx.arc(cx, h/2, 34, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillStyle = '#ffe08a'; ctx.font = `bold 48px ${FONT_KAI}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('雨', cx, h/2 + 2);
      }
    }
  });
});

// ---- Drink vending machine top banner ----
atlas.add('vend_blue_top', 256, 96, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#0b5bd3'); g.addColorStop(0.5, '#2f9bff'); g.addColorStop(1, '#0b5bd3');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff'; ctx.font = `900 44px ${FONT_SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('冰爽饮品', w/2, 36);
  ctx.font = `bold 18px ${FONT_SANS}`; ctx.fillText('COLD DRINKS · 24h', w/2, 76);
});
atlas.add('vend_red_top', 256, 96, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#c4181d'); g.addColorStop(0.5, '#f04a2c'); g.addColorStop(1, '#c4181d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff6d8'; ctx.font = `900 44px ${FONT_SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('热饮咖啡', w/2, 36);
  ctx.font = `bold 18px ${FONT_SANS}`; ctx.fillText('HOT & WARM · 24h', w/2, 76);
});

// ---- Fruit shop lit sign & misc horizontal lightboxes ----
atlas.add('light_fruit', 512, 128, (ctx, w, h) => {
  ctx.fillStyle = '#fff4dc'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ff7a18'; ctx.fillRect(0, 0, w, 12); ctx.fillRect(0, h - 12, w, 12);
  ctx.fillStyle = '#d94e10'; ctx.font = `bold 74px ${FONT_KAI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('鲜果坊 · 24h', w/2, h/2 + 2);
});
atlas.add('light_skewer', 512, 128, (ctx, w, h) => {
  ctx.fillStyle = '#16101a'; ctx.fillRect(0, 0, w, h);
  neonGlowText(ctx, '炭火烧串 · 生啤', w/2, h/2, `bold 62px ${FONT_KAI}`, '#ffb938', '#fff8e0', 20);
});
atlas.add('sign_green_cross', 160, 160, (ctx, w, h) => {
  ctx.fillStyle = '#0b2e22'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2bffb0'; ctx.shadowColor = '#2bffb0'; ctx.shadowBlur = 20;
  ctx.fillRect(w/2 - 16, 26, 32, h - 52); ctx.fillRect(26, h/2 - 16, w - 52, 32);
});
atlas.add('road_yongan', 384, 80, (ctx, w, h) => {
  ctx.fillStyle = '#1458b8'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = '#fff'; ctx.font = `bold 38px ${FONT_SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('永安路  YONGAN RD', w/2, h/2 + 1);
});
atlas.add('road_tingyu', 384, 80, (ctx, w, h) => {
  ctx.fillStyle = '#0e7c4f'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.fillStyle = '#fff'; ctx.font = `bold 38px ${FONT_SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('听雨街  TINGYU ST', w/2, h/2 + 1);
});
atlas.add('doormat', 256, 128, (ctx, w, h) => {
  ctx.fillStyle = '#26303a'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#c9a44c'; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#d8be78'; ctx.font = `bold 40px ${FONT_SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('欢迎光临', w/2, h/2 + 2);
});
atlas.add('car_license', 128, 40, (ctx, w, h) => {
  ctx.fillStyle = '#1d4fb0'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(2, 2, w-4, h-4);
  ctx.fillStyle = '#fff'; ctx.font = `bold 22px ${FONT_SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('浙A·T88Y6', w/2, h/2 + 1);
});
atlas.add('plaque_name', 384, 160, (ctx, w, h) => {
  ctx.fillStyle = '#c89c48'; ctx.fillRect(0, 0, w, h);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(255,255,255,0.3)'); g.addColorStop(0.5, 'rgba(0,0,0,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0.25)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#6e4c16'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#3c260c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `bold 52px ${FONT_KAI}`; ctx.fillText('听雨园 · 雨夜', w/2, 66);
  ctx.font = `20px ${FONT_SANS}`; ctx.fillText('TINGYU GARDEN · MINIATURE NO.07', w/2, 122);
});

// Build atlas texture
const atlasTex = gl.createTexture();
function uploadAtlas() {
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (anisoExt) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4));
}
// uploadAtlas() is invoked after atlas.pack() and scene construction in 07_main.js



