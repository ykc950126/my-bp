#!/usr/bin/env node
/**
 * verify.mjs — 系統自檢。
 *
 * 為什麼需要：這套架構的核心承諾是「抽取不污染」與「只有 stable 可抽取」。
 * 這兩條若默默失效，你會在很久之後才發現——那時已經有一堆下游專案
 * 建立在壞掉的基礎上。這個腳本把承諾變成可重複執行的檢查。
 *
 * 用法：node scripts/verify.mjs
 * 退出碼：0 = 全部通過，1 = 有檢查失敗
 */
import { readFileSync, existsSync, readdirSync, statSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const NODE = process.execPath;

const results = [];
const check = (name, fn) => {
  try {
    const detail = fn();
    results.push({ name, ok: true, detail: detail || '' });
  } catch (err) {
    results.push({ name, ok: false, detail: err.message });
  }
};
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

/* ---- 1. 必要檔案存在 ---- */

const REQUIRED = [
  'CLAUDE.md', 'GLOSSARY.md', 'README.md',
  'library/_meta/ASSET-SPEC.md', 'library/_meta/TEMPLATE.md', 'library/_meta/index.json',
  'scripts/build-index.mjs', 'scripts/extract.mjs',
  'studio/index.html', 'studio/studio.css', 'studio/studio.js', 'studio/serve.mjs',
  'docs/standards/agents.md', 'docs/standards/extraction.md',
  'docs/standards/architecture.md', 'docs/standards/sedimentation.md', 'docs/standards/process.md',
  '.dsh/skills/curator/SKILL.md', '.dsh/skills/extractor/SKILL.md',
  '.dsh/skills/composer/SKILL.md', '.dsh/skills/auditor/SKILL.md',
  '.dsh/skills/sedimenter/SKILL.md', '.dsh/skills/steward/SKILL.md',
];

check('必要檔案齊全', () => {
  const missing = REQUIRED.filter((f) => !existsSync(join(ROOT, f)));
  assert(!missing.length, `缺少：${missing.join(', ')}`);
  return `${REQUIRED.length} 項全部存在`;
});

/* ---- 2. 語言權威 ---- */

check('GLOSSARY.md frontmatter 有 documentLanguage', () => {
  const t = readFileSync(join(ROOT, 'GLOSSARY.md'), 'utf8');
  const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert(m, '沒有 frontmatter');
  const lang = (m[1].match(/^documentLanguage:\s*(.+)$/m) || [])[1];
  assert(lang, '沒有 documentLanguage 鍵');
  assert(lang.trim() === 'zh-Hant', `應為 zh-Hant，實際為 ${lang.trim()}`);
  return 'zh-Hant';
});

/* ---- 3. 技能 frontmatter 完整 ---- */

check('六個技能 frontmatter 完整（name/description/when-to-use）', () => {
  const dir = join(ROOT, '.dsh/skills');
  const skills = readdirSync(dir).filter((d) => statSync(join(dir, d)).isDirectory());
  const bad = [];
  for (const s of skills) {
    const f = join(dir, s, 'SKILL.md');
    if (!existsSync(f)) { bad.push(`${s}: 無 SKILL.md`); continue; }
    const t = readFileSync(f, 'utf8');
    const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!m) { bad.push(`${s}: 無 frontmatter`); continue; }
    for (const k of ['name', 'description', 'when-to-use']) {
      if (!new RegExp(`^${k}:\\s*\\S`, 'm').test(m[1])) bad.push(`${s}: 缺 ${k}`);
    }
  }
  assert(!bad.length, bad.join('; '));
  return `${skills.length} 個技能通過`;
});

/* ---- 4. 索引可重建且一致 ---- */

check('索引可重建', () => {
  const out = execFileSync(NODE, [join(ROOT, 'scripts/build-index.mjs')], { encoding: 'utf8' });
  const m = out.match(/資產總數 (\d+)/);
  assert(m, `輸出格式不符：${out}`);
  return `資產總數 ${m[1]}`;
});

/* ---- 5. 索引與實際目錄一致 ---- */

check('索引與實際資產目錄一致', () => {
  const idx = JSON.parse(readFileSync(join(ROOT, 'library/_meta/index.json'), 'utf8'));
  const TYPES = ['styles', 'interfaces', 'principles', 'components', 'compositions'];
  let actual = 0;
  for (const t of TYPES) {
    const d = join(ROOT, 'library', t);
    if (!existsSync(d)) continue;
    actual += readdirSync(d).filter((e) => !e.startsWith('_') && statSync(join(d, e)).isDirectory()).length;
  }
  assert(idx.assets.length === actual, `索引 ${idx.assets.length} 筆，實際 ${actual} 筆`);
  assert(!idx.warnings.length, `索引有警告：${idx.warnings.join('; ')}`);
  return `${actual} 筆一致，無警告`;
});

/* ---- 6. 抽取守門：draft 必須被拒絕 ---- */

check('守門：draft 資產被拒絕抽取', () => {
  const dir = join(ROOT, 'library/styles/__verify-draft');
  mkdtempSync(join(tmpdir(), 'verify-'));   // 確保 tmpdir 可用
  try {
    execFileSync(NODE, ['-e', `
      const fs=require('fs');
      fs.mkdirSync(${JSON.stringify(dir)},{recursive:true});
      fs.writeFileSync(${JSON.stringify(join(dir, 'ASSET.md'))},
        '---\\nid: __verify-draft\\ntype: style\\nstatus: draft\\nextractable: true\\n---\\n# t\\n','utf8');
    `]);
    let rejected = false;
    try {
      execFileSync(NODE, [join(ROOT, 'scripts/extract.mjs'), '__verify-draft'], { encoding: 'utf8', stdio: 'pipe' });
    } catch { rejected = true; }
    assert(rejected, 'draft 資產竟被允許抽取——守門失效');
    return '正確拒絕';
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ---- 7. 抽取守門：extractable:false 必須被拒絕 ---- */

check('守門：extractable=false 資產被拒絕', () => {
  const dir = join(ROOT, 'library/styles/__verify-noext');
  try {
    execFileSync(NODE, ['-e', `
      const fs=require('fs');
      fs.mkdirSync(${JSON.stringify(dir)},{recursive:true});
      fs.writeFileSync(${JSON.stringify(join(dir, 'ASSET.md'))},
        '---\\nid: __verify-noext\\ntype: style\\nstatus: stable\\nextractable: false\\n---\\n# t\\n','utf8');
    `]);
    let rejected = false;
    try {
      execFileSync(NODE, [join(ROOT, 'scripts/extract.mjs'), '__verify-noext'], { encoding: 'utf8', stdio: 'pipe' });
    } catch { rejected = true; }
    assert(rejected, 'extractable:false 竟被允許抽取——守門失效');
    return '正確拒絕';
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* ---- 8. 抽取守門：不存在的資產必須被拒絕 ---- */

check('守門：不存在的資產被拒絕', () => {
  let rejected = false;
  try {
    execFileSync(NODE, [join(ROOT, 'scripts/extract.mjs'), '__definitely-not-an-asset'], { encoding: 'utf8', stdio: 'pipe' });
  } catch { rejected = true; }
  assert(rejected, '不存在的資產竟被接受');
  return '正確拒絕';
});

/* ---- 9. 抽取產物完整性 ---- */

check('抽取產物含 README.md 與 MANIFEST.json', () => {
  const idx = JSON.parse(readFileSync(join(ROOT, 'library/_meta/index.json'), 'utf8'));
  const target = idx.assets.find((a) => a.status === 'stable' && a.extractable);
  if (!target) return '（無 stable 資產，跳過）';

  execFileSync(NODE, [join(ROOT, 'scripts/extract.mjs'), target.id], { encoding: 'utf8', stdio: 'pipe' });
  const outDir = join(ROOT, 'library/_exports', `${target.id}@${target.version}`);
  for (const f of ['README.md', 'MANIFEST.json', 'ASSET.md']) {
    assert(existsSync(join(outDir, f)), `產物缺少 ${f}`);
  }
  const man = JSON.parse(readFileSync(join(outDir, 'MANIFEST.json'), 'utf8'));
  assert(man.files.length > 0, 'MANIFEST 沒有檔案清單');
  assert(man.files.every((f) => f.sha256), 'MANIFEST 有檔案缺雜湊');
  return `${target.id}@${target.version}，${man.files.length} 檔皆有雜湊`;
});

/* ---- 10. 規範索引無死連結 ---- */

check('CLAUDE.md 規範索引無死連結', () => {
  const t = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8');
  const paths = [...t.matchAll(/`((?:library|docs|scripts|studio|\.dsh)\/[\w\-./]+)`/g)].map((m) => m[1]);
  const dead = paths.filter((p) => !existsSync(join(ROOT, p)));
  assert(!dead.length, `死連結：${dead.join(', ')}`);
  return `${paths.length} 個連結全部有效`;
});

/* ---- 11. 伺服器路徑防護 ---- */

check('studio/serve.mjs 含目錄穿越防護', () => {
  const t = readFileSync(join(ROOT, 'studio/serve.mjs'), 'utf8');
  assert(/rootWithSep/.test(t) && /startsWith\(rootWithSep\)/.test(t),
    '缺少路徑逃逸檢查');
  assert(/127\.0\.0\.1/.test(t), '未綁定 127.0.0.1');
  return '有邊界檢查且只綁本機';
});

/* ---- 12. 未清理的測試殘留 ---- */

check('無測試殘留資產', () => {
  const TYPES = ['styles', 'interfaces', 'principles', 'components', 'compositions'];
  const leaks = [];
  for (const t of TYPES) {
    const d = join(ROOT, 'library', t);
    if (!existsSync(d)) continue;
    for (const e of readdirSync(d)) {
      if (e.startsWith('__verify') || e.startsWith('_gate')) leaks.push(`${t}/${e}`);
    }
  }
  assert(!leaks.length, `殘留：${leaks.join(', ')}`);
  return '乾淨';
});

/* ---- 報告 ---- */

const pass = results.filter((r) => r.ok).length;
const fail = results.length - pass;

console.log('');
console.log('  My BP 系統自檢');
console.log('  ' + '─'.repeat(58));
for (const r of results) {
  const mark = r.ok ? '\u2713' : '\u2717';
  console.log(`  ${mark} ${r.name}`);
  if (r.detail) console.log(`      ${r.detail}`);
}
console.log('  ' + '─'.repeat(58));
console.log(`  ${pass} 通過 ｜ ${fail} 失敗`);
console.log('');

process.exit(fail ? 1 : 0);
