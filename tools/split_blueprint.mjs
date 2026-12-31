// 从只读蓝本 雨夜听雨园.html 抽取引擎片段到 game/*.js（一次性抽取工具，产物提交入库）
// 用法：node tools/split_blueprint.mjs
// 说明：蓝本按片段标记拼接，行号即 @T1 规格 §6.2 的抽取映射（v1.6）。
//       18_engine.js 另做两处「最小侵入」改写：在反射 pass 与主 pass 的 mainBatch 之后插入
//       `if (typeof drawBotsPass === 'function') drawBotsPass(...)`，供 game/22_bots.js 绘制 BOT。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, '雨夜听雨园.html');
const OUT = path.join(ROOT, 'game');

const raw = fs.readFileSync(SRC, 'utf8');
const sha = crypto.createHash('sha256').update(raw).digest('hex');
const lines = raw.split('\n'); // lines[0] 是第 1 行

const slice = (a, b) => lines.slice(a - 1, b).join('\n') + '\n'; // 1-based, 闭区间

function must(cond, msg) { if (!cond) { console.error('SPLIT FAIL: ' + msg); process.exit(1); } }

// 定位锚点，避免行号漂移时静默抽错
const findLine = (re, from = 1) => {
  for (let i = from; i <= lines.length; i++) if (re.test(lines[i - 1])) return i;
  return -1;
};
const L = {
  core: findLine(/^\/\/ ==== 01_core\.js ====$/),
  geom: findLine(/^\/\/ ==== 02_geometry\.js ====$/),
  shad: findLine(/^\/\/ ==== 03_shaders\.js ====$/),
  props: findLine(/^\/\/ ==== 04_lib_props\.js ====$/),
  props2: findLine(/^\/\/ ==== 04b_props2\.js ====$/),
  garden: findLine(/^\/\/ ==== 05_garden\.js ====$/),
  conv: findLine(/^\/\/ ==== 06a_convenience\.js ====$/),
  shops: findLine(/^\/\/ ==== 06b_shops\.js ====$/),
  street: findLine(/^\/\/ ==== 06c_streetlife\.js ====$/),
  main: findLine(/^\/\/ ==== 07_main\.js ====$/),
  inputBind: findLine(/^\/\/ -+ Input & UI bindings -+$/),
  helpers: findLine(/^function installHelperGuards\(\) \{$/),
  lamps: findLine(/^function updateActiveLights\(\) \{$/),
  lastRAF: findLine(/^let lastRAF = 0;$/),
  appIface: findLine(/^\/\/ Debug \/ automation interface$/),
  stage: findLine(/^function stage\(fn, msg\) \{$/),
  pageEnd: lines.length, // 末尾 `</script></body></html>`
};
for (const k of Object.keys(L)) must(L[k] > 0, 'anchor not found: ' + k);
const lastLine = lines.length;
const tailScript = findLine(/^<\/script>$/);
must(tailScript > 0, '</script> not found');

fs.mkdirSync(OUT, { recursive: true });

const files = {
  '10_core.js': slice(L.core, L.geom - 1),
  '11_geometry.js': slice(L.geom, L.shad - 1),
  '12_shaders.js': slice(L.shad, L.props - 1),
  '13_props.js': slice(L.props, L.garden - 1),           // 04 + 04b 合并
  '14_garden.js': slice(L.garden, L.conv - 1),
  '15_convenience.js': slice(L.conv, L.shops - 1),
  '16_shops.js': slice(L.shops, L.street - 1),
  '17_streetlife.js': slice(L.street, L.main - 1),
};

// 18_engine.js = main 片段里 renderFrame 之前的所有内容（含数学/相机/后处理/渲染）
//              + 场景构建与灯光选择（installHelperGuards / buildAllSceneGeometry / updateActiveLights）
//              + __app 调试接口
// 去掉：bindInteractions（改由 game/26_boot.js 按游戏模式重绑）、loop/tick/stage/initApp（由 26_boot.js 接管启动）
let engine =
  slice(L.main, L.inputBind - 1) +
  '\n// ---- 以下为场景构建与灯光选择（原 07_main 片段，位置不变）----\n' +
  slice(L.helpers, L.lastRAF - 1) +
  '\n' +
  slice(L.appIface, L.stage - 1);

// 最小侵入改写 1：反射 pass 绘制 BOT
const reflAnchor = '  drawBatch(mainGPU, progMesh);\n\n  // ---------------- 2. Main scene pass ----------------';
must(engine.includes(reflAnchor), 'refl anchor missing');
engine = engine.replace(
  reflAnchor,
  '  drawBatch(mainGPU, progMesh);\n' +
  '  if (typeof drawBotsPass === \'function\') drawBotsPass(VPrefl, camMirror, reflFbo.w, reflFbo.h);\n' +
  '\n  // ---------------- 2. Main scene pass ----------------'
);

// 最小侵入改写 2：主 pass 绘制 BOT（在 mainBatch 之后、ground 之前，共用 progMesh）
const mainAnchor = '  setCommonUniforms(progMesh, VP, camCur.pos, -999, 1.0, W, H, simTime);\n  drawBatch(mainGPU, progMesh);\n\n  // Ground (wet asphalt, sidewalks, tiles, garden paths)';
must(engine.includes(mainAnchor), 'main anchor missing');
engine = engine.replace(
  mainAnchor,
  '  setCommonUniforms(progMesh, VP, camCur.pos, -999, 1.0, W, H, simTime);\n' +
  '  drawBatch(mainGPU, progMesh);\n' +
  '  if (typeof drawBotsPass === \'function\') drawBotsPass(VP, camCur.pos, W, H);\n' +
  '\n  // Ground (wet asphalt, sidewalks, tiles, garden paths)'
);
files['18_engine.js'] = engine;

// 断言：抽取产物不含被接管的启动/绑定代码
must(!/^function bindInteractions/m.test(files['18_engine.js']), 'bindInteractions leaked into 18_engine.js');
must(!/^\(async function initApp/m.test(files['18_engine.js']), 'initApp leaked into 18_engine.js');
must(!/^function loop\(/m.test(files['18_engine.js']), 'loop leaked into 18_engine.js');

for (const [name, text] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT, name), text, 'utf8');
  console.log(name.padEnd(22), text.length, 'bytes');
}
console.log(JSON.stringify({ blueprintSha256: sha, lines: lastLine, anchors: L, written: Object.keys(files).length }, null, 2));
