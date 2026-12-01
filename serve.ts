// Emberfall — a tiny static server for game/ (Node 22, standard library
// only), so the entry can be played locally without a build step.
// `node serve.ts` serves game/ on http://localhost:8080 (or --port N).
// Development convenience only, not part of the graded game.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const requested = portIndex === -1 ? 8080 : Number(args[portIndex + 1]);
const port = Number.isInteger(requested) && requested > 0 && requested < 65536 ? requested : 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

createServer((request, response) => {
  const rawPath = decodeURIComponent(request.url.split('?')[0]);
  const safe = normalize(join(root, rawPath)).replace(/\\/g, '/');
  if (!safe.startsWith(root.replace(/\\/g, '/') + sep) && safe !== root.replace(/\\/g, '/')) {
    response.writeHead(403);
    response.end('forbidden');
    return;
  }
  let path = safe;
  try {
    if (statSync(path).isDirectory()) path = join(path, 'index.html');
    const stream = createReadStream(path);
    response.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
    stream.pipe(response);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
}).listen(port, () => console.log(`Emberfall: serving game/ at http://localhost:${port}`));
