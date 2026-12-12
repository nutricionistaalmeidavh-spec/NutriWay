import { replicaLimits } from '../packages/shared/src/workspace-sync.ts';
import { createServer } from 'node:http';
import { openClinicalStore } from '../apps/desktop/src/clinical-store.ts';
import { clinicalApi } from '../apps/api/src/clinical.ts';
import { resetMailer } from '../apps/api/src/mail.ts';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const port = Number(process.env.NW_PORT || 8787),
  origin = new URL(process.env.NW_ORIGIN || 'http://localhost:' + port);
if (
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535 ||
  origin.pathname !== '/' ||
  origin.search ||
  origin.hash ||
  origin.username ||
  origin.password ||
  !(
    origin.protocol === 'https:' ||
    (origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname))
  )
)
  throw Error('Configure NW_ORIGIN HTTPS ou localhost');
const root = fileURLToPath(new URL('../apps/web/dist/', import.meta.url)),
  dir = resolve(process.env.NW_DATA || './nutriway-data');
await stat(resolve(root, 'index.html'));
const db = openClinicalStore(dir);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};
const csp =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'self'; worker-src 'self'; manifest-src 'self'";
const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
};
const server = createServer(async (req, res) => {
  try {
    if (!req.url?.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\'))
      return send(res, 400, 'Invalid path');
    const url = new URL(req.url, origin);
    if (url.origin !== origin.origin) return send(res, 400, 'Invalid origin');
    if (url.pathname === '/health')
      return send(res, 200, JSON.stringify({ ok: true, service: 'nutriway-self-host' }), {
        'Content-Type': 'application/json',
      });
    if (url.pathname.startsWith('/api/')) {
      if (!['GET', 'POST', 'PUT'].includes(req.method)) return send(res, 405, 'Invalid method');
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (
          size >
          (process.env.NW_SYNC === '1' && /^\/api\/w\/[^/]+\/replica(?:\/delta)?$/.test(url.pathname)
            ? replicaLimits.transportBytes
            : /^\/api\/w\/[^/]+\/attachments\/[^/]+$/.test(url.pathname)
              ? 1_500_000
              : 64000)
        ) {
          send(res, 413, 'Request too large');
          return;
        }
        chunks.push(chunk);
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers.set(k, v);
      }
      const r = await clinicalApi(
        new Request(url, {
          method: req.method,
          headers,
          ...(req.method === 'GET' ? {} : { body: Buffer.concat(chunks) }),
        }),
        db,
        {
          workspaceSync: process.env.NW_SYNC === '1',
          sendReset: resetMailer(process.env.NUTRIWAY_MAIL_RELAY_URL, process.env.NUTRIWAY_MAIL_RELAY_TOKEN),
        },
      );
      return send(res, r.status, Buffer.from(await r.arrayBuffer()), Object.fromEntries(r.headers));
    }
    if (req.method !== 'GET') return send(res, 405, 'Invalid method');
    const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const path = resolve(root, '.' + pathname),
      base = resolve(root);
    if (!path.startsWith(base + sep) || !mime[extname(path)]) return send(res, 404, 'Not found');
    let content;
    try {
      content = await readFile(path);
    } catch {
      return send(res, 404, 'Not found');
    }
    return send(res, 200, content, { 'Content-Type': mime[extname(path)], 'Content-Security-Policy': csp });
  } catch {
    return send(res, 500, 'Falha local');
  }
});
server.requestTimeout = 30000;
server.headersTimeout = 15000;
server.listen(port, '127.0.0.1', () =>
  console.log('NutriWay self-host local: ' + origin.origin + ' (somente homologação fictícia)'),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () =>
    server.close(() => {
      db.close();
      process.exit(0);
    }),
  );
