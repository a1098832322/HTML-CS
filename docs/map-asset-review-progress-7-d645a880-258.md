# T1 第 7 轮 · 独立验收增量

复核对象为团队工作区现有完整 `game.html`（SHA-256 `2ed39166fc2ff1d6a287c60461ae385b1a74530612f9edf5515cf2924d5809ba`，与第 6 轮记录一致）、原图、旧入口和旧模块；不修改产品入口或旧资产。复用探针正文，不复用旧运行结果。执行命令均从工作区根目录运行。

## A1 · 地图与旧资产：通过

`python3 docs/evidence/t1-attempt5-map.py > docs/evidence/t1-attempt7-map.json` 执行成功：已核对落盘的 [本轮执行 JSON](evidence/t1-attempt7-map.json)。[可独立执行的探针全文](evidence/t1-attempt5-map.py) 随交付提交；从本地完整文件读取字节，而非读取旧报告或节选。

| 区域 | 原图 → 新版源码 | Chromium 实际入口的碰撞查询 |
|---|---|---|
| 听雨园东墙与月洞门 | 原 4158–4159、4174–4178 → 新 4268–4269、4284–4288；东墙 x=-3.5 | 东墙及门旁阻挡；月洞门中心 (-3.5,-7.6) 可走 |
| 东侧便利店 | 原 4329–4334、4360–4382 → 新 4443–4448、4474–4496；店铺西缘 x=5.5，在园区以东 | 北墙、斜切墙段及货架阻挡；斜门中心及门内可走 |

JSON 逐项记录旧入口实际引用的 15 个 JS 模块及旧 CSS：旧路径、新版行号、旧/新摘要、逐字匹配标记和匹配行数，并提取新版场景装配、渲染、移动及碰撞接线供对照。真实移动复用 `ARENA.blocked` 的手工碰撞代理，不是直接对渲染三角网求交。取舍和用途见[主交付报告](map-asset-review.md#A1--蓝本与资产核对c1c3)。

## A2 · 真实地图移动与阻挡：通过

下列获批命令本轮原样执行成功，无输出。证据为实际 `game.html?seed=42`：真实运行摘要匹配原文件；W 改变位置及真实 Canvas 像素；阻挡后继续按 W 250 ms，坐标差之和小于 0.05，阻挡状态保持。

```sh
python3 -c 'from pathlib import Path as P; from hashlib import sha256; from playwright.sync_api import sync_playwright as S; p=S().start(); b=p.chromium.launch(timeout=10000); g=b.new_page(); g.set_default_timeout(5000); g.goto(P("game.html").resolve().as_uri()+"?seed=42",timeout=10000); g.get_by_test_id("start").click(); g.wait_for_function("()=>window.__gameState().mapReady"); s=lambda:g.evaluate("window.__gameState()"); xy=lambda:(s()["x"],s()["z"]); a=xy(); assert s()["sourceSha256"]==sha256(P("雨夜听雨园.html").read_bytes()).hexdigest(); v=g.get_by_test_id("viewport"); f=v.screenshot(); g.keyboard.down("w"); g.wait_for_function("()=>window.__gameState().blockedByMap"); w=xy(); assert a!=w and f!=v.screenshot(); g.wait_for_timeout(250); assert sum(abs(i-j) for i,j in zip(w,xy()))<0.05 and s()["blockedByMap"]; g.keyboard.up("w"); b.close(); p.stop()'
```

## A3 · 正式交火与重开：通过

下列获批命令本轮原样执行成功，无输出。证据为实际 `game.html?seed=43`：BOT 先命中、中心左键反击至 BOT 生命清零且 `round=won`、结束后点击重开恢复双方生命和回合阶段。此命令不单独证实开局画面的可见性与对准。

```sh
python3 -c 'from pathlib import Path as P; from playwright.sync_api import sync_playwright as S; p=S().start(); b=p.chromium.launch(timeout=10000); g=b.new_page(); g.set_default_timeout(5000); g.goto(P("game.html").resolve().as_uri()+"?seed=43",timeout=10000); g.get_by_test_id("start").click(); g.wait_for_function("()=>window.__gameState().mapReady"); s=lambda:g.evaluate("window.__gameState()"); a=s(); g.wait_for_function("hp=>window.__gameState().hp<hp",arg=a["hp"]); v=g.viewport_size; x,y=v["width"]//2,v["height"]//2; exec("for _ in range(20):\n if s()[\"round\"]==\"won\": break\n g.mouse.click(x,y)\n g.wait_for_timeout(150)"); assert s()["round"]=="won" and s()["botHp"]==0; g.get_by_test_id("restart").click(); g.wait_for_function("a=>{const s=window.__gameState();return s.round===a.round&&s.hp===a.hp&&s.botHp===a.botHp}",arg=a); b.close(); p.stop()'
```

### A3 初始画面与准星 · 通过

下列补证命令本轮执行成功。提交[可独立执行的探针全文](evidence/t1-attempt5-aim.py)、[当轮断言结果](evidence/t1-attempt7-aim.json)及[当轮像素放大图](evidence/A3-seed43-center-crop-attempt7.png)。复用脚本仅替换输出图的文件名；只在真实页面点击开始、观察及截图，不写入状态，也不调用射击。

```sh
python3 -c 'from pathlib import Path; p=Path("docs/evidence/t1-attempt5-aim.py"); exec(compile(p.read_text().replace("-attempt5.png", "-attempt7.png"),str(p),"exec"))' > docs/evidence/t1-attempt7-aim.json
```

![开局中白准星落在 BOT 上胸，头部红色目镜与胸部红条可辨识](evidence/A3-seed43-center-crop-attempt7.png)

图经本轮独立图像查看工具解码：正面的 BOT 未被墙遮挡，白准星中心位于胸甲上部、胸条上方。图像是 Chromium 136.0.7103.25 的未标注 1280×720 原帧裁切后最近邻放大 3 倍，原帧 SHA-256 `ee97306b73af2184cc7b7b62592b4b62b82238adbc52e48487d60f8ee2c656b1`。像素断言检查 `(640,360)` 的白色准星及上下分离的红色目镜、胸条；真实视线约 3.666 世界单位命中 BOT，途中无地图阻挡，并在 BOT 中心平面通过 `(18,1.3998,4.5)`，落入上胸。截图前后玩家/BOT 生命均为 100/60，双方尚未交火。

本轮 A1–A3 均已验证。未验证其他浏览器、全图逐点可走性、实体鼠标或有头指针锁。桌面 Chromium 双击打开 `game.html`，点击「开始对战」即可游玩。
