/**
 * 单人 BOT 对局核心逻辑（T3 / 验收项 A3）
 * ---------------------------------------------------------------------------
 * 设计约束：
 *  1) 纯 ES 模块，不依赖 Node 内置模块与任何第三方库，可直接被正式页面
 *     （index.html）和自动化测试（tests/game.test.mjs）共用同一份实现。
 *  2) 所有对外函数均为「入参不可变」：内部先 structuredClone，再返回新状态，
 *     因此重开一局不会与上一局的 log / 位置 / 生命值共享可变引用。
 *  3) BOT 行为由 (seed, round, turn) 决定的确定性伪随机数驱动，同一输入
 *     可复现同一结果，便于回归测试。
 *
 * 坐标与场地：
 *  - 场地范围取自原地图记录（T2 适配器 bounds：x/z ∈ [-20.5, 20.5]）；
 *  - 出生点取自 docs/map-integration.md 记录的可行走锚点坐标：
 *      south-plaza (0, 12)、street-convenience (5.5, 3)。
 *  - 本里程碑只做「抽象」空间关系（平面距离），不做法线/射线与碰撞检测。
 */

/** 阵营枚举：police = 警，criminal = 匪 */
export const ROLE = Object.freeze({ POLICE: 'police', CRIMINAL: 'criminal' });

/** 阵营中文标签 */
export const ROLE_LABEL = Object.freeze({ police: '警', criminal: '匪' });

/** 对局阶段 */
export const PHASE = Object.freeze({ PLAYING: 'playing', OVER: 'round-over' });

/** 原点地图记录的场地范围（与 src/map-adapter.mjs 的 bounds 一致） */
export const DEFAULT_ARENA = Object.freeze({ x0: -20.5, x1: 20.5, z0: -20.5, z1: 20.5 });

/** 出生点（源：docs/map-integration.md 记录的可行走锚点） */
export const DEFAULT_SPAWNS = Object.freeze({
  player: Object.freeze({ x: 0, z: 12, anchor: 'south-plaza' }),
  bot: Object.freeze({ x: 5.5, z: 3, anchor: 'street-convenience' }),
});

/** 对局参数默认值 */
export const DEFAULT_RULES = Object.freeze({
  maxHp: 3,
  maxTurns: 12,
  botStep: 2.5,
  botRange: 7,
  botHitChance: 0.6,
  botDamage: 1,
  arenaInset: 0.5,
});

const ROLES = new Set(Object.values(ROLE));

/** 校验并归一化阵营取值 */
function normalizeRole(value, name) {
  if (typeof value !== 'string' || !ROLES.has(value)) {
    throw new TypeError(
      `${name} 必须是 "${ROLE.POLICE}" 或 "${ROLE.CRIMINAL}"，收到：${JSON.stringify(value)}`,
    );
  }
  return value;
}

/** 从状态中读取某个角色对应的行动者 id */
function actorIdOfRole(state, role) {
  return state.actors.player.role === role ? 'player' : 'bot';
}

/**
 * 取与给定阵营对立的阵营。
 * @param {string} role
 * @returns {string}
 */
export function enemyOf(role) {
  const normalized = normalizeRole(role, 'role');
  return normalized === ROLE.POLICE ? ROLE.CRIMINAL : ROLE.POLICE;
}

/** 确定性伪随机数（mulberry32），同一 seed 序列可复现 */
function createRng(seed) {
  let t = Number(seed) >>> 0;
  return function next() {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** 由 seed + round + turn 派生的每回合独立随机数发生器 */
function turnRng(state) {
  const mixed = (state.seed ^ (state.round * 7919) ^ (state.turn * 104729)) >>> 0;
  return createRng(mixed);
}

/** 两点平面距离 */
export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function clampToArena(point, arena, inset) {
  const x0 = arena.x0 + inset;
  const x1 = arena.x1 - inset;
  const z0 = arena.z0 + inset;
  const z1 = arena.z1 - inset;
  return {
    x: Math.min(Math.max(point.x, x0), x1),
    z: Math.min(Math.max(point.z, z0), z1),
  };
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

/**
 * 新建一局。
 * @param {object} options
 * @param {'police'|'criminal'} options.playerRole 玩家选择的阵营
 * @param {number} [options.seed] 随机种子
 * @param {number} [options.round] 局数（重开时递增）
 * @param {object} [options.arena] 场地范围
 * @param {number} [options.maxTurns]
 * @param {number} [options.maxHp]
 * @returns {object} 新的对局状态
 */
export function createGame(options = {}) {
  const playerRole = normalizeRole(options.playerRole, 'playerRole');
  const botRole = enemyOf(playerRole);
  const rules = { ...DEFAULT_RULES, ...pickRuleOverrides(options) };
  const arena = { ...DEFAULT_ARENA, ...(options.arena ?? {}) };
  const spawns = { ...DEFAULT_SPAWNS, ...(options.spawns ?? {}) };

  const state = {
    version: 1,
    seed: Number.isFinite(options.seed) ? Math.trunc(options.seed) : 20240501,
    round: Number.isFinite(options.round) && options.round >= 1 ? Math.trunc(options.round) : 1,
    arena,
    rules,
    phase: PHASE.PLAYING,
    turn: 1,
    hits: 0,
    winner: null,
    playerRole,
    botRole,
    actors: {
      player: {
        id: 'player',
        role: playerRole,
        hp: rules.maxHp,
        maxHp: rules.maxHp,
        position: { x: spawns.player.x, z: spawns.player.z },
        spawnAnchor: spawns.player.anchor ?? null,
      },
      bot: {
        id: 'bot',
        role: botRole,
        hp: rules.maxHp,
        maxHp: rules.maxHp,
        position: { x: spawns.bot.x, z: spawns.bot.z },
        spawnAnchor: spawns.bot.anchor ?? null,
      },
    },
    log: [],
  };

  return state;
}

function pickRuleOverrides(options) {
  const picked = {};
  for (const key of Object.keys(DEFAULT_RULES)) {
    if (Number.isFinite(options[key]) && options[key] > 0) picked[key] = options[key];
  }
  return picked;
}

/** 深拷贝状态，保证入参不被修改 */
function cloneState(state) {
  return structuredClone(state);
}

function assertPlaying(state, action) {
  if (!state || typeof state !== 'object' || !state.phase) {
    throw new TypeError(`${action}：需要一个对局状态对象`);
  }
  if (state.phase !== PHASE.PLAYING) {
    throw new Error(`${action}：对局已结束（phase=${state.phase}），请先重开一局`);
  }
}

function pushLog(state, entry) {
  state.log.push({ turn: state.turn, ...entry });
}

function markRoundOver(state, reason) {
  state.phase = PHASE.OVER;
  if (state.winner === null) {
    const playerHp = state.actors.player.hp;
    const botHp = state.actors.bot.hp;
    if (playerHp === botHp) state.winner = 'draw';
    else state.winner = playerHp > botHp ? state.actors.player.role : state.actors.bot.role;
  }
  pushLog(state, { actor: 'system', type: 'round-over', reason, winner: state.winner });
}

/**
 * 抽象命中：不做射线与碰撞解算，直接结算一次命中对回合状态的影响。
 * @param {object} state
 * @param {object} options
 * @param {'player'|'bot'} options.attacker 发起方
 * @param {number} [options.damage]
 * @param {string} [options.reason] 日志里的动作类型标签，默认 "hit"
 * @returns {object} 新状态
 */
export function applyHit(state, options = {}) {
  assertPlaying(state, 'applyHit');
  const attacker = options.attacker;
  if (attacker !== 'player' && attacker !== 'bot') {
    throw new TypeError(`applyHit：attacker 必须是 "player" 或 "bot"，收到：${JSON.stringify(attacker)}`);
  }
  const damage = Number.isFinite(options.damage) && options.damage > 0
    ? Math.trunc(options.damage)
    : state.rules.botDamage;

  const next = cloneState(state);
  const targetId = attacker === 'player' ? 'bot' : 'player';
  const target = next.actors[targetId];
  const attackerActor = next.actors[attacker];

  target.hp = Math.max(0, target.hp - damage);
  next.hits += 1;
  pushLog(next, {
    actor: attacker,
    type: typeof options.reason === 'string' && options.reason ? options.reason : 'hit',
    targetId,
    damage,
    targetHp: target.hp,
  });

  if (target.hp === 0) {
    next.winner = attackerActor.role;
    markRoundOver(next, 'hp-zero');
  }

  return next;
}

/**
 * 玩家在场景内移动（世界坐标 x/z，与地图同一坐标系）。
 * 只改变玩家站位并写入一条 player-move 日志，不推进回合、不改动 BOT。
 * 可通行性由地图适配器（src/map-adapter.mjs）在页面侧判定，本函数只做场地夹取。
 * @param {object} state
 * @param {object} options
 * @param {{x:number,z:number}} [options.to] 目标世界坐标
 * @param {number} [options.dx] 相对位移 x（未给 to 时生效）
 * @param {number} [options.dz] 相对位移 z（未给 to 时生效）
 * @returns {object} 新状态
 */
export function movePlayer(state, options = {}) {
  assertPlaying(state, 'movePlayer');
  const from = state.actors.player.position;
  const to = options.to ?? { x: from.x + (options.dx ?? 0), z: from.z + (options.dz ?? 0) };
  if (!Number.isFinite(to?.x) || !Number.isFinite(to?.z)) {
    throw new TypeError(`movePlayer：需要有限的坐标，收到 ${JSON.stringify(to)}`);
  }

  const next = cloneState(state);
  const clamped = clampToArena(to, next.arena, next.rules.arenaInset);
  next.actors.player.position = { x: round3(clamped.x), z: round3(clamped.z) };
  pushLog(next, {
    actor: 'player',
    type: 'player-move',
    from: { ...from },
    to: { ...next.actors.player.position },
    distance: round3(distance(from, next.actors.player.position)),
  });

  return next;
}

/**
 * 推进一个回合：BOT 依次「移动 → 可能的开火」。
 * @param {object} state
 * @returns {object} 新状态
 */
export function advanceTurn(state) {
  assertPlaying(state, 'advanceTurn');
  const next = cloneState(state);
  const { arena, rules } = next;
  const rng = turnRng(next);
  const bot = next.actors.bot;
  const player = next.actors.player;

  // 1) BOT 朝玩家方向移动一段距离，并夹取到场地内
  const from = { ...bot.position };
  const gap = distance(from, player.position);
  let to;
  if (gap <= 1e-6) {
    to = { ...from };
  } else {
    const stepLength = Math.min(rules.botStep, gap);
    const jitter = round3((rng() - 0.5) * 0.6);
    const dirX = (player.position.x - from.x) / gap;
    const dirZ = (player.position.z - from.z) / gap;
    to = clampToArena(
      { x: from.x + dirX * stepLength, z: from.z + dirZ * stepLength },
      arena,
      rules.arenaInset,
    );
    to = clampToArena({ x: round3(to.x + jitter * -dirZ), z: round3(to.z + jitter * dirX) }, arena, rules.arenaInset);
  }
  bot.position = { x: round3(to.x), z: round3(to.z) };

  pushLog(next, {
    actor: 'bot',
    type: 'move',
    from,
    to: { ...bot.position },
    distance: round3(distance(from, bot.position)),
  });

  // 2) 进入射程则开火，命中与否由确定性随机数决定
  const gapAfterMove = distance(bot.position, player.position);
  if (gapAfterMove <= rules.botRange) {
    const hit = rng() < rules.botHitChance;
    if (hit) {
      const damaged = applyHit(next, {
        attacker: 'bot',
        damage: rules.botDamage,
        reason: 'fire-hit',
      });
      Object.assign(next, damaged);
    } else {
      pushLog(next, { actor: 'bot', type: 'fire-miss', distance: round3(gapAfterMove) });
    }
  }

  // 3) 回合推进与回合上限结算
  if (next.phase === PHASE.PLAYING) {
    next.turn += 1;
    if (next.turn > rules.maxTurns) {
      markRoundOver(next, 'turn-limit');
    }
  }

  return next;
}

/**
 * 重开一局：保留玩家阵营与种子（可覆盖），清空日志、命中数、胜负与站位。
 * 返回全新状态，旧状态不受影响。
 * @param {object} state 上一局状态
 * @param {object} [options] 覆盖项：playerRole / seed / arena / maxTurns / maxHp
 * @returns {object} 新状态
 */
export function restartGame(state, options = {}) {
  if (!state || typeof state !== 'object' || !state.playerRole) {
    throw new TypeError('restartGame：需要一个已创建的对局状态');
  }
  return createGame({
    playerRole: options.playerRole ?? state.playerRole,
    seed: options.seed ?? state.seed,
    round: (state.round ?? 1) + 1,
    arena: options.arena ?? state.arena,
    ...pickRuleOverrides(state.rules ?? {}),
    ...pickRuleOverrides(options),
  });
}

/** 对局是否已结束 */
export function isRoundOver(state) {
  return state?.phase === PHASE.OVER;
}

/** 取某角色的行动者视图（供页面渲染与测试断言） */
export function actorOfRole(state, role) {
  const normalized = normalizeRole(role, 'role');
  return state.actors[actorIdOfRole(state, normalized)];
}

/** 生成页面/测试用的简明快照（不暴露内部引用） */
export function snapshot(state) {
  return {
    round: state.round,
    phase: state.phase,
    turn: state.turn,
    hits: state.hits,
    winner: state.winner,
    playerRole: state.playerRole,
    botRole: state.botRole,
    players: {
      player: {
        role: state.actors.player.role,
        hp: state.actors.player.hp,
        position: { ...state.actors.player.position },
      },
      bot: {
        role: state.actors.bot.role,
        hp: state.actors.bot.hp,
        position: { ...state.actors.bot.position },
      },
    },
    logCount: state.log.length,
    lastLog: state.log.length ? structuredClone(state.log[state.log.length - 1]) : null,
  };
}
