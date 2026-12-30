const test = require('node:test');
const assert = require('node:assert/strict');
const {
  battlePassMatchProgress,
  checkpointChargesForMatch,
  contractLevelForTotal,
  missionXpFromSources,
} = require('../.test-build/matchProgression.js');
const { normalizeDailyTicket } = require('../.test-build/normalize.js');

test('daily ticket parses checkpoint progress bonus state and reset countdown', () => {
  const ticket = normalizeDailyTicket(
    {
      DailyRewards: {
        RemainingLifetimeSeconds: 90,
        BonusMilestonesPending: 1,
        Milestones: [
          { Progress: 4, BonusApplied: true },
          { Progress: 2, BonusApplied: false },
        ],
      },
    },
    100000,
  );
  assert.deepEqual(ticket, {
    milestones: [
      { progress: 4, bonusApplied: true },
      { progress: 2, bonusApplied: false },
    ],
    refillsAt: 190000,
    bonusMilestonesPending: 1,
  });
});

test('contract levels use exact cumulative XP thresholds', () => {
  const definition = { levels: [{ xp: 1000 }, { xp: 2000 }, { xp: 3000 }] };
  assert.equal(contractLevelForTotal(definition, 999), 0);
  assert.equal(contractLevelForTotal(definition, 1000), 1);
  assert.equal(contractLevelForTotal(definition, 2999), 1);
  assert.equal(contractLevelForTotal(definition, 3000), 2);
  assert.equal(contractLevelForTotal({ levels: [{ xp: 0 }, { xp: 1000 }] }, 0), 1);
});

test('battle pass match progress walks backwards through exact newer match XP', () => {
  const definition = { levels: [{ xp: 1000 }, { xp: 2000 }, { xp: 3000 }] };
  const history = [
    { id: 'newer', startedAt: 300, xpDelta: 500, sources: [], levelUps: 0 },
    { id: 'target', startedAt: 200, xpDelta: 1200, sources: [], levelUps: 0 },
    { id: 'older', startedAt: 100, xpDelta: 900, sources: [], levelUps: 0 },
  ];
  const result = battlePassMatchProgress({ totalProgression: 2600 }, definition, history, 'target');
  assert.deepEqual(result, {
    startTotal: 900,
    endTotal: 2100,
    startLevel: 0,
    endLevel: 1,
    levelUps: 1,
    xpApplied: 1200,
    completeBeforeMatch: false,
    completionUncertain: false,
  });
});

test('battle pass reconstruction refuses uncertain completion crossings and missing matches', () => {
  const definition = { levels: [{ xp: 1000 }] };
  const history = [{ id: 'target', xpDelta: 500, sources: [], levelUps: 0 }];
  const result = battlePassMatchProgress({ totalProgression: 1000 }, definition, history, 'target');
  assert.equal(result.completionUncertain, true);
  assert.equal(battlePassMatchProgress({ totalProgression: 500 }, definition, history, 'other'), undefined);
});

test('checkpoint charge rules only use documented modes', () => {
  assert.equal(checkpointChargesForMatch('competitive', 9), 9);
  assert.equal(checkpointChargesForMatch('console_swiftplay', 4), 4);
  assert.equal(checkpointChargesForMatch('spikerush', 0), 2);
  assert.equal(checkpointChargesForMatch('ggteam', 0), 2);
  assert.equal(checkpointChargesForMatch('deathmatch', 40), 0);
  assert.equal(checkpointChargesForMatch('custom', 13), undefined);
});

test('mission XP is summed only from exact mission XP sources', () => {
  assert.equal(
    missionXpFromSources([
      { id: 'mission-completion', amount: 1000 },
      { id: 'time-played', amount: 300 },
      { id: 'weekly-mission', amount: 500 },
    ]),
    1500,
  );
  assert.equal(missionXpFromSources(undefined), 0);
});
