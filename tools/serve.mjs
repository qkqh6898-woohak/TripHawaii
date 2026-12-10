#!/usr/bin/env node
// 노트북에서 앱을 미리 보는 작은 서버 (GitHub Pages 와 같은 /TripHawaii/ 경로로 띄운다)
//   node tools/serve.mjs            → http://127.0.0.1:8765/TripHawaii/
//   node tools/serve.mjs 9000       → 포트 지정
//   node tools/serve.mjs --host 0.0.0.0  → 같은 Wi-Fi에서 PC의 IP로 접속
// 시각을 바꿔 보려면 주소 끝에 ?now=2026-11-17T09:12 (하와이 시각)
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

// ALOHA_ROOT: 다른 폴더(테스트용 사본)를 대상으로 돌릴 때 지정
const ROOT = await realpath(process.env.ALOHA_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const BASE = '/TripHawaii/';
const { values, positionals } = parseArgs({
  options: { host: { type: 'string' } },
  allowPositionals: true,
});
const HOST = values.host || '127.0.0.1';
const PORT = Number(positionals[0]) || 8765;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.enc': 'application/octet-stream', '.md': 'text/plain; charset=utf-8',
};
// 저장소에는 있지만 사이트로 내보내면 안 되는 경로
const BLOCKED = ['private', 'node_modules'];

function blockedPart(part) {
  if (part === '.' || part === '..') return false;
  return part.startsWith('.') || BLOCKED.includes(part.toLowerCase())
    || (process.platform === 'win32' && /:|[. ]$/.test(part));
}

function forbiddenFile(file) {
  const pathFromRoot = relative(ROOT, file);
  const parts = pathFromRoot.split(sep);
  return isAbsolute(pathFromRoot) || parts[0] === '..' || parts.some(blockedPart);
}

const server = createServer(async (req, res) => {
  try {
    // URL 파서가 ../ 를 지우기 전에 요청 경로를 검사한다.
    let pathname;
    try {
      pathname = decodeURIComponent(req.url.split('?', 1)[0]).replaceAll('\\', '/');
    } catch {
      res.writeHead(400); res.end('bad request'); return;
    }
    if (pathname === '/') { res.writeHead(302, { Location: BASE }); res.end(); return; }
    if (!pathname.startsWith(BASE)) { res.writeHead(404); res.end('not found'); return; }
    let rel = pathname.slice(BASE.length) || 'index.html';
    if (rel.endsWith('/')) rel += 'index.html';
    const requested = resolve(ROOT, rel);
    if (rel.split('/').some(blockedPart) || forbiddenFile(requested)) { res.writeHead(403); res.end('forbidden'); return; }
    const file = await realpath(requested).catch(() => null);
    if (file && forbiddenFile(file)) { res.writeHead(403); res.end('forbidden'); return; }
    const info = file && await stat(file).catch(() => null);
    if (!info || !info.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('not found'); return; }
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(await readFile(file));
  } catch (e) {
    res.writeHead(500);
    res.end(String(e && e.message));
  }
});

server.listen(PORT, HOST, () => console.log(`Aloha Trip 미리보기 → http://${HOST}:${PORT}${BASE}`));
