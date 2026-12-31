const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

test('serverless handler preserves routes and parsed request bodies', async () => {
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: 'mongodb+srv://test.mongodb.net',
    MONGODB_DB: 'fitzone_test', FITZONE_ADMIN_EMAIL: 'test@example.com',
    FITZONE_ADMIN_PASSWORD: 'test-password-123', RESEND_API_KEY: ''
  });
  require('./fixtures/mongo-driver.cjs');
  const handler = require('../api');
  const server = http.createServer(async (req, res) => {
    const original = new URL(req.url, 'http://localhost');
    const route = original.pathname.replace(/^\/api\//, '');
    original.searchParams.set('__route', route);
    req.url = '/api/index.js?' + original.searchParams.toString();
    if (req.method === 'POST') {
      let body = '';
      for await (const chunk of req) body += chunk;
      req.body = JSON.parse(body || '{}');
    }
    await handler(req, res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const health = await fetch(base + '/api/health');
    assert.equal(health.status, 200);
    assert.equal((await health.json()).storage, 'mongodb');
    const login = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'test-password-123' })
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const stats = await fetch(base + '/api/admin/stats?example=1', { headers: { cookie } });
    assert.equal(stats.status, 200);
    assert.equal((await stats.json()).enquiries.total, 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
