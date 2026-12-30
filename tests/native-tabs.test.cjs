const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('iOS 26 uses the native bottom tab view while other platforms retain the custom bar', () => {
  const ios = fs.readFileSync('src/ui/NativeTabs.ios.tsx', 'utf8');
  const fallback = fs.readFileSync('src/ui/NativeTabs.tsx', 'utf8');
  const app = fs.readFileSync('App.tsx', 'utf8');
  const config = fs.readFileSync('app.config.ts', 'utf8');
  assert.match(ios, /from 'react-native-bottom-tabs'/);
  assert.match(ios, /nativeGlassAvailable\(\)/);
  assert.match(ios, /UIManager\.getViewManagerConfig\('RNCTabView'\)/);
  assert.match(ios, /!!NativeTabView/);
  assert.match(ios, /selectionTick\(\)/);
  assert.match(ios, /sfSymbol/);
  assert.match(fallback, /return false/);
  assert.match(app, /!nativeTabs/);
  assert.match(config, /'react-native-bottom-tabs'/);
});

test('Settings shows appearance and platform inline instead of opening action sheets', () => {
  const source = fs.readFileSync('src/ui/screens.tsx', 'utf8').split('export function AccountScreen')[1];
  assert.doesNotMatch(source, /ActionSheetIOS|Alert\.alert/);
  assert.match(source, /<Tabs\s+wrap\s+value=\{theme\}/);
  assert.match(source, /value=\{model\.settings\.gamePlatform \?\? 'pc'\}/);
  assert.match(source, /\{ id: 'playstation', label: 'PlayStation' \}/);
  assert.match(source, /\{ id: 'xbox', label: 'Xbox' \}/);
});

test('native and fallback Profile tabs provide an account switcher shortcut', () => {
  const ios = fs.readFileSync('src/ui/NativeTabs.ios.tsx', 'utf8');
  const app = fs.readFileSync('App.tsx', 'utf8');
  assert.match(ios, /onTabLongPress=\{\(pressed\) => \{\s*if \(interactive && routes\[pressed\]\?\.key === 'matches'\) onProfileLongPress\(\)/);
  assert.match(app, /onProfileLongPress=\{openAccounts\}/);
  assert.match(app, /accessibilityHint=\{nav\.id === 'matches' \? 'Hold to switch accounts\.'/);
});
