const test = require('node:test'),
  assert = require('node:assert/strict');
const { comparisonMetrics, comparisonValue } = require('../.test-build/comparison.js');
const base = {
  games: 10,
  wins: 5,
  losses: 5,
  draws: 0,
  winRate: 50,
  kd: 1,
  kda: 1.5,
  acs: 200,
  headshotPct: 20,
  form: [],
  agents: [],
  weapons: [],
  maps: [],
  medals: { mvps: 0, topFrags: 0, aces: 0, firstBloods: 0 },
};

test('comparison metrics identify the stronger side and format values', () => {
  const rows = comparisonMetrics(base, {
    ...base,
    winRate: 40,
    kd: 1.2,
    acs: 180,
    headshotPct: 20,
  });
  assert.equal(rows.find((row) => row.key === 'winRate').better, 'you');
  assert.equal(rows.find((row) => row.key === 'kd').better, 'opponent');
  assert.equal(rows.find((row) => row.key === 'headshotPct').better, 'tie');
  assert.equal(comparisonValue(rows[0], 'you'), '50%');
});

test('comparison does not declare a winner when one side is unavailable', () => {
  const rows = comparisonMetrics(base, { ...base, acs: null });
  assert.equal(rows.find((row) => row.key === 'acs').better, 'unknown');
  assert.equal(
    comparisonValue(
      rows.find((row) => row.key === 'acs'),
      'opponent',
    ),
    '-',
  );
});
