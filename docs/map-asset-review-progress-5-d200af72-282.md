# T1 第 5 轮独立复核

已确认工作区保留 `game.html`、原图 `雨夜听雨园.html`、旧入口 `雨夜听雨园-CS.html`、旧 `game/` 和旧报告。本轮不重建或修改游戏入口。Python 当前可导入 Playwright 与 Pillow；尚未由本轮 Chromium 命令验收。

待补：A1 原始字节、模块和地图边界的独立结果；A2 正式命令；A3 正式命令及初始可见/瞄准的可审阅像素证据。

## A1 · 通过（C1、C3）

从根目录运行 `python3 docs/evidence/t1-attempt5-map.py`，退出 0；[执行结果 JSON](evidence/t1-attempt5-map.json) 记录三份 HTML 摘要、四段从原件提取并在新版唯一定位的原文字节（包含正文、原/新行号、块摘要）、新版构造/渲染/碰撞/移动接线、15 个旧入口实际引用模块的逐项比对及 Chromium 的碰撞采样。不需要采信旧报告中的手工摘录。

- 园区围墙及月洞门：原 `4158–4159, 4174–4178` → 新 `4268–4269, 4284–4288`；东墙在 `x=-3.5`，月洞门中心在 `z=-7.6`。真实入口查询：墙中与月洞旁均阻挡，月洞中心可走。
- 东侧便利店：原 `4329–4334, 4360–4382` → 新 `4443–4448, 4474–4496`；店面最西为 `x=5.5`，位于园区以东。真实入口查询：北墙、斜墙边段、货架阻挡；斜切入口中心及入口内一点可走。碰撞为手工代理，非逐三角形网格碰撞。地图和旧版保持原样。
- 复用用途及改造理由参见 [原交付报告 A1](map-asset-review.md)；此次 JSON 提供实际旧路径及落点、完整模块摘要、逐字相等标记和改造块的匹配行数，CSS 也实际比对。

尚待 A2/A3 当轮正式命令及 A3 像素证据。

## A2 · 正式验收通过（C1、C2）

工作区根目录原样执行下列获批命令，退出 0，无输出。真实 `game.html?seed=42` 的运行摘要匹配原图；W 改变坐标和 Canvas 像素，碰撞后继续按住 W 仍被阻挡。尚待 A3。

```bash
python3 -c 'from pathlib import Path as P; from hashlib import sha256; from playwright.sync_api import sync_playwright as S; p=S().start(); b=p.chromium.launch(timeout=10000); g=b.new_page(); g.set_default_timeout(5000); g.goto(P("game.html").resolve().as_uri()+"?seed=42",timeout=10000); g.get_by_test_id("start").click(); g.wait_for_function("()=>window.__gameState().mapReady"); s=lambda:g.evaluate("window.__gameState()"); xy=lambda:(s()["x"],s()["z"]); a=xy(); assert s()["sourceSha256"]==sha256(P("雨夜听雨园.html").read_bytes()).hexdigest(); v=g.get_by_test_id("viewport"); f=v.screenshot(); g.keyboard.down("w"); g.wait_for_function("()=>window.__gameState().blockedByMap"); w=xy(); assert a!=w and f!=v.screenshot(); g.wait_for_timeout(250); assert sum(abs(i-j) for i,j in zip(w,xy()))<0.05 and s()["blockedByMap"]; g.keyboard.up("w"); b.close(); p.stop()'
```

## A3 · 正式交火/重开命令通过（C1、C2）

工作区根目录原样执行下列获批命令，退出 0，无输出。先等 BOT 命中，再用中心点击清零 BOT 生命、赢得回合；重开恢复双方生命和回合状态。本命令不核对初始画面的可见性与准星重合，下节补证。

```bash
python3 -c 'from pathlib import Path as P; from playwright.sync_api import sync_playwright as S; p=S().start(); b=p.chromium.launch(timeout=10000); g=b.new_page(); g.set_default_timeout(5000); g.goto(P("game.html").resolve().as_uri()+"?seed=43",timeout=10000); g.get_by_test_id("start").click(); g.wait_for_function("()=>window.__gameState().mapReady"); s=lambda:g.evaluate("window.__gameState()"); a=s(); g.wait_for_function("hp=>window.__gameState().hp<hp",arg=a["hp"]); v=g.viewport_size; x,y=v["width"]//2,v["height"]//2; exec("for _ in range(20):\n if s()[\"round\"]==\"won\": break\n g.mouse.click(x,y)\n g.wait_for_timeout(150)"); assert s()["round"]=="won" and s()["botHp"]==0; g.get_by_test_id("restart").click(); g.wait_for_function("a=>{const s=window.__gameState();return s.round===a.round&&s.hp===a.hp&&s.botHp===a.botHp}",arg=a); b.close(); p.stop()'
```

## A3 · 初始画面/准星独立复核通过

根目录执行 `python3 docs/evidence/t1-attempt5-aim.py`，退出 0；证据为[机器断言数据](evidence/t1-attempt5-aim.json)和[Chromium 未标注原帧](evidence/A3-seed43-initial-viewport-attempt5.png)。图片已解码查看：BOT 从头到脚可辨认、没有墙体遮挡，中心白色准星落在胸甲红条上方的上胸。不是旧图或示意图。

- 像素断言：读取实际 1280×720 原帧，准星中心 `(640,360)` 的 2×2 像素均为 `(239,236,236)`；在准星上、下分别检测到跨过中心两侧的红色目镜和胸条像素。完整逐行计数及 PNG SHA-256 随结果提交。
- 只读几何断言：截图前后均为 `playing`，玩家/BOT 生命为 `100/60`，镜头和 BOT 出生位置未变。取实际摄像机中心射线，命中 BOT 的距离为 `3.666`，射线上没有地图阻挡；在 BOT 中心的 `x=18` 平面穿过 `(18,1.3998,4.5)`，位于新版躯干网格的胸部范围内。探针未更改状态、相机、地图、渲染或种子行为。

本轮验收范围为本机 Chromium 的 `file://`。未验证其他浏览器、低配帧率、实体鼠标指针锁定或全地图逐点可走性。

归档核对：上轮 `team-result.zip` 内的 `game.html` 和 `docs/map-asset-review.md` 均与本轮工作区对应文件逐字节相同。入口 SHA-256 为 `79b5a1a30d68fb18dbd4051427a328f8e98549b476ba98879a24dc061ce62f8b`；本轮的独立脚本、结果和 PNG 为新增证据。
