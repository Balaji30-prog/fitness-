'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const { saveGmailSettings } = require('./gmail-settings');
const nonce = crypto.randomBytes(32).toString('hex');
const port = Number(process.env.GMAIL_SETUP_PORT || 3102);
const origin = 'http://127.0.0.1:' + port;
let busy = false;

function page(message = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>LEE Gym Gmail setup</title><style>body{background:#101510;color:#edf4ed;font:16px system-ui;display:grid;min-height:90vh;place-items:center;margin:0;padding:20px}
  main{max-width:460px;background:#1a211a;border:1px solid #344334;border-radius:16px;padding:26px}p{line-height:1.55}a{color:#b6ff00}
  input,button{box-sizing:border-box;width:100%;padding:12px;border-radius:8px;font:inherit;margin-top:12px}input{background:#101510;color:white;border:1px solid #506050}
  button{background:#b6ff00;color:#101510;border:0;font-weight:700;cursor:pointer}</style></head><body><main>
  <h1>Connect Gmail</h1><p>Create a Google app password for the Gmail account configured as the owner notification address.
  <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer">Open Google App Passwords</a>.</p>
  ${message ? '<p role="alert">' + message + '</p>' : ''}
  <form method="post" action="/connect"><input type="hidden" name="nonce" value="${nonce}">
  <label for="password">16-character app password</label><input type="password" id="password" name="password" required autocomplete="off" maxlength="32">
  <button type="submit">Verify and connect Gmail</button></form><p>This setup page is available only on this computer.</p></main></body></html>`;
}
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  const reply = (code, body) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(body); };
  if (req.headers.host !== '127.0.0.1:' + port) return reply(403, 'Forbidden');
  if (req.method === 'GET' && req.url === '/') return reply(200, page());
  if (req.method !== 'POST' || req.url !== '/connect' || req.headers.origin !== origin ||
      !String(req.headers['content-type'] || '').startsWith('application/x-www-form-urlencoded')) return reply(403, 'Forbidden');
  let body = '';
  for await (const chunk of req) {
    body += chunk.toString();
    if (Buffer.byteLength(body) > 2048) return reply(413, 'Request too large');
  }
  const fields = new URLSearchParams(body);
  const supplied = Buffer.from(fields.get('nonce') || '');
  const expected = Buffer.from(nonce);
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return reply(403, 'Forbidden');
  if (busy) return reply(409, page('A verification is already running.'));
  busy = true;
  try {
    await saveGmailSettings(fields.get('password'));
    reply(200, '<!doctype html><html><body><h1>Gmail connected</h1><p>SMTP verification succeeded. The local website will pick up the new email settings shortly.</p><a href="http://127.0.0.1:3000/admin">Open admin dashboard</a></body></html>');
    setTimeout(() => server.close(), 1000).unref();
  } catch {
    reply(400, page('Verification failed. Check the app password and configured owner Gmail address.'));
  } finally { busy = false; }
});
server.listen(port, '127.0.0.1', () => console.log('Private Gmail setup: ' + origin + '/'));
