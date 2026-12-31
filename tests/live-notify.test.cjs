const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('fs');
const path = require('path');

function load(file) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: 'commonjs', target: 'es2020', esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  new Function('exports', 'require', 'module', js)(mod.exports, require, mod);
  return mod.exports;
}
const { liveNotifyView } = load('core/liveNotify.ts');

test('no notification state when idle or without a match', () => {
  assert.equal(liveNotifyView(undefined), undefined);
  assert.equal(liveNotifyView({ state: 'idle', observedAt: 1 }), undefined);
});

test('in-game scores produce a live notification view', () => {
  const view = liveNotifyView(
    {
      state: 'in_game',
      matchId: 'm1',
      progress: { allyScore: 9, enemyScore: 3, observedAt: 1 },
    },
    'Ascent',
  );
  assert.equal(view.title, '9 — 3');
  assert.equal(view.subtitle, 'Ascent');
  assert.ok(view.key.includes('m1'));
});

test('agent select without scores uses the phase label', () => {
  const view = liveNotifyView({ state: 'agent_select', matchId: 'm2' });
  assert.equal(view.title, 'Agent select');
  assert.equal(view.subtitle, 'Waiting for agent locks');
});

test('in-game matches without scores still explain the pending state', () => {
  const view = liveNotifyView({ state: 'in_game', matchId: 'm3' }, 'Bind');
  assert.equal(view.title, 'Bind');
  assert.equal(view.subtitle, 'Waiting for live score');
});

test('the dedupe key changes when the score changes', () => {
  const base = { state: 'in_game', matchId: 'm1' };
  const a = liveNotifyView({ ...base, progress: { allyScore: 1, enemyScore: 0, observedAt: 1 } });
  const b = liveNotifyView({ ...base, progress: { allyScore: 2, enemyScore: 0, observedAt: 1 } });
  assert.notEqual(a.key, b.key);
});

test('the dedupe key is stable for repeated identical samples', () => {
  const game = {
    state: 'in_game',
    matchId: 'm1',
    progress: { allyScore: 4, enemyScore: 4, observedAt: 1 },
  };
  assert.equal(liveNotifyView(game).key, liveNotifyView({ ...game }).key);
});

test('agent imagery and exact countdown metadata are exposed for the Live Activity', () => {
  const end = Date.now() + 45000;
  const view = liveNotifyView({
    state: 'agent_select',
    matchId: 'm4',
    phaseEndAt: end,
    players: [
      {
        subject: 'self',
        self: true,
        teamId: 'Blue',
        name: 'Self',
        tag: 'T',
        agent: 'Sage',
        agentImage: 'https://media.valorant-api.com/agents/sage/displayicon.png',
      },
    ],
  });
  assert.equal(view.agentName, 'Sage');
  assert.equal(view.agentImage, 'https://media.valorant-api.com/agents/sage/displayicon.png');
  assert.equal(view.timerEndAt, end);
  assert.equal(view.timerStartAt, undefined);
});

test('in-game matches expose the elapsed-match clock start', () => {
  const start = Date.now() - 8 * 60000;
  const view = liveNotifyView({
    state: 'in_game',
    matchId: 'm5',
    startedAt: start,
    progress: { allyScore: 6, enemyScore: 4, observedAt: Date.now() },
  });
  assert.equal(view.timerStartAt, start);
  assert.equal(view.timerEndAt, undefined);
});

test('presence-derived dashboard progress feeds the same notification score', () => {
  const view = liveNotifyView(
    { state: 'in_game', matchId: 'm6', map: 'Ascent' },
    undefined,
    { allyScore: 7, enemyScore: 5, roundNumber: 13, observedAt: Date.now() },
  );
  assert.equal(view.title, '7 — 5');
  assert.equal(view.subtitle, 'Ascent · Round 13');
});
