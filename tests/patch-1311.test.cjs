const test = require('node:test');
const assert = require('node:assert/strict');
const { ID, catalog } = require('./helpers.cjs');
const { queueName } = require('../.test-build/normalize.js');
const { queueKey, isRoundQueue, isFreeForAllQueue } = require('../.test-build/queues.js');
const { valorantActivity } = require('../.test-build/presenceState.js');
const { presencePriority, friendPresence } = require('../.test-build/chatPresence.js');
const { friendStatus } = require('../.test-build/friends.js');
const { presenceProgress, progressLabel } = require('../.test-build/liveProgress.js');
const { liveTeams } = require('../.test-build/livePresentation.js');
const { isGauntlet } = require('../.test-build/gauntlet.js');
const { normalizeMapRatings } = require('../.test-build/mapRatings.js');
const { validateMatchSummary } = require('../.test-build/matchArchive.js');
const { RiotClient } = require('../.test-build/riot.js');
const { HttpClient } = require('../.test-build/http.js');
const { session, response } = require('./helpers.cjs');

const SEASON = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MAP = '7eaecc1b-4337-bbf6-6ab9-04b8f06b3319';
const AGENT = 'add6443a-41bd-e414-f6ad-e58d267f4e95';
const MATCH_ID = '55555555-5555-4555-8555-555555555555';

test('current and console queue IDs resolve to stable display names', () => {
  for (const [input, expected] of [
    ['console_competitive', 'Competitive'],
    ['console_premier', 'Premier'],
    ['skirmish2v2', 'Skirmish: 2v2'],
    ['skirmishascension1v1', 'Skirmish: Ascension 1v1'],
    ['fortcollins', 'Retake'],
    ['aros', 'All Random One Site'],
    ['aros_replication', 'All Random One Site: Replication'],
    ['dodgeball', 'Knockout'],
    ['botmatch', 'Bot Match'],
    ['console_abilitydraftarena', 'Gauntlet: Glitched'],
  ])
    assert.equal(queueName(input), expected, input);
  assert.equal(queueKey('2v2skirmish'), 'skirmish2v2');
});
test('round progress is enabled for modern round modes but not free-for-all modes', () => {
  for (const queue of [
    'console_competitive',
    'premier',
    'skirmish2v2',
    'fortcollins',
    'aros',
    'dodgeball',
    'botmatch',
  ])
    assert.equal(isRoundQueue(queue), true, queue);
  for (const queue of [
    'deathmatch',
    'console_deathmatch',
    'hurm',
    'ggteam',
    'snowball',
    'abilitydraftarena',
  ])
    assert.equal(isRoundQueue(queue), false, queue);
  assert.equal(isFreeForAllQueue('console_deathmatch'), true);
});
test('modern round queues produce round labels while console deathmatch remains score-only', () => {
  const now = Date.now();
  const fixture = (queue) => ({
    matchPresenceData: { sessionLoopState: 'INGAME', queueId: queue },
    partyPresenceData: {
      isPartyOwner: true,
      partyOwnerMatchScoreAllyTeam: 3,
      partyOwnerMatchScoreEnemyTeam: 2,
    },
  });
  assert.equal(
    progressLabel(presenceProgress(fixture('skirmish2v2'), true, now), now),
    'Round ~6 · 3 - 2',
  );
  assert.equal(
    progressLabel(presenceProgress(fixture('console_deathmatch'), true, now), now),
    '3 - 2',
  );
});
test('console deathmatch players stay in one free-for-all roster group', () => {
  const rows = liveTeams(
    {
      queue: 'console_deathmatch',
      players: [
        { subject: ID, teamId: 'Blue', self: true },
        { subject: 'other', teamId: 'Red' },
      ],
    },
    ID,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].label, 'Players');
});
test('Gauntlet detection accepts console queue aliases', () => {
  assert.equal(isGauntlet({ queue: 'console_abilitydraftarena' }), true);
  assert.equal(isGauntlet({ queue: 'console_competitive' }), false);
});
test('REPLAY presence is a distinct non-game activity', () => {
  const activity = valorantActivity({ sessionLoopState: 'REPLAY', queueId: 'competitive' });
  assert.equal(activity.presence, 'replay');
  assert.equal(activity.activity, 'Watching a replay');
  assert.ok(presencePriority('replay') > presencePriority('online'));
  assert.ok(presencePriority('replay') < presencePriority('in_game'));
  assert.match(
    friendStatus({ presence: 'replay', presenceSource: 'valorant', activity: activity.activity }),
    /Watching a replay/,
  );
});
test('XMPP replay presence survives private payload parsing', () => {
  const node = (name, text = '', children = [], attrs = {}) => ({
    name,
    text,
    children,
    attrs,
    ns: '',
  });
  const payload = Buffer.from(
    JSON.stringify({
      isValid: true,
      matchPresenceData: { sessionLoopState: 'REPLAY', queueId: 'unrated' },
      partyPresenceData: { partyState: 'DEFAULT' },
    }),
  ).toString('base64');
  const stanza = node('presence', '', [
    node('games', '', [node('valorant', '', [node('st', 'chat'), node('p', payload)])]),
  ]);
  const friend = friendPresence(stanza, catalog(), Date.now());
  assert.equal(friend.presence, 'replay');
  assert.equal(friend.activity, 'Watching a replay');
});

test('saved console match queues canonicalize when read or merged from the archive', () => {
  assert.equal(
    validateMatchSummary({
      id: MATCH_ID,
      startedAt: 1,
      queue: 'console_competitive',
      map: 'Ascent',
    }).queue,
    'competitive',
  );
});

test('region-index response normalizes ratings, percentages, agents, and match deltas', () => {
  const c = catalog();
  c.maps[MAP] = { name: 'Ascent', image: 'https://media.test/ascent.png' };
  c.items[AGENT] = {
    id: AGENT,
    canonicalId: AGENT,
    kind: 'agent',
    name: 'Jett',
    image: 'https://media.test/jett.png',
  };
  const rows = normalizeMapRatings(
    {
      subject: ID,
      platformGroup: 'pc',
      seasonId: SEASON,
      regionData: {
        [MAP]: {
          regionId: MAP,
          values: {
            winRate: 0.583,
            attackWinRate: 0.552,
            defenseWinRate: 0.611,
            tempValueF: 71.2,
            regionIndex: 386.44,
            totalGames: 41,
            computedFromValidSeasons: true,
          },
          deltaValues: {},
          bestMatch: {
            matchId: MATCH_ID,
            agentId: AGENT,
            actIndexBefore: 372.1,
            actIndexAfter: 386.4,
            tempValueF: 91.3,
            attackWinRate: 1,
            defenseWinRate: 0.5,
            outcome: 'Win',
          },
          matchHistory: [
            {
              matchId: MATCH_ID,
              agentId: AGENT,
              actIndexBefore: 372.1,
              actIndexAfter: 386.4,
              tempValueF: 91.3,
              attackWinRate: 1,
              defenseWinRate: 0.5,
              outcome: 'Win',
            },
          ],
          topAgents: [{ agentId: AGENT }],
          version: 1,
        },
      },
    },
    ID,
    SEASON,
    c,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].map, 'Ascent');
  assert.equal(rows[0].rating, 386.4);
  assert.equal(rows[0].winRatePct, 58.3);
  assert.equal(rows[0].attackWinRatePct, 55.2);
  assert.equal(rows[0].defenseWinRatePct, 61.1);
  assert.equal(rows[0].topAgents[0].name, 'Jett');
  assert.equal(rows[0].bestMatch.ratingAfter, 386.4);
  assert.equal(rows[0].bestMatch.attackWinRatePct, 100);
  assert.equal(rows[0].bestMatch.outcome, 'Win');
});
test('region-index parser rejects cross-account payloads', () => {
  assert.throws(
    () =>
      normalizeMapRatings(
        { subject: '22222222-2222-4222-8222-222222222222', seasonId: SEASON, regionData: {} },
        ID,
        SEASON,
        catalog(),
      ),
    (error) => error?.code === 'ACCOUNT_MISMATCH',
  );
});
test('map rating client calls the region-index endpoint only for the signed-in player', async () => {
  const urls = [];
  const client = new RiotClient(
    session(),
    new HttpClient(async (url) => {
      urls.push(String(url));
      if (String(url).includes('region-index'))
        return response({ subject: ID, platformGroup: 'pc', seasonId: SEASON, regionData: {} });
      return response({}, 404);
    }),
    { version: async () => 'release-fixture-13-11' },
    catalog(),
  );
  assert.deepEqual(await client.mapRatings(ID, SEASON), []);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /pd\.ap\.a\.pvp\.net\/region-index\/v1\/players\//);
  assert.match(urls[0], /seasonID=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/);
  await assert.rejects(
    client.mapRatings('22222222-2222-4222-8222-222222222222', SEASON),
    (error) => error?.code === 'MAP_RATING_PRIVATE',
  );
  assert.equal(urls.length, 1);
});
