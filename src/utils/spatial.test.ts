import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GLOBE_RADIUS,
  clampCameraZoom,
  detectActivePreset,
  getCameraPresetZ,
  getSpatialThemePalette,
  parseLocationTitle,
  stepGlobeKinematics,
  createDeterministicDemoPortraitDataUrl,
} from './spatial';
import { generateFibonacciSphere } from './math';

test('generateFibonacciSphere distributes exact sample count at requested radius', () => {
  const pts = generateFibonacciSphere(48, GLOBE_RADIUS);
  assert.equal(pts.length, 48);
  for (const pt of pts) {
    const r = Math.hypot(pt.x, pt.y, pt.z);
    assert.ok(Math.abs(r - GLOBE_RADIUS) < 1e-6);
  }
});

test('clampCameraZoom constrains zoom inside and outside the sphere', () => {
  assert.equal(clampCameraZoom(-100, false), -GLOBE_RADIUS * 0.72);
  assert.equal(clampCameraZoom(100, false), 28);
  assert.equal(clampCameraZoom(100, true), 34);
  assert.equal(clampCameraZoom(15, false), 15);
  assert.equal(clampCameraZoom(Number.NaN, false), getCameraPresetZ('orbit', false));
});

test('detectActivePreset maps zoom depth to inside, inspect, or orbit', () => {
  assert.equal(detectActivePreset(-2.4, false), 'inside');
  assert.equal(detectActivePreset(11.8, false), 'inspect');
  assert.equal(detectActivePreset(19.8, false), 'orbit');
});

test('parseLocationTitle strips markdown heading hash and trims whitespace', () => {
  assert.equal(parseLocationTitle('\n  # Eiffel Tower, Paris 🇫🇷\nDetails here'), 'Eiffel Tower, Paris 🇫🇷');
  assert.equal(parseLocationTitle('Mount Fuji, Japan'), 'Mount Fuji, Japan');
  assert.equal(parseLocationTitle('   '), '');
});

test('getSpatialThemePalette returns distinct dark blue and light palettes', () => {
  const dark = getSpatialThemePalette('dark');
  const light = getSpatialThemePalette('light');
  assert.equal(dark.id, 'dark');
  assert.equal(dark.sceneBackground, '#040B1A');
  assert.equal(light.id, 'light');
  assert.notEqual(dark.cardTextColor, light.cardTextColor);
});

test('stepGlobeKinematics clamps pitch, damps momentum, and applies auto-orbit when idle', () => {
  const clamped = stepGlobeKinematics(
    { rotationX: 10, rotationY: 0, velocityX: 0, velocityY: 0 },
    { isDragging: false, autoOrbit: false, idleElapsedMs: 5000, dtSeconds: 1 / 60 }
  );
  assert.ok(clamped.rotationX <= Math.PI / 2.5 + 1e-9);

  const idleOrbit = stepGlobeKinematics(
    { rotationX: 0, rotationY: 0, velocityX: 0, velocityY: 0 },
    { isDragging: false, autoOrbit: true, idleElapsedMs: 3000, dtSeconds: 1 / 60 }
  );
  assert.ok(idleOrbit.velocityY > 0);

  const pausedOrbit = stepGlobeKinematics(
    { rotationX: 0, rotationY: 0, velocityX: 0, velocityY: 0 },
    { isDragging: false, autoOrbit: false, idleElapsedMs: 3000, dtSeconds: 1 / 60 }
  );
  assert.equal(pausedOrbit.velocityY, 0);
});

test('createDeterministicDemoPortraitDataUrl returns a valid inline SVG data URL', () => {
  const url = createDeterministicDemoPortraitDataUrl();
  assert.ok(url.startsWith('data:image/svg+xml;utf8,'));
});
