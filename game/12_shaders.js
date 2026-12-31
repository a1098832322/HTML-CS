// ==== 03_shaders.js ====
// ============================================================================
// 03 SHADERS (WebGL2 / GLSL ES 3.00)
// All intermediate FBOs store linear HDR * 0.1 (ENC) for extension-free HDR.
// ============================================================================
const GLSL_COMMON = `#version 300 es
precision highp float;
precision highp int;
#define ENC 0.1
#define MAXL 36
uniform vec4 uLightPos[MAXL];
uniform vec3 uLightCol[MAXL];
uniform vec3 uCamPos;
uniform float uTime;
uniform float uRain;
uniform float uClipY;
uniform float uUseRefl;
uniform sampler2D uAtlas;
uniform sampler2D uReflTex;
uniform vec2 uResolution;
uniform vec3 uFogColor;

vec3 srgb2lin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  float a = hash12(i), b = hash12(i+vec2(1,0)), c = hash12(i+vec2(0,1)), d = hash12(i+vec2(1,1));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a*vnoise(p); p = p*2.03 + vec2(17.1, 31.7); a *= 0.5; }
  return s / 0.9375;
}

// raindrop ripples -> xz normal perturbation, z: crest sparkle
vec3 ripples(vec2 p, float t, float rainAmt) {
  vec3 acc = vec3(0.0);
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    vec2 uv = p * (2.1 + fl*0.85) + vec2(fl*13.7, fl*7.3);
    vec2 cell = floor(uv);
    vec2 f = fract(uv);
    float rnd = hash12(cell + fl*91.0);
    float actDrop = step(1.0 - rainAmt*1.05, rnd);
    vec2 center = vec2(0.5) + (hash22(cell + 5.2) - 0.5)*0.5;
    float period = 1.15 + fl*0.23;
    float ph = fract(t / period + rnd*7.13 + fl*0.37);
    float d = length(f - center);
    float radius = ph * 0.62;
    float band = (d - radius) * 22.0;
    float ring = exp(-band*band) * (1.0 - ph) * (1.0 - ph);
    vec2 dir = (f - center) / max(d, 0.001);
    float slope = ring * sin((d - radius)*85.0) * 1.6;
    // secondary inner ring
    float r2 = max(radius - 0.12, 0.0);
    float band2 = (d - r2)*26.0;
    slope += exp(-band2*band2)*(1.0-ph)*sin((d-r2)*90.0)*0.7;
    acc.xy += dir * slope * actDrop;
    // initial splash bright dot
    float sp = smoothstep(0.11, 0.0, ph) * smoothstep(0.09, 0.0, d) * actDrop;
    acc.z += sp;
  }
  return acc;
}

vec3 evalLights(vec3 P, vec3 N, vec3 V, vec3 albedo, float rough, float specMul) {
  vec3 col = vec3(0.0);
  float shin = mix(190.0, 7.0, clamp(rough,0.0,1.0)*clamp(rough,0.0,1.0));
  float specStr = mix(1.4, 0.05, clamp(rough,0.0,1.0)) * specMul;
  for (int i = 0; i < MAXL; i++) {
    float range = uLightPos[i].w;
    if (range <= 0.0) continue;
    vec3 L = uLightPos[i].xyz - P;
    float d2 = dot(L, L);
    float r2 = range*range;
    if (d2 > r2) continue;
    float d = sqrt(d2);
    L /= max(d, 0.001);
    float att = clamp(1.0 - d2/r2, 0.0, 1.0);
    att = att*att / (1.0 + d2*0.28);
    float ndl = max(dot(N, L), 0.0);
    float wrap = max((dot(N, L) + 0.28)/1.28, 0.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), shin) * specStr;
    vec3 lc = uLightCol[i];
    col += lc * att * (albedo * mix(ndl, wrap, 0.3) + spec);
  }
  return col;
}

vec3 applyFog(vec3 col, float dist) {
  float f = 1.0 - exp(-pow(max(dist, 0.0)*0.0085, 1.65));
  return mix(col, uFogColor, clamp(f, 0.0, 0.85));
}
`;

const VS_MESH = GLSL_COMMON + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec3 aCol;
layout(location=3) in vec3 aEmi;
layout(location=4) in vec2 aUV;
layout(location=5) in vec2 aMat;
uniform mat4 uVP;
out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vCol;
out vec3 vEmi;
out vec2 vUV;
out vec2 vMat;
void main() {
  vec3 p = aPos;
  float mode = aMat.x;
  if (abs(mode - 6.0) < 0.3 || abs(mode - 7.0) < 0.3) {
    float sway = clamp(p.y*0.18, 0.15, 1.0);
    p.x += sin(uTime*1.65 + p.z*1.1 + p.y*0.7) * 0.032 * sway * (0.5+uRain);
    p.z += cos(uTime*1.25 + p.x*1.3 + p.y*0.5) * 0.028 * sway * (0.5+uRain);
  }
  vWorldPos = p;
  vNormal = aNorm;
  vCol = aCol;
  vEmi = aEmi;
  vUV = aUV;
  vMat = aMat;
  gl_Position = uVP * vec4(p, 1.0);
}
`;

const FS_MESH = GLSL_COMMON + `
in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vCol;
in vec3 vEmi;
in vec2 vUV;
in vec2 vMat;
out vec4 outColor;

void main() {
  if (vWorldPos.y < uClipY) discard;
  float mode = vMat.x;
  float prm = vMat.y;
  vec3 P = vWorldPos;
  vec3 toCam = uCamPos - P;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.001);
  vec3 N = normalize(vNormal);
  vec3 hdr = vec3(0.0);
  vec2 scr = gl_FragCoord.xy / uResolution;

  if (mode > 3.5 && mode < 4.5) {
    // GLASS: alpha blend with fresnel reflections
    vec3 Ng = N;
    if (dot(Ng, V) < 0.0) Ng = -Ng;
    float ndv = abs(dot(Ng, V));
    float F = 0.03 + 0.97*pow(1.0 - ndv, 5.0);
    // Vertical window glass cannot use horizontal ground planar reflection (wrong plane parallax -> ghost shelves).
    // Use crisp night-sky/neon ambient fresnel sheen + sharp point-light specular glints instead.
    vec3 envSheen = mix(vec3(0.035, 0.055, 0.09), vec3(0.11, 0.15, 0.22), clamp(Ng.y*0.6 + 0.4, 0.0, 1.0));
    // point light speculars on glass
    vec3 spec = vec3(0.0);
    for (int i = 0; i < MAXL; i++) {
      float range = uLightPos[i].w;
      if (range <= 0.0) continue;
      vec3 L = uLightPos[i].xyz - P;
      float d2 = dot(L,L);
      if (d2 > range*range) continue;
      float d = sqrt(d2);
      L /= d;
      float att = pow(clamp(1.0 - d2/(range*range), 0.0, 1.0), 2.0) / (1.0 + d2*0.25);
      vec3 H = normalize(L + V);
      spec += uLightCol[i] * pow(max(dot(Ng, H), 0.0), 200.0) * att * 0.42;
    }
    // faint raindrop trails running down window panes
    float streak = smoothstep(0.9, 0.99, vnoise(vec2(P.x*42.0 + P.z*42.0, P.y*1.3 + uTime*0.4))) * 0.012;
    float alpha = clamp(prm*0.14 + F*0.42 + 0.009, 0.008, 0.26);
    vec3 gcol = envSheen * (0.35 + F*2.2) + spec + streak + vec3(0.004, 0.007, 0.012);
    outColor = vec4(gcol * ENC, alpha);
    return;
  }

  if (mode > 7.5 && mode < 8.5) {
    // Volumetric light cone (additive)
    float centerGlow = pow(abs(dot(N, V)), 2.2);
    float h = clamp(vUV.y, 0.0, 1.0); // 1 top (lamp), 0 bottom
    float fade = pow(h, 1.4) * smoothstep(0.0, 0.18, h);
    float dust = 0.85 + 0.3*vnoise(vec2(vUV.x*20.0, h*6.0 - uTime*1.2));
    float a = centerGlow * fade * prm * dust * (0.7 + uRain*0.6);
    outColor = vec4(vEmi * a * ENC, 0.0);
    return;
  }

  if (mode > 8.5 && mode < 9.5) {
    // Eave rain curtain (uv.x = meters along eave, uv.y = meters below eave)
    float cid = floor(vUV.x * 14.0);
    float rnd = hash12(vec2(cid, floor(P.x*0.2 + P.z*0.2)));
    float actDrop = step(1.0 - uRain*0.8, rnd);
    float fall = fract(vUV.y*1.1 - uTime*(3.0 + rnd*1.8) + rnd*13.0);
    float streakLen = smoothstep(0.0, 0.14, fall) * smoothstep(0.5, 0.14, fall);
    float lineMask = smoothstep(0.11, 0.0, abs(fract(vUV.x*14.0) - 0.5));
    float baseSheet = 0.012 * (0.6 + 0.4*vnoise(vec2(vUV.x*40.0, vUV.y*3.0 - uTime*5.0)));
    float hFade = smoothstep(0.0, 0.18, vUV.y) * mix(1.0, 0.35, smoothstep(0.6, 2.9, vUV.y));
    float dFade = smoothstep(1.3, 4.5, length(uCamPos - P));
    float a = (streakLen * lineMask * 0.42 + baseSheet) * actDrop * hFade * dFade;
    outColor = vec4(vEmi * a * ENC, 0.0);
    return;
  }

  if (mode > 9.5 && mode < 10.5) {
    // Additive textured glow decal (e.g. tabletop warm light pool) — no fog square, pure additive
    vec3 trgb = srgb2lin(texture(uAtlas, vUV).rgb);
    outColor = vec4(trgb * prm * ENC, 0.0);
    return;
  }

  float rough = 0.75;
  vec3 albedo = vCol;
  vec3 emis = vEmi;
  float specMul = 1.0;

  if (mode < 0.5) {
    // solid
  } else if (mode < 1.5) {
    vec4 t = texture(uAtlas, vUV);
    albedo = vCol * srgb2lin(t.rgb);
  } else if (mode < 2.5) {
    vec4 t = texture(uAtlas, vUV);
    vec3 tl = srgb2lin(t.rgb);
    albedo = tl * 0.25;
    emis = tl * prm;
  } else if (mode < 3.5) {
    // lit texture where emissive tint multiplies tex (or plain lit dark)
    vec4 t = texture(uAtlas, vUV);
    vec3 tl = srgb2lin(t.rgb);
    albedo = vCol * tl;
    emis = tl * emis;
  } else if (mode < 4.5) {
    // handled
  } else if (mode < 5.5) {
    // pure emissive
    outColor = vec4((emis + vCol) * ENC, 1.0);
    return;
  } else if (mode < 6.5) {
    // foliage two-sided + wrap subsurface
    rough = prm;
    if (dot(N, V) < 0.0) N = -N;
    float hemi = mix(0.05, 0.17, N.y*0.5 + 0.5);
    vec3 amb = albedo * vec3(0.45, 0.62, 0.95) * hemi * 2.4;
    vec3 dirL = albedo * max(dot(N, normalize(vec3(-0.4, 0.85, -0.3))), 0.0) * vec3(0.12, 0.15, 0.22);
    hdr = albedo * 0.0 + amb + dirL + evalLights(P, N, V, albedo, rough, 0.45) + emis;
    hdr = applyFog(hdr, dist);
    outColor = vec4(hdr * ENC, 1.0);
    return;
  } else if (mode < 7.5) {
    vec4 t = texture(uAtlas, vUV);
    albedo = vCol * srgb2lin(t.rgb);
    rough = prm;
    if (dot(N, V) < 0.0) N = -N;
    emis = srgb2lin(t.rgb) * emis;
  }

  // standard lighting: cool rainy night ambient + moonlight + point lights
  float hemiMix = N.y*0.5 + 0.5;
  vec3 skyAmb = mix(vec3(0.022, 0.03, 0.045), vec3(0.095, 0.13, 0.20), hemiMix);
  // subtle warm ground bounce near streets
  vec3 diff = albedo * skyAmb * 1.5;
  vec3 moonDir = normalize(vec3(-0.35, 0.85, -0.4));
  diff += albedo * max(dot(N, moonDir), 0.0) * vec3(0.085, 0.115, 0.17);

  // environment specular (wet sheen)
  float ndv = max(dot(N, V), 0.0);
  float F0 = mix(0.04, 0.06, 1.0 - rough);
  float fres = F0 + (1.0 - F0)*pow(1.0 - ndv, 5.0);
  vec3 envRefl = mix(vec3(0.04,0.06,0.095), vec3(0.11,0.15,0.22), clamp(reflect(-V, N).y*0.5+0.5, 0.0, 1.0));

  hdr = diff + evalLights(P, N, V, albedo, rough, specMul) + emis + envRefl * fres * (1.1 - rough) * 2.2;
  hdr = applyFog(hdr, dist);
  // Tabletop far perimeter dissolves into rainy night mist (no hard horizon strip)
  if (P.y < -1.82) {
    float tr = length(P.xz);
    hdr = mix(hdr, uFogColor * 1.16, smoothstep(26.0, 105.0, tr));
  }
  outColor = vec4(hdr * ENC, 1.0);
}
`;

// ---------------- GROUND SHADER ----------------
const VS_GROUND = GLSL_COMMON + `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec3 aCol;
layout(location=3) in vec3 aEmi;
layout(location=4) in vec2 aUV;
layout(location=5) in vec2 aMat;
uniform mat4 uVP;
out vec3 vWorldPos;
out vec2 vMat;
void main() {
  vWorldPos = aPos;
  vMat = aMat;
  gl_Position = uVP * vec4(aPos, 1.0);
}
`;

const FS_GROUND = GLSL_COMMON + `
in vec3 vWorldPos;
in vec2 vMat;
out vec4 outColor;

float rectMask(vec2 p, vec4 r) {
  vec2 a = smoothstep(r.xy - 0.02, r.xy + 0.02, p);
  vec2 b = 1.0 - smoothstep(r.zw - 0.02, r.zw + 0.02, p);
  return a.x*a.y*b.x*b.y;
}
float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba)/dot(ba, ba), 0.0, 1.0);
  return length(pa - ba*h);
}
float stonePavers(vec2 p, out float seam) {
  float row = floor(p.y / 0.42);
  float x = p.x + mod(row, 2.0)*0.45;
  vec2 g = vec2(fract(x/0.9), fract(p.y/0.42));
  seam = (1.0 - smoothstep(0.012, 0.026, min(g.x, 1.0-g.x)*0.9)) + (1.0 - smoothstep(0.012, 0.028, min(g.y, 1.0-g.y)*0.42));
  float id = hash12(vec2(floor(x/0.9), row));
  return 0.72 + id*0.45;
}
float brickTex(vec2 p, float size, out float seam) {
  float row = floor(p.y / size);
  float x = p.x + mod(row, 2.0)*size*0.5;
  vec2 g = vec2(fract(x/size), fract(p.y/size));
  seam = (1.0 - smoothstep(0.012, 0.03, min(g.x, 1.0-g.x)*size)) + (1.0 - smoothstep(0.012, 0.03, min(g.y, 1.0-g.y)*size));
  return hash12(vec2(floor(x/size), row));
}

void main() {
  if (vWorldPos.y < uClipY) discard;
  int zone = int(vMat.x + 0.5);
  vec2 p = vWorldPos.xz;
  float y = vWorldPos.y;
  vec3 toCam = uCamPos - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.001);
  float ndv = max(V.y, 0.0);

  vec3 alb = vec3(0.05);
  float rough = 0.4;
  float puddle = 0.0;
  float rippleAmp = 1.0;
  bool useRefl = true;
  float specMul = 1.0;

  if (zone == 0 || zone == 8) {
    // asphalt
    float grain = vnoise(p*38.0)*0.5 + vnoise(p*110.0)*0.5;
    float patchN = fbm(p*0.45);
    alb = srgb2lin(vec3(0.15, 0.16, 0.18)) * (0.7 + grain*0.5) * (0.75 + patchN*0.5);
    rough = 0.36;
    // road markings
    vec3 paintW = srgb2lin(vec3(0.52, 0.53, 0.51));
    vec3 paintY = srgb2lin(vec3(0.95, 0.68, 0.14));
    float mark = 0.0; vec3 mcol = paintW;
    // main street center double yellow (z=4.5), skip intersection & crosswalks
    float mainRoad = step(1.55, p.y) * step(p.y, 7.45);
    float notCross = 1.0 - step(-8.45, p.x)*step(p.x, -6.55) - step(5.7, p.x)*step(p.x, 7.5);
    float yellowCenter = (step(0.08, abs(p.y-4.44)) * (1.0 - step(0.16, abs(p.y-4.44))) + (1.0 - step(0.07, abs(p.y-4.56)))*step(0.0, 1.0));
    float yc = (step(abs(p.y - 4.42), 0.055) + step(abs(p.y - 4.58), 0.055)) * mainRoad * clamp(notCross, 0.0, 1.0) * (1.0 - step(-3.2, p.x)*step(p.x, 5.2));
    if (yc > 0.5) { mark = 1.0; mcol = paintY; }
    // edge white lines
    float ew = (step(abs(p.y - 1.82), 0.06) + step(abs(p.y - 7.18), 0.06)) * mainRoad;
    if (ew > 0.5 && p.x < -6.5 || ew > 0.5 && p.x > 7.5) { mark = 1.0; mcol = paintW; }
    // branch street x in [-2,4], center x=1.0
    float inBranch = step(-2.0, p.x)*step(p.x, 4.0)*step(p.y, 1.45)*step(-20.5, p.y);
    float dash = step(fract(p.y*0.55), 0.52) * step(abs(p.x - 1.0), 0.07) * inBranch * (1.0 - step(-0.6, p.y));
    if (dash > 0.5) { mark = 1.0; mcol = paintY; }
    float bew = (step(abs(p.x + 1.8), 0.06) + step(abs(p.x - 3.8), 0.06)) * inBranch;
    if (bew > 0.5) { mark = 1.0; mcol = paintW; }
    // crosswalk 1: facing garden gate x in [-8.3, -6.7]
    if (p.x > -8.3 && p.x < -6.7 && p.y > 1.68 && p.y < 7.32) {
      if (fract((p.y - 1.68)/0.66) < 0.56) { mark = 1.0; mcol = paintW; }
    }
    // crosswalk 2: east of intersection x in [5.9, 7.5]
    if (p.x > 5.9 && p.x < 7.5 && p.y > 1.68 && p.y < 7.32) {
      if (fract((p.y - 1.68)/0.66) < 0.56) { mark = 1.0; mcol = paintW; }
    }
    // crosswalk 3: across branch street at z in [-1.05, 0.45]
    if (p.y > -1.05 && p.y < 0.45 && p.x > -1.85 && p.x < 3.85) {
      if (fract((p.x + 1.85)/0.64) < 0.56) { mark = 1.0; mcol = paintW; }
    }
    // crosswalk 4: mid branch street z in [-11.3, -9.9]
    if (p.y > -11.3 && p.y < -9.9 && p.x > -1.85 && p.x < 3.85) {
      if (fract((p.x + 1.85)/0.64) < 0.56) { mark = 1.0; mcol = paintW; }
    }
    // stop lines
    if (abs(p.y - 0.82) < 0.15 && p.x > 1.1 && p.x < 3.85) { mark = 1.0; mcol = paintW; }
    // yellow grid box at intersection zone 8 or center
    if (zone == 8 || (p.x > -2.3 && p.x < 4.3 && p.y > 1.8 && p.y < 7.2)) {
      float gg = abs(fract((p.x + p.y)*1.35) - 0.5);
      float gh = abs(fract((p.x - p.y)*1.35) - 0.5);
      float border = step(abs(p.x + 2.1), 0.09) + step(abs(p.x - 4.1), 0.09) + step(abs(p.y - 1.95), 0.09) + step(abs(p.y - 7.05), 0.09);
      if (min(gg, gh) < 0.075 || border > 0.5) { mark = 1.0; mcol = paintY; }
    }
    float wear = smoothstep(0.25, 0.6, vnoise(p*14.0));
    alb = mix(alb, mcol * (0.75 + 0.25*wear), mark * (0.68 + 0.32*wear));
    rough = mix(rough, 0.11, mark);

    // manholes
    vec2 mh1 = p - vec2(-11.6, 3.9), mh2 = p - vec2(8.6, 5.6), mh3 = p - vec2(0.6, -6.5);
    float d1 = min(length(mh1), min(length(mh2), length(mh3)));
    if (d1 < 0.42) {
      float rings = smoothstep(0.45, 0.7, sin(d1*55.0)*0.5+0.5);
      alb = srgb2lin(vec3(0.18,0.19,0.2)) * (0.8 + rings*0.5);
      rough = 0.28;
      if (d1 > 0.38) alb *= 0.6;
    }
    // storm drain grates near curbs
    float gd = min(
      min(length(max(abs(p - vec2(-12.0, 1.75)) - vec2(0.35, 0.14), 0.0)),
          length(max(abs(p - vec2(10.5, 1.75)) - vec2(0.35, 0.14), 0.0))),
      length(max(abs(p - vec2(-2.3, -8.0)) - vec2(0.14, 0.35), 0.0))
    );
    if (gd < 0.01) {
      alb = srgb2lin(vec3(0.12,0.12,0.13));
      rough = 0.35;
    }

    // puddles: rich mask on asphalt
    float pn = fbm(p*0.36 + vec2(3.1, 7.7)) + 0.06*sin(p.x*0.9)*cos(p.y*1.1);
    puddle = smoothstep(0.49, 0.58, pn);
    puddle = max(puddle, zone == 8 ? smoothstep(0.5, 0.6, pn)*0.9 : 0.0);
    rough = mix(rough, 0.045, puddle);
    alb *= mix(1.0, 0.48, puddle);
  } else if (zone == 1) {
    // sidewalk permeable bricks 40x40cm
    vec2 g = fract(p / 0.4);
    float seam = (1.0 - smoothstep(0.0, 0.055, min(g.x, 1.0-g.x))) + (1.0 - smoothstep(0.0, 0.055, min(g.y, 1.0-g.y)));
    float id = hash12(floor(p / 0.4));
    vec3 base = srgb2lin(vec3(0.42, 0.43, 0.43)) * (0.82 + id*0.3);
    alb = mix(base, srgb2lin(vec3(0.2,0.21,0.22)), clamp(seam,0.0,1.0)*0.75);
    rough = 0.34;
    // yellow tactile paving strip along main street sidewalks (away from crossings)
    float tact = 0.0;
    if (p.y > -0.5 && p.y < 1.5 && (p.x < -8.8 || p.x > -6.1)) {
      if (abs(p.y - 0.85) < 0.14 && p.x > -20.2 && p.x < -3.5) tact = 1.0;
    }
    if (p.y > 7.5 && p.y < 9.5) {
      if (abs(p.y - 8.4) < 0.14) tact = 1.0;
    }
    if (tact > 0.5) {
      vec2 tp = fract(p*14.0) - 0.5;
      float dotp = smoothstep(0.32, 0.18, length(tp));
      alb = srgb2lin(vec3(0.85, 0.68, 0.2)) * (0.85 + 0.35*dotp);
      rough = 0.3;
    }
    float pn = fbm(p*0.5 + 19.0);
    puddle = smoothstep(0.58, 0.67, pn) * 0.9;
    rough = mix(rough, 0.06, puddle);
    alb *= mix(1.0, 0.6, puddle);
  } else if (zone == 3) {
    // convenience store interior glossy porcelain tile 60x60
    vec2 g = fract(p / 0.6);
    float seam = (1.0 - smoothstep(0.0, 0.028, min(g.x, 1.0-g.x))) + (1.0 - smoothstep(0.0, 0.028, min(g.y, 1.0-g.y)));
    float id = hash12(floor(p / 0.6));
    alb = srgb2lin(vec3(0.88, 0.87, 0.83)) * (0.96 + id*0.05);
    alb = mix(alb, srgb2lin(vec3(0.6,0.6,0.58)), clamp(seam,0.0,1.0)*0.6);
    rough = 0.12; useRefl = false; specMul = 2.2;
  } else if (zone == 9) {
    // warm wood floor (noodle / tea house)
    float plank = floor(p.y / 0.14);
    float px = p.x + hash12(vec2(plank, 1.0))*3.0;
    float seam = step(fract(p.y/0.14), 0.05) + step(fract(px/1.2), 0.015);
    float id = hash12(vec2(plank, floor(px/1.2)));
    alb = srgb2lin(mix(vec3(0.42,0.26,0.14), vec3(0.56,0.36,0.2), id));
    alb *= 1.0 - clamp(seam,0.0,1.0)*0.6;
    rough = 0.3; useRefl = false; specMul = 1.2;
  } else if (zone == 10) {
    // wet wooden deck planks
    float plank = floor(p.x / 0.16);
    float seam = step(fract(p.x/0.16), 0.06);
    float id = hash12(vec2(plank, floor(p.y/2.0)));
    alb = srgb2lin(mix(vec3(0.32,0.23,0.16), vec3(0.42,0.31,0.22), id));
    alb *= 1.0 - clamp(seam,0.0,1.0)*0.65;
    rough = 0.24; specMul = 1.4;
    puddle = smoothstep(0.64, 0.72, fbm(p*0.8))*0.6;
  } else if (zone == 4) {
    // garden ground: moss / grass or bluestone path
    float pn0 = fbm(p*1.4);
    vec3 moss = srgb2lin(mix(vec3(0.10,0.17,0.09), vec3(0.18,0.27,0.13), pn0));
    moss *= 0.8 + 0.4*vnoise(p*28.0);
    // path SDF
    float pd = 1e3;
    // main axis x=-7.5 z in [-10.8,-0.5], halfwidth 1.15
    float dMain = max(abs(p.x + 7.5) - 1.15, abs(p.y + 5.65) - 5.15);
    pd = min(pd, dMain);
    // pavilion surround rounded square
    vec2 dPav = abs(p - vec2(-7.5, -13.4)) - vec2(3.9, 3.7);
    pd = min(pd, length(max(dPav, 0.0)) + min(max(dPav.x, dPav.y), 0.0) - 0.5);
    // south bank promenade
    pd = min(pd, max(abs(p.y + 2.65) - 0.65, abs(p.x + 9.5) - 6.4));
    // east bank walk
    pd = min(pd, max(abs(p.x + 4.15) - 0.62, abs(p.y + 8.6) - 7.4));
    // west curving path segments
    pd = min(pd, segDist(p, vec2(-14.9, -2.7), vec2(-17.3, -7.4)) - 0.7);
    pd = min(pd, segDist(p, vec2(-17.3, -7.4), vec2(-16.4, -13.5)) - 0.7);
    pd = min(pd, segDist(p, vec2(-13.0, -3.2), vec2(-9.2, -3.0)) - 0.7);
    float onPath = 1.0 - smoothstep(-0.04, 0.06, pd);
    float seam = 0.0;
    float sTone = stonePavers(p, seam);
    vec3 stone = srgb2lin(vec3(0.31, 0.34, 0.36)) * sTone;
    stone = mix(stone, srgb2lin(vec3(0.16,0.18,0.19)), clamp(seam,0.0,1.0)*0.8);
    // stone border edging slightly lighter
    float edgeBand = smoothstep(-0.16, -0.10, pd) * (1.0 - onPath);
    alb = mix(moss, stone, onPath);
    if (edgeBand > 0.1) { alb = mix(alb, srgb2lin(vec3(0.4,0.41,0.42)), edgeBand*0.8); }
    rough = mix(0.82, 0.22, onPath);
    useRefl = true;
    puddle = onPath * smoothstep(0.52, 0.62, fbm(p*0.95 + 4.0)) + (1.0-onPath)*smoothstep(0.66, 0.75, fbm(p*0.7))*0.5;
    rough = mix(rough, 0.05, clamp(puddle,0.0,1.0));
    alb *= mix(1.0, 0.55, clamp(puddle,0.0,1.0));
  } else if (zone == 5) {
    // south plaza / night market paving
    float seam = 0.0;
    float id = brickTex(p, 0.8, seam);
    alb = srgb2lin(vec3(0.27,0.28,0.3)) * (0.8 + id*0.35);
    alb = mix(alb, srgb2lin(vec3(0.14,0.15,0.16)), clamp(seam,0.0,1.0)*0.75);
    rough = 0.3;
    puddle = smoothstep(0.57, 0.66, fbm(p*0.4 + 11.0));
    rough = mix(rough, 0.06, puddle);
    alb *= mix(1.0, 0.58, puddle);
  }

  // normal perturbation from rain ripples
  vec3 rip = ripples(p, uTime, uRain);
  float rAmp = (zone == 3 || zone == 9) ? 0.0 : (0.035 + 0.075*clamp(puddle,0.0,1.0)) * mix(0.5, 1.0, uRain);
  if (zone == 4) rAmp *= mix(0.15, 1.0, clamp(puddle*1.4, 0.0, 1.0));
  vec3 N = normalize(vec3(rip.x * rAmp, 1.0, rip.y * rAmp));
  // subtle asphalt bump normal
  if (zone == 0 || zone == 8) {
    float e = 0.05;
    float h0 = vnoise(p*26.0), hx = vnoise((p+vec2(e,0))*26.0), hz = vnoise((p+vec2(0,e))*26.0);
    vec3 bn = vec3((h0-hx)/e, 0.0, (h0-hz)/e) * 0.012 * (1.0 - puddle);
    N = normalize(N + bn);
  }

  // lighting
  float ndlSky = N.y*0.5 + 0.5;
  vec3 skyAmb = mix(vec3(0.022,0.03,0.045), vec3(0.08,0.11,0.17), ndlSky);
  vec3 diffuse = alb * skyAmb * 1.6;
  diffuse += evalLights(vWorldPos, N, V, alb, rough, specMul);

  vec3 col = diffuse + alb*0.02;
  if (useRefl && uUseRefl > 0.5) {
    vec2 scr = gl_FragCoord.xy / uResolution;
    vec2 duv = N.xz * (0.016 + 0.012*puddle);
    vec2 ruv = clamp(vec2(scr.x + duv.x, scr.y + duv.y), vec2(0.002), vec2(0.998));
    vec3 rSharp = texture(uReflTex, ruv).rgb * (1.0/ENC);
    // multi-tap blur for wet non-puddle areas (rougher = blurrier)
    float blurRad = mix(0.009, 0.0009, clamp(puddle,0.0,1.0));
    vec3 rBlur = rSharp * 0.4;
    rBlur += texture(uReflTex, clamp(ruv + vec2(blurRad, blurRad*0.6), vec2(0.002), vec2(0.998))).rgb * (1.0/ENC) * 0.15;
    rBlur += texture(uReflTex, clamp(ruv + vec2(-blurRad, blurRad*0.8), vec2(0.002), vec2(0.998))).rgb * (1.0/ENC) * 0.15;
    rBlur += texture(uReflTex, clamp(ruv + vec2(blurRad*0.5, -blurRad), vec2(0.002), vec2(0.998))).rgb * (1.0/ENC) * 0.15;
    rBlur += texture(uReflTex, clamp(ruv + vec2(-blurRad*0.8, -blurRad*0.5), vec2(0.002), vec2(0.998))).rgb * (1.0/ENC) * 0.15;
    vec3 refl = mix(rBlur, rSharp, clamp(puddle*1.3, 0.0, 1.0));
    float fres = pow(1.0 - ndv, 3.0);
    float wPud = mix(0.66, 0.96, fres) * clamp(puddle, 0.0, 1.0);
    float wWet = mix(0.16, 0.62, fres) * (1.0 - clamp(puddle,0.0,1.0)*0.8);
    if (zone == 4 || zone == 1) wWet *= 0.65;
    float w = clamp(wPud + wWet, 0.0, 0.96);
    col = col * (1.0 - w*0.72) + refl * w;
  }

  // ripple crest specular sparkle (raindrops catching neon/lights)
  col += rip.z * (0.03 + 0.05*uRain) * vec3(0.7, 0.85, 1.0);

  col = applyFog(col, dist);
  // fade outer street perimeter fully into rainy night mist (matches sky horizon color exactly)
  float perim = smoothstep(17.2, 20.45, max(abs(vWorldPos.x), abs(vWorldPos.z)));
  col = mix(col, uFogColor, perim);
  outColor = vec4(col * ENC, 1.0);
}
`;

// ---------------- POND WATER SHADER ----------------
const VS_WATER = VS_GROUND;
const FS_WATER = GLSL_COMMON + `
in vec3 vWorldPos;
in vec2 vMat;
out vec4 outColor;
void main() {
  if (vWorldPos.y < uClipY) discard;
  vec2 p = vWorldPos.xz;
  vec3 toCam = uCamPos - vWorldPos;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 0.001);
  vec3 rip = ripples(p*1.15, uTime*1.05, max(uRain, 0.4));
  // gentle wind swell (very low amplitude so arch reflection stays mirror-clean)
  vec2 swell = vec2(sin(p.x*2.7 + p.y*1.9 + uTime*1.3), cos(p.y*3.1 - p.x*1.5 + uTime*1.1)) * 0.004;
  vec2 nxz = rip.xy * 0.011 + swell;
  vec3 N = normalize(vec3(nxz.x*2.5, 1.0, nxz.y*2.5));
  float ndv = max(dot(N, V), 0.0);

  vec3 deep = srgb2lin(vec3(0.04, 0.085, 0.08));
  vec3 amb = deep * vec3(0.6, 0.9, 0.8) * 0.8;
  // ripple specular from lights (delicate warm glints, not washing out arch reflection)
  vec3 glitter = evalLights(vWorldPos, N, V, deep, 0.22, 0.28);
  // diffuse lantern warmth on water
  vec3 warm = evalLights(vWorldPos, vec3(0.0,1.0,0.0), V, vec3(0.035,0.04,0.035), 1.0, 0.0);

  vec2 scr = gl_FragCoord.xy / uResolution;
  vec2 ruv = clamp(scr + nxz*vec2(1.0, 0.85)*1.05, vec2(0.002), vec2(0.998));
  vec3 refl = texture(uReflTex, ruv).rgb * (1.0/ENC);
  if (uUseRefl < 0.5) refl = vec3(0.03,0.04,0.06);

  float fres = pow(1.0 - ndv, 3.0);
  float rw = mix(0.64, 0.93, fres);
  vec3 col = (amb + warm*0.75) * (1.0 - rw*0.7) + refl * rw + glitter;
  // crest tiny sparkle (subtle)
  col += rip.z * vec3(0.012, 0.017, 0.017);
  col = applyFog(col, dist);
  outColor = vec4(col * ENC, 1.0);
}
`;

// ---------------- SKY BACKGROUND ----------------
const VS_QUAD = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
out vec2 vUV;
void main() { vUV = aPos*0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }
`;
const FS_SKY = GLSL_COMMON + `
in vec2 vUV;
uniform mat4 uInvVP;
out vec4 outColor;
void main() {
  vec4 wp = uInvVP * vec4(vUV*2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(wp.xyz / wp.w - uCamPos);
  float h = max(dir.y, 0.0);
  vec3 top = srgb2lin(vec3(0.02, 0.032, 0.058));
  vec3 mid = uFogColor * 1.10;
  // at true world horizon (dir.y <= 0) sky == uFogColor bit-exact -> zero ground/sky seam
  vec3 c = mix(uFogColor, mid, smoothstep(0.0, 0.10, h));
  c = mix(c, top, smoothstep(0.07, 0.55, h));
  float glow = exp(-pow((h - 0.14)*5.0, 2.0)) * smoothstep(0.0, 0.06, h);
  c += srgb2lin(vec3(0.11, 0.10, 0.14)) * glow * 0.10;
  float cl = fbm(vec2(dir.x, dir.z) / (dir.y + 0.35) * 1.6 + vec2(uTime*0.01, 0.0));
  c *= mix(1.0, 0.88 + cl*0.24, smoothstep(0.0, 0.14, h));
  outColor = vec4(c * ENC, 1.0);
}
`;

// ---------------- RAIN STREAKS ----------------
const VS_RAIN = GLSL_COMMON + `
layout(location=0) in vec4 aSeed; // x,z position seed 0..1, y phase 0..1, w random
layout(location=1) in float aTip; // 0 head, 1 tail
uniform mat4 uVP;
out float vAlpha;
out vec3 vCol;
void main() {
  if (aSeed.w > uRain * 1.08) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAlpha = 0.0; vCol = vec3(0.0); return; }
  float speed = 15.0 + aSeed.w*9.0;
  float span = 28.0;
  float yy = mod(aSeed.y*span - uTime*speed, span);
  vec2 xz = vec2(aSeed.x*48.0 - 24.0, fract(aSeed.w*17.31 + aSeed.x*3.7)*48.0 - 24.0);
  float wind = 0.16;
  xz.x -= yy * wind;
  vec3 p = vec3(xz.x, yy + 0.1, xz.y);
  float len = 0.30 + aSeed.w*0.26;
  // tip trails up along velocity direction
  p += vec3(wind*len, len, 0.0) * aTip;
  vWorldDummy: ;
  // distance & light illumination of raindrop
  float dc = distance(p, uCamPos);
  float fadeNear = smoothstep(1.1, 4.2, dc);
  float fadeFar = 1.0 - smoothstep(34.0, 72.0, dc);
  vec3 c = vec3(0.13, 0.17, 0.24);
  for (int i = 0; i < MAXL; i++) {
    float range = uLightPos[i].w;
    if (range <= 0.0) continue;
    vec3 d = uLightPos[i].xyz - p;
    float d2 = dot(d,d);
    if (d2 < range*range*1.6) {
      float r2 = range*range*1.6;
      float att = (1.0 - d2/r2);
      c += uLightCol[i] * att * att * 0.11;
    }
  }
  vCol = min(c, vec3(0.85, 0.92, 1.05));
  vAlpha = fadeNear * fadeFar * (aTip > 0.5 ? 0.03 : 0.30);
  gl_Position = uVP * vec4(p, 1.0);
}
`.replace('vWorldDummy: ;', '');
const FS_RAIN = `#version 300 es
precision highp float;
in float vAlpha;
in vec3 vCol;
#define ENC 0.1
out vec4 outColor;
void main() { outColor = vec4(vCol * vAlpha * ENC, 0.0); }
`;

// ---------------- POST SHADERS ----------------
const FS_BRIGHT = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
#define ENC 0.1
out vec4 outColor;
void main() {
  vec3 c = texture(uTex, vUV).rgb * (1.0/ENC);
  float br = max(c.r, max(c.g, c.b));
  float w = smoothstep(0.9, 2.4, br);
  outColor = vec4(c * w * ENC, 1.0);
}
`;
const FS_DOWNSAMPLE = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uTexel;
out vec4 outColor;
void main() {
  vec3 s = texture(uTex, vUV + uTexel*vec2(-1.0,-1.0)).rgb
         + texture(uTex, vUV + uTexel*vec2( 1.0,-1.0)).rgb
         + texture(uTex, vUV + uTexel*vec2(-1.0, 1.0)).rgb
         + texture(uTex, vUV + uTexel*vec2( 1.0, 1.0)).rgb;
  outColor = vec4(s * 0.25, 1.0);
}
`;
const FS_BLUR = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main() {
  vec3 s = texture(uTex, vUV).rgb * 0.227027;
  s += texture(uTex, vUV + uDir*1.384615).rgb * 0.316216;
  s += texture(uTex, vUV - uDir*1.384615).rgb * 0.316216;
  s += texture(uTex, vUV + uDir*3.230769).rgb * 0.070270;
  s += texture(uTex, vUV - uDir*3.230769).rgb * 0.070270;
  outColor = vec4(s, 1.0);
}
`;
const FS_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene;
uniform sampler2D uDof;
uniform sampler2D uBloom0;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform sampler2D uBloom3;
uniform sampler2D uDepth;
uniform float uNear;
uniform float uFar;
uniform float uFocusDist;
uniform float uFocusRange;
uniform float uDofStrength;
uniform float uBloomStrength;
uniform float uExposure;
uniform float uTime;
#define ENC 0.1
out vec4 outColor;

vec3 aces(vec3 x) {
  return clamp((x*(2.51*x + 0.03))/(x*(2.43*x + 0.59) + 0.14), 0.0, 1.0);
}
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx)*0.1031);
  p3 += dot(p3, p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
void main() {
  vec3 sharp = texture(uScene, vUV).rgb * (1.0/ENC);
  vec3 blur = texture(uDof, vUV).rgb * (1.0/ENC);
  float d = texture(uDepth, vUV).r;
  float z = 2.0*uNear*uFar / (uFar + uNear - (d*2.0 - 1.0)*(uFar - uNear));
  float coc = clamp(abs(z - uFocusDist)/uFocusRange, 0.0, 1.0);
  coc = pow(coc, 1.35) * uDofStrength;
  // tilt-shift feel in panoramic view also driven slightly by screen height
  vec3 col = mix(sharp, blur, clamp(coc, 0.0, 0.92));

  vec3 b0 = texture(uBloom0, vUV).rgb * (1.0/ENC);
  vec3 b1 = texture(uBloom1, vUV).rgb * (1.0/ENC);
  vec3 b2 = texture(uBloom2, vUV).rgb * (1.0/ENC);
  vec3 b3 = texture(uBloom3, vUV).rgb * (1.0/ENC);
  vec3 bloom = b0*0.45 + b1*0.65 + b2*0.85 + b3*1.05;
  col += bloom * uBloomStrength;

  col *= uExposure;
  col = aces(col);
  // cinematic grade: teal shadows, warm highlights
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, 1.12);
  col += vec3(-0.004, 0.004, 0.012) * (1.0 - lum);
  // vignette
  vec2 vc = (vUV - 0.5)*vec2(1.25, 1.05);
  float vig = 1.0 - dot(vc, vc)*0.62;
  col *= clamp(vig, 0.45, 1.0);
  // gamma + dither
  col = pow(max(col, vec3(0.0)), vec3(1.0/2.2));
  col += (hash(gl_FragCoord.xy + fract(uTime)*137.0) - 0.5)/255.0;
  outColor = vec4(col, 1.0);
}
`;

const progMesh = createProgram(VS_MESH, FS_MESH);
const progGround = createProgram(VS_GROUND, FS_GROUND);
const progWater = createProgram(VS_WATER, FS_WATER);
const progSky = createProgram(VS_QUAD, FS_SKY);
const progRain = createProgram(VS_RAIN, FS_RAIN);
const progBright = createProgram(VS_QUAD, FS_BRIGHT);
const progDown = createProgram(VS_QUAD, FS_DOWNSAMPLE);
const progBlur = createProgram(VS_QUAD, FS_BLUR);
const progComp = createProgram(VS_QUAD, FS_COMPOSITE);



