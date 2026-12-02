// Local server: receives hook events, streams camp state to the page,
// and serves the page itself. `startServer()` is what a future Electron
// main process calls, so keep it free of CLI-only code.

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Camp } from './camp.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const THREE_DIR = path.join(ROOT, 'node_modules', 'three');

export const DEFAULT_PORT = 47821;

export function defaultDataDir() {
  if (process.env.AGENTSCAPE_DATA_DIR) return process.env.AGENTSCAPE_DATA_DIR;
  // A folder in the user profile. Not AppData: apps installed from the Microsoft
  // Store (and terminals they open) get their own private copy of AppData, so
  // the same path could hold different progress depending on who started us.
  const dir = path.join(os.homedir(), '.agentscape');
  const file = path.join(dir, 'camp-state.json');
  if (!fs.existsSync(file)) {
    // Carry over progress from older locations; keep whichever is furthest along.
    const base = process.env.APPDATA || path.join(os.homedir(), '.config');
    let best = null, bestStones = -1;
    for (const old of [path.join(base, 'agentscape'), path.join(base, 'himal-camp')]) {
      try {
        const stones = Number(JSON.parse(fs.readFileSync(path.join(old, 'camp-state.json'), 'utf8')).stones) || 0;
        if (stones > bestStones) { best = old; bestStones = stones; }
      } catch { /* not there */ }
    }
    if (best) {
      try { fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(path.join(best, 'camp-state.json'), file); } catch { /* start fresh */ }
    }
  }
  return dir;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveFile(res, baseDir, relPath) {
  const filePath = path.normalize(path.join(baseDir, relPath));
  if (!filePath.startsWith(baseDir)) { res.writeHead(403).end(); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function startServer({ port = DEFAULT_PORT, host = '127.0.0.1', dataDir = defaultDataDir() } = {}) {
  const camp = new Camp({ dataDir });
  const clients = new Set();

  const broadcast = (msg) => {
    const line = `data: ${JSON.stringify(msg)}\n\n`;
    for (const res of clients) res.write(line);
  };
  camp.on('message', broadcast);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const p = decodeURIComponent(url.pathname);

    if (p === '/api/event' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const ok = camp.handleHook(JSON.parse(body || '{}'));
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' }).end('{"ok":false}');
      }
      return;
    }

    if (p === '/api/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`data: ${JSON.stringify(camp.snapshot())}\n\n`);
      clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 25000);
      req.on('close', () => { clearInterval(ping); clients.delete(res); });
      return;
    }

    if (p === '/api/state') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ app: 'agentscape', ...camp.snapshot() }));
      return;
    }

    if (req.method !== 'GET') { res.writeHead(405).end(); return; }

    if (p.startsWith('/vendor/three/')) {
      serveFile(res, THREE_DIR, p.slice('/vendor/three/'.length));
      return;
    }
    serveFile(res, PUBLIC_DIR, p === '/' ? 'index.html' : p);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const url = `http://${host}:${port}/`;
      resolve({
        url,
        port,
        camp,
        server,
        close: () => new Promise((r) => { camp.close(); for (const c of clients) c.end(); server.close(() => r()); }),
      });
    });
  });
}
