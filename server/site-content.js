'use strict';
const crypto = require('node:crypto');
const KEYS = [
  'brand', 'api', 'contact', 'socials', 'stats', 'aboutBenefits', 'facilities',
  'memberships', 'workouts', 'nutrition', 'trainers', 'gallery', 'videos',
  'testimonials', 'faqs', 'copy', 'pageMedia', 'pageSettings'
];
const mediaId = source => crypto.createHash('sha256').update(source).digest('hex');

function safeUrl(value) {
  if (!value) return true;
  if (/^assets\/[a-zA-Z0-9_./-]+$/.test(value) && !value.includes('..')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

function validateContent(content) {
  if (content.api?.baseUrl !== '/api') throw new Error('The site API must use the same origin');
  function visit(value, key) {
    if (typeof value === 'string') {
      if (/[<>"`\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw new Error('Unsafe site content');
      if (['image', 'thumbnail', 'videoUrl', 'url', 'instagram', 'googleMapsUrl', 'googleMapsEmbedUrl'].includes(key) && !safeUrl(value)) {
        throw new Error('Invalid site URL');
      }
    } else if (Array.isArray(value)) value.forEach(item => visit(item, key));
    else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => visit(v, k));
  }
  // Copy is always inserted with textContent.
  for (const [key, value] of Object.entries(content)) {
    if (key !== 'copy') visit(value, key);
  }
  for (const source of Object.values(content.pageMedia || {})) {
    if (typeof source !== 'string' || !safeUrl(source)) throw new Error('Invalid page media');
  }
}

async function getSiteContent(database) {
  const [documents, media] = await Promise.all([
    database.collection('site_content').find({ _id: { $in: KEYS } }).toArray(),
    database.collection('site_media').find({}).toArray()
  ]);
  const content = Object.fromEntries(documents.map(doc => [doc._id, doc.value]));
  if (KEYS.some(key => !(key in content))) throw new Error('Site content has not been seeded');
  const replacements = new Map(media.filter(doc => typeof doc.source === 'string' &&
    typeof doc.url === 'string' && /^https:\/\/res\.cloudinary\.com\//.test(doc.url) && safeUrl(doc.url))
    .map(doc => [doc.source, doc.url]));
  function replace(value, key) {
    if (typeof value === 'string' && ['image', 'thumbnail'].includes(key)) return replacements.get(value) || value;
    if (Array.isArray(value)) return value.map(item => replace(item, key));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) =>
      [k, key === 'pageMedia' && typeof v === 'string' ? replacements.get(v) || v : replace(v, k)]));
    return value;
  }
  const resolved = replace(content);
  validateContent(resolved);
  return resolved;
}
module.exports = { KEYS, mediaId, safeUrl, validateContent, getSiteContent };
