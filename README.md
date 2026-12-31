# 雨夜听雨园：浏览器验收

## 当前状态
正式页面为工作区根目录 `index.html`，通过 iframe 引用原始 `雨夜听雨园.html`，玩家位置驱动原图相机并叠加角色标记。攻击仍为抽象命中；渲染画面中的源图锚点和场景内 BOT 对战尚未验证。两个验收命令因此保守失败，不应将抽象对局断言通过视为完整集成通过。本次复验见 `README-progress-3-f3b6f675-fa8.md`。

## 环境与安装
在工作区根目录 `D:\workspace\html-cs` 执行，要求 Node.js 和 npm；本次使用 Node.js 24.18.0、npm 12.2.3。依赖版本由 `package-lock.json` 锁定，联网执行：

```sh
npm ci
npx playwright install chromium
```

Chromium 下载需要网络与磁盘空间；Linux 环境可能需要额外系统库，参阅 Playwright 官方安装说明。依赖安全审计及漏洞处置待确认。

## 启动正式页面
安装 Python 3 后，在根目录执行 `python -m http.server 8000`，浏览器访问 `http://127.0.0.1:8000/index.html`；请勿直接用 file 协议打开 ES 模块页面。验收脚本则自行启动临时本地服务，无需预先启动此服务。

## 验收
```sh
node tests/browser/accept-game.mjs --scenario map
node tests/browser/accept-game.mjs --scenario factions
```

退出码 0 表示脚本现有断言通过，1 表示断言、浏览器、资源或运行失败，2 表示场景参数错误。输出包含失败场景及错误信息。当前 map 脚本检查玩家移动及原图相机后，因缺少渲染画面中源图锚点的独立核验而失败；factions 检查抽象对局后也会因尚未验证真实地图内对战而失败。修复正式页面集成并完善这些断言后，才可用两条命令作为完整 A4/A5 验收。
