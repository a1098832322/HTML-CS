// spec_extract_check.mjs —— 核对「A1 正文验收摘录」与主规格逐字一致、且 A1 要求的玩法判据齐全
// 只读。用法：node docs/evidence/spec_extract_check.mjs > docs/evidence/spec_extract_check.json
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SLICES, sliceSection, buildBody } from './spec_extract.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const specPath = path.join(root, 'docs', '雨夜听雨园-CS-游戏规格.md');
const exPath = path.join(root, 'docs', '雨夜听雨园-CS-规格正文-验收摘录.md');

const specBuf = fs.readFileSync(specPath);
const spec = specBuf.toString('utf8');
const ex = fs.readFileSync(exPath, 'utf8');
const specSha = crypto.createHash('sha256').update(specBuf).digest('hex');
const exSha = crypto.createHash('sha256').update(fs.readFileSync(exPath)).digest('hex');

const checks = [];
const failures = [];
const push = (id, pass, detail) => { checks.push({ id, pass, detail }); if (!pass) failures.push({ id, detail }); };

// ---- E1 逐字一致：摘录尾部正文 == 主规格重新切片 ----
const MARK = '<!-- ===== 以下为逐字摘录，勿手改 ===== -->';
const idx = ex.indexOf(MARK);
const exBody = idx >= 0 ? ex.slice(idx + MARK.length).replace(/^\s+/, '').trimEnd() : '';
const reBody = buildBody(spec).trimEnd();
push('E1-摘录正文与主规格逐字一致', exBody.length > 5000 && exBody === reBody,
  `摘录正文 ${exBody.length} 字符 / 主规格重新切片 ${reBody.length} 字符 / 相等=${exBody === reBody}`);

// ---- E2 15 个切片全部命中且出处行号与当前规格一致 ----
const all = spec.split('\n');
const missing = []; const lineDrift = [];
for (const h of SLICES) {
  const s = sliceSection(all, h);
  if (!s) { missing.push(h); continue; }
  const tag = `<!-- 摘自 §${h.replace(/^#+\s*/, '').split(' ')[0]} · 主规格 L${s.startLine}–L${s.endLine} · 逐字未改 -->`;
  if (!ex.includes(tag)) lineDrift.push(tag);
}
push('E2-切片齐备且出处行号未漂移', missing.length === 0 && lineDrift.length === 0,
  missing.length || lineDrift.length ? `缺:${missing.join('|')} 行号不符:${lineDrift.join('|')}` : `${SLICES.length} 个切片标签全部命中`);

// ---- E3 A-01…A-11 判据在摘录中齐备（每项一行 Given/When/Then） ----
const aMissing = [];
for (let i = 1; i <= 11; i++) {
  const id = 'A-' + String(i).padStart(2, '0') + ' ';
  const row = ex.split('\n').filter((l) => l.startsWith('| ' + id));
  if (row.length !== 1 || row[0].split('|').length < 6) aMissing.push(id.trim());
}
push('E3-A01…A11判据齐备且含依赖接口列', aMissing.length === 0, aMissing.length ? '缺: ' + aMissing.join(', ') : '11 条全部为「编号|Given|When|Then|依赖接口」表格行');

// ---- E4 关键玩法判据锚点（A1 逐条要求） ----
const anchors = [
  ['玩家操作·WASD/鼠标/左键/空格/R/Esc', ['| `W A S D` | 前/左/后/右', '鼠标移动 | 视角（yaw/pitch）', '鼠标左键（按住） | 开火（全自动）', '| `空格` | 跳跃（P0）', '| `R` | **重开本回合**', '| `Esc` | 暂停/释放指针']],
  ['玩家碰撞/地面高度', ['碰撞半径 | 0.32 m', '`groundY(x,z)`（设计实现', '台阶容差 | 0.30 m']],
  ['武器·弹匣30/120·600RPM·伤害22/34·自动换弹1.8s', ['弹匣 / 备弹 | 30 / 120', '600 RPM', '躯体/四肢 22'.replace('躯体', '躯干') + '，头部 34', '仅自动换弹', '1.8 s']],
  ['命中·hitscan·不穿墙·7类反馈', ['Hitscan', '命中即被遮挡', '不再穿透', '命中标记', 'BOT 受击', '玩家受伤', '玩家死亡']],
  ['BOT·4个·HP60·视野120°/28m·状态机', ['| 数量 | 4（可配 2–6） |', '| HP | 60 |', '水平 120°、视距 28 m、需 LOS', 'PATROL --> ALERT', 'ENGAGE --> DEAD: hp<=0', '不开穿视线的枪']],
  ['胜负·淘汰·不复活', ['4 个 BOT 全部 `DEAD`', '玩家 `hp<=0`', '不复活', '回合时长 | 120 s']],
  ['重开唯一口径', ['**重开键 = `R`**', '**P0 没有手动换弹键**', '与 `R` 是同一个动作', '`__game.reset(seed?,opts?)` 等价']],
  ['最小可玩范围（R1–R11 全 P0）', ['| R1 | 入口页外壳', '| R11 | `__game` 接口', 'P0']],
  ['不做范围', ['**不做（明确 Out of Scope）**', '联机/多人/服务端/账号/云存档', 'C4 拆包、包点、购买菜单', 'BOT 互相战斗 / BOT 阵营', '修改或覆盖 `雨夜听雨园.html`', '引入 Three.js / Babylon / 物理库 / 任何 CDN 资源']],
  ['可操作（非静态展示）·输入注入/确定性推进/摆位', ['input: { key(code, down), look(dxRad, dyRad), fire(down) }', 'step(seconds)', 'teleport(x, z, yawDeg?)', 'teleportBot(id, x, z, yawDeg?)', '同 seed + 同输入序列', '逐字符一致']],
];
const aMiss = [];
for (const [name, list] of anchors) for (const s of list) if (!ex.includes(s)) aMiss.push(`${name} → 缺「${s}」`);
push('E4-A1判据锚点齐全', aMiss.length === 0, aMiss.length ? aMiss.slice(0, 6).join(' ; ') : `${anchors.reduce((n, a) => n + a[1].length, 0)} 个锚点全部命中`);

// ---- E5 摘录头声明的规格 sha256 == 当前主规格 sha256（防规格改了摘录没重生成） ----
const declared = (ex.match(/（v[0-9.]+，\d+ 行(?: \/ \d+ 字节)?，sha256 `([0-9a-f]{64})`）/) || [])[1] || '';
push('E5-摘录未过期(声明sha=当前主规格sha)', declared === specSha,
  `声明=${declared.slice(0, 12)}… 当前=${specSha.slice(0, 12)}… 相等=${declared === specSha}`);

// ---- E6 摘录头含「覆盖的核对点 → 章节」映射表，且指向本报告 ----
const mapRows = ex.split('\n').filter((l) => l.startsWith('| ') && l.includes('§5.')).length;
push('E6-摘录头含核对点→章节映射表', mapRows >= 8 && ex.includes('docs/验收证据-地图蓝本核对.md'), `映射行=${mapRows}`);

const out = {
  check: 'spec-extract',
  capturedAtLocal: new Date().toISOString(),
  spec: { file: path.basename(specPath), lines: spec.split('\n').length, bytes: specBuf.length, sha256: specSha },
  extract: { file: path.basename(exPath), lines: ex.split('\n').length - 1, chars: ex.length, sha256: exSha },
  checks,
  failures: failures.length,
  summary: failures.length === 0 ? 'PASS' : 'FAIL',
};
console.log(JSON.stringify(out, null, 2));
