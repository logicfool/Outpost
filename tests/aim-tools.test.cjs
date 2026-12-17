const test = require('node:test');
const assert = require('node:assert/strict');
const {
  centimetersPer360,
  sensitivityForCentimeters360,
  valorantSensitivityFromCs2,
} = require('../.test-build/aimTools.js');
const { defaultCrosshair, scaleCrosshairResolution } = require('../.test-build/crosshair.js');

test('cm/360 conversion round-trips VALORANT sensitivity at a given DPI', () => {
  const cm = centimetersPer360(0.25, 800);
  assert.equal(cm, 65.31);
  assert.equal(sensitivityForCentimeters360(65.31428571428572, 800), 0.25);
});

test('CS2 sensitivity conversion uses the documented yaw ratio', () => {
  assert.equal(valorantSensitivityFromCs2(1), 0.314286);
});

test('crosshair resolution conversion scales dimensions by height and clamps to game ranges', () => {
  const p = defaultCrosshair('Scaled');
  p.primary.innerLines.lineLength = 4;
  p.primary.innerLines.lineLengthVertical = 4;
  p.primary.innerLines.lineThickness = 1;
  p.primary.innerLines.lineOffset = 2;
  const converted = scaleCrosshairResolution(
    p,
    { width: 1920, height: 1080 },
    { width: 3840, height: 2160 },
  );
  assert.equal(converted.factor, 2);
  assert.equal(converted.profile.primary.innerLines.lineLength, 8);
  assert.equal(converted.profile.primary.innerLines.lineLengthVertical, 8);
  assert.equal(converted.profile.primary.innerLines.lineThickness, 2);
  assert.equal(converted.profile.primary.innerLines.lineOffset, 4);
  assert.ok(converted.changed.includes('primary inner lineLength'));
  assert.equal(converted.warning, undefined);
});

test('crosshair resolution conversion warns when aspect ratios differ', () => {
  const converted = scaleCrosshairResolution(
    defaultCrosshair(),
    { width: 1920, height: 1080 },
    { width: 2560, height: 1080 },
  );
  assert.match(converted.warning, /Aspect ratios differ/);
});
