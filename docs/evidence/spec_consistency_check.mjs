// spec_consistency_check.mjs
// 目的：机器核对 docs/雨夜听雨园-CS-游戏规格.md 中「§7.4 验收标准」引用的每一个 __game / arena / input / stats / player
//       接口与字段，是否都在「§5.11 接口规范」里有定义；并核对 A-09 的判等口径已改为 snapshot()。
// 纯只读，无副作用。用法：node docs/evidence/spec_consistency_check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const specPath = path.resolve(here, '..', '雨夜听雨园-CS-游戏规格.md');
const md = fs.readFileSync(specPath, 'utf8');

const cut = (startMark, endMark) => {
  const a = md.indexOf(startMark);
  if (a < 0) throw new Error('missing section: ' + startMark);
  const b = md.indexOf(endMark, a + startMark.length);
  if (b < 0) throw new Error('missing section end: ' + endMark);
  return md.slice(a, b);
};

const api = cut('### 5.11', '## 6. ');           // 接口规范
const acc = cut('### 7.4', '### 7.5');           // 验收标准
const map = cut('### 7.5', '## 8. ');            // 对账表

// ---- 1) 从 §5.11 抽取"已定义"集合 ----
const defined = {
  calls: new Set(),      // 函数/方法名
  statsKeys: new Set(),  // stats 字段
  playerKeys: new Set(), // player 字段
  botKeys: new Set(),
  arenaKeys: new Set(),
  gameKeys: new Set(),   // __game 顶层成员
};

for (const m of api.matchAll(/([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)\s*\(/g)) {
  const full = m[1];
  defined.calls.add(full);
  defined.calls.add(full.split('.').pop());
}
// __game 顶层成员（5.11.1 代码块里的 key）
const apiBlock = api.slice(api.indexOf('window.__game = {'), api.indexOf('```', api.indexOf('window.__game = {')));
for (const m of apiBlock.matchAll(/^\s{2}([A-Za-z_][A-Za-z0-9_]*)\s*[:(]/gm)) defined.gameKeys.add(m[1]);

const grabJsonKeys = (jsonText) => {
  const out = new Set();
  for (const m of jsonText.matchAll(/"([A-Za-z_][A-Za-z0-9_]*)"\s*:/g)) out.add(m[1]);
  return out;
};

// stats 定义（5.11.1 的 stats: {...} 与 5.11.4 getState 的 stats 块）
const statsDefText = apiBlock.match(/stats:\s*\{([^}]*)\}/)?.[1] ?? '';
for (const m of statsDefText.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*(?:,|$)/g)) defined.statsKeys.add(m[1]);
// 定位 5.11.4 里 `getState()` 之后到 `snapshot()` 之前（snapshot 的 json 块在第二个 ```json 里）
const gsStart = api.indexOf('`getState()`：');
const gsEnd = api.indexOf('`snapshot()`（**判等子集', gsStart);
const getStateBlock = api.slice(gsStart, gsEnd > gsStart ? gsEnd : api.length);
for (const k of grabJsonKeys(getStateBlock)) defined.playerKeys.add(k);
const playerJson = getStateBlock.match(/"player":\s*\{([^}]*)\}/)?.[1] ?? '';
defined.playerKeys.clear();
for (const k of grabJsonKeys(playerJson)) defined.playerKeys.add(k);
const statsJson = getStateBlock.match(/"stats":\s*\{([^}]*)\}/)?.[1] ?? '';
for (const k of grabJsonKeys(statsJson)) defined.statsKeys.add(k);
const botJson = getStateBlock.match(/"bots":\s*\[\s*\{([^}]*)\}/)?.[1] ?? '';
for (const k of grabJsonKeys(botJson)) defined.botKeys.add(k);

// arena 方法（5.11.6 表格第一列）
const arenaBlock = api.slice(api.indexOf('#### 5.11.6'));
for (const m of arenaBlock.matchAll(/\|\s*`arena\.([A-Za-z0-9_]+)\(/g)) defined.arenaKeys.add(m[1]);

// ---- 2) 从 §7.4 抽取"被引用"集合 ----
const referenced = { calls: new Set(), statsKeys: new Set(), playerKeys: new Set(), arenaKeys: new Set(), gameKeys: new Set() };

// §7.4 表格：按列拆（| 分隔）
const rows = acc.split('\n').filter((l) => /^\|\s*A-\d\d/.test(l));
const accText = rows.join('\n');

for (const m of accText.matchAll(/\b(?:__game\.)?(input)\s*\.\s*([A-Za-z0-9_]+)\s*\(/g)) referenced.calls.add('input.' + m[2]);
for (const m of accText.matchAll(/\b(__game|arena)\s*\.\s*([A-Za-z0-9_]+)\s*\(/g)) referenced.calls.add(m[2]);
// 裸调用（脚本里省略前缀的写法）
for (const name of ['reset', 'step', 'teleport', 'teleportBot', 'setBotFrozen', 'setPlayerHp', 'snapshot', 'getState', 'getLog', 'toView']) {
  if (new RegExp('(^|[^.A-Za-z0-9_])' + name + '\\s*\\(').test(accText)) referenced.calls.add(name);
}
for (const name of ['blocked', 'lineBlocked', 'groundY', 'debug']) {
  if (new RegExp('arena\\.' + name + '\\s*\\(').test(accText)) referenced.calls.add(name);
}
for (const m of accText.matchAll(/stats\.([A-Za-z0-9_]+)/g)) referenced.statsKeys.add(m[1]);
for (const m of accText.matchAll(/player\.([A-Za-z0-9_]+)/g)) referenced.playerKeys.add(m[1]);
for (const m of accText.matchAll(/arena\.([A-Za-z0-9_]+)\s*\(/g)) referenced.arenaKeys.add(m[1]);
for (const m of accText.matchAll(/__game\.([A-Za-z0-9_]+)/g)) referenced.gameKeys.add(m[1]);

// ---- 3) 校验 ----
const JS_BUILTINS = new Set(['atan2', 'every', 'max', 'wrap', 'stringify', 'parse', 'round', 'abs', 'min', 'toFixed']);
const failures = [];
const checks = [];

const push = (id, pass, detail) => { checks.push({ id, pass, detail }); if (!pass) failures.push({ id, detail }); };

// C1: 接口调用都已在 5.11 定义
const missingCalls = [...referenced.calls].filter((c) => !defined.calls.has(c) && !defined.calls.has(c.split('.').pop()) && !JS_BUILTINS.has(c));
push('C1-调用接口有定义', missingCalls.length === 0, missingCalls.length ? '未定义: ' + missingCalls.join(', ') : '§7.4 引用的调用均能在 §5.11 找到定义: ' + [...referenced.calls].sort().join(', '));

// C2: stats 字段
const missingStats = [...referenced.statsKeys].filter((k) => !defined.statsKeys.has(k));
push('C2-stats字段有定义', missingStats.length === 0, missingStats.length ? '未定义: ' + missingStats.join(', ') : 'OK: ' + [...referenced.statsKeys].sort().join(', '));

// C3: player 字段
const missingPlayer = [...referenced.playerKeys].filter((k) => !defined.playerKeys.has(k));
push('C3-player字段有定义', missingPlayer.length === 0, missingPlayer.length ? '未定义: ' + missingPlayer.join(', ') : 'OK: ' + [...referenced.playerKeys].sort().join(', '));

// C4: arena 方法
const missingArena = [...referenced.arenaKeys].filter((k) => !defined.arenaKeys.has(k));
push('C4-arena方法有定义', missingArena.length === 0, missingArena.length ? '未定义: ' + missingArena.join(', ') : 'OK: ' + [...referenced.arenaKeys].sort().join(', '));

// C5: __game 顶层成员
const missingGame = [...referenced.gameKeys].filter((k) => !defined.gameKeys.has(k));
push('C5-__game成员有定义', missingGame.length === 0, missingGame.length ? '未定义: ' + missingGame.join(', ') : 'OK: ' + [...referenced.gameKeys].sort().join(', '));

// C6: 5.11 明确写了 teleportBot / setPlayerHp / setBotFrozen / snapshot / lineBlocked 的语义
const mustHave = ['teleportBot', 'setPlayerHp', 'setBotFrozen', 'snapshot', 'lineBlocked'];
const absent = mustHave.filter((n) => !api.includes(n));
push('C6-返修接口齐备', absent.length === 0, absent.length ? '缺失: ' + absent.join(', ') : 'OK: ' + mustHave.join(', '));

// C7: A-09 不再用 getState() 整体判等
const a09 = rows.find((l) => l.startsWith('| A-09')) ?? '';
const a09Then = (a09.split('|')[4] ?? '').replace(/禁止|不得/g, '');
const a09UsesGetState = /JSON\.stringify\(getState\(\)\)/.test(a09Then);
const a09UsesSnapshot = /JSON\.stringify\(snapshot\(\)\)/.test(a09);
push('C7-A09判等口径为snapshot', a09UsesSnapshot && !a09UsesGetState, `snapshot=${a09UsesSnapshot}, getState整体=${a09UsesGetState}`);

// C8: 5.11 有 reset 语义（roundsPlayed 递增 / stats 清零 / log 只追加）三句
const resetRules = ['session.roundsPlayed += 1', '`stats` 全部清零', '`log` 只追加'];
const missRule = resetRules.filter((r) => !api.includes(r));
push('C8-reset语义写死', missRule.length === 0, missRule.length ? '缺失: ' + missRule.join(' | ') : 'OK: roundsPlayed+=1 / stats清零 / log只追加');

// C9: 对账表（§7.5）覆盖了 §7.4 的全部调用接口
const mapMissing = [...referenced.calls].filter((c) => !JS_BUILTINS.has(c) && !map.includes(c) && !map.includes(c.split('.').pop()));
push('C9-对账表覆盖', mapMissing.length === 0, mapMissing.length ? '§7.5 未列: ' + mapMissing.join(', ') : 'OK: ' + [...referenced.calls].length + ' 个调用均在 §7.5 出现');

// C10: §7.4 仍是"可操作玩法"而非静态展示：A-02..A-09 全部存在且各自带 Then 断言
const needIds = ['A-01', 'A-02', 'A-03', 'A-04', 'A-05', 'A-06', 'A-07', 'A-08', 'A-09', 'A-10', 'A-11'];
const missingIds = needIds.filter((id) => !rows.some((l) => l.startsWith('| ' + id)));
const thinIds = rows.filter((l) => l.startsWith('| A-') && l.split('|').length < 7).map((l) => l.slice(2, 7).trim());
push('C10-验收项齐备且含依赖接口列', missingIds.length === 0 && thinIds.length === 0, `缺失=${missingIds.join(',') || '无'}; 列数不足=${thinIds.join(',') || '无'}; 行数=${rows.length}`);

// ---- v1.4 新增：C11 / C12 / C13（防「同一判据两处不同值」类退回）----
// C11: §7.1 摘要里的时间阈值必须与 §7.4 对应验收项同值；全文不得残留「20 s 内玩家 hp 下降」这类旧阈值
const r71 = cut('### 7.1', '### 7.2');
const r24 = cut('### 2.4', '### 2.5');
const staleThresh = [/20\s*s\s*内[^|\n]{0,12}hp/i, /20\s*秒内[^|\n]{0,12}hp/i, /20\s*s\s*内玩家/];
// 只在「判据正文」里扫（§0.3 速览 / §2.4 / §7.1 / §7.4），并跳过明确写着「禁出现/旧值/写死/退回」的元叙述行（修订记录、规则说明会引用旧值本身）
const judgeText = [cut('**0.3', '**0.4'), r24, r71, accText]
  .join('\n')
  .split('\n')
  .filter((l) => !/禁出现|旧值|写死|退回/.test(l))
  .join('\n');
const staleThreshHits = staleThresh.filter((re) => re.test(judgeText)).map(String);
const r7Row = (r71.split('\n').find((l) => l.startsWith('| R7 ')) ?? '');
const a06Row = (rows.find((l) => l.startsWith('| A-06')) ?? '');
const r7ok = /45\s*s/.test(r7Row) && !/20\s*s/.test(r7Row);
const a06ok = /450/.test(a06Row) && /45\.0/.test(a06Row) && /45\.1/.test(a06Row) && /5 <= elapsedEnd/.test(a06Row);
const r24a06 = (r24.split('\n').find((l) => l.includes('A-06')) ?? '');
const r24ok = /45\s*s/.test(r24a06);
// 通用：§7.1 摘要里带 A-xx 的行，其「N s」必须能在该 A-xx 行里查到同一个数字
const secDrift = [];
for (const line of r71.split('\n')) {
  if (!line.startsWith('| R')) continue;
  const ids = [...line.matchAll(/A-(\d\d)/g)].map((m) => 'A-' + m[1]);
  if (!ids.length) continue;
  for (const m of line.matchAll(/(\d+(?:\.\d+)?)\s*s\b/g)) {
    const num = m[1];
    for (const id of ids) {
      const row = rows.find((l) => l.startsWith('| ' + id)) ?? '';
      if (!row.includes(num)) secDrift.push(`${line.slice(2, 5).trim()} 的「${num} s」→ ${id} 行查不到`);
    }
  }
}
push('C11-摘要阈值与§7.4同值',
  staleThreshHits.length === 0 && r7ok && a06ok && r24ok && secDrift.length === 0,
  `旧阈值残留=${staleThreshHits.join(',') || '无'}; R7含45s且无20s=${r7ok}; A-06含450/45.0/45.1/5<=elapsedEnd=${a06ok}; §2.4的A-06为45s=${r24ok}; 其他时间阈值漂移=${secDrift.join('; ') || '无'}`);

// C12: §5.11.4 的 stats 口径表存在，且 §7.4 引用的每个计数器都能在口径表里查到定义
const statsTableStart = api.indexOf('`stats` 11 个计数器的口径');
const statsTable = statsTableStart >= 0 ? api.slice(statsTableStart, api.indexOf('#### 5.11.5', statsTableStart) > 0 ? api.indexOf('#### 5.11.5', statsTableStart) : undefined) : '';
const statsTableNames = new Set([...statsTable.matchAll(/^\|\s*`([A-Za-z_][A-Za-z0-9_]*)`\s*\|/gm)].map((m) => m[1]));
const statsTableMissing = [...referenced.statsKeys].filter((k) => !statsTableNames.has(k));
const botHitsRow = (statsTable.split('\n').find((l) => l.startsWith('| `botHits`')) ?? '');
push('C12-stats计数器口径表覆盖§7.4引用',
  statsTableStart >= 0 && statsTableNames.size >= 11 && statsTableMissing.length === 0 && /命中玩家/.test(botHitsRow),
  `口径表存在=${statsTableStart >= 0}; 表内计数器=${statsTableNames.size}(${[...statsTableNames].join(',')}); §7.4 引用但表内缺=${statsTableMissing.join(',') || '无'}; botHits口径含「命中玩家」=${/命中玩家/.test(botHitsRow)}`);

// C13: manual=true 下 DOM 断言的确定性条款（step() 返回前同步 HUD DOM）+ §7.4 引用的 DOM id 在 §5.10 有定义
const hudSec = cut('### 5.10', '### 5.11');
const domSynced = api.includes('syncHudDom') && /`step\(\)` 返回前必须/.test(api) && /不得只挂在渲染帧上/.test(api);
const domIds = [...new Set([...accText.matchAll(/#[a-z][a-z0-9-]{2,}/g)].map((m) => m[0]))];
const domNotInHud = domIds.filter((id) => !hudSec.includes(id));
push('C13-DOM断言确定性（step同步HUD）',
  domSynced && domNotInHud.length === 0,
  `§5.11.5 含 step 返回前 syncHudDom=${domSynced}; §7.4 引用 DOM id=${domIds.join(',')}; §5.10 未定义的=${domNotInHud.join(',') || '无'}`);

// ---- v1.5 新增：C14 / C15 / C16 / C17（防「判据本身不可通过 / 判据绕过用户入口」两类退回）----
// C14: A-07 必须用幂等 aimAt（每次从当前视角校正），且不得在 A-07 行出现固定增量 input.look(...)
const a07 = rows.find((l) => l.startsWith('| A-07')) ?? '';
const a07UsesAimAt = (a07.match(/aimAt\(/g) ?? []).length >= 1;
const a07NoBan = a07.split(/禁止/).map((seg, i) => (i === 0 ? seg : seg.replace(/^[^。；]*/, ''))).join('');
const a07RawLook = /input\.look\(/.test(a07NoBan);
const headHelpers = acc.slice(0, acc.indexOf('| A-01'));
const headHasAimAt = /aimAt\s*\(\s*tx\s*,\s*ty\s*,\s*tz\s*\)/.test(headHelpers) || /function aimAt\s*\(/.test(headHelpers) || /const aimAt\s*=/.test(headHelpers) || /aimAt\s*\(tx/.test(headHelpers);
const headHasIdempotentNote = /幂等/.test(headHelpers);
push('C14-A07用幂等aimAt不叠加look',
  a07UsesAimAt && !a07RawLook && headHasAimAt && headHasIdempotentNote,
  `A-07 含 aimAt=${a07UsesAimAt}(${a07.match(/aimAt\(/g)?.length ?? 0} 次); A-07 含原始 input.look=${a07RawLook}; §7.4 表头定义 aimAt=${headHasAimAt}; 表头写明幂等=${headHasIdempotentNote}`);

// C15: A-08 必须覆盖三个用户重开入口（R / Enter / #btn-again）+ reset() 基准，并用复位谓词 F()
const a08 = rows.find((l) => l.startsWith('| A-08')) ?? '';
const a08Parts = {
  keyR: /pressKey\('KeyR'\)/.test(a08),
  enter: /pressKey\('Enter'\)/.test(a08),
  enterOnlyOnPanel: /PLAYING → R.*pressKey\('Enter'\).*phase、round、snapshot 均不变/.test(a08),
  btnAgain: /clickEl\('#btn-again'\)/.test(a08),
  resetDirect: /reset\(\)/.test(a08),
  predicateF: /F\(base\)\.ok/.test(a08),
  independent: /六条入口各自独立判定/.test(a08),
};
const a08Missing = Object.entries(a08Parts).filter(([, v]) => !v).map(([k]) => k);
const headHasHelpers = ['pressKey', 'clickEl', 'F'].every((n) => new RegExp('(function|const)\\s+' + n + '\\b').test(headHelpers));
push('C15-A08覆盖R/Enter/#btn-again真入口',
  a08Missing.length === 0 && headHasHelpers,
  `A-08 缺=${a08Missing.join(',') || '无'}; §7.4 表头定义 pressKey/clickEl/F=${headHasHelpers}`);

// C16: 产品侧写死「input.key 与真实键鼠同一处理函数」「面板按钮响应 click」「显隐用 display/hidden/visibility」
const api211 = api.slice(api.indexOf('#### 5.11.2'), api.indexOf('#### 5.11.3'));
const sameHandler = /同一个处理函数/.test(api211) && /keydown/.test(api211);
const btnClickRule = /响应 `click`/.test(api211) || /响应 `click`/.test(hudSec);
const visRule = /display:none/.test(hudSec) && /visibility:hidden/.test(hudSec) && /hidden` 属性|hidden`\s*属性/.test(hudSec);
const keyboardOnWindow = /`window`\s*或\s*`document`/.test(api211);
push('C16-输入等价与按钮click条款写死',
  sameHandler && btnClickRule && visRule && keyboardOnWindow,
  `§5.11.2 input.*与真实键鼠同一处理函数=${sameHandler}; 监听挂 window/document=${keyboardOnWindow}; 按钮响应 click 条款=${btnClickRule}; §5.10 显隐用 display/hidden/visibility=${visRule}`);

// C17: 单位一致 —— yaw 度 / pitch 弧度 在两处写死，A-07 的 aimAt 换算用 180/Math.PI
const unitIn211 = /单位 = 度/.test(api211) && /单位 = 弧度/.test(api211);
const unitIn2114 = /为度/.test(api) && /为弧度/.test(api);
const aimAtRad = /180\s*\/\s*Math\.PI/.test(headHelpers);
const pitchRadUsed = /pitch\s*\+/.test(headHelpers) || /pitch\s*-/.test(headHelpers) || /pitch\s*=/.test(headHelpers);
push('C17-单位一致（yaw度/pitch弧度）',
  unitIn211 && unitIn2114 && aimAtRad && pitchRadUsed,
  `§5.11.2 写死 yaw度/pitch弧度=${unitIn211}; §5.11.4 复述=${unitIn2114}; aimAt 用 180/Math.PI 换算=${aimAtRad}; aimAt 按弧度增量写 pitch=${pitchRadUsed}`);

// v1.6：静态防回归；不表示战斗页已运行。
const rowFor = (id) => rows.find(l => l.startsWith(`| ${id} `)) ?? '';
const caseChecks = [
  ['C18-A08阵亡解冻且重开隔离', ['阵亡仅放开 BOT0','dispatchEvent(new KeyboardEvent', 'const F = (base)'], headHelpers,
    ['只冻结 BOT1–3','断言 BOT0 未冻结','stats.botHits>0','PAUSED → R','roundBefore+1','F(base).ok'], a08],
  ['C19-日志仅限本回合', ['__game.getLog(0)','all.slice(head)'], headHelpers,
    ['`getLog(0)` 返回全部保留事件','`logHead = getLog(0).length`'], api],
  ['C20-换弹事件触发和精确总量', ['首次 `reloading===true`','立刻松火','shotsAtEmpty===30','stats.shots===shotsAtEmpty'], rowFor('A-04'),
    ['const roundLog = (head)','回正后单发'], headHelpers],
  ['C21-命中测试独立单发', ['[38,16,0]','stats.hits===0'], rowFor('A-05'),
    ['stats.shots===12','stats.hits===12','[0,1,2,3]','roundLog(head)'], a07],
];
for (const [id, x, a, y, b] of caseChecks) {
  const missing = [...x.filter(v => !a.includes(v)), ...y.filter(v => !b.includes(v))];
  push(id, missing.length === 0, missing.length ? `缺: ${missing.join(', ')}` : '规格锚点齐全（静态检查）');
}

const out = {
  spec: path.basename(specPath),
  specLines: md.split('\n').length,
  checks,
  failures: failures.length,
  summary: failures.length === 0 ? 'PASS' : 'FAIL',
};
console.log(JSON.stringify(out, null, 2));
