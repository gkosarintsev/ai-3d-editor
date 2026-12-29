import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOOR_LEVELS,
  STAIRCASES,
  computeBuildingShellLayout,
  computePalaceWindowSlots,
} from './buildingLayout';
import { isValidTreeSpot } from './builders/environment';
import {
  PLAYER_HEIGHT,
  SPRINT_SPEED,
  WALK_SPEED,
  buildPedestrianColliders,
  createInitialPedestrianState,
  findSupportingFloorY,
  stepPedestrian,
  teleportPedestrianToFloor,
} from './pedestrian';

const IDLE_INPUT = { forward: 0, strafe: 0, sprint: false, jump: false };
const WALK_FWD = { forward: 1, strafe: 0, sprint: false, jump: false };

function walkSteps(
  start: ReturnType<typeof createInitialPedestrianState>,
  input: typeof WALK_FWD,
  steps: number,
  dt: number,
  colliders: ReturnType<typeof buildPedestrianColliders>
) {
  let state = start;
  for (let i = 0; i < steps; i++) {
    state = stepPedestrian(state, input, dt, colliders);
  }
  return state;
}

test('Sprint speed is exactly 3x walk speed and moves 3x farther over the same duration', () => {
  assert.equal(SPRINT_SPEED, WALK_SPEED * 3);
  const colliders = buildPedestrianColliders();
  const base = createInitialPedestrianState();

  const walked = walkSteps(base, { forward: 1, strafe: 0, sprint: false, jump: false }, 20, 0.05, colliders);
  const sprinted = walkSteps(base, { forward: 1, strafe: 0, sprint: true, jump: false }, 20, 0.05, colliders);

  const walkDist = base.z - walked.z;
  const sprintDist = base.z - sprinted.z;
  assert.ok(
    Math.abs(sprintDist - walkDist * 3) < 0.05,
    `Expected sprint distance (${sprintDist.toFixed(2)}m) to equal 3x walk distance (${(walkDist * 3).toFixed(2)}m)`
  );
});

test('Pedestrian spawns on Forecourt facing Central Arch and can walk straight inside through the East Front into the Quadrangle', () => {
  const colliders = buildPedestrianColliders();
  let state = createInitialPedestrianState();
  assert.equal(state.x, 0);
  assert.equal(state.z, 22);
  assert.equal(state.currentFloorIndex, 0);

  state = walkSteps(state, WALK_FWD, 260, 0.03, colliders);
  assert.ok(
    state.z < -16,
    `Expected pedestrian to walk cleanly through Central Archway into Quadrangle, got z=${state.z.toFixed(2)}`
  );
  assert.ok(Math.abs(state.y - 0.08) < 0.05, `Expected ground floor elevation ~0.08m, got y=${state.y}`);
});

test('East Front side arches (X=±25.3), Screen Wing portals (X=±68), and King Portico (X=0, Z=-65) are open walkways', () => {
  const colliders = buildPedestrianColliders();

  for (const ax of [-25.3, 25.3]) {
    const start = { ...createInitialPedestrianState(), x: ax, z: 6 };
    const after = walkSteps(start, WALK_FWD, 160, 0.03, colliders);
    assert.ok(
      after.z < -16,
      `Expected carriageway arch at x=${ax} to allow passage into Quadrangle, got z=${after.z.toFixed(2)}`
    );
  }

  for (const px of [-68, 68]) {
    const start = { ...createInitialPedestrianState(), x: px, z: 4 };
    const after = walkSteps(start, WALK_FWD, 100, 0.03, colliders);
    assert.ok(
      after.z < -9,
      `Expected Screen Wing portal at x=${px} to be passable, got z=${after.z.toFixed(2)}`
    );
  }

  const porticoStart = { ...createInitialPedestrianState(), x: 0, z: -60 };
  const insideWest = walkSteps(porticoStart, WALK_FWD, 180, 0.03, colliders);
  assert.ok(
    insideWest.z < -80,
    `Expected King's Portico to open into West State Apartments, got z=${insideWest.z.toFixed(2)}`
  );

  const bowStart = { ...createInitialPedestrianState(), x: 0, z: -95 };
  const gardenOut = walkSteps(bowStart, WALK_FWD, 180, 0.03, colliders);
  assert.ok(
    gardenOut.z < -112,
    `Expected Bow Room Garden Archway to lead onto West Terrace, got z=${gardenOut.z.toFixed(2)}`
  );
});

test('Solid exterior wall and interior room partitions block movement while interior doorways allow room-to-room passage', () => {
  const colliders = buildPedestrianColliders();
  // Exterior wall blocks away from archway
  const extStart = { ...createInitialPedestrianState(), x: 7, z: 6 };
  const extAfter = walkSteps(extStart, WALK_FWD, 80, 0.03, colliders);
  assert.ok(extAfter.z >= 3.2);

  // On 2nd floor (Bel-etage), East Wing corridor wall at Z=-8.2 blocks at x=6 (solid partition)
  // while open doorway at x=0 lets player walk freely between Central Balcony Room and Corridor
  const blockedDoorTest = {
    ...createInitialPedestrianState(),
    x: 6,
    y: FLOOR_LEVELS[1].slabTopY,
    z: -4.0,
    currentFloorIndex: 1,
  };
  const blockedRes = walkSteps(blockedDoorTest, WALK_FWD, 60, 0.03, colliders);
  assert.ok(
    blockedRes.z >= -8.0,
    `Expected interior partition at Z=-8.2, x=6 to block passage, got z=${blockedRes.z.toFixed(2)}`
  );

  const openDoorTest = {
    ...createInitialPedestrianState(),
    x: 0,
    y: FLOOR_LEVELS[1].slabTopY,
    z: -4.0,
    currentFloorIndex: 1,
  };
  const openRes = walkSteps(openDoorTest, WALK_FWD, 60, 0.03, colliders);
  assert.ok(
    openRes.z < -10.0,
    `Expected interior doorway at x=0, Z=-8.2 to allow passage into corridor, got z=${openRes.z.toFixed(2)}`
  );
});

test('No interior wall intersects any staircase shaft footprint', () => {
  const layout = computeBuildingShellLayout();
  assert.ok(layout.interiorWalls.length > 40, 'Expected substantial interior room partitions');
  assert.ok(layout.stairSteps.length > 50, 'Expected multi-flight stair steps');

  for (const st of STAIRCASES) {
    for (const w of layout.interiorWalls) {
      const ix = Math.min(st.maxX, w.maxX) - Math.max(st.minX, w.minX);
      const iz = Math.min(st.maxZ, w.maxZ) - Math.max(st.minZ, w.minZ);
      assert.ok(
        ix <= 0.05 || iz <= 0.05,
        `Interior wall ${w.tag} intersects staircase ${st.id}`
      );
    }
  }
});

test('Pedestrian can physically climb the Grand Staircase from Floor 1 through Floor 2, 3, and 4 without teleporting', () => {
  const colliders = buildPedestrianColliders();
  const grandStair = STAIRCASES.find((s) => s.id === 'west_grand_stair')!;
  const midZ = (grandStair.minZ + grandStair.maxZ) / 2;
  const lowZ = (grandStair.minZ + midZ) / 2;
  const upZ = (midZ + grandStair.maxZ) / 2;

  let state = {
    ...createInitialPedestrianState(),
    x: -10.8,
    y: FLOOR_LEVELS[0].slabTopY,
    z: lowZ,
    yaw: Math.PI / 2, // Facing -X (West) up the Lower Arm
    currentFloorIndex: 0,
  };

  for (let floor = 0; floor < 3; floor++) {
    // 1) Climb Lower Arm (-X) to Half-Landing
    state = { ...state, z: lowZ, yaw: Math.PI / 2 };
    state = walkSteps(state, WALK_FWD, 65, 0.04, colliders);
    assert.ok(
      state.x < -19.5 && state.y > FLOOR_LEVELS[floor].slabTopY + 2.0,
      `Floor ${floor + 1}->{floor + 2} half-landing failed: x=${state.x.toFixed(2)}, y=${state.y.toFixed(2)}`
    );

    // 2) Turn North (+Z) across Half-Landing onto Upper Arm
    state = { ...state, yaw: Math.PI }; // Facing +Z
    state = walkSteps(state, WALK_FWD, 20, 0.04, colliders);
    assert.ok(state.z > midZ, `Expected pedestrian to cross to Upper Arm (z>${midZ}), got z=${state.z.toFixed(2)}`);

    // 3) Climb Upper Arm (+X) onto the next floor slab!
    state = { ...state, z: upZ, yaw: -Math.PI / 2 }; // Facing +X
    state = walkSteps(state, WALK_FWD, 70, 0.04, colliders);
    assert.equal(
      state.currentFloorIndex,
      floor + 1,
      `Expected physical climb to reach Floor ${floor + 2}, got floorIdx=${state.currentFloorIndex}, y=${state.y.toFixed(2)}, x=${state.x.toFixed(2)}`
    );
    assert.ok(
      Math.abs(state.y - FLOOR_LEVELS[floor + 1].slabTopY) < 0.08,
      `Expected elevation ${FLOOR_LEVELS[floor + 1].slabTopY}m, got ${state.y.toFixed(2)}m`
    );

    // 4) Walk around landing back to South Lower Arm entrance for next flight
    if (floor < 2) {
      state = { ...state, x: -11.0, yaw: 0 }; // Facing -Z
      state = walkSteps(state, WALK_FWD, 22, 0.04, colliders);
    }
  }
});

test('Multi-story inter-floor slabs exist for all 4 stories, support gravity, and block upward jump', () => {
  const layout = computeBuildingShellLayout();
  const colliders = buildPedestrianColliders();
  assert.equal(FLOOR_LEVELS.length, 4);

  for (const level of FLOOR_LEVELS) {
    const matching = layout.floorSlabs.filter((s) => Math.abs(s.maxY - level.slabTopY) < 0.05);
    assert.ok(
      matching.length >= 4,
      `Expected inter-floor slabs for ${level.label} at y=${level.slabTopY}`
    );
  }

  let state = { ...createInitialPedestrianState(), x: 0, z: -7 };

  for (let idx = 0; idx < FLOOR_LEVELS.length; idx++) {
    state = teleportPedestrianToFloor(state, idx, colliders);
    assert.equal(state.currentFloorIndex, idx);
    assert.ok(Math.abs(state.y - FLOOR_LEVELS[idx].slabTopY) < 0.02);

    state = walkSteps(state, IDLE_INPUT, 20, 0.03, colliders);
    assert.ok(state.grounded);
    assert.ok(Math.abs(state.y - FLOOR_LEVELS[idx].slabTopY) < 0.02);

    const jumped = stepPedestrian(
      state,
      { forward: 0, strafe: 0, sprint: false, jump: true },
      0.03,
      colliders
    );
    const nextSlabBottom =
      idx < FLOOR_LEVELS.length - 1 ? FLOOR_LEVELS[idx + 1].slabTopY - 0.42 : 21.8;
    assert.ok(jumped.y + PLAYER_HEIGHT <= nextSlabBottom + 0.05);
  }
});

test('Every exterior WindowSlot has an unobstructed opening through structural and interior walls', () => {
  const layout = computeBuildingShellLayout();
  const slots = computePalaceWindowSlots();
  assert.ok(slots.length > 300, `Expected >300 palace window slots, got ${slots.length}`);
  assert.equal(layout.windowGlassColliders.length, slots.length);

  for (const slot of slots) {
    // Center point inside the 0.9m structural masonry thickness (-0.45m along outward local +Z)
    const cx = slot.x - Math.sin(slot.rotY) * 0.45;
    const cy = slot.y;
    const cz = slot.z - Math.cos(slot.rotY) * 0.45;

    for (const wall of layout.walls) {
      const insideWall =
        cx > wall.minX + 0.02 &&
        cx < wall.maxX - 0.02 &&
        cy > wall.minY + 0.02 &&
        cy < wall.maxY - 0.02 &&
        cz > wall.minZ + 0.02 &&
        cz < wall.maxZ - 0.02;
      assert.ok(
        !insideWall,
        `Structural wall ${wall.tag} blocks window on ${slot.wallId} at (${cx.toFixed(2)}, ${cy.toFixed(2)}, ${cz.toFixed(2)})`
      );
    }

    // No interior wall partition may slice across a window opening at its inner face (-0.9m)
    const ix = slot.x - Math.sin(slot.rotY) * 0.95;
    const iz = slot.z - Math.cos(slot.rotY) * 0.95;
    for (const iwall of layout.interiorWalls) {
      const intersectsInner =
        ix > iwall.minX + 0.02 &&
        ix < iwall.maxX - 0.02 &&
        cy > iwall.minY + 0.02 &&
        cy < iwall.maxY - 0.02 &&
        iz > iwall.minZ + 0.02 &&
        iz < iwall.maxZ - 0.02;
      assert.ok(
        !intersectsInner,
        `Interior wall ${iwall.tag} bisects window ${slot.wallId} at (${ix.toFixed(2)}, ${cy.toFixed(2)}, ${iz.toFixed(2)})`
      );
    }
  }
});

test('Window glass colliders block walking out through 2nd floor Royal Balcony doors while Bow Garden Arch remains open', () => {
  const colliders = buildPedestrianColliders();
  // Stand inside 2nd floor Royal Balcony room facing +Z (yaw = Math.PI) toward glass at z ~ 3.04
  const balconyStart = {
    ...createInitialPedestrianState(),
    x: 0,
    y: FLOOR_LEVELS[1].slabTopY,
    z: 1.0,
    yaw: Math.PI,
    currentFloorIndex: 1,
  };
  const afterPush = walkSteps(balconyStart, WALK_FWD, 60, 0.03, colliders);
  assert.ok(
    afterPush.z < 2.95,
    `Expected Royal Balcony transparent glass doors to keep pedestrian inside (<2.95m), got z=${afterPush.z.toFixed(2)}`
  );

  // Verify ground floor Bow Room Garden Archway at x=0 remains passable
  const bowStart = { ...createInitialPedestrianState(), x: 0, y: FLOOR_LEVELS[0].slabTopY, z: -101, yaw: 0 };
  const bowOut = walkSteps(bowStart, WALK_FWD, 120, 0.03, colliders);
  assert.ok(bowOut.z < -111, `Expected Bow Archway to remain open, got z=${bowOut.z.toFixed(2)}`);
});

test('Left Service Wing corner is completely enclosed and connects cleanly into King Gallery', () => {
  const colliders = buildPedestrianColliders();

  // Approach the previously short front-left corner of Service Wing from outside (X=-101.5, Z=-7 -> -Z)
  const frontCornerPush = walkSteps(
    { ...createInitialPedestrianState(), x: -101.5, z: -7, yaw: 0 },
    WALK_FWD,
    50,
    0.03,
    colliders
  );
  assert.ok(
    frontCornerPush.z >= -9.95,
    `Expected closed service_east_front at X=-101.5 to block entry, got z=${frontCornerPush.z.toFixed(2)}`
  );

  // Inside Service Wing front-left corner, walking -X hits service_south_wall
  const sideCornerPush = walkSteps(
    { ...createInitialPedestrianState(), x: -101.5, z: -11.5, yaw: Math.PI / 2 },
    WALK_FWD,
    40,
    0.03,
    colliders
  );
  assert.ok(
    sideCornerPush.x >= -103.0,
    `Expected service_south_wall at Z=-11.5 to hold pedestrian inside, got x=${sideCornerPush.x.toFixed(2)}`
  );

  // Doorway at Z=-33 connects Service Wing into King's Gallery
  const toGallery = walkSteps(
    { ...createInitialPedestrianState(), x: -101.0, z: -33.0, yaw: Math.PI / 2 },
    WALK_FWD,
    60,
    0.03,
    colliders
  );
  assert.ok(
    toGallery.x < -107.0,
    `Expected doorway at Z=-33 to enter King's Gallery, got x=${toGallery.x.toFixed(2)}`
  );
});

test('All interior rooms have ground floor slabs (0.08m) with zero lawn or West Terrace intrusion', () => {
  const colliders = buildPedestrianColliders();
  const interiorSpots: Array<[string, number, number]> = [
    ['Service Wing front-left corner', -97, -11.2],
    ['South-West Corner Projection', -42, -101.5],
    ['North-West Corner Projection', 42, -101.5],
    ['Bow Room inner threshold', 0, -100.0],
    ['South Ballroom Bay', -74, -104.0],
    ['King Gallery center', -115, -33.0],
    ['North Conservatory', 64, -91.0],
  ];
  for (const [label, x, z] of interiorSpots) {
    const floorY = findSupportingFloorY(x, z, 0.2, 0.3, colliders.floors);
    assert.ok(
      Math.abs(floorY - 0.08) < 0.02,
      `Expected ${label} (${x}, ${z}) to sit on ground floor slab 0.08m, got ${floorY}m`
    );
  }
});

test('Tree exclusion bounds keep all trees clear of Palace wings, Service Wing, and Gatehouses', () => {
  assert.equal(isValidTreeSpot(-106, -58), false);
  assert.equal(isValidTreeSpot(-108, -10), false);
  assert.equal(isValidTreeSpot(-98, -5), false);
  assert.equal(isValidTreeSpot(-88, -3), false);
  assert.equal(isValidTreeSpot(-95, 6), false);
  assert.equal(isValidTreeSpot(-114, -76), true);
  assert.equal(isValidTreeSpot(-118, -92), true);
});
