const test = require('node:test'),
  assert = require('node:assert/strict');
const { harness, React, Renderer, act } = require('./loading-harness.cjs');
const { demoMatch } = require('../.test-build/demo.js');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fixture() {
  const base = demoMatch('round-replay-fixture');
  return {
    ...base,
    analysis: {
      ...base.analysis,
      rounds: base.analysis.rounds.map((round, index) =>
        index
          ? round
          : {
              ...round,
              events: round.events.map((event, eventIndex) => ({
                ...event,
                atMs: eventIndex * 100,
              })),
            },
      ),
    },
  };
}

test('round replay advances through events and pauses without losing position', async (t) => {
  const { RoundPanel } = harness().load('src/ui/RoundPanel.tsx');
  const detail = fixture();
  let tree;
  await act(async () => {
    tree = Renderer.create(
      React.createElement(RoundPanel, {
        detail,
        initialRound: 1,
        ownId: detail.players.find((p) => p.self)?.subject,
        onBack() {},
        onNavigate() {},
      }),
    );
  });
  t.after(() => act(() => tree.unmount()));
  const timeline = () => tree.root.findByProps({ accessibilityLabel: 'Round event timeline' });
  const toggle = () => tree.root.findByProps({ testID: 'round-playback-toggle' });
  assert.equal(timeline().props.accessibilityValue.now, 1);
  assert.equal(toggle().props.accessibilityLabel, 'Play round replay');
  assert.equal(toggle().props.style.minWidth, 44);
  assert.equal(toggle().props.style.minHeight, 44);
  assert.equal(toggle().props.style.borderRadius, 10);

  await act(async () => toggle().props.onPress());
  assert.equal(toggle().props.accessibilityLabel, 'Pause round replay');
  for (let attempt = 0; attempt < 20 && timeline().props.accessibilityValue.now === 1; attempt++)
    await act(async () => sleep(50));
  assert.ok(timeline().props.accessibilityValue.now > 1);

  await act(async () => toggle().props.onPress());
  const paused = timeline().props.accessibilityValue.now;
  await act(async () => sleep(230));
  assert.equal(timeline().props.accessibilityValue.now, paused);
  assert.equal(toggle().props.accessibilityLabel, 'Play round replay');
});
