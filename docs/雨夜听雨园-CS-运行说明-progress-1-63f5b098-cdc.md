# 增量报告：同步运行说明并区分当前验收与历史记录（T3 / A9）

> 本文件是**增量记录**，不是通过依据；只在 `docs/雨夜听雨园-CS-运行说明.md` 中被引用。旧报告（含 A1–A6 的历史结果）保留未改动，本文件不抄录其结论。

- 任务：req-bd931983fea24fe7-T3 / 检查项 A9（DOCUMENT）
- 覆盖条款：C1、C2、C3、C4、C7、C8、C9
- 本轮角色边界：仅文档。未修改 `game.html`、`game/`、`tools/verify_cdp.mjs`、`雨夜听雨园.html`

## 1. 交付物

| 文件 | 作用 |
|---|---|
| `docs/雨夜听雨园-CS-运行说明.md` | 本版运行说明（入口、模式/BOT 规则、鼠标与触控板操作及降级、R 换弹与独立重开、两套计时与结算、真实验收入口、口径声明、未验证项） |
| `docs/雨夜听雨园-CS-运行说明-progress-1-63f5b098-cdc.md` | 本增量记录（验证命令、结果、证据、未验证项） |

## 2. 本轮实际执行的验证

| # | 命令 / 操作 | 结果 | 证据 |
|---|---|---|---|
| V1 | `node tools/verify_cdp.mjs --report /tmp/t3-run/verify-all.json`（真实 Chromium + WebGL，全量 6 组） | A1 PASS、**A2 FAIL**、A3 PASS、A4 PASS、A5 PASS、A6 PASS；`browserErrors` = 0；`unverified` = `["A2"]` | `docs/evidence/t3-verify/verify-all.json`、`docs/evidence/t3-verify/local-match-*.png`（11 张截图） |
| V2 | 源码核对 `game.html` 的 `MATCH_RULES` | `solo:1800`（30 分钟）、`team:300`（5 分钟）、`points:50`、`wins:5`、`regulation:9` — 与文档 §5 一致 | `game.html:8349` |
| V3 | 源码核对键位与输入绑定 | `keys` 映射（`game.html:8355-8356`：WASD/Space/Shift/C/Control）、`handleKey`（`game.html:8475-8487`：`KeyR` 仅换弹、`Escape` 仅暂停切换）、`bindGameControls`（`game.html:8890-8954`：指针锁、`pointerlockerror`、绝对坐标降级、失焦/切页暂停、重开按钮 `btn-restart`/`btn-again`） | 见文档 §3、§4 引用行号 |
| V4 | 源码核对运行源唯一性 | 目录无 `雨夜听雨园-CS.html`；`game.html` 中无外部 `<script src>` / 外部 `<link>`（仅 `data:` 图标），无联网依赖 | `game.html:8`、目录清单 |
| V5 | 核对菜单文案与 BOT 数量来源 | 菜单副标题实际为「网页版 CS 风格单机对战（1 人与 5 个 BOT）」（`game.html:196`）；`BOTS.reset` 固定分配 5 个出生位，不足 5 个直接抛错（`game.html:7912`） | `game.html:196`、`game.html:7912` |
| V6 | 核对重置与模式入口 | `btn-solo`/`btn-team` → `GAME.reset(undefined,{mode})`（`game.html:8946-8947`），内部 `BOTS.reset(duel.bot, mode)`（`game.html:8414`） | 同左行号 |

## 3. 未验证 / 缺口（如实记录，不得写成通过）

| 项 | 状态 | 说明 |
|---|---|---|
| A2（输入 / 指针锁降级） | **FAIL（本轮）** | 失败断言 `tools/verify_cdp.mjs:179`：`assert.notEqual(a.player.yaw, s.player.yaw)`，即指针锁被拒绝后的绝对坐标降级路径中视角未变化（初始 yaw = 90 未变）。断言发生在「真实指针锁成功」分支通过之后。本轮未定位根因，**未**判定为环境问题也未改动脚本 |
| 实体触控板实机操作 | 未验证 | 无硬件证据，未在真实笔记本触控板上实测；文档 §7 明确标注「未验证」 |
| 人工目视截图抽查 | 未验证 | 本轮未逐张目视检查 `local-match-*.png` |
| `--suite` 单组运行 | 未单独复跑 | 仅按源码记录组名与检查项映射（`tools/verify_cdp.mjs:15`） |
| 帧率 / 温度 / 延迟 | 未测量 | — |

## 4. 后续动作建议（供 T2 及验收方）

1. 定位 A2 失败：在 `tools/verify_cdp.mjs` 第 176–179 行附近打印 `mousePoint`、`document.pointerLockElement`、`e.target === canvas` 与两次 `mouseMoved` 的坐标，确认降级分支是否因 `mousePoint` 被 `pointerleave`/`pointerlockchange` 清空（`game.html:8920`、`8927`）而未累计 `dx`。
2. 若为脚本注入坐标未落在画布内，调整注入坐标而非绕过断言。
3. A2 修复后**重跑全量**并更新 `docs/evidence/`，再同步文档 §6 的本轮结论。
4. 取得实体触控板证据后，在文档 §7 追加设备/系统/步骤/截图路径，替换「未验证」。
