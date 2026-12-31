# T3 / A3 游戏流程验收记录（尝试 15）

> 本轮针对下游反馈（T4 · A4/A5）中**属于 T3 范围**的部分做修复：
> 反馈指出「`index.html` 仅以只读 iframe 挂载原图，玩家/BOT 位于独立战术示意，未接入原图渲染场景」。
> 本轮把玩家控制、角色位置与移动真正接入了原地图渲染场景。
> T4 的 `tests/browser/accept-game.mjs` 属下游产物，本轮未改动（其中遗留的 `assert.fail` 占位由 T4 自行替换）。

## 1. 交付物核对（本轮实际读取 / 计算）

| 文件 | 大小 (bytes) | mtime (UTC) | sha256（前 32 位） |
|---|---:|---|---|
| `index.html`（正式游戏页面） | 27566 | 2026-12-27T06:54:03.461Z | `4741C9D4B21473D61210902A9267AC8A` |
| `src/game.mjs`（页面与测试共用的对局逻辑） | 13163 | 2026-12-27T06:53:35.135Z | `C9BF53AF7F6E93DC4359DFAC2EC69779` |
| `tests/game.test.mjs`（A3 自动化测试） | 18024 | 2026-12-27T06:56:59.300Z | `CAB8E47E14B0CA1E21F82F515369E876` |
| `scripts/verify-scene.mjs`（本轮新增，场景接入自验脚本） | 7534 | 2026-12-27T06:55:09.357Z | `6D31822A82D154DCA756C1D9580AFF3B` |
| `雨夜听雨园.html`（原地图素材，输入，只读） | 363385 | 2026-12-26T10:43:08.263Z | `B8E1856C2A4059A88936C9D9DBF2F8F4` |
| `src/map-adapter.mjs`（T2 产物，本轮未改动） | 30378 | 2026-12-27T06:17:17.838Z | `FD4EC7F53C012EDAB481F79832CBB9F0` |

`雨夜听雨园.html` 的 mtime（2026-12-26T10:43Z）早于本轮所有 T3 文件，说明原地图素材未被覆盖改写。

## 2. 本轮改了什么（对应下游反馈）

| 反馈点 | 改动 | 文件 |
|---|---|---|
| 玩家/BOT 只在独立战术示意里，未进入原图渲染场景 | 页面改为**第三人称跟随相机**驱动原图：`applySceneCamera()` 按玩家世界坐标 + 朝向，调用原图公开接口 `__app.setCam(eye, target, fov)`；原图 `renderFrame()` 的透视/lookAt 公式在宿主侧镜像一份，用于把角色世界坐标投影成画面像素 | `index.html` |
| 玩家移动未接入地图 | 新增 `movePlayer(state, {to})` 到共用逻辑；页面 `stepForward/stepBack/turnLeft/turnRight`（按钮与 W/S/A/D）先经 `src/map-adapter.mjs` 的 `sample()` 判定可通行，不可通行（水面/越界）则拒绝移动并提示 reason，可通行才写入状态并重算相机 | `src/game.mjs`、`index.html` |
| 角色位置不可见 | 新增 `#scene-overlay` 标记层，玩家/BOT 标记按世界坐标投影叠加在原图 canvas 之上（相机刚性跟随玩家，故 BOT 标记会随玩家移动产生视差位移，可证明投影接的是原图相机而非固定贴图） | `index.html` |
| 可活动区域未与地图挂钩 | 页面 `fetch('雨夜听雨园.html')` 后用 `createMapAdapterFromHtml()` 建立适配器，`groundYAt()` 取地面高度作为相机与标记的 y | `index.html` |
| 验收入口缺少场景断言 | 新增 `scripts/verify-scene.mjs`，真实启动本地服务 + Chromium，断言原图就绪 / canvas 可见 / 无 `__initError` / 原图实际相机与宿主写入一致 / 玩家场景内移动 / BOT 场景内行动 / 匪阵营与转向 / 无运行期错误 | `scripts/verify-scene.mjs` |

## 3. 获批验收命令（原样执行）

命令：`node --test tests/game.test.mjs`（工作区根目录 `D:\workspace\html-cs`）

结果：**通过**，`tests 23 / pass 23 / fail 0 / cancelled 0 / skipped 0`，退出代码 0。
原始输出：`docs/evidence/t3-a3-verification-run.log`

与 A3 各子条件对应的实际用例（均为真实断言，非桩）：

| A3 子条件 | 用例（tests/game.test.mjs） |
|---|---|
| 测试的是「正式页面所用的同一套逻辑」 | `正式页面 index.html 通过 ES module 导入 src/game.mjs，并调用本模块导出的 API`；`正式页面暴露浏览器验收入口 window.__game，动作与纯逻辑一致` |
| 保留原地图素材 | `正式页面保留原地图素材：以只读 iframe 加载 雨夜听雨园.html，且该素材文件存在` |
| 玩家控制接入原图渲染场景（本轮新增） | `正式页面的玩家控制与角色位置接入原地图渲染场景（而非独立示意图）`——断言 iframe 指向原图、接入 `__app`、调用 `setCam(`、存在 `scene-overlay` 标记层、复用 `src/map-adapter.mjs` 与 `createMapAdapterFromHtml`、玩家移动走 `movePlayer` |
| 选择警/匪时玩家阵营一致、BOT 在敌方 | `选择警：玩家阵营为 police，BOT 位于敌方 criminal`；`选择匪：玩家阵营为 criminal，BOT 位于敌方 police`；`阵营选择非法或缺失时明确抛错，不回退默认阵营`；`两名角色都有独立出生点且初始生命值为满值` |
| 推进后 BOT 有可观察行动 | `推进一个回合后，BOT 发生可观察行动：位置变化 + 日志条目 + 回合序号递增`；`多次推进后 BOT 持续产生行动，且进射程后会开火（命中或未命中均有记录）`；`同一 seed 与同一操作序列得到完全一致的日志（BOT 行为可复现）` |
| 抽象命中改变回合状态 | `玩家抽象命中：敌方 HP 下降、命中计数增加、日志新增一条 hit`；`抽象命中打到 0 HP 时回合结束并判定胜者：玩家选警时胜者为 police`；`玩家选匪时同样能结束回合，且胜者与所选阵营一致`；`回合已结束后再推进或再命中会抛错，不静默改变终局状态`；`命中参数校验：attacker 非法时抛错并提供明确原因`；`回合上限触发时按剩余 HP 判定胜者并写入日志` |
| 回合结束可重开且旧状态不残留 | `回合结束后重开：日志、命中数、胜者、回合数与站位全部复位，旧状态不被修改`；`重开后的新局与旧局不共享任何可变引用`；`重开可切换阵营，切换后阵营与 BOT 敌对关系同步更新`；`重开后可再次完整打完一局（流程可循环）`；`snapshot 返回纯数据视图，可用于页面渲染与断言` |
| 初始渲染安全 | `正式页面初始渲染（未选边 state 为 null）不会因渲染日志而抛错` |

## 4. 场景接入实跑（本轮新增证据，非 A3 获批命令）

命令：`node scripts/verify-scene.mjs` → 退出代码 0，`"ok": true`。
原始输出：`docs/evidence/t3-scene-verification-run.log`

环境：Node v24.18.0 / win32；Playwright（仓库 `node_modules`，`playwright@1.51.1`）；Chromium headless + SwiftShader；本地静态服务 `http://127.0.0.1:<随机端口>/`。

逐步实测结果：

1. 原图场景就绪：`mapReady: true`、`adapterReady: true`（`adapterError: null`）。
2. 原图 `canvas` 可见，`contentWindow.__initError === ''`。
3. 选「警」后相机跟随玩家：`camEye = [-3.389, 3.72, 17.546]`，玩家 `(0, 12)`，水平距离 6.5（= 相机后撤距离）。
4. **原图实际相机与宿主写入一致**：读回 `__app.info().cam.pos` 与宿主写入的 eye 完全相同（误差 < 1e-6）——证明相机确实写进了原地图渲染场景。
5. 玩家在原图场景内移动：`(0, 12) → (0.521, 11.147)`，相机同步位移；BOT 场景标记由 `(414.5px, 241.156px)` 变为 `(414.508px, 246.613px)`（相机平移产生的视差位移，证明标记是按世界坐标投影到原图相机）。
6. BOT 在原图场景内行动：`(5.5, 3) → (4.177, 5.121)`，BOT 标记仍在画面内。
7. 选「匪」后玩家回到出生点 `(0, 12)`，转向生效（`yaw = 2.8548`）且原图相机随之更新。
8. 全程 `pageerror` / `requestfailed` / HTTP≥400 均为空。

## 5. 下游脚本现状（未改动，仅记录）

`node tests/browser/accept-game.mjs --scenario map` 与 `--scenario factions`：

- 两条路径的**前置断言本轮全部通过**（原图引用、canvas 可见、无 `__initError`、无页面错误；`PASS factions/police`、`PASS factions/criminal` 的抽象对局断言含 BOT 移动、命中、胜者横幅、重开复位）。
- 仍以脚本内硬编码的 `assert.fail(...)` 收尾（第 44 行 / 第 70 行），该占位断言属 T4 产物，不在 T3 获批范围内，本轮未修改。T4 需把这两处占位替换为对 `window.__game.getScene()` 的场景断言（可参考 `scripts/verify-scene.mjs` 的断言写法）。

## 6. 未验证项

- **干净环境依赖安装与锁定版本**：Playwright/Chromium 依赖本机已装环境，未验证从干净环境安装启动（T4 范围）。
- **人工视觉验收**：未做人工目视确认（标记与原图建筑/道路的贴合度）。
- BOT 在场景内尚未做遮挡/碰撞（BOT 沿逻辑路径移动，不检查原图建筑遮挡）；这属于后续迭代，不在 A3 验收项内。

## 7. 结论

A3 在获批命令 `node --test tests/game.test.mjs` 下**通过**（23/23，退出码 0）；三项必需交付物（`index.html`、`src/game.mjs`、`tests/game.test.mjs`）齐备，原地图素材保留且未被修改。
本轮已按下游反馈把玩家控制、角色位置与移动接入原地图渲染场景，并由 `scripts/verify-scene.mjs` 实跑证实（含读回原图 `__app.info().cam` 的一致性断言）。

风险：低（逻辑、场景接入与浏览器运行期均已实跑）；中（依赖未锁定，换机器复跑需按 T4 说明安装 Playwright/Chromium）。
