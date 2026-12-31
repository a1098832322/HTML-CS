# 雨夜听雨园 · 单机对战 MVP 资产与验收记录

任务 `req-773e5b4a1951446f-T1`（尝试 2）。工作区已核对：原蓝本 `雨夜听雨园.html`、旧入口 `雨夜听雨园-CS.html`、`game/` 15 个模块与历史验收资料均存在；`game.html` 和本报告原先均不存在。历史验证不计作本轮通过。

## A1 · 蓝本与资产核对（C1、C3）

| 蓝本区域 | 出处与相对位置 | 旧竞技场可走边界来源 |
|---|---|---|
| 听雨园西北围墙与东侧月洞门 | 原 HTML 4158–4178：西墙 x=-20.2，北墙 z=-20.2；东墙 x=-3.5，月洞门以 z=-7.6 为中心。园区在便利店西侧。 | `game/20_arena.js` 24–35：墙厚约 0.28，月洞门两段之间保留 z=-8.6 至 -6.6 的通口。 |
| 东侧便利店与街道 | 原 HTML 4329 起 `buildConvenience`。斜切入口朝街角，店铺位于园区与听雨街以东。 | `game/20_arena.js` 65–77、132–143：四面墙、斜切门侧、货架掩体；街道和人行道分别作为可走表面。 |

原文件实际 SHA-256：`b8e1856c2a4059a88936c9d9dbf2f8f471396e8c2227ae6168f5154ee5c02cd3`。已核对原 HTML、旧入口及资产盘点资料。构建时从原 HTML 的 363,385 个原始字节计算 SHA-256，解析并逐段比对：8 个原段与旧模块逐字相同；主引擎与旧抽取结果相同（原段整理和两处 BOT 绘制钩子）。比对全部通过后，才生成独立 `game.html`，无需浏览器跨本地文件读取。旧入口和旧模块未编辑。

| 旧资产路径 | 取舍与新版落点（均为 `game.html` 内联，旧文件不作为运行依赖） |
|---|---|
| `雨夜听雨园-CS.html` | 复用菜单、准星、HUD 和结算外壳；替换入口脚本与测试标识。 |
| `game/10_core.js`、`11_geometry.js`、`12_shaders.js`、`13_props.js` | 逐字对照并采用蓝本核心、几何、着色器和公共道具；不用重新绘制。 |
| `game/14_garden.js`、`15_convenience.js`、`16_shops.js`、`17_streetlife.js` | 逐字对照并采用蓝本园区、便利店、其他店铺及街景构造；不用另造测试地图。 |
| `game/18_engine.js` | 复用场景装配、WebGL、后处理与 BOT 渲染钩子；限制新版渲染缓冲区分辨率。 |
| `game/20_arena.js` | 原样复用真实地图的竞技场碰撞、共用射线、地面高度及 BOT 路网；移动边界是手工碰撞代理，不是直接对渲染三角网求交。 |
| `game/21_player.js` | 复用移动与命中管线，增加实际碰撞拒绝标识、短点击排队，微调单 BOT 开火手感。 |
| `game/22_bots.js` | 复用 BOT 网格、寻路、感知和交火状态机；仅改出生初始化为单 BOT。 |
| `game/23_rounds.js` | 复用结算和模拟；改为单人对单 BOT，按种子选择初始条件及旧 RNG。 |
| `game/24_hud.js` | 原样复用 HUD 同步和命中反馈。 |
| `game/26_boot.js` | 复用相机、装配和真实键鼠；独立接线，右键锁定视角，开始/重开不劫持鼠标。 |
| `tools/split_blueprint.mjs` | 核对其抽取映射和两个 BOT 绘制挂点；不运行会重写旧模块的脚本。 |
| `tools/verify_cdp.mjs`、`probe_file_url.mjs`、`doc_check.mjs`、`probe_{hit,input,aim,balance,fps}.mjs` | 旧入口验证与排查工具；不接入运行，不用作本轮验收替代。旧规格、运行说明与历史报告仅作参考。 |

运行：桌面 Chromium 直接打开 `game.html`，点「开始对战」，WASD 移动，右键锁定视角后用鼠标瞄准，左键单发/按住连发，R 或结算按钮重开。`__gameState()` 返回冻结快照：`sourceSha256 / mapReady / x / z / blockedByMap / hp / botHp / round`；`round` 是回合阶段而非序号。种子 42 在园内东墙北段以西面东，种子 43 在主街面对 BOT；均经过同一碰撞和命中规则。非目标：联机、移动端、完整 CS 经济与装备系统。

## A2 / A3 · 本轮集成验证（C1、C2）

前置检查先得到 `ModuleNotFoundError: No module named 'playwright'`；安装 Python Playwright 1.52.0 后，工作区根目录执行 `python3 -c 'from playwright.sync_api import sync_playwright as S; p=S().start(); b=p.chromium.launch(timeout=10000); print(b.version); b.close(); p.stop()'`，退出 0，Chromium 136.0.7103.25。此检查不是产品集成通过。

### A2 — 初次及最终版均通过

在团队工作区根目录原样执行以下获批命令，退出 0，无输出。证据入口 `game.html?seed=42`：原始摘要相等；真实 Canvas 截图和坐标随 W 变化；地图阻挡置位，继续按住 250 ms 的总坐标差小于 0.05。

```sh
python3 -c 'from pathlib import Path as P; from hashlib import sha256; from playwright.sync_api import sync_playwright as S; p=S().start(); b=p.chromium.launch(timeout=10000); g=b.new_page(); g.set_default_timeout(5000); g.goto(P("game.html").resolve().as_uri()+"?seed=42",timeout=10000); g.get_by_test_id("start").click(); g.wait_for_function("()=>window.__gameState().mapReady"); s=lambda:g.evaluate("window.__gameState()"); xy=lambda:(s()["x"],s()["z"]); a=xy(); assert s()["sourceSha256"]==sha256(P("雨夜听雨园.html").read_bytes()).hexdigest(); v=g.get_by_test_id("viewport"); f=v.screenshot(); g.keyboard.down("w"); g.wait_for_function("()=>window.__gameState().blockedByMap"); w=xy(); assert a!=w and f!=v.screenshot(); g.wait_for_timeout(250); assert sum(abs(i-j) for i,j in zip(w,xy()))<0.05 and s()["blockedByMap"]; g.keyboard.up("w"); b.close(); p.stop()'
```

### A3 — 初次及最终版均通过

在团队工作区根目录原样执行以下获批命令，退出 0，无输出。证据入口 `game.html?seed=43`：BOT 先主动命中；仅用视口中心左键击败 BOT（`botHp=0`、`round=won`）；真实重开按钮使双方生命和回合阶段恢复初值。

```sh
python3 -c 'from pathlib import Path as P; from playwright.sync_api import sync_playwright as S; p=S().start(); b=p.chromium.launch(timeout=10000); g=b.new_page(); g.set_default_timeout(5000); g.goto(P("game.html").resolve().as_uri()+"?seed=43",timeout=10000); g.get_by_test_id("start").click(); g.wait_for_function("()=>window.__gameState().mapReady"); s=lambda:g.evaluate("window.__gameState()"); a=s(); g.wait_for_function("hp=>window.__gameState().hp<hp",arg=a["hp"]); v=g.viewport_size; x,y=v["width"]//2,v["height"]//2; exec("for _ in range(20):\n if s()[\"round\"]==\"won\": break\n g.mouse.click(x,y)\n g.wait_for_timeout(150)"); assert s()["round"]=="won" and s()["botHp"]==0; g.get_by_test_id("restart").click(); g.wait_for_function("a=>{const s=window.__gameState();return s.round===a.round&&s.hp===a.hp&&s.botHp===a.botHp}",arg=a); b.close(); p.stop()'
```

未验证：跨浏览器、低配显卡表现、带窗口的人工试玩及右键指针锁定体验。
