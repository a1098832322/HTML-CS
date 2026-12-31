# T4 验收记录（未完成）

## A4 地图
- 最终脚本复验命令：`node tests/browser/accept-game.mjs --scenario map`；退出码 1。脚本检测了原图 iframe、可见 canvas、初始化错误和运行期资源错误，但明确失败：未发现正式页面玩家移动控制及其与地图渲染的连接；源图渲染锚点和玩家场景内移动未证实。此检查不是完整 A4 验收脚本，不可作为通过证据。
- 代码检查：正式页面对局使用战术示意和抽象命中；不能以原图相机移动代替玩家移动。高风险：真实场景对局接入待实现或验证。
## A5 双阵营
- 最终脚本复验命令：`node tests/browser/accept-game.mjs --scenario factions`；退出码 1，输出 `PASS factions/police`、`PASS factions/criminal` 后以未验证原地图场景内对战报错。
- 脚本使用独立浏览器上下文，验证阵营、BOT 状态位置变化、抽象命中、结束与重开。高风险：该结果仅证明当前页面抽象对局流程，不证明玩家与 BOT 在原地图场景内对战，不能认定完整 A5 通过。
## A6 说明
- 已核对根目录 README：包含工作区根路径、Node/npm 与 Chromium 前提、`npm ci` 锁定依赖安装、正式页面启动、两条命令及退出状态；同时披露现有限制。文档核对通过；干净环境完整重装尚未验证。
## 环境
- Node v24.18.0、npm 12.2.3；安装 playwright@1.51.1 和 Chromium 成功。npm 报告 1 个 high severity 漏洞，待排查。
