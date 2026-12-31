/**
 * 原地图适配器测试（T2 / 验收项 A2）
 * ---------------------------------------------------------------------------
 * 验证目标：
 *  1) 以真实地图素材 `雨夜听雨园.html` 中的已记录锚点（MAP_ANCHORS）校验适配结果；
 *  2) 可活动锚点可进入（walkable / 地面高度 / zone 与记录一致）；
 *  3) 越界点、水面、岸边清理带被明确拒绝并给出 reason；
 *  4) 缺少必需地图数据时抛 MapAdapterError 明确报错，而不是静默回退默认场景。
 *
 * 运行：node --test tests/map-adapter.test.mjs（工作目录 = 工程根目录）
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import * as A from '../src/map-adapter.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const MAP_PATH = path.join(ROOT, '雨夜听雨园.html');

/** 真实地图 HTML（只读，不复制、不修改原场景代码） */
const MAP_HTML = readFileSync(MAP_PATH, 'utf8');

/** 真实地图适配器（整个测试文件复用 1 次解析结果） */
const adapter = A.createMapAdapterFromHtml(MAP_HTML, { source: '雨夜听雨园.html' });

/** 对真实 HTML 做最小破坏，用于"缺数据必须报错"的用例 */
function degrade(mutate) {
  const out = mutate(String(MAP_HTML));
  assert.notEqual(out, MAP_HTML, 'degrade() 未能改动地图源，用例失效');
  return out;
}

test('真实地图素材：解析成功并登记可活动区域（可追溯来源行）', () => {
  assert.ok(MAP_HTML.length > 10000, '真实地图素材应是非空大文件');
  assert.ok(adapter.regions.length > 0, '应登记可活动区域');

  // 素材特征：既有室外铺装（road / pavement / plaza / garden-tile），也有室内地面
  const kinds = new Set(adapter.regions.map((r) => r.kind));
  for (const kind of ['road', 'pavement', 'plaza', 'garden-tile', 'interior-floor']) {
    assert.ok(kinds.has(kind), `区域类型应包含 ${kind}`);
  }

  // 每条区域都要能回溯到源 HTML 的行号（便于核对，非猜测值）
  for (const r of adapter.regions) {
    assert.ok(Number.isInteger(r.line) && r.line > 0, `区域 ${r.id} 缺少来源行号`);
    assert.ok(Number.isFinite(r.y), `区域 ${r.id} 缺少地面高度`);
  }

  // 园林参数来自源内 buildGarden()
  assert.equal(adapter.garden.cell, 0.5, '园林 tile 步长取自源 map');
  assert.equal(adapter.garden.pondClearance, 0.42, '岸边清理带阈值取自源 map');
  assert.ok(adapter.garden.pond.length >= 3, '水面轮廓 pondCtrl 应被解析为闭合曲线');

  // 解析必需项全部命中
  assert.ok(Array.isArray(adapter.requirements) && adapter.requirements.length === A.MAP_DATA_REQUIREMENTS.length);
  assert.deepEqual(
    [...adapter.requirements.map((r) => r.id)].sort(),
    [...A.MAP_DATA_REQUIREMENTS.map((r) => r.id)].sort(),
    '解析必需项应与 MAP_DATA_REQUIREMENTS 一一对应（顺序按解析流程，故按集合比较）',
  );
  assert.ok(adapter.requirements.every((r) => r.ok === true), '解析必需项应全部为 ok');
});

test('已记录锚点校验：适配结果与 docs/map-integration.md 记录一致', () => {
  assert.ok(A.MAP_ANCHORS.length >= 3, '应至少记录 3 个校验锚点');
  const walkable = A.MAP_ANCHORS.filter((a) => a.expect === 'walkable');
  const blocked = A.MAP_ANCHORS.filter((a) => a.expect !== 'walkable');
  assert.ok(walkable.length > 0, '应至少记录 1 个可活动锚点');
  assert.ok(blocked.length > 0, '应至少记录 1 个被拒锚点');

  const report = adapter.verifyAnchors();
  const failed = report.results.filter((r) => !r.ok);
  assert.deepEqual(
    failed.map((f) => ({ id: f.id, checks: f.checks })).slice(0, 5),
    [],
    '所有已记录锚点都应校验通过',
  );
  assert.equal(report.ok, true, 'verifyAnchors().ok 应为 true');
  assert.equal(report.results.length, A.MAP_ANCHORS.length, '锚点数应与 MAP_ANCHORS 一致');

  // 每个锚点都要带 sourceRef（来自真实素材的证据引用），不允许无证据锚点
  for (const r of report.results) {
    assert.ok(typeof r.sourceRef === 'string' && r.sourceRef.length > 0, `锚点 ${r.id} 缺少 sourceRef`);
  }
});

test('可活动锚点可进入：isWalkable / groundY / zone 与记录一致', () => {
  for (const a of A.MAP_ANCHORS.filter((it) => it.expect === 'walkable')) {
    const s = adapter.sample(a.x, a.z);
    assert.equal(s.walkable, true, `锚点 ${a.id} (${a.x}, ${a.z}) 应可进入`);
    assert.equal(s.reason, null, `锚点 ${a.id} 不应带拒绝原因`);
    assert.ok(Number.isFinite(s.y), `锚点 ${a.id} 应返回有限地面高度`);
    assert.ok(typeof s.regionId === 'string' && s.regionId.length > 0, `锚点 ${a.id} 应落在已登记区域内`);

    assert.equal(adapter.isWalkable(a.x, a.z), true);
    assert.equal(adapter.groundY(a.x, a.z), s.y);

    if (a.expectY !== undefined) assert.equal(s.y, a.expectY, `锚点 ${a.id} 地面高度应与记录一致`);
    if (a.expectZone !== undefined) assert.equal(s.zone, a.expectZone, `锚点 ${a.id} zone 应与记录一致`);
  }
});

test('被拒锚点被拒绝：给出明确 reason，不返回地面信息', () => {
  for (const a of A.MAP_ANCHORS.filter((it) => it.expect !== 'walkable')) {
    const s = adapter.sample(a.x, a.z);
    assert.equal(s.walkable, false, `锚点 ${a.id} (${a.x}, ${a.z}) 应被拒绝`);
    assert.equal(s.y, null, `被拒点 ${a.id} 不应返回地面高度`);
    assert.equal(s.regionId, null, `被拒点 ${a.id} 不应返回所属区域`);
    assert.ok(typeof s.reason === 'string' && s.reason.length > 0, `被拒点 ${a.id} 应给出 reason`);
    if (a.expectReason) assert.equal(s.reason, a.expectReason, `锚点 ${a.id} 的拒绝原因应与记录一致`);
  }
});

test('越界点被拒绝：超出已登记地面范围一律 out-of-bounds', () => {
  const b = adapter.bounds;
  assert.ok(b.x0 < b.x1 && b.z0 < b.z1, '边界应有效（由已登记地面推出）');

  const outside = [
    [0, b.z1 + 10], [0, b.z0 - 10], [b.x1 + 10, 0], [b.x0 - 10, 0],
    [b.x1 + 0.5, 0], [b.x0 - 0.5, 0], [0, b.z1 + 0.5], [0, b.z0 - 0.5],
    [0, 30], [0, -30], [30, 0], [-30, 0],
  ];
  for (const [x, z] of outside) {
    const s = adapter.sample(x, z);
    assert.equal(s.walkable, false, `越界点 (${x}, ${z}) 应被拒绝`);
    assert.equal(s.reason, 'out-of-bounds', `越界点 (${x}, ${z}) 应给出 out-of-bounds`);
    assert.equal(s.y, null);
    assert.equal(s.regionId, null);
  }

  // 反例：边界内部的已知可活动锚点不应被判越界
  const insideOk = A.MAP_ANCHORS.find((a) => a.expect === 'walkable' && a.x >= b.x0 && a.x <= b.x1 && a.z >= b.z0 && a.z <= b.z1);
  assert.ok(insideOk, '应存在位于边界内的可活动锚点');
  assert.equal(adapter.sample(insideOk.x, insideOk.z).reason, null);
});

test('水面与岸边清理带被拒绝（园林可活动区来自源 pondCtrl + 清理带阈值）', () => {
  // 水面中心：buildGarden 的 pondCtrl 围合区域
  const water = adapter.sample(-9.9, -6);
  assert.equal(water.walkable, false, '水面中心不应可站立');
  assert.equal(water.reason, 'water');

  // 园林内、紧邻岸线的点：命中 distToPoly < 0.42 清理带
  const shore = adapter.sample(-15, -7);
  assert.equal(shore.walkable, false, '岸边清理带内不应可站立');
  assert.equal(shore.reason, 'pond-shore');

  // 园林内的可站立地面点应仍可进入（清理带不是整片园林）
  const gardenWalkable = adapter.regions.filter((r) => r.kind === 'garden-tile');
  assert.ok(gardenWalkable.length > 0, '应登记园林 tile 区域');
  const cand = gardenWalkable
    .map((r) => [((r.x0 ?? 0) + (r.x1 ?? 0)) / 2, ((r.z0 ?? 0) + (r.z1 ?? 0)) / 2])
    .find(([x, z]) => adapter.isWalkable(x, z));
  assert.ok(cand, '园林内应存在可站立的 tile 点');
});

test('缺少必需地图数据时明确报错，不静默回退默认场景', () => {
  const cases = [
    { name: '空字符串', html: '', code: 'EMPTY_SOURCE' },
    { name: '非字符串', html: null, code: 'EMPTY_SOURCE' },
    { name: '空白 HTML（缺全部 helper）', html: '<html><body></body></html>', code: 'MISSING_HELPER' },
    { name: '缺 smoothClosedPoly', html: degrade((h) => h.replace(/function\s+smoothClosedPoly\s*\(/, 'function smoothClosedPolyX(')), code: 'MISSING_HELPER' },
    { name: '缺 buildGroundAndCurbs', html: degrade((h) => h.replace(/function\s+buildGroundAndCurbs\s*\(/, 'function buildGroundAndCurbsX(')), code: 'MISSING_SECTION' },
    { name: '缺 buildGarden', html: degrade((h) => h.replace(/function\s+buildGarden\s*\(/, 'function buildGardenX(')), code: 'MISSING_SECTION' },
    { name: '缺 pondCtrl', html: degrade((h) => h.replace(/const\s+pondCtrl\s*=/, 'const pondCtrl_REMOVED =')), code: 'POND_DATA_MISSING' },
    { name: '缺 groundQuad 地面登记', html: degrade((h) => h.replace(/groundQuad\s*\(\s*gGround\s*,/g, 'groundQuadX(gGround,')), code: 'MISSING_GROUND_QUADS' },
  ];

  for (const c of cases) {
    assert.throws(
      () => A.parseMapData(c.html, { source: c.name }),
      (err) => {
        assert.ok(err instanceof A.MapAdapterError, `${c.name} 应抛 MapAdapterError，实际 ${err && err.name}`);
        assert.equal(err.code, c.code, `${c.name} 的错误码应为 ${c.code}`);
        assert.ok(typeof err.message === 'string' && err.message.length > 0, `${c.name} 应有可读错误信息`);
        return true;
      },
      `${c.name} 必须报错`,
    );

    // 通过适配器入口同样必须报错（不允许返回"空适配器/默认场景"）
    assert.throws(
      () => (c.html === null ? A.createMapAdapterFromHtml('', { source: c.name }) : A.createMapAdapterFromHtml(c.html, { source: c.name })),
      (err) => err instanceof A.MapAdapterError && err.code === c.code,
      `${c.name} 经 createMapAdapterFromHtml 也必须报错`,
    );
  }
});

test('地图文件缺失时 loadMapData 直接报错（不回退）', () => {
  const missing = path.join(ROOT, '不存在的-雨夜听雨园.html');
  assert.throws(
    () => A.loadMapData(missing),
    (err) => {
      assert.ok(err instanceof A.MapAdapterError, `应抛 MapAdapterError，实际 ${err && err.name}`);
      assert.equal(err.code, 'MAP_FILE_MISSING');
      return true;
    },
  );
  assert.throws(() => A.createMapAdapter(missing), (err) => err instanceof A.MapAdapterError && err.code === 'MAP_FILE_MISSING');
});

test('非法入参：坐标必须是有限数字，未记录锚点 id 明确报错', () => {
  for (const bad of [NaN, Infinity, '1', null, undefined]) {
    assert.throws(() => adapter.sample(bad, 0), TypeError, `x=${String(bad)} 应抛 TypeError`);
    assert.throws(() => adapter.sample(0, bad), TypeError, `z=${String(bad)} 应抛 TypeError`);
  }
  assert.throws(
    () => adapter.anchor('不存在的锚点'),
    (err) => err instanceof A.MapAdapterError && err.code === 'UNKNOWN_ANCHOR',
  );
});

test('适配器模块可在浏览器直接 import：不静态依赖 node:fs，纯浏览器路径可完成解析与判定', () => {
  // 1) 模块源码层面：不得存在静态 node: 内置模块依赖（否则正式页面无法复用本适配器）
  const moduleSource = readFileSync(path.join(ROOT, 'src', 'map-adapter.mjs'), 'utf8');
  const staticNodeImport = moduleSource.match(/^\s*import\s[^;]*?from\s*['"]node:[a-z/]+['"]/m);
  assert.equal(staticNodeImport, null, `不应存在静态 node: 依赖，实际匹配：${staticNodeImport && staticNodeImport[0]}`);

  // 2) 浏览器路径：页面先 fetch 到原地图 HTML 文本，再交给 createMapAdapterFromHtml（不经过 fs）
  const fromText = A.createMapAdapterFromHtml(MAP_HTML, { source: '雨夜听雨园.html (fetch)' });
  assert.deepEqual(fromText.bounds, adapter.bounds, '浏览器文本路径的包围盒应与 Node 文件路径一致');
  assert.equal(fromText.regions.length, adapter.regions.length, '浏览器文本路径的登记区域数应一致');
  assert.equal(fromText.verifyAnchors().ok, true, '浏览器文本路径的锚点校验应通过');

  // 3) 抽样对比：两条路径判定完全一致（页面内可活动判定与测试判定同源）
  for (let x = -25; x <= 25; x += 2) {
    for (let z = -25; z <= 25; z += 2) {
      const a = adapter.sample(x, z);
      const b = fromText.sample(x, z);
      assert.deepEqual(
        { w: b.walkable, y: b.y, r: b.reason, reg: b.regionId },
        { w: a.walkable, y: a.y, r: a.reason, reg: a.regionId },
        `(${x}, ${z}) 浏览器文本路径与 Node 路径结果应一致`,
      );
    }
  }
});

test('loadMapData 支持注入读取器（浏览器 fetch 场景）；无读取器时明确报错', () => {
  // 注入 fetch 风格的读取器：与文件读取入口结果一致
  const viaRead = A.loadMapData('雨夜听雨园.html', { read: () => MAP_HTML });
  assert.deepEqual(viaRead.bounds, adapter.bounds);
  assert.equal(viaRead.regions.length, adapter.regions.length);
  for (const anchor of A.MAP_ANCHORS) {
    const s = A.samplePoint(viaRead, anchor.x, anchor.z);
    assert.equal(s.walkable, anchor.expect === 'walkable', `注入读取器路径锚点 ${anchor.id} 判定应一致`);
  }

  // 注入读取器抛错时，错误必须被包装为 MAP_FILE_MISSING（不得静默回退）
  assert.throws(
    () => A.loadMapData('雨夜听雨园.html', { read: () => { throw new Error('HTTP 404'); } }),
    (err) => err instanceof A.MapAdapterError && err.code === 'MAP_FILE_MISSING',
  );

  // 宿主没有文件读取器（浏览器默认情形）时，必须明确报错而非使用默认场景
  assert.throws(
    () => A.loadMapData(MAP_PATH, { read: null }),
    (err) => {
      assert.ok(err instanceof A.MapAdapterError, `应抛 MapAdapterError，实际 ${err && err.name}`);
      assert.equal(err.code, 'MAP_READER_UNAVAILABLE');
      assert.match(err.message, /fetch|parseMapData|createMapAdapterFromHtml/, '错误信息应给出浏览器侧的替代路径');
      return true;
    },
  );
});

test('无 Buffer 环境（浏览器同构）下字节统计与解析结果不依赖 Node 全局', () => {
  const expectedBytes = Buffer.byteLength(MAP_HTML, 'utf8');
  assert.equal(adapter.source.bytes, expectedBytes, 'source.bytes 应等于原地图文件的 UTF-8 字节数');

  const savedBuffer = globalThis.Buffer;
  try {
    globalThis.Buffer = undefined;
    const noBuffer = A.createMapAdapterFromHtml(MAP_HTML, { source: '雨夜听雨园.html' });
    assert.equal(noBuffer.source.bytes, expectedBytes, '无 Buffer 时字节统计应回退到 TextEncoder 且结果一致');
    assert.deepEqual(noBuffer.bounds, adapter.bounds);
    assert.equal(noBuffer.verifyAnchors().ok, true);
  } finally {
    globalThis.Buffer = savedBuffer;
  }
});

test('从真实文件路径创建适配器：与内联 HTML 解析结果一致', () => {
  const fromFile = A.createMapAdapter(MAP_PATH);
  assert.deepEqual(fromFile.bounds, adapter.bounds);
  assert.equal(fromFile.regions.length, adapter.regions.length);
  assert.equal(fromFile.verifyAnchors().ok, true);

  // 网格抽样对比：两条入口对同一坐标的判定必须完全一致（无随机/无兜底分支）
  const step = 1.5;
  for (let x = -25; x <= 25; x += step) {
    for (let z = -25; z <= 25; z += step) {
      const a = adapter.sample(x, z);
      const b = fromFile.sample(x, z);
      assert.deepEqual(
        { w: b.walkable, y: b.y, r: b.reason, reg: b.regionId },
        { w: a.walkable, y: a.y, r: a.reason, reg: a.regionId },
        `(${x}, ${z}) 两条入口结果应一致`,
      );
    }
  }
});
