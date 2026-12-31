// spec_sync_check.mjs（v1.3 新增）
// 目的：机器核对「规格 §0 速览 ↔ 规格正文 ↔ 证据报告 ↔ 证据 JSON」四处口径一致，
//       并确认证据报告里不再残留 v1.0 的已废弃数值（BOT HP 100 / 弹匣 32 / 换弹 1.6 s / R 换弹 / startRound / queueInput / 视野 18 m·110°）。
// 纯只读，无副作用。用法：node docs/evidence/spec_sync_check.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const specPath = path.join(root, 'docs', '雨夜听雨园-CS-游戏规格.md');
const evPath = path.join(root, 'docs', '验收证据-地图蓝本核对.md');
const bluePath = path.join(root, '雨夜听雨园.html');

const spec = fs.readFileSync(specPath, 'utf8');
const ev = fs.readFileSync(evPath, 'utf8');

const checks = [];
const failures = [];
const push = (id, pass, detail) => { checks.push({ id, pass, detail }); if (!pass) failures.push({ id, detail }); };

// ---- 切段 ----
const tldrStart = spec.indexOf('## 0. 评审速览');
const bodyStart = spec.indexOf('## 1. 产品摘要');
const tldr = tldrStart >= 0 && bodyStart > tldrStart ? spec.slice(tldrStart, bodyStart) : '';
const body = bodyStart >= 0 ? spec.slice(bodyStart) : '';

// S1 标题版本（与规格最新修订行一致）
const title = spec.split('\n')[0] || '';
const latestRev = (spec.match(/^\| (v[0-9.]+) \|/gm) || []).map((x) => x.slice(2, -2)).sort((a, b) => Number(a.slice(1).split('.')[0] * 1000 + a.slice(1).split('.')[1]) - Number(b.slice(1).split('.')[0] * 1000 + b.slice(1).split('.')[1])).pop();
push('S1-规格标题版本与最新修订一致', new RegExp('交付规格（' + latestRev.replace('.', '\\.') + '）').test(title), `title=${title.slice(0, 60)} latestRev=${latestRev}`);

// S2 §0 存在且是一屏可读的压缩段
push('S2-§0速览存在且非空壳', tldr.length > 2500 && tldr.includes('0.1 蓝本事实') && tldr.includes('0.3 玩法闭环'), `tldrChars=${tldr.length}`);

// S3 §0 与正文关键数值逐项一致
const facts = [
  ['弹匣30/备弹120', /弹匣 30 \/ 备弹 120/, /弹匣 \/ 备弹 \| 30 \/ 120/],
  ['换弹1.8s', /换弹：弹匣打空自动 1\.8 s/, /（1\.8 s/],
  ['BOT数量4', /\*\*4 个\*\*、HP 60/, /数量 \| 4/],
  ['BOT HP60', /\*\*4 个\*\*、HP 60/, /\| HP \| 60 \|/],
  ['BOT视野120°/28m', /视野 120°、28 m/, /水平 120°、视距 28 m/],
  ['伤害22/34', /躯干 22 \/ 头 34/, /躯干\/四肢 22，头部 34/],
  ['回合120s', /回合 120 s/, /回合时长 \| 120 s/],
  ['重开键R', /\*\*`R` = 重开本回合/, /\*\*重开键 = `R`\*\*/],
  ['换弹无按键', /无手动换弹键/, /P0 没有手动换弹键/],
  ['WIN=4BOT全DEAD', /4 个 BOT 全部 `DEAD`/, /4 个 BOT 全部 `DEAD`/],
  ['玩家hp100', /hp100/, /"hp": 100/],
];
const drift = facts.filter(([, a, b]) => !(a.test(tldr) && b.test(body))).map(([n, a, b]) => `${n}(tldr=${a.test(tldr)},body=${b.test(body)})`);
push('S3-§0与正文数值一致', drift.length === 0, drift.length ? '不一致: ' + drift.join('; ') : `${facts.length} 项全部双处命中`);

// S4 重开/换弹键位口径在规格中唯一（不得再出现「Enter 重开」「R 换弹」）
const specKeyBad = [/`Enter`\s*重开/, /Enter\s*键?\s*重开/, /`R`\s*换弹/, /R\s*[=＝]\s*换弹/, /换弹键\s*[=＝:：]\s*`?R`?/];
const specKeyHits = specKeyBad.filter((r) => r.test(spec)).map(String);
push('S4-规格键位口径唯一(R重开/无换弹键)', specKeyHits.length === 0, specKeyHits.length ? '命中旧口径: ' + specKeyHits.join(' ') : '重开=`R`，换弹无按键，Enter 仅结算面板同动作');

// S5 证据报告不得残留已废弃口径
const staleEv = ['BOT HP 100', 'BOT 各 100 HP', '弹匣 32', '换弹 1.6', '1.6 s', 'R 换弹', 'StartRound', 'startRound', 'queueInput', '视野 18 m', 'FOV 110°', 'v1.0', 'v1.1', 'v1.2'];
const evStaleHits = staleEv.filter((s) => ev.includes(s));
push('S5-证据报告无废弃旧值', evStaleHits.length === 0, evStaleHits.length ? '残留: ' + evStaleHits.join(', ') : '无旧值残留');

// S6 证据报告覆盖 A1 各核对点且口径与规格一致
const evMust = ['雨夜听雨园.html', 'A1', '重开', '`R`', 'BOT', 'HP 60', '弹匣 30', '1.8 s', '120°', '28 m', '22', '34', '120 s', '不做范围', '最小可玩范围', 'v1.3'];
const evMiss = evMust.filter((s) => !ev.includes(s));
push('S6-证据报告覆盖核对点', evMiss.length === 0, evMiss.length ? '缺失: ' + evMiss.join(', ') : '核对点齐备');

// S7 证据报告内嵌原始输出抄录（不是只写结论）
const rawMarks = ['"ready": true', 'readyAfterMsIncludeBrowserLaunch', 'uniqueQuantizedColors', '"failures": 0', '"summary": "PASS"'];
const rawMiss = rawMarks.filter((s) => !ev.includes(s));
push('S7-证据报告含浏览器原始输出', rawMiss.length === 0, rawMiss.length ? '缺原始输出标记: ' + rawMiss.join(', ') : '含 blueprint_check / shot_stats / arena_precheck / spec_consistency_check 原始输出');

// S8 证据 JSON 落盘且字段有效
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(path.join(here, p), 'utf8')); } catch (e) { return { __err: String(e) }; } };
const bp = readJson('blueprint_check.json');
const ss = readJson('shot_stats.json');
const ap = readJson('arena_precheck.json');
const sc = readJson('spec_consistency_check.json');
const jsonBad = [];
const mtimeAgeH = (p) => (Date.now() - fs.statSync(path.join(here, p)).mtimeMs) / 3600000;
const bpAge = mtimeAgeH('blueprint_check.json');
if (bp.ready !== true || bp.errors !== '[]' || bp.glError === undefined && bp.initError !== '') jsonBad.push('blueprint_check');
if (!(bpAge < 24)) jsonBad.push(`blueprint_check.json 过旧(${bpAge.toFixed(1)}h)`);
if (!(ss.uniqueQuantizedColors > 1000) || !(ss.stdLum > 10)) jsonBad.push('shot_stats');
if (!(ap.summary && ap.summary.failures === 0)) jsonBad.push('arena_precheck');
if (sc.summary !== 'PASS') jsonBad.push('spec_consistency_check');
push('S8-证据JSON有效且新鲜', jsonBad.length === 0, jsonBad.length ? '异常: ' + jsonBad.join(', ') : `blueprint.ready=${bp.ready}(${bp.readyAfterMsIncludeBrowserLaunch}ms, 文件 ${bpAge.toFixed(1)}h 前写入); shot.colors=${ss.uniqueQuantizedColors}; arena.failures=${ap.summary.failures}; consistency=${sc.summary}`);

// S9 蓝本未被改动
const buf = fs.readFileSync(bluePath);
const sha = crypto.createHash('sha256').update(buf).digest('hex');
const lines = buf.toString('utf8').split('\n').length - (buf.toString('utf8').endsWith('\n') ? 1 : 0);
push('S9-蓝本只读未改', sha.startsWith('b8e1856c') && sha.endsWith('02cd3') && lines === 7215, `sha256=${sha.slice(0, 12)}…${sha.slice(-6)}, lines=${lines}, bytes=${buf.length}`);

const out = {
  check: 'spec-sync',
  capturedAtLocal: new Date().toISOString(),
  spec: path.basename(specPath),
  specLines: spec.split('\n').length,
  tldrChars: tldr.length,
  checks,
  failures: failures.length,
  summary: failures.length === 0 ? 'PASS' : 'FAIL',
};
console.log(JSON.stringify(out, null, 2));
