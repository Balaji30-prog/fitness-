const test = require('node:test');
const assert = require('node:assert/strict');
const { replaceAtlasPassword, createSetupServer } = require('../scripts/setup-atlas');

test('Atlas setup encodes passwords without changing other settings', () => {
  const result = replaceAtlasPassword(
    'MONGODB_URI=mongodb+srv://user:placeholder@cluster.example.mongodb.net/?retryWrites=true\r\nMONGODB_DB=fitzone',
    'a@b /#'
  );
  assert.match(result.uri, /a%40b%20%2F%23@cluster/);
  assert.match(result.content, /MONGODB_DB=fitzone/);
  assert.throws(() => replaceAtlasPassword('MONGODB_URI=mongodb+srv://user:x@example.org/', 'test'));
});

test('local setup rejects cross-origin and untrusted form submissions', async () => {
  const server = createSetupServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const form = await (await fetch(base)).text();
    const nonce = form.match(/name="nonce" value="([^"]+)"/)[1];
    const body = new URLSearchParams({ nonce, password: 'test', confirm: 'different' });
    assert.equal((await fetch(base + '/connect', { method: 'POST', body })).status, 403);
    assert.equal((await fetch(base + '/connect', { method: 'POST', headers: { Origin: base }, body })).status, 400);
    body.set('nonce', 'invalid');
    assert.equal((await fetch(base + '/connect', { method: 'POST', headers: { Origin: base }, body })).status, 403);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
