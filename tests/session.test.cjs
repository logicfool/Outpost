const test = require('node:test'),
  assert = require('node:assert/strict');
const { sessionRecap } = require('../.test-build/session.js');
const { makeDemo, demoMatch, DEMO_ACCOUNT } = require('../.test-build/demo.js');

test('session recap groups only the latest contiguous run and totals RR and performance', () => {
  const demo = makeDemo(),
    rows = demo.snapshot.matches.data.map((summary) => ({
      summary,
      detail: demoMatch(summary.id, DEMO_ACCOUNT.puuid),
    })),
    recap = sessionRecap(rows, demo.snapshot.matches.data[0].startedAt + 1000);
  assert.equal(recap.games, 2);
  assert.equal(recap.rrGames, 2);
  assert.equal(recap.rrDelta, 22 - 16);
  assert.equal(recap.wins + recap.losses + recap.draws, 2);
  assert.ok(recap.kills > 0);
  assert.ok(recap.acs > 0);
});

test('session recap disappears when the latest match is stale', () => {
  const demo = makeDemo(),
    rows = demo.snapshot.matches.data.map((summary) => ({ summary }));
  assert.equal(
    sessionRecap(rows, demo.snapshot.matches.data[0].startedAt + 13 * 3600000),
    undefined,
  );
});
