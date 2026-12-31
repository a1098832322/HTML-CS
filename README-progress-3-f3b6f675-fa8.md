# T4 第 3 次增量验证

## A4 地图
命令：`node tests/browser/accept-game.mjs --scenario map`。本次退出码 1；日志报告原图几何与玩家驱动相机已检查，但缺少渲染画面中源图锚点的独立核验，A4 未完成。执行到最终失败前的断言检查了原图 iframe、可见 canvas、初始化及资源错误、原图地面和主体几何非空、玩家按钮移动与原图相机关联。证据：本报告及 `tests/browser/accept-game.mjs`。未验证：渲染画面内源图锚点；不能宣称 A4 通过。

## A5 双阵营
命令：`node tests/browser/accept-game.mjs --scenario factions`。本次退出码 1；警、匪各自的状态、界面、BOT 坐标变化、抽象命中、结束和重开断言输出 PASS，随后脚本明确失败：尚未验证玩家和 BOT 在原图渲染场景内对战。证据：本报告及 `tests/browser/accept-game.mjs`。未验证：渲染画面中的 BOT 行动及场景内对战，不能宣称 A5 通过。

## A6 文档
本次读取 `README.md`：包含根目录、运行前提、锁定依赖安装、启动正式页面、两个验收命令和退出码含义。已更新此前过时的状态描述，说明现有相机和标记接入及验收缺口；文档要素核对通过。干净安装未验证。
