# T1 第 6 轮修复与验收

已核对保留入口 `game.html`（修复前 SHA-256 `79b5a1a30d68fb18dbd4051427a328f8e98549b476ba98879a24dc061ce62f8b`，与第 5 轮报告一致）、地图 `雨夜听雨园.html`、旧入口与 `game/`、原交付报告和第 5 轮对照/截图脚本。直接源码定位：`game.html` 原 7664 行鼠标水平增量增加 yaw，7762 行 A/D 右基向量为 `[cos(yaw),0,-sin(yaw)]`。上轮结果只作基线。

修复前复现：根目录运行 `python3 docs/evidence/t1-attempt6-input.py`，退出 1，四个方向断言均失败。实际 Chromium 入口中 A/D 在渲染相机右轴的位移分别为 +0.2233/−0.2233；鼠标左移/右移后固定地标的屏幕 NDC 横移分别为 −0.1004/+0.1004，均与预期反向。`M4.lookAt` 按 `forward × up` 取右轴 `[-cos(yaw),0,sin(yaw)]`，旧玩家输入采用相反约定。

## 方向回归 · 通过

仅改新版 `game.html`：A/D 使用相机屏幕右向；真实鼠标 `movementX` 按相机约定改变 yaw，垂直输入不变。保持地图、出生点、旧版、BOT 与射击机制不变。

根目录运行 `python3 docs/evidence/t1-attempt6-input.py`，退出 0。真实 A/D 位移分别为 −0.2233/+0.2233，鼠标左/右拖动后地标横移 +0.1004/−0.1004，四次均检查真实 viewport 截图发生改变。无状态注入。无头 Chromium 实际走右键拖动分支（未锁指针）；未验证实体鼠标或有头指针锁。

## A1 · 通过（C1、C3）

根目录运行 `python3 docs/evidence/t1-attempt5-map.py > docs/evidence/t1-attempt6-map.json`，退出 0。复用上轮探针而非上轮结果。[本轮执行记录](evidence/t1-attempt6-map.json) 收录原/新源码实际提取的字节、行号及摘要，列明 15 个旧模块和 CSS 的实际接入位置、逐字匹配或改造比对，以及渲染/碰撞接线。复用取舍见[交付报告](map-asset-review.md)。园区东围墙和月洞门在 `x=-3.5`，墙段挡、`z=-7.6` 的门中心可走；便利店在其东（西缘 `x=5.5`），北墙、斜墙边段及货架挡，斜门和店内采样点可走（共 8 点，真实入口 `ARENA.blocked`）。

## A2 · 通过（C1、C2）

根目录原样执行获批命令，退出 0、无输出。原图字节摘要一致；W 改变角色位置与真实游戏画面，碰墙后继续按 W 不能穿越。

```bash
python3 -c 'from pathlib import Path as P; from hashlib import sha256; from playwright.sync_api import sync_playwright as S; p=S().start(); b=p.chromium.launch(timeout=10000); g=b.new_page(); g.set_default_timeout(5000); g.goto(P("game.html").resolve().as_uri()+"?seed=42",timeout=10000); g.get_by_test_id("start").click(); g.wait_for_function("()=>window.__gameState().mapReady"); s=lambda:g.evaluate("window.__gameState()"); xy=lambda:(s()["x"],s()["z"]); a=xy(); assert s()["sourceSha256"]==sha256(P("雨夜听雨园.html").read_bytes()).hexdigest(); v=g.get_by_test_id("viewport"); f=v.screenshot(); g.keyboard.down("w"); g.wait_for_function("()=>window.__gameState().blockedByMap"); w=xy(); assert a!=w and f!=v.screenshot(); g.wait_for_timeout(250); assert sum(abs(i-j) for i,j in zip(w,xy()))<0.05 and s()["blockedByMap"]; g.keyboard.up("w"); b.close(); p.stop()'
```

## A3 · 交火/重开通过（C1、C2）

根目录原样执行获批命令，退出 0、无输出。BOT 先命中，玩家用中心左键反击、清零 BOT 生命并胜利，按钮重开恢复双方生命与回合初始状态。

```bash
python3 -c 'from pathlib import Path as P; from playwright.sync_api import sync_playwright as S; p=S().start(); b=p.chromium.launch(timeout=10000); g=b.new_page(); g.set_default_timeout(5000); g.goto(P("game.html").resolve().as_uri()+"?seed=43",timeout=10000); g.get_by_test_id("start").click(); g.wait_for_function("()=>window.__gameState().mapReady"); s=lambda:g.evaluate("window.__gameState()"); a=s(); g.wait_for_function("hp=>window.__gameState().hp<hp",arg=a["hp"]); v=g.viewport_size; x,y=v["width"]//2,v["height"]//2; exec("for _ in range(20):\n if s()[\"round\"]==\"won\": break\n g.mouse.click(x,y)\n g.wait_for_timeout(150)"); assert s()["round"]=="won" and s()["botHp"]==0; g.get_by_test_id("restart").click(); g.wait_for_function("a=>{const s=window.__gameState();return s.round===a.round&&s.hp===a.hp&&s.botHp===a.botHp}",arg=a); b.close(); p.stop()'
```

### A3 · 初始可见与对准补证通过

根目录执行下列命令，退出 0；复用第 5 轮探针，只把输出图另存为第 6 轮文件：

```bash
python3 -c 'from pathlib import Path; p=Path("docs/evidence/t1-attempt5-aim.py"); exec(compile(p.read_text().replace("-attempt5.png", "-attempt6.png"),str(p),"exec"))' > docs/evidence/t1-attempt6-aim.json
```

[断言结果](evidence/t1-attempt6-aim.json)、[Chromium 未标注原帧](evidence/A3-seed43-initial-viewport-attempt6.png)和[无插值中心放大](evidence/A3-seed43-center-crop-attempt6.png)可独立核对。图中 BOT 可见，白准星中心落在红色胸条上方的上胸；原帧中心四像素均为 `(239,236,236)`，上下两段红色像素通过分区断言。真实摄像机中心射线在距离 `3.666` 处命中 BOT，射线无地图阻挡；在 BOT 中心平面通过 `(18,1.3998,4.5)`，落入胸部网格。截图前后生命 `100/60`，探针只读未改状态。

## 交付核对与边界

对照第 5 轮服务端 ZIP：主报告逐字节相同；入口仅变更第 7655、7664、7762 行（注释及两处输入符号）。本轮与归档中原图、旧入口、15 个旧模块的摘要一致，地图区域、接线和碰撞采样一致。A1/A3 JSON 所绑定的入口 SHA-256 均为 `2ed39166fc2ff1d6a287c60461ae385b1a74530612f9edf5515cf2924d5809ba`；A3 原帧摘要也已对照文件复核。

A1–A3 无剩余必验项。本轮未测 macOS 上实体鼠标、有头指针锁或其他浏览器。直接在桌面浏览器打开 `game.html`，点击开始，A/D 横移、右键拖动或锁定指针转向、左键射击。
