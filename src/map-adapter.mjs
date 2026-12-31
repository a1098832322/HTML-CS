/**
 * 原地图适配器（T2 / 验收项 A2）
 * ---------------------------------------------------------------------------
 * 输入：`雨夜听雨园.html`（原 3D 场景，只读，不修改、不复制场景代码）。
 * 输出：可查询的"可活动区域（地面登记表）"适配结果 + 锚点采样接口。
 *
 * 设计原则
 *  1) 数据全部从原 HTML 解析得到，不内置任何"默认场景/兜底矩形"；
 *     解析不完整时抛 MapAdapterError，明确报错而不是静默降级（见 MAP_DATA_REQUIREMENTS）。
 *  2) 区域语义与源码一致：地面铺装登记 `groundQuad(gGround, x0, z0, x1, z1, y, zone)`
 *     （源 L3797 定义、L5789 `buildGroundAndCurbs` 调用）与室内地面
 *     `addFlatPoly(gGround, poly, y, { mode: z })`（便利店/面馆/茶室/烧烤店/花店/水果店）。
 *     园林地面为 0.5 网格 tile（源 L3980—L3986），扣掉水面本体与岸边清理带
 *     `distToPoly(cx, cz, pond) < 0.42`。
 *  3) 只做"地面是否可站"的几何判定，不含墙体/栏杆/道具碰撞与门洞连通性，
 *     也不含桥面（详见 MAP_LIMITATIONS）；这些留给碰撞与寻路任务。
 */

// 运行环境隔离：本模块的解析与几何判定是纯计算，可在浏览器中直接 import。
// 只有 loadMapData() 需要 Node 的 fs，因此不做顶层静态引入（否则正式页面无法复用本适配器）。
// 浏览器宿主请先 fetch() 原地图 HTML，再调用 parseMapData() / createMapAdapterFromHtml()。
const IS_NODE = typeof process !== 'undefined' && !!(process.versions && process.versions.node);

/** Node 侧 readFileSync；浏览器环境为 null（loadMapData 会给出明确报错，而不是静默回退） */
let nodeReadFileSync = null;
if (IS_NODE) {
  try {
    ({ readFileSync: nodeReadFileSync } = await import('node:fs'));
  } catch {
    nodeReadFileSync = null;
  }
}

/** UTF-8 字节长度（Node 用 Buffer，浏览器用 TextEncoder） */
function utf8ByteLength(str) {
  if (typeof Buffer !== 'undefined') return Buffer.byteLength(str, 'utf8');
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str).length;
  return str.length;
}

export const ADAPTER_VERSION = '1.0.0';
export const DEFAULT_MAP_PATH = '雨夜听雨园.html';

/** 解析必需项：任一缺失即抛错，不允许回退到默认场景 */
export const MAP_DATA_REQUIREMENTS = Object.freeze([
  { id: 'helper.smoothClosedPoly', description: '源内 smoothClosedPoly()：园林水面曲线平滑（本适配器按同一公式镜像实现）' },
  { id: 'helper.pointInPoly', description: '源内 pointInPoly()：点是否在多边形内' },
  { id: 'helper.distToPoly', description: '源内 distToPoly()：点到多边形边界距离' },
  { id: 'helper.groundQuad', description: '源内 groundQuad()：地面矩形登记函数定义' },
  { id: 'section.buildGroundAndCurbs', description: 'buildGroundAndCurbs()：道路/人行道/广场/NE 底板矩形' },
  { id: 'section.buildGarden', description: 'buildGarden()：园林地面高度、网格步长、范围、水面轮廓、岸边清理带' },
  { id: 'data.groundQuads', description: '至少一条可解析的 groundQuad(gGround, …) 数值调用；存在不可解析调用则报错' },
  { id: 'data.interiorFloors', description: '至少一条可解析的 addFlatPoly(gGround, …) 室内地面调用' },
  { id: 'data.gardenParams', description: 'buildGarden 内 gy / cell / 网格范围 / pondCtrl / 清理带阈值' },
]);

/** 地面 zone 语义（源 groundQuad 的 zone 参数，L5790—L5805 注释可核对） */
const GROUND_ZONE_NAMES = Object.freeze({ 0: 'road', 1: 'sidewalk', 4: 'garden-tile', 5: 'plaza', 8: 'crosswalk' });
/** 室内地面 zone 语义（addFlatPoly(gGround, …, { mode })） */
const SURFACE_ZONE_NAMES = Object.freeze({ 3: 'glossy-tile', 9: 'shop-floor' });

/** 已知能力边界：适配器只建模地面登记表，不做碰撞/连通性 */
export const MAP_LIMITATIONS = Object.freeze([
  '仅依据原地图的"地面铺装登记"（groundQuad / addFlatPoly）建模可活动面，未读取任何碰撞体或墙体几何。',
  '未建模墙体、栏杆、月亮门与建筑立面碰撞，因此园林内部与街道在几何登记层面都被视为可站立；实际连通性需由后续碰撞/寻路环节处理。',
  '未建模园林拱桥桥面（archBridge 位于水面上方），桥轴线上的点在水体判定下被拒绝，需由后续任务补充桥面可活动区。',
  '未建模水岸石块、石灯、摊位等地面道具占用，落到这些坐标上会被判为可活动。',
  '多个高度面重叠时取最高面（例如室内地面 y=0.13 覆盖 NE 底板 y=0.11），该规则来自源码"室内地板抬高"的写法，未做额外校验。',
]);

/** 校验锚点（坐标派生自 docs/map-integration.md 的记录 + 原 HTML 的数值证据） */
export const MAP_ANCHORS = Object.freeze([
  {
    id: 'street-convenience',
    label: '主锚点：便利店门前街道',
    expect: 'walkable',
    expectY: 0,
    expectZone: 0,
    x: 5.5,
    z: 3.0,
    sourceRef: 'docs/map-integration.md §4.1（便利店 footprint 起点 A(5.5,-6.8)）+ 雨夜听雨园.html L5793 主路 groundQuad(4.0,1.5,20.5,7.5,0.0,0)',
  },
  {
    id: 'convenience-interior',
    label: '便利店室内（A(5.5,-6.8)+(4.0,3.0)）',
    expect: 'walkable',
    expectY: 0.13,
    expectZone: 3,
    x: 9.5,
    z: -3.8,
    sourceRef: '雨夜听雨园.html L4331 便利店 footprint poly + L4334 addFlatPoly(gGround, poly, yF=0.13, {mode:3})',
  },
  {
    id: 'northeast-slab',
    label: 'NE 底板（室内地板以下的地面，y=0.11）',
    expect: 'walkable',
    expectY: 0.11,
    expectZone: 1,
    x: 20.0,
    z: -6.0,
    sourceRef: '雨夜听雨园.html L5805 groundQuad(5.5,-20.5,20.5,-0.5,0.11,1)（该点不在任何店铺室内多边形内）',
  },
  {
    id: 'noodle-shop-floor',
    label: '面馆室内地面中心',
    expect: 'walkable',
    expectY: 0.13,
    expectZone: 9,
    x: 14.5,
    z: -2.8,
    sourceRef: '雨夜听雨园.html L5139 x0=12.5,x1=16.5,z0=-5.6,z1=0 + L5141 addFlatPoly(gGround, …, yF=0.13, {mode:9})',
  },
  {
    id: 'garden-ground',
    label: '园林地面（gy=0.22，tile zone 4）',
    expect: 'walkable',
    expectY: 0.22,
    expectZone: 4,
    x: -12.0,
    z: -13.0,
    sourceRef: 'docs/map-integration.md §3（园林 gy=0.22）+ 雨夜听雨园.html L3967 gy、L3981—L3986 0.5 网格、L3972—L3975 pondCtrl',
  },
  {
    id: 'pond-water',
    label: '水面中心（被拒绝）',
    expect: 'blocked',
    expectReason: 'water',
    x: -9.9,
    z: -6.0,
    sourceRef: '雨夜听雨园.html L3972—L3975 pondCtrl 顶点均值（水面 waterY=0.06 见 L3968；水面不是可活动面）',
  },
  {
    id: 'south-plaza',
    label: '南侧广场（zone 5, y=0.12）',
    expect: 'walkable',
    expectY: 0.12,
    expectZone: 5,
    x: 0.0,
    z: 12.0,
    sourceRef: '雨夜听雨园.html L5804 groundQuad(-20.5,9.5,20.5,20.5,0.12,5)',
  },
  {
    id: 'out-of-bounds-south',
    label: '地图范围外（南向越界）',
    expect: 'blocked',
    expectReason: 'out-of-bounds',
    x: 0.0,
    z: 30.0,
    sourceRef: '地面登记表的最大 z 为 20.5（L5804），该点超出全部已登记地面',
  },
]);

export class MapAdapterError extends Error {
  constructor(code, message, detail = {}) {
    super(message);
    this.name = 'MapAdapterError';
    this.code = code;
    this.detail = detail;
  }
}

// ---------------------------------------------------------------------------
// 几何基元：与源码 L3747 ~ L3778 保持同一算法（逐式镜像，便于与场景结果一致）
// ---------------------------------------------------------------------------

/** 镜像 雨夜听雨园.html L3747 smoothClosedPoly（Catmull-Rom 闭曲线） */
export function smoothClosedPoly(ctrl, sub = 8) {
  const out = [], n = ctrl.length;
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let j = 0; j < sub; j++) {
      const t = j / sub, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, z]);
    }
  }
  return out;
}

/** 镜像 雨夜听雨园.html L3760 pointInPoly */
export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
}

/** 镜像 雨夜听雨园.html L3768 distToPoly */
export function distToPoly(x, z, poly) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let dmin = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = poly[j][0], az = poly[j][1], bx = poly[i][0], bz = poly[i][1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
    const d = Math.hypot(x - (ax + t * dx), z - (az + t * dz));
    if (d < dmin) dmin = d;
  }
  return dmin;
}

// ---------------------------------------------------------------------------
// 源码文本解析工具
// ---------------------------------------------------------------------------

function skipString(src, start) {
  const q = src[start];
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === '\\') { i += 2; continue; }
    if (src[i] === q) return i;
    i++;
  }
  return i;
}

function lineOf(src, index) {
  let line = 1;
  for (let i = 0; i < index && i < src.length; i++) if (src.charCodeAt(i) === 10) line++;
  return line;
}

/** 取出 `function name(...) { ... }` 的函数体（跳过字符串与注释后做花括号配对） */
function findFunctionBody(src, name) {
  const re = new RegExp(`function\\s+${name}\\s*\\(`);
  const m = re.exec(src);
  if (!m) return null;
  let i = src.indexOf('(', m.index);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')') { depth--; if (depth === 0) { i++; break; } }
  }
  while (i < src.length && src[i] !== '{') {
    if (src[i] === ';') return null;
    i++;
  }
  const braceStart = i;
  depth = 0;
  for (let j = braceStart; j < src.length; j++) {
    const ch = src[j];
    if (ch === '"' || ch === "'" || ch === '`') { j = skipString(src, j); continue; }
    if (ch === '/' && src[j + 1] === '/') { const nl = src.indexOf('\n', j); if (nl < 0) break; j = nl; continue; }
    if (ch === '/' && src[j + 1] === '*') { const end = src.indexOf('*/', j); if (end < 0) break; j = end + 1; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return { body: src.slice(braceStart + 1, j), absStart: braceStart + 1, absEnd: j };
    }
  }
  return null;
}

function enclosingFunctionName(src, index) {
  const re = /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g;
  let last = null, m;
  while ((m = re.exec(src)) !== null) {
    if (m.index >= index) break;
    last = m[1];
  }
  return last;
}

/** 收集函数体内的数值常量与二维数组常量 */
function collectConsts(body) {
  const numbers = new Map();
  const arrays = new Map();
  // 1) 数值标量：单行 const/let/var 声明（支持 `const a = 1, b = 2;` 形式）
  const declRe = /\b(?:const|let|var)\s+([^;\n]+)/g;
  let m;
  while ((m = declRe.exec(body)) !== null) {
    const decl = m[1];
    const numRe = /([A-Za-z_$][\w$]*)\s*=\s*(-?\d+(?:\.\d+)?)\s*(?=$|,)/g;
    let n;
    while ((n = numRe.exec(decl)) !== null) numbers.set(n[1], Number(n[2]));
  }
  // 2) 坐标数组：支持跨行书写（如 pondCtrl 的每个点单独一行），用括号配平扫描
  const arrRe = /([A-Za-z_$][\w$]*)\s*=\s*\[/g;
  let a;
  while ((a = arrRe.exec(body)) !== null) {
    const lit = scanArrayLiteral(body, a.index + a[0].length - 1);
    if (!lit) continue;
    let pairs = null;
    try {
      pairs = parsePairs(lit, numbers);
    } catch {
      pairs = null; // 含未知标识符的数组：忽略（仅在确实被引用时才报错）
    }
    if (pairs) arrays.set(a[1], pairs);
  }
  return { numbers, arrays };
}

/** 从 `[` 起按方括号配平，返回完整数组字面量文本；不配平则返回 null */
function scanArrayLiteral(body, startIdx) {
  let depth = 0;
  for (let i = startIdx; i < body.length; i++) {
    const ch = body[i];
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return body.slice(startIdx, i + 1);
    }
  }
  return null;
}

/** 把 `[[x, z], ...]` 解析成 [[x,z],...]，支持标识符元素 */
function parsePairs(expr, numbers) {
  const out = [];
  const rowRe = /\[\s*([^[\],]+?)\s*,\s*([^[\],]+?)\s*\]/g;
  let m, count = 0;
  while ((m = rowRe.exec(expr)) !== null) {
    out.push([resolveScalar(m[1], numbers), resolveScalar(m[2], numbers)]);
    count++;
  }
  if (count < 3) return null;
  return out;
}

function resolveScalar(token, numbers) {
  const t = String(token).trim();
  if (/^-?\d+(?:\.\d+)?$/.test(t)) return Number(t);
  if (numbers.has(t)) return numbers.get(t);
  throw new MapAdapterError('UNRESOLVED_VALUE', `无法从源地图解析数值表达式 "${t}"；拒绝使用猜测值`, { token: t });
}

function splitTopLevelCommas(expr) {
  const parts = [];
  let depth = 0, cur = '';
  for (const ch of expr) {
    if (ch === '[' || ch === '(' || ch === '{') depth++;
    if (ch === ']' || ch === ')' || ch === '}') depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts.map((s) => s.trim()).filter((s) => s.length > 0);
}

// ---------------------------------------------------------------------------
// 解析真实地图 → 可活动区域数据
// ---------------------------------------------------------------------------

function requireHelper(src, name, requirements) {
  const fn = findFunctionBody(src, name);
  if (!fn) {
    throw new MapAdapterError('MISSING_HELPER', `源地图缺少必需函数 ${name}()；拒绝回退到默认场景`, { helper: name });
  }
  requirements.push({ id: `helper.${name}`, ok: true, line: lineOf(src, fn.absStart) });
  return fn;
}

/**
 * 解析原地图 HTML，得到可活动区域数据。
 * @param {string} html 原地图 HTML 全文
 * @param {{source?: string}} [opts]
 */
export function parseMapData(html, { source = '<inline>' } = {}) {
  if (typeof html !== 'string' || html.trim().length === 0) {
    throw new MapAdapterError('EMPTY_SOURCE', '地图源为空或不是文本；无法建立可活动区域数据', { source });
  }
  const requirements = [];

  // ---- 1. 必需 helper ----
  requireHelper(html, 'smoothClosedPoly', requirements);
  requireHelper(html, 'pointInPoly', requirements);
  requireHelper(html, 'distToPoly', requirements);
  requireHelper(html, 'groundQuad', requirements);

  // ---- 2. 地面矩形：buildGroundAndCurbs ----
  const groundSec = findFunctionBody(html, 'buildGroundAndCurbs');
  if (!groundSec) {
    throw new MapAdapterError('MISSING_SECTION', '源地图缺少 buildGroundAndCurbs()；无法登记道路/人行道/广场地面', { source });
  }
  requirements.push({ id: 'section.buildGroundAndCurbs', ok: true, line: lineOf(html, groundSec.absStart) });

  const GROUND_QUAD_RE = /groundQuad\s*\(\s*gGround\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/g;
  const groundQuads = [];
  let gq;
  while ((gq = GROUND_QUAD_RE.exec(groundSec.body)) !== null) {
    const [x0, z0, x1, z1, y, zone] = gq.slice(1).map(Number);
    groundQuads.push({
      shape: 'rect',
      x0: Math.min(x0, x1), x1: Math.max(x0, x1),
      z0: Math.min(z0, z1), z1: Math.max(z0, z1),
      y, zone,
      line: lineOf(html, groundSec.absStart + gq.index),
      raw: gq[0].replace(/\s+/g, ' '),
    });
  }
  const totalGroundCalls = (groundSec.body.match(/groundQuad\s*\(\s*gGround\s*,/g) || []).length;
  if (groundQuads.length === 0) {
    throw new MapAdapterError(
      'MISSING_GROUND_QUADS',
      'buildGroundAndCurbs() 内没有任何可解析的 groundQuad(gGround, x0, z0, x1, z1, y, zone) 调用；拒绝使用默认场景',
      { source, totalGroundCalls },
    );
  }
  if (groundQuads.length !== totalGroundCalls) {
    throw new MapAdapterError(
      'UNRESOLVED_GROUND_QUAD',
      `buildGroundAndCurbs() 内有 ${totalGroundCalls - groundQuads.length} 条 groundQuad 调用无法解析为数值面积；为避免静默漏面而中止`,
      { source, parsed: groundQuads.length, totalGroundCalls },
    );
  }
  requirements.push({ id: 'data.groundQuads', ok: true, count: groundQuads.length });

  // ---- 3. 园林：buildGarden（gy / cell / 范围 / pondCtrl / 清理带） ----
  const gardenSec = findFunctionBody(html, 'buildGarden');
  if (!gardenSec || !/pondCtrl/.test(gardenSec.body)) {
    throw new MapAdapterError('MISSING_SECTION', '源地图缺少 buildGarden() 或其水面轮廓 pondCtrl；无法建立园林可活动区', { source });
  }
  requirements.push({ id: 'section.buildGarden', ok: true, line: lineOf(html, gardenSec.absStart) });

  const gb = gardenSec.body;
  const num = (re, label) => {
    const m = re.exec(gb);
    if (!m) throw new MapAdapterError('GARDEN_DATA_MISSING', `buildGarden() 内缺少 ${label}；拒绝使用默认园林参数`, { source, label });
    return Number(m[1]);
  };
  const gy = num(/const\s+gy\s*=\s*(-?\d+(?:\.\d+)?)\s*;/, '地面高度 gy');
  const waterY = num(/const\s+waterY\s*=\s*(-?\d+(?:\.\d+)?)\s*;/, '水面高度 waterY');
  const cell = num(/const\s+cell\s*=\s*(-?\d+(?:\.\d+)?)\s*;/, 'tile 步长 cell');
  const gx0 = num(/for\s*\(\s*let\s+x\s*=\s*(-?\d+(?:\.\d+)?)\s*;\s*x\s*</, '园林 x 起点');
  const gx1 = num(/for\s*\(\s*let\s+x\s*=\s*-?\d+(?:\.\d+)?\s*;\s*x\s*<\s*(-?\d+(?:\.\d+)?)\s*-\s*1e-4/, '园林 x 终点');
  const gz0 = num(/for\s*\(\s*let\s+z\s*=\s*(-?\d+(?:\.\d+)?)\s*;\s*z\s*</, '园林 z 起点');
  const gz1 = num(/for\s*\(\s*let\s+z\s*=\s*-?\d+(?:\.\d+)?\s*;\s*z\s*<\s*(-?\d+(?:\.\d+)?)\s*-\s*1e-4/, '园林 z 终点');
  const pondClearance = num(/distToPoly\(\s*cx\s*,\s*cz\s*,\s*pond\s*\)\s*<\s*(-?\d+(?:\.\d+)?)/, '岸边清理带阈值');
  if (!/groundQuad\s*\(\s*gGround\s*,\s*x\s*,\s*z\s*,/.test(gb)) {
    throw new MapAdapterError('GARDEN_DATA_MISSING', 'buildGarden() 内未找到地面 tile 的 groundQuad(gGround, x, z, …) 登记；无法确认园林可活动面', { source });
  }

  const gardenConsts = collectConsts(gb);
  const pondCtrl = gardenConsts.arrays.get('pondCtrl');
  if (!pondCtrl || pondCtrl.length < 3 || pondCtrl.some((p) => !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) {
    throw new MapAdapterError('POND_DATA_MISSING', 'buildGarden() 内 pondCtrl 缺失或无法解析为坐标数组；无法判定水域', { source });
  }
  const pond = smoothClosedPoly(pondCtrl, 8);
  requirements.push({
    id: 'data.gardenParams', ok: true, line: lineOf(html, gardenSec.absStart),
    detail: { gy, waterY, cell, range: [gx0, gx1, gz0, gz1], pondClearance, pondPoints: pond.length },
  });

  // ---- 4. 室内地面：addFlatPoly(gGround, poly, y, { mode }) ----
  const FLAT_RE = /addFlatPoly\s*\(\s*gGround\s*,\s*([\s\S]*?)\s*,\s*\{\s*mode\s*:\s*(\d+)\s*\}\s*\)/g;
  const interiors = [];
  let fm;
  while ((fm = FLAT_RE.exec(html)) !== null) {
    const args = splitTopLevelCommas(fm[1]);
    const line = lineOf(html, fm.index);
    if (args.length !== 2) {
      throw new MapAdapterError('UNRESOLVED_SHOP_FLOOR', `室内地面调用参数无法拆分为"多边形, 高度"（L${line}）`, { line, args });
    }
    const fnName = enclosingFunctionName(html, fm.index) || 'unknown';
    const fnBody = findFunctionBody(html, fnName);
    if (!fnBody || fm.index < fnBody.absStart || fm.index > fnBody.absEnd) {
      throw new MapAdapterError('UNRESOLVED_SHOP_FLOOR', `无法定位室内地面调用的所属函数（L${line}）`, { line, fnName });
    }
    const consts = collectConsts(fnBody.body);
    let points;
    try {
      const polyExpr = args[0].trim();
      points = consts.arrays.get(polyExpr) || null;
      if (!points) points = parsePairs(polyExpr, consts.numbers);
      const y = resolveScalar(args[1], consts.numbers);
      if (!points || points.length < 3) throw new MapAdapterError('UNRESOLVED_SHOP_FLOOR', `室内地面多边形无法解析（L${line} / ${fnName}）`, { line, fnName });
      interiors.push({ shape: 'poly', points, y, zone: Number(fm[2]), fn: fnName, line });
    } catch (err) {
      if (err instanceof MapAdapterError && err.code === 'UNRESOLVED_VALUE') {
        throw new MapAdapterError('UNRESOLVED_SHOP_FLOOR', `室内地面高度/多边形无法从源解析（L${line} / ${fnName}）：${err.message}`, { line, fnName, token: err.detail.token });
      }
      throw err;
    }
  }
  if (interiors.length === 0) {
    throw new MapAdapterError('MISSING_SHOP_FLOOR', '源地图内没有任何可解析的 addFlatPoly(gGround, …) 室内地面；拒绝使用默认场景', { source });
  }
  requirements.push({ id: 'data.interiorFloors', ok: true, count: interiors.length });

  // ---- 5. 组装区域表 ----
  const regions = [];
  groundQuads.forEach((q, i) => {
    const zoneName = GROUND_ZONE_NAMES[q.zone] || `zone-${q.zone}`;
    regions.push({
      id: `ground-${i + 1}-${zoneName}`,
      index: regions.length,
      kind: zoneName === 'road' || zoneName === 'crosswalk' ? 'road' : (zoneName === 'plaza' ? 'plaza' : 'pavement'),
      zoneName,
      zone: q.zone,
      shape: 'rect',
      x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1,
      y: q.y,
      line: q.line,
      raw: q.raw,
    });
  });
  regions.push({
    id: 'garden-tiles',
    index: regions.length,
    kind: 'garden-tile',
    zoneName: 'garden-tile',
    zone: 4,
    shape: 'rect',
    x0: gx0, z0: gz0, x1: gx1, z1: gz1,
    y: gy,
    excludesPond: true,
    line: lineOf(html, gardenSec.absStart),
  });
  interiors.forEach((f, i) => {
    const zoneName = SURFACE_ZONE_NAMES[f.zone] || `zone-${f.zone}`;
    regions.push({
      id: `interior-${f.fn}-${i + 1}`,
      index: regions.length,
      kind: 'interior-floor',
      zoneName,
      zone: f.zone,
      shape: 'poly',
      points: f.points,
      y: f.y,
      line: f.line,
    });
  });

  // ---- 6. 包围盒 ----
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (const r of regions) {
    const xs = r.shape === 'rect' ? [r.x0, r.x1] : r.points.map((p) => p[0]);
    const zs = r.shape === 'rect' ? [r.z0, r.z1] : r.points.map((p) => p[1]);
    bx0 = Math.min(bx0, ...xs); bx1 = Math.max(bx1, ...xs);
    bz0 = Math.min(bz0, ...zs); bz1 = Math.max(bz1, ...zs);
  }

  return {
    adapterVersion: ADAPTER_VERSION,
    source: { kind: 'map-html', name: source, bytes: utf8ByteLength(html), lines: lineOf(html, html.length) },
    bounds: { x0: bx0, x1: bx1, z0: bz0, z1: bz1 },
    garden: {
      rect: { x0: gx0, z0: gz0, x1: gx1, z1: gz1 },
      y: gy,
      waterY,
      cell,
      pondClearance,
      pondCtrl,
      pond,
    },
    regions,
    requirements,
    limitations: [...MAP_LIMITATIONS],
  };
}

/** 读取并解析地图文件（缺文件即报错，绝不回退默认场景） */
export function loadMapData(mapPath = DEFAULT_MAP_PATH, { read = nodeReadFileSync } = {}) {
  if (typeof mapPath !== 'string' || mapPath.trim().length === 0) {
    throw new MapAdapterError('MAP_FILE_MISSING', '未提供地图文件路径', { mapPath });
  }
  if (typeof read !== 'function') {
    throw new MapAdapterError(
      'MAP_READER_UNAVAILABLE',
      '当前宿主没有可用的文件读取器（浏览器环境请先 fetch 原地图 HTML，再使用 parseMapData/createMapAdapterFromHtml）',
      { mapPath, runtime: IS_NODE ? 'node(no-fs)' : 'browser' },
    );
  }
  let html;
  try {
    html = read(mapPath, 'utf8');
  } catch (err) {
    throw new MapAdapterError('MAP_FILE_MISSING', `无法读取地图文件 ${mapPath}：${err.message}`, { mapPath, cause: err.code || err.name });
  }
  return parseMapData(html, { source: mapPath });
}

// ---------------------------------------------------------------------------
// 采样
// ---------------------------------------------------------------------------

function assertMapData(mapData) {
  if (!mapData || typeof mapData !== 'object') {
    throw new MapAdapterError('INVALID_MAP_DATA', '地图数据缺失或类型错误');
  }
  if (!Array.isArray(mapData.regions) || mapData.regions.length === 0) {
    throw new MapAdapterError('EMPTY_MAP_DATA', '地图数据不包含任何可活动区域；拒绝回退到默认场景');
  }
  if (!mapData.garden || !Array.isArray(mapData.garden.pond) || mapData.garden.pond.length < 3) {
    throw new MapAdapterError('INVALID_MAP_DATA', '地图数据缺少园林水面轮廓');
  }
}

const rectContains = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/**
 * 判定某世界坐标是否可站立，并返回该点所属地面与高度。
 * @returns {{x:number,z:number,walkable:boolean,y:number|null,regionId:string|null,regionKind:string|null,zoneName:string|null,zone:number|null,reason:string|null}}
 */
export function samplePoint(mapData, x, z) {
  assertMapData(mapData);
  if (typeof x !== 'number' || typeof z !== 'number' || !Number.isFinite(x) || !Number.isFinite(z)) {
    throw new TypeError(`samplePoint 需要有限的数字坐标，实际收到 x=${String(x)} z=${String(z)}`);
  }
  const g = mapData.garden;
  const inPond = pointInPoly(x, z, g.pond);
  const shoreDist = inPond ? 0 : distToPoly(x, z, g.pond);
  const inGardenRect = rectContains(g.rect, x, z);
  const pondBlocked = inPond || (inGardenRect && shoreDist < g.pondClearance);

  let best = null;
  for (const region of mapData.regions) {
    if (region.excludesPond && pondBlocked) continue;
    const inside = region.shape === 'rect' ? rectContains(region, x, z) : pointInPoly(x, z, region.points);
    if (!inside) continue;
    // 取最高面；同高时后登记者覆盖先登记者（室内地面登记在底板之后）
    if (!best || region.y > best.y || (region.y === best.y && region.index > best.index)) best = region;
  }

  if (best) {
    return {
      x, z, walkable: true, y: best.y,
      regionId: best.id, regionKind: best.kind, zoneName: best.zoneName, zone: best.zone,
      reason: null,
    };
  }

  let reason = 'no-surface-registered';
  if (inPond) reason = 'water';
  else if (inGardenRect && shoreDist < g.pondClearance) reason = 'pond-shore';
  else {
    const b = mapData.bounds;
    if (!(x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1)) reason = 'out-of-bounds';
  }
  return { x, z, walkable: false, y: null, regionId: null, regionKind: null, zoneName: null, zone: null, reason };
}

// ---------------------------------------------------------------------------
// 适配器对象
// ---------------------------------------------------------------------------

function buildAdapter(mapData) {
  const adapter = {
    version: ADAPTER_VERSION,
    data: mapData,
    source: mapData.source,
    bounds: mapData.bounds,
    regions: mapData.regions,
    garden: mapData.garden,
    anchors: MAP_ANCHORS,
    limitations: mapData.limitations,
    requirements: mapData.requirements,
    /** 锚点采样 */
    sample: (x, z) => samplePoint(mapData, x, z),
    /** 便捷布尔判定 */
    isWalkable: (x, z) => samplePoint(mapData, x, z).walkable,
    /** 地面高度；不可站立时返回 null */
    groundY: (x, z) => samplePoint(mapData, x, z).y,
    /** 按 id 取已记录锚点的当前采样结果 */
    anchor: (id) => {
      const a = MAP_ANCHORS.find((it) => it.id === id);
      if (!a) throw new MapAdapterError('UNKNOWN_ANCHOR', `未记录的校验锚点 id=${id}`);
      return { ...a, sample: samplePoint(mapData, a.x, a.z) };
    },
    /** 用已记录锚点整体校验适配结果 */
    verifyAnchors: () => verifyAnchors(adapter),
  };
  return adapter;
}

/** 校验适配结果与已记录锚点是否一致 */
export function verifyAnchors(adapter) {
  const anchors = Array.isArray(adapter) ? adapter : adapter.anchors;
  const sample = Array.isArray(adapter) ? null : adapter.sample;
  const mapData = Array.isArray(adapter) ? adapter : adapter.data;
  const results = anchors.map((a) => {
    const s = sample ? sample(a.x, a.z) : samplePoint(mapData, a.x, a.z);
    const checks = [];
    if (a.expect === 'walkable') {
      checks.push({ name: 'walkable', ok: s.walkable === true });
      if (a.expectY !== undefined) checks.push({ name: 'y', ok: s.y === a.expectY, expected: a.expectY, actual: s.y });
      if (a.expectZone !== undefined) checks.push({ name: 'zone', ok: s.zone === a.expectZone, expected: a.expectZone, actual: s.zone });
    } else {
      checks.push({ name: 'blocked', ok: s.walkable === false });
      if (a.expectReason) checks.push({ name: 'reason', ok: s.reason === a.expectReason, expected: a.expectReason, actual: s.reason });
    }
    return { id: a.id, ok: checks.every((c) => c.ok), checks, sample: s, sourceRef: a.sourceRef };
  });
  return { ok: results.every((r) => r.ok), results };
}

/** 用文件路径创建适配器 */
export function createMapAdapter(mapPath = DEFAULT_MAP_PATH, opts = {}) {
  return buildAdapter(loadMapData(mapPath, opts));
}

/** 直接用 HTML 文本创建适配器（测试与宿主页面内联加载用） */
export function createMapAdapterFromHtml(html, opts = {}) {
  return buildAdapter(parseMapData(html, opts));
}

export default {
  ADAPTER_VERSION,
  DEFAULT_MAP_PATH,
  MAP_ANCHORS,
  MAP_DATA_REQUIREMENTS,
  MAP_LIMITATIONS,
  MapAdapterError,
  createMapAdapter,
  createMapAdapterFromHtml,
  loadMapData,
  parseMapData,
  samplePoint,
  verifyAnchors,
  pointInPoly,
  distToPoly,
  smoothClosedPoly,
};
