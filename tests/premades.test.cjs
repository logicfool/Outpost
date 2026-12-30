const test = require('node:test');
const assert = require('node:assert/strict');
const { premadePartyColors, PREMADE_COLORS } = require('../.test-build/premades.js');

test('premade colors only mark party IDs shared by multiple players', () => {
  const colors = premadePartyColors([
    { partyId: 'alpha' },
    { partyId: 'solo' },
    { partyId: 'alpha' },
    { partyId: 'beta' },
    { partyId: 'beta' },
    {},
  ]);
  assert.equal(colors.get('solo'), undefined);
  assert.equal(colors.get('alpha'), PREMADE_COLORS[0]);
  assert.equal(colors.get('beta'), PREMADE_COLORS[1]);
  assert.equal(colors.size, 2);
});
