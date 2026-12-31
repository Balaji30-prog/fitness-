const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

test('server requires MongoDB configuration', () => {
  const result = spawnSync(process.execPath, ['server/server.js'], {
    env: { ...process.env, MONGODB_URI: '' }, encoding: 'utf8', timeout: 10000
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /MONGODB_URI is required/);
});

function matches(row, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$and') return value.every(f => matches(row, f));
    if (key === '$or') return value.some(f => matches(row, f));
    if (value && typeof value === 'object') {
      if ('$regex' in value) return new RegExp(value.$regex, value.$options).test(row[key]);
      if ('$ne' in value) return row[key] !== value.$ne;
      if ('$gt' in value) return row[key] > value.$gt;
      if ('$gte' in value) return row[key] >= value.$gte;
      if ('$lte' in value) return row[key] <= value.$lte;
    }
    return row[key] === value;
  });
}

class MemoryCollection {
  constructor() { this.rows = []; }
  async createIndex() {}
  async countDocuments(filter = {}) { return this.rows.filter(row => matches(row, filter)).length; }
  async findOne(filter) { return this.rows.find(row => matches(row, filter)) || null; }
  async insertOne(row) { this.rows.push({ ...row }); }
  async findOneAndUpdate(filter) {
    let row = await this.findOne(filter);
    if (!row) { row = { ...filter, value: 0 }; this.rows.push(row); }
    row.value++;
    return { ...row };
  }
  find(filter) {
    let rows = this.rows.filter(row => matches(row, filter));
    return {
      sort(spec) {
        const [key, direction] = Object.entries(spec)[0];
        rows.sort((a, b) => (a[key] > b[key] ? 1 : a[key] < b[key] ? -1 : 0) * direction);
        return this;
      },
      limit(n) { rows = rows.slice(0, n); return this; },
      async toArray() { return rows.map(row => ({ ...row })); }
    };
  }
  async updateMany(filter, update) {
    let count = 0;
    for (const row of this.rows) if (matches(row, filter)) { Object.assign(row, update.$set); count++; }
    return { modifiedCount: count };
  }
  async deleteMany(filter) {
    const before = this.rows.length;
    this.rows = this.rows.filter(row => !matches(row, filter));
    return { deletedCount: before - this.rows.length };
  }
}

test('Mongo adapter supports submissions, admin sessions and updates', async () => {
  const driverPath = require.resolve('mongodb');
  require(driverPath);
  const realDriver = require.cache[driverPath].exports;
  const data = new Map();
  class FakeClient {
    async connect() {}
    async close() {}
    db() {
      return {
        async command() { return { ok: 1 }; },
        collection(key) {
          if (!data.has(key)) data.set(key, new MemoryCollection());
          return data.get(key);
        }
      };
    }
  }
  require.cache[driverPath].exports = { MongoClient: FakeClient, ServerApiVersion: { v1: '1' } };
  const originalEnv = { ...process.env };
  process.env.MONGODB_URI = 'mongodb+srv://test.mongodb.net';
  process.env.FITZONE_ADMIN_EMAIL = 'admin@example.com';
  process.env.FITZONE_ADMIN_PASSWORD = 'test-password-123';
  try {
    const { initMongoDatabase } = require('../server/mongo-db');
    const { db } = await initMongoDatabase();
    const admin = await db.prepare('SELECT id, email, password_hash, role, is_default_password FROM admins WHERE email = ?').get('admin@example.com');
    assert.equal(admin.id, 1);
    await db.prepare('INSERT INTO sessions (token_hash, admin_id, expires_at, user_agent) VALUES (?, ?, ?, ?)')
      .run('hash', admin.id, '2099-01-01 00:00:00', 'test');
    const session = await db.prepare("SELECT a.id, a.email, a.name, a.role, a.is_default_password, a.last_login_at, s.expires_at FROM sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ? AND datetime(s.expires_at) > datetime('now')").get('hash');
    assert.equal(session.email, 'admin@example.com');
    const info = await db.prepare('INSERT INTO enquiries (reference_code, full_name, email, membership_plan) VALUES (?, ?, ?, ?)')
      .run('REF', 'Test Person', 'test@example.com', 'Monthly');
    assert.equal(info.lastInsertRowid, 1);
    const recent = await db.prepare("SELECT id FROM enquiries WHERE email = ? AND membership_plan = ? AND datetime(created_at) >= datetime('now', '-60 seconds')")
      .get('test@example.com', 'Monthly');
    assert.equal(recent.id, 1);
    await db.prepare("UPDATE enquiries SET status = ?, admin_notes = ?, updated_at = datetime('now') WHERE id = ?").run('contacted', 'Called', 1);
    const rows = await db.prepare('SELECT * FROM enquiries WHERE status = ? AND (full_name LIKE ? OR email LIKE ?) ORDER BY id DESC LIMIT 500')
      .all('contacted', '%Test%', '%Test%');
    assert.equal(rows.length, 1);
    assert.equal(rows[0].admin_notes, 'Called');
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').run('hash');
    assert.equal(await data.get('sessions').countDocuments(), 0);
    await db.close();
  } finally {
    require.cache[driverPath].exports = realDriver;
    for (const key of ['MONGODB_URI', 'FITZONE_ADMIN_EMAIL', 'FITZONE_ADMIN_PASSWORD']) {
      if (originalEnv[key] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[key];
    }
  }
});
