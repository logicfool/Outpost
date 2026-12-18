const test = require('node:test');
const assert = require('node:assert/strict');
const { collectionValue } = require('../.test-build/collectionValue.js');
const { CURRENCIES } = require('../.test-build/normalize.js');
const { buildCatalog } = require('../.test-build/catalog.js');

const skin = (id) => ({ id, canonicalId: id, kind: 'skin', name: id });
const offer = (item, amount, original) => ({
  id: item.id,
  item,
  prices: [{ currencyId: CURRENCIES.VP, symbol: 'VP', amount }],
  originalPrices: original
    ? [{ currencyId: CURRENCIES.VP, symbol: 'VP', amount: original }]
    : undefined,
});

test('collection value counts each owned skin once and only uses known VP prices', () => {
  const a = skin('a'),
    b = skin('b'),
    c = skin('c');
  const { items, ...result } = collectionValue([a, { ...a, id: 'a-level' }, b, c], {
    daily: [offer(a, 1775), offer(b, 900, 1275)],
    dailyExpiresAt: 1,
    bundles: [],
    nightMarket: null,
    accessories: [],
    fetchedAt: 1,
    clockOffsetMs: 0,
    endpoint: 'v3',
  });
  assert.deepEqual(result, { value: 3050, priced: 2, owned: 3 });
  assert.deepEqual(items.map(({ item, vp }) => [item.id, vp]), [
    ['a', 1775],
    ['b', 1275],
    ['c', undefined],
  ]);
});

test('collection value can learn a higher known price from saved store history', () => {
  const a = skin('a');
  const { items, ...result } = collectionValue([a], undefined, [
    {
      id: 'h',
      accountId: 'x',
      observedAt: 1,
      expiresAt: 2,
      offers: [offer(a, 875), offer(a, 1775)],
    },
  ]);
  assert.deepEqual(result, { value: 1775, priced: 1, owned: 1 });
  assert.deepEqual(items, [{ item: a, vp: 1775 }]);
});

test('collection value maps contract reward levels to their owned skins instead of displaying VP', () => {
  const sources = ['Season', 'Agent', 'Event'];
  const catalog = buildCatalog({
    weapons: {
      data: [{
        defaultSkinUuid: 'default',
        skins: [...sources, 'default'].map((name) => ({
          uuid: name,
          displayName: name,
          levels: [{ uuid: `${name}-level` }],
        })),
      }],
    },
    contracts: {
      data: sources.map((relationType) => ({
        uuid: relationType,
        content: {
          relationType,
          chapters: [{
            levels: [{ reward: { uuid: `${relationType}-level`, type: 'EquippableSkinLevel' } }],
          }],
        },
      })),
    },
  });
  const { items, ...result } = collectionValue([
    skin('Season-level'),
    skin('season'),
    skin('Agent-level'),
    skin('Event-level'),
    skin('default'),
    { ...skin('chroma'), kind: 'chroma', canonicalId: 'season' },
  ], undefined, [{ offers: [offer(skin('Season-level'), 1000)] }], catalog);
  assert.deepEqual(items.map(({ item, vp, source }) => [item.id, vp, source]), [
    ['agent', undefined, 'Agent Gear'],
    ['default', undefined, 'Default'],
    ['event', undefined, 'Event Reward'],
    ['season', undefined, 'Battle Pass'],
  ]);
  assert.deepEqual(result, { value: 0, priced: 0, owned: 4 });
});
