'use strict';

// A loopback-only, single-use form for resetting the configured Atlas admin.
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');
const { MongoClient } = require('mongodb');
const { hashPassword } = require('../server/auth');

const env = parseEnv(fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8'));
const email = (env.FITZONE_ADMIN_EMAIL || '').trim().toLowerCase();
if (!email || !env.MONGODB_URI?.startsWith('mongodb+srv://') || !env.MONGODB_DB) {
  throw new Error('Atlas and admin email settings are required in .env.');
}
const port = 3103;
const origin = `http://127.0.0.1:${port}`;
const nonce = crypto.randomBytes(32).toString('hex');
let busy = false;
let used = false;

function page(message = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LEE Gym admin password reset</title>
  <style>body{background:#101510;color:#edf4ed;font:16px system-ui;display:grid;min-height:90vh;place-items:center;margin:0;padding:20px}main{max-width:460px;background:#1a211a;border:1px solid #344334;border-radius:16px;padding:26px}p{line-height:1.55}input,button{box-sizing:border-box;width:100%;padding:12px;border-radius:8px;font:inherit;margin:8px 0 16px}input{background:#101510;color:white;border:1px solid #506050}button{background:#b6ff00;color:#101510;border:0;font-weight:700;cursor:pointer}a{color:#b6ff00}</style></head><body><main>
  <h1>Reset gym admin password</h1><p>Set a new password for your configured LEE Gym admin account. Use at least 12 characters.</p>
  ${message ? `<p role="alert">${message}</p>` : ''}
  <form method="post" action="/reset"><input type="hidden" name="nonce" value="${nonce}">
  <label for="password">New password</label><input id="password" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>
  <label for="confirm">Confirm password</label><input id="confirm" name="confirm" type="password" autocomplete="new-password" minlength="12" maxlength="128" required>
  <button type="submit">Reset admin password</button></form><p>This page is available only on this computer.</p></main></body></html>`;
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  const reply = (status, body) => { res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(body); };
  if (req.headers.host !== `127.0.0.1:${port}`) return reply(403, 'Forbidden');
  if (used) return reply(410, 'Reset already completed.');
  if (req.method === 'GET' && req.url === '/') return reply(200, page());
  if (req.method !== 'POST' || req.url !== '/reset' || req.headers.origin !== origin ||
      !String(req.headers['content-type'] || '').startsWith('application/x-www-form-urlencoded')) return reply(403, 'Forbidden');
  let body = '';
  try {
    for await (const chunk of req) {
      body += chunk.toString();
      if (Buffer.byteLength(body) > 4096) return reply(413, 'Request too large');
    }
  } catch { return; }
  const fields = new URLSearchParams(body);
  const supplied = Buffer.from(fields.get('nonce') || '');
  const expected = Buffer.from(nonce);
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return reply(403, 'Forbidden');
  const password = fields.get('password') || '';
  if (password.length < 12 || password.length > 128 || password !== fields.get('confirm')) {
    return reply(400, page('Passwords must match and contain 12 to 128 characters.'));
  }
  if (busy) return reply(409, page('A reset is already running.'));
  busy = true;
  const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const db = client.db(env.MONGODB_DB);
    const admins = db.collection('admins');
    const admin = await admins.findOne({ email, role: 'super_admin' });
    if (!admin) return reply(404, page('The configured admin account was not found.'));
    const result = await admins.updateOne({ _id: admin._id, password_hash: admin.password_hash }, {
      $set: { password_hash: hashPassword(password), is_default_password: 0, updated_at: new Date().toISOString().replace('T', ' ').slice(0, 19) }
    });
    if (result.modifiedCount !== 1) return reply(409, page('The account changed. Please try again.'));
    used = true;
    await db.collection('sessions').deleteMany({ admin_id: admin.id });
    reply(200, '<!doctype html><html lang="en"><body><h1>Password reset</h1><p>Your gym admin password was updated.</p><a href="https://fitness-ruddy-ten.vercel.app/admin">Open gym admin login</a></body></html>');
    setTimeout(() => server.close(), 1500).unref();
  } catch {
    reply(503, used ? 'Password updated. Please open the admin login.' : page('Unable to connect to Atlas. Please try again.'));
  } finally { await client.close().catch(() => {}); busy = false; }
});
server.listen(port, '127.0.0.1', () => console.log('Private admin reset: ' + origin + '/'));
