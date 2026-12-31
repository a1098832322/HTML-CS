# 本轮增量复验记录

## A7：真实入口全量回归
- 命令：`node tools/verify_cdp.mjs --report docs/evidence/game-upgrade-regression.json`；本轮退出码 0，A1–A6 均 PASS。实际入口、详细场景与帧证据见 `game-upgrade-regression.json`。
- 运行主机：macOS 15.8 (24H23)，arm64；浏览器版本见 JSON。
- 用户反馈复验：报告记录 4 次个人出生分布、9 组团队出生点遮挡；音频 rain/shot/reload 信号与静音信号，以及枪口、后坐和击杀提示自动断言通过。自动化信号不等于实机听感或主观射击手感。
- 未验证：独立故障注入测试断言失败和错误入口的进程退出码；真实硬件听感及射击手感。

## A8：触控板记录核查
- 核查 `game-upgrade-trackpad.md`：四项用例均有步骤、预期和未验证结果；型号、系统、浏览器均待提供。无真机通过证据，CDP 不能代替真机。
