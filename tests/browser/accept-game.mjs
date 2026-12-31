import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const scenario = process.argv[2] === '--scenario' ? process.argv[3] : '';
if (!['map', 'factions'].includes(scenario)) { console.error('用法: node tests/browser/accept-game.mjs --scenario map|factions'); process.exit(2); }
const root = resolve(process.cwd());
const types = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(root + sep)) throw new Error('invalid path');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }); res.end(data);
  } catch { res.writeHead(404); res.end('Not Found'); }
});
let browser;
try {
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const base = `http://127.0.0.1:${server.address().port}/`;
  async function open() {
    const context = await browser.newContext(); const page = await context.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
    page.on('requestfailed', r => errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
    page.on('response', r => { if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`); });
    await page.goto(base + 'index.html', { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__game?.ready, null, { timeout: 30000 });
    return { context, page, errors };
  }
  if (scenario === 'map') {
    const { page, errors, context } = await open();
    assert.equal(await page.locator('#map-frame').getAttribute('src'), '雨夜听雨园.html', '正式页面未引用原地图');
    const frame = page.frameLocator('#map-frame');
    await frame.locator('canvas').first().waitFor({ state: 'visible', timeout: 60000 });
    await page.waitForTimeout(3000);
    const initError = await page.locator('#map-frame').evaluate(el => String(el.contentWindow.__initError || ''));
    assert.equal(initError, '', `原图初始化异常: ${initError}`);
    assert.deepEqual(errors, [], '页面运行或资源加载异常');
    await page.waitForFunction(() => window.__game.getScene().mapReady && window.__game.getScene().adapterReady, null, { timeout: 60000 });
    const info = await page.locator('#map-frame').evaluate(el => el.contentWindow.__app.info());
    assert.ok(info.verts.main > 0 && info.verts.ground > 0, '原图场景或地面几何为空');
    assert.equal(info.glError, 0, '原图 WebGL 错误');
    await page.locator('[data-role="police"]').click();
    const before = await page.evaluate(() => window.__game.getScene());
    await page.locator('#btn-forward').click();
    const after = await page.evaluate(() => window.__game.getScene());
    assert.notDeepEqual(after.playerPosition, before.playerPosition, '页面操作未改变玩家坐标');
    assert.notDeepEqual(after.cam, before.cam, '玩家移动未驱动原图相机');
    assert.ok(after.playerMarker, '玩家投影标记不存在');
    const actualCam = await page.locator('#map-frame').evaluate(el => el.contentWindow.__app.info().cam);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(actualCam.pos[i] - after.cam.eye[i]) < 0.001, '原图相机与对局相机不一致');
    assert.deepEqual(errors, [], '页面运行或资源加载异常');
    // 几何顶点数和相机变化不能证明特定源图锚点实际渲染。
    assert.fail('map: 原图几何与玩家驱动相机已检查，但缺少渲染画面中源图锚点的独立核验，A4 未完成');
    await context.close();
  } else {
    for (const role of ['police', 'criminal']) {
      try {
        const { context, page, errors } = await open();
        await page.locator(`[data-role="${role}"]`).click();
        let state = await page.evaluate(() => window.__game.getState());
        assert.equal(state.playerRole, role); assert.equal(state.botRole, role === 'police' ? 'criminal' : 'police');
        assert.equal(await page.locator(`[data-role="${role}"]`).getAttribute('aria-pressed'), 'true');
        assert.match(await page.locator('#actor-player .name').innerText(), role === 'police' ? /警/ : /匪/);
        assert.match(await page.locator('#actor-bot .name').innerText(), role === 'police' ? /匪/ : /警/);
        await page.waitForFunction(() => window.__game.getScene().mapReady && window.__game.getScene().adapterReady, null, { timeout: 60000 });
        const initial = structuredClone(state);
        const sceneBefore = await page.evaluate(() => window.__game.getScene());
        await page.locator('#btn-advance').click(); state = await page.evaluate(() => window.__game.getState());
        const sceneAfter = await page.evaluate(() => window.__game.getScene());
        assert.notDeepEqual(sceneAfter.botPosition, sceneBefore.botPosition, 'BOT 场景坐标未改变');
        assert.deepEqual(sceneAfter.botPosition, state.actors.bot.position, 'BOT 场景坐标与对局状态不一致');
        assert.notDeepEqual(state.actors.bot.position, initial.actors.bot.position, 'BOT 未移动');
        assert.ok(state.log.some(x => x.actor === 'bot' && x.type === 'move')); assert.match(await page.locator('#log').innerText(), /BOT 移动/);
        const hp = state.actors.bot.hp;
        await page.locator('#btn-hit').click(); state = await page.evaluate(() => window.__game.getState());
        assert.equal(state.actors.bot.hp, hp - 1); assert.ok(state.hits > 0); assert.match(await page.locator('#log').innerText(), /玩家命中/);
        while (state.phase === 'playing') { await page.locator('#btn-hit').click(); state = await page.evaluate(() => window.__game.getState()); }
        assert.equal(state.winner, role); assert.match(await page.locator('#meta-phase').innerText(), /已结束/); assert.match(await page.locator('#banner').innerText(), /胜者/);
        await page.locator('#btn-restart').click(); const reset = await page.evaluate(() => window.__game.getState());
        assert.equal(reset.phase, 'playing'); assert.equal(reset.round, state.round + 1); assert.equal(reset.hits, 0); assert.equal(reset.log.length, 0); assert.equal(reset.actors.bot.hp, initial.actors.bot.hp); assert.deepEqual(reset.actors.bot.position, initial.actors.bot.position);
        assert.deepEqual(errors, [], '页面运行或资源加载异常'); await context.close(); console.log(`PASS factions/${role}`);
      } catch (e) { throw new Error(`factions/${role}: ${e.stack || e}`); }
    }
    assert.fail('factions: 抽象对局检查通过，但未验证玩家及敌方 BOT 在原地图渲染场景内对战，A5 未完成');
  }
  console.log(`PASS ${scenario}`);
} catch (e) { console.error(`FAIL ${scenario}: ${e.stack || e}`); process.exitCode = 1; }
finally { if (browser) await browser.close(); await new Promise(ok => server.close(ok)); }
