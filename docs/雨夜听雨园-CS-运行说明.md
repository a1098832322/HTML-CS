# 雨夜听雨园-CS 运行说明（当前版本）

> 适用范围：`/Users/zhenglong/Downloads/html-cs` 目录内的**当前运行基线 `game.html`**。
> 本文档只描述本版真实入口与已核对的规则口径；所有数值/键位均按 `game.html` 当前行号核对（见 §10 对照表）。
> **历史运行说明、旧脚本口径、历史验收结果均不代表本版通过**（见 §8）。

## 0. 必达条款 → 本文落点

| 条款 | 要点 | 本文位置 |
|---|---|---|
| C1 | 不止一个 BOT 与玩家对战 | §2（默认 5 BOT） |
| C2 | 个人模式 / 团队模式 | §2、§5 |
| C3 | 笔记本触控板操作 | §3（同一 pointer 链路 + 指针锁被拒降级） |
| C4 | 主备弹 + R 换弹 | §4 |
| C7 | 个人计分制 50 分 / 30 分钟 / 排行榜 | §5.1 |
| C8 | 团队 5 分钟 / 歼灭 / 平局 / 9 局 5 胜 / 加赛 | §5.2 |
| C9 | 基于上一版需求的产物 | §1（唯一运行源）、§8（口径） |

## 1. 唯一真实入口

| 项 | 值 |
|---|---|
| 游戏入口 | `game.html`（内嵌脚本，为本版唯一运行源；本地 HTTP 或直接打开均可） |
| 资源 | 全部内联，**无联网请求、无外部图片/字体/音频文件**；音效由 Web Audio 本地合成（`game.html:8352`） |
| 参考而非运行源 | `game/`（含 `game/23_rounds.js` 等分拆副本），仅供对照阅读；页面不加载，**不维护第二套运行源** |
| 原始蓝本 | `雨夜听雨园.html`（保持原样，本版不修改，也不作为验证对象） |
| 验收脚本 | `tools/verify_cdp.mjs`（真实 Chromium + 实际 WebGL 画面 + 命中与比赛结果判分） |
| 已废弃旧入口 | `雨夜听雨园-CS.html`（**目录中不存在**，见 §8） |

启动（可选本地服务，仅本机回环，不联网）：

```bash
cd /Users/zhenglong/Downloads/html-cs
python3 -m http.server 8000
# 浏览器打开 http://127.0.0.1:8000/game.html
```

## 2. 模式与默认 BOT 规则

| 项 | 规则 | 位置 |
|---|---|---|
| 菜单标注 | 副标题写明「1 人与 5 个 BOT」 | `game.html:197` |
| 默认 BOT 数 | **5**（不提供数量配置界面，按已批准假设固定） | `game.html:8510` |
| 模式入口 | 菜单按钮 `btn-start`（个人）/`btn-team`（团队）→ `GAME.reset(undefined, {mode})` | `game.html:9066-9067`、`game.html:8515` |
| 重置调用 | `prepareRound()` 内 `BOTS.reset(positions.slice(1), S.mode)`（含玩家共 6 名参与者，1 玩家 + 5 BOT） | `game.html:8511` |
| 个人模式 | 自由混战，玩家与 5 个 BOT 互为对手；玩家为 0 号 | `game.html:8481`（board 排序列） |
| 团队模式 | 2 个阵营：玩家与队友为**青队**（team 0），敌方 5 人为**赤队**（team 1）；阵营互相对战，友军不受伤 | `game.html:8446`（`enemies` 判定） |
| 美术 | 原创低模（WebGL 自绘角色与枪械），不引入外部素材 | — |

### 出生点（反馈项：不得每次固定）

| 模式 | 规则 | 位置 |
|---|---|---|
| 个人 | 每次开局与**每次复活**都重新抽：从 `SOLO_SPAWNS` 排除「本次自己的上次出生点」后按「与他人最近距离」降序排序；优先取「≥6 m 且不在他人 12 m 视线内（有遮挡）」的子集，否则取「≥2.4 m」子集，否则只取最远点；朝向随机 `yaw = rng()*360` | `game.html:7574-7588`、`game.html:8504-8508` |
| 个人随机流 | `spawnRng = mulberry32(seed ^ (soloMatch*0x85ebca6b))`，每次 `GAME.reset` 都换流；同一 seed 多次开局出生点仍不同 | `game.html:8503`、`game.html:8516-8517` |
| 团队 | 两队据点取自真实导航路点 `W15/W16/W17`（青）与 `W10/W11/W13`（赤），**两组之间由园墙/亭廊实体遮挡通视**（不靠朝向掩盖） | `game.html:7571-7573` |

## 3. 操作方式（鼠标、触控板及降级）

| 操作 | 说明 | 位置 |
|---|---|---|
| 视角 | 鼠标/触控板移动转视角；画布上左键按下即申请 **Pointer Lock**（右键亦可），锁定后使用 `movementX/movementY`，灵敏度 `SENS` | `game.html:9032-9052` |
| 射击 | 左键按住连发（`pointerdown` 开火、`pointerup` 停火）；仅 `PLAYING` 且 `pointerType === 'mouse'` 生效 | `game.html:9032-9036`、`game.html:8594-8597` |
| 移动/跳跃 | `W/A/S/D` 移动、`Space` 跳跃 | `game.html:8439` |
| 冲刺/蹲 | `ShiftLeft/ShiftRight` 冲刺；`KeyC`、`ControlLeft/ControlRight` 蹲 | `game.html:8440` |
| 换弹 | `R`（`KeyR`），见 §4 | `game.html:8587` |
| 暂停/继续 | `Escape` 在 `PLAYING`/`PAUSED` 间切换；`btn-resume` 继续 | `game.html:8588-8593` |
| 重开（**独立操作**） | 不用键盘：暂停面板 `btn-restart`、结算页 `btn-again` 触发 `GAME.reset()`；`btn-to-menu`/`btn-menu-result` 回主菜单重选模式。`R` 仅换弹，不再承担重开 | `game.html:225`、`game.html:238`、`game.html:9079-9082` |
| 音效开关 | 菜单 `btn-sound` 与暂停面板 `btn-pause-sound` 走 `SOUND.toggle()` | `game.html:213`、`game.html:227`、`game.html:9071` |
| 隐藏 HUD | `KeyH` 切换 `hud.classList.toggle('hide-all')` | `game.html:9011` |
| 预览态 | `MENU`/`VIEW` 下 `KeyV` 切换自动环绕，`Digit1/2/3` 切机位 | `game.html:9013-9014` |

**触控板操作**：触控板产生的指针事件与鼠标同源，走**同一套 `pointerdown/pointermove/pointerup` 链路**（`e.pointerType === 'mouse'`），点击/按住开火、按下即申请指针锁；`contextmenu` 被 `preventDefault`，右键不会弹出菜单。触控板轻触移动即转视角，无需拖动按键。

**降级路径（指针锁被拒绝或不可用时）**：
- `requestPointerLock()` 失败只清 pending 标志（`pointerlockerror`），不抛错、不退出对局；随后改为**绝对坐标差分**：`document.mousemove` 中按 `e.clientX - mousePoint[0]` 计算视角增量。
- 差分路径要求事件 `target` 为画布且处于 `PLAYING`，离开画布（`pointerleave`）即清空 `mousePoint`。
- 单次位移超过 **400 px** 视为异常跳变，不做视角累加（避免失焦/切窗后甩镜头）。
- 未锁定状态下需在画布上按住/点击才能开火；`pointerlockchange` 显示「锁丢失且 `lockHeld`」时 `releaseAllInput()` + `GAME.pause()`。
- 失焦（`blur`）、切页（`visibilitychange`）、`pointercancel` 一律 `releaseAllInput()` 并 `GAME.pause()`。

## 4. 弹药与换弹（主备弹）

| 项 | 规则 | 位置 |
|---|---|---|
| 弹匣/备弹 | 30 / 120（`WEAPON.magSize`、`reserveStart`）；HUD `#hud-ammo` 显示「弹匣 / 备弹」，换弹中显示「换弹中…」 | `game.html:7602`、`game.html:8694` |
| 换弹键 | `R`（`KeyR`）；开火间隔 0.10 s，换弹耗时 1.8 s | `game.html:7602`、`game.html:7605` |
| 换弹条件 | 已存活、未在换弹、`ammo < magSize` 且 `reserve > 0`；否则按键无效（不进入换弹） | `game.html:7737` |
| 补弹规则 | 只取 `min(need, reserve)`，备弹按需扣减（部分补弹不浪费备弹） | `game.html:7829-7830` |
| 空仓 | 弹匣 0 且备弹 0 时开火触发空仓（`dry`），不扣分、不出弹 | `game.html:7855` |
| 音效 | 换弹开始/完成/空仓分别触发 `reloadStart`/`reloaded`/`dry` 合成音 | `game.html:8467` |
| 个人模式复活 | 复活时 `PLAYER.reset(spawn)` 把弹匣补满并补足基础备弹 120 | `game.html:8537`、`game.html:7634` |
| 团队模式 | 每回合 `prepareRound()` 统一重置所有角色状态与弹药 | `game.html:8509-8511` |

## 5. 两套计时与结算

规则常量集中在 `game.html:8433`：`{solo:1800, team:300, points:50, wins:5, regulation:9}`。

### 5.1 个人模式（计分制）

| 项 | 规则 | 位置 |
|---|---|---|
| 计时 | 回合时长 **1800 s（30 分钟）** | `game.html:8433`、`game.html:8557` |
| 得分 | 击杀 1 人记 1 分 | `game.html:8477` |
| 胜利 | 任一参与者先到 **50 分** 立即结束判胜 | `game.html:8546`（玩家先到）、`game.html:8554`（BOT 先到） |
| 超时 | 1800 s 到 → `finish('TIMEOUT')`，按**得分降序**输出排行榜 | `game.html:8557`、`game.html:8486` |
| 排行榜 | `board()`：得分降序，**同分按稳定 `id` 升序**排展示顺序，**同分并列（rank 相等）** | `game.html:8481-8484` |
| 复活 | 被击倒后 3 s 复活，**保留已得分数**，并重新随机出生点 | `game.html:8535-8539` |
| 胜负判定 | 以排行榜首名得分是否等于玩家得分为准（同分并列时玩家视为胜） | `game.html:8489` |

### 5.2 团队模式（9 局 5 胜 + 加赛）

| 项 | 规则 | 位置 |
|---|---|---|
| 每回合计时 | **300 s（5 分钟）** | `game.html:8433`、`game.html:8561` |
| 回合胜 | 5 分钟内**歼灭敌方全队**即胜（`aliveTeams()` 只剩一侧） | `game.html:8559-8560` |
| 回合平 | 时间到双方均有存活 → `roundEnd(null)`，**双方均不计胜**；**同一模拟步内双方同时全灭**亦判平（`a === b` → `null`） | `game.html:8560-8561` |
| 系列胜负 | `S.wins[winner] === 5` → `finish('FIVE_WINS')` | `game.html:8496` |
| 加赛 | 9 局后仍未 5 胜：不结束，继续按**同样的 5 分钟/歼灭/判平规则**加赛，直到一方 5 胜；HUD 标签在第 10 局起显示「加赛 N」 | `game.html:8496-8497`、`game.html:8701` |
| 回合间隔 | 回合间 `roundBreak = 150` 步（2.5 s，DT=1/60），结束后 `S.round++` 并 `prepareRound()` | `game.html:8497`、`game.html:8525-8528` |
| 阵亡观战 | 玩家倒地后**不复活**；倒地动画 0.55 s 后镜头切到同阵营存活队友（无队友则任取一名存活 BOT）并显示「观战中」，全员倒下则回倒地镜头等待回合结束 | `game.html:8722`、`game.html:8938-8947` |
| 回合重置 | 每回合统一重置站位、血量、弹药与得分 | `game.html:8509-8511` |

### 5.3 界面状态机

`MENU` →（`btn-start`/`btn-team`）→ `PLAYING` ⇄ `PAUSED`（`Esc`/失焦/切页自动暂停）→ `WIN`/`LOSE` 结算页（`btn-again` 重开、`btn-menu-result` 回菜单）；另有 `VIEW` 预览机位。HUD 回合标签在个人模式显示得分/倒计时，在团队模式显示「回合 N ｜青 x : y 赤」。

### 5.4 声音与命中反馈（本版补齐，直接回应「没声音 / 没手感」）

| 项 | 行为 | 位置 |
|---|---|---|
| 环境音 | 白噪声经低通（2600 Hz）合成雨声底噪，`PLAYING`/`VIEW` 时抬升 | `game.html:8352-8367` |
| 枪声 | 玩家开火 `shot`（噪声带通 + 低频扫频），BOT 开火 `remote` 带**距离衰减、遮挡衰减（0.22/0.45）与左右声像** | `game.html:8459`、`game.html:8551`、`game.html:8401-8410` |
| 换弹/空仓 | `reloadStart`、`reloaded`、`dry` 三段合成音 | `game.html:8467` |
| 命中反馈音 | 命中 `hit`（690 Hz）、爆头 `head`（1260 Hz）、击杀 `kill`（880→620 Hz）区分音高 | `game.html:8462` |
| 受击 | 玩家被击中 `hurt`（115→60 Hz）并触发 HUD 红晕/受击弧 | `game.html:8476`、`game.html:8851` |
| 命中标记 | `#hud-hitmarker` 四向短线，击杀/爆头换色加粗（`kill`/`head` 类） | `game.html:41-48`、`game.html:8714-8717` |
| 枪口闪光与后坐 | 第一人称枪口闪光网格（`kick > 0.5` 时绘制）+ 枪身位移/抬枪矩阵；BOT 模型同样有开火闪光 | `game.html:8340`、`game.html:8331-8334`、`game.html:8322` |
| 音频解锁 | 首次点击菜单/暂停按钮时 `SOUND.unlock()`（浏览器自动播放策略要求）；无 `AudioContext` 时静默跳过，不报错 | `game.html:9066-9068`、`game.html:8359-8361` |
| 静音 | `btn-sound` / `btn-pause-sound` → `SOUND.toggle()`，`master` 增益降至 0 | `game.html:9071` |

> 说明：以上为代码行为口径；**主观听感与射击手感仍需人工体验确认**（见 §7）。

## 6. 真实浏览器验收入口

```bash
cd /Users/zhenglong/Downloads/html-cs
node tools/verify_cdp.mjs --report docs/evidence/local-match-all.json
# 单组：node tools/verify_cdp.mjs --suite results --report docs/evidence/local-match-results.json
```

| 入口要素 | 值 |
|---|---|
| 运行环境 | Node 22+（使用原生 `fetch` 与 `WebSocket`） |
| 浏览器 | 真实 Chromium；`CHROME_BIN` 可指定可执行文件，否则按常见安装路径自动查找（`tools/verify_cdp.mjs:57-64`） |
| 验收方式 | CDP 驱动真实页面：抓 WebGL 画面、注入真实指针/键盘事件、读 `#hud-*` 文本与 `window.__gameState()`，**判分基于实际命中与比赛结果** |
| 分组 | `--suite` 组名 → 检查项：`combat→A1`、`input→A2`、`weapon→A3`、`models→A4`、`results→A5`、`e2e→A6`（`tools/verify_cdp.mjs:15-16`） |
| 报告 | `--report <path>`（默认 `docs/evidence/local-match-<suite\|all>.json`，`tools/verify_cdp.mjs:17`），同目录落盘 `local-match-*.png` 截图 |
| 未通过项 | `report.unverified` 列出未 PASS 的检查项（`tools/verify_cdp.mjs:20`/`428`）；`report.browserErrors` 记录浏览器侧错误 |
| 总时限 | 全局 210 s 超时即中止并落盘已得结果（`tools/verify_cdp.mjs:25`） |
| 组内断言要点 | A1 出生点变化与跨队视线、A2 指针锁与降级视角、A3 弹药/换弹与音频信号、A4 各动作裁剪网格、A5 50 分/1800 s/9 平局后 5 胜、A6 双模式与地图碰撞；分组由 `--group` 指定 |

**本版结果怎么看**：
- 判定本版是否通过，**必须按上面命令重新运行**，并以本次生成的报告为准；本文复述的历史结论不构成通过依据。
- 上一轮 T3 记录（`docs/evidence/t3-verify/verify-all.json`，A2 FAIL）属于**旧版脚本+旧版页面**的历史快照：其报告 detail 缺少出生点与音频字段，不能代表当前版本，见 §8。
- 同仓报告 `docs/evidence/local-match-all.json` 为当前脚本版本产物（detail 含 `soloStarts`/`teamSpawnPairs`/`audioRms`）；如需独立判定，请实跑复核，本文不代其背书。

## 7. 未取得的证据（不预填）

| 项目 | 状态 | 说明 |
|---|---|---|
| 实体笔记本触控板实机操作 | **未验证** | 仅有 CDP 合成指针事件的链路验证（A2），不等于实机手感 |
| 截图人工目视抽查 | **未验证** | 自动断言只校验部件/姿态矩阵与像素非空 |
| 主观听感（雨声/枪声层次、音量平衡） | **未验证** | 仅有频谱/增益信号层面的自动检查 |
| 射击手感、灵敏度是否合适 | **未验证** | 需用户实操反馈 |
| 真实帧率/温度/延迟 | **未验证** | 未做性能计量 |
| `--suite` 单组逐个复跑 | **未验证** | 本轮只跑全量 |

取得证据后应在本节补设备型号、系统版本、操作步骤与截图/日志路径。

## 8. 口径声明：历史不等于本版通过

1. **旧入口作废**：目录中**不存在** `雨夜听雨园-CS.html`；早期运行说明与旧脚本指向它的路径、命令和结论一律无效。
2. **旧脚本口径无效**：旧说明写「4 BOT」，本版**默认 5 BOT**（§2）；`game/23_rounds.js:200` 的 `BOTS.reset(S.rng, 4)` 属**旁路分拆副本**，页面不加载，不能作为本版行为依据。
3. **历史结果不代表本版**：`docs/` 下的 progress 增量文档、`docs/evidence/t3-verify/` 等只记录当时运行（含已修复问题的旧快照）；判定本版是否通过，必须重跑 §6 入口。
4. **不得预填证据**：任何未实际执行或未取得证据的检查（硬件触控板、目视抽查、主观听感、帧率）必须标「未验证」。
5. **只看当前运行源**：修改 `game/` 副本或 `雨夜听雨园.html` 蓝本不影响本版验收，也不能替代 `game.html` 的验收。

## 9. 范围边界与限制

- 不引入联网对战、触屏手势、多武器切换（本版范围外）。
- 无 BOT 数量配置界面（默认 5，固定）。
- 音效为程序化合成，不使用外部音频素材；浏览器未交互前不会出声（自动播放策略）。

## 10. 源码锚点对照表（供复核）

| 文档结论 | 源码位置 |
|---|---|
| 菜单「1 人与 5 个 BOT」 | `game.html:197` |
| 模式按钮 → `GAME.reset(undefined,{mode})` | `game.html:9066-9067`、`game.html:8515` |
| `BOTS.reset(positions.slice(1), S.mode)` | `game.html:8511` |
| 个人出生点随机流（每次 reset 换流） | `game.html:8503`、`game.html:8516-8517` |
| `soloSpawn` 选点与随机朝向 | `game.html:7575-7588` |
| 团队据点与实体遮挡 | `game.html:7571-7573` |
| 规则常量 1800/300/50/5/9 | `game.html:8433` |
| 排行榜同分并列 + 稳定 ID | `game.html:8481-8484` |
| 50 分结束 / 1800 s 超时 | `game.html:8546`、`game.html:8554`、`game.html:8557` |
| 歼灭/双活判平/同步双亡判平 | `game.html:8559-8561` |
| 5 胜结束、否则 2.5 s 后下一局 | `game.html:8496-8497`、`game.html:8525-8528` |
| 加赛标签 | `game.html:8701` |
| 玩家倒地观战 | `game.html:8722`、`game.html:8940-8947` |
| 主备弹 30/120、换弹 1.8 s | `game.html:7602`、`game.html:7605` |
| `KeyR` 仅换弹 | `game.html:8587` |
| 重开按钮（暂停/结算） | `game.html:225`、`game.html:238`、`game.html:9083-9090` |
| 指针锁与降级（400 px 阈值） | `game.html:9033-9052` |
| 失焦/切页暂停 | `game.html:9026-9030`、`game.html:9039-9041` |
| 音效模块与静音 | `game.html:8352-8425`、`game.html:9071` |
| 命中标记/枪口闪光/后坐 | `game.html:41-48`、`game.html:8714-8717`、`game.html:8340` |
| 验收脚本入口与分组 | `tools/verify_cdp.mjs:15-25` |
