const test = require('node:test'),
  assert = require('node:assert/strict');
const { deriveCloudIdentity } = require('../.test-build/cloudCrypto.js');
const { slimCloudBackup, mergeCloudBackup } = require('../.test-build/cloudBackup.js');
const { backup, clone } = require('./archive-fixture.cjs');

const ID = '11111111-1111-4111-8111-111111111111';

test('cloud identity is deterministic, scoped, and never exposes the passphrase', async () => {
  const first = await deriveCloudIdentity('correct horse battery staple', ID);
  const second = await deriveCloudIdentity('correct horse battery staple', ID);
  const other = await deriveCloudIdentity('correct horse battery staple!', ID);
  assert.equal(first.backupId, second.backupId);
  assert.equal(first.readToken, second.readToken);
  assert.notEqual(first.backupId, other.backupId);
  assert.equal(first.key.length, 32);
  assert.match(first.backupId, /^[A-Za-z0-9_-]{40,}$/);
  assert.doesNotMatch(JSON.stringify(first), /correct horse/);
});
test('cloud backup removes bulky match/profile data and union-merges user data', () => {
  const local = slimCloudBackup(clone(backup()));
  const cloud = slimCloudBackup(clone(backup()));
  assert.equal(local.matches.length, 0);
  assert.equal(local.reports.length, 0);
  assert.equal(local.profile, undefined);
  cloud.wishlist = [...cloud.wishlist, '22222222-2222-4222-8222-222222222222'];
  cloud.presets[0].name = 'Cloud edit';
  cloud.presets[0].updatedAt = local.presets[0].updatedAt + 1000;
  const merged = mergeCloudBackup(local, cloud);
  assert.ok(merged.wishlist.includes('22222222-2222-4222-8222-222222222222'));
  assert.equal(merged.presets[0].name, 'Cloud edit');
  assert.equal(merged.matches.length, 0);
});
