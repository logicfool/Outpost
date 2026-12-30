const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeBloomline,
  normalizeAgentMasteryDefinitions,
  masteryProgress,
  agentMasteryRows,
} = require('../.test-build/agentMastery.js');

const AGENT = 'add6443a-41bd-e414-f6ad-e58d267f4e95';
const ME = 'a1b2c3d4-5e6f-4a1b-8c2d-0000000000aa';
const TRACK = '11ddbcaf-c59f-4e49-a028-ccac10daa359';

test('bloomline parser reads live act lifetime points slots and reward tracks', () => {
  const rows = normalizeBloomline(
    {
      Subject: ME,
      Bonsais: [
        {
          BonsaiID: AGENT,
          HypeID: '663dc75a-1ce7-456c-a048-786098e64bfe',
          BackgroundID: '6699a817-dfe6-4091-a406-07addd639d11',
          BorderID: 'c17249f5-75e0-4669-ad8e-552bb597d114',
          Flourish: {
            LongLevel: 23,
            PointsVersion: 5,
            ShortLevel: 7,
            PreviousShortLevel: 10,
            Points: 80450,
          },
          TrackProgressList: [{ TrackID: TRACK, TrackLevel: 23 }],
        },
      ],
    },
    ME,
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], {
    agentId: AGENT,
    actLevel: 7,
    previousActLevel: 10,
    lifetimeLevel: 23,
    points: 80450,
    pointsVersion: 5,
    slots: {
      hypeId: '663dc75a-1ce7-456c-a048-786098e64bfe',
      backgroundId: '6699a817-dfe6-4091-a406-07addd639d11',
      borderId: 'c17249f5-75e0-4669-ad8e-552bb597d114',
    },
    tracks: [{ trackId: TRACK, level: 23 }],
  });
});

test('bloomline missing flourish values mean zero while reward-track level preserves lifetime', () => {
  const rows = normalizeBloomline({
    Bonsais: [
      {
        BonsaiID: AGENT,
        Flourish: { PreviousShortLevel: 6 },
        TrackProgressList: [{ TrackID: TRACK, TrackLevel: 9 }],
      },
    ],
  });
  assert.equal(rows[0].actLevel, 0);
  assert.equal(rows[0].previousActLevel, 6);
  assert.equal(rows[0].lifetimeLevel, 9);
  assert.equal(rows[0].points, 0);
});

test('bloomline rejects another account and malformed ahead-of-lifetime records', () => {
  assert.equal(
    normalizeBloomline({ Subject: AGENT, Bonsais: [] }, ME).length,
    0,
  );
  assert.equal(
    normalizeBloomline({
      Bonsais: [{ BonsaiID: AGENT, Flourish: { ShortLevel: 4, LongLevel: 3, Points: 1 } }],
    }).length,
    0,
  );
});

test('mastery progress uses exact level bands and hides mismatched progress', () => {
  const definition = { maxLevel: 30, pointsPerLevel: [2000, 8500, 9300] };
  assert.deepEqual(masteryProgress(0, 10, definition), { into: 10, needed: 2000, nextLevel: 1 });
  assert.deepEqual(masteryProgress(1, 2010, definition), { into: 10, needed: 8500, nextLevel: 2 });
  assert.equal(masteryProgress(1, 5, definition), undefined);
  assert.equal(masteryProgress(3, 19800, definition), undefined);
});

test('mastery definitions preserve every lifetime reward milestone', () => {
  const definitions = normalizeAgentMasteryDefinitions({
    data: [
      {
        id: AGENT.toUpperCase(),
        name: 'Jett',
        maxLevel: 30,
        trackId: TRACK.toUpperCase(),
        pointsPerLevel: [2000, 8500],
        actTrack: { id: 'FCD8B2E6-4B23-A371-1E2E-949482CC4D01', stages: [{ level: 4, id: TRACK }] },
        levels: [
          {
            level: 5,
            cost: 18500,
            rewards: [
              {
                id: 'cd56a893-44f1-2b56-a477-08a9652c66f8',
                type: 'spray',
                name: 'Fierce Form Spray',
                displayIcon: 'https://media.vinfo-api.com/spray.png',
                cost: 4000,
                currency: 'Kingdom Credits',
              },
            ],
          },
        ],
        totalCost: 122500,
      },
    ],
  });
  const definition = definitions[AGENT];
  assert.equal(definition.actTrackId, 'fcd8b2e6-4b23-a371-1e2e-949482cc4d01');
  assert.equal(definition.levels[0].rewards[0].cost, 4000);
  assert.equal(definition.totalCost, 122500);
});

test('rows include unplayed agents and starter ownership without inventing progress', () => {
  const catalog = {
    items: {
      [AGENT]: { id: AGENT, canonicalId: AGENT, kind: 'agent', name: 'Jett' },
    },
    bundles: {},
    maps: {},
    tiers: {},
    contracts: {},
    agentMastery: {
      [AGENT]: {
        agentId: AGENT,
        name: 'Jett',
        maxLevel: 30,
        trackId: TRACK,
        actStages: [],
        pointsPerLevel: [2000, 8500],
        levels: [],
      },
    },
    fetchedAt: 0,
  };
  const rows = agentMasteryRows(catalog, { contracts: [], missions: [] }, []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].owned, true);
  assert.equal(rows[0].actLevel, 0);
  assert.equal(rows[0].lifetimeLevel, 0);
  assert.deepEqual(
    {
      into: rows[0].progressIntoMp,
      needed: rows[0].progressNeededMp,
      next: rows[0].nextActLevel,
    },
    { into: 0, needed: 2000, next: 1 },
  );
});
