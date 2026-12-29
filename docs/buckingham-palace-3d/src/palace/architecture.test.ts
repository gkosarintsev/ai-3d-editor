import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_PRESETS,
  ITERATIONS,
  LIGHTING_CONFIGS,
  PALACE_DIMS,
  computeEastFrontBays,
  computeMallEndpoint,
  computeVictoriaMemorialPositions,
  computeWingZPositions,
  isLayerEnabled,
} from './architecture';

test('East Front bays total 25 and are mirror-symmetric across X=0', () => {
  const bays = computeEastFrontBays();
  assert.equal(bays.length, 25);

  const sorted = [...bays].sort((a, b) => a.x - b.x);
  for (let i = 0; i < sorted.length; i++) {
    const left = sorted[i];
    const right = sorted[sorted.length - 1 - i];
    assert.ok(
      Math.abs(left.x + right.x) < 1e-6,
      `Expected bay ${i} at x=${left.x} to mirror x=${right.x}`
    );
    assert.ok(
      Math.abs(left.z - right.z) < 1e-6,
      `Expected bay ${i} z=${left.z} to match mirrored z=${right.z}`
    );
  }
});

test('East Front has 3 spaced carriageway arches aligned with main gates', () => {
  const bays = computeEastFrontBays();
  const arches = bays.filter((b) => b.hasCarriageArch).sort((a, b) => a.x - b.x);
  assert.equal(arches.length, 3);
  assert.ok(Math.abs(arches[0].x - PALACE_DIMS.mainGateCenters[0]) < 0.05);
  assert.ok(Math.abs(arches[1].x - PALACE_DIMS.mainGateCenters[1]) < 1e-6);
  assert.ok(Math.abs(arches[2].x - PALACE_DIMS.mainGateCenters[2]) < 0.05);
});

test('Central pavilion has 3 Royal Balcony doors centered at X=0', () => {
  const bays = computeEastFrontBays();
  const balconyDoors = bays.filter((b) => b.hasBalconyDoor);
  assert.equal(balconyDoors.length, 3);
  const meanX = balconyDoors.reduce((acc, b) => acc + b.x, 0) / balconyDoors.length;
  assert.ok(Math.abs(meanX) < 1e-6);
});

test('Asymmetric South Ballroom, King Gallery, and North Conservatory bounds do not collide with Quadrangle', () => {
  assert.ok(PALACE_DIMS.southBallroomXEnd <= -PALACE_DIMS.eastFrontWidth / 2);
  assert.ok(PALACE_DIMS.kingsGalleryXEnd <= PALACE_DIMS.southBallroomXStart + 5);
  assert.ok(PALACE_DIMS.northConservatoryXStart >= PALACE_DIMS.eastFrontWidth / 2);
});

test('Mall endpoint angles North-East (+X, +Z) from Victoria Memorial', () => {
  const end = computeMallEndpoint(200);
  assert.ok(end.x > 60 && end.x < 90);
  assert.ok(end.z > PALACE_DIMS.victoriaMemorialCenterZ + 170);
});

test('Side wing Z positions stay strictly inside wing bounds', () => {
  const zs = computeWingZPositions(-14, -78, 10);
  assert.equal(zs.length, 10);
  for (const z of zs) {
    assert.ok(z < -14 && z > -78);
  }
});

test('Victoria Memorial has 4 symmetric radial plinths around center Z=82', () => {
  const pts = computeVictoriaMemorialPositions();
  assert.equal(pts.length, 4);
  const avgX = pts.reduce((s, p) => s + p.x, 0) / 4;
  const avgZ = pts.reduce((s, p) => s + p.z, 0) / 4;
  assert.ok(Math.abs(avgX) < 1e-6);
  assert.ok(Math.abs(avgZ - PALACE_DIMS.victoriaMemorialCenterZ) < 1e-6);
});

test('Iterations cover 1 through 5 and camera presets include south_ballroom and aerial_plan', () => {
  assert.deepEqual(
    ITERATIONS.map((i) => i.level),
    [1, 2, 3, 4, 5]
  );
  assert.equal(isLayerEnabled(2, 3), false);
  assert.equal(isLayerEnabled(4, 3), true);
  assert.ok(CAMERA_PRESETS.some((p) => p.id === 'south_ballroom'));
  assert.ok(CAMERA_PRESETS.some((p) => p.id === 'aerial_plan'));
  assert.ok(
    LIGHTING_CONFIGS.dusk.windowEmissiveIntensity >
      LIGHTING_CONFIGS.daylight.windowEmissiveIntensity
  );
});
