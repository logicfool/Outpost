const test = require('node:test'),
  assert = require('node:assert/strict');
const { normalizePenalties, penaltyActive } = require('../.test-build/penalties.js');

test('penalty normalization keeps active effects defensive and readable', () => {
  const report = normalizePenalties({
    Subject: '604aa5b4-a60f-421f-b800-80d7f840a13b',
    Version: 1,
    Penalties: [
      {
        ID: 'queue-penalty',
        Expiry: new Date(Date.now() + 30 * 60000).toISOString(),
        GamesRemaining: 2,
        QueueDelayEffect: { DurationInMillis: 300000 },
        QueueRestrictionEffect: null,
        WarningEffect: { Message: 'Avoid leaving matches.' },
      },
    ],
  });
  assert.equal(report.penalties.length, 1);
  assert.equal(report.penalties[0].effects[0], 'Queue delay · duration 5 min');
  assert.equal(report.penalties[0].warning, 'Avoid leaving matches.');
  assert.equal(report.penalties[0].gamesRemaining, 2);
  assert.equal(penaltyActive(report.penalties[0]), true);
});

test('empty or malformed penalty payloads do not throw', () => {
  assert.deepEqual(normalizePenalties({ Penalties: [] }).penalties, []);
  assert.deepEqual(normalizePenalties(null).penalties, []);
  assert.deepEqual(normalizePenalties({ Penalties: [{ QueueRestrictionEffect: {} }] }).penalties[0].effects, [
    'Queue restriction',
  ]);
});
