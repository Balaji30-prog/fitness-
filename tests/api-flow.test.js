const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');

test('website API supports the membership lifecycle', { timeout: 30000 }, async () => {
  const reservation = net.createServer();
  await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve));
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const child = spawn(process.execPath, [
    '--require', path.resolve('tests/fixtures/mongo-driver.cjs'), 'server/server.js'
  ], {
    env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1',
      MONGODB_URI: 'mongodb+srv://test.mongodb.net', MONGODB_DB: 'fitzone_test',
      FITZONE_ADMIN_EMAIL: 'test@example.com', FITZONE_ADMIN_PASSWORD: 'test-password-123',
      EMAIL_PROVIDER: 'resend', RESEND_API_KEY: '', OWNER_NOTIFICATION_EMAIL: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Startup timeout: ' + errors)), 12000);
      child.stdout.on('data', chunk => {
        if (String(chunk).includes('server running')) { clearTimeout(timer); resolve(); }
      });
      child.once('exit', code => { clearTimeout(timer); reject(new Error('Startup failed: ' + code + ' ' + errors)); });
    });
    const base = 'http://127.0.0.1:' + port;
    const request = (url, method = 'GET', body, cookie) => fetch(base + url, {
      method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    assert.equal((await (await request('/api/health')).json()).storage, 'mongodb');
    const content = await request('/api/site-content');
    assert.equal(content.status, 200);
    assert.equal((await content.json()).memberships.length, 3);
    assert.equal((await request('/')).status, 200);
    assert.equal((await request('/server/mongo-db.js')).status, 403);
    assert.equal((await request('/api/admin/stats')).status, 401);
    assert.equal((await request('/api/auth/login', 'POST', { email: 'test@example.com', password: 'wrong' })).status, 401);
    const login = await request('/api/auth/login', 'POST', { email: 'test@example.com', password: 'test-password-123' });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const enquiry = { fullName: 'Test Member', phone: '9876543210', email: 'member@example.com',
      membershipPlan: 'Monthly Membership', fitnessGoal: 'General Fitness', message: 'Please call', consent: true };
    const saved = await request('/api/enquiries', 'POST', enquiry);
    assert.equal(saved.status, 201, await saved.text());
    assert.equal((await request('/api/enquiries', 'POST', enquiry)).status, 429);
    const registration = await request('/api/registrations', 'POST', { ...enquiry, membershipPlan: 'Yearly Membership' });
    assert.equal(registration.status, 201, await registration.text());
    const stats = await (await request('/api/admin/stats', 'GET', null, cookie)).json();
    assert.equal(stats.enquiries.total, 1);
    assert.equal(stats.registrations.pending, 1);
    assert.equal(stats.planBreakdown[0].plan, 'Yearly Membership');
    const enquiries = await (await request('/api/enquiries?q=Test', 'GET', null, cookie)).json();
    assert.equal(enquiries.items.length, 1);
    const updated = await request('/api/enquiries/' + enquiries.items[0].id, 'PATCH',
      { status: 'contacted', adminNotes: 'Called' }, cookie);
    assert.equal(updated.status, 200, await updated.text());
    const registrations = await (await request('/api/registrations', 'GET', null, cookie)).json();
    const changed = await request('/api/registrations/' + registrations.items[0].id, 'PATCH',
      { status: 'active', paymentStatus: 'verified' }, cookie);
    assert.equal(changed.status, 200, await changed.text());
    const csv = await request('/api/registrations/export', 'GET', null, cookie);
    assert.equal(csv.status, 200);
    assert.match(await csv.text(), /Test Member/);
    assert.equal((await request('/api/auth/logout', 'POST', {}, cookie)).status, 200);
    assert.equal((await request('/api/admin/stats', 'GET', null, cookie)).status, 401);
  } finally {
    child.kill();
    await new Promise(resolve => child.exitCode !== null ? resolve() : child.once('exit', resolve));
  }
});
