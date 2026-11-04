#!/usr/bin/env node
/**
 * serve.mjs — 為工作室啟動一個本地 HTTP 伺服器。
 *
 * 為什麼需要：直接用 file:// 開啟時，瀏覽器禁止讀取其他目錄的檔案，
 * 工作室就讀不到 library/。這是一條不能繞過的安全限制，
 * 所以改用一個唯讀的本地伺服器來提供檔案。
 *
 * 安全性：只綁定 127.0.0.1（不对外开放），且只提供 GET/HEAD。
 *
 * 用法：node studio/serve.mjs [port]
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2]) || 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

/**
 * 解析請求路徑，並確保結果不會逃出 ROOT。
 * 沒有這道檢查，`GET /../../secret` 就能讀到專案外的檔案。
 */
function resolveSafe(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const rel = normalize(decoded).replace(/^([/\\])+/, '');
  const abs = join(ROOT, rel);
  const rootWithSep = ROOT.endsWith(sep) ? ROOT : ROOT + sep;
  if (abs !== ROOT && !abs.startsWith(rootWithSep)) return null;
  return abs;
}

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('僅支援 GET / HEAD');
  }

  let target = resolveSafe(req.url === '/' ? '/studio/index.html' : req.url);
  if (!target) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('拒絕存取：路徑超出專案範圍');
  }

  try {
    let info = await stat(target);
    if (info.isDirectory()) {
      target = join(target, 'index.html');
      info = await stat(target);
    }

    const body = await readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME[extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('找不到：' + req.url);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  My BP 工作室已啟動');
  console.log('');
  console.log(`  請在瀏覽器打開：  http://127.0.0.1:${PORT}/studio/`);
  console.log('');
  console.log(`  提供目錄：${ROOT}`);
  console.log('  按 Ctrl+C 停止');
  console.log('');
});
