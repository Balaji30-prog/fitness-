'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { MongoClient } = require('mongodb');
const { mediaId, safeUrl, KEYS } = require('../server/site-content');
const root = path.resolve(__dirname, '..');

async function main() {
  process.loadEnvFile(path.join(root, '.env'));
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret, MONGODB_URI: uri } = process.env;
  if (!cloud || !/^[a-zA-Z0-9_-]+$/.test(cloud) || !key || !secret ||
      !uri?.startsWith('mongodb+srv://') || !new URL(uri).hostname.endsWith('.mongodb.net')) {
    throw new Error('Cloudinary and Atlas configuration required');
  }
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'fitzone');
    const sections = await db.collection('site_content').find({ _id: { $in: KEYS } }).toArray();
    if (!sections.length) throw new Error('Seed site content first');
    const sources = new Set();
    function collect(value, keyName) {
      if (typeof value === 'string' && ['image', 'thumbnail'].includes(keyName)) sources.add(value);
      else if (Array.isArray(value)) value.forEach(v => collect(v, keyName));
      else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) =>
        keyName === 'pageMedia' && typeof v === 'string' ? sources.add(v) : collect(v, k));
    }
    sections.forEach(doc => collect(doc.value, doc._id));
    const media = db.collection('site_media');
    let uploaded = 0, failed = 0;
    for (const source of sources) {
      const id = mediaId(source);
      if (await media.findOne({ _id: id })) continue;
      try {
        const form = new FormData();
        if (/^assets\/images\/[a-zA-Z0-9_./-]+$/.test(source) && !source.includes('..')) {
          const file = path.resolve(root, source);
          if (!file.startsWith(path.join(root, 'assets', 'images') + path.sep)) throw new Error('Invalid path');
          form.append('file', new Blob([fs.readFileSync(file)]), path.basename(file));
        } else if (safeUrl(source) && new URL(source).hostname === 'images.unsplash.com') {
          form.append('file', source);
        } else throw new Error('Unsupported source');
        const publicId = 'lee-gym/' + id;
        const timestamp = String(Math.floor(Date.now() / 1000));
        const signature = crypto.createHash('sha1').update('overwrite=false&public_id=' + publicId + '&timestamp=' + timestamp + secret).digest('hex');
        for (const [name, value] of Object.entries({ public_id: publicId, timestamp, overwrite: 'false', api_key: key, signature })) form.append(name, value);
        const response = await fetch('https://api.cloudinary.com/v1_1/' + cloud + '/image/upload', {
          method: 'POST', body: form, signal: AbortSignal.timeout(60000)
        });
        if (!response.ok) throw new Error('Upload failed');
        const result = await response.json();
        if (!/^https:\/\/res\.cloudinary\.com\//.test(result.secure_url || '')) throw new Error('Invalid upload response');
        await media.updateOne({ _id: id }, { $setOnInsert: { source, url: result.secure_url, publicId, createdAt: new Date() } }, { upsert: true });
        uploaded++;
      } catch { failed++; console.error('Image upload failed for source ID', id.slice(0, 12)); }
    }
    console.log('Images uploaded:', uploaded, 'failed:', failed);
    if (failed) process.exitCode = 1;
  } finally { await client.close(); }
}
main().catch(() => { console.error('Media upload unavailable. Configure Cloudinary and Atlas first.'); process.exitCode = 1; });
