const test = require('node:test'),
  assert = require('node:assert/strict');
const { normalizeAccountXp } = require('../.test-build/normalize.js');

test('account XP history preserves exact match sources and level transitions', () => {
  const data = normalizeAccountXp({
    Progress: { Level: 150, XP: 3941 },
    NextTimeFirstWinAvailable: '2023-02-14T03:46:37.647412992Z',
    History: [
      {
        ID: '912B5E54-C923-4C10-A216-2A77720CD98A',
        MatchStart: '2023-02-06T07:38:03Z',
        StartProgress: { Level: 149, XP: 4980 },
        EndProgress: { Level: 150, XP: 88 },
        XPDelta: 108,
        XPSources: [
          { ID: 'time-played', Amount: 88 },
          { ID: 'match-win', Amount: 20 },
        ],
      },
    ],
  });
  assert.equal(data.level, 150);
  assert.equal(data.history[0].id, '912b5e54-c923-4c10-a216-2a77720cd98a');
  assert.equal(data.history[0].xpDelta, 108);
  assert.deepEqual(data.history[0].sources, [
    { id: 'time-played', amount: 88 },
    { id: 'match-win', amount: 20 },
  ]);
  assert.equal(data.history[0].levelUps, 1);
  assert.equal(typeof data.nextFirstWinAt, 'number');
});
