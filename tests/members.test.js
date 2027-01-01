'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_ENV = 'test';
require('./fixtures/mongo-driver.cjs');
const { MongoClient } = require('mongodb');
const { createMemberStore, validateEmail } = require('../server/members');

test('member verification, login, dashboard, reset and logout are isolated from admin sessions', async () => {
  const database = new MongoClient().db();
  let mail;
  const store = createMemberStore(database, { mailConfigured: () => true, send: async value => {
    mail = value;
    return { sent: true };
  } });
  const req = { headers: {} };
  assert.equal(validateEmail(' MEMBER@EXAMPLE.COM '), 'member@example.com');
  assert.equal(validateEmail('invalid'), null);
  assert.deepEqual(await store.requestLink({ email: 'member@example.com', name: 'Test Member' }), { accepted: true });
  const link = new URL(mail.text.split('\n').find(line => line.startsWith('http')));
  const token = new URLSearchParams(link.hash.slice(1)).get('verify');
  assert.equal(await store.login('member@example.com', 'a-long-password-123', req), null);
  assert.equal(await store.finish({ email: 'member@example.com', token: 'invalid', password: 'a-long-password-123' }, req), null);
  const cookie = await store.finish({ email: 'member@example.com', token, password: 'a-long-password-123' }, req);
  assert.match(cookie, /HttpOnly/);
  assert.equal(await store.finish({ email: 'member@example.com', token, password: 'a-long-password-123' }, req), null);
  const memberReq = { headers: { cookie: cookie.split(';')[0] } };
  await database.collection('registrations').insertOne({ email: 'member@example.com', registration_code: 'MEM-1', membership_plan: 'Monthly', status: 'pending' });
  await database.collection('registrations').insertOne({ email: 'other@example.com', registration_code: 'MEM-2' });
  assert.equal((await store.profile(memberReq)).registrations.length, 1);
  assert.equal(await store.profile({ headers: { cookie: 'fitzone_admin_session=anything' } }), null);
  assert.equal(await store.login('member@example.com', 'incorrect-password', req), null);
  assert.ok(await store.login('member@example.com', 'a-long-password-123', req));
  await store.requestLink({ email: 'member@example.com', recovery: true });
  const resetLink = new URL(mail.text.split('\n').find(line => line.startsWith('http')));
  await store.finish({ email: 'member@example.com', token: new URLSearchParams(resetLink.hash.slice(1)).get('verify'), password: 'new-long-password-456' }, req);
  assert.equal(await store.profile(memberReq), null);
  const fresh = await store.login('member@example.com', 'new-long-password-456', req);
  assert.ok(fresh);
  const freshReq = { headers: { cookie: fresh.split(';')[0] } };
  await store.logout(freshReq);
  assert.equal(await store.profile(freshReq), null);
});

test('member signup reports unavailable email delivery', async () => {
  const store = createMemberStore(new MongoClient().db(), { mailConfigured: () => false });
  assert.deepEqual(await store.requestLink({ email: 'member@example.com', name: 'Test' }), { unavailable: true });
});
