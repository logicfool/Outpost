const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveRank } = require('../.test-build/rank.js');
const { normalizeMatches } = require('../.test-build/normalize.js');
const { matchVisibleOnPlatform, preferredRankQueue } = require('../.test-build/queues.js');
const { preferences } = require('../.test-build/preferences.js');
const { catalog, MATCH } = require('./helpers.cjs');
const active = '66666666-6666-4666-8666-666666666666';

const rankPayload = () => ({
  QueueSkills: {
    competitive: {
      SeasonalInfoBySeasonID: {
        [active]: { CompetitiveTier: 10, RankedRating: 40, NumberOfGames: 8, NumberOfWins: 4 },
      },
    },
    console_competitive: {
      SeasonalInfoBySeasonID: {
        [active]: { CompetitiveTier: 18, RankedRating: 76, NumberOfGames: 5, NumberOfWins: 3 },
      },
    },
  },
});

test('rank selection uses console competitive data for PlayStation and Xbox', () => {
  const pc = resolveRank(rankPayload(), { ...catalog(), currentSeasonId: active });
  const consoleRank = resolveRank(
    rankPayload(),
    { ...catalog(), currentSeasonId: active },
    undefined,
    'console_competitive',
  );
  assert.equal(pc.tier, 10);
  assert.equal(consoleRank.tier, 18);
  assert.equal(consoleRank.rr, 76);
  assert.equal(preferredRankQueue('playstation'), 'console_competitive');
  assert.equal(preferredRankQueue('xbox'), 'console_competitive');
  assert.equal(preferredRankQueue('pc'), 'competitive');
});

test('console matches keep their raw queue and filter separately from PC matches', () => {
  const rows = normalizeMatches(
    {
      History: [
        { MatchID: MATCH, MapID: 'ascent', QueueID: 'console_competitive', GameStartTime: 1000 },
        {
          MatchID: '11111111-1111-4111-8111-111111111111',
          MapID: 'ascent',
          QueueID: 'competitive',
          GameStartTime: 900,
        },
      ],
    },
    { Matches: [] },
    catalog(),
  );
  assert.equal(rows[0].queue, 'competitive');
  assert.equal(rows[0].rawQueue, 'console_competitive');
  assert.equal(rows[0].platform, 'console');
  assert.deepEqual(rows.filter((row) => matchVisibleOnPlatform(row, 'xbox')).map((row) => row.id), [
    MATCH,
  ]);
  assert.deepEqual(rows.filter((row) => matchVisibleOnPlatform(row, 'pc')).map((row) => row.id), [
    '11111111-1111-4111-8111-111111111111',
  ]);
});

test('game platform preference survives the existing preference format', () => {
  assert.equal(preferences({ defaultsVersion: 2, gamePlatform: 'xbox' }).gamePlatform, 'xbox');
  assert.equal(preferences({ defaultsVersion: 2, gamePlatform: 'bad' }).gamePlatform, 'pc');
});
