#!/usr/bin/env node
/**
 * extract.mjs — 把一份資產抽取成獨立可用的快照。
 *
 * 為什麼這樣做：抽取產物必須是唯讀快照，才能同時保證
 *   (a) 下游專案隨便改都碰不到 library/，
 *   (b) library/ 改進後下游能用同一指令重新取得而無衝突。
 *
 * 用法：
 *   node scripts/extract.mjs <asset-id>              抽取單一資產
 *   node scripts/extract.mjs <asset-id> --list       只列出會抽取哪些檔案
 *   node scripts/extract.mjs --all                   抽取所有 stable 資產
 */
import {
  readFileSync, writeFileSync, mkdirSync, readdirSync,
  existsSync, statSync, rmSync, copyFileSync,
} from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIBRARY = join(ROOT, 'library');
const EXPORTS = join(LIBRARY, '_exports');
const TYPES = ['styles', 'interfaces', 'principles', 'components', 'compositions'];

const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 16);

function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let val = kv[2].trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      val = val.slice(1, -1).split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    } else if (val === 'true' || val === 'false') {
      val = val === 'true';
    } else {
      val = val.replace(/^['"]|['"]$/g, '');
    }
    out[kv[1]] = val;
  }
  return out;
}

/** 找出資產目錄與其中繼資料。 */
function locate(id) {
  for (const type of TYPES) {
    const dir = join(LIBRARY, type, id);
    const f = join(dir, 'ASSET.md');
    if (existsSync(f)) {
      return { id, type: type.replace(/s$/, ''), dir, fm: parseFrontmatter(readFileSync(f, 'utf8')) || {} };
    }
  }
  return null;
}

/**
 * 收集該抽取的檔案。
 *
 * 兩類資產的抽取內容不同：
 *   - 元件／介面：主要是 files/ 裡的實作 + tokens.json
 *   - 原理／風格：沒有實作檔案，ASSET.md 本身就是交付物
 *     （原理的價值在於那段判斷依據，把它抽出去才有意義）
 * 因此 ASSET.md 一律納入；files/ 與 tokens.json 則有才收。
 */
function collectFiles(asset) {
  const out = [join(asset.dir, 'ASSET.md')];

  const filesDir = join(asset.dir, 'files');
  const walk = (d) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(p);
    }
  };
  if (existsSync(filesDir)) walk(filesDir);

  const tokens = join(asset.dir, 'tokens.json');
  if (existsSync(tokens)) out.push(tokens);

  // preview.html 一併帶走：抽取出去的資產若自帶可視示例，
  // 下游不必回頭找原始庫就能確認「這東西長什麼樣」。
  const preview = join(asset.dir, 'preview.html');
  if (existsSync(preview)) out.push(preview);

  return out;
}

/** 抽取前的守門檢查——規格裡的硬規則在程式層執行，不靠自律。 */
function guard(asset) {
  const problems = [];
  if (asset.fm.status !== 'stable') {
    problems.push(`status 為「${asset.fm.status || '未設定'}」——只有 stable 資產可抽取（draft/review 還在變，抽出去就是製造漂移）`);
  }
  if (asset.fm.extractable !== true) {
    problems.push('extractable 不是 true——此資產明確標示為不可抽取');
  }
  return problems;
}

function extract(id, { listOnly = false } = {}) {
  const asset = locate(id);
  if (!asset) {
    console.error(`找不到資產「${id}」。先跑 node scripts/build-index.mjs 看現有資產。`);
    process.exitCode = 1;
    return false;
  }

  const problems = guard(asset);
  if (problems.length) {
    console.error(`拒絕抽取 ${id}：`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exitCode = 1;
    return false;
  }

  const files = collectFiles(asset);
  if (!files.length) {
    console.error(`拒絕抽取 ${id}：沒有可抽取的檔案（files/ 與 tokens.json 皆空）。`);
    process.exitCode = 1;
    return false;
  }

  const version = asset.fm.version || '0.0.0';
  const outDir = join(EXPORTS, `${id}@${version}`);

  console.log(`抽取 ${id} @ ${version}`);
  for (const f of files) console.log(`  ${relative(asset.dir, f).replace(/\\/g, '/')}`);
  if (listOnly) return true;

  // 快照必須從乾淨狀態重建，否則上一次抽取的殘留會偽裝成這次的內容。
  if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const manifest = {
    asset: id,
    type: asset.type,
    name: asset.fm.name || id,
    version,
    whenToUse: asset.fm['when-to-use'] || '',
    related: Array.isArray(asset.fm.related) ? asset.fm.related : asset.fm.related ? [asset.fm.related] : [],
    extractedAt: new Date().toISOString(),
    sourcePath: `library/${asset.type}s/${id}`,
    files: [],
  };

  for (const f of files) {
    const rel = relative(asset.dir, f).replace(/\\/g, '/');
    const dest = join(outDir, rel);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(f, dest);
    manifest.files.push({ path: rel, sha256: hash(readFileSync(f)) });
  }

  const readme = [
    `# ${manifest.name}（抽取產物）`,
    '',
    `> 本目錄由 \`scripts/extract.mjs\` 自動產生，**請勿手改**——下次抽取會無聲覆蓋。`,
    '',
    `- 來源資產: \`${manifest.sourcePath}\``,
    `- 版本: \`${version}\``,
    `- 抽取時間: ${manifest.extractedAt}`,
    `- 適用時機: ${manifest.whenToUse || '（未填）'}`,
    '',
    '## 使用方式',
    '',
    '1. 把本目錄整包複製進目標專案。',
    '2. 依下方檔案清單接入。**不要**從目標專案反向引用 `library/` 路徑。',
    '3. 若需改進，改來源資產並升版，再用同一指令重新抽取。',
    '',
    '## 檔案清單',
    '',
    ...manifest.files.map((f) => `- \`${f.path}\` （sha256: \`${f.sha256}\`）`),
    '',
    '## 依賴',
    '',
    manifest.related.length ? manifest.related.map((r) => `- ${r}`).join('\n') : '無',
    '',
  ].join('\n');

  writeFileSync(join(outDir, 'README.md'), readme, 'utf8');
  writeFileSync(join(outDir, 'MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log(`  → ${relative(ROOT, outDir).replace(/\\/g, '/')}（${manifest.files.length} 個檔案）`);
  return true;
}

const args = process.argv.slice(2);
const listOnly = args.includes('--list');
const all = args.includes('--all');
const targets = args.filter((a) => !a.startsWith('--'));

// 只有「沒有 --all 也沒有指名資產」時才印用法；
// --all 本身就是完整指令，不該被當成缺少參數。
if (args.includes('--help') || (!all && !targets.length)) {
  console.log('用法：node scripts/extract.mjs <asset-id> [--list] ｜ --all');
  process.exit(0);
}

if (all) {
  const idxPath = join(LIBRARY, '_meta', 'index.json');
  if (!existsSync(idxPath)) {
    console.error('找不到索引，請先跑 node scripts/build-index.mjs');
    process.exit(1);
  }
  const idx = JSON.parse(readFileSync(idxPath, 'utf8'));
  const ok = idx.assets.filter((a) => a.status === 'stable' && a.extractable);
  if (!ok.length) {
    console.log('沒有可抽取的資產（需要 status: stable 且 extractable: true）。');
    process.exit(0);
  }
  for (const a of ok) extract(a.id, { listOnly });
} else {
  for (const t of targets) extract(t, { listOnly });
}
