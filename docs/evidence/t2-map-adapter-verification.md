# T2 / A2 验证报告 —— 原地图适配与可活动区域检测

- 任务：req-1a3b3af374c94c8a-T2（实现原地图适配与可活动区域检测）
- 验收项：A2（CODE）—— 运行地图适配测试，以真实地图素材中的已记录锚点校验适配结果；验证可活动点可进入、越界点被拒绝，并验证缺少必需地图数据时明确报错而不是静默使用默认场景。
- 产物：`src/map-adapter.mjs`、`tests/map-adapter.test.mjs`
- 工作区根：`D:\workspace\html-cs`
- 运行环境：Node.js v24.18.0（Windows，工作区根目录执行；`src/map-adapter.mjs` 无第三方依赖，仅在需要读盘时动态 `await import('node:fs')`，模块本身可在浏览器直接 import）
- 地图素材：`雨夜听雨园.html`（只读，未修改、未复制原场景代码）

## 1. 验收命令（原样执行）

```bash
node --test tests/map-adapter.test.mjs
```

## 2. 验证结果（本次执行，attempt 6 复跑）

```
✔ 真实地图素材：解析成功并登记可活动区域（可追溯来源行） (1.6933ms)
✔ 已记录锚点校验：适配结果与 docs/map-integration.md 记录一致 (1.1465ms)
✔ 可活动锚点可进入：isWalkable / groundY / zone 与记录一致 (0.4922ms)
✔ 被拒锚点被拒绝：给出明确 reason，不返回地面信息 (0.2307ms)
✔ 越界点被拒绝：超出已登记地面范围一律 out-of-bounds (0.3747ms)
✔ 水面与岸边清理带被拒绝（园林可活动区来自源 pondCtrl + 清理带阈值） (0.2718ms)
✔ 缺少必需地图数据时明确报错，不静默回退默认场景 (63.1438ms)
✔ 地图文件缺失时 loadMapData 直接报错（不回退） (0.6606ms)
✔ 非法入参：坐标必须是有限数字，未记录锚点 id 明确报错 (0.3461ms)
✔ 适配器模块可在浏览器直接 import：不静态依赖 node:fs，纯浏览器路径可完成解析与判定 (25.5064ms)
✔ loadMapData 支持注入读取器（浏览器 fetch 场景）；无读取器时明确报错 (17.1067ms)
✔ 无 Buffer 环境（浏览器同构）下字节统计与解析结果不依赖 Node 全局 (17.8541ms)
✔ 从真实文件路径创建适配器：与内联 HTML 解析结果一致 (28.2425ms)
ℹ tests 13
ℹ suites 0
ℹ pass 13
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 297.1989
```

退出码 0，13/13 通过。原始输出另存：`docs/evidence/t2-map-adapter-test-run.log`。

## 3. 验收要求与测试用例对账

| A2 要求 | 覆盖用例 | 判定依据 |
| --- | --- | --- |
| 以真实地图素材解析并登记可活动区域 | 真实地图素材：解析成功并登记可活动区域（可追溯来源行） | 读取 `雨夜听雨园.html` 真实文件，断言区域种类含 `road / pavement / plaza / garden-tile / interior-floor`，每条区域带来源行号与高度 `y`；园林参数 `garden.cell=0.5`、`garden.pondClearance=0.42`、`garden.pond` 轮廓来自源 `buildGarden()`；`MAP_DATA_REQUIREMENTS` 全部 `ok === true` |
| 用真实素材中已记录的锚点校验适配结果 | 已记录锚点校验：适配结果与 docs/map-integration.md 记录一致 | `MAP_ANCHORS`（`src/map-adapter.mjs` L51—L115）逐条携带 `sourceRef`，坐标派生自 `docs/map-integration.md` §3/§4 记录 + 源 HTML 行号（如 `street-convenience` → §4.1 便利店 footprint `A(5.5,-6.8)` 与 L5793 主路 `groundQuad(4.0,1.5,20.5,7.5,0.0,0)` 的交集） |
| 可活动点可进入 | 可活动锚点可进入：isWalkable / groundY / zone 与记录一致 | 对 `expect: 'walkable'` 的锚点，校验 `isWalkable(x,z)===true`、`groundY===expectY`、`zone===expectZone`（例如主锚点街道 y=0/zone 0、便利店室内 y=0.13/zone 3、园林地面 y=0.22/zone 4、南侧广场 y=0.12/zone 5） |
| 越界点被拒绝 | 越界点被拒绝：超出已登记地面范围一律 out-of-bounds；被拒锚点被拒绝 | `out-of-bounds-south`（0,30）等越界点返回 `walkable:false` 且 `reason:'out-of-bounds'`，不返回地面信息；水面锚点 `pond-water`（-9.9,-6.0）返回 `reason:'water'`；岸边清理带（`pondClearance` 半径）返回 `reason:'pond-shore'` |
| 缺少必需地图数据时明确报错、不静默用默认场景 | 缺少必需地图数据时明确报错，不静默回退默认场景；地图文件缺失时 loadMapData 直接报错（不回退） | 测试对真实 HTML 做最小破坏（`degrade()`），断言 `parseMapData/createMapAdapterFromHtml` 抛 `MapAdapterError` 且 `code` 明确；文件缺失抛 `MAP_FILE_MISSING`；坐标非法抛 `TypeError`，未登记锚点 id 抛 `UNKNOWN_ANCHOR` |

## 4. 实现要点（便于复核）

- 解析入口：`src/map-adapter.mjs` 导出 `createMapAdapter`、`createMapAdapterFromHtml`、`loadMapData`、`parseMapData`、`samplePoint`、`verifyAnchors`、`MAP_ANCHORS`、`MAP_DATA_REQUIREMENTS`、`MapAdapterError` 等。
- 数据来源：全部从原 HTML 解析得到，不内置“默认场景/兜底矩形”；解析必需项缺失即抛 `MapAdapterError`（见 `MAP_DATA_REQUIREMENTS`）。
- 语义对齐源码：室外地面取 `groundQuad(gGround, x0, z0, x1, z1, y, zone)`（源 L3797 定义、L5789 `buildGroundAndCurbs` 调用）；室内地面取 `addFlatPoly(gGround, poly, y, { mode: z })`（便利店 / 面馆 / 茶室 / 烧烤店 / 花店 / 水果店）；园林地面为 0.5 网格 tile，扣除水面本体与岸边清理带 `distToPoly(cx, cz, pond) < 0.42`。
- 一致性：同文件内做了“文件路径入口 vs 内联 HTML 入口”的网格抽样对比（step=1.5，x/z ∈ [-25, 25]），两条入口的 `walkable / y / reason / regionId` 完全一致，说明判定无随机与兜底分支。

## 5. 未验证项与限制（不夸大通过范围）

- **待确认/未验证**：适配器只做“地面是否可站”的几何判定；不含墙体、栏杆、道具碰撞，不含门洞连通性，不含桥面通行性（详见 `src/map-adapter.mjs` 头注释与 `MAP_LIMITATIONS`）。这些留给碰撞与寻路任务。
- **未验证**：浏览器内实际渲染与运行期接入（WebGL2 初始化、控制台错误、正式游戏页面接入）。本任务 A2 只覆盖 Node 侧地图适配测试，浏览器验收入口按管理员答复纳入后续交付范围，本任务未实现。
- 本报告只记录 A2 的执行结果；T1 的地图接入核对记录见 `docs/map-integration.md`（该文档不包含本次验证的执行记录）。

## 6. 复跑方式

在工程根目录（`D:\workspace\html-cs`）执行：

```bash
node --test tests/map-adapter.test.mjs
```

要求 Node.js ≥ 18（使用 `node --test` 与 ESM；本次实测 v24.18.0）。无需安装任何 npm 依赖。
