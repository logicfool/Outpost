const test = require('node:test'),
  assert = require('node:assert/strict');
const { buildHomeWidgetPayload } = require('../.test-build/homeWidgets.js');
const account = (id, name) => ({
  puuid: id,
  gameName: name,
  tagLine: 'TAG',
  region: 'na',
  shard: 'na',
  accessToken: 'x',
  expiresAt: 1,
});
const snapshot = {
  store: {
    status: 'ready',
    fetchedAt: 1,
    data: {
      dailyExpiresAt: 123456,
      daily: [1, 2, 3, 4, 5].map((n) => ({
        id: `offer${n}`,
        item: { id: `skin${n}`, name: `Skin ${n}`, image: `https://img/${n}.png` },
        prices: [{ amount: n * 100, symbol: 'VP' }],
      })),
    },
  },
  rank: {
    status: 'ready',
    fetchedAt: 1,
    data: {
      name: 'Gold 2',
      rr: 64,
      wins: 18,
      games: 31,
      image: 'https://img/rank.png',
    },
  },
};

test('home widget payload uses account slots, first four offers, prices, record and local artwork', () => {
  const accounts = [account('a', 'First'), account('b', 'Second')];
  const payload = buildHomeWidgetPayload(
    accounts,
    { a: snapshot, b: null },
    'b',
    {
      'https://img/1.png': 'file:///widgets/1.png',
      'https://img/rank.png': 'file:///widgets/rank.png',
    },
  );
  assert.equal(payload.activeSlot, 'account2');
  assert.equal(payload.accounts[0].slot, 'account1');
  assert.equal(payload.accounts[0].offers.length, 4);
  assert.equal(payload.accounts[0].offers[0].price, '100 VP');
  assert.equal(payload.accounts[0].offers[0].image, 'file:///widgets/1.png');
  assert.equal(payload.accounts[0].storeExpiresAt, 123456);
  assert.equal(payload.accounts[0].rankName, 'Gold 2');
  assert.equal(payload.accounts[0].rr, 64);
  assert.equal(payload.accounts[0].record, '18W 13L');
  assert.equal(payload.accounts[0].rankImage, 'file:///widgets/rank.png');
  assert.equal(payload.accounts[1].rankName, 'Rank unavailable');
  assert.deepEqual(payload.accounts[1].offers, []);
});

test('home widget payload caps widget account slots at ten', () => {
  const accounts = Array.from({ length: 12 }, (_, index) => account(`id${index}`, `A${index}`));
  const payload = buildHomeWidgetPayload(accounts, {}, 'id9');
  assert.equal(payload.accounts.length, 10);
  assert.equal(payload.accounts.at(-1).slot, 'account10');
  assert.equal(payload.activeSlot, 'account10');
});

test('home widget account slots follow account addition order rather than input order', () => {
  const firstAdded = { ...account('z-first-added', 'First added'), addedAt: 10 };
  const secondAdded = { ...account('a-second-added', 'Second added'), addedAt: 20 };
  const payload = buildHomeWidgetPayload([secondAdded, firstAdded], { 'z-first-added': snapshot }, 'z-first-added');
  assert.equal(payload.accounts[0].accountId, 'z-first-added');
  assert.equal(payload.accounts[1].accountId, 'a-second-added');
  assert.equal(payload.activeSlot, 'account1');
});
