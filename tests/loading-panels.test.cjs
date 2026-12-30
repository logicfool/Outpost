const test = require('node:test'),
  assert = require('node:assert/strict');
const { harness, deferred, settle, React, Renderer, act } = require('./loading-harness.cjs');
const { ID } = require('./helpers.cjs');
const button = (tree, label) =>
  tree.root.findAllByType('Pressable').find((n) => n.props.accessibilityLabel === label);
test('cancelling a slow preset read preserves the independently loading preset directory', async (t) => {
  const h = harness(),
    { PresetsPanel } = h.load('src/ui/PresetsPanel.tsx'),
    directory = deferred(),
    editor = deferred();
  let tree,
    reads = 0,
    backs = 0;
  const model = {
    active: { puuid: ID },
    catalog: { items: {} },
    listPresets: () => directory.promise,
    editLoadout: () => {
      reads++;
      return editor.promise;
    },
  };
  await act(() => {
    tree = Renderer.create(React.createElement(PresetsPanel, { model, onBack: () => backs++ }));
  });
  t.after(async () => act(() => tree.unmount()));
  await act(() => button(tree, 'Create loadout').props.onPress());
  assert.equal(reads, 1);
  assert.ok(button(tree, 'Cancel preset editing'));
  await act(() => button(tree, 'Cancel preset editing').props.onPress());
  await act(() => directory.resolve([{ id: 'p', name: 'Existing', weapons: [] }]));
  assert.ok(button(tree, 'Edit Existing'));
  await act(() => editor.resolve({ current: [], ownedLevels: [], ownedChromas: [] }));
  assert.equal(tree.root.findAllByType('TextInput').length, 0);
  assert.ok(button(tree, 'Back from loadouts'));
  await act(() => button(tree, 'Back from loadouts').props.onPress());
  assert.equal(backs, 1);
});
test('live cosmetics first load is a skeleton and a failed refresh preserves known weapons', async (t) => {
  const h = harness({
      overrides: {
        './MatchVisuals': { AgentPortrait: 'Agent' },
        '../state/useLivePolling': {
          useLivePolling: () => ({ busy: false, refreshing: false, refresh() {} }),
        },
      },
    }),
    { LiveEquipmentPanel } = h.load('src/ui/LiveEquipmentPanel.tsx');
  const first = deferred(),
    next = deferred();
  let tree,
    calls = 0;
  const model = {
    active: { puuid: ID },
    catalog: { items: {} },
    chat: { status: 'ready', friends: [] },
    playerRank: async () => {
      throw Error('not returned');
    },
    cachedPlayerProfile: async () => null,
    playerMatches: async () => [],
    matchDetail: async () => {
      throw Error('not returned');
    },
    snapshot: {
      liveGame: {
        status: 'ready',
        data: {
          state: 'in_game',
          matchId: 'm',
          players: [{ subject: ID, name: 'You', self: true, teamId: 'Blue' }],
        },
      },
    },
    liveEquipment: () => (++calls === 1 ? first.promise : next.promise),
  };
  await act(() => {
    tree = Renderer.create(
      React.createElement(LiveEquipmentPanel, {
        model,
        matchId: 'm',
        view: { accountId: ID, matchId: 'm', ranks: {}, rankFlights: new Map() },
        onNavigate() {},
        onBack() {},
      }),
    );
  });
  t.after(async () => act(() => tree.unmount()));
  assert.ok(tree.root.findAllByProps({ accessibilityRole: 'progressbar' }).length);
  await act(() =>
    first.resolve({
      status: 'ready',
      fetchedAt: 1,
      data: {
        matchId: 'm',
        observedAt: 1,
        players: [{ subject: ID, weapons: [{ weaponId: 'w', weapon: 'Vandal' }] }],
      },
    }),
  );
  assert.equal(tree.root.findByType('List').props.data.length, 1);
  await act(() => tree.root.findByType('List').props.refreshControl.props.onRefresh());
  await act(() => next.resolve({ status: 'error', code: 'NETWORK', message: 'Offline' }));
  assert.equal(tree.root.findByType('List').props.data[0].weapon, 'Vandal');
  assert.equal(calls, 2);
});
test('party screen skips automatic loading only when presence proves Valorant is closed', async (t) => {
  let calls = 0;
  const runtime = {
      getRuntime: async () => ({
        party: async () => {
          calls++;
          return { status: 'error', code: 'PARTY_ABSENT', message: 'No party is open.' };
        },
        partyCommand: async () => {
          throw new Error('fixture party command unavailable');
        },
      }),
    },
    h = harness({ overrides: { '../platform/runtime': runtime } }),
    { PartyPanel } = h.load('src/ui/PartyPanel.tsx');
  const model = (selfPresence) => ({
    active: { puuid: ID },
    catalog: { items: {}, bundles: {}, maps: {}, tiers: {}, contracts: {} },
    chat: { status: 'ready', friends: [], unread: {}, messages: {}, selfPresence },
  });
  const render = async (selfPresence) => {
    let tree;
    await act(async () => {
      tree = Renderer.create(
        React.createElement(PartyPanel, {
          model: model(selfPresence),
          onBack() {},
          onNavigate() {},
        }),
      );
      await settle();
      await settle();
    });
    return tree;
  };
  const labels = (tree) =>
    tree.root
      .findAllByType('Text')
      .map((node) => node.children.join(''))
      .filter(Boolean);

  const offline = await render({ subject: ID, presence: 'online', presenceSource: 'riot' });
  t.after(async () => act(() => offline.unmount()));
  assert.equal(calls, 0);
  assert.ok(labels(offline).includes('VALORANT is not running'));
  assert.equal(offline.root.findAllByProps({ testID: 'party-loading' }).length, 0);

  const online = await render({
    subject: ID,
    presence: 'online',
    presenceSource: 'valorant',
    game: 'VALORANT',
  });
  t.after(async () => act(() => online.unmount()));
  assert.equal(calls, 1);
  assert.ok(labels(online).includes('No party is open'));
});
