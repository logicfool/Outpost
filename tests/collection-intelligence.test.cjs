const test = require('node:test');
const assert = require('node:assert/strict');
const {
  observedSkinPrices,
  shopStats,
  skinPrice,
  sortCollectionItems,
} = require('../.test-build/skinPricing.js');
const { normalizeFavoriteIds, itemFavorited } = require('../.test-build/favorites.js');
const { collectionValue } = require('../.test-build/collectionValue.js');
const { CURRENCIES } = require('../.test-build/normalize.js');

const skin = (id, rarity, name = id, weapon = 'Vandal') => ({
  id,
  canonicalId: id,
  kind: 'skin',
  rarity,
  name,
  weapon,
});
const offer = (item, amount) => ({
  id: item.id,
  item,
  prices: [{ currencyId: CURRENCIES.VP, symbol: 'VP', amount }],
});
const rotation = (observedAt, offers) => ({
  id: String(observedAt),
  accountId: 'x',
  observedAt,
  expiresAt: observedAt + 1,
  offers,
});

test('skin pricing prefers exact observed prices and falls back to edition list prices', () => {
  const premium = skin('premium', 'Premium');
  const exclusive = skin('exclusive', 'Exclusive');
  const prices = observedSkinPrices(undefined, [rotation(1, [offer(premium, 1775)])]);
  assert.deepEqual(skinPrice(premium, prices), { vp: 1775, exact: true });
  assert.deepEqual(skinPrice(exclusive, prices), { vp: 2175, exact: false });
  const sorted = sortCollectionItems(
    [skin('select', 'Select', 'A'), exclusive, premium],
    'rarity',
    prices,
  );
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['exclusive', 'premium', 'select'],
  );
  assert.equal(sortCollectionItems([premium, exclusive], 'price', prices)[0].id, 'exclusive');
});

test('shop statistics count distinct rotations and report the latest sighting', () => {
  const item = skin('skin', 'Premium');
  const stats = shopStats(item, [
    rotation(10, [offer(item, 1775)]),
    rotation(30, []),
    rotation(20, [offer(item, 1775)]),
  ]);
  assert.deepEqual(stats, { appearances: 2, lastSeenAt: 20 });
});

test('collection value uses edition list prices when a shop price was never observed', () => {
  const premium = skin('premium', 'Premium');
  const result = collectionValue([premium]);
  assert.equal(result.value, 1775);
  assert.equal(result.priced, 1);
});

test('favorites parse object and array shapes and match skin level ownership', () => {
  const objectIds = normalizeFavoriteIds({
    FavoritedContent: { skin: { ItemID: 'skin-level' }, other: {} },
  });
  assert.ok(objectIds.has('skin-level'));
  const arrayIds = normalizeFavoriteIds({ FavoritedContent: [{ ItemID: 'skin-level' }] });
  assert.ok(arrayIds.has('skin-level'));
  assert.equal(
    itemFavorited({ ...skin('skin', 'Premium'), levels: [{ id: 'skin-level', name: 'Level' }] }, arrayIds),
    true,
  );
});
