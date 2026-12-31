# T1 · 第 4 次返修验证

上轮归档 4 个文件与工作区逐字节相同，保留原图、旧入口与现有实现。新版 SHA-256：`79b5a1a30d68fb18dbd4051427a328f8e98549b476ba98879a24dc061ce62f8b`；蓝本 SHA-256：`b8e1856c2a4059a88936c9d9dbf2f8f471396e8c2227ae6168f5154ee5c02cd3`。

已目视复核归档的初始截图：白色准星覆盖街道上可见 BOT 上胸，无墙遮挡。第 4 次的 A1 逐模块比对、A2/A3 正式命令及 A3 本次初始帧待补。

## A2 · 第 4 次正式命令通过

在团队根目录原样运行 [固定报告 §A2](map-asset-review.md#a2--初次及最终版均通过) 的获批命令，退出 0、无输出。证据入口 `game.html?seed=42`：原始字节摘要一致；按 W 后真实 Canvas 和坐标均变化；地图阻挡触发，保持 W 再过 250 ms 总坐标差小于 0.05，阻挡仍为真。第 4 次 A3 正式命令、初始帧尚待补齐。

## A1 · 通过：原图、边界与实际接线

原 HTML → 新版逐字匹配（原行段在新版唯一定位）：4158–4159 → 4268–4269；4174–4178 → 4284–4288；4329–4334 → 4443–4448；4360–4382 → 4474–4496。园区西墙 `x=-20.2`、北墙 `z=-20.2`，东墙 `x=-3.5`、月洞门中心 `z=-7.6`，代理名义留口 `z=-8.6..-6.6`。便利店最西 `x=5.5`，在园区以东；斜切边两端为 `(7.7,0)`、`(5.5,-2.2)`，两段代理名义留门约 1.6，并保留外墙、货架和收银台。玩家半径 0.32；边界来自人工碰撞代理，不是逐三角网求交。

```js
// 雨夜听雨园.html — 原构造
4158   whiteWall(b, -20.2, -0.5, -20.2, -20.2, gy, 2.7, 0.28);
4159   whiteWall(b, -20.2, -20.2, -3.5, -20.2, gy, 2.7, 0.28);
4174   b.pushMat(M4.trs(-3.5, 0, -7.6, 0, Math.PI/2, 0));
4175   moonGateWall(b, 0, 0, 6.4, gy + 2.65, 1.12, gy);
4176   b.pop();
4177   // Tall white wall segments north of moon gate along east boundary + leak windows
4178   whiteWall(b, -3.5, -10.8, -3.5, -20.2, gy, 2.65, 0.28);
4329 function buildConvenience(b, gb, gGround) {
4330   const yF = 0.13, ceilY = 3.32;
4331   const poly = [[5.5, -6.8], [12.5, -6.8], [12.5, 0], [7.7, 0], [5.5, -2.2]];
4332   // interior raised floor slab (zone 3 glossy tile)
4333   b.extrudePoly(poly, 0.04, yF - 0.005, { col: C('#d9d5cb'), param: 0.4 });
4334   addFlatPoly(gGround, poly, yF, { mode: 3 });
4360   // Walls behind (opaque outer building envelope) except glass fronts:
4361   // North wall (z=-6.8), East wall (x=12.5), upper bulkheads, lower window sills, pillars
4362   b.box(9.0, 1.7, -6.74, 7.0, 3.3, 0.14, { col: C('#d8d5ce'), param: 0.8 }); // north wall (indoor side warm cream)
4363   b.box(12.44, 1.7, -3.4, 0.14, 3.3, 6.8, { col: C('#e2dfd6'), param: 0.8 }); // east wall
```

```js
// game.html — 实际构造、渲染、碰撞与移动接线
4268   whiteWall(b, -20.2, -0.5, -20.2, -20.2, gy, 2.7, 0.28);
4269   whiteWall(b, -20.2, -20.2, -3.5, -20.2, gy, 2.7, 0.28);
4284   b.pushMat(M4.trs(-3.5, 0, -7.6, 0, Math.PI/2, 0));
4285   moonGateWall(b, 0, 0, 6.4, gy + 2.65, 1.12, gy);
4286   b.pop();
4287   // Tall white wall segments north of moon gate along east boundary + leak windows
4288   whiteWall(b, -3.5, -10.8, -3.5, -20.2, gy, 2.65, 0.28);
4443 function buildConvenience(b, gb, gGround) {
4444   const yF = 0.13, ceilY = 3.32;
4445   const poly = [[5.5, -6.8], [12.5, -6.8], [12.5, 0], [7.7, 0], [5.5, -2.2]];
4446   // interior raised floor slab (zone 3 glossy tile)
4447   b.extrudePoly(poly, 0.04, yF - 0.005, { col: C('#d9d5cb'), param: 0.4 });
4448   addFlatPoly(gGround, poly, yF, { mode: 3 });
6962   drawBatch(mainGPU, progMesh);
6963   if (typeof drawBotsPass === 'function') drawBotsPass(VP, camCur.pos, W, H);
7107   buildGarden(mainBatch, glassBatch, groundBatch, waterBatch);
7108   buildConvenience(mainBatch, glassBatch, groundBatch);
7219   const STEP_MAX = 0.30;   // 台阶容差
7220 
7234   block(-20.34, -20.06, -20.2, -0.5, 0, 2.92, 'garden-west-wall');
7235   block(-20.2, -3.5, -20.34, -20.06, 0, 2.92, 'garden-north-wall');
7236   block(-3.64, -3.36, -20.2, -10.8, 0, 2.87, 'garden-east-wall-n');
7237   // 4 月洞门墙（x∈[-3.9,-3.1] 且 |z+7.6|≤1.0 留通行廊，实现为 2 段 AABB）
7238   block(-3.64, -3.36, -10.8, -8.6, 0, 2.87, 'moon-gate-wall-a');
7239   block(-3.64, -3.36, -6.6, -4.4, 0, 2.87, 'moon-gate-wall-b');
7269   // 15 便利店外墙（轮廓 [[5.5,-6.8],[12.5,-6.8],[12.5,0],[7.7,0],[5.5,-2.2]]）
7270   block(5.5, 12.5, -6.8, -6.66, 0, 3.0, 'conv-north');
7271   block(12.36, 12.5, -6.8, 0, 0, 3.0, 'conv-east');
7272   block(7.7, 12.5, -0.14, 0, 0, 3.0, 'conv-south-glass');
7273   block(5.5, 5.64, -6.8, -2.2, 0, 3.0, 'conv-west');
7274   // 16 便利店斜切入口：门洞 1.6m 居中（中心（6.6,-1.1））→ 两侧斜墙 SEG
7275   seg(7.7, 0, 7.166, -0.534, 0.07, 0, 3.0, 'conv-diag-a');
7276   seg(6.034, -1.666, 5.5, -2.2, 0.07, 0, 3.0, 'conv-diag-b');
7277   // 17 便利店货架 / 收银台（室内掩体，落于 x∈[6.0,11.6] × z∈[-6.3,-1.4]）
7278   block(6.3, 9.0, -4.6, -4.2, 0, 1.5, 'conv-shelf-a');
7279   block(9.6, 11.4, -4.6, -4.2, 0, 1.5, 'conv-shelf-b');
7280   block(8.0, 8.4, -3.4, -1.8, 0, 1.5, 'conv-shelf-c');
7281   block(10.6, 11.4, -1.8, -1.4, 0, 1.05, 'conv-counter');
7364   function blocked(x, z, r) {
7365     const rad = r === undefined ? RADIUS : r;
7366     if (x < -BOUND + rad || x > BOUND - rad || z < -BOUND + rad || z > BOUND - rad) return true;
7367     for (let i = 0; i < AABB.length; i++) if (pointInCollider(AABB[i], x, z, rad)) return true;
7368     for (let i = 0; i < CIRCLE.length; i++) if (pointInCollider(CIRCLE[i], x, z, rad)) return true;
7369     for (let i = 0; i < SEG.length; i++) if (pointInCollider(SEG[i], x, z, rad)) return true;
7370     return false;
7371   }
7671   // 轴分离 + 台阶容差碰撞
7672   function tryMove(nx, nz) {
7673     S.blockedByMap = false;
7674     const stepOk = (tx, tz) => {
7675       if (ARENA.blocked(tx, tz, RADIUS)) { S.blockedByMap = true; return false; }
7676       const gyNew = ARENA.groundY(tx, tz);
7677       const rise = gyNew - S.y;
7678       if (rise > ARENA.STEP_MAX && S.vy <= 0.01) return false;
7679       return true;
7680     };
7681     let movedX = false, movedZ = false;
7682     if (nx !== S.x && stepOk(nx, S.z)) { S.x = nx; movedX = true; }
7683     if (nz !== S.z && stepOk(S.x, nz)) { S.z = nz; movedZ = true; }
9430     HUD.init();
9431 
9432     await stage(() => {}, '正在调配雨夜霓虹与匾额色彩…');
9433     await stage(() => { buildAllSceneGeometry(); }, '正在烘焙环境光与雨幕光锥…');
```

### 源码比对结果

Python 3 实读 15 个旧模块，以旧模块首行在 `<script>` 中唯一定位，匹配行至闭合标签、首尾仅去 LF，与旧模块按字节比较；改造项用 `SequenceMatcher(autojunk=False)` 统计一致行，表中哈希针对归一后的实际内联块。原图列判断旧模块字节串是否出现在蓝本中。旧入口 `<style>` 与新版逐字相同，复用 UI 并独立接线。

| 旧模块 | 新版行 | 比对 | 原图逐字定位 | 复用用途 | 新版块 SHA-256 |
|---|---:|---|---|---|---|
| `game/10_core.js` | 288–1004 | 原样 | 是 | 数学/纹理 | `2c69e45aaa3a5b61600780cf007ecfb189abf263ebe1312e4244d033b689341d` |
| `game/11_geometry.js` | 1012–1764 | 原样 | 是 | 几何 | `802bf03b024aef4c904af02b4ca4f2c89d2dd7c25491cdf8e720f506f3074c28` |
| `game/12_shaders.js` | 1772–2599 | 原样 | 是 | 着色器 | `7b71248b2d9fc004af0690ab84cd194834377fa59c34c226e13f491402203918` |
| `game/13_props.js` | 2607–3844 | 原样 | 是 | 道具库 | `50c2156192fa8f569ce46376ebc0b3bb299c6b6d8f84b53ec49dde311be1ea2f` |
| `game/14_garden.js` | 3852–4373 | 原样 | 是 | 园区 | `ea782b4d23026f8611d909c4243a98498b916ce905ec57d6efaff698696770e6` |
| `game/15_convenience.js` | 4381–5127 | 原样 | 是 | 便利店 | `5d870798e91c78d72e29a20705bdb7c43019087499e0fffd52f508af2c0fbd4b` |
| `game/16_shops.js` | 5135–5824 | 原样 | 是 | 沿街店铺 | `675498364021e20fb076d30d4487389249c2b69d33ac43015d0fc4bc89da65d0` |
| `game/17_streetlife.js` | 5832–6569 | 原样 | 是 | 街景 | `19e5b9e0c874737add5ec9ea59861024c8c022528acb532d226241fc64c25101` |
| `game/18_engine.js` | 6576–7206 | 改造，保留 630 行 | — | 装配/WebGL | `ea7f24f01a9671024ecf045f8401a5b8ff295b1595c979a872067f4e5cb2f2da` |
| `game/20_arena.js` | 7211–7580 | 原样 | — | 碰撞/路网 | `e10759829fdcfd09a071fc2d97afa0dad47f81b132fdf776ed82557381e769bf` |
| `game/21_player.js` | 7608–7876 | 改造，保留 256 行 | — | 移动/命中 | `bac0430dfe056321e09e81aaae2acfdcc2b19b59cf4d4deaef43793be1eacc99` |
| `game/22_bots.js` | 7880–8393 | 改造，保留 509 行 | — | BOT 绘制/寻路 | `5006f88000aa34c0f57856f3ab1c264e4f7b6d119ee725ca0ec56933cb6082ed` |
| `game/23_rounds.js` | 8397–8920 | 改造，保留 516 行 | — | 回合模拟 | `0fc93b9983f14a74226bb4882cb83de8d74c3381cfcc38e37e907a1ff698745c` |
| `game/24_hud.js` | 8924–9197 | 原样 | — | HUD | `60ba8c3a95b42310ce48541688472a9613aad6ef3a74d321685fe89ea474eb46` |
| `game/26_boot.js` | 9201–9456 | 改造，保留 240 行 | — | 启动/键鼠 | `59887935c169cfdbe7e440194718b2deff293e9d9ffd271a21e6bb3c3ffca42b` |

旧工具不作为运行依赖或替代验收：`tools/doc_check.mjs`, `tools/probe_aim.mjs`, `tools/probe_balance.mjs`, `tools/probe_file_url.mjs`, `tools/probe_fps.mjs`, `tools/probe_hit.mjs`, `tools/probe_input.mjs`, `tools/split_blueprint.mjs`, `tools/verify_cdp.mjs`。其中抽取工具仅保留参考，不执行对旧文件的重写。

## A3 · 第 4 次正式命令通过

在团队根目录原样运行 [固定报告 §A3](map-asset-review.md#a3--初次及最终版均通过) 的获批命令，退出 0、无输出。证据入口 `game.html?seed=43`：BOT 先主动命中玩家；视口中心左键射击使 `botHp=0`、`round=won`；点击重开恢复双方初始生命和 `playing`。此命令并不检查画面可见性；由下列初始帧补证。

补证采集：Chromium `136.0.7103.25`，Playwright 直接打开 `file://…/game.html?seed=43`，点击 `start`，等待 `mapReady && round === "playing"` 后调用 `page.screenshot()`。没有移动、瞄准或射击输入。截图前后状态相同：`(x,z)=(14,4.5)`、`hp=100`、`botHp=60`、`round=playing`。1280×720 原帧：[第 4 次 PNG](evidence/A3-seed43-initial-viewport-attempt4.png)；SHA-256 `f3295e8312002d16b1b4b798fd6d7f8c988c4388c088081a53a1f0d44d8c8613`。

**本轮原帧已目视复核：** BOT 正面站在黄线中央，整个人形清楚可见，无墙体遮挡；视口中心 `(640,360)` 的白色准星覆盖 BOT 上胸。采集只读取游戏状态与像素；正式命令仍独立验证 BOT 首次命中、中心点击获胜和真实按钮重开。

**最终状态：** A1、A2、A3 均已验证。跨浏览器、低配性能和实体设备的指针锁定体验未验证。
