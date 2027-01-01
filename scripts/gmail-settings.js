'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { parseEnv } = require('node:util');
const { createGmailTransport } = require('../server/mailer');
const envPath = path.resolve(__dirname, '..', '.env');

async function saveGmailSettings(password) {
  const original = fs.readFileSync(envPath, 'utf8');
  const user = (parseEnv(original).OWNER_NOTIFICATION_EMAIL || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) throw new Error('Set OWNER_NOTIFICATION_EMAIL to your Gmail address first.');
  password = String(password || '').replace(/\s/g, '');
  if (password.length !== 16) throw new Error('Expected a 16-character Google app password.');
  const transport = createGmailTransport({ gmailUser: user, gmailPassword: password, timeoutMs: 10000 });
  try { await transport.verify(); }
  catch { throw new Error('Gmail SMTP verification failed. Check the account and app password.'); }
  finally { transport.close(); }
  const updates = {
    EMAIL_PROVIDER: 'gmail', GMAIL_USER: user, GMAIL_APP_PASSWORD: password,
    EMAIL_FROM: 'LEE Gym <' + user + '>'
  };
  let updated = original;
  for (const [key, value] of Object.entries(updates)) {
    const line = key + '=' + JSON.stringify(value);
    const pattern = new RegExp('^' + key + '=.*$', 'm');
    updated = pattern.test(updated) ? updated.replace(pattern, () => line) : updated.trimEnd() + '\n' + line + '\n';
  }
  const temporary = envPath + '.tmp-' + crypto.randomBytes(8).toString('hex');
  try {
    fs.writeFileSync(temporary, updated, { mode: 0o600, flag: 'wx' });
    fs.renameSync(temporary, envPath);
  } finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
}
module.exports = { saveGmailSettings };
