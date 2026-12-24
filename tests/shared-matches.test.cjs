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
const { intersectMatches } = load('core/sharedMatches.ts');

const row = (id, startedAt, extra = {}) => ({ id, startedAt, ...extra });

test('intersection returns only games present in both histories', () => {
  const mine = [row('a', 3), row('b', 2), row('c', 1)];
  const theirs = [row('b', 2), row('d', 9), row('a', 3)];
  const shared = intersectMatches(mine, theirs);
  assert.deepEqual(shared.map((m) => m.id).sort(), ['a', 'b']);
});

test('shared games are ordered newest first', () => {
  const mine = [row('a', 1), row('b', 5), row('c', 3)];
  const theirs = [row('a', 1), row('b', 5), row('c', 3)];
  assert.deepEqual(intersectMatches(mine, theirs).map((m) => m.id), ['b', 'c', 'a']);
});

test('my own perspective fields win over theirs', () => {
  const mine = [row('a', 1, { outcome: 'win' })];
  const theirs = [row('a', 1, { outcome: 'loss' })];
  assert.equal(intersectMatches(mine, theirs)[0].outcome, 'win');
});

test('duplicates in their history collapse to one row', () => {
  const mine = [row('a', 1)];
  const theirs = [row('a', 1), row('a', 1)];
  assert.equal(intersectMatches(mine, theirs).length, 1);
});

test('empty inputs produce no rows', () => {
  assert.equal(intersectMatches([], [row('a', 1)]).length, 0);
  assert.equal(intersectMatches([row('a', 1)], []).length, 0);
});
