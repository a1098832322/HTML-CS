// ==== 07_main.js ====
// ============================================================================
// 07 MAIN: scene assembly, baked AO, lights, planar reflection, bloom, tilt-shift
// DoF, rain, three camera presets + free orbit/pan/zoom, UI & debug hooks
// ============================================================================

const NEAR = 0.15, FAR = 240.0;
const REFL_Y = 0.0;
const MAXL = 36;
const FOG_LINEAR = C('#1b2a40', 0.5);

// Scene GPU objects (populated during async staged init)
let mainGPU = null, glassGPU = null, groundGPU = null, waterGPU = null, fxGPU = null;
let rainVAO = null, rainVertCount = 0, quadVAO = null, dummyTex = null;
let sceneFbo = null, reflFbo = null, dofA = null, dofB = null, bloomFbos = [];
let glassCent = null, glassOrderBucket = null, glassCounts = null, glassSortedIdx = null;
const GLASS_NB = 512;
let activeLights = 0;
const lightPosArr = new Float32Array(MAXL * 4);
const lightColArr = new Float32Array(MAXL * 3);

// Camera state
const camCur = {
  pos: [-60.85, 25.52, 35.14],
  target: [-3.52, -1.79, -0.68],
  fov: 35 * Math.PI / 180,
  dofStrength: 0.45,
  focusRange: 34.0,
  focusBias: 0.0, // added to |pos-target| for focusDist
  bloomStrength: 0.5,
  exposure: 1.15,
};
const PRESETS = [
  { // 1. 微缩全景 (西南偏西高位俯瞰：石桥、园门、主亭、便利店层层错开互不遮挡，底座铭牌完整入画)
    pos: [-60.85, 25.52, 35.14], target: [-3.52, -1.79, -0.68], fovDeg: 35,
    dofStrength: 0.45, focusRange: 34.0, focusBias: 0.0, bloomStrength: 0.5, exposure: 1.15,
  },
  { // 2. 街角橱窗 (路口街角看便利店三面橱窗 + 湿沥青霓虹积水倒影)
    pos: [0.8, 1.72, 6.3], target: [8.3, 2.15, -2.1], fovDeg: 54,
    dofStrength: 0.3, focusRange: 11.0, focusBias: 0.0, bloomStrength: 0.46, exposure: 1.1,
  },
  { // 3. 石桥听雨 (园内西南隔荷塘净空看拱桥圆月倒影、主亭重檐、方亭漏窗)
    pos: [-15.8, 3.8, -1.4], target: [-7.6, 2.6, -9.0], fovDeg: 66,
    dofStrength: 0.32, focusRange: 14.0, focusBias: -0.5, bloomStrength: 0.5, exposure: 1.15,
  },
];
let curViewIdx = 0;
const camTrans = { active: false, t: 0, dur: 1.85, from: null, to: null };
let autoOrbit = false;
let rainTarget = 0.78, rainCur = 0.78;
let simTime = 12.0;
let autoLoop = true;
let postOverrides = null; // optional debug overrides {dofStrength, focusRange, exposure, bloomStrength}

function camDistance(p) {
  const dx = p.pos[0] - p.target[0], dy = p.pos[1] - p.target[1], dz = p.pos[2] - p.target[2];
  return Math.hypot(dx, dy, dz);
}

function setView(i, instant = false) {
  i = clamp(i | 0, 0, PRESETS.length - 1);
  curViewIdx = i;
  const p = PRESETS[i];
  document.querySelectorAll('.vbtn').forEach(el => {
    el.classList.toggle('active', Number(el.dataset.view) === i);
  });
  const dst = {
    pos: p.pos.slice(), target: p.target.slice(), fov: p.fovDeg * Math.PI / 180,
    dofStrength: p.dofStrength, focusRange: p.focusRange, focusBias: p.focusBias,
    bloomStrength: p.bloomStrength, exposure: p.exposure,
  };
  if (instant) {
    camTrans.active = false;
    Object.assign(camCur, dst);
    camCur.pos = dst.pos.slice(); camCur.target = dst.target.slice();
  } else {
    camTrans.from = {
      pos: camCur.pos.slice(), target: camCur.target.slice(), fov: camCur.fov,
      dofStrength: camCur.dofStrength, focusRange: camCur.focusRange, focusBias: camCur.focusBias,
      bloomStrength: camCur.bloomStrength, exposure: camCur.exposure,
    };
    camTrans.to = dst;
    camTrans.t = 0; camTrans.active = true;
  }
}

function updateCamTransition(dt) {
  if (!camTrans.active) return;
  camTrans.t += dt;
  const u = clamp(camTrans.t / camTrans.dur, 0, 1);
  // easeInOutCubic
  const e = u < 0.5 ? 4*u*u*u : 1 - Math.pow(-2*u + 2, 3) / 2;
  const f = camTrans.from, t = camTrans.to;
  for (let k = 0; k < 3; k++) {
    camCur.pos[k] = lerp(f.pos[k], t.pos[k], e);
    camCur.target[k] = lerp(f.target[k], t.target[k], e);
  }
  camCur.fov = lerp(f.fov, t.fov, e);
  camCur.dofStrength = lerp(f.dofStrength, t.dofStrength, e);
  camCur.focusRange = lerp(f.focusRange, t.focusRange, e);
  camCur.focusBias = lerp(f.focusBias, t.focusBias, e);
  camCur.bloomStrength = lerp(f.bloomStrength, t.bloomStrength, e);
  camCur.exposure = lerp(f.exposure, t.exposure, e);
  if (u >= 1) camTrans.active = false;
}

// Spherical helpers around target for manual orbit
function orbitBy(dTheta, dPhi) {
  camTrans.active = false;
  const dx = camCur.pos[0] - camCur.target[0], dy = camCur.pos[1] - camCur.target[1], dz = camCur.pos[2] - camCur.target[2];
  const r = Math.max(0.5, Math.hypot(dx, dy, dz));
  let theta = Math.atan2(dx, dz), phi = Math.acos(clamp(dy / r, -1, 1));
  theta += dTheta;
  phi = clamp(phi + dPhi, 0.05, Math.PI * 0.495);
  camCur.pos[0] = camCur.target[0] + r * Math.sin(phi) * Math.sin(theta);
  camCur.pos[1] = camCur.target[1] + r * Math.cos(phi);
  camCur.pos[2] = camCur.target[2] + r * Math.sin(phi) * Math.cos(theta);
}
function zoomBy(factor) {
  camTrans.active = false;
  const dx = camCur.pos[0] - camCur.target[0], dy = camCur.pos[1] - camCur.target[1], dz = camCur.pos[2] - camCur.target[2];
  const r = Math.hypot(dx, dy, dz) || 1;
  const nr = clamp(r * factor, 1.6, 120);
  const s = nr / r;
  camCur.pos[0] = camCur.target[0] + dx * s;
  camCur.pos[1] = camCur.target[1] + dy * s;
  camCur.pos[2] = camCur.target[2] + dz * s;
}
function panBy(dxScreen, dyScreen) {
  camTrans.active = false;
  const vx = camCur.target[0] - camCur.pos[0], vy = camCur.target[1] - camCur.pos[1], vz = camCur.target[2] - camCur.pos[2];
  const vl = Math.hypot(vx, vy, vz) || 1;
  const fx = vx / vl, fy = vy / vl, fz = vz / vl;
  // right = normalize(forward x up)
  let rx = fz, ry = 0, rz = -fx; // (f x (0,1,0)) = (-fz, 0, fx) -> fix sign below
  rx = -fz; rz = fx; // forward cross up: (fy*0 - fz*1, fz*0 - fx*0, fx*1 - fy*0) = (-fz, 0, fx)
  const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; rz /= rl;
  // camera up = right cross forward? true cam up = (-ry*r... ) compute cross(right, forward)? forward x right gives down -> right x forward gives up
  const ux = ry*fz - rz*fy, uy = rz*fx - rx*fz, uz = rx*fy - ry*fx;
  const scale = camDistance(camCur) * 0.0016;
  for (let k = 0; k < 3; k++) {
    const uArr = [ux, uy, uz], rArr = [rx, ry, rz];
    const d = (-dxScreen * rArr[k] + dyScreen * uArr[k]) * scale;
    camCur.pos[k] += d; camCur.target[k] += d;
  }
}

// ---------------- GPU helpers ----------------
function setCommonUniforms(P, vp, camPos, clipY, useRefl, w, h, timeSec) {
  const u = P.u;
  if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, vp);
  if (u.uCamPos) gl.uniform3fv(u.uCamPos, camPos);
  if (u.uTime) gl.uniform1f(u.uTime, timeSec);
  if (u.uRain) gl.uniform1f(u.uRain, rainCur);
  if (u.uClipY) gl.uniform1f(u.uClipY, clipY);
  if (u.uUseRefl) gl.uniform1f(u.uUseRefl, useRefl);
  if (u.uResolution) gl.uniform2f(u.uResolution, w, h);
  if (u.uFogColor) gl.uniform3fv(u.uFogColor, FOG_LINEAR);
  if (u.uLightPos) gl.uniform4fv(u.uLightPos, lightPosArr);
  if (u.uLightCol) gl.uniform3fv(u.uLightCol, lightColArr);
  if (u.uAtlas) gl.uniform1i(u.uAtlas, 0);
  if (u.uReflTex) gl.uniform1i(u.uReflTex, 1);
}

function bindSceneTextures(reflTex) {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, reflTex);
}

function drawBatch(g, P) {
  if (!g || !g.count) return;
  gl.bindVertexArray(g.vao);
  gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
}

function initQuadAndRain() {
  // Fullscreen triangle strip quad: location 0 vec2
  quadVAO = gl.createVertexArray();
  gl.bindVertexArray(quadVAO);
  const qb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, qb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);

  // Rain lines: 2 verts per drop (seed vec4 + tip float)
  const N = 12000;
  const rd = new Float32Array(N * 2 * 5);
  const rrng = mulberry32(987654);
  for (let i = 0; i < N; i++) {
    const sx = rrng(), ph = rrng(), w = rrng();
    const zSeed = rrng(); // use x as seed.x, derive second coordinate via hash in shader
    void zSeed;
    const o0 = i * 10, o1 = o0 + 5;
    rd[o0] = sx; rd[o0+1] = ph; rd[o0+2] = w; rd[o0+3] = w; rd[o0+4] = 0;
    rd[o1] = sx; rd[o1+1] = ph; rd[o1+2] = w; rd[o1+3] = w; rd[o1+4] = 1;
  }
  rainVAO = gl.createVertexArray();
  gl.bindVertexArray(rainVAO);
  const rb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, rb);
  gl.bufferData(gl.ARRAY_BUFFER, rd, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
  gl.bindVertexArray(null);
  rainVertCount = N * 2;

  // Dummy 1x1 texture to avoid FBO feedback loops when reflection not bound
  dummyTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, dummyTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 14, 22, 255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
}

function prepareGlassSorting() {
  if (!glassGPU || !glassGPU.count) return;
  const nT = glassGPU.count / 3;
  glassCent = new Float32Array(nT * 3);
  const idx = glassGPU._fullIdx;
  const d = glassBatch.data;
  for (let t = 0; t < nT; t++) {
    const i0 = idx[t*3] * 16, i1 = idx[t*3+1] * 16, i2 = idx[t*3+2] * 16;
    glassCent[t*3]   = (d[i0] + d[i1] + d[i2]) / 3;
    glassCent[t*3+1] = (d[i0+1] + d[i1+1] + d[i2+1]) / 3;
    glassCent[t*3+2] = (d[i0+2] + d[i1+2] + d[i2+2]) / 3;
  }
  glassOrderBucket = new Uint32Array(nT);
  glassCounts = new Uint32Array(GLASS_NB + 1);
  glassSortedIdx = new Uint32Array(glassGPU.count);
}

function drawSortedGlass(camPos) {
  if (!glassGPU || !glassGPU.count) return;
  const nT = glassCent.length / 3;
  if (!nT) return;
  const cx = camPos[0], cy = camPos[1], cz = camPos[2];
  glassCounts.fill(0);
  for (let t = 0; t < nT; t++) {
    const dx = glassCent[t*3] - cx, dy = glassCent[t*3+1] - cy, dz = glassCent[t*3+2] - cz;
    const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
    const b = clamp((dist * 4) | 0, 0, GLASS_NB - 1);
    glassOrderBucket[t] = b;
    glassCounts[b]++;
  }
  // prefix sum from far bucket to near bucket (far-to-near draw order)
  let sum = 0;
  for (let b = GLASS_NB - 1; b >= 0; b--) {
    const c = glassCounts[b];
    glassCounts[b] = sum;
    sum += c;
  }
  for (let t = 0; t < nT; t++) {
    const pos = glassCounts[glassOrderBucket[t]]++;
    glassSortedIdx[pos*3]   = glassGPU._fullIdx[t*3];
    glassSortedIdx[pos*3+1] = glassGPU._fullIdx[t*3+1];
    glassSortedIdx[pos*3+2] = glassGPU._fullIdx[t*3+2];
  }
  gl.bindVertexArray(glassGPU.vao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, glassGPU.ibo);
  gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, glassSortedIdx);
  gl.drawElements(gl.TRIANGLES, glassGPU.count, gl.UNSIGNED_INT, 0);
}

function ensureFBOs() {
  const maxDpr = Math.min(window.devicePixelRatio || 1, 1.75);
  const W = Math.max(64, Math.round(canvas.clientWidth * maxDpr));
  const H = Math.max(64, Math.round(canvas.clientHeight * maxDpr));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  if (!sceneFbo) {
    sceneFbo = createFBO(W, H, true, true);
    const rw = Math.max(32, Math.round(W * 0.65)), rh = Math.max(32, Math.round(H * 0.65));
    reflFbo = createFBO(rw, rh, true, false);
    dofA = createFBO(Math.max(16, W >> 2), Math.max(16, H >> 2), false, false);
    dofB = createFBO(dofA.w, dofA.h, false, false);
    for (let i = 0; i < 4; i++) {
      const s = 1 << (i + 1);
      const bw = Math.max(8, Math.round(W / s)), bh = Math.max(8, Math.round(H / s));
      bloomFbos.push({ a: createFBO(bw, bh, false, false), b: createFBO(bw, bh, false, false), w: bw, h: bh });
    }
  } else {
    resizeFBO(sceneFbo, W, H);
    resizeFBO(reflFbo, Math.max(32, Math.round(W * 0.65)), Math.max(32, Math.round(H * 0.65)));
    resizeFBO(dofA, Math.max(16, W >> 2), Math.max(16, H >> 2));
    resizeFBO(dofB, dofA.w, dofA.h);
    for (let i = 0; i < 4; i++) {
      const s = 1 << (i + 1);
      resizeFBO(bloomFbos[i].a, Math.max(8, Math.round(W / s)), Math.max(8, Math.round(H / s)));
      resizeFBO(bloomFbos[i].b, bloomFbos[i].a.w, bloomFbos[i].a.h);
      bloomFbos[i].w = bloomFbos[i].a.w; bloomFbos[i].h = bloomFbos[i].a.h;
    }
  }
}

function drawSky(vp, camPos, w, h) {
  gl.useProgram(progSky.prog);
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);
  gl.disable(gl.BLEND);
  if (progSky.u.uInvVP) gl.uniformMatrix4fv(progSky.u.uInvVP, false, M4.invert(vp));
  if (progSky.u.uCamPos) gl.uniform3fv(progSky.u.uCamPos, camPos);
  if (progSky.u.uTime) gl.uniform1f(progSky.u.uTime, simTime);
  if (progSky.u.uRain) gl.uniform1f(progSky.u.uRain, rainCur);
  if (progSky.u.uResolution) gl.uniform2f(progSky.u.uResolution, w, h);
  if (progSky.u.uFogColor) gl.uniform3fv(progSky.u.uFogColor, FOG_LINEAR);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
}

function blurInto(srcTex, dstA, dstB, srcW, srcH, r1, r2) {
  gl.useProgram(progBlur.prog);
  gl.uniform1i(progBlur.u.uTex, 0);
  gl.bindVertexArray(quadVAO);
  const passes = r2 ? [[r1, r1], [r2, r2]] : [[r1, r1]];
  for (const [rh, rv] of passes) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dstB.fbo);
    gl.viewport(0, 0, dstB.w, dstB.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.uniform2f(progBlur.u.uDir, rh / srcW, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindFramebuffer(gl.FRAMEBUFFER, dstA.fbo);
    gl.viewport(0, 0, dstA.w, dstA.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dstB.tex);
    gl.uniform2f(progBlur.u.uDir, 0, rv / srcH);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    srcTex = dstA.tex;
  }
}

function renderFrame() {
  ensureFBOs();
  updateActiveLights();
  const W = sceneFbo.w, H = sceneFbo.h;
  const aspect = W / H;
  const P = M4.perspective(camCur.fov, aspect, NEAR, FAR);
  const V = M4.lookAt(camCur.pos, camCur.target, [0, 1, 0]);
  const VP = M4.mul(P, V);
  const vx = camCur.target[0] - camCur.pos[0], vy = camCur.target[1] - camCur.pos[1], vz = camCur.target[2] - camCur.pos[2];
  const vl = Math.hypot(vx, vy, vz) || 1;
  const pitch = vy / vl;
  const dist = camDistance(camCur);

  gl.disable(gl.CULL_FACE);

  // ---------------- 1. Planar reflection pass ----------------
  gl.bindFramebuffer(gl.FRAMEBUFFER, reflFbo.fbo);
  gl.viewport(0, 0, reflFbo.w, reflFbo.h);
  gl.clearColor(0.004, 0.007, 0.012, 1.0);
  gl.depthMask(true);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.BLEND);

  // Mirror across plane y = REFL_Y: y' = 2*REFL_Y - y
  const S = new Float32Array([1,0,0,0, 0,-1,0,0, 0,0,1,0, 0, 2*REFL_Y, 0, 1]);
  const Vrefl = M4.mul(V, S);
  const VPrefl = M4.mul(P, Vrefl);
  const camMirror = [camCur.pos[0], 2*REFL_Y - camCur.pos[1], camCur.pos[2]];
  drawSky(VPrefl, camMirror, reflFbo.w, reflFbo.h);

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  bindSceneTextures(dummyTex); // unit 1 bound to dummy (never feedback)
  // Mesh in reflection
  gl.useProgram(progMesh.prog);
  setCommonUniforms(progMesh, VPrefl, camMirror, REFL_Y + 0.005, 0.0, reflFbo.w, reflFbo.h, simTime);
  drawBatch(mainGPU, progMesh);
  if (typeof drawBotsPass === 'function') drawBotsPass(VPrefl, camMirror, reflFbo.w, reflFbo.h);

  // ---------------- 2. Main scene pass ----------------
  gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo.fbo);
  gl.viewport(0, 0, W, H);
  gl.depthMask(true);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  drawSky(VP, camCur.pos, W, H);
  bindSceneTextures(reflFbo.tex);

  // Opaque architecture
  gl.useProgram(progMesh.prog);
  setCommonUniforms(progMesh, VP, camCur.pos, -999, 1.0, W, H, simTime);
  drawBatch(mainGPU, progMesh);
  if (typeof drawBotsPass === 'function') drawBotsPass(VP, camCur.pos, W, H);

  // Ground (wet asphalt, sidewalks, tiles, garden paths)
  gl.useProgram(progGround.prog);
  setCommonUniforms(progGround, VP, camCur.pos, -999, 1.0, W, H, simTime);
  drawBatch(groundGPU, progGround);

  // Pond water
  gl.useProgram(progWater.prog);
  setCommonUniforms(progWater, VP, camCur.pos, -999, 1.0, W, H, simTime);
  drawBatch(waterGPU, progWater);

  // Transparent glass (back-to-front alpha blend, depth read but no write)
  gl.useProgram(progMesh.prog);
  setCommonUniforms(progMesh, VP, camCur.pos, -999, 1.0, W, H, simTime);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);
  drawSortedGlass(camCur.pos);

  // Additive FX (light cones & eave rain curtains)
  gl.blendFunc(gl.ONE, gl.ONE);
  drawBatch(fxGPU, progMesh);

  // Rain streaks (additive lines, lit by point lights)
  gl.useProgram(progRain.prog);
  if (progRain.u.uVP) gl.uniformMatrix4fv(progRain.u.uVP, false, VP);
  if (progRain.u.uTime) gl.uniform1f(progRain.u.uTime, simTime);
  if (progRain.u.uRain) gl.uniform1f(progRain.u.uRain, rainCur);
  if (progRain.u.uCamPos) gl.uniform3fv(progRain.u.uCamPos, camCur.pos);
  if (progRain.u.uLightPos) gl.uniform4fv(progRain.u.uLightPos, lightPosArr);
  if (progRain.u.uLightCol) gl.uniform3fv(progRain.u.uLightCol, lightColArr);
  gl.bindVertexArray(rainVAO);
  gl.drawArrays(gl.LINES, 0, rainVertCount);

  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);

  // ---------------- 3. Post: DoF blur buffer (quarter res) ----------------
  gl.useProgram(progDown.prog);
  gl.uniform1i(progDown.u.uTex, 0);
  gl.bindVertexArray(quadVAO);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, sceneFbo.tex);
  gl.uniform2f(progDown.u.uTexel, 1 / W, 1 / H);
  gl.bindFramebuffer(gl.FRAMEBUFFER, dofA.fbo);
  gl.viewport(0, 0, dofA.w, dofA.h);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  blurInto(dofA.tex, dofA, dofB, dofA.w, dofA.h, 1.6, 3.2);

  // ---------------- 4. Post: Bloom pyramid ----------------
  gl.useProgram(progBright.prog);
  gl.uniform1i(progBright.u.uTex, 0);
  gl.bindVertexArray(quadVAO);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, sceneFbo.tex);
  gl.bindFramebuffer(gl.FRAMEBUFFER, bloomFbos[0].a.fbo);
  gl.viewport(0, 0, bloomFbos[0].a.w, bloomFbos[0].a.h);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  blurInto(bloomFbos[0].a.tex, bloomFbos[0].a, bloomFbos[0].b, bloomFbos[0].w, bloomFbos[0].h, 1.0, 2.2);

  for (let i = 1; i < 4; i++) {
    const prev = bloomFbos[i-1].a, cur = bloomFbos[i].a;
    gl.useProgram(progDown.prog);
    gl.uniform1i(progDown.u.uTex, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, prev.tex);
    gl.uniform2f(progDown.u.uTexel, 1 / bloomFbos[i-1].w, 1 / bloomFbos[i-1].h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cur.fbo);
    gl.viewport(0, 0, cur.w, cur.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    blurInto(cur.tex, cur, bloomFbos[i].b, cur.w, cur.h, 1.1, 2.4);
  }

  // ---------------- 5. Final composite ----------------
  const po = postOverrides || {};
  const focusDist = dist + camCur.focusBias;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(progComp.prog);
  const texUnits = [sceneFbo.tex, dofA.tex, bloomFbos[0].a.tex, bloomFbos[1].a.tex, bloomFbos[2].a.tex, bloomFbos[3].a.tex, sceneFbo.depthTex];
  for (let i = 0; i < texUnits.length; i++) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, texUnits[i]);
  }
  const cu = progComp.u;
  gl.uniform1i(cu.uScene, 0);
  gl.uniform1i(cu.uDof, 1);
  gl.uniform1i(cu.uBloom0, 2);
  gl.uniform1i(cu.uBloom1, 3);
  gl.uniform1i(cu.uBloom2, 4);
  gl.uniform1i(cu.uBloom3, 5);
  gl.uniform1i(cu.uDepth, 6);
  gl.uniform1f(cu.uNear, NEAR);
  gl.uniform1f(cu.uFar, FAR);
  gl.uniform1f(cu.uFocusDist, focusDist);
  gl.uniform1f(cu.uFocusRange, po.focusRange !== undefined ? po.focusRange : camCur.focusRange);
  gl.uniform1f(cu.uDofStrength, po.dofStrength !== undefined ? po.dofStrength : camCur.dofStrength);
  gl.uniform1f(cu.uBloomStrength, po.bloomStrength !== undefined ? po.bloomStrength : camCur.bloomStrength);
  gl.uniform1f(cu.uExposure, po.exposure !== undefined ? po.exposure : camCur.exposure);
  gl.uniform1f(cu.uTime, simTime);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindVertexArray(null);
}


// ---- 以下为场景构建与灯光选择（原 07_main 片段，位置不变）----
function installHelperGuards() {
  const names = [
    'blob', 'taihuRock', 'lantern', 'curvedRoof', 'finial', 'dougong', 'meirenkao', 'stoneLantern',
    'whiteWall', 'leakWindow', 'moonGateWall', 'redMaple', 'pineTree', 'bambooClump', 'weepingWillow',
    'camphorTree', 'acUnit', 'facadeWindow', 'hangingLantern',
    'placeMeirenkaoOutward', 'stoneTableSet', 'buildMainPavilion', 'buildSquarePavilion', 'corridorRoof',
    'buildCorridorSeg', 'archBridge', 'car', 'vendingMachine',
    'pitchedRoof', 'stoneLion', 'bottleRailing', 'shrubBall', 'lotusFlower', 'lotusLeaf', 'buildGarden', 'groundQuad',
    'texDisc', 'bottle', 'paperCup', 'stoolHigh', 'prodBox', 'buildConvenience',
    'projectingSign', 'lanternRow', 'diningSet', 'woodLatticeWindow', 'buildNoodleShop', 'buildTeaHouse',
    'buildBBQShop', 'flowerBucket', 'buildFlowerShop', 'fruitPile', 'buildFruitShop',
    'curbRun', 'buildGroundAndCurbs', 'trafficSignalHead', 'pedSignal', 'buildTrafficSignals', 'streetLamp',
    'buildStreetLamps', 'buildRoadNameSign', 'buildBusStop', 'bicycle', 'buildVehiclesAndBikes', 'hydrant',
    'trashBinPair', 'bollard', 'parkBench', 'plasticStool', 'marketTable', 'marketCanopy', 'buildNightMarket',
    'buildNewsKiosk', 'buildPocketPark', 'buildSBlock', 'buildStreetFurniture', 'buildStreetLife',
    'addFlatPoly', 'stringLights', 'fxRainCurtainHex', 'lightCone',
  ];
  for (const nm of names) {
    const fn = globalThis[nm];
    if (typeof fn === 'function' && !fn.__bGuarded) {
      const g = guardBatchArgs(fn);
      g.__bGuarded = true;
      globalThis[nm] = g;
    }
  }
}

function buildAllSceneGeometry() {
  // Isolate all Batch state (material/mode/tex/matrix) per helper to prevent cross-object leaks
  installHelperGuards();

  // Pack texture atlas FIRST so all T(name) lookups return final UV rects
  atlas.pack();
  uploadAtlas();

  buildGarden(mainBatch, glassBatch, groundBatch, waterBatch);
  buildConvenience(mainBatch, glassBatch, groundBatch);
  buildNoodleShop(mainBatch, glassBatch, groundBatch);
  buildTeaHouse(mainBatch, glassBatch, groundBatch);
  buildBBQShop(mainBatch, glassBatch, groundBatch);
  buildFlowerShop(mainBatch, glassBatch, groundBatch);
  buildFruitShop(mainBatch, glassBatch, groundBatch);
  buildStreetLife(mainBatch, glassBatch, groundBatch);

  // Re-upload atlas in case any builder registered extra textures (pack() keeps positions deterministic)
  if (atlas.dirty) { atlas.pack(); uploadAtlas(); }

  // Baked voxel AO on opaque architecture (skip glass/fx)
  bakeAO([mainBatch]);

  mainGPU = uploadBatch(mainBatch, false);
  glassGPU = uploadBatch(glassBatch, true);
  groundGPU = uploadBatch(groundBatch, false);
  waterGPU = uploadBatch(waterBatch, false);
  fxGPU = uploadBatch(fxBatch, false);

  prepareGlassSorting();
  initQuadAndRain();

  // Normalize base priority classes; per-view distance weighting happens dynamically each frame
  for (const l of lights) {
    if (l.prio >= 0.99) l.prio = 0.45;
    const dxP = l.pos[0] + 7.5, dzP = l.pos[2] + 13.4;
    if (Math.hypot(dxP, dzP) < 5.5) l.prio = Math.min(l.prio, 0.1);
    if (l.pos[0] > -20.5 && l.pos[0] < -3.5 && l.pos[2] > -20.5 && l.pos[2] < -0.5) l.prio = Math.min(l.prio, 0.2);
    const dzB = l.pos[2] + 6.25;
    if (Math.hypot(dxP, dzB) < 4.5) l.prio = Math.min(l.prio, 0.14);
  }
  updateActiveLights();
}

// Dynamically pick the 36 most relevant point lights for the current camera view
function updateActiveLights() {
  const tx = camCur.target[0], ty = camCur.target[1], tz = camCur.target[2];
  const px = camCur.pos[0], py = camCur.pos[1], pz = camCur.pos[2];
  const vx = tx - px, vy = ty - py, vz = tz - pz;
  const vLen2 = vx*vx + vy*vy + vz*vz || 1;
  const scored = lights.map((l, idx) => {
    const lx = l.pos[0], ly = l.pos[1], lz = l.pos[2];
    const dt = Math.hypot(lx - tx, ly - ty, lz - tz);
    let t = ((lx - px)*vx + (ly - py)*vy + (lz - pz)*vz) / vLen2;
    t = clamp(t, 0, 1);
    const dl = Math.hypot(lx - (px + vx*t), ly - (py + vy*t), lz - (pz + vz*t));
    const score = Math.min(l.prio, 0.8) * 5.0 + Math.max(0, dt - 11) * 0.2 + Math.max(0, dl - 16) * 0.05;
    return { l, idx, score };
  });
  scored.sort((a, b) => (Math.abs(a.score - b.score) > 1e-5 ? a.score - b.score : a.idx - b.idx));
  activeLights = Math.min(MAXL, scored.length);
  lightPosArr.fill(0); lightColArr.fill(0);
  for (let i = 0; i < activeLights; i++) {
    const l = scored[i].l;
    lightPosArr[i*4] = l.pos[0]; lightPosArr[i*4+1] = l.pos[1]; lightPosArr[i*4+2] = l.pos[2];
    lightPosArr[i*4+3] = l.range;
    lightColArr[i*3] = l.col[0]; lightColArr[i*3+1] = l.col[1]; lightColArr[i*3+2] = l.col[2];
  }
}


// Debug / automation interface
window.__app = {
  ready: false,
  setView(i, instant = true) { setView(i, instant); },
  setCam(px, py, pz, tx, ty, tz, fovDeg, dofStrength, focusRange) {
    camTrans.active = false; autoOrbit = false;
    camCur.pos = [px, py, pz];
    camCur.target = [tx, ty, tz];
    if (fovDeg !== undefined) camCur.fov = fovDeg * Math.PI / 180;
    if (dofStrength !== undefined) camCur.dofStrength = dofStrength;
    if (focusRange !== undefined) camCur.focusRange = focusRange;
  },
  setPost(o) { postOverrides = o; },
  setRain(r) { rainTarget = r; rainCur = r; },
  setAutoLoop(v) { autoLoop = !!v; lastRAF = 0; if (autoLoop) requestAnimationFrame(loop); },
  setAutoOrbit(v) { autoOrbit = !!v; },
  renderAt(t) { if (t !== undefined) simTime = t; renderFrame(); },
  hideLoader() { const l = document.getElementById('loader'); if (l) l.style.display = 'none'; },
  info() {
    return {
      ready: this.ready,
      verts: {
        main: mainGPU ? mainGPU.vertCount : 0,
        glass: glassGPU ? glassGPU.vertCount : 0,
        ground: groundGPU ? groundGPU.vertCount : 0,
        water: waterGPU ? waterGPU.vertCount : 0,
        fx: fxGPU ? fxGPU.vertCount : 0,
      },
      lightsTotal: lights.length,
      lightsUsed: activeLights,
      atlasSize: ATLAS_SIZE,
      atlasCount: atlas.items.length,
      glError: gl.getError(),
      cam: { pos: camCur.pos.slice(), target: camCur.target.slice(), fovDeg: camCur.fov * 180 / Math.PI },
    };
  },
};

