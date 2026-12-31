# 执行进度（未完成、未验收）

# 进度报告（未完成、未验收）

**任务**：req-1a3b3af374c94c8a-T1「核对原地图并定义接入约定」｜验收项 A1（DOCUMENT，required）
**状态**：未完成、未验收。本轮未执行任何核对、渲染或检查；下文全部依据既有读取记录与历史执行日志整理，不构成本轮复验结论。

## A1 逐项现状

| 要求 | 已有记录（历史） | 可定位材料 | 状态 |
|---|---|---|---|
| 源文件 | 地图素材为单文件 HTML：363385 字节，约 7216 行（文件读取记录 total_lines 为 7215），sha256 b8e1856c…c02cd3 | docs/evidence/t1-source-scan.json | 已核对（历史扫描） |
| 实际资源引用与缺失项 | 扫描结果全部为空：externalUrls 0、scriptSrc / linkHref / img / media / iframe 为空、esImport 空、dynamicImport 0、fetch / xhr 空、cssUrl 空、assetExt 空、texImageFile 空。因此该文件自包含，未见外部资源缺失项 | 同上 | 已核对（历史扫描）；素材授权条款未见记录 |
| 素材复用方式 | 存在独立适配器模块，约定只读原 HTML、不修改也不复制场景代码；导出 HTML 入口解析、地图数据加载与解析、点位采样、锚点校验、多边形内外判定与距离、闭合曲线平滑等能力。原 HTML 内可见 WebGL2 上下文创建与窗口导出记录 | src/map-adapter.mjs；雨夜听雨园.html:184、:341 | 模块存在与导出面已读取；与正式页面的实际接入关系未核对 |
| 坐标与可活动区域约定 | 适配器记录边界 x∈[-20.5, 20.5]、z∈[-20.5, 20.5]；18 个区域按类型为 road 4、pavement 6、plaza 1、garden-tile 1、interior-floor 6；园区矩形与荷塘参数（96 个控制点、clearance 0.42、cell 0.5、y 0.22、waterY 0.06） | docs/evidence/t1-source-scan.json | 数据已记录；玩家半径、碰撞与禁入等最终约定**未定稿、未验证** |
| 可追溯的源场景锚点 | 源内镜头预设表自 6483 行起（含微缩全景等预设），视图设置函数紧随其后（约 6494 行）；只读探针以原 HTML 为输入生成三张锚点截图（园门、荷塘石桥、街道便利店），均 1280×720，像素统计非空白：近黑像素比 0、采样色数 3820 / 中间值 / 5000、亮度标准差约 48.96 / 53.41 / 54.75。历史记录含画面描述，本轮未复核 | 雨夜听雨园.html:6483–6512；docs/evidence/anchor-garden-gate.png、anchor-pond-bridge.png、anchor-street-convenience.png；docs/evidence/t1-map-probe-run-8.log | 锚点画面已产出并有图像级证据；**每个锚点到源内具体对象/行号的逐一追溯尚未写出** |
| 运行时渲染（只读） | 探针记录：ready=true，glError=0，顶点 main 409803 / ground 4661 / water 96 / glass 124 / fx 952，光源 46（使用 36），图集 52 张 / 4096，consoleErrors 为空，请求数 1 且指向原 HTML 本体 | docs/evidence/t1-map-probe-run-8.log | 原 HTML 自身可渲染（历史只读探针结果，非正式页面验证） |

## 未验证项（明确未执行/未通过）

- **正式页面地图内集成**：未验证。下游 A4/A5 未通过的问题说明记录到：此前交付的正式页面仅以只读 iframe 挂载原图、玩家与 BOT 位于独立战术示意，验收脚本对该集成有断言失败。该集成修复属下游任务范围，**不在 T1 获批范围**，本轮未代办、未以其结果替代 A1。
- **运行基线复现**：Node / Playwright / Chromium 基线本轮未重跑；历史记录显示依赖目录与只读探针脚本存在且产出过日志与截图，但本轮不声明通过。仅此一项不构成已记录的环境阻塞。
- **授权与复用许可**：未在现有记录中见到说明，属未核实项（扫描显示零外部资源，未构成资源缺失阻塞）。
- **真实阻塞**：现有记录中未发现不可绕过的阻塞（未见缺失或不可读资源）。

## 文档缺口（docs/map-integration.md，仍为未完成初稿）

1. 初稿状态仍写「未完成、未验收」，并含与最新证据冲突的旧表述（称只读探针未见成功执行或产物），与 t1-map-probe-run-8.log 及三张锚点截图不一致，需改写。
2. 待补：锚点 → 源内对象/行号逐一定位；可活动区域与移动/碰撞约定定稿；未核实项与阻塞清单独立成节；A1 证据索引。
3. A1 为文档类验收，获批 verificationCommand 为空，无可执行复验命令；补写后需评审复核文档与证据一致性方可判定 A1。

## 材料定位

- 交付物（未完成）：docs/map-integration.md
- 核对证据：docs/evidence/t1-source-scan.json；docs/evidence/t1-map-probe-run-8.log；docs/evidence/anchor-garden-gate.png、anchor-pond-bridge.png、anchor-street-convenience.png
- 源码定位：雨夜听雨园.html:184、:341、:6483–6512；src/map-adapter.mjs（已存在，未改动）
- 本报告计划路径：docs/map-integration-progress-8-6878e046-bcf.md
