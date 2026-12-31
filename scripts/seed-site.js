'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { MongoClient } = require('mongodb');
const { KEYS, validateContent } = require('../server/site-content');
const root = path.resolve(__dirname, '..');

async function main() {
  process.loadEnvFile(path.join(root, '.env'));
  const uri = process.env.MONGODB_URI || '';
  if (!uri.startsWith('mongodb+srv://') || !new URL(uri).hostname.endsWith('.mongodb.net')) throw new Error('Atlas configuration required');
  const seed = JSON.parse(fs.readFileSync(path.join(root, 'data/site-content.json'), 'utf8'));
  validateContent(seed);
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const collection = client.db(process.env.MONGODB_DB || 'fitzone').collection('site_content');
    let inserted = 0;
    for (const key of KEYS) {
      if (!(key in seed)) throw new Error('Incomplete seed');
      const result = await collection.updateOne({ _id: key }, { $setOnInsert: { value: seed[key], createdAt: new Date() } }, { upsert: true });
      inserted += result.upsertedCount;
    }
    console.log('Site content ready. New sections inserted:', inserted, 'of', KEYS.length);
  } finally { await client.close(); }
}
main().catch(() => { console.error('Site seed failed. Check Atlas configuration and permissions.'); process.exitCode = 1; });
