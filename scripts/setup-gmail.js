'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { parseEnv } = require('node:util');
const { saveGmailSettings } = require('./gmail-settings');
const envPath = path.resolve(__dirname, '..', '.env');

function readPrivatePassword() {
  if (!process.stdin.isTTY) throw new Error('Run this command in an interactive terminal.');
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    readline.emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    let value = '';
    const finish = (error) => {
      input.removeListener('keypress', onKey);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
      if (error) reject(error); else resolve(value.replace(/\s/g, ''));
    };
    function onKey(text, key = {}) {
      if (key.ctrl && key.name === 'c') return finish(new Error('Setup cancelled.'));
      if (key.name === 'return' || key.name === 'enter') return finish();
      if (key.name === 'backspace') value = value.slice(0, -1);
      else if (text && !key.ctrl && !key.meta) value += text;
    }
    input.on('keypress', onKey);
  });
}

async function main() {
  const original = fs.readFileSync(envPath, 'utf8');
  const settings = parseEnv(original);
  const user = (settings.OWNER_NOTIFICATION_EMAIL || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) throw new Error('Set OWNER_NOTIFICATION_EMAIL to your Gmail address first.');
  console.log('Gmail setup. Create an app password at https://myaccount.google.com/apppasswords');
  console.log('Enter the 16-character app password for the configured owner account. Input is hidden.');
  process.stdout.write('App password: ');
  const password = await readPrivatePassword();
  if (password.length !== 16) throw new Error('Expected a 16-character Google app password.');
  await saveGmailSettings(password);
  console.log('Gmail SMTP verified and private settings saved. Restart the website server to enable emails.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
