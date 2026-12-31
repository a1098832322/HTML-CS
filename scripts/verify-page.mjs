#!/usr/bin/env node
/**
 * 浏览器验收入口（T3 / A3 集成侧）
 * ---------------------------------------------------------------------------
 * 目的：在被测的「正式游戏页面」index.html 上，用真实浏览器（Playwright + Chromium）
 * 走一遍 A3 要求的行为，证明测试用到的逻辑与页面实际运行的是同一套 src/game.mjs：
 *   1) 页面通过 ES module 导入 src/game.mjs，window.__game.api 与动态 import 到的模块实例一致；
 *   2) 原地图素材 雨夜听雨园.html 以只读 iframe 挂载并真实初始化（window.__app.ready）；
 *   3) 点「选择警」/「选择匪」→ 玩家阵营与选择一致、BOT 在敌方，DOM 同步；
 *   4) 点「推进回合」→ BOT 产生可观察行动（位置变化 + 日志 + 回合递增）；
 *   5) 点「抽象命中」→ 命中数递增、BOT HP 下降；
 *   6) 打到回合结束 → 操作按钮禁用、出现胜者横幅；
 *   7) 点「重开一局」→ 旧状态不残留，可换边再来一局。
 *
 * 依赖：Node.js 内置模块 + Playwright（动态解析，缺失时退出码 2 并打印明确说明）。
 * 用法：
 *   node scripts/verify-page.mjs
 *   PLAYWRIGHT_MODULE=<绝对路径> node scripts/verify-page.mjs
 *
 * 退出码：0 全部通过；1 有断言失败；2 环境缺少 Playwright（未执行验收）。
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const EVIDENCE_DIR = path.join(ROOT, 'docs', 'evidence');
const REPORT_PATH = path.join(EVIDENCE_DIR, 't3-page-browser-report.json');
const SHOT_PATH = path.join(EVIDENCE_DIR, 't3-page-police.png');
const MAP_FILE = '雨夜听雨园.html';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

/** 解析 Playwright：优先环境变量，其次仓库根 / 本地 scratch 安装 */
function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    path.join(ROOT, 'node_modules', 'playwright'),
    path.join(ROOT, '.scratch', 'pw', 'node_modules', 'playwright'),
  ].filter(Boolean);

  for (const dir of candidates) {
    try {
      if (!fs.existsSync(path.join(dir, 'package.json'))) continue;
      const req = createRequire(path.join(dir, 'package.json'));
      const mod = req(dir);
      if (mod && mod.chromium) return { dir, mod };
    } catch {
      // 换下一个候选
    }
  }
  return null;
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let pathname;
      try {
        pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      } catch {
        res.writeHead(400).end('bad request');
        return;
      }
      if (pathname === '/favicon.ico') {
        res.writeHead(204).end();
        return;
      }
      const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const file = path.resolve(ROOT, rel);
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
        res.writeHead(403).end('forbidden');
        return;
      }
      fs.readFile(file, (err, buf) => {
        if (err) {
          res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
          res.end(`not found: ${rel}`);
          return;
        }
        res.writeHead(200, {
          'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
          'cache-control': 'no-store',
        });
        res.end(buf);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, base: `http://127.0.0.1:${port}/` });
    });
  });
}

const steps = [];
const failures = [];
function check(name, ok, detail) {
  steps.push({ name, ok: Boolean(ok), detail: detail ?? null });
  if (!ok) failures.push({ name, detail: detail ?? null });
  const flag = ok ? 'PASS' : 'FAIL';
  console.log(`  [${flag}] ${name}${detail === undefined || detail === null ? '' : ` :: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}

/**
 * 读取战术示意板上两个标记的真实渲染几何：
 * 用于验证「BOT 仍在棋盘可视区域内活动」以及重开后站位复位，而不只是比较状态数字。
 */
async function boardGeometry(page) {
  // 标记有 .18s 的 left/top 过渡，先等过渡结束再读 rect，避免读到动画中间值
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const board = document.getElementById('board');
    const b = board.getBoundingClientRect();
    const probe = (id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      return {
        className: el.className,
        visible: r.width > 0 && r.height > 0,
        insideBoard: r.left >= b.left - 10 && r.right <= b.right + 10
          && r.top >= b.top - 10 && r.bottom <= b.bottom + 10,
        // 相对棋盘左上角的坐标：避免页面其它区块（日志/横幅）增高引起的整页位移影响比较
        center: {
          x: Math.round(r.left + r.width / 2 - b.left),
          y: Math.round(r.top + r.height / 2 - b.top),
        },
      };
    };
    return {
      board: { w: Math.round(b.width), h: Math.round(b.height) },
      player: probe('dot-player'),
      bot: probe('dot-bot'),
    };
  });
}

async function main() {
  const found = loadPlaywright();
  if (!found) {
    console.error('SKIP: 未找到 Playwright（可用 ./node_modules 或 .scratch/pw/node_modules，或设置 PLAYWRIGHT_MODULE）。');
    console.error('      浏览器验收未执行；请先安装依赖：npm i playwright && npx playwright install chromium');
    process.exitCode = 2;
    return;
  }
  const { chromium } = found.mod;
  const pwPkg = JSON.parse(fs.readFileSync(path.join(found.dir, 'package.json'), 'utf8'));
  const executablePath = chromium.executablePath();
  if (!fs.existsSync(executablePath)) {
    console.error(`SKIP: 未找到 Chromium 可执行文件：${executablePath}`);
    console.error('      请执行：npx playwright install chromium');
    process.exitCode = 2;
    return;
  }

  const { server, base } = await startServer();
  const report = {
    task: 'req-1a3b3af374c94c8a-T3 / A3 浏览器验收',
    startedAt: new Date().toISOString(),
    env: {
      node: process.version,
      platform: process.platform,
      playwright: pwPkg.version,
      playwrightModule: found.dir,
      chromium: executablePath,
      baseUrl: base,
    },
    mapFile: MAP_FILE,
    steps,
    failures,
    consoleErrors: [],
    pageErrors: [],
  };

  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('console', (m) => {
      if (m.type() === 'error') report.consoleErrors.push(m.text());
    });
    page.on('pageerror', (e) => report.pageErrors.push(String(e.message ?? e)));

    await page.goto(base + 'index.html', { waitUntil: 'load' });

    // 1) 页面就绪 + 与 src/game.mjs 是同一模块实例
    await page.waitForFunction(() => window.__game && window.__game.ready === true, null, { timeout: 30000 });
    const wired = await page.evaluate(async () => {
      const mod = await import('./src/game.mjs');
      const api = window.__game.api;
      return {
        sameInstance: ['createGame', 'advanceTurn', 'applyHit', 'restartGame', 'snapshot']
          .every((k) => mod[k] === api[k]),
        initialStateNull: window.__game.getSnapshot() === null,
        moduleUrl: [...document.querySelectorAll('script[type=module]')].length,
      };
    });
    check('页面以 ES module 导入 src/game.mjs，window.__game.api 与模块实例同一引用', wired.sameInstance, {
      sameInstance: wired.sameInstance,
      moduleScripts: wired.moduleUrl,
    });
    check('未选边时页面无对局状态', wired.initialStateNull);

    // 2) 原地图素材以只读 iframe 挂载并真实初始化
    const frameSrc = await page.getAttribute('#map-frame', 'src');
    check('原地图以只读 iframe 挂载（src 指向原素材文件）', frameSrc === MAP_FILE, { src: frameSrc });

    const mapFrame = page.frame({ url: new RegExp(encodeURI(MAP_FILE).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) })
      ?? page.frames().find((f) => decodeURI(f.url()).endsWith(MAP_FILE));
    check('iframe 已加载原地图页面', Boolean(mapFrame), { frames: page.frames().map((f) => f.url()) });

    let mapReady = false;
    let mapInfo = null;
    if (mapFrame) {
      try {
        await mapFrame.waitForFunction(() => window.__app && window.__app.ready === true, null, { timeout: 90000 });
        mapReady = true;
        mapInfo = await mapFrame.evaluate(() => (window.__app && typeof window.__app.info === 'function' ? window.__app.info() : null));
      } catch (e) {
        mapReady = false;
        mapInfo = { error: String(e.message ?? e) };
      }
    }
    check('原地图运行时初始化完成（iframe 内 window.__app.ready === true）', mapReady, mapInfo);

    // 3) 选警
    await page.click('.role-btn[data-role="police"]');
    const police = await page.evaluate(() => ({
      snap: window.__game.getSnapshot(),
      playerName: document.querySelector('#actor-player .name').textContent,
      botName: document.querySelector('#actor-bot .name').textContent,
      botTag: document.querySelector('#actor-bot .tag').textContent,
      playerClass: document.querySelector('#actor-player').className,
      botClass: document.querySelector('#actor-bot').className,
      pressed: document.querySelector('.role-btn[data-role="police"]').getAttribute('aria-pressed'),
      hitsText: document.getElementById('meta-hits').textContent,
      roundText: document.getElementById('meta-round').textContent,
    }));
    check('选择警：玩家阵营=警', police.snap.playerRole === 'police' && police.snap.players.player.role === 'police', {
      playerRole: police.snap.playerRole,
    });
    check('选择警：BOT 位于敌方（匪）', police.snap.players.bot.role === 'criminal', { botRole: police.snap.players.bot.role });
    check('选择警：DOM 同步（玩家=警 / BOT 标记为敌方）', police.playerName.includes('警') && police.botTag === 'BOT / 敌方' && police.botClass.includes('criminal'), {
      playerName: police.playerName,
      botName: police.botName,
      botTag: police.botTag,
      botClass: police.botClass,
    });
    check('选择警：选择按钮状态与局数/命中数渲染正确', police.pressed === 'true' && police.hitsText === '0' && police.roundText === '1', {
      pressed: police.pressed,
      hitsText: police.hitsText,
      roundText: police.roundText,
    });

    const geoPolice = await boardGeometry(page);
    check('选择警：战术面板上双方标记均可见且位于棋盘内（玩家=警 / BOT=匪）',
      geoPolice.player.visible && geoPolice.bot.visible
      && geoPolice.player.insideBoard && geoPolice.bot.insideBoard
      && /police/.test(geoPolice.player.className) && /criminal/.test(geoPolice.bot.className), geoPolice);

    // 4) 推进回合 → BOT 可观察行动
    const before = await page.evaluate(() => window.__game.getSnapshot());
    await page.click('#btn-advance');
    const afterAdvance = await page.evaluate(() => ({
      snap: window.__game.getSnapshot(),
      logItems: document.querySelectorAll('#log li').length,
      turnText: document.getElementById('meta-turn').textContent,
    }));
    const botMoved = before.players.bot.position.x !== afterAdvance.snap.players.bot.position.x
      || before.players.bot.position.z !== afterAdvance.snap.players.bot.position.z;
    check('推进回合：BOT 位置发生可观察变化', botMoved, {
      from: before.players.bot.position,
      to: afterAdvance.snap.players.bot.position,
    });
    check('推进回合：日志增长且页面日志条目与状态一致', afterAdvance.snap.logCount > before.logCount
      && afterAdvance.logItems === afterAdvance.snap.logCount, {
      before: before.logCount,
      after: afterAdvance.snap.logCount,
      domItems: afterAdvance.logItems,
    });
    check('推进回合：回合数递增并渲染到页面', afterAdvance.snap.turn === before.turn + 1
      && afterAdvance.turnText.startsWith(String(afterAdvance.snap.turn)), {
      turn: afterAdvance.snap.turn,
      turnText: afterAdvance.turnText,
    });

    const geoAdvanced = await boardGeometry(page);
    check('推进回合：战术面板上 BOT 标记发生可见位移且仍在棋盘内',
      geoAdvanced.bot.insideBoard && geoAdvanced.bot.visible
      && (geoAdvanced.bot.center.x !== geoPolice.bot.center.x || geoAdvanced.bot.center.y !== geoPolice.bot.center.y), {
      before: geoPolice.bot.center,
      after: geoAdvanced.bot.center,
    });

    // 5) 抽象命中 → 命中数 / HP 变化
    const beforeHit = await page.evaluate(() => window.__game.getSnapshot());
    await page.click('#btn-hit');
    const afterHit = await page.evaluate(() => ({
      snap: window.__game.getSnapshot(),
      hitsText: document.getElementById('meta-hits').textContent,
      botHpText: document.querySelector('#actor-bot .hp').textContent,
    }));
    check('抽象命中：命中数递增', afterHit.snap.hits === beforeHit.hits + 1 && afterHit.hitsText === String(afterHit.snap.hits), {
      hits: afterHit.snap.hits,
      hitsText: afterHit.hitsText,
    });
    check('抽象命中：BOT HP 下降', afterHit.snap.players.bot.hp < beforeHit.players.bot.hp, {
      before: beforeHit.players.bot.hp,
      after: afterHit.snap.players.bot.hp,
      hpText: afterHit.botHpText,
    });

    // 6) 打到回合结束
    let guard = 0;
    while (guard < 200) {
      const st = await page.evaluate(() => window.__game.getSnapshot());
      if (st.phase !== 'playing') break;
      await page.click('#btn-hit');
      guard += 1;
    }
    const over = await page.evaluate(() => ({
      snap: window.__game.getSnapshot(),
      banner: document.getElementById('banner').textContent,
      phaseText: document.getElementById('meta-phase').textContent,
      advanceDisabled: document.getElementById('btn-advance').disabled,
      hitDisabled: document.getElementById('btn-hit').disabled,
      restartDisabled: document.getElementById('btn-restart').disabled,
    }));
    check('对局进入结束状态并显示胜者横幅', over.snap.phase === 'round-over' && over.banner.length > 0 && over.phaseText === '已结束', {
      phase: over.snap.phase,
      winner: over.snap.winner,
      banner: over.banner,
    });
    check('结束后推进/命中按钮禁用、重开可用', over.advanceDisabled && over.hitDisabled && !over.restartDisabled, {
      advanceDisabled: over.advanceDisabled,
      hitDisabled: over.hitDisabled,
      restartDisabled: over.restartDisabled,
    });
    await page.screenshot({ path: SHOT_PATH, fullPage: false });

    // 7) 重开：旧状态不残留
    const freshRef = await page.evaluate(() => window.__game.api.snapshot(window.__game.api.createGame({ playerRole: 'police' })));
    await page.click('#btn-restart');
    const restarted = await page.evaluate(() => ({
      snap: window.__game.getSnapshot(),
      logItems: document.querySelectorAll('#log li').length,
      banner: document.getElementById('banner').textContent,
      hitsText: document.getElementById('meta-hits').textContent,
      advanceDisabled: document.getElementById('btn-advance').disabled,
    }));
    check('重开：阶段回到进行中、回合/命中/日志复位', restarted.snap.phase === 'playing'
      && restarted.snap.turn === 1 && restarted.snap.hits === 0 && restarted.snap.logCount === 0
      && restarted.logItems === 0 && restarted.hitsText === '0' && restarted.advanceDisabled === false, {
      phase: restarted.snap.phase,
      turn: restarted.snap.turn,
      hits: restarted.snap.hits,
      logCount: restarted.snap.logCount,
      domLogItems: restarted.logItems,
    });
    check('重开：胜者清空、横幅清空', restarted.snap.winner === null && restarted.banner === '', {
      winner: restarted.snap.winner,
      banner: restarted.banner,
    });
    check('重开：双方 HP 与站位与全新一局一致（无旧状态残留）',
      restarted.snap.players.player.hp === freshRef.players.player.hp
      && restarted.snap.players.bot.hp === freshRef.players.bot.hp
      && JSON.stringify(restarted.snap.players.player.position) === JSON.stringify(freshRef.players.player.position)
      && JSON.stringify(restarted.snap.players.bot.position) === JSON.stringify(freshRef.players.bot.position),
      {
        restarted: { hp: restarted.snap.players, },
        freshHp: { player: freshRef.players.player.hp, bot: freshRef.players.bot.hp },
      });
    check('重开：局数递增（第 2 局）', restarted.snap.round === 2, { round: restarted.snap.round });

    const geoRestart = await boardGeometry(page);
    check('重开：战术面板站位复位（玩家/BOT 标记回到初始像素位置，双方均在棋盘内）',
      geoRestart.player.insideBoard && geoRestart.bot.insideBoard
      && geoRestart.player.center.x === geoPolice.player.center.x
      && geoRestart.player.center.y === geoPolice.player.center.y
      && geoRestart.bot.center.x === geoPolice.bot.center.x
      && geoRestart.bot.center.y === geoPolice.bot.center.y, {
      initialPlayer: geoPolice.player.center,
      afterRestartPlayer: geoRestart.player.center,
      initialBot: geoPolice.bot.center,
      afterRestartBot: geoRestart.bot.center,
    });

    // 8) 换边：选择匪
    await page.click('.role-btn[data-role="criminal"]');
    const criminal = await page.evaluate(() => ({
      snap: window.__game.getSnapshot(),
      playerName: document.querySelector('#actor-player .name').textContent,
      playerClass: document.querySelector('#actor-player').className,
      dotPlayerClass: document.getElementById('dot-player').className,
      dotBotClass: document.getElementById('dot-bot').className,
      pressed: document.querySelector('.role-btn[data-role="criminal"]').getAttribute('aria-pressed'),
      policePressed: document.querySelector('.role-btn[data-role="police"]').getAttribute('aria-pressed'),
    }));
    check('换边选择匪：玩家=匪、BOT=警', criminal.snap.playerRole === 'criminal'
      && criminal.snap.players.player.role === 'criminal' && criminal.snap.players.bot.role === 'police', {
      playerRole: criminal.snap.playerRole,
      botRole: criminal.snap.players.bot.role,
    });
    check('换边选择匪：DOM 与按钮状态同步', criminal.playerName.includes('匪')
      && criminal.playerClass.includes('criminal')
      && criminal.dotPlayerClass.includes('criminal') && criminal.dotBotClass.includes('police')
      && criminal.pressed === 'true' && criminal.policePressed === 'false', {
      playerName: criminal.playerName,
      dotPlayerClass: criminal.dotPlayerClass,
      dotBotClass: criminal.dotBotClass,
    });

    // 9) 换边后仍能推进并可打完
    await page.click('#btn-advance');
    await page.click('#btn-hit');
    const criminalPlayed = await page.evaluate(() => window.__game.getSnapshot());
    check('换边后推进与命中依然生效（新一局独立运行）', criminalPlayed.turn >= 2 && criminalPlayed.hits === 1 && criminalPlayed.logCount > 0, {
      turn: criminalPlayed.turn,
      hits: criminalPlayed.hits,
      logCount: criminalPlayed.logCount,
    });

    // 10) 运行期错误
    check('页面无未捕获异常', report.pageErrors.length === 0, report.pageErrors);
    const realConsoleErrors = report.consoleErrors.filter((t) => !/WebGL|THREE|GL_INVALID|swiftshader/i.test(t));
    check('页面无非渲染类 console error', realConsoleErrors.length === 0, realConsoleErrors);
  } finally {
    await browser.close();
    server.close();
  }

  report.finishedAt = new Date().toISOString();
  report.passCount = steps.filter((s) => s.ok).length;
  report.failCount = failures.length;
  report.ok = failures.length === 0;

  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(`\n${report.ok ? 'ALL PASS' : 'FAILED'}: ${report.passCount}/${steps.length} 通过，报告写入 ${path.relative(ROOT, REPORT_PATH)}`);
  if (fs.existsSync(SHOT_PATH)) console.log(`截图：${path.relative(ROOT, SHOT_PATH)}`);
  process.exitCode = report.ok ? 0 : 1;
}

main().catch((e) => {
  console.error('浏览器验收脚本异常终止：', e);
  process.exitCode = 1;
});
