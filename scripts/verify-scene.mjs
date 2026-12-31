/**
 * T3 自验脚本：正式页面 index.html 的原图场景接入（玩家/BOT 是否真的在原地图渲染场景内）
 * ---------------------------------------------------------------------------
 * 与 T4 的 tests/browser/accept-game.mjs 分开：本脚本只验证 T3 自己的产物
 * （index.html / src/game.mjs）是否把玩家控制、角色位置与移动接入了原图渲染场景。
 *
 * 运行：node scripts/verify-scene.mjs
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const root = resolve(process.cwd());
const types = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(root + sep)) throw new Error('invalid path');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not Found');
  }
});

const report = { steps: [], ok: false };
let browser;

try {
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const base = `http://127.0.0.1:${server.address().port}/`;
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`); });

  await page.goto(base + 'index.html', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__game?.ready, null, { timeout: 30000 });

  // 1) 原图场景就绪
  await page.waitForFunction(() => window.__game.getScene().mapReady === true, null, { timeout: 90000 });
  await page.waitForFunction(() => {
    const s = window.__game.getScene();
    return s.adapterReady === true || !!s.adapterError;
  }, null, { timeout: 60000 });
  const scene0 = await page.evaluate(() => window.__game.getScene());
  assert.equal(scene0.mapError, '', `原图初始化异常: ${scene0.mapError}`);
  assert.equal(scene0.adapterReady, true, `可活动区域适配器未就绪: ${scene0.adapterError}`);
  report.steps.push({ step: '原图场景就绪', mapReady: scene0.mapReady, adapterReady: scene0.adapterReady });

  // 2) 原图 canvas 可见、无初始化错误
  const frame = page.frameLocator('#map-frame');
  await frame.locator('canvas').first().waitFor({ state: 'visible', timeout: 60000 });
  const initError = await page.locator('#map-frame').evaluate((el) => String(el.contentWindow.__initError || ''));
  assert.equal(initError, '', `原图初始化异常: ${initError}`);
  report.steps.push({ step: '原图 canvas 可见且无 __initError' });

  // 3) 选边后相机真的被写入原图场景（说明玩家位置进入了原图渲染）
  await page.locator('[data-role="police"]').click();
  const scene1 = await page.evaluate(() => window.__game.getScene());
  assert.ok(scene1.cam, '选边后未向原图写入相机参数');
  const d1 = Math.hypot(scene1.cam.eye[0] - scene1.playerPosition.x, scene1.cam.eye[2] - scene1.playerPosition.z);
  assert.ok(d1 > 1 && d1 < 12, `相机未跟随玩家（水平距离 ${d1}）`);
  report.steps.push({ step: '选边后相机跟随玩家', camEye: scene1.cam.eye, player: scene1.playerPosition });

  // 4) 原图相机参数与宿主一致（读回原图 __app.info()）
  const camInfo = await page.locator('#map-frame').evaluate((el) => el.contentWindow.__app.info().cam);
  assert.ok(
    Math.abs(camInfo.pos[0] - scene1.cam.eye[0]) < 1e-6 && Math.abs(camInfo.pos[2] - scene1.cam.eye[2]) < 1e-6,
    '原图实际相机与宿主写入的相机不一致',
  );
  report.steps.push({ step: '原图实际相机与宿主写入一致', camInfoPos: camInfo.pos });

  // 5) 玩家在原图场景内移动：世界坐标 + 相机 + 场景标记同步变化
  const before = await page.evaluate(() => window.__game.getScene());
  await page.locator('#btn-forward').click();
  const after = await page.evaluate(() => window.__game.getScene());
  assert.notDeepEqual(after.playerPosition, before.playerPosition, '玩家未在原图场景内移动');
  assert.notDeepEqual(after.cam.eye, before.cam.eye, '玩家移动后原图相机未跟随');
  assert.ok(after.playerMarker, '玩家标记未投影到场景画面');
  // 相机刚性跟随玩家，玩家标记在画面上位置固定；BOT 标记应因相机平移产生视差位移，
  // 这证明标记是"按世界坐标投影到原图相机"，而不是固定贴图。
  assert.ok(after.botMarker, 'BOT 标记未投影到场景画面');
  assert.ok(
    after.botMarker.left !== before.botMarker.left || after.botMarker.top !== before.botMarker.top,
    'BOT 场景标记未随玩家移动产生视差位移（投影未接入原图相机）',
  );
  report.steps.push({
    step: '玩家在原图场景内移动',
    from: before.playerPosition,
    to: after.playerPosition,
    botMarker: { before: before.botMarker, after: after.botMarker },
  });

  // 6) BOT 也在原图场景内：推进回合后 BOT 世界坐标与场景标记变化
  const botBefore = await page.evaluate(() => window.__game.getScene());
  await page.locator('#btn-advance').click();
  const botAfter = await page.evaluate(() => window.__game.getScene());
  assert.notDeepEqual(botAfter.botPosition, botBefore.botPosition, 'BOT 未在原图场景内移动');
  assert.ok(botAfter.botMarker, 'BOT 标记未投影到场景画面');
  report.steps.push({ step: 'BOT 在原图场景内行动', from: botBefore.botPosition, to: botAfter.botPosition });

  // 7) 匪阵营路径同样成立 + 重开后场景回到出生点
  await page.locator('[data-role="criminal"]').click();
  const crim = await page.evaluate(() => window.__game.getScene());
  assert.equal(crim.playerPosition.x, 0, '切换匪后玩家未回到出生点');
  await page.locator('#btn-turn-right').click();
  const turned = await page.evaluate(() => window.__game.getScene());
  assert.notEqual(turned.yaw, crim.yaw, '转向未生效');
  assert.notDeepEqual(turned.cam.eye, crim.cam.eye, '转向后原图相机未更新');
  report.steps.push({ step: '匪阵营路径 + 转向生效', yaw: turned.yaw });

  assert.deepEqual(errors, [], '页面运行或资源加载异常');
  report.steps.push({ step: '无页面运行/资源加载异常' });
  report.ok = true;
  console.log(JSON.stringify(report, null, 2));
  await context.close();
} catch (err) {
  report.error = String(err && err.stack || err);
  console.log(JSON.stringify(report, null, 2));
  console.error(`FAIL verify-scene: ${err && err.stack || err}`);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await new Promise((ok) => server.close(ok));
}
