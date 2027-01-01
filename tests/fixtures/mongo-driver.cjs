'use strict';

// Test-only MongoDB double. Production code never imports this file.
if (process.env.NODE_ENV !== 'test') throw new Error('Test fixture only');
const driverPath = require.resolve('mongodb');
require(driverPath);

function matches(row, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$and') return value.every(f => matches(row, f));
    if (key === '$or') return value.some(f => matches(row, f));
    if (value && typeof value === 'object') {
      if ('$in' in value) return value.$in.includes(row[key]);
      if ('$regex' in value) return new RegExp(value.$regex, value.$options).test(row[key]);
      if ('$ne' in value) return row[key] !== value.$ne;
      if ('$gt' in value) return row[key] > value.$gt;
      if ('$gte' in value) return row[key] >= value.$gte;
      if ('$lte' in value) return row[key] <= value.$lte;
    }
    return row[key] === value;
  });
}

class Collection {
  constructor(name) {
    this.rows = name === 'site_content'
      ? Object.entries(require('../../data/site-content.json')).map(([_id, value]) => ({ _id, value }))
      : [];
  }
  async createIndex() {}
  async countDocuments(filter = {}) { return this.rows.filter(row => matches(row, filter)).length; }
  async findOne(filter) { return this.rows.find(row => matches(row, filter)) || null; }
  async insertOne(row) { this.rows.push({ ...row }); }
  async findOneAndUpdate(filter, update, options = {}) {
    let row = await this.findOne(filter);
    if (Array.isArray(update)) {
      const expiry = update[0].$set.expiresAt.$cond[1];
      if (!row) { row = { ...filter, count: 0 }; this.rows.push(row); }
      if (!row.expiresAt || row.expiresAt <= new Date()) { row.count = 0; row.expiresAt = expiry; }
      row.count++;
      return { ...row };
    }
    if (update.$set || update.$unset) {
      if (!row && !options.upsert) return null;
      if (!row) { row = { ...filter, ...update.$setOnInsert }; this.rows.push(row); }
      Object.assign(row, update.$set || {});
      for (const key of Object.keys(update.$unset || {})) delete row[key];
      return { ...row };
    }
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
  aggregate(pipeline) {
    const filter = pipeline[0].$match;
    const counts = new Map();
    for (const row of this.rows.filter(r => matches(r, filter))) {
      counts.set(row.membership_plan, (counts.get(row.membership_plan) || 0) + 1);
    }
    return { async toArray() {
      return [...counts].map(([plan, count]) => ({ plan, count })).sort((a, b) => b.count - a.count);
    } };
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
  async deleteOne(filter) { return this.deleteMany(filter); }
}

class MongoClient {
  constructor() { this.collections = new Map(); }
  async connect() {}
  async close() {}
  db() {
    return {
      async command() { return { ok: 1 }; },
      collection: key => {
        if (!this.collections.has(key)) this.collections.set(key, new Collection(key));
        return this.collections.get(key);
      }
    };
  }
}
require.cache[driverPath].exports = { MongoClient, ServerApiVersion: { v1: '1' } };
