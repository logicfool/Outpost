const { test } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('fs');
const path = require('path');

function compile(file) {
  return ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8'), {
    compilerOptions: { module: 'commonjs', target: 'es2020', esModuleInterop: true },
  }).outputText;
}

function loadLiveNotify() {
  const mod = { exports: {} };
  new Function('exports', 'require', 'module', compile('core/liveNotify.ts'))(
    mod.exports,
    require,
    mod,
  );
  return mod.exports;
}

function loadNotifier(platform, liveActivity) {
  const effects = [];
  const react = {
    useEffect: (fn) => effects.push(fn),
    useRef: (current) => ({ current }),
    useState: (value) => [value, () => {}],
  };
  const customRequire = (name) => {
    if (name === 'react') return react;
    if (name === 'react-native') return { Platform: { OS: platform } };
    if (name === 'expo-notifications') return {};
    if (name === 'expo-live-activity') return liveActivity;
    if (name === '../core/liveNotify') return loadLiveNotify();
    return require(name);
  };
  const mod = { exports: {} };
  new Function('exports', 'require', 'module', compile('state/useLiveNotifier.ts'))(
    mod.exports,
    customRequire,
    mod,
  );
  return { ...mod.exports, effects };
}

const game = {
  state: 'in_game',
  matchId: '00000000-0000-4000-8000-000000000001',
  map: 'Ascent',
  observedAt: Date.now(),
};

test('iOS live activity start failures do not consume the notification key', () => {
  let starts = 0;
  const live = {
    startActivity: () => {
      starts += 1;
      if (starts === 1) throw new Error('transient');
      return 'activity-1';
    },
    updateActivity: () => {},
    stopActivity: () => {},
    addActivityUpdatesListener: () => ({ remove: () => {} }),
  };
  const h = loadNotifier('ios', live);
  h.useLiveNotifier(game);
  h.effects[2]();
  assert.equal(starts, 1);
  h.effects[2]();
  assert.equal(starts, 2);
});

test('a dismissed iOS live activity is forgotten and started again', () => {
  let starts = 0,
    listener;
  const live = {
    startActivity: () => {
      starts += 1;
      return `activity-${starts}`;
    },
    updateActivity: () => {},
    stopActivity: () => {},
    addActivityUpdatesListener: (fn) => {
      listener = fn;
      return { remove: () => {} };
    },
  };
  const h = loadNotifier('ios', live);
  h.useLiveNotifier(game);
  h.effects[1]();
  h.effects[2]();
  assert.equal(starts, 1);
  listener({ activityID: 'activity-1', activityState: 'dismissed' });
  h.effects[2]();
  assert.equal(starts, 2);
});
