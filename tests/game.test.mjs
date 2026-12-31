/**
 * T3 / A3 回归测试：正式页面共用的单人 BOT 对局逻辑
 * ---------------------------------------------------------------------------
 * 覆盖验收项 A3：
 *  1) 正式页面（index.html）与测试使用同一份 src/game.mjs（静态导入核对 + 导出名核对）；
 *  2) 分别选择警 / 匪时，玩家阵营与选择一致、BOT 位于敌方阵营；
 *  3) 推进对局后 BOT 产生可观察行动（位置变化 + 日志条目）；
 *  4) 抽象命中可改变回合状态（HP / 命中计数 / 回合结束与胜者）；
 *  5) 回合结束可重开，且旧状态不会残留（冻结旧状态做结构化比对）。
 *
 * 运行：node --test tests/game.test.mjs
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

import * as game from '../src/game.mjs';

const {
  ROLE,
  PHASE,
  createGame,
  advanceTurn,
  applyHit,
  movePlayer,
  restartGame,
  isRoundOver,
  actorOfRole,
  snapshot,
  distance,
  enemyOf,
} = game;

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const indexPath = join(root, 'index.html');
const mapHtmlPath = join(root, '雨夜听雨园.html');

function readIndexHtml() {
  assert.ok(existsSync(indexPath), `正式页面缺失：${indexPath}`);
  return readFileSync(indexPath, 'utf8');
}

/** 把一局推进到「回合结束」，返回结束态与过程记录 */
function playUntilRoundOver(initial) {
  let state = initial;
  let guard = 0;
  while (!isRoundOver(state)) {
    const player = state.actors.player;
    // 每回合先由玩家抽象命中一次，保证可主动结束回合
    state = applyHit(state, { attacker: 'player', damage: 1 });
    if (isRoundOver(state)) break;
    state = advanceTurn(state);
    if (state.actors.player === player) break;
    guard += 1;
    assert.ok(guard < 50, '推进回合时出现死循环：回合状态未收敛');
  }
  return state;
}

// ---------------------------------------------------------------------------
// 1. 正式页面接入同一套逻辑与原始地图素材
// ---------------------------------------------------------------------------

test('正式页面 index.html 通过 ES module 导入 src/game.mjs，并调用本模块导出的 API', () => {
  const html = readIndexHtml();
  const importMatch = html.match(/import\s*\{([\s\S]*?)\}\s*from\s*['"]\.\/src\/game\.mjs['"]/);
  assert.ok(importMatch, 'index.html 未从 ./src/game.mjs 导入游戏逻辑');

  const imported = importMatch[1]
    .split(',')
    .map((piece) => piece.trim().split(/\s+as\s+/)[0].trim())
    .filter(Boolean);
  assert.ok(imported.length >= 4, `index.html 导入的 API 过少：${imported.join(', ')}`);

  for (const name of imported) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(game, name),
      `index.html 导入了 src/game.mjs 未导出的 ${name}`,
    );
    assert.equal(typeof game[name] !== 'undefined', true, `${name} 在模块中不可用`);
  }

  // 页面核心动作必须落到同一套逻辑函数上
  for (const fn of ['createGame', 'advanceTurn', 'applyHit', 'restartGame']) {
    assert.ok(imported.includes(fn), `index.html 未使用 ${fn}（正式页面与测试必须共用同一实现）`);
  }
});

test('正式页面保留原地图素材：以只读 iframe 加载 雨夜听雨园.html，且该素材文件存在', () => {
  const html = readIndexHtml();
  assert.ok(existsSync(mapHtmlPath), '原地图素材 雨夜听雨园.html 缺失，不得以替代场景冒充');
  assert.match(
    html,
    /<iframe[^>]*src=["']雨夜听雨园\.html["']/,
    'index.html 未通过 iframe 引用原地图 雨夜听雨园.html',
  );
});

test('正式页面暴露浏览器验收入口 window.__game，动作与纯逻辑一致', () => {
  const html = readIndexHtml();
  assert.match(html, /window\.__game\s*=/, 'index.html 未暴露 window.__game 验收入口');
  for (const action of ['selectRole', 'advance', 'hit', 'restart', 'stepForward', 'stepBack', 'turnLeft', 'turnRight']) {
    assert.match(html, new RegExp(`${action}\\b`), `index.html 缺少页面动作 ${action}`);
  }
});

test('正式页面的玩家控制与角色位置接入原地图渲染场景（而非独立示意图）', () => {
  const html = readIndexHtml();
  // 原图场景通过 iframe 同源挂载，宿主驱动其相机与角色定位
  assert.match(html, /<iframe[^>]*id=["']map-frame["'][^>]*src=["']雨夜听雨园\.html["']/, 'index.html 未挂载原地图 iframe');
  assert.match(html, /__app/, 'index.html 未接入原图场景的 __app 调试接口');
  assert.match(html, /setCam\s*\(/, 'index.html 未驱动原图相机（角色位置无法进入原图渲染场景）');
  assert.match(html, /scene-overlay/, 'index.html 缺少场景内标记层（玩家/BOT 标记需叠加在原图画面）');
  // 可活动区域判定复用 T2 适配器，移动不能落到水面/越界
  assert.match(html, /from\s*['"]\.\/src\/map-adapter\.mjs['"]/, 'index.html 未复用 src/map-adapter.mjs 判定可活动区域');
  assert.match(html, /createMapAdapterFromHtml/, 'index.html 未用原地图 HTML 建立可活动区域适配器');
  // 玩家位置来自 game.mjs 的 movePlayer，与纯逻辑同一实现
  assert.match(html, /movePlayer/, 'index.html 未使用 src/game.mjs 的 movePlayer 移动玩家');
});

test('正式页面初始渲染（未选边 state 为 null）不会因渲染日志而抛错', () => {
  const html = readIndexHtml();
  // 回归：浏览器验收曾发现 render() 在 state 为 null 时调用 renderLog() 抛
  // "Cannot read properties of null (reading 'log')"，页面加载即产生未捕获异常。
  const renderLog = html.match(/function renderLog\(\)\s*\{[\s\S]*?\n  \}/);
  assert.ok(renderLog, 'index.html 缺少 renderLog() 实现');
  assert.match(
    renderLog[0],
    /if\s*\(\s*!state\s*\)\s*return;/,
    'renderLog() 未在 state 为空时提前返回，未选边渲染会抛错',
  );
});

// ---------------------------------------------------------------------------
// 2. 选边：玩家阵营与选择一致，BOT 位于敌方
// ---------------------------------------------------------------------------

test('选择警：玩家阵营为 police，BOT 位于敌方 criminal', () => {
  const state = createGame({ playerRole: ROLE.POLICE });
  assert.equal(state.playerRole, 'police');
  assert.equal(state.botRole, 'criminal');
  assert.equal(state.actors.player.role, 'police');
  assert.equal(state.actors.bot.role, 'criminal');
  assert.notEqual(state.actors.player.role, state.actors.bot.role, '玩家与 BOT 必须处于对立阵营');
  assert.equal(actorOfRole(state, 'police').id, 'player');
  assert.equal(actorOfRole(state, 'criminal').id, 'bot');
  assert.equal(state.phase, PHASE.PLAYING);
  assert.equal(state.turn, 1);
  assert.equal(state.round, 1);
});

test('选择匪：玩家阵营为 criminal，BOT 位于敌方 police', () => {
  const state = createGame({ playerRole: ROLE.CRIMINAL });
  assert.equal(state.playerRole, 'criminal');
  assert.equal(state.botRole, 'police');
  assert.equal(state.actors.player.role, 'criminal');
  assert.equal(state.actors.bot.role, 'police');
  assert.equal(actorOfRole(state, 'police').id, 'bot');
  assert.equal(actorOfRole(state, 'criminal').id, 'player');
});

test('阵营选择非法或缺失时明确抛错，不回退默认阵营', () => {
  assert.throws(() => createGame({ playerRole: 'spy' }), /playerRole/);
  assert.throws(() => createGame({}), /playerRole/);
  assert.throws(() => enemyOf('spy'), /role/);
});

test('两名角色都有独立出生点且初始生命值为满值', () => {
  for (const role of ['police', 'criminal']) {
    const state = createGame({ playerRole: role });
    const { player, bot } = state.actors;
    assert.equal(player.hp, player.maxHp);
    assert.equal(bot.hp, bot.maxHp);
    assert.ok(distance(player.position, bot.position) > 1, '玩家与 BOT 不应重叠出生');
  }
});

// ---------------------------------------------------------------------------
// 3. 推进对局：BOT 产生可观察行动
// ---------------------------------------------------------------------------

test('推进一个回合后，BOT 发生可观察行动：位置变化 + 日志条目 + 回合序号递增', () => {
  const initial = createGame({ playerRole: ROLE.POLICE });
  const botBefore = { ...initial.actors.bot.position };
  const logBefore = initial.log.length;

  const next = advanceTurn(initial);

  assert.ok(next.log.length > logBefore, 'BOT 回合未产生任何日志');
  const moveEntries = next.log.filter((entry) => entry.actor === 'bot' && entry.type === 'move');
  assert.equal(moveEntries.length, 1, 'BOT 回合应产生 1 条移动记录');
  assert.ok(
    distance(botBefore, next.actors.bot.position) > 0.1,
    'BOT 位置未发生变化，无法观察其行动',
  );
  assert.equal(next.turn, initial.turn + 1, '回合序号未推进');

  // 行动方向应朝玩家靠近（场地内、有限步长）
  const gapBefore = distance(botBefore, initial.actors.player.position);
  const gapAfter = distance(next.actors.bot.position, initial.actors.player.position);
  assert.ok(gapAfter < gapBefore, 'BOT 未朝玩家方向移动');
  assert.ok(
    0.1 < distance(botBefore, next.actors.bot.position) <= initial.rules.botStep + 1,
    'BOT 单回合位移超出规则允许的步长',
  );
});

test('多次推进后 BOT 持续产生行动，且进射程后会开火（命中或未命中均有记录）', () => {
  let state = createGame({ playerRole: ROLE.CRIMINAL });
  const botPositions = [state.actors.bot.position.x];
  for (let i = 0; i < 4 && !isRoundOver(state); i += 1) {
    state = advanceTurn(state);
    botPositions.push(state.actors.bot.position.x);
  }
  assert.ok(new Set(botPositions.map((x) => x.toFixed(2))).size > 1, 'BOT 位置在多个回合中始终未变化');

  const fireEntries = state.log.filter(
    (entry) => entry.actor === 'bot' && (entry.type === 'fire-hit' || entry.type === 'fire-miss'),
  );
  assert.ok(fireEntries.length >= 1, 'BOT 进入射程后未产生任何开火记录');
  for (const entry of fireEntries) {
    assert.equal(typeof entry.turn, 'number');
  }
});

test('同一 seed 与同一操作序列得到完全一致的日志（BOT 行为可复现）', () => {
  const play = () => {
    let state = createGame({ playerRole: ROLE.POLICE, seed: 424242 });
    for (let i = 0; i < 3 && !isRoundOver(state); i += 1) state = advanceTurn(state);
    return state.log;
  };
  assert.deepEqual(play(), play());
});

// ---------------------------------------------------------------------------
// 4. 抽象命中改变回合状态
// ---------------------------------------------------------------------------

test('玩家抽象命中：敌方 HP 下降、命中计数增加、日志新增一条 hit', () => {
  const initial = createGame({ playerRole: ROLE.POLICE });
  const botHpBefore = initial.actors.bot.hp;

  const next = applyHit(initial, { attacker: 'player', damage: 1 });

  assert.equal(next.actors.bot.hp, botHpBefore - 1, '命中后 BOT 的 HP 未下降');
  assert.equal(next.actors.player.hp, initial.actors.player.hp, '命中不应影响攻击方自身 HP');
  assert.equal(next.hits, initial.hits + 1, '命中计数未增加');
  const last = next.log[next.log.length - 1];
  assert.equal(last.type, 'hit');
  assert.equal(last.actor, 'player');
  assert.equal(last.targetId, 'bot');
  assert.equal(last.targetHp, botHpBefore - 1);
  assert.equal(next.phase, PHASE.PLAYING, '未打空 HP 时回合不应结束');
});

test('抽象命中打到 0 HP 时回合结束并判定胜者：玩家选警时胜者为 police', () => {
  const state = createGame({ playerRole: ROLE.POLICE });
  const over = playUntilRoundOver(state);

  assert.equal(over.phase, PHASE.OVER, 'HP 归零后回合未结束');
  assert.equal(isRoundOver(over), true);
  assert.equal(over.actors.bot.hp, 0, '被击败方 HP 未归零');
  assert.equal(over.winner, 'police', '胜者应为玩家选择的阵营');
  const last = over.log[over.log.length - 1];
  assert.equal(last.type, 'round-over');
  assert.equal(last.reason, 'hp-zero');
  assert.equal(last.winner, 'police');
});

test('玩家选匪时同样能结束回合，且胜者与所选阵营一致', () => {
  const over = playUntilRoundOver(createGame({ playerRole: ROLE.CRIMINAL }));
  assert.equal(over.phase, PHASE.OVER);
  assert.equal(over.winner, 'criminal');
  assert.equal(over.actors.bot.role, 'police');
  assert.equal(over.actors.bot.hp, 0);
});

test('回合已结束后再推进或再命中会抛错，不静默改变终局状态', () => {
  const over = playUntilRoundOver(createGame({ playerRole: ROLE.POLICE }));
  assert.throws(() => advanceTurn(over), /已结束|round-over/);
  assert.throws(() => applyHit(over, { attacker: 'player' }), /已结束|round-over/);
});

test('命中参数校验：attacker 非法时抛错并提供明确原因', () => {
  const state = createGame({ playerRole: ROLE.POLICE });
  assert.throws(() => applyHit(state, { attacker: 'referee' }), /attacker/);
  assert.throws(() => applyHit(state, {}), /attacker/);
});

test('回合上限触发时按剩余 HP 判定胜者并写入日志', () => {
  let state = createGame({ playerRole: ROLE.POLICE, maxTurns: 2 });
  state = advanceTurn(state);
  assert.equal(state.phase, PHASE.PLAYING, '未超过回合上限时不应结束');
  state = advanceTurn(state);
  assert.equal(state.phase, PHASE.OVER, '超过回合上限后应结束回合');
  const last = state.log[state.log.length - 1];
  assert.equal(last.type, 'round-over');
  assert.equal(last.reason, 'turn-limit');
  assert.ok(['police', 'criminal', 'draw'].includes(state.winner), `胜者取值非法：${state.winner}`);
});

// ---------------------------------------------------------------------------
// 5. 重开：旧状态不残留
// ---------------------------------------------------------------------------

test('回合结束后重开：日志、命中数、胜者、回合数与站位全部复位，旧状态不被修改', () => {
  const over = playUntilRoundOver(createGame({ playerRole: ROLE.POLICE }));
  const frozenOver = structuredClone(over);

  const fresh = restartGame(over);

  // 旧状态没有被就地改写
  assert.deepEqual(over, frozenOver, '重开时改写了旧状态（状态残留风险）');

  // 新局完全干净
  assert.equal(fresh.phase, PHASE.PLAYING, '重开后阶段未复位');
  assert.equal(fresh.turn, 1, '重开后回合序号未复位');
  assert.equal(fresh.hits, 0, '重开后命中计数未清零');
  assert.equal(fresh.winner, null, '重开后胜者未清空');
  assert.equal(fresh.log.length, 0, '重开后日志未清空');
  assert.equal(fresh.round, over.round + 1, '重开后局数未递增');
  assert.equal(fresh.actors.player.hp, fresh.actors.player.maxHp, '重开后玩家 HP 未复位');
  assert.equal(fresh.actors.bot.hp, fresh.actors.bot.maxHp, '重开后 BOT HP 未复位');
  assert.deepEqual(
    fresh.actors.player.position,
    createGame({ playerRole: ROLE.POLICE }).actors.player.position,
    '重开后玩家站位未回到出生点',
  );
  assert.deepEqual(
    fresh.actors.bot.position,
    createGame({ playerRole: ROLE.POLICE }).actors.bot.position,
    '重开后 BOT 站位未回到出生点',
  );
  // 保留玩家阵营
  assert.equal(fresh.playerRole, 'police');
  assert.equal(fresh.botRole, 'criminal');
});

test('重开后的新局与旧局不共享任何可变引用', () => {
  let state = createGame({ playerRole: ROLE.CRIMINAL });
  state = advanceTurn(state);
  const fresh = restartGame(state);

  // 修改新局不应影响旧局
  fresh.log.push({ turn: 99, actor: 'bot', type: 'test-pollution' });
  fresh.actors.player.position.x = 18.75;
  fresh.actors.bot.hp = 0;

  const ret = state.log.filter((entry) => entry.type === 'test-pollution');
  assert.equal(ret.length, 0, '新局日志与旧局共享了引用');
  assert.notEqual(state.actors.player.position.x, 18.75, '新局站位对象与旧局共享了引用');
  assert.equal(state.actors.bot.hp, state.actors.bot.maxHp, '新局 HP 与旧局共享了引用');
});

test('重开可切换阵营，切换后阵营与 BOT 敌对关系同步更新', () => {
  const over = playUntilRoundOver(createGame({ playerRole: ROLE.POLICE }));
  const switched = restartGame(over, { playerRole: ROLE.CRIMINAL });

  assert.equal(switched.playerRole, 'criminal');
  assert.equal(switched.botRole, 'police');
  assert.equal(switched.actors.player.role, 'criminal');
  assert.equal(switched.actors.bot.role, 'police');
  assert.equal(switched.log.length, 0);
  assert.equal(switched.phase, PHASE.PLAYING);
});

test('重开后可再次完整打完一局（流程可循环）', () => {
  const first = playUntilRoundOver(createGame({ playerRole: ROLE.POLICE }));
  const second = playUntilRoundOver(restartGame(first));

  assert.equal(first.phase, PHASE.OVER);
  assert.equal(second.phase, PHASE.OVER);
  assert.equal(second.round, 2);
  assert.ok(
    second.log.every((entry) => entry.turn >= 1),
    '第二局日志中出现非法的回合序号（旧状态残留）',
  );
  assert.equal(second.log.filter((entry) => entry.type === 'round-over').length, 1, '第二局出现多条终局记录');
});

test('snapshot 返回纯数据视图，可用于页面渲染与断言', () => {
  const state = createGame({ playerRole: ROLE.POLICE });
  const snap = snapshot(state);
  assert.equal(snap.playerRole, 'police');
  assert.equal(snap.botRole, 'criminal');
  assert.equal(snap.phase, PHASE.PLAYING);
  assert.equal(snap.players.player.role, 'police');
  assert.equal(snap.players.bot.role, 'criminal');
  assert.equal(snap.logCount, 0);
  snap.players.bot.position.x = 1234;
  assert.notEqual(state.actors.bot.position.x, 1234, 'snapshot 暴露了内部可变引用');
});
