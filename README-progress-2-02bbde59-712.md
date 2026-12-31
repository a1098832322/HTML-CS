# T4 第 2 次增量验证

## A4 地图
命令：`node tests/browser/accept-game.mjs --scenario map`；退出码 1，脚本报告未发现正式页面玩家移动控制及其与地图渲染的连接，源图渲染锚点及场景内移动未证实。证据：本报告和 `tests/browser/accept-game.mjs`。未验证：渲染锚点、玩家在地图内移动。

## A5 双阵营
命令：`node tests/browser/accept-game.mjs --scenario factions`；退出码 1。警和匪抽象对局检查分别输出 PASS，随后脚本明确失败：未验证玩家及敌方 BOT 在原地图渲染场景内对战。证据：本报告和 `tests/browser/accept-game.mjs`。未验证：地图场景内真实对局及完整 A5。

## A6 文档
本次直接读取 `README.md`：包含工作区根路径、Node/npm 和 Chromium 前提、`npm ci` 与 Playwright Chromium 安装、正式页面启动方式、两个验收命令和退出状态，且披露现有未集成限制。文档内容核对通过；干净环境安装及复现未验证。

## 阻塞与风险
当前 `index.html` 显示原图 iframe，但玩家/BOT 位置仅渲染在独立战术示意，攻击为抽象命中；无地图内玩家移动入口。实际产品集成缺失，非浏览器验收脚本能够修复的问题，不能以替代场景或抽象结果报告通过。需要上游交付实际场景集成后补齐真实锚点与场景内对局断言，再重新执行 A4/A5。旧报告所提依赖安全告警本次未重新核实。
