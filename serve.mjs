// Serves the page on this computer. No packages needed.   PORT  where to listen (5392)   HOST  who may connect (127.0.0.1, only this computer)
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { join, normalize, extname, sep } from 'node:path'; import { fileURLToPath } from 'node:url';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const root = fileURLToPath(new URL('./app/', import.meta.url)), port = Number(process.env.PORT ?? 5392), host = process.env.HOST ?? '127.0.0.1';
createServer(async (q, r) => {
  try {
    const file = join(root, normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^([\\/]|\.\.)+/, '') || 'index.html'); if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error('outside');
    const b = await readFile(file); r.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }); r.end(b);
  } catch { r.writeHead(404); r.end(); }
}).listen(port, host, () => console.log(`http://localhost:${port}`));
