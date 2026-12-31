# 雨夜听雨园 · CS 游戏规格 —— A1 正文验收摘录（逐字）

- 来源：`docs/雨夜听雨园-CS-游戏规格.md`（v1.6，1133 行 / 130451 字节，sha256 `df88502523cb039796ac29e756e095caa9c82bd0267196c496b369c5cdac8a34`）
- 本文档 = **主规格正文的逐字切片**（由 `docs/evidence/spec_extract.mjs` 按标题自动切出），**不是改写、不是摘要**；标签行 `<!-- 摘自 … -->` 是机器生成的出处标注。
- 用途：A1 复核的**可读正文**——A1 要求核对的「玩家操作 / BOT 行为 / 攻击命中 / 胜负·淘汰 / 重开 / 最小可玩范围 / 不做范围 / 验收判据」全部原文在此，无需再解包 127 KB / 1133 行的主规格。
- 原文一致性：`node docs/evidence/spec_extract_check.mjs` 会把本文件正文与主规格重新切片逐字比对（改一个字即 FAIL），并核对 A-01…A-11 判据齐备。
- 冲突处理：以主规格为准；本摘录随主规格重新生成（`node docs/evidence/spec_extract.mjs`）。
- 完整章节索引与蓝本核对证据：`docs/验收证据-地图蓝本核对.md`。

**本摘录覆盖的核对点 → 章节**

| A1 核对点 | 本摘录里的章节 |
|---|---|
| 玩家操作（移动 / 视角 / 跳跃 / 冲刺 / 碰撞 / 地面高度） | §5.2 键位与鼠标、§5.3 玩家控制器 |
| 攻击 / 命中（弹匣、射速、伤害、扩散、后坐、自动换弹、hitscan、遮挡、7 类反馈） | §5.4 武器与射击、§5.5 命中判定与反馈 |
| BOT 行为（4 个 · HP 60 · 视野/听觉 · 反应 · 3 连发 · 命中率 · 状态机 · 路点 · 交火走位） | §5.6 BOT 规格 |
| 胜负 / 淘汰（WIN=4 BOT 全 DEAD；LOSE=hp≤0 或 120 s 超时；均不复活） | §5.7 回合规则 / 胜负 / 淘汰 / 重开 |
| 重开（唯一口径：`R` 任意游戏态；结算面板「再来一局」/ `Enter` 同动作；`reset()` 等价） | §5.2、§5.7、§5.11.3 |
| 最小可玩范围 / 不做范围 | §7.1 功能需求（R1–R11 全 P0）、§2.5 范围边界（含「不做（明确 Out of Scope）」表） |
| HUD 与可断言的元素 id | §5.10 HUD 与文案 |
| 自动化验收判据（A-01…A-11） | §7.4 验收标准（Given / When / Then） |
| 接口与判等口径（`__game` / `reset` / `snapshot` / `stats`） | §5.11.1、§5.11.3、§5.11.4 |
| `stats` 11 个计数器口径（`botShots` / `botHits` / `kills` …） | §5.11.4 口径表 |
| `step()` 返回前同步 HUD DOM（manual 模式下 DOM 断言的确定性） | §5.11.5、§5.10 |
| 状态机（LOADING→MENU→PLAYING⇄PAUSED→WIN/LOSE→重开） | §5.1 模式与状态机 |

---

<!-- ===== 以下为逐字摘录，勿手改 ===== -->

<!-- 摘自 §2.4 · 主规格 L113–L121 · 逐字未改 -->
### 2.4 用户目标 / 成功指标
| 类型 | 指标 | 判据（可观测） |
|---|---|---|
| 用户目标 | 我能控制角色在场景里跑动 | 按住 `W` 2 秒，位移 ≥ 7 m（A-02①） |
| 用户目标 | 我的子弹能打中并打死 BOT | 对 BOT 射击 3 发躯干，BOT `hp` 60→0，`state==='DEAD'`，`kills+1`（A-05） |
| 用户目标 | BOT 会打我、会让我掉血 | 站在十字路口 `(0,4.5)` 不动，45 s 内 `player.hp` 必然下降（A-06） |
| 用户目标 | 我能赢也能输，并能重开 | 全灭 4 个 BOT → `phase==='WIN'`（A-07）；`hp<=0` → `phase==='LOSE'`（A-08）；按 `R`（或结算面板「再来一局」/`Enter`，同一个动作）→ 完全复位且 `round` +1（A-08） |
| 业务目标 | 可重复 | 同 seed + 同输入序列，两次运行 `JSON.stringify(__game.snapshot())` 逐字符一致（A-09；`snapshot()` 不含 `session`/`round`/`logHead`，口径见 §5.11.D） |
| 质量 | 无回归 | 蓝本文件字节不变；`__errors===[]`；`gl.getError()===0`（A-01/A-10） |

<!-- 摘自 §2.5 · 主规格 L123–L139 · 逐字未改 -->
### 2.5 范围边界
**做（MVP）**：单机、第一人称、单武器、玩家 vs 4 个 BOT、一回合制（清场/阵亡/超时）、胜负面板、一键重开、切回观赏模式、`__game` 调试接口。

**不做（明确 Out of Scope）**：
| 不做 | 原因 |
|---|---|
| 联机/多人/服务端/账号/云存档 | 任务限定"单机本地运行" |
| C4 拆包、包点、购买菜单、经济、武器切换、投掷物、近战刀 | 与"最小可玩闭环"无关，成本高 |
| BOT 互相战斗 / BOT 阵营 | 只需"打 BOT" |
| 修改或覆盖 `雨夜听雨园.html`（含其视觉、灯光、建筑、材质） | 蓝本是蓝本，必须保留原文件可回退 |
| 引入 Three.js / Babylon / 物理库 / 任何 CDN 资源 | 批准假设：原生优先、零依赖 |
| 外部音频/图片素材文件 | 单文件可玩；音效仅用 WebAudio 合成（P1） |
| 移动端触屏适配、手柄支持 | 桌面浏览器优先；P2 |
| 存档持久化（最高分、设置落盘） | P2 |
| 改动移轴 DoF 以外的后处理参数 | 保持蓝本视觉签名的唯一必要偏差是 FPS 模式关闭移轴虚化（见 §6.4） |

---

<!-- 摘自 §5.1 · 主规格 L283–L309 · 逐字未改 -->
### 5.1 模式与状态机
```mermaid
stateDiagram-v2
  [*] --> LOADING: 打开页面
  LOADING --> MENU: 场景构建完成(__app.ready)
  LOADING --> ERROR: 无 WebGL2 / 构建失败
  MENU --> VIEW: 点「观赏模式」(复用原机位/DoF)
  VIEW --> MENU: 点「开始对战」/ Esc
  MENU --> PLAYING: 点「开始对战」(请求指针锁定)
  PLAYING --> PAUSED: Esc / 失焦 / 指针解锁
  PAUSED --> PLAYING: 点「继续」
  PAUSED --> MENU: 点「返回菜单」
  PAUSED --> PLAYING: 点「重新开始」→ 复位后进入
  PLAYING --> WIN: 全部 BOT 被淘汰
  PLAYING --> LOSE: 玩家 hp<=0 或 计时到 0
  PLAYING --> PLAYING: R（重开本回合，= reset()）
  PAUSED --> PLAYING: R（重开本回合，= reset()）
  WIN --> PLAYING: R / 结算面板「再来一局」/ Enter（同一个动作，= reset()）
  LOSE --> PLAYING: R / 结算面板「再来一局」/ Enter（同一个动作，= reset()）
  WIN --> MENU: 「返回菜单」
  LOSE --> MENU: 「返回菜单」
```
规则：
- **重开只有一个动作 `reset()`**：`R` 在 PLAYING/PAUSED/WIN/LOSE 四态均可触发；`Enter` 与「再来一局」按钮只在 WIN/LOSE 结算面板上触发同一动作（§5.2 键位唯一口径）。
- 只有 `PLAYING` 时游戏时钟/输入生效；`PAUSED` 时冻结模拟（`simTime` 仍可走雨，但 BOT/玩家位置、计时、射击冻结）。
- `VIEW`（观赏）复用原 `__app.setView(0/1/2)`、原键位与原 DoF；此时 HUD 隐藏。
- 进 `PLAYING` 必须 `requestPointerLock()`；锁定失败（用户拒绝/无头浏览器）不得卡死——允许"未锁定也能继续"，改为 `Esc` 显示/隐藏暂停菜单，并提示"点击画面锁定鼠标"。

<!-- 摘自 §5.2 · 主规格 L311–L328 · 逐字未改 -->
### 5.2 键位与鼠标（设计值）
| 输入 | 战斗模式 | 观赏模式（原样） | 冲突处理 |
|---|---|---|---|
| `W A S D` | 前/左/后/右 | — | — |
| 鼠标移动 | 视角（yaw/pitch），灵敏度 0.0025 rad/px × `sens`（默认 1.0，范围 0.3–2.0） | 拖拽旋转 | 指针锁定时接管 |
| 鼠标左键（按住） | 开火（全自动） | — | 未锁定时首次点击仅用于锁定指针，不消耗子弹（防止误射） |
| `Shift` | 冲刺 6.0 m/s（比走路更响，见 §5.6 听觉） | — | — |
| `C` 或 `Ctrl` | 蹲下（视高 1.62→1.05，速度 ×0.55，扩散 ×0.7）【P1】 | — | — |
| `空格` | 跳跃（P0）；**绑定运动键，不触发自动环绕** | 切换自动环绕 | 两模式互斥绑定 |
| `R` | **重开本回合**（PLAYING / PAUSED / WIN / LOSE 全部有效，等价 `__game.reset()`） | 复位当前机位 | 战斗模式重绑 |
| `Esc` | 暂停/释放指针 | 不变 | — |
| `1/2/3` | 无（保留未用） | 切机位 | 战斗模式禁用 |
| `H` | 隐藏/显示 HUD | 隐藏 UI | 共用 |
| `Enter` | 仅在 WIN/LOSE 结算面板：等价「再来一局」按钮（= `R` = `reset()`） | — | 与 `R` 同一个动作，不存在第二套重开逻辑 |
| 换弹键 | **无**：弹匣打空自动换弹（1.8 s）；P1 才加 `Q` 手动换弹，P0 不得为换弹占用 `R` | — | `R` 只做重开 |
| 滚轮 | 无（单武器） | 缩放 | 战斗模式禁用缩放 |

> **键位唯一口径（全文、证据报告、验收脚本一律以此为准）**：重开 = `R`（任意游戏态）；`Enter` 只在 WIN/LOSE 结算面板上触发「再来一局」按钮，与 `R` 是同一个动作；**换弹没有按键**（弹匣空自动换 1.8 s）；`Q` 是 P1 的手动换弹，P0 不实现、也不得被任何验收断言引用。观赏模式保留蓝本原键位（`1/2/3/空格/H/R`），战斗模式互斥绑定。

<!-- 摘自 §5.3 · 主规格 L330–L349 · 逐字未改 -->
### 5.3 玩家控制器（设计值）
| 参数 | 值 | 说明 |
|---|---|---|
| 碰撞半径 | 0.32 m | 圆 vs AABB/多边形 滑动解算（分离轴，最多 3 次迭代） |
| 站立视高 | 1.62 m | `camCur.pos.y = groundY + eye` |
| 行走 / 冲刺 | 4.0 / 6.0 m/s | 加到速度向量，加速度 40 m/s²，摩擦 10 /s（松键急停） |
| 侧移/后退系数 | 0.85 / 0.8 | — |
| 空中控制 | 0.6 | — |
| 重力 / 跳跃初速 | 18 m/s² / 5.2 m/s | 静跳高度 ≈ 0.75 m（跳不过 1.0 m 栏杆、1.44 m 车顶） |
| 台阶容差 | 0.30 m | 上 0.12 路缘 / 0.22 园地与 0.13 店内地坪无需跳跃 |
| 垂直 FOV | 65°（16:9 水平≈99°），冲刺 +3° 平滑 | 写 `camCur.fov = 65π/180` |
| 俯仰限制 | ±85° | yaw 无限制 |
| 落地判定 | 贴地：`y <= groundY + ε` 时吸附地面 | 允许下桥/下台阶平滑落 |

**地面高度函数 `groundY(x,z)`（设计实现，必须在 `02_arena.js` 单一实现，玩家/BOT/射击共用）**：
1. 若在拱桥走廊（x∈[-8.67,-6.33] 且 z∈[-9.15,-3.35]）→ `0.22 + 1.12·sin(π·t)^0.88`，`t = (-3.35 - z)/5.8`（优先于园区）。
2. 否则若在园区（x∈[-20.5,-3.5] 且 z∈[-20.5,-0.5]）→ 0.22。
3. 否则若在便利店轮廓内 → 0.13。
4. 否则若在道路（z∈[1.5,7.5] 或 x∈[-2,4]且z∈[-20.5,1.5]）→ 0.0。
5. 否则 → 0.12。

<!-- 摘自 §5.4 · 主规格 L351–L364 · 逐字未改 -->
### 5.4 武器与射击（设计值，P0 一把武器「雨燕 SMG」）
| 参数 | 值 |
|---|---|
| 弹匣 / 备弹 | 30 / 120（备弹打空后只能重开回合，保底不卡死） |
| 射速 | 600 RPM（0.10 s/发，按住连发） |
| 伤害 | 躯干/四肢 22，头部 34（头部判定：命中点高于该 BOT 站立地面 +1.55 m） |
| 距离衰减 | >14 m 起线性衰减，到 28 m 降到 ×0.7 |
| 扩散（锥半角） | 静止 1.2°，移动 2.2°，跳跃 4.0°，蹲 0.8°；每发 +0.35°（上限 4.5°）；停火 0.30 s 后以 8°/s 回收 |
| 后坐力 | 每发 pitch +0.55°（上限 +6°）、水平 ±0.35°（随机种子化）；停火 0.25 s 后 8°/s 回正 |
| 换弹 | **仅自动换弹**：弹匣打到 0 立刻进入换弹（1.8 s，期间不能射击、不能开火，`reloading=true`；`#hud-ammo` 显示「换弹中…」），换完 `ammo=30, reserve−=30`；备弹打空后不再换弹（只能按 `R` 重开回合）。**P0 没有手动换弹键**（`R` 是重开，不得复用为换弹）；`Q` 手动换弹列为 P1（§7.1 R15） |
| 最大射程 | 80 m（超过的小地图不会出现，等效无限） |
| 有效命中 | Hitscan：从 `eyePos` 沿前向加扩散偏移发射 1 条射线，取最近命中 |

> 说明：本表是"可玩而非竞技平衡"的基线。**验收不校验手感数值**，只校验"能打死（3 发躯干/2 发头）、能换弹、不能穿透墙"。

<!-- 摘自 §5.5 · 主规格 L366–L382 · 逐字未改 -->
### 5.5 命中判定与反馈
**判定顺序**（单条射线，参数 `t ∈ [0, 80]`）：
1. 与所有世界碰撞体（§5.9）求交 → 最近命中距离 `tWorld`（命中即被遮挡）。
2. 与所有存活 BOT 的"竖直胶囊"（半径 0.34，脚底→头顶 1.78）求交 → 取最近且 `t < tWorld` 的 BOT。
3. 命中 BOT → 计算命中高度判头/躯干 → 扣血 → 若 `hp<=0` 则转 `DEAD`。
4. 命中世界 → 只产生火花/无伤；不再穿透。

**必须有、且肉眼可辨的反馈**（P0，验收可见）：
| 反馈 | 表现 | 实现建议 |
|---|---|---|
| 枪口闪光 | 开火同帧屏幕右下枪械处 60 ms 亮斑 + 1 个瞬时点光（加入 `lights` 会被 36 灯上限挤掉→改用 2D overlay） | 2D overlay（CSS/canvas2d） |
| 曳光 | 从枪口到命中点 1 条亮线，寿命 60 ms | 2D 投影线段或 `progChar` 动态 batch |
| 命中标记 | 准星十字变红 + 4 个小斜线，持续 120 ms（击杀时变红并延长到 320 ms） | CSS |
| BOT 受击 | 受击帧全身亮度闪白 100 ms + 后退 0.08 m + 头顶血条出现 | mesh tint/fresnel |
| 击杀 | BOT 0.4 s 内倾倒（绕自身 X 轴 90°）+ 2 s 后下沉消失 + HUD 击杀数 +1 + 击杀提示条 3 s | mesh 变换 |
| 玩家受伤 | 屏幕四周红色晕影 250 ms + 指向受击方向的红弧 + HP 条掉格与数字跳动 | CSS |
| 玩家死亡 | 相机 0.5 s 内降到 0.35 m 并倾斜 22°，输入禁用，弹结算面板 | camCur 插值 |

<!-- 摘自 §5.6 · 主规格 L384–L428 · 逐字未改 -->
### 5.6 BOT 规格（设计值：4 个，普通难度）
| 属性 | 值 |
|---|---|
| 数量 | 4（可配 2–6） |
| HP | 60 |
| 胶囊半径 / 身高 / 眼高 | 0.34 / 1.78 / 1.58 |
| 速度 | 巡逻 2.2、追击 3.2、交火横移 2.0 m/s |
| 转身速率 | 360°/s（不会瞬间转枪） |
| 视野 | 水平 120°、视距 28 m、需 LOS（对 §5.9 碰撞体射线检测，遮挡即不可见） |
| 听觉 | 玩家开火：22 m 内触发；玩家冲刺（速度 >5）：8 m；跳跃落地：6 m。触发后目标位置带 ±2.5 m 种子化抖动（不精确知道玩家位置） |
| 反应时间 | 0.45 s（0.35–0.65 随机）——从"看到"到"第一发" |
| 开火 | 在交火态且 LOS 且距离 ≤20 m 且朝向夹角 ≤20° 时：3 连发（间隔 0.12 s），冷却 1.05–1.55 s |
| 命中率 | 每发 `p = clamp(0.42 − 0.011·dist, 0.10, 0.42)`；玩家在移动（>2 m/s）×0.8；每发伤害 11（爆头 16） |
| 不会发生 | BOT 之间互伤、BOT 射击穿墙、BOT 开局 1.2 s 内开火 |
| 难度档（P1） | 轻松：反应 ×1.4、命中率 ×0.7、HP 50；困难：反应 ×0.6、命中率 ×1.25、连发 5 发、BOT 数 5 |

**BOT 状态机**
```mermaid
stateDiagram-v2
  [*] --> IDLE: 回合开始(1.2s 保护)
  IDLE --> PATROL: 保护结束
  PATROL --> ALERT: 看见玩家 / 听到枪声
  ALERT --> CHASE: 0.25s 确认后
  CHASE --> ENGAGE: 有 LOS 且 dist<=20m
  ENGAGE --> CHASE: 丢失 LOS 或 dist>20m
  CHASE --> SEARCH: 到达最后已知位置且未见玩家
  SEARCH --> PATROL: 4s 未发现
  ENGAGE --> PATROL: 玩家死亡/不可达且超时 8s
  PATROL --> CHASE: 再次听见/看见
  ENGAGE --> DEAD: hp<=0
  CHASE --> DEAD: hp<=0
  PATROL --> DEAD: hp<=0
  ALERT --> DEAD: hp<=0
  SEARCH --> DEAD: hp<=0
  IDLE --> DEAD: hp<=0
  DEAD --> [*]: 2s 后沉降消失
```
- **移动**：路点图（§5.8）上 BFS 最短路（节点少，无需 A*）；每 0.35 s 重算；当前边被占（其他 BOT 在同段且距离 <0.9 m）则原地等 0.4 s 后随机选邻接点（避免挤成一串）。
- **交火走位**：在距玩家 8–16 m 区间内做左右横移（0.8 s 换向，种子随机），不走出 LOS；血量 <25 时 60% 概率退到最近"掩体路点"（距玩家 LOS 被挡的路点）。
- **禁止**：BOT 不开穿视线的枪；不穿越被判定为实心的碰撞体；不走出 `groundY` 定义的可通行范围。

**可观察性与公平性要求（验收必查）**：
1. 20 m 内能看清 BOT：BOT 头部/胸甲带**红色自发光条**（`emi` 强度 1.6），受击闪白；站立不动 2 秒内 4 个 BOT 中至少 1 个能进入玩家视野（路点巡逻天然做到）。
2. BOT 开火前有 0.45 s 的"抬枪"可读动作（枪臂上抬/身体转向）。
3. 玩家受伤来源可判：受击弧 + HP 数字。

<!-- 摘自 §5.7 · 主规格 L430–L440 · 逐字未改 -->
### 5.7 回合规则 / 胜负 / 淘汰 / 重开
| 项 | 规则 |
|---|---|
| 回合时长 | 120 s |
| 胜利 | 4 个 BOT 全部 `DEAD`（`phase='WIN'`），面板显示用时与剩余 HP |
| 失败 | 玩家 `hp<=0`（`LOSE`）或计时到 0（`LOSE`，面板文案「回合失败 · 超时」） |
| 淘汰 | 玩家与 BOT 均**不复活**（一回合一次机会）；BOT 死亡后不可再被命中，不阻挡移动与视线（尸体是纯视觉） |
| 累计 | 会话内 `session.{roundsPlayed,roundsWon,roundsLost}` 累加，仅存在内存（`__game.getState().session`）；`round === session.roundsPlayed`。`__game.stats` 是**本回合**口径，`reset()` 时清零（见 §5.11.3） |
| 重开（唯一口径） | **重开键 = `R`**，在 `PLAYING`/`PAUSED`/`WIN`/`LOSE` 均有效；WIN/LOSE 结算面板上的「再来一局」按钮（`#btn-again`）与 `Enter` 触发同一动作；`__game.reset(seed?,opts?)` 等价。效果：完全复位——玩家位置朝向 HP 弹药、BOT 位置/HP/状态/frozen 标记、计时、扩散/后坐、回合结果、RNG 回到 `roundSeed`；`session.roundsPlayed+1`、`round` 同步 +1、`stats` 清零；`phase='PLAYING'`（自动请求指针锁定）。**判等用 `snapshot()`，不是 `getState()`**（后者含递增的 `session/round/logHead`） |
| 新种子 | 每局开始自动换 `roundSeed = baseSeed + session.roundsPlayed`（`reset(seed)` 显式给 seed 时以给定值为准）；`__game.setSeed(n)` 改 `baseSeed`；`?seed=123` 可用于复现（启动时写入 `baseSeed`，`roundsPlayed=1` → `roundSeed=124`；要精确复现某局用 `reset(777)`） |
| 暂停 | `Esc` → `PAUSED`，面板「继续 / 重新开始 / 返回菜单 / 观赏模式」 |

<!-- 摘自 §5.10 · 主规格 L536–L557 · 逐字未改 -->
### 5.10 HUD 与文案（元素 id 固定，供自动化断言）
| 元素 id | 内容 | 位置/样式 |
|---|---|---|
| `#hud` | 战斗 HUD 容器（`VIEW`/`MENU` 隐藏） | `position:fixed; inset:0; pointer-events:none; z-index:20` |
| `#hud-hp` | `HP 100` + 条 | 左下；≤30 变红 |
| `#hud-ammo` | `30 / 120` | 右下；换弹时显示「换弹中…」 |
| `#hud-bots` | `剩余 BOT 4` | 右上 |
| `#hud-timer` | `01:59` | 顶部居中 |
| `#hud-round` | `回合 1 · 胜 0 / 负 0` | 右上（`hud-bots` 下方） |
| `#hud-crosshair` | 4 段十字 + 中心点，随扩散开合 | 屏幕中心；命中加 `hit` 类 |
| `#hud-damage` | 受伤红晕 + 方向弧 | 全屏叠层 |
| `#hud-killfeed` | `击杀 BOT-2 (躯干)` 3 条滚动 | 右上 |
| `#hud-hint` | `WASD 移动 · 鼠标瞄准 · 左键射击 · Shift 冲刺 · 空格 跳跃 · R 重开 · Esc 暂停` | 开局显示 6 s，`H` 可关 |
| `#screen-menu` | 开始菜单：标题 + 「开始对战」(`#btn-start`) + 「观赏模式」(`#btn-view`) + 3 行键位 | 全屏居中卡片，沿用蓝本金/墨配色变量（`--gold` 等） |
| `#screen-pause` | 「继续」`#btn-resume` / 「重新开始」`#btn-restart` / 「返回菜单」`#btn-menu` | 同上 |
| `#screen-result` | 标题 `回合胜利`/`回合失败`/`回合失败 · 超时`、副标题（用时/剩余 HP/击杀）、按钮「再来一局」`#btn-again`、「返回菜单」`#btn-menu2` | 同上 |
| `#screen-error` | WebGL2 不可用/初始化失败提示 + 建议浏览器 | 全屏 |
| `#overlay-gun` | 第一人称枪械剪影 + 枪口闪光 + 换弹动画 | 2D canvas 或 CSS，`pointer-events:none` |

**视觉要求**：HUD 沿用蓝本的 `--gold:#e8c78a` / `--ink: rgba(10,14,22,.62)` / `--text:#ece6da` 配色与圆角卡片风格，不引入新字体（用系统字体栈）。

**显隐表达（v1.5 写死，供 `isVisible()` 断言）**：`#screen-menu` / `#screen-pause` / `#screen-result` / `#screen-error` / `#hud` 的显示与隐藏必须通过 **`display:none`、`hidden` 属性 或 `visibility:hidden`** 三者之一表达，**不得只靠 `opacity:0` 或 `pointer-events:none` 假装隐藏**（否则验收脚本 `isVisible(id)` 判为「仍可见」）。**按钮响应 `click`**：`#btn-start`、`#btn-view`、`#btn-resume`、`#btn-restart`、`#btn-menu`、`#btn-again`、`#btn-menu2` 必须监听 `click` 事件（`addEventListener('click')` 或 `onclick` 均可），不得只绑 `pointerdown`/`mousedown`。

<!-- 摘自 §5.11.1 · 主规格 L563–L595 · 逐字未改 -->
#### 5.11.1 接口总表
```js
window.__game = {
  ready: false,                       // 与 __app.ready 同时为 true 才算可测
  phase: 'MENU'|'VIEW'|'PLAYING'|'PAUSED'|'WIN'|'LOSE',   // 只读
  manual: true,                       // true 时主循环不自动 update（只渲染），模拟只由 step() 驱动
  // 生命周期
  start(),                            // = reset(undefined, {newSession:true})；从 MENU 开局
  pause(), resume(), backToMenu(), toView(),
  reset(seed?, opts?),                // 重开一回合 → PLAYING；语义见 5.11.3
  setSeed(n),                         // 设 baseSeed（n 取 uint32），影响后续 reset() 的 roundSeed
  setDifficulty(o),                   // P1：{reaction, accuracyMul, hp, botCount}
  // 确定性推进
  step(seconds),                      // 固定 1/60 子步推进，不渲染；返回 getState()；语义见 5.11.5
  // 输入注入（与真实键鼠走同一路径：同一个 input 对象、同一段移动/射击代码）
  input: { key(code, down), look(dxRad, dyRad), fire(down) },
  // 摆位 / 数值注入（验收专用；也要走同一套碰撞、状态机与死亡流程）
  teleport(x, z, yawDeg?),            // 玩家；语义见 5.11.2
  teleportBot(id, x, z, yawDeg?),     // 指定 BOT；语义见 5.11.2
  setPlayerHp(n),                     // 直接写玩家 HP（不记日志、不计 stats）；n<=0 走死亡流程
  damagePlayer(n),                    // 走真实受伤路径（记 player_damaged、计 stats.damageTaken）
  setBotHp(id, n),                    // 直接写 BOT HP（钳到 [1,60]；纯数值注入，不触发死亡/事件）
  setBotFrozen(id, flag),             // 冻结/解冻某个 BOT 的 AI（仍可被命中、扣血、死亡）
  // 观察
  getState(),                         // 全量状态（含 session/round/logHead）；字段见 5.11.4
  snapshot(),                         // 判等用子集（**不含** session/round/logHead）；见 5.11.4
  getLog(n),                          // 最近 n 条事件（默认 200，返回数组副本）
  arena: { debug(), groundY(x,z), blocked(x,z), lineBlocked(x0,z0,x1,z1) },
  // 量化断言用（本回合口径，reset() 清零）
  stats: { shots, hits, headshots, kills, damageDealt, damageTaken,
           botShots, botHits, reloads, frames, simSeconds },
};
```

<!-- 摘自 §5.11.3 · 主规格 L611–L623 · 逐字未改 -->
#### 5.11.3 `reset(seed?, opts?)` 的确定语义（A-08 与 A-09 能同时成立的关键）

`opts = { newSession?: boolean }`（默认 `false`）。执行顺序**严格如下**：

1. `opts.newSession === true` → `session = {roundsPlayed:0, roundsWon:0, roundsLost:0}`；否则保留 `session`（会话累计不因重开丢失）。
2. `session.roundsPlayed += 1`；`round = session.roundsPlayed`。
3. `roundSeed = (seed !== undefined) ? (seed >>> 0) : ((baseSeed + session.roundsPlayed) >>> 0)`；`rngSim = mulberry32(roundSeed)`（**唯一的模拟随机源**）。
4. 复位本回合模拟状态：玩家回 `SP0 (0,12)`、`yaw=180`、`pitch=0`、`hp=100`、`ammo=30`、`reserve=120`、`reloading=false`、扩散复位为静止基线 1.2°、后坐/速度/射击冷却/固定步余数清零，释放内部按住的移动及开火输入；4 个 BOT 回 §5.8 初始点、`hp=60`、`alive=true`、`state='IDLE'`、`frozen=false`、`lastKnownPlayer=null`、路径清空；`elapsed=0`；`result=null`；清空弹道/命中/受击/击杀提示叠层。
5. **`stats` 全部清零**（`stats` 是"本回合"口径；会话口径只在 `session` 里）。
6. `log` 追加 `round_start(seed, round)`（若从 `WIN/LOSE` 重开再追加 `restart(round, seed)`）。**`log` 只追加、不在 reset 时清空**（排障需要），所以 `logHead` 在两次 reset 之间必然不同 → 判等必须用 `snapshot()`。
7. `phase='PLAYING'`，隐藏 `#screen-result` / `#screen-pause`。

因此：`R`（任意游戏态）/「再来一局」按钮 / `Enter`（仅 WIN/LOSE 结算面板）/ `__game.reset()` 都是同一个"会话内重开（round+1、session 保留）"，但 `stats` 与 `snapshot()` 与上一回合**无关**——这就是 A-09「两次 `reset(777)` + 同一段输入脚本 → `snapshot()` 完全相同」成立的原因。

<!-- 摘自 §5.11.4 · 主规格 L625–L682 · 逐字未改 -->
#### 5.11.4 `getState()`（全量）与 `snapshot()`（判等子集）

`getState()`：
```json
{
  "phase": "PLAYING",
  "seed": 777,
  "round": 2,
  "elapsed": 12.34,
  "session": { "roundsPlayed": 2, "roundsWon": 0, "roundsLost": 1 },
  "player": { "alive": true, "x": 0, "y": 0.12, "z": 12, "yaw": 180, "pitch": 0,
              "hp": 100, "ammo": 30, "reserve": 120, "reloading": false, "grounded": true,
              "spreadDeg": 1.2, "recoilPitchDeg": 0, "vx": 0, "vz": 0 },
  "bots": [ { "id": 0, "alive": true, "frozen": false, "state": "PATROL",
              "x": 16.5, "y": 0, "z": 4.5, "hp": 60, "yaw": 90, "lastKnownPlayer": null } ],
  "result": null,
  "stats": { "shots": 0, "hits": 0, "headshots": 0, "kills": 0, "damageDealt": 0,
             "damageTaken": 0, "botShots": 0, "botHits": 0, "reloads": 0, "frames": 0, "simSeconds": 0 },
  "logHead": 42
}
```
- 所有字段必返回、类型固定（缺失即验收失败）；`getLog(0)` 返回全部保留事件的数组副本（不是最近 0 条）；`logHead = getLog(0).length` 即日志总条数（用于证明"事件真的发生了"）。
- **单位（v1.5 写死）**：`player.yaw` / `bots[i].yaw` / `teleport(...,yawDeg)` **为度**（`yaw` 180 = 面向 −Z，前向 `(sin yaw, cos yaw)`）；`player.pitch` **为弧度**（夹紧 ±1.4835 = ±85°）——见 §5.11.2「朝向与单位约定」。
- `player.spreadDeg`：当前扩散锥半角（度）；`player.recoilPitchDeg`：当前后坐抬升（度）；`vx/vz`：水平速度（m/s）。三者供 A-03/A-04 断言。

`snapshot()`（**判等子集，`JSON.stringify` 可直接比较**）：
```json
{
  "phase": "PLAYING", "seed": 777, "elapsed": 12.34,
  "player": { "alive": true, "x": 0, "y": 0.12, "z": 12, "yaw": 180, "pitch": 0,
              "hp": 100, "ammo": 30, "reserve": 120, "reloading": false, "grounded": true,
              "spreadDeg": 1.2, "recoilPitchDeg": 0 },
  "bots": [ { "id": 0, "alive": true, "frozen": false, "state": "PATROL",
              "x": 16.5, "y": 0, "z": 4.5, "hp": 60, "yaw": 90 } ],
  "result": null,
  "stats": { "...与 getState().stats 同字段同值..." }
}
```
**`snapshot()` 明确不包含**：`session`、`round`、`logHead`、`getLog()`、帧率/墙钟/任何渲染指标。这三项在两次 `reset(777)` 之间天然不同（会话计数递增、日志只追加），**不属于**「回合内模拟可复现性」的判据。

`result` 字段结构（`getState()` 与 `snapshot()` 同）：`null`（进行中）或 `{ outcome: 'WIN'|'LOSE', reason: 'CLEAR'|'KILLED'|'TIMEOUT', elapsed, hpLeft, kills }`（`CLEAR`=全灭 BOT，`KILLED`=玩家 hp≤0，`TIMEOUT`=120 s 到点）。`#screen-result` 标题映射：`WIN→「回合胜利」`、`LOSE+KILLED→「回合失败」`、`LOSE+TIMEOUT→「回合失败 · 超时」`。
`__game.stats` 与 `snapshot().stats` 同值；`stats.kills` 计"被玩家击杀的 BOT 数"；`stats.botShots/botHits` 计 BOT 开火数与命中数；`stats.frames/simSeconds` 为本次 reset 以来的模拟子步数与模拟秒数（由 `step` 推进，**不读墙钟**）。

**`stats` 11 个计数器的口径（v1.4 写死；A-04/A-05/A-06/A-08/A-09 断言依赖，歧义即判据失效）**

| 计数器 | 口径（逐条实现，不得自行解释） | 被谁断言 |
|---|---|---|
| `shots` | 玩家**实际打出的弹丸数**：`reloading===false` 且 `ammo>0` 的一次开火计 1（冷却/换弹期间的空扣不计） | A-04、A-05、A-08、A-09 |
| `hits` | 玩家射线**命中存活 BOT** 的发数：一发只计 1 次；命中世界/命中已 `DEAD` 的尸体不计 | A-05、A-09 |
| `headshots` | `hits` 中 `part==='head'` 的发数（打躯干的分支必须为 0） | A-05 |
| `kills` | 被玩家**击杀的 BOT 数**：某 BOT 由 `hp>0` 转 `DEAD` 的那一发 +1；`setBotHp()` / `setPlayerHp()` / `reset()` 都不加 | A-05、A-07、A-08、A-09 |
| `damageDealt` | 玩家对 BOT 的**实际扣血量**（BOT 剩 6 血时扣 22 只记 6，溢出不记） | 指标（§9.1） |
| `damageTaken` | 玩家经**受伤路径**实际扣掉的 HP 总量（`setPlayerHp()` 直接注入不记） | 指标（§9.1） |
| `botShots` | BOT **实际打出的发数**：3 连发中的每一发各 +1；被冻结/冷却中/无 LOS 未开火则不计 | A-06 |
| `botHits` | `botShots` 中**命中玩家的发数**：按 §5.6 命中率掷骰成功且射线未被世界遮挡才 +1（打偏/打墙/打掩体不计） | A-06 |
| `reloads` | **完成**的自动换弹次数：写 `reload_end` 日志的同一刻 +1；换弹中途被 `reset()` 打断不计 | A-04 |
| `frames` | 自本次 `reset()` 起的**模拟子步数**：`step()` 每推进一个 `dt = 1/60` 子步 +1 | 指标（§9.1） |
| `simSeconds` | 自本次 `reset()` 起的**模拟秒数** = `frames / 60`（不读墙钟、不含渲染） | 指标（§9.1） |

<!-- 摘自 §5.11.5 · 主规格 L684–L690 · 逐字未改 -->
#### 5.11.5 `step(seconds)` 的确定语义
- 以固定 `dt = 1/60` 累计推进（向下取整到整步，余数保留在下一次 `step`）；**不渲染、不读墙钟、不依赖 RAF、不改变 `manual`**。
- `phase` 不是 `PLAYING` 时：不推进模拟，直接 `return getState()`（用于 `PAUSED/WIN/LOSE` 状态查询）。
- 推进中若 `phase` 变为 `WIN` 或 `LOSE`：**立即结束本次 `step`**（不消耗剩余秒数），返回 `getState()`——A-06 采样中途玩家可能被击杀，脚本须按此语义处理（见 A-06）。
- `manual=false` 时主循环每帧调用同一个 `gameUpdate(dt)`（内部同样切 1/60 子步，单帧上限 3 子步），**禁止**存在"自动循环一份更新逻辑 + `step()` 另一份"的两套实现。
- `step` 返回 `getState()`；`step(0)` 仅做 1 次 0 秒的状态结算 + 返回当前状态（用于 A-06 取初值）。
- **DOM 同步（v1.4 写死；否则 DOM 断言在同一实现里会得到不同结论）**：`step()` 返回前必须调用与渲染帧**同一个** `syncHudDom(state)`，把状态刷到 DOM：`#hud-hp` 的数字 `=== Math.round(player.hp)`、`#hud-ammo`、`#hud-bots`（`剩余 BOT N`，`N = bots.filter(alive).length`）、`#hud-timer`、`#hud-round`，以及 `#screen-result` / `#screen-pause` 的可见性与标题。`manual===true` 时**不渲染**（无 RAF 刷新），所以 **HUD 刷新不得只挂在渲染帧上**；A-06 的 `#hud-hp`、A-07/A-08 的 `#screen-result` 与 `#hud-bots` 断言都以此条款为前提。

<!-- 摘自 §7.1 · 主规格 L795–L814 · 逐字未改 -->
### 7.1 功能需求与优先级
| ID | 需求 | 用户价值 | 优先级 | 验收判据（摘要） |
|---|---|---|---|---|
| R1 | 入口页外壳：loader → 开始菜单（开始对战/观赏模式/键位提示） | 3 次操作内开打 | P0 | 加载完成出现 `#btn-start`；点击后 `phase==='PLAYING'` 且 HUD 可见 |
| R2 | 场景管线复用与抽取（`game/*.js`） | 视觉不变、零重复代码 | P0 | 战斗页面 `__app.info()` 与蓝本一致（main 409,803 顶点、lights 46/36、atlas 52）且 `__errors===[]` |
| R3 | FPS 相机 + 玩家移动/跳跃/碰撞 | 能走 | P0 | A-02：W 2 秒位移 ≥7 m；撞墙不穿；能上人行道/园地/过桥 |
| R4 | 鼠标视角（指针锁定）+ 灵敏度 | 能瞄 | P0 | A-03：注入 `look(0.5,0)` 后 `yaw` 变化 `28.65° ± 0.6°` |
| R5 | 单武器射击：弹匣/射速/扩散/后坐/换弹 | 能打 | P0 | A-04：按住开火 1 秒 → `stats.shots===10±1`，`ammo` 递减，打空自动换弹 1.8 s |
| R6 | 命中判定（hitscan + 遮挡 + 头/躯干） | 打不穿墙 | P0 | A-05：隔墙射击不掉血；3 发躯干击杀 |
| R7 | BOT ×4：状态机 + 路点寻路 + LOS + 开火 + 伤害 | 有对手 | P0 | A-06：BOT 状态从 PATROL 迁移；**45 s 内玩家 hp 下降**（450×`step(0.1)`，与 §2.4 / A-06 同值）；`stats.botShots>0 && stats.botHits>0`；BOT 有位移（相对 §5.8 初始点 ≥6 m） |
| R8 | 回合与胜负（清场/阵亡/超时）+ 重开 | 有目标/能再来 | P0 | A-07/A-08 |
| R9 | HUD（HP/弹药/剩余/计时/回合/准星/命中/击杀/受击） | 可读反馈 | P0 | 各元素文本随 `getState()` 同步 |
| R10 | 观赏模式可切回 | 不毁原体验 | P0 | `toView()` 后 `camCur.dofStrength>0`、`__app.setView(1)` 生效、HUD 隐藏 |
| R11 | `__game` 接口 + 事件日志 + 确定性 | 可自动化验收 | P0 | A-03/A-09 |
| R12 | 音效（WebAudio 合成枪声/命中/受伤/换弹） | 打击感 | P1 | 不阻塞 P0 |
| R13 | 小地图（2D canvas，用 §5.9 碰撞体绘制 + 玩家/BOT 方向点） | 找敌 | P1 | 不阻塞 P0 |
| R14 | 难度档（轻松/普通/困难） | 可调 | P1 | 参数见 §5.6 |
| R15 | 蹲下（`C`/`Ctrl`）、走路镜头 bob、`Q` 手动换弹 | 手感 | P1 | 不阻塞 P0（**受击方向弧属 P0，见 §5.5 与 R9**） |
| R16 | 击杀数/最佳用时的 `localStorage` 记录 | 重玩动力 | P2 | — |
| R17 | 触屏/手柄、第三人称、多武器、手电（F） | 扩展 | P2 | — |

<!-- 摘自 §7.4 · 主规格 L841–L912 · 逐字未改 -->
### 7.4 验收标准（Given / When / Then，可直接编码为 `docs/evidence/game_check.mjs` 的断言）

> 约定：脚本在 `__app.setAutoLoop(false)`、`__game.manual=true` 下运行；每个独立场景先 `reset(777)`（A-01/A-10/A-11 不受此约定约束）；同一场景内的连续 `step` 不得再次 reset。A-02/A-03/A-04/A-05/A-07 冻结全部 BOT；A-06/A-09 不冻结；A-08 逐分支布置：阵亡仅放开 BOT0、超时冻结全部、WIN 复用 A-07 冻结全部、PLAYING/PAUSED 重开前可冻结以布置非初始状态。每次 `reset` 后依 §5.11.3 重新布置，不继承冻结标记。`0..3` 表示逐个调用四次。摆位调用均须返回 `true`，每次检查结果；射击后才可查命中，不允许直接注入 BOT 血量/击杀。

> **判据权威性（v1.4 写死，防"一处 20 s 一处 45 s"）**：**本节是唯一判据来源**。§0.3、§2.4「判据（可观测）」列、§7.1「验收判据（摘要）」列都只是**索引摘要**；一旦摘要与本节的时长/次数/阈值/口径不一致，**一律以本节为准**，且摘要必须同步改到与本节同值（`docs/evidence/spec_consistency_check.mjs` 的 C11 会机器比对 §7.1 摘要里的时间阈值与本节对应验收项，并对"20 s 内玩家 hp 下降"这类旧值直接 FAIL）。同理，DOM 断言（`#hud-bots`、`#screen-result`、`#hud-hp`）在 `manual=true` 下的确定性由 §5.11.5 的「`step()` 返回前必须同步 HUD DOM」条款保证；`stats` 计数器口径以 §5.11.4 的口径表为准。

> **脚本公共辅助（v1.5 新增；**不是产品接口**，是 `docs/evidence/game_check.mjs` 顶部的本地函数；A-03/A-05/A-07/A-08 表里出现的 `aimAt(…)`、`pressKey(…)`、`clickEl(…)`、`wrapDeg(…)`、`F()` 一律以本块的定义为准，脚本照抄即可）**：
>
> ```js
> const wrapPi  = (r) => { r = (r + Math.PI) % (2 * Math.PI); if (r < 0) r += 2 * Math.PI; return r - Math.PI; };  // 弧度 → (−π, π]
> const wrapDeg = (d) => { d = (d + 180) % 360; if (d < 0) d += 360; return d - 180; };                           // 度 → [−180, 180)
> const PITCH_LIM = 85 * Math.PI / 180, EYE = 1.62;
> // 幂等瞄准（A-05 / A-07）：input.look 是「增量」语义（§5.11.2），所以每次都从「当前」yaw/pitch 求差值，
> // 重复调用不会像固定增量那样越叠越偏；瞄偏了当场 throw，不允许「打不中却当成角色没死」糊过去。
> const aimAt = (tx, ty, tz) => {
>   const p = __game.getState().player;
>   const dx = tx - p.x, dz = tz - p.z;
>   const wantYawDeg = Math.atan2(dx, dz) * 180 / Math.PI;              // 前向 = (sin yaw, cos yaw)，§5.11.2
>   const wantPitch  = Math.max(-PITCH_LIM, Math.min(PITCH_LIM, Math.atan2(ty - (p.y + EYE), Math.hypot(dx, dz))));
>   __game.input.look(wrapDeg(wantYawDeg - p.yaw) * Math.PI / 180, wantPitch - p.pitch);
>   const q = __game.getState().player;
>   if (Math.abs(wrapDeg(q.yaw - wantYawDeg)) > 0.05 || Math.abs(q.pitch - wantPitch) > 0.001)
>     throw new Error(`aimAt(${tx},${ty},${tz}) 未对准：Δyaw=${wrapDeg(q.yaw - wantYawDeg)}°, Δpitch=${q.pitch - wantPitch} rad`);
>   return q;
> };
> // 按一次键再松开：走与真实键盘相同的处理函数（§5.11.2），一次按下只触发一次边沿动作
> const pressKey = (code) => {
>   const key = ({ KeyR:'r', Enter:'Enter', Escape:'Escape' })[code];
>   for (const type of ['keydown', 'keyup'])
>     (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { code, key, bubbles:true, cancelable:true }));
>   __game.step(0);
> };
> // 点 DOM 按钮：走真实 click 事件（§5.11.2 的「按钮必须响应 click」条款）
> const clickEl = (sel) => { const el = document.querySelector(sel); if (!el) throw new Error('missing ' + sel); el.click(); __game.step(0); };
> // 可见性：面板显隐必须用 display / hidden / visibility 三者之一表达（§5.10 条款），不得只靠 opacity:0 或 pointer-events:none 假装隐藏
> const isVisible = (id) => { const el = document.getElementById(id); if (!el) return false; const cs = getComputedStyle(el);
>   return !el.hidden && cs.display !== 'none' && cs.visibility !== 'hidden'; };
> // A1：日志只追加，所有事件计数/读取都须限定到本回合。
> // 在 reset(777) 返回后且执行任何测试动作前记录 head；取事件时先断言长度没有小于 head。
> const roundLog = (head) => {
>   const all = __game.getLog(0);
>   if (all.length < head) throw new Error('round log truncated');
>   return all.slice(head);
> };
> // 复位谓词 F（A-08）：base 是先单独 reset(777) 取得并核实 §5.8 出生点的 snapshot。
> // 只归一化 seed（用户入口会换种子），任何计数、位置、状态差异均失败。
> const F = (base) => {
>   const s = __game.getState(), t = (document.getElementById('hud-bots').textContent || '').trim();
>   const ok = s.phase === 'PLAYING' && s.player.hp === 100 && s.player.ammo === 30 && s.player.reserve === 120
>     && s.elapsed === 0 && s.bots.length === 4 && s.bots.every((b) => b.alive && b.hp === 60 && b.frozen === false)
>     && Object.values(s.stats).every(v => v === 0) && t === '剩余 BOT 4'
>     && !isVisible('screen-result') && !isVisible('screen-pause')
>     && JSON.stringify({ ...__game.snapshot(), seed: 0 }) === JSON.stringify({ ...base, seed: 0 });
>   return { ok, detail: JSON.stringify({ phase: s.phase, hp: s.player.hp, ammo: s.player.ammo, reserve: s.player.reserve, elapsed: s.elapsed, bots: s.bots.map((b) => [b.alive, b.hp, b.frozen]), kills: s.stats.kills, shots: s.stats.shots, hudBots: t }) };
> };
> ```

> **执行规则**：A-04～A-08 的事件断言用 `roundLog(head)`，不得读上一局或依赖默认最近 200 条。A-05/A-07 共用「回正后单发」：确保松火，最多 `120 × step(1/60)` 等 `spreadDeg` 回到 `1.2° ± 0.01°`、`abs(recoilPitchDeg) ≤ 0.01°`（首发也检查）；然后 `aimAt`、记 `shots`、按下开火，逐 `step(1/60)` 至 `shots` 首次 +1（最多 12 子步），立即松火；不允许重试失弹。由此每轮只检验一发在静止基准扩散下的真实碰撞。涉用户入口必须用 DOM 键盘/click 事件；`step(0)` 只同步 DOM，不能充当触发重开。摆位、缺事件、超步数、任一断言不成立或抛错均判该项 FAIL。

| 编号 | Given（前置） | When（动作） | Then（断言） | 依赖接口 |
|---|---|---|---|---|
| A-01 可运行 | 桌面 Chrome 打开 `雨夜听雨园-CS.html`（file://） | 等 `load` + 轮询至 `__app.ready` | `__app.ready===true && __game.ready===true`；`__errors.length===0`；`gl.getError()===0`；`#btn-start` 可见、`#hud` 隐藏；`performance.getEntriesByType('resource')` 无失败项；`__app.info().verts.main===409803` | `__app.ready/info`、`__game.ready`、`__errors` |
| A-02 可移动 | `reset(777)`：玩家在 SP0 `(0,12)`、`yaw=180`（面向 −Z）、`pitch=0`；`setBotFrozen(0..3,true)` | ① `input.key('KeyW',true); step(2); input.key('KeyW',false); step(0.6); const z1=player.z; step(0.6)` ② 撞车：`teleport(-13.4, 8.6, 180)`→true，`input.key('KeyW',true); step(2); input.key('KeyW',false)` ③ 过桥：`teleport(-7.5, -2.6, 180)`→true，`input.key('KeyW',true); step(2.2); input.key('KeyW',false)`（②③ 期间每步采样 `{x,y,z}`） | ① `player.z <= 5.0`（位移 ≥7 m）；松键后第 2 个 0.6 s 内位移 `<= 0.01 m`（急停）； ② 结束 `7.10 <= player.z <= 7.45`（车 1 AABB `z1=6.8` + 半径 0.32），且 `arena.blocked(player.x, player.z)===false`； ③ 采样中 `max(player.y) >= 1.25`（上到桥顶）、结束 `player.z <= -8.5`，全程 `blocked===false` | `teleport`、`input.key`、`step`、`arena.blocked` |
| A-03 可视角 | `reset(777); setBotFrozen(0..3,true)`，记 `yaw0=player.yaw, pitch0=player.pitch`（`yaw` 单位=**度**、`pitch` 单位=**弧度**，见 §5.11.2 单位约定） | `input.look(0.5, -0.2); step(0.02)`；再 `input.look(0, -3.0); step(0.02)`（`look` 为**增量**语义、不乘 dt，见 §5.11.2） | `wrapDeg(player.yaw − yaw0) === 28.65 ± 0.6`（= 0.5 rad 折算为度，`wrapDeg` 归一到 [−180,180)）；`player.pitch − pitch0 === −0.2 ± 0.01 rad`；第二次后 `player.pitch === −1.4835 ± 0.0005 rad`（= −85°，夹紧，`Math.abs(pitch) <= PITCH_LIM + 1e-9`），且 `wrapDeg(player.yaw − yaw0)` 仍为 `28.65 ± 0.6`（第二次 `dx = 0`） | `input.look`、`getState().player`、`wrapDeg` |
| A-04 可射击 | `reset(777)` 后摆位 SP0、冻结全部 BOT，记 `head=logHead`；`ammo=30, reserve=120, reloading=false, spreadDeg=1.2` | ① 按住开火，`20 × step(0.05)`，每次采样扩散、后坐；**不松键**，记 `shots1/ammo1`。② 逐 `step(1/60)` 直到首次 `reloading===true`（最多 150 子步），立刻松火并记 `shotsAtEmpty`。③ 松火逐步等到 `reloading===false`（最多 132 子步），取本回合换弹日志 | ① `shots1 ∈ [9,11]`、`ammo1===30−shots1`、开火期扩散单调不降且峰值 ≥2.5°、后坐峰值 >0。② 首次换弹时 `ammo===0 && reserve===120 && shotsAtEmpty===30`。③ 本回合各一条 `reload_start`/`reload_end`，模拟 `t` 差 `1.8 ± 0.1 s`；结束 `ammo===30 && reserve===90 && stats.reloads===1 && stats.shots===shotsAtEmpty`，不得换完又多打一发 | `step`、`input.fire`、`stats.shots/reloads`、`player.spreadDeg/recoilPitchDeg/ammo/reserve`、`roundLog` |
| A-05 可命中 | 正向：`reset(777)` 记 `head`，冻结全部；`teleport(0,12,180)`、`teleportBot(0,0,4,0)`。反向另开 `reset(777)`，冻结全部，`teleport(-13.4,8.6,180)`、`teleportBot(0,-13.4,4.0,0)`，并在开火前断言 `arena.lineBlocked(-13.4,8.6,-13.4,4.0)===true` | 正向执行三次「回正后单发」，每次 `aimAt(0,1.0,4)`，采样 BOT0 HP。反向瞄 `aimAt(-13.4,0.5,4.0)` 后执行一次同规则单发 | 正向三次 HP 严格为 `[38,16,0]`、`stats.shots===3 && stats.hits===3 && stats.kills===1 && stats.headshots===0`；本回合首条目标命中 `target===0 && part==='body' && dmg===22 && hpLeft===38`，有 `kill(target:0)`，BOT0 `alive===false && state==='DEAD'`。反向 `stats.shots===1 && stats.hits===0 && bots[0].hp===60`，不可穿车 | `teleportBot`、`setBotFrozen`、`input.fire`、`aimAt`、`arena.lineBlocked`、`roundLog/stats` |
| A-06 BOT 行为 | `reset(777)`（`frozen` 全 false，AI 开启）；`teleport(0, 4.5, 180); step(0)`；记 `head=logHead` 与初值 `hp0 = player.hp`（须 `===100`）、`initPos[i]` = 第 i 个 BOT 在 §5.8 初始点的 `{x,z}` | 循环 `i = 1..450`：`const s = step(0.1)`；每帧采样 `{phase, elapsed, player.hp, bots[].x/z/state}` 并记 `#hud-hp` 文本数字；**若 `s.phase === 'LOSE'` 立即 `break`**（§5.11.5：中途 LOSE 时本次 `step` 提前结束，不消耗剩余秒数）；循环结束取 `elapsedEnd = s.elapsed`（走满 450 步时 `elapsedEnd === 45.0 ± 0.1`） | ① `5 <= elapsedEnd <= 45.1`（`elapsedEnd < 5` 视为开局即死，判失败）；② 掉血：存在采样帧 `player.hp < 100`（中途 LOSE 时 `hp===0` 同样满足）且 `roundLog(head)` 中存在对应 `player_damaged(hp, from)`（`from ∈ {0,1,2,3}`）；**走满 450 步仍 `player.hp === 100` → 判失败**；③ 本回合 `bot_state` 日志中至少 **3 个不同 `id`** 出现过 `to ∈ {ALERT, CHASE, ENGAGE}`；④ `stats.botShots > 0 && stats.botHits > 0`（`botHits` 口径 = 「BOT 开火中命中玩家的发数」，见 §5.11.4 口径表）；⑤ 存在某个 BOT 在全部采样帧中 `max(hypot(bx − initPos[i].x, bz − initPos[i].z)) >= 6` m（**位移 = 相对 §5.8 初始点的欧氏水平距离，取全过程最大值**，不是路径长度）；⑥ 每一采样帧 `#hud-hp` 的文本数字 `=== Math.round(s.player.hp)`（§5.11.5 的 DOM 同步条款，证明受击在 HUD 上可见）；⑦ 任一采样帧 `arena.blocked(bot.x, bot.z)===false`（BOT 不进墙不出界） | `reset`、`teleport`、`step`、`stats.botShots/botHits`、`roundLog`、`arena.blocked`、DOM `#hud-hp` |
| A-07 可胜 | `reset(777)` 后记 `head=logHead`、`won0=session.roundsWon`；`teleport(0,12,180)`、冻结全部；初始 4 个 BOT 均存活且 HP 60 | 对 `i=0..3` 依次 `teleportBot(i,0,4,0)`；每个 BOT 严格执行三次「回正后单发」，逐发重新 `aimAt(0, 1.0, 4)`；每个目标第 3 发后检查 `DEAD`，前三个目标死亡后仍为 `PLAYING`；最后一发可在当前子步结束回合 | `phase==='WIN' && result.reason==='CLEAR'`；`#screen-result` 可见且标题含「回合胜利」；`session.roundsWon===won0+1`；`stats.shots===12 && stats.hits===12 && stats.kills===4 && stats.headshots===0`；`roundLog(head)` 包含目标依次为 `[0,1,2,3]` 的 4 条 `kill`、恰一条 `round_end` 且 `result.outcome==='WIN'` | `teleportBot`、`setBotFrozen`、`input.fire`、`aimAt`、`getState().session/result/stats`、`roundLog` |
| A-08 可负 + 可重开（真实用户入口） | 先 `reset(777)` 并核实 §5.8 出生点（若顺移按该节）、§5.11.3 初值、`elapsed===0`，保存基准 `base=snapshot()`。下列六个正向入口**各自独立**布置，均在入口触发前记录本分支 `roundBefore/session`，不得沿用先前分支计数 | ① **LOSE·KILLED → R**：`reset(777)` 记 `head`，只冻结 BOT1–3，断言 BOT0 未冻结；`setPlayerHp(10)` 后 `teleport(0,4.5,180)`、`teleportBot(0,0,7.5,180)`；逐 `step(0.1)` 至 LOSE（最多 400 次），先检查阵亡，再 `pressKey('KeyR')`。② **LOSE·TIMEOUT → Enter**：另 `reset(777)` 并冻结全部，`step(120.5)`，先检查超时，再 `pressKey('Enter')`。③ **WIN → 按钮**：独立重跑 A-07 完整场景和断言，再 `clickEl('#btn-again')`。④ **PLAYING → R**：另 `reset(777)`，冻结全部，按火 `step(0.3)` 后松开，要求 `elapsed>0 && stats.shots>0 && ammo<30`；先 `pressKey('Enter')`，断言 phase、round、snapshot 均不变，再 `pressKey('KeyR')`。⑤ **PAUSED → R**：另 `reset(777)` 后 `step(0.5)`，`pause()`，`step(0)`；确认 `elapsed>0`、PAUSED、暂停面板可见，再 `pressKey('KeyR')`。⑥ **等价基准 `reset()` 直调**：另 `reset(777)` 后 `step(0.5)`，确认 `elapsed>0`，直接 `reset()`；用 `step(0)` 同步 HUD | ① 开火导致阵亡：`phase==='LOSE' && result.reason==='KILLED' && player.hp===0`，`stats.botHits>0`，且本回合日志有 `player_damaged`（`from===0`、`hp===0`）及对应的唯一 `round_end`；面板可见且标题含「回合失败」，`session.roundsLost` 相对本分支开局时 +1。② `phase==='LOSE' && result.reason==='TIMEOUT' && player.hp===100 && stats.botShots===0`，面板可见且标题含「超时」。六条入口各自独立判定：入口返回并 `step(0)` 后立即 `F(base).ok===true`，`round===roundBefore+1`、`session.roundsPlayed` 同步 +1，`roundsWon/roundsLost` 与各自触发前一致；任一入口不生效即 FAIL，不得只验 ⑥ | `setPlayerHp`、`teleport`、`teleportBot`、`setBotFrozen`、`pause`、`pressKey`、`clickEl`、`reset`、`F`、`roundLog`、HUD |
| A-09 可重复 | `__app.setAutoLoop(false)`、`__game.manual===true`；脚本常量 `S = "input.key('KeyW',true);step(1.2);input.key('KeyW',false);input.look(0.35,0);step(0.05);input.fire(true);step(0.6);input.fire(false);step(2.0)"` | 第 1 次：`reset(777)` → 执行 S → `A = JSON.stringify(snapshot()); SA = JSON.stringify(__game.stats)`。第 2 次：`reset(777)` → 执行 S → `B`、`SB` | `A === B`（逐字符）且 `SA === SB`；`JSON.parse(A)` 的键集**不含** `session/round/logHead`；`stats.shots/hits/kills` 两次相等。**禁止**用 `getState()` 整体判等（含递增的 `session/round/logHead`，必然不等） | `reset`、`step`、`input.*`、`snapshot()`、`stats` |
| A-10 无回归 | 蓝本 `雨夜听雨园.html`（只读） | 交付前后各跑一次 `shasum -a 256 雨夜听雨园.html`；打开战斗页后调 `arena.debug()` 与 `toView()` | sha256 = `b8e1856c…02cd3`；`arena.debug()` 中 `waypointOk && edgeOk && spawnOk`、`walkableSampled >= 0.60`、`colliderCount >= 60`（规格预检值 74）；`toView()` 后 `camCur.dofStrength > 0`、`__app.setView(1)` 生效；战斗页 `__app.info().verts.main===409803` | `arena.debug()`、`toView()`、`__app.setView/info` |
| A-11 可读性（人工/截图） | 战斗模式默认设置 | 在以下 4 点各取 1 张截图（1440×900）：主街东段、听雨街北段、拱桥南端、便利店门口 | 20 m 内 BOT 的红色自发光轮廓肉眼可辨；HUD 文字可读；无 DoF 模糊（远景清晰）；无 UI 遮挡准星与中心 1/3 视野 | 人工 / 截图 |
