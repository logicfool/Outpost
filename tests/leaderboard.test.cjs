const test = require('node:test'),
  assert = require('node:assert/strict');
const {
  ID,
  OTHER,
  SKIN,
  LEVEL,
  MATCH,
  session,
  response,
  catalog,
  code,
} = require('./helpers.cjs');
const { normalizeLeaderboard } = require('../.test-build/leaderboard.js');
const { RiotClient } = require('../.test-build/riot.js');
const { HttpClient } = require('../.test-build/http.js');

const raw = {
  SeasonID: MATCH,
  Players: [
    {
      PlayerCardID: SKIN,
      TitleID: LEVEL,
      IsBanned: false,
      IsAnonymized: false,
      puuid: ID,
      gameName: 'Leader',
      tagLine: 'ONE',
      leaderboardRank: 1,
      rankedRating: 820,
      numberOfWins: 145,
      competitiveTier: 27,
    },
    {
      PlayerCardID: '',
      TitleID: '',
      IsBanned: true,
      IsAnonymized: true,
      puuid: OTHER,
      gameName: 'ShouldNotExpose',
      tagLine: 'NOPE',
      leaderboardRank: 2,
      rankedRating: 780,
      numberOfWins: 130,
      competitiveTier: 26,
    },
  ],
  totalPlayers: 20000,
  immortalStartingPage: 2,
  immortalStartingIndex: 420,
  topTierRRThreshold: 500,
  tierDetails: {
    24: { rankedRatingThreshold: 0, startingPage: 80, startingIndex: 800 },
    25: { rankedRatingThreshold: 90, startingPage: 40, startingIndex: 400 },
    27: { rankedRatingThreshold: 500, startingPage: 1, startingIndex: 1 },
  },
  startIndex: 0,
  query: '',
};

test('leaderboard normalization preserves rank stats and hides anonymized names', () => {
  const result = normalizeLeaderboard(raw, catalog());
  assert.equal(result.totalPlayers, 20000);
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[0].gameName, 'Leader');
  assert.equal(result.entries[0].tierName, 'Radiant');
  assert.equal(result.entries[0].card.id, SKIN);
  assert.equal(result.entries[1].gameName, '');
  assert.equal(result.entries[1].tagLine, '');
  assert.equal(result.entries[1].anonymized, true);
  assert.equal(result.entries[1].banned, true);
  assert.equal(result.tierDetails[25].rankedRatingThreshold, 90);
  assert.equal(result.tierDetails[27].startingIndex, 1);
});

test('leaderboard uses the competitive affinity endpoint with paging and encoded search', async () => {
  const calls = [];
  const client = new RiotClient(
    session(),
    new HttpClient(async (url, init) => {
      calls.push({ url, method: init.method ?? 'GET' });
      if (url.includes('/mmr/v1/leaderboards/')) return response(raw);
      throw Error(`unexpected ${url}`);
    }),
    { version: async () => 'release-fixture-1' },
    catalog(),
  );
  const result = await client.leaderboard({
    seasonId: MATCH,
    startIndex: 20,
    size: 10,
    query: 'Leader One',
  });
  assert.equal(result.entries.length, 2);
  assert.equal(calls.length, 1);
  assert.match(
    calls[0].url,
    new RegExp(
      `/mmr/v1/leaderboards/affinity/ap/queue/competitive/season/${MATCH}\\?startIndex=20&size=10&query=Leader\\+One$`,
    ),
  );
});

test('invalid leaderboard pagination is rejected before a network request', async () => {
  const calls = [];
  const client = new RiotClient(
    session(),
    new HttpClient(async (url) => {
      calls.push(url);
      return response(raw);
    }),
    { version: async () => 'release-fixture-1' },
    catalog(),
  );
  await assert.rejects(client.leaderboard({ seasonId: MATCH, size: 0 }), code('PAGINATION'));
  await assert.rejects(client.leaderboard({ seasonId: MATCH, startIndex: -1 }), code('PAGINATION'));
  assert.equal(calls.length, 0);
});
