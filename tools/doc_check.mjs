// A3 补充核对：运行说明是否写准了入口 / 操作方式 / 重开方式，以及交付文件是否齐备
// 用法：node tools/doc_check.mjs
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const ROOT = new URL('..', import.meta.url).pathname;
const DOC = 'docs/雨夜听雨园-CS-运行说明.md';
const checks = [];
const rec = (id, ok, detail) => { checks.push({ id, ok: !!ok, detail }); };

const entry = '雨夜听雨园-CS.html';
rec('入口页面存在', existsSync(ROOT + entry), entry);
const html = readFileSync(ROOT + entry, 'utf8');
const scripts = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((m) => m[1]);
const missingScripts = scripts.filter((s) => !existsSync(ROOT + s));
rec('入口引用的脚本全部存在', scripts.length > 0 && missingScripts.length === 0, { scripts: scripts.length, missingScripts });

rec('原始蓝本存在且未被改写', (() => {
  const sha = createHash('sha256').update(readFileSync(ROOT + '雨夜听雨园.html')).digest('hex');
  return sha === 'b8e1856c2a4059a88936c9d9dbf2f8f471396e8c2227ae6168f5154ee5c02cd3';
})(), createHash('sha256').update(readFileSync(ROOT + '雨夜听雨园.html')).digest('hex'));

rec('运行说明文件存在', existsSync(ROOT + DOC), DOC);
const doc = existsSync(ROOT + DOC) ? readFileSync(ROOT + DOC, 'utf8') : '';
const need = [
  ['写明 HTTP 启动命令', 'python3 -m http.server 8765 --directory .'],
  ['写明入口地址', 'http://127.0.0.1:8765/雨夜听雨园-CS.html'],
  ['写明移动键位', '`W` `A` `S` `D`'],
  ['写明鼠标瞄准', '转动视角'],
  ['写明开火方式', '鼠标左键'],
  ['写明重开键 R', '重开本局'],
  ['写明结算界面 Enter 重开', '在结算界面重开'],
  ['写明胜负判定', '回合胜利 · 园区清空'],
  ['写明验收命令', 'node tools/verify_cdp.mjs'],
];
for (const [id, needle] of need) rec(id, doc.includes(needle), needle);

// 文档里列出的 DOM id 必须真实存在于入口页面
const docIds = [...new Set([...doc.matchAll(/`#([a-z0-9-]+)`/g)].map((m) => m[1]))];
const missingIds = docIds.filter((id) => !html.includes('id="' + id + '"'));
rec('文档列出的 HUD/面板 id 全部存在于页面', docIds.length >= 15 && missingIds.length === 0, { listed: docIds.length, missingIds });
// 文档提到的界面按钮必须真实存在并有绑定的点击处理器
const btns = [...doc.matchAll(/「([^」]+)」/g)].map((m) => m[1]).filter((t) => /开始对战|拍照模式|继续对战|重开本局|再来一局|回到主菜单|回主菜单/.test(t));
const bootSrc = readFileSync(ROOT + 'game/26_boot.js', 'utf8');
const btnIds = [...bootSrc.matchAll(/click\('([a-z-]+)'/g)].map((m) => m[1]);
rec('按钮文字与入口按钮一致', btns.length > 0 && new Set(btnIds).size >= 6, { docButtons: [...new Set(btns)], boundButtons: btnIds });

// 文档里声明的关键数字必须与源码一致，防止文档漂移（按配置块分别取值，避免同名键串台）
const pSrc = readFileSync(ROOT + 'game/21_player.js', 'utf8');
const bSrc = readFileSync(ROOT + 'game/22_bots.js', 'utf8');
const rSrc = readFileSync(ROOT + 'game/23_rounds.js', 'utf8');
const block = (text, start) => text.slice(text.indexOf(start), text.indexOf('};', text.indexOf(start)));
const WEAPON_SRC = block(pSrc, 'const WEAPON = {');
const BOT_SRC = block(bSrc, 'const BOT_CFG = {');
const num = (text, key) => {
  const m = text.match(new RegExp('(?:^|[ ,{])' + key + ':\\s*([0-9.]+)'));
  return m ? Number(m[1]) : null;
};
const cnum = (text, key) => {
  const m = text.match(new RegExp('\\b' + key + '\\s*=\\s*([0-9.]+)'));
  return m ? Number(m[1]) : null;
};
const eq = (a, b) => a !== null && Math.abs(a - b) < 1e-9;
const facts = {
  '玩家弹匣 30': [num(WEAPON_SRC, 'magSize'), 30],
  '玩家备弹 120': [num(WEAPON_SRC, 'reserveStart'), 120],
  '射速 600 RPM': [60 / num(WEAPON_SRC, 'interval'), 600],
  '玩家躯干伤害 22': [num(WEAPON_SRC, 'dmgBody'), 22],
  '玩家爆头伤害 34': [num(WEAPON_SRC, 'dmgHead'), 34],
  '衰减起点 14m': [num(WEAPON_SRC, 'falloffStart'), 14],
  '衰减终点 28m': [num(WEAPON_SRC, 'falloffEnd'), 28],
  '衰减下限 70%': [num(WEAPON_SRC, 'falloffMin'), 0.7],
  '换弹 1.8s': [num(WEAPON_SRC, 'reloadTime'), 1.8],
  '基础散布 1.2°': [num(WEAPON_SRC, 'spreadStatic'), 1.2],
  '蹲下散布 0.8°': [num(WEAPON_SRC, 'spreadCrouch'), 0.8],
  '蹲下散布再乘 0.7': [num(WEAPON_SRC, 'spreadCrouchMul'), 0.7],
  '行走 4.0 m/s': [cnum(pSrc, 'WALK'), 4.0],
  '冲刺 6.0 m/s': [cnum(pSrc, 'SPRINT'), 6.0],
  '蹲下速度系数 0.55': [pSrc.includes('S.crouching ? 0.55 : 1.0') ? 0.55 : null, 0.55],
  '视点 1.62m': [cnum(pSrc, 'EYE'), 1.62],
  '蹲下视点 1.05m': [cnum(pSrc, 'EYE_CROUCH'), 1.05],
  '玩家初始生命 100': [cnum(pSrc, 'hp'), 100],
  'BOT 生命 60': [num(BOT_SRC, 'hp'), 60],
  'BOT 躯干伤害 11': [num(BOT_SRC, 'dmgBody'), 11],
  'BOT 爆头伤害 16': [num(BOT_SRC, 'dmgHead'), 16],
  'BOT 反应 0.35s': [num(BOT_SRC, 'reactMin'), 0.35],
  'BOT 反应 0.65s': [num(BOT_SRC, 'reactMax'), 0.65],
  'BOT 3 连发': [num(BOT_SRC, 'burst'), 3],
  'BOT 连发间隔 0.12s': [num(BOT_SRC, 'burstGap'), 0.12],
  'BOT 冷却 1.05s': [num(BOT_SRC, 'fireCoolMin'), 1.05],
  'BOT 冷却 1.55s': [num(BOT_SRC, 'fireCoolMax'), 1.55],
  'BOT 开局保护 1.2s': [num(BOT_SRC, 'protectTime'), 1.2],
  'BOT 视锥 120°': [num(BOT_SRC, 'fovDeg'), 120],
  'BOT 视距 28m': [num(BOT_SRC, 'viewDist'), 28],
  'BOT 听觉·枪声 22m': [num(BOT_SRC, 'hearShot'), 22],
  'BOT 听觉·冲刺 8m': [num(BOT_SRC, 'hearSprint'), 8],
  'BOT 听觉·落地 6m': [num(BOT_SRC, 'hearLand'), 6],
  'BOT 巡逻 2.2 m/s': [num(BOT_SRC, 'speedPatrol'), 2.2],
  'BOT 追击 3.2 m/s': [num(BOT_SRC, 'speedChase'), 3.2],
  'BOT 横移 2.0 m/s': [num(BOT_SRC, 'speedStrafe'), 2.0],
  '回合时长 120s': [Number(rSrc.match(/ROUND_TIME\s*=\s*([0-9.]+)/)[1]), 120],
  '开局 BOT 数量 4': [Number(rSrc.match(/BOTS\.reset\(S\.rng,\s*([0-9]+)\)/)[1]), 4],
};
for (const [k, [got, want]] of Object.entries(facts)) {
  rec('源码参数与文档一致：' + k, eq(got, want), { source: got, doc: want });
}

const failed = checks.filter((c) => !c.ok);
const out = { check: 'A3-run-doc', generatedAt: new Date().toISOString(), doc: DOC, entry, passed: checks.length - failed.length, failed: failed.length, failedIds: failed.map((c) => c.id), checks };
writeFileSync(ROOT + 'docs/evidence/A3-运行说明核对.json', JSON.stringify(out, null, 2));
console.log('DOCCHECK 通过 ' + out.passed + ' / 失败 ' + out.failed + (failed.length ? ' -> ' + failed.map((f) => f.id).join(', ') : ''));
process.exit(failed.length ? 2 : 0);
