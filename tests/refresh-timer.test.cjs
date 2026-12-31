const { test } = require('node:test');
const assert = require('node:assert/strict');
const { refreshCycle } = require('../.test-build/refreshTimer.js');

test('refresh timer fills exactly one tenth of the circle per second', () => {
  const due = 30000;
  for (let elapsed = 0; elapsed < 10; elapsed++) {
    const cycle = refreshCycle(30000 - 10000 + elapsed * 1000, 10000, due);
    assert.equal(cycle.activeSegments, elapsed);
    assert.equal(cycle.remainingSeconds, 10 - elapsed);
  }
  assert.deepEqual(refreshCycle(30000, 10000, due), {
    activeSegments: 10,
    remainingSeconds: 0,
  });
});

test('refresh timer restarts immediately after the scheduled refresh moment', () => {
  assert.deepEqual(refreshCycle(32000, 10000, 30000), {
    activeSegments: 2,
    remainingSeconds: 8,
  });
});

test('refresh timer does not run backwards before the first scheduled refresh', () => {
  assert.deepEqual(refreshCycle(1000, 10000, 25000), {
    activeSegments: 0,
    remainingSeconds: 10,
  });
});

test('refresh timer can fall back to the last successful sample', () => {
  assert.deepEqual(refreshCycle(23500, 10000, undefined, 20000), {
    activeSegments: 3,
    remainingSeconds: 7,
  });
});
