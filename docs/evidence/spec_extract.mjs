// spec_extract.mjs —— 从主规格「逐字」生成 A1 正文验收摘录（只读主规格，只写摘录文件）
// 目的：A1 复核材料此前拿不到主规格正文（108 KB / 1024 行），导致只能看证据报告的概述。
//      本脚本把「玩法规则 / 范围 / 验收判据」的原文按标题切片，原样拼成一份可逐条复核的摘录，
//      不做任何改写（改一个字都会被 spec_extract_check.mjs 判失败）。
// 用法：node docs/evidence/spec_extract.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const specPath = path.join(root, 'docs', '雨夜听雨园-CS-游戏规格.md');
const outPath = path.join(root, 'docs', '雨夜听雨园-CS-规格正文-验收摘录.md');

const spec = fs.readFileSync(specPath, 'utf8');
const lines = spec.split('\n');

// 需要逐字摘录的章节（标题必须与主规格完全一致；切到下一个同级或更高级标题为止）
export const SLICES = [
  '### 2.4 用户目标 / 成功指标',
  '### 2.5 范围边界',
  '### 5.1 模式与状态机',
  '### 5.2 键位与鼠标（设计值）',
  '### 5.3 玩家控制器（设计值）',
  '### 5.4 武器与射击（设计值，P0 一把武器「雨燕 SMG」）',
  '### 5.5 命中判定与反馈',
  '### 5.6 BOT 规格（设计值：4 个，普通难度）',
  '### 5.7 回合规则 / 胜负 / 淘汰 / 重开',
  '### 5.10 HUD 与文案（元素 id 固定，供自动化断言）',
  '#### 5.11.1 接口总表',
  '#### 5.11.3 `reset(seed?, opts?)` 的确定语义（A-08 与 A-09 能同时成立的关键）',
  '#### 5.11.4 `getState()`（全量）与 `snapshot()`（判等子集）',
  '#### 5.11.5 `step(seconds)` 的确定语义',
  '### 7.1 功能需求与优先级',
  '### 7.4 验收标准（Given / When / Then，可直接编码为 `docs/evidence/game_check.mjs` 的断言）',
];

// 切出「从标题行到下一个同级或更高级标题之前」的原始行
export function sliceSection(allLines, heading) {
  const start = allLines.findIndex((l) => l.trim() === heading);
  if (start < 0) return null;
  const level = (heading.match(/^#+/) || ['###'])[0].length;
  let end = allLines.length;
  for (let i = start + 1; i < allLines.length; i++) {
    const m = allLines[i].match(/^(#+)\s/);
    if (m && m[1].length <= level) { end = i; break; }
  }
  // 去掉尾部空行，保证切片稳定
  while (end > start + 1 && allLines[end - 1].trim() === '') end--;
  return { startLine: start + 1, endLine: end, text: allLines.slice(start, end).join('\n') };
}

export function buildBody(specText) {
  const all = specText.split('\n');
  const parts = [];
  for (const h of SLICES) {
    const s = sliceSection(all, h);
    if (!s) throw new Error('未找到章节: ' + h);
    parts.push(`<!-- 摘自 §${h.replace(/^#+\s*/, '').split(' ')[0]} · 主规格 L${s.startLine}–L${s.endLine} · 逐字未改 -->\n` + s.text);
  }
  return parts.join('\n\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (!isMain) { /* 被 spec_extract_check.mjs 导入时只导出函数，不写文件 */ }
else {
const body = buildBody(spec);
const specSha = crypto.createHash('sha256').update(fs.readFileSync(specPath)).digest('hex');
const specVer = (spec.match(/交付规格（(v[0-9.]+)）/) || [])[1] || '?';
const specLines = lines.length;
const specBytes = fs.statSync(specPath).size;

const header = `# 雨夜听雨园 · CS 游戏规格 —— A1 正文验收摘录（逐字）

- 来源：\`docs/雨夜听雨园-CS-游戏规格.md\`（${specVer}，${specLines} 行 / ${specBytes} 字节，sha256 \`${specSha}\`）
- 本文档 = **主规格正文的逐字切片**（由 \`docs/evidence/spec_extract.mjs\` 按标题自动切出），**不是改写、不是摘要**；标签行 \`<!-- 摘自 … -->\` 是机器生成的出处标注。
- 用途：A1 复核的**可读正文**——A1 要求核对的「玩家操作 / BOT 行为 / 攻击命中 / 胜负·淘汰 / 重开 / 最小可玩范围 / 不做范围 / 验收判据」全部原文在此，无需再解包 ${Math.round(specBytes/1024)} KB / ${specLines} 行的主规格。
- 原文一致性：\`node docs/evidence/spec_extract_check.mjs\` 会把本文件正文与主规格重新切片逐字比对（改一个字即 FAIL），并核对 A-01…A-11 判据齐备。
- 冲突处理：以主规格为准；本摘录随主规格重新生成（\`node docs/evidence/spec_extract.mjs\`）。
- 完整章节索引与蓝本核对证据：\`docs/验收证据-地图蓝本核对.md\`。

**本摘录覆盖的核对点 → 章节**

| A1 核对点 | 本摘录里的章节 |
|---|---|
| 玩家操作（移动 / 视角 / 跳跃 / 冲刺 / 碰撞 / 地面高度） | §5.2 键位与鼠标、§5.3 玩家控制器 |
| 攻击 / 命中（弹匣、射速、伤害、扩散、后坐、自动换弹、hitscan、遮挡、7 类反馈） | §5.4 武器与射击、§5.5 命中判定与反馈 |
| BOT 行为（4 个 · HP 60 · 视野/听觉 · 反应 · 3 连发 · 命中率 · 状态机 · 路点 · 交火走位） | §5.6 BOT 规格 |
| 胜负 / 淘汰（WIN=4 BOT 全 DEAD；LOSE=hp≤0 或 120 s 超时；均不复活） | §5.7 回合规则 / 胜负 / 淘汰 / 重开 |
| 重开（唯一口径：\`R\` 任意游戏态；结算面板「再来一局」/ \`Enter\` 同动作；\`reset()\` 等价） | §5.2、§5.7、§5.11.3 |
| 最小可玩范围 / 不做范围 | §7.1 功能需求（R1–R11 全 P0）、§2.5 范围边界（含「不做（明确 Out of Scope）」表） |
| HUD 与可断言的元素 id | §5.10 HUD 与文案 |
| 自动化验收判据（A-01…A-11） | §7.4 验收标准（Given / When / Then） |
| 接口与判等口径（\`__game\` / \`reset\` / \`snapshot\` / \`stats\`） | §5.11.1、§5.11.3、§5.11.4 |
| \`stats\` 11 个计数器口径（\`botShots\` / \`botHits\` / \`kills\` …） | §5.11.4 口径表 |
| \`step()\` 返回前同步 HUD DOM（manual 模式下 DOM 断言的确定性） | §5.11.5、§5.10 |
| 状态机（LOADING→MENU→PLAYING⇄PAUSED→WIN/LOSE→重开） | §5.1 模式与状态机 |

---

`;

const out = header + '<!-- ===== 以下为逐字摘录，勿手改 ===== -->\n\n' + body + '\n';
fs.writeFileSync(outPath, out, 'utf8');
const buf = fs.readFileSync(outPath);
console.log(JSON.stringify({
  wrote: path.relative(root, outPath),
  bytes: buf.length,
  lines: buf.toString('utf8').split('\n').length - 1,
  sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  slices: SLICES.length,
  specSha256: specSha,
}, null, 2));
}
