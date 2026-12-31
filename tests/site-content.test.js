'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const seed = require('../data/site-content.json');
const { KEYS, mediaId, safeUrl, validateContent, getSiteContent } = require('../server/site-content');

test('initial public content is complete and validates', () => {
  for (const key of KEYS) assert.ok(key in seed, key);
  assert.doesNotThrow(() => validateContent(seed));
  assert.ok(seed.memberships.length && seed.workouts.length && seed.gallery.length);
  assert.equal(safeUrl('javascript:alert(1)'), false);
  assert.equal(safeUrl('assets/images/../../.env'), false);
  assert.throws(() => validateContent({ ...seed, api: { baseUrl: 'https://example.com' } }));
  assert.throws(() => validateContent({ ...seed, contact: { ...seed.contact, phone: '<img>' } }));
});

test('Atlas content uses only approved Cloudinary media mappings', async () => {
  const source = seed.pageMedia.image1;
  const url = 'https://res.cloudinary.com/example/image/upload/hero.jpg';
  const documents = KEYS.map(_id => ({ _id, value: seed[_id] }));
  const database = { collection: name => ({ find: () => ({ toArray: async () =>
    name === 'site_content' ? documents : [
      { _id: mediaId(source), source, url },
      { source: seed.pageMedia.image2, url: 'https://example.com/untrusted.jpg' }
    ]
  }) }) };
  const content = await getSiteContent(database);
  assert.equal(content.pageMedia.image1, url);
  assert.equal(content.pageMedia.image2, seed.pageMedia.image2);
  assert.equal(seed.pageMedia.image1, source);
});
