# 执行进度（未完成、未验收）

# T1/A1 未完成进度报告

## 验收状态
- A1（文档）：**未完成，不能判为通过**。目标文档仍明确标注“执行进度（未完成、未验收）”，并称运行时渲染、可活动区域与正式页面接入均未验证、不声明 A1 已完成。A1 无 verificationCommand，运行探针不等同于文档验收。
- 范围：仅 T1/A1。下游 T4 的 A4/A5 修复不在本任务范围，本次未修改，也未宣称通过。

## 已有事实与可定位材料
- 原图源文件 `雨夜听雨园.html`（7215 行）：已读取 5780–5810 行，可见 `curbRun` 坐标定义。已有探针记录显示加载时 `ready: true`、`glError: 0`、`consoleErrors: []`、`requestCount: 1`，唯一请求为该 HTML 文件。
- `docs/evidence/t1-map-probe-6.json`：记录 main、glass、ground、water、fx 顶点数 409803、124、4661、96、952；灯光总数/使用数 46/36；atlasSize 4096、atlasCount 52；相机位置约 [-60.85, 25.52, 35.14]。该记录仅证明该次探针运行状态，不证明坐标、可行走区或锚点追溯已完成。
- `docs/evidence/anchor-garden-gate.png`、`docs/evidence/anchor-pond-bridge.png`、`docs/evidence/anchor-street-convenience.png`：3 张 1280×720 锚点候选截图已存在；已读取材料中缺少截图/相机参数到源 HTML 具体定义的核对映射，不能直接作为验收锚点。
- `docs/map-integration.md`：目标文档存在，但当前标注未完成、未验收，仍称只见候选锚点与截图命名约定、未见成功执行或产物；与新增探针记录不一致，尚未更新闭合。
- `src/map-adapter.mjs`（690 行）：存在适配器及锚点/区域辅助导出（如 `verifyAnchors`、`samplePoint`、`pointInPoly`、`MAP_LIMITATIONS`），但仅作局部阅读和检索，未执行，也未确认其坐标/可活动区约定正确或被正式页面采用。
- `docs/evidence/t4-browser-verification.md` 与下游反馈：记录 T4 的 A4 地图场景命令退出码 1，正式页仅以只读 iframe 挂载原图，玩家/BOT 位于独立战术示意，A4/A5 未通过。这属于下游集成缺口，不是本任务成果。

## 尚未验证或补齐
- 源 HTML 的完整资源引用、缺失项及素材复用方式尚无完整核对结论；仅有单次运行期“唯一请求、无控制台错误”的观察。
- 坐标体系、地面与可活动区域及边界约定未验证；适配器限制说明未完整复核。
- 至少一个可追溯到源 HTML 的场景锚点未完成核对，缺少截图视角、相机参数与源定义之间的对应关系。
- `docs/map-integration.md` 需合并探针结果，补齐上述约定与锚点追溯，并显式列出未核实项。
- 记录中未见不可绕过的外部环境阻塞；T4 记录中的 npm high severity 漏洞属下游环境事项，本次未处理。

## 结论
A1 仍未完成。现有探针、截图和适配器材料可复用，但不能作为原地图接入、可活动区域或下游 A4/A5 已通过的证据。
