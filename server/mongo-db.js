'use strict';

const { MongoClient, ServerApiVersion } = require('mongodb');
const crypto = require('node:crypto');
const { hashPassword } = require('./auth');

const collections = new Set(['admins', 'sessions', 'enquiries', 'registrations', 'audit_logs']);
const utcNow = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

// Translate the small, fixed set of queries used by the HTTP handlers.
// Unknown query forms fail closed instead of issuing an unfiltered operation.
function parseFilter(where, values, clock = Date.now()) {
  if (!where) return {};
  let position = 0;
  function condition(text) {
    const term = text.trim();
    let match = term.match(/^([a-z_]+) (\=|!=|LIKE) \?$/i);
    if (match) {
      const [, field, operator] = match;
      if (position >= values.length) throw new Error('Missing query parameter');
      const value = values[position++];
      if (operator === '!=') return { [field]: { $ne: value } };
      if (operator.toUpperCase() === 'LIKE') {
        const escaped = String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          .replace(/%/g, '.*').replace(/_/g, '.');
        return { [field]: { $regex: '^' + escaped + '$', $options: 'i' } };
      }
      return { [field]: value };
    }
    match = term.match(/^([a-z_]+) = '([a-z_]+)'$/i);
    if (match) return { [match[1]]: match[2] };
    match = term.match(/^datetime\(([a-z_]+)\) (<=|>=|>) datetime\('now'(?:, '-(\d+) seconds')?\)$/i);
    if (match) {
      const date = new Date(clock - Number(match[3] || 0) * 1000).toISOString().replace('T', ' ').slice(0, 19);
      const operator = { '<=': '$lte', '>=': '$gte', '>': '$gt' }[match[2]];
      return { [match[1]]: { [operator]: date } };
    }
    throw new Error('Unsupported query condition');
  }
  const parts = where.split(/ AND /i).map(part => {
    if (part.startsWith('(') && part.endsWith(')')) {
      return { $or: part.slice(1, -1).split(/ OR /i).map(condition) };
    }
    return condition(part);
  });
  if (position !== values.length) throw new Error('Unexpected query parameters');
  return parts.length === 1 ? parts[0] : { $and: parts };
}

function selectFields(row, fields) {
  if (!row) return undefined;
  if (fields === '*') {
    const { _id, ...result } = row;
    return result;
  }
  return Object.fromEntries(fields.split(',').map(field => {
    const key = field.trim();
    if (!/^[a-z_]+$/.test(key)) throw new Error('Unsupported query field');
    return [key, row[key]];
  }));
}

async function initMongoDatabase() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri || !uri.startsWith('mongodb+srv://')) {
    throw new Error('MONGODB_URI is required. Set your MongoDB Atlas connection URI in .env.');
  }
  if (uri.includes('REPLACE_WITH_URL_ENCODED_PASSWORD')) {
    throw new Error('Set the Atlas database password in MONGODB_URI before starting FITZONE.');
  }
  let host;
  try { host = new URL(uri).hostname; } catch { throw new Error('Invalid MongoDB Atlas URI.'); }
  if (!host.endsWith('.mongodb.net')) throw new Error('Use a MongoDB Atlas SRV hostname.');
  const name = process.env.MONGODB_DB || 'fitzone';
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error('Invalid MONGODB_DB name.');
  const client = new MongoClient(uri, {
    serverApi: { version: ServerApiVersion.v1 },
    tls: true,
    tlsAllowInvalidCertificates: false,
    tlsAllowInvalidHostnames: false,
    serverSelectionTimeoutMS: 10000
  });
  try {
    await client.connect();
    const database = client.db(name);
    await database.command({ ping: 1 });
    const limits = database.collection('rate_limits');
    await limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    await database.collection('member_sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    const limitKey = (scope, identity) => crypto.createHash('sha256').update(scope + ':' + identity).digest('hex');
    async function consumeRateLimit(scope, identity, maximum, windowMs) {
      const now = new Date();
      const expired = { $lte: [{ $ifNull: ['$expiresAt', new Date(0)] }, now] };
      const result = await limits.findOneAndUpdate(
        { _id: limitKey(scope, identity) },
        [{ $set: {
          count: { $cond: [expired, 1, { $add: [{ $ifNull: ['$count', 0] }, 1] }] },
          expiresAt: { $cond: [expired, new Date(now.getTime() + windowMs), '$expiresAt'] }
        } }],
        { upsert: true, returnDocument: 'after' }
      );
      return {
        allowed: result.count <= maximum,
        retryAfterSec: Math.max(1, Math.ceil((result.expiresAt.getTime() - Date.now()) / 1000))
      };
    }
    const collection = key => {
      if (!collections.has(key)) throw new Error('Unsupported collection');
      return database.collection(key);
    };
    async function nextId(key) {
      const counter = await database.collection('counters').findOneAndUpdate(
        { _id: key }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after' }
      );
      return counter.value;
    }
    await collection('admins').createIndex({ email: 1 }, { unique: true });
    await collection('sessions').createIndex({ token_hash: 1 }, { unique: true });
    await collection('enquiries').createIndex({ reference_code: 1 }, { unique: true });
    await collection('registrations').createIndex({ registration_code: 1 }, { unique: true });
    for (const key of ['admins', 'enquiries', 'registrations', 'audit_logs']) {
      await collection(key).createIndex({ id: 1 }, { unique: true });
    }
    for (const key of ['enquiries', 'registrations']) {
      await collection(key).createIndex({ status: 1, created_at: -1 });
      await collection(key).createIndex({ email: 1, membership_plan: 1, created_at: -1 });
    }
    let bootstrapInfo = null;
    if (await collection('admins').countDocuments() === 0) {
      const email = (process.env.FITZONE_ADMIN_EMAIL || '').trim().toLowerCase();
      const password = process.env.FITZONE_ADMIN_PASSWORD || '';
      if (!email || password.length < 8) {
        throw new Error('Set FITZONE_ADMIN_EMAIL and FITZONE_ADMIN_PASSWORD (8+ characters) for first startup.');
      }
      await collection('admins').insertOne({
        id: await nextId('admins'), email, name: 'FITZONE Administrator',
        password_hash: hashPassword(password), role: 'super_admin',
        is_default_password: 0, created_at: utcNow(), updated_at: utcNow()
      });
      bootstrapInfo = { email, isDefault: false };
    }

    function prepare(sql) {
      const statement = sql.replace(/\s+/g, ' ').trim();
      async function execute(mode, args) {
        if (statement.startsWith('SELECT a.id,') && statement.includes('FROM sessions s JOIN admins a')) {
          const session = await collection('sessions').findOne({
            token_hash: args[0], expires_at: { $gt: utcNow() }
          });
          if (!session) return undefined;
          const admin = await collection('admins').findOne({ id: session.admin_id });
          if (!admin) return undefined;
          const { id, email, name, role, is_default_password, last_login_at } = admin;
          return { id, email, name, role, is_default_password, last_login_at, expires_at: session.expires_at };
        }
        let match = statement.match(/^SELECT (.+?) FROM (\w+)(.*)$/i);
        if (match) {
          const [, fields, key, tail] = match;
          const where = tail.match(/ WHERE (.*?)(?= ORDER BY | GROUP BY | LIMIT |$)/i)?.[1] || '';
          const filter = parseFilter(where, args);
          const col = collection(key);
          const count = fields.match(/^COUNT\(\*\) AS (\w+)$/i);
          if (count) return { [count[1]]: await col.countDocuments(filter) };
          if (fields === 'membership_plan AS plan, COUNT(*) AS count') {
            return col.aggregate([
              { $match: filter }, { $group: { _id: '$membership_plan', count: { $sum: 1 } } },
              { $project: { _id: 0, plan: '$_id', count: 1 } }, { $sort: { count: -1 } }
            ]).toArray();
          }
          const order = tail.match(/ ORDER BY (\w+) DESC/i);
          const limit = tail.match(/ LIMIT (\d+)/i);
          let cursor = col.find(filter);
          if (order) cursor = cursor.sort({ [order[1]]: -1 });
          if (limit) cursor = cursor.limit(Number(limit[1]));
          if (mode === 'get') return selectFields((await cursor.limit(1).toArray())[0], fields);
          return (await cursor.toArray()).map(row => selectFields(row, fields));
        }
        match = statement.match(/^INSERT INTO (\w+) \(([^)]+)\) VALUES \(([^)]+)\)$/i);
        if (match) {
          const [, key, columns, placeholders] = match;
          const names = columns.split(',').map(s => s.trim());
          const slots = placeholders.split(',').map(s => s.trim());
          if (names.length !== slots.length || slots.some(s => s !== '?') || args.length !== names.length) {
            throw new Error('Unsupported insert');
          }
          const row = Object.fromEntries(names.map((field, i) => [field, args[i]]));
          if (key !== 'sessions') row.id = await nextId(key);
          row.created_at = utcNow();
          if (key !== 'sessions' && key !== 'audit_logs') row.updated_at = row.created_at;
          if (key === 'enquiries') row.status = 'new';
          if (key === 'registrations') Object.assign(row, { status: 'pending', payment_status: 'unpaid' });
          if (key === 'enquiries' || key === 'registrations') row.admin_notes = '';
          await collection(key).insertOne(row);
          return { lastInsertRowid: row.id, changes: 1 };
        }
        match = statement.match(/^UPDATE (\w+) SET (.+?) WHERE (.+)$/i);
        if (match) {
          const [, key, assignments, where] = match;
          let position = 0;
          const set = {};
          for (const assignment of assignments.split(',').map(s => s.trim())) {
            const item = assignment.match(/^([a-z_]+) = (\?|0|datetime\('now'\))$/i);
            if (!item) throw new Error('Unsupported update');
            set[item[1]] = item[2] === '?' ? args[position++] : item[2] === '0' ? 0 : utcNow();
          }
          const result = await collection(key).updateMany(parseFilter(where, args.slice(position)), { $set: set });
          return { changes: result.modifiedCount };
        }
        match = statement.match(/^DELETE FROM (\w+) WHERE (.+)$/i);
        if (match) {
          const result = await collection(match[1]).deleteMany(parseFilter(match[2], args));
          return { changes: result.deletedCount };
        }
        throw new Error('Unsupported database query');
      }
      return {
        get: (...args) => execute('get', args),
        all: (...args) => execute('all', args),
        run: (...args) => execute('run', args)
      };
    }
    return {
      db: {
        prepare, consumeRateLimit,
        members: require('./members').createMemberStore(database),
        clearRateLimit: (scope, identity) => limits.deleteOne({ _id: limitKey(scope, identity) }),
        ping: () => database.command({ ping: 1 }, { timeoutMS: 2500 }),
        getSiteContent: () => require('./site-content').getSiteContent(database),
        getMembershipPlans: async () => {
          const [section, settings] = await Promise.all([
            database.collection('site_content').findOne({ _id: 'memberships' }),
            database.collection('site_content').findOne({ _id: 'pageSettings' })
          ]);
          if (!Array.isArray(section?.value)) throw new Error('Membership plans unavailable');
          const plans = new Map(section.value.map(plan => [plan.name, plan.durationMonths]));
          plans.extraPlan = settings?.value?.enquiryExtraPlan;
          return plans;
        },
        close: () => client.close()
      },
      dbPath: 'MongoDB Atlas', bootstrapInfo
    };
  } catch (err) {
    await client.close();
    throw err;
  }
}

module.exports = { initMongoDatabase, parseFilter, selectFields };
