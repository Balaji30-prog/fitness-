'use strict';

// Public website preview only. This server never accepts or stores submissions.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2'
};
const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  if (pathname.startsWith('/api/')) {
    res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: 'Preview mode. Cloud storage is unavailable.' }));
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  const allowed = pathname === '/index.html' || pathname === '/services/enquiry-service.js' ||
    /^\/(css|js|assets)\//.test(pathname);
  if (!allowed || pathname.includes('\\') || pathname.split('/').some(p => p.startsWith('.')) ||
      !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(404).end(); return;
  }
  const file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep) || !types[path.extname(file).toLowerCase()]) {
    res.writeHead(404).end(); return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    if (pathname === '/index.html') {
      data = Buffer.from(data.toString().replace('<body>',
        '<body><div role="status" style="position:fixed;bottom:12px;left:12px;z-index:9999;background:#202820;color:#fff;border:1px solid #b6ff00;padding:8px 12px;border-radius:8px;font:13px sans-serif">Website preview · submissions unavailable</div>'));
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()], 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
});
server.listen(Number(process.env.PREVIEW_PORT || 3100), '127.0.0.1', () => {
  console.log('Public preview running on http://127.0.0.1:' + server.address().port);
});
