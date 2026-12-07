import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi } from './api.ts';

const PORT = Number(process.env.PORT ?? 5180);
const HOST = '127.0.0.1'; // usage local uniquement : jamais exposé sur le réseau
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const isProd = process.argv.includes('--prod');

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

async function createFrontHandler(): Promise<Handler> {
  if (isProd) return serveStatic(join(ROOT, 'dist'));
  const { createServer } = await import('vite');
  const vite = await createServer({ root: join(ROOT, 'web'), server: { middlewareMode: true }, appType: 'spa' });
  return (req, res) => vite.middlewares(req, res);
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};

function serveStatic(dir: string): Handler {
  return async (req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    const file = normalize(join(dir, path === '/' ? 'index.html' : path));
    if (!file.startsWith(dir)) {
      res.writeHead(403).end();
      return;
    }
    try {
      if (!(await stat(file)).isFile()) throw new Error();
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404).end();
    }
  };
}

const front = await createFrontHandler();

http
  .createServer((req, res) => {
    if (req.url?.startsWith('/api/')) void handleApi(req, res);
    else front(req, res);
  })
  .listen(PORT, HOST, () => {
    console.log(`compressall prêt sur http://localhost:${PORT} (${isProd ? 'prod' : 'dev'})`);
  });
