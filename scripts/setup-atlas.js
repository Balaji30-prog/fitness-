'use strict';

// One-time, loopback-only setup. The password is never sent to a third-party UI.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { parseEnv } = require('node:util');
const { spawn } = require('node:child_process');
const { MongoClient, ServerApiVersion } = require('mongodb');
const root = path.resolve(__dirname, '..');
const envPath = path.join(root, '.env');

function replaceAtlasPassword(content, password) {
  const pattern = /^(MONGODB_URI=)(mongodb\+srv:\/\/[^:\r\n]+:)[^@\r\n]+(@[^\r\n]+)(?=\r?$)/m;
  const match = content.match(pattern);
  if (!match) throw new Error('The private .env file needs an Atlas URI template.');
  const uri = match[2] + encodeURIComponent(password) + match[3];
  if (!new URL(uri).hostname.endsWith('.mongodb.net')) throw new Error('Invalid Atlas hostname.');
  return { uri, content: content.replace(pattern, () => match[1] + uri) };
}

async function verifyAtlas(uri) {
  const client = new MongoClient(uri, {
    serverApi: { version: ServerApiVersion.v1 }, tls: true,
    tlsAllowInvalidCertificates: false, tlsAllowInvalidHostnames: false,
    serverSelectionTimeoutMS: 12000
  });
  try { await client.connect(); await client.db('fitzone').command({ ping: 1 }); }
  finally { await client.close(); }
}

function checkPortAvailable(port) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(port, '127.0.0.1', () => probe.close(resolve));
  });
}

async function waitForWebsite(port, child) {
  for (let attempt = 0; attempt < 45; attempt++) {
    if (child.exitCode !== null || child.startError) return false;
    const healthy = await new Promise(resolve => {
      const request = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 1500 }, response => {
        let body = '';
        response.on('data', chunk => { body += chunk; });
        response.on('end', () => {
          try { resolve(response.statusCode === 200 && JSON.parse(body).storage === 'mongodb'); }
          catch { resolve(false); }
        });
      });
      request.on('timeout', () => request.destroy());
      request.on('error', () => resolve(false));
    });
    if (healthy) return true;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  return false;
}

function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
  <style>body{background:#101510;color:#edf4ed;font:16px system-ui;display:grid;min-height:90vh;place-items:center;margin:0;padding:20px}
  main{max-width:480px;background:#1a211a;border:1px solid #344334;border-radius:18px;padding:28px}
  h1{font-size:26px;margin-top:0}p{line-height:1.55;color:#c3cec3}label{display:block;margin:16px 0 6px}
  input,button{box-sizing:border-box;width:100%;padding:12px;border-radius:8px;font:inherit}
  input{background:#101510;color:white;border:1px solid #506050}button{margin-top:20px;background:#b6ff00;color:#101510;border:0;font-weight:700;cursor:pointer}
  a{color:#b6ff00}</style></head><body><main>${body}</main></body></html>`;
}

function createSetupServer() {
  const nonce = crypto.randomBytes(32).toString('hex');
  let busy = false;
  const server = http.createServer(async (req, res) => {
    const port = serverPort(req);
    const origin = 'http://127.0.0.1:' + port;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    const reply = (status, html) => { res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); };
    if (req.headers.host !== '127.0.0.1:' + port) { reply(403, 'Forbidden'); return; }
    const form = (message = '') => page('Connect MongoDB Atlas', `
      <h1>Connect LEE Gym to Atlas</h1>
      <p>Enter your database user's current password. If the old password was shared in a screenshot, reset it in <a href="https://cloud.mongodb.com/" target="_blank" rel="noopener noreferrer">MongoDB Atlas</a> first.</p>
      ${message ? '<p role="alert">' + message + '</p>' : ''}
      <form method="post" action="/connect">
        <input type="hidden" name="nonce" value="${nonce}">
        <label for="password">Atlas database password</label>
        <input id="password" name="password" type="password" required autocomplete="off" maxlength="256">
        <label for="confirm">Confirm password</label>
        <input id="confirm" name="confirm" type="password" required autocomplete="off" maxlength="256">
        <button type="submit">Connect and start website</button>
      </form><p>This page runs on this computer only.</p>`);
    if (req.method === 'GET' && req.url === '/') { reply(200, form()); return; }
    if (req.method !== 'POST' || req.url !== '/connect' || req.headers.origin !== origin ||
        !String(req.headers['content-type'] || '').startsWith('application/x-www-form-urlencoded')) {
      reply(403, 'Forbidden'); return;
    }
    let body = '';
    for await (const chunk of req) {
      body += chunk.toString();
      if (Buffer.byteLength(body) > 8192) { reply(413, 'Request too large'); return; }
    }
    const fields = new URLSearchParams(body);
    const supplied = Buffer.from(fields.get('nonce') || '');
    const expected = Buffer.from(nonce);
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
      reply(403, 'Forbidden'); return;
    }
    const password = fields.get('password') || '';
    if (!password || password.length > 256 || password !== fields.get('confirm')) {
      reply(400, form('The passwords must match.')); return;
    }
    if (busy) { reply(409, form('A connection attempt is already running.')); return; }
    busy = true;
    try {
      const content = fs.readFileSync(envPath, 'utf8');
      const updated = replaceAtlasPassword(content, password);
      await verifyAtlas(updated.uri);
      const settings = parseEnv(updated.content);
      const port = Number(settings.PORT || 3000);
      if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid website port');
      try { await checkPortAvailable(port); }
      catch { reply(409, form('The website port is already in use. Stop the existing server and try again.')); return; }
      const temporary = envPath + '.tmp-' + crypto.randomBytes(8).toString('hex');
      try {
        fs.writeFileSync(temporary, updated.content, { mode: 0o600, flag: 'wx' });
        fs.renameSync(temporary, envPath);
      } finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
      const logs = fs.openSync(path.join(root, 'server', 'fitzone-stdout.log'), 'a');
      const errors = fs.openSync(path.join(root, 'server', 'fitzone-stderr.log'), 'a');
      const child = spawn(process.execPath, ['server/server.js'], {
        cwd: root, detached: true, windowsHide: true, stdio: ['ignore', logs, errors],
        env: { ...process.env, ...settings, MONGODB_URI: updated.uri, NODE_ENV: 'development', HOST: '127.0.0.1', PORT: String(port) }
      });
      child.on('error', () => { child.startError = true; });
      fs.closeSync(logs); fs.closeSync(errors);
      const healthy = await waitForWebsite(port, child);
      child.unref();
      if (!healthy) {
        reply(503, page('Website startup failed', '<h1>Atlas verified</h1><p>The website could not start. Check server/fitzone-stderr.log, then run npm start.</p>'));
        return;
      }
      reply(200, page('Atlas connected', '<h1>Website connected</h1><p>MongoDB Atlas and the website health check passed.</p><p><a href="http://127.0.0.1:' + port + '/">Open LEE Gym website</a></p>'));
      setTimeout(() => server.close(), 1000).unref();
    } catch {
      reply(400, form('Connection or configuration failed. Check the Atlas password, database user and Network Access, then try again.'));
    } finally { busy = false; }
  });
  return server;
}

function serverPort(req) { return req.socket.localPort; }

if (require.main === module) {
  const port = Number(process.env.SETUP_PORT || 3101);
  createSetupServer().listen(port, '127.0.0.1', () => console.log('Private Atlas setup: http://127.0.0.1:' + port + '/'));
}
module.exports = { replaceAtlasPassword, createSetupServer };
