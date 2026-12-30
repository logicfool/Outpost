const test = require('node:test'),
  assert = require('node:assert/strict');
const { ID, OTHER } = require('./helpers.cjs');
const { performanceSummary, performanceTrend, matchAccolades } = require('../.test-build/performance.js');
const { battlePassPlan } = require('../.test-build/battlePassPlan.js');
const { rankUpPlan } = require('../.test-build/rankUp.js');

const summary = (id, startedAt, preview) => ({
  id,
  startedAt,
  queue: 'competitive',
  map: 'Ascent',
  preview,
});
test('performance aggregates reported matches without treating unavailable values as zero', () => {
  const rows = [
    {
      summary: summary('m2', 200, {
        result: 'LOSS',
        agent: 'Sage',
        kills: 10,
        deaths: 10,
        assists: 4,
      }),
      detail: {
        id: 'm2',
        result: 'LOSS',
        agent: 'Sage',
        kills: 10,
        deaths: 10,
        assists: 4,
        acs: 200,
        headshotPct: 20,
        analysis: {
          events: [
            { kind: 'kill', actor: ID, weaponId: 'vandal', weaponName: 'Vandal' },
            { kind: 'kill', actor: OTHER, weaponId: 'phantom', weaponName: 'Phantom' },
          ],
        },
      },
    },
    {
      summary: summary('m1', 100, {
        result: 'WIN',
        agent: 'Jett',
        kills: 20,
        deaths: 5,
        assists: 6,
      }),
      detail: {
        id: 'm1',
        result: 'WIN',
        agent: 'Jett',
        kills: 20,
        deaths: 5,
        assists: 6,
        acs: 300,
        headshotPct: 40,
        analysis: {
          events: [{ kind: 'kill', actor: ID, weaponId: 'vandal', weaponName: 'Vandal' }],
        },
      },
    },
    { summary: summary('m0', 50, { result: 'UNKNOWN', agent: 'Unknown agent' }) },
  ];
  const result = performanceSummary(rows, ID);
  assert.equal(result.games, 3);
  assert.equal(result.winRate, 100 / 3);
  assert.equal(result.kd, 2);
  assert.equal(result.kda, (20 + 10 + 6 + 4) / 15);
  assert.equal(result.acs, 250);
  assert.equal(result.headshotPct, 30);
  assert.deepEqual(result.form, ['LOSS', 'WIN', 'UNKNOWN']);
  assert.equal(result.agents[0].agent, 'Jett');
  assert.equal(result.weapons.length, 1);
  assert.equal(result.weapons[0].kills, 2);
  assert.equal(result.maps[0].map, 'Ascent');
});

test('performance trend orders detailed matches oldest to newest and summarizes form', () => {
  const detail = (id, result, acs, kills, deaths) => ({
    id,
    result,
    map: 'Ascent',
    agent: 'Jett',
    acs,
    headshotPct: 30,
    players: [{ subject: ID, kills, deaths }],
  });
  const rows = [
    { summary: summary('new', 400, { result: 'WIN' }), detail: detail('new', 'WIN', 280, 18, 10) },
    { summary: summary('mid', 300, { result: 'LOSS' }), detail: detail('mid', 'LOSS', 180, 8, 12) },
    { summary: summary('old', 200, { result: 'WIN' }), detail: detail('old', 'WIN', 240, 15, 9) },
    { summary: summary('partial', 100, { result: 'WIN' }) },
  ];
  const trend = performanceTrend(rows, ID);
  assert.deepEqual(
    trend.points.map((point) => point.id),
    ['old', 'mid', 'new'],
  );
  assert.equal(trend.averageAcs, 233);
  assert.equal(trend.acsDelta, null);
  assert.equal(trend.wins, 2);
  assert.equal(trend.losses, 1);
  assert.equal(trend.points[0].kd, 15 / 9);
});

test('empty performance has no invented rates or combat statistics', () => {
  const result = performanceSummary([], ID);
  assert.equal(result.games, 0);
  assert.equal(result.kd, null);
  assert.equal(result.acs, null);
  assert.deepEqual(result.form, []);
});

test('battle pass planner subtracts current progress and scheduled mission XP', () => {
  const now = 1700000000000,
    progression = {
      contracts: [
        {
          id: 'pass',
          name: 'Pass',
          level: 2,
          xp: 100,
          currentBattlepass: true,
        },
      ],
      missions: [{ id: 'active', complete: false, objectives: {} }],
    },
    catalog = {
      currentSeasonId: 'season',
      seasons: { season: { name: 'Season', endsAt: now + 10 * 86400000 } },
      contracts: {
        pass: {
          id: 'pass',
          name: 'Pass',
          levels: [{ xp: 1000 }, { xp: 1000 }, { xp: 2000 }, { xp: 2000 }],
        },
      },
      missions: {
        active: {
          id: 'active',
          title: 'Active',
          kind: 'weekly',
          xpGrant: 1000,
          target: 1,
          objectives: [],
        },
        future: {
          id: 'future',
          title: 'Future',
          kind: 'weekly',
          xpGrant: 2000,
          target: 1,
          objectives: [],
          activatesAt: now + 86400000,
        },
      },
      objectives: {},
    };
  const plan = battlePassPlan(progression, catalog, now);
  assert.equal(plan.remainingXp, 3900);
  assert.equal(plan.missionXp, 3000);
  assert.equal(plan.xpPerDay, 390);
  assert.equal(plan.xpPerDayAfterMissions, 90);
  assert.equal(plan.missionsCoverRest, false);
});

test('battle pass planner recognizes completion and mission-covered remainder', () => {
  const now = 1700000000000,
    base = {
      contracts: [{ id: 'pass', name: 'Pass', level: 1, xp: 900, currentBattlepass: true }],
      missions: [{ id: 'active', complete: false, objectives: {} }],
    },
    catalog = {
      currentSeasonId: 'season',
      seasons: { season: { name: 'Season', endsAt: now + 86400000 } },
      contracts: { pass: { id: 'pass', name: 'Pass', levels: [{ xp: 1000 }, { xp: 1000 }] } },
      missions: {
        active: {
          id: 'active',
          title: 'Active',
          kind: 'weekly',
          xpGrant: 2000,
          target: 1,
          objectives: [],
        },
      },
      objectives: {},
    },
    plan = battlePassPlan(base, catalog, now);
  assert.equal(plan.remainingXp, 100);
  assert.equal(plan.missionsCoverRest, true);
  const complete = battlePassPlan(
    { ...base, contracts: [{ ...base.contracts[0], level: 2, xp: 0 }] },
    catalog,
    now,
  );
  assert.equal(complete.complete, true);
  assert.equal(complete.remainingXp, 0);
});

test('rank-up pace uses only competitive RR changes and refuses invented positive estimates', () => {
  const tiers = { '20': { name: 'Platinum 2' }, '21': { name: 'Platinum 3' } },
    rank = { name: 'Platinum 2', tier: 20, rr: 70, wins: 10, games: 20, currentSeason: true },
    matches = [
      { id: 'a', startedAt: 3, queue: 'competitive', map: 'Ascent', rrChange: 20 },
      { id: 'b', startedAt: 2, queue: 'competitive', map: 'Bind', rrChange: -10 },
      { id: 'c', startedAt: 1, queue: 'unrated', map: 'Haven', rrChange: 50 },
    ],
    plan = rankUpPlan(rank, matches, tiers);
  assert.equal(plan.rrRemaining, 30);
  assert.equal(plan.sampleSize, 2);
  assert.equal(plan.averageChange, 5);
  assert.equal(plan.estimatedMatches, 6);
  assert.equal(plan.bestCaseMatches, 2);
  const negative = rankUpPlan(
    rank,
    [
      { id: 'a', startedAt: 3, queue: 'competitive', map: 'Ascent', rrChange: -12 },
      { id: 'b', startedAt: 2, queue: 'competitive', map: 'Bind', rrChange: -10 },
    ],
    tiers,
  );
  assert.equal(negative.estimatedMatches, undefined);
});

test('performance derives map breakdowns and match medals conservatively', () => {
  const detail = {
      id: 'm1',
      map: 'Ascent',
      result: 'WIN',
      agent: 'Jett',
      kills: 30,
      deaths: 10,
      assists: 4,
      players: [
        { subject: ID, score: 600, kills: 30 },
        { subject: OTHER, score: 500, kills: 29 },
      ],
      analysis: {
        events: [
          { kind: 'kill', round: 1, actor: ID, victim: 'a', weaponId: 'vandal' },
          { kind: 'kill', round: 1, actor: ID, victim: 'b', weaponId: 'vandal' },
          { kind: 'kill', round: 1, actor: ID, victim: 'c', weaponId: 'vandal' },
          { kind: 'kill', round: 1, actor: ID, victim: 'd', weaponId: 'vandal' },
          { kind: 'kill', round: 1, actor: ID, victim: 'e', weaponId: 'vandal' },
          { kind: 'kill', round: 2, actor: OTHER, victim: ID, weaponId: 'vandal' },
        ],
      },
    },
    result = performanceSummary(
      [{ summary: summary('m1', 100, { result: 'WIN', agent: 'Jett' }), detail }],
      ID,
    );
  assert.equal(result.maps.length, 1);
  assert.equal(result.maps[0].games, 1);
  assert.equal(result.medals.mvps, 1);
  assert.equal(result.medals.topFrags, 1);
  assert.equal(result.medals.aces, 1);
  assert.equal(result.medals.firstBloods, 1);
});

test('match accolades count only conservative solo clutch rounds', () => {
  const blue = [ID, 'b1', 'b2', 'b3', 'b4'],
    red = ['r1', 'r2', 'r3', 'r4', 'r5'],
    players = [...blue, red[0]].map((subject, index) => ({
      subject,
      teamId: blue.includes(subject) ? 'Blue' : 'Red',
      score: 100 - index,
      kills: subject === ID ? 2 : 0,
    })),
    kill = (round, gameMs, actor, victim) => ({ kind: 'kill', round, gameMs, actor, victim }),
    accolades = matchAccolades({
      players,
      rounds: [{ number: 1, winningTeam: 'Blue' }],
      analysis: {
        events: [
          kill(1, 10, 'r1', 'b1'),
          kill(1, 11, 'r1', 'b2'),
          kill(1, 12, 'r1', 'b3'),
          kill(1, 13, 'r1', 'b4'),
          kill(1, 20, ID, 'r1'),
          kill(1, 21, ID, 'r2'),
        ],
      },
    });
  assert.equal(accolades.get(ID).clutches, 1);
  const noSolo = matchAccolades({
    players,
    rounds: [{ number: 1, winningTeam: 'Blue' }],
    analysis: { events: [kill(1, 20, ID, 'r1'), kill(1, 21, ID, 'r2')] },
  });
  assert.equal(noSolo.get(ID).clutches, 0, 'missing teammate deaths do not prove a clutch');
});

test('true peak RR uses the highest locally archived value in the peak tier', async () => {
  const { truePeakRr } = require('../.test-build/rank.js');
  const rank = {
    name: 'Gold 3',
    tier: 18,
    rr: 20,
    peak: { tier: 19, name: 'Platinum 1' },
  };
  assert.equal(
    truePeakRr(rank, [
      { id: 'a', startedAt: 1, queue: 'competitive', map: 'Ascent', tierAfter: 19, rrAfter: 64 },
      { id: 'b', startedAt: 2, queue: 'competitive', map: 'Bind', tierAfter: 19, rrAfter: 82 },
      { id: 'c', startedAt: 3, queue: 'competitive', map: 'Haven', tierAfter: 18, rrAfter: 99 },
    ]),
    82,
  );
});

test('target rank calculator handles tier crossings, immortal thresholds, and win-rate rows', async () => {
  const { rankTargetPlan, targetRrRemaining } = require('../.test-build/rankUp.js');
  const tiers = {
    20: { name: 'Platinum 2' },
    21: { name: 'Platinum 3' },
    24: { name: 'Immortal 1' },
    25: { name: 'Immortal 2' },
    27: { name: 'Radiant' },
  };
  const rank = { name: 'Platinum 2', tier: 20, rr: 70, wins: 1, games: 2, currentSeason: true };
  assert.equal(targetRrRemaining(rank, 21), 30);
  assert.equal(targetRrRemaining(rank, 24), 330);
  assert.equal(
    targetRrRemaining({ ...rank, tier: 24, rr: 50 }, 27, {
      27: { rankedRatingThreshold: 450 },
    }),
    400,
  );
  const plan = rankTargetPlan(
    rank,
    [
      { id: 'a', startedAt: 4, queue: 'competitive', map: 'Ascent', rrChange: 20 },
      { id: 'b', startedAt: 3, queue: 'competitive', map: 'Ascent', rrChange: -10 },
      { id: 'c', startedAt: 2, queue: 'competitive', map: 'Ascent', rrChange: 30 },
      { id: 'd', startedAt: 1, queue: 'competitive', map: 'Ascent', rrChange: -20 },
    ],
    tiers,
    21,
  );
  assert.equal(plan.rrRemaining, 30);
  assert.equal(plan.averageWinChange, 25);
  assert.equal(plan.averageLossChange, 15);
  assert.equal(plan.bestCaseMatches, 1);
  assert.equal(plan.winRates.length, 5);
  assert.equal(plan.winRates[2].estimatedMatches, Math.ceil(30 / 7));
});

test('match archive merging preserves exact RR-after values used by true peak', async () => {
  const { mergeMatchSummaries } = require('../.test-build/matchArchive.js');
  const merged = mergeMatchSummaries(
    [{ id: 'm', startedAt: 1, queue: 'competitive', map: 'Ascent' }],
    [{ id: 'm', startedAt: 1, queue: 'competitive', map: 'Ascent', tierAfter: 19, rrAfter: 82 }],
  );
  assert.equal(merged[0].rrAfter, 82);
});

test('performance averages damage per round only when Riot returned it', () => {
  const rows = [
    {
      summary: summary('m2', 200, { result: 'WIN', agent: 'Jett' }),
      detail: {
        id: 'm2',
        result: 'WIN',
        agent: 'Jett',
        players: [{ subject: ID, damagePerRound: 151.4 }],
      },
    },
    {
      summary: summary('m1', 100, { result: 'LOSS', agent: 'Jett' }),
      detail: {
        id: 'm1',
        result: 'LOSS',
        agent: 'Jett',
        players: [{ subject: ID, damagePerRound: 128.6 }],
      },
    },
    { summary: summary('m0', 50, { result: 'WIN', agent: 'Sage' }) },
  ];
  assert.equal(performanceSummary(rows, ID).adr, 140);
});
