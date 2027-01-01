'use strict';

// Run locally with VERCEL_CLI_PATH pointing to the installed Vercel CLI entry point.
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');
const { spawn } = require('node:child_process');
const { createGmailTransport, escapeHtml } = require('../server/mailer');

const root = path.resolve(__dirname, '..');
const cli = process.env.VERCEL_CLI_PATH;
if (!cli || !fs.existsSync(cli)) throw new Error('Set VERCEL_CLI_PATH to the Vercel CLI entry point.');
const envPath = path.join(root, '.env');
const owner = fs.existsSync(envPath) ? (parseEnv(fs.readFileSync(envPath, 'utf8')).OWNER_NOTIFICATION_EMAIL || '') : '';
const port = 3104;
const origin = `http://127.0.0.1:${port}`;
const nonce = crypto.randomBytes(32).toString('hex');
let busy = false;
let done = false;

function page(message = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LEE Gym Gmail setup</title>
  <style>body{background:#101510;color:#edf4ed;font:16px/1.5 system-ui;display:grid;min-height:90vh;place-items:center;padding:20px}main{max-width:480px;background:#1a211a;border:1px solid #344334;padding:24px}input:not([type=checkbox]),button{box-sizing:border-box;width:100%;padding:12px;font:inherit;margin:8px 0 16px;background:#101510;color:white;border:1px solid #506050}button{background:#b6ff00;color:#101510;font-weight:700;cursor:pointer}a{color:#b6ff00}</style></head><body><main>
  <h1>Connect Gmail to Vercel</h1><p>Generate a <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer">Google App Password</a> for your Gmail account. Enter it here privately.</p>
  ${message ? `<p role="alert">${escapeHtml(message)}</p>` : ''}
  <form method="post" action="/connect"><input type="hidden" name="nonce" value="${nonce}">
  <label>Sender Gmail address<input name="email" type="email" value="${escapeHtml(owner)}" required maxlength="254" autocomplete="email"></label>
  <label>Google App Password<input name="password" type="password" required maxlength="32" autocomplete="off"></label>
  <label><input name="consent" type="checkbox" value="yes" required> I authorize storing this Gmail address and App Password as sensitive production settings in the fitness- Vercel project and redeploying the website.</label>
  <button type="submit">Verify and connect Gmail</button></form><p>This setup page is local to this computer.</p></main></body></html>`;
}

function runVercel(args, value) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, ...args, '--scope', 'balaji-e879', '--no-color'], {
      cwd: root, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true
    });
    child.stdout.resume();
    child.stderr.resume();
    const timer = setTimeout(() => { child.kill(); reject(new Error('Vercel operation timed out.')); }, 180000);
    child.on('error', () => { clearTimeout(timer); reject(new Error('Could not start Vercel CLI.')); });
    child.on('close', code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error('Vercel operation failed.')); });
    child.stdin.on('error', () => {});
    child.stdin.end(value === undefined ? '' : value + '\n');
  });
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  // Preserve the same-origin Origin header on the HTML form POST.
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  const reply = (status, body) => { res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(body); };
  if (req.headers.host !== `127.0.0.1:${port}`) return reply(403, 'Forbidden');
  if (done) return reply(410, 'Setup already completed.');
  if (req.method === 'GET' && req.url === '/connect') {
    res.writeHead(303, { Location: '/' });
    return res.end();
  }
  if (req.method === 'GET' && req.url === '/') return reply(200, page());
  if (req.method !== 'POST' || req.url !== '/connect' || req.headers.origin !== origin ||
      !String(req.headers['content-type'] || '').startsWith('application/x-www-form-urlencoded')) return reply(403, 'Forbidden');
  let body = '';
  try {
    for await (const chunk of req) {
      body += chunk.toString();
      if (Buffer.byteLength(body) > 2048) return reply(413, 'Request too large');
    }
  } catch { return; }
  const fields = new URLSearchParams(body);
  const supplied = Buffer.from(fields.get('nonce') || '');
  const expected = Buffer.from(nonce);
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return reply(403, 'Forbidden');
  const email = (fields.get('email') || '').trim().toLowerCase();
  const password = (fields.get('password') || '').replace(/\s/g, '');
  if (fields.get('consent') !== 'yes' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[a-zA-Z0-9]{16}$/.test(password)) {
    return reply(400, page('Enter a valid email and 16-character App Password, and authorize the setup.'));
  }
  if (busy) return reply(409, page('Setup is already running.'));
  busy = true;
  let stage = 'Gmail verification';
  const transport = createGmailTransport({ gmailUser: email, gmailPassword: password, timeoutMs: 12000 });
  try {
    await transport.verify();
    stage = 'Vercel settings';
    const settings = { EMAIL_PROVIDER: 'gmail', GMAIL_USER: email, GMAIL_APP_PASSWORD: password,
      EMAIL_FROM: `LEE Gym <${email}>`, OWNER_NOTIFICATION_EMAIL: email };
    for (const [name, value] of Object.entries(settings)) {
      await runVercel(['env', 'add', name, '--environment', 'production', '--sensitive', '--yes', '--force', '--confirm-name', name], value);
    }
    stage = 'Vercel deployment';
    await runVercel(['deploy', '--prod', '--yes']);
    done = true;
    reply(200, '<!doctype html><html><body><h1>Gmail connected and deployed</h1><p><a href="https://fitness-ruddy-ten.vercel.app/member">Open member portal</a></p></body></html>');
    setTimeout(() => server.close(), 1500).unref();
  } catch {
    reply(503, page(stage + ' failed. Check the App Password and Vercel access, then try again. Some Vercel settings may already have been updated.'));
  } finally { transport.close(); busy = false; }
});
server.requestTimeout = 0;
server.listen(port, '127.0.0.1', () => console.log('Private Gmail setup: ' + origin + '/'));
