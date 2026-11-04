#!/usr/bin/env node
/**
 * build-index.mjs — 掃描 library/ 產出機器可讀索引。
 *
 * 為什麼需要：AI 與 studio 都不該靠遍歷目錄來發現資產。
 * 一份索引讓「有哪些資產、各是什麼、能不能抽」變成一次讀取。
 *
 * 產出：library/_meta/index.json
 * 用法：node scripts/build-index.mjs
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIBRARY = join(ROOT, 'library');
const TYPES = ['styles', 'interfaces', 'principles', 'components', 'compositions'];

/** 解析 ASSET.md 的 YAML frontmatter。刻意保持極簡：只支援本規格用到的形狀。 */
function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let val = kv[2].trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      val = val.slice(1, -1).split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    } else if (val === 'true' || val === 'false') {
      val = val === 'true';
    } else {
      val = val.replace(/^['"]|['"]$/g, '');
    }
    out[key] = val;
  }
  return out;
}

/** 從 ASSET.md 抓「一句話」——frontmatter 後第一個 blockquote。 */
function parseOneLiner(text) {
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---/, '');
  const m = body.match(/^\s*>\s*(.+)$/m);
  return m ? m[1].trim() : '';
}

const assets = [];
const warnings = [];

for (const type of TYPES) {
  const dir = join(LIBRARY, type);
  if (!existsSync(dir)) continue;
  const singular = type.replace(/s$/, '');

  for (const entry of readdirSync(dir)) {
    const assetDir = join(dir, entry);
    if (!statSync(assetDir).isDirectory()) continue;
    if (entry.startsWith('_')) continue;
    const assetFile = join(assetDir, 'ASSET.md');

    if (!existsSync(assetFile)) {
      warnings.push(`${type}/${entry}: 缺少 ASSET.md，已跳過`);
      continue;
    }

    const text = readFileSync(assetFile, 'utf8');
    const fm = parseFrontmatter(text);
    if (!fm || !fm.id) {
      warnings.push(`${type}/${entry}: frontmatter 缺失或無 id，已跳過`);
      continue;
    }

    // 規格一致性檢查：這些是最容易寫錯、後果最直接的三項。
    if (fm.id !== entry) warnings.push(`${type}/${entry}: id「${fm.id}」與目錄名不符`);
    if (fm.type && fm.type !== singular) warnings.push(`${type}/${entry}: type「${fm.type}」與所在目錄不符`);

    assets.push({
      id: fm.id,
      type: fm.type || singular,
      name: fm.name || fm.id,
      version: fm.version || '0.0.0',
      status: fm.status || 'draft',
      oneLiner: parseOneLiner(text),
      whenToUse: fm['when-to-use'] || '',
      tags: Array.isArray(fm.tags) ? fm.tags : fm.tags ? [fm.tags] : [],
      related: Array.isArray(fm.related) ? fm.related : fm.related ? [fm.related] : [],
      extractable: fm.extractable === true,
      updated: fm.updated || '',
      path: `library/${type}/${entry}`,
      hasPreview: existsSync(join(assetDir, 'preview.html')),
      hasTokens: existsSync(join(assetDir, 'tokens.json')),
      hasFiles: existsSync(join(assetDir, 'files')),
    });
  }
}

assets.sort((a, b) => (a.type === b.type ? a.id.localeCompare(b.id) : a.type.localeCompare(b.type)));

const index = {
  generatedAt: new Date().toISOString(),
  libraryRoot: 'library',
  counts: {
    total: assets.length,
    byType: TYPES.reduce((acc, t) => {
      const s = t.replace(/s$/, '');
      acc[s] = assets.filter((a) => a.type === s).length;
      return acc;
    }, {}),
    stable: assets.filter((a) => a.status === 'stable').length,
    extractable: assets.filter((a) => a.extractable && a.status === 'stable').length,
  },
  warnings,
  assets,
};

const outPath = join(LIBRARY, '_meta', 'index.json');
writeFileSync(outPath, JSON.stringify(index, null, 2) + '\n', 'utf8');

console.log(`索引已建立：${outPath}`);
console.log(`  資產總數 ${index.counts.total} ｜ stable ${index.counts.stable} ｜ 可抽取 ${index.counts.extractable}`);
if (warnings.length) {
  console.log('\n警告：');
  for (const w of warnings) console.log(`  - ${w}`);
}
