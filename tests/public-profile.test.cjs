const test = require('node:test'),
  assert = require('node:assert/strict');
const {
  buildPublicProfile,
  DEFAULT_PUBLIC_PROFILE_PRIVACY,
  inferPublicProfilePrivacy,
} = require('../.test-build/publicProfile.js');
const { backup } = require('./archive-fixture.cjs');
const { makeDemo } = require('../.test-build/demo.js');

test('public profile includes identity and only enabled stat fields', () => {
  const demo = makeDemo().snapshot;
  const built = buildPublicProfile(
    {
      account: { gameName: 'Player', tagLine: 'TAG', region: 'na' },
      rank: demo.rank.status === 'ready' ? demo.rank.data : undefined,
      level: demo.xp.status === 'ready' ? demo.xp.data.level : undefined,
      matches:
        demo.matches.status === 'ready'
          ? demo.matches.data.map((match, index) => ({
              ...match,
              preview: { ...(match.preview ?? {}), result: index < 2 ? 'WIN' : 'LOSS' },
            }))
          : [],
      loadout: demo.loadout.status === 'ready' ? demo.loadout.data : undefined,
      collectionItems: demo.collection.status === 'ready' ? demo.collection.data : undefined,
      store: demo.store.status === 'ready' ? demo.store.data : undefined,
    },
    { ...DEFAULT_PUBLIC_PROFILE_PRIVACY, matches: true, collection: true, premier: true },
  );
  assert.equal(built.format, 'outpost-public-profile');
  assert.equal(built.identity.gameName, 'Player');
  assert.ok(built.rank.name);
  assert.ok(built.stats.winRate);
  assert.ok(built.stats.matches);
  assert.ok(built.stats.collection);
  assert.equal(built.matches.length, 5);
  assert.ok(built.collection.equipped.length > 0);
  assert.ok(built.collection.owned.length > 0);
  const inferred = inferPublicProfilePrivacy(built);
  assert.equal(inferred.rank, true);
  assert.equal(inferred.matches, true);
  assert.equal(inferred.collection, true);
  assert.equal(inferred.premier, false);
});
test('public profile privacy toggles omit rank, level, peak, season, and collection data', () => {
  const demo = makeDemo().snapshot;
  const built = buildPublicProfile(
    {
      account: { gameName: 'Player', tagLine: 'TAG', region: 'na' },
      rank: demo.rank.status === 'ready' ? demo.rank.data : undefined,
      level: 99,
      matches: [],
      loadout: demo.loadout.status === 'ready' ? demo.loadout.data : undefined,
    },
    { rank: false, season: false, peak: false, level: false, matches: false, collection: false, premier: false },
  );
  assert.equal(built.rank, undefined);
  assert.deepEqual(built.stats, {});
  assert.equal(JSON.stringify(built).includes('Diamond'), false);
});
