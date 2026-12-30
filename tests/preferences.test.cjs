const test = require('node:test');
const assert = require('node:assert/strict');
const { preferences, PREFERENCE_VERSION } = require('../.test-build/preferences.js');

test('mail and news notification preferences persist across preference migration', () => {
  const saved = preferences({
    defaultsVersion: PREFERENCE_VERSION,
    mailAlerts: false,
    newsAlerts: true,
    chatAlerts: false,
  });
  assert.equal(saved.mailAlerts, false);
  assert.equal(saved.newsAlerts, true);
  assert.equal(saved.chatAlerts, false);
  const fresh = preferences({});
  assert.equal(fresh.mailAlerts, true);
  assert.equal(fresh.newsAlerts, false);
});
