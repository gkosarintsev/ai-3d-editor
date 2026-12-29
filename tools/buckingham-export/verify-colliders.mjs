/**
 * Automated checks for scenes/scene-002/colliders.json + viewer/walk-collision.js.
 *
 * Ports the behavioural scenarios from
 * docs/buckingham-palace-3d/src/palace/pedestrian.test.ts (palace architecture)
 * and adds exterior-object scenarios (fence, gates, guards, bollards, lamps,
 * vehicles, Victoria Memorial, Queen's Gardens topiaries, trees, walls, bounds).
 *
 * Run: npm run verify   (from tools/buckingham-export)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../..');
const solverPath = path.join(repoRoot, 'viewer', 'walk-collision.js');
const collidersPath = path.join(repoRoot, 'scenes', 'scene-002', 'colliders.json');

// viewer/ has no package.json, so load the browser ES module through a data: URL in Node.
const solverSrc = fs.readFileSync(solverPath, 'utf8');
const S = await import('data:text/javascript;base64,' + Buffer.from(solverSrc).toString('base64'));
const raw = JSON.parse(fs.readFileSync(collidersPath, 'utf8'));
const col = S.parseWalkColliders(raw);
const { player, floorLevels } = col;
const obstacles = raw.colliders.obstacles;

const IDLE = { forward: 0, strafe: 0, sprint: false, jump: false };
const FWD = { forward: 1, strafe: 0, sprint: false, jump: false };
const JUMP = { forward: 0, strafe: 0, sprint: false, jump: true };

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (err) {
    failures.push({ name, err });
    console.log(`  FAIL ${name}\n       ${err && err.message ? err.message : err}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'assertion failed');
}
function approx(a, b, eps = 0.05) {
  return Math.abs(a - b) <= eps;
}

function spawn(over = {}) {
  return { ...raw.spawn, vy: 0, pitch: 0.02, grounded: true, currentFloorIndex: 0, ...over };
}
function step(state, input, dt) {
  return S.stepWalker(col, state, input, dt);
}
function walk(state, input, steps, dt) {
  let s = state;
  for (let i = 0; i < steps; i++) s = S.stepWalker(col, s, input, dt);
  return s;
}
function fmt(s) {
  return `x=${s.x.toFixed(2)} y=${s.y.toFixed(2)} z=${s.z.toFixed(2)} vy=${(s.vy || 0).toFixed(2)} grounded=${s.grounded}`;
}

/** Approaching an OBB along its local +Z axis: yaw = angle walks along local -Z. */
function startFacingOBB(o, distance) {
  const [cx, cz, , hz, angle] = o;
  const nx = Math.sin(angle);
  const nz = Math.cos(angle);
  return spawn({ x: cx + nx * distance, z: cz + nz * distance, yaw: angle, y: 0.08 });
}
function obbLocal(o, x, z) {
  const dx = x - o[0];
  const dz = z - o[1];
  const c = Math.cos(o[4]);
  const s = Math.sin(o[4]);
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}

console.log(`colliders.json: walls=${raw.colliders.walls.length} floors=${raw.colliders.floors.length} ceilings=${raw.colliders.ceilings.length} obstacles=${obstacles.length}`);

// ---------------------------------------------------------------------------
console.log('\n[1] Data integrity');
test('palace collider counts match the source pedestrian collider set', () => {
  assert(raw.colliders.walls.length === 2213, `walls=${raw.colliders.walls.length}`);
  assert(raw.colliders.floors.length === 470, `floors=${raw.colliders.floors.length}`);
  assert(raw.colliders.ceilings.length === 19, `ceilings=${raw.colliders.ceilings.length}`);
  assert(obstacles.length > 450, `obstacles=${obstacles.length}`);
});
test('box arrays are well-formed [minX,minY,minZ,maxX,maxY,maxZ]', () => {
  for (const [kind, arr] of Object.entries(raw.colliders)) {
    if (kind === 'obstacles') continue;
    for (const b of arr) {
      assert(b.length === 6 && b.every(Number.isFinite), `${kind}: bad box ${b}`);
      assert(b[3] > b[0] && b[4] > b[1] && b[5] > b[2], `${kind}: inverted box ${b}`);
    }
  }
  for (const o of obstacles) {
    assert(o.length === 7 && o.every(Number.isFinite), `bad obstacle ${o}`);
    assert(o[2] > 0 && o[3] > 0 && o[6] > o[5], `degenerate obstacle ${o}`);
  }
});
test('player uses the source pedestrian constants', () => {
  assert(approx(player.radius, 0.42, 1e-9));
  assert(approx(player.height, 1.75, 1e-9));
  assert(approx(player.eyeHeight, 1.65, 1e-9));
  assert(approx(player.walkSpeed, 5.4, 1e-9));
  assert(approx(player.sprintSpeed, 16.2, 1e-9));
  assert(approx(player.stepUpMax, 0.62, 1e-9));
});
test('spawn point is on the forecourt walkway and not inside any collider', () => {
  assert(raw.spawn.x === 0 && raw.spawn.z === 22 && raw.spawn.yaw === 0);
  const nearby = obstacles.filter((o) => Math.hypot(o[0] - raw.spawn.x, o[1] - raw.spawn.z) < 1.2);
  assert(nearby.length === 0, `spawn intersects ${nearby.length} obstacle(s)`);
});

// ---------------------------------------------------------------------------
console.log('\n[2] Palace architecture (ported from pedestrian.test.ts)');
test('sprint speed is 3x walk speed and covers 3x distance', () => {
  assert(approx(player.sprintSpeed, player.walkSpeed * 3, 1e-9));
  const base = spawn();
  const walked = walk(base, { ...FWD, sprint: false }, 20, 0.05);
  const sprinted = walk(base, { ...FWD, sprint: true }, 20, 0.05);
  const walkDist = base.z - walked.z;
  const sprintDist = base.z - sprinted.z;
  assert(Math.abs(sprintDist - walkDist * 3) < 0.05, `walk=${walkDist.toFixed(2)} sprint=${sprintDist.toFixed(2)}`);
});
test('spawn -> Central Arch -> Quadrangle is passable', () => {
  const s = walk(spawn(), FWD, 260, 0.03);
  assert(s.z < -16, `expected z < -16, got ${fmt(s)}`);
  assert(Math.abs(s.y - 0.08) < 0.05, `expected y ~ 0.08, got ${fmt(s)}`);
});
test('East Front side arches at x=±25.3 are passable', () => {
  for (const ax of [-25.3, 25.3]) {
    const s = walk(spawn({ x: ax, z: 6 }), FWD, 160, 0.03);
    assert(s.z < -16, `x=${ax}: expected z < -16, got ${fmt(s)}`);
  }
});
test('Screen Wing portals at x=±68 are passable (sliding around parked cars is allowed)', () => {
  for (const px of [-68, 68]) {
    const s = walk(spawn({ x: px, z: 4 }), FWD, 100, 0.03);
    assert(s.z < -9, `x=${px}: expected z < -9, got ${fmt(s)}`);
  }
});
test("King's Portico (x=0, z=-65) is an open walkway between its columns", () => {
  const s = walk(spawn({ x: 0, z: -60 }), FWD, 180, 0.03);
  assert(s.z < -80, `expected z < -80, got ${fmt(s)}`);
});
test('Bow Room Garden Archway leads onto the West Terrace and garden', () => {
  const s = walk(spawn({ x: 0, z: -95 }), FWD, 180, 0.03);
  assert(s.z < -112, `expected z < -112, got ${fmt(s)}`);
});
test('solid East Front wall at x=7 blocks the player', () => {
  const s = walk(spawn({ x: 7, z: 6 }), FWD, 80, 0.03);
  assert(s.z >= 3.2, `expected z >= 3.2, got ${fmt(s)}`);
});
test('2nd floor partition blocks at x=6 while doorway at x=0 allows passage', () => {
  const y = floorLevels[1].slabTopY;
  const blocked = walk(spawn({ x: 6, y, z: -4, currentFloorIndex: 1 }), FWD, 60, 0.03);
  assert(blocked.z >= -8.0, `partition: expected z >= -8.0, got ${fmt(blocked)}`);
  const open = walk(spawn({ x: 0, y, z: -4, currentFloorIndex: 1 }), FWD, 60, 0.03);
  assert(open.z < -10.0, `doorway: expected z < -10.0, got ${fmt(open)}`);
});
test('Grand Staircase can be climbed physically F1 -> F2 -> F3 -> F4', () => {
  // Matches STAIRCASES.west_grand_stair in buildingLayout.ts
  const st = { minZ: -92.5, maxZ: -84.0 };
  const midZ = (st.minZ + st.maxZ) / 2;
  const lowZ = (st.minZ + midZ) / 2;
  const upZ = (midZ + st.maxZ) / 2;
  let s = spawn({ x: -10.8, y: floorLevels[0].slabTopY, z: lowZ, yaw: Math.PI / 2, currentFloorIndex: 0 });
  for (let floor = 0; floor < 3; floor++) {
    s = walk({ ...s, z: lowZ, yaw: Math.PI / 2 }, FWD, 65, 0.04);
    assert(s.x < -19.5 && s.y > floorLevels[floor].slabTopY + 2.0, `F${floor + 1} lower arm: ${fmt(s)}`);
    s = walk({ ...s, yaw: Math.PI }, FWD, 20, 0.04);
    assert(s.z > midZ, `F${floor + 1} landing: ${fmt(s)}`);
    s = walk({ ...s, z: upZ, yaw: -Math.PI / 2 }, FWD, 70, 0.04);
    assert(s.currentFloorIndex === floor + 1, `F${floor + 2} floor index=${s.currentFloorIndex}, ${fmt(s)}`);
    assert(approx(s.y, floorLevels[floor + 1].slabTopY, 0.08), `F${floor + 2} elevation=${s.y.toFixed(2)}`);
    if (floor < 2) s = walk({ ...s, x: -11.0, yaw: 0 }, FWD, 22, 0.04);
  }
});
test('all 4 floors support gravity and ceilings cap upward jumps', () => {
  for (let idx = 0; idx < floorLevels.length; idx++) {
    const y = floorLevels[idx].slabTopY;
    let s = spawn({ x: 0, z: -7, y, currentFloorIndex: idx });
    s = walk(s, IDLE, 20, 0.03);
    assert(s.grounded, `floor ${idx} not grounded`);
    assert(approx(s.y, y, 0.02), `floor ${idx} idle y=${s.y}`);
    const jumped = step(s, JUMP, 0.03);
    const nextSlabBottom = idx < floorLevels.length - 1 ? floorLevels[idx + 1].slabTopY - 0.42 : 21.8;
    assert(jumped.y + player.height <= nextSlabBottom + 0.05, `floor ${idx} jump clipped ceiling: y=${jumped.y}`);
  }
});
test('2nd floor Royal Balcony glass blocks while ground floor Bow Arch stays open', () => {
  const y2 = floorLevels[1].slabTopY;
  const balcony = walk(spawn({ x: 0, y: y2, z: 1.0, yaw: Math.PI, currentFloorIndex: 1 }), FWD, 60, 0.03);
  assert(balcony.z < 2.95, `glass: expected z < 2.95, got ${fmt(balcony)}`);
  const bow = walk(spawn({ x: 0, y: floorLevels[0].slabTopY, z: -101, yaw: 0 }), FWD, 120, 0.03);
  assert(bow.z < -111, `bow arch: expected z < -111, got ${fmt(bow)}`);
});
test("left Service Wing corner is enclosed and doorway at Z=-33 enters King's Gallery", () => {
  const front = walk(spawn({ x: -101.5, z: -7, yaw: 0 }), FWD, 50, 0.03);
  assert(front.z >= -9.95, `front wall: ${fmt(front)}`);
  const side = walk(spawn({ x: -101.5, z: -11.5, yaw: Math.PI / 2 }), FWD, 40, 0.03);
  assert(side.x >= -103.0, `side wall: ${fmt(side)}`);
  const gallery = walk(spawn({ x: -101.0, z: -33.0, yaw: Math.PI / 2 }), FWD, 60, 0.03);
  assert(gallery.x < -107.0, `gallery doorway: ${fmt(gallery)}`);
});
test('interior rooms have ground floor slabs at y=0.08', () => {
  const spots = [
    ['Service Wing front-left corner', -97, -11.2],
    ['South-West Corner Projection', -42, -101.5],
    ['North-West Corner Projection', 42, -101.5],
    ['Bow Room inner threshold', 0, -100.0],
    ['South Ballroom Bay', -74, -104.0],
    ['King Gallery center', -115, -33.0],
    ['North Conservatory', 64, -91.0],
  ];
  for (const [label, x, z] of spots) {
    const floorY = S.findSupportingFloorY(x, z, 0.2, 0.3, col.supports, player.stepUpMax, col.baseY);
    assert(approx(floorY, 0.08, 0.02), `${label} (${x},${z}) floorY=${floorY}`);
  }
});

// ---------------------------------------------------------------------------
console.log('\n[3] Exterior objects (forecourt, gardens, memorial)');
test('forecourt fence blocks from inside and outside (x=-40)', () => {
  const inside = walk(spawn({ x: -40, z: 40, yaw: Math.PI }), FWD, 80, 0.03);
  assert(inside.z <= 43.1 && inside.z >= 42.9, `inside: expected stop at z~43.08, got ${fmt(inside)}`);
  const outside = walk(spawn({ x: -40, z: 48, yaw: 0 }), FWD, 80, 0.03);
  assert(outside.z >= 44.9 && outside.z <= 45.1, `outside: expected stop at z~44.92, got ${fmt(outside)}`);
});
test('side return fence (x=82) and side gate crossbar block', () => {
  const side = walk(spawn({ x: 78, z: 15, yaw: -Math.PI / 2 }), FWD, 80, 0.03);
  assert(side.x <= 81.25 && side.x >= 81.0, `side return: expected stop at x~81.20, got ${fmt(side)}`);
  // Cross bar of the closed side gate around (-69, 36), rotY = -2.12.
  const a = -2.12, cx = -69, cz = 36;
  const lx = Math.cos(a), lz = -Math.sin(a); // local +X in world
  const start = spawn({ x: cx + lx * 2.5, z: cz + lz * 2.5, yaw: Math.atan2(lx, lz) });
  const s = walk(start, FWD, 80, 0.03);
  const rel = (s.x - cx) * lx + (s.z - cz) * lz; // local X coordinate
  assert(rel > 0.3 && rel < 0.7, `side gate crossbar: localX=${rel.toFixed(2)}, ${fmt(s)}`);
});
test('the three main gateways (x=0, ±25.3) are passable from outside the fence', () => {
  for (const gx of [-25.3, 0, 25.3]) {
    const s = walk(spawn({ x: gx, z: 50, yaw: 0 }), FWD, 100, 0.03);
    assert(s.z < 39, `gateway x=${gx}: expected to pass gate line z=44, got ${fmt(s)}`);
  }
});
test('open gate leaves are solid (perpendicular approach to left leaf)', () => {
  const leaf = obstacles.find((o) => approx(o[0], -28.577, 0.03) && approx(o[1], 42.306, 0.03) && o[6] > 4);
  assert(leaf, 'left gate leaf collider not found');
  const start = startFacingOBB(leaf, 2.0);
  const s = walk(start, FWD, 50, 0.03);
  const local = obbLocal(leaf, s.x, s.z);
  const minLz = leaf[3] + player.radius - 0.05;
  assert(local.lz >= minLz, `leaf penetrated: localZ=${local.lz.toFixed(2)} (min ${minLz.toFixed(2)}), ${fmt(s)}`);
});
test('sentry box / foot guard fixture blocks (+Z from forecourt)', () => {
  const s = walk(spawn({ x: -16.4, z: 39, yaw: Math.PI }), FWD, 80, 0.03);
  assert(s.z <= 40.7 && s.z >= 40.4, `expected stop at sentry box z~40.59, got ${fmt(s)}`);
});
test('parade guard blocks movement', () => {
  const g = obstacles.find((o) => o[6] < 1.7 && o[6] > 1.4 && Math.abs(o[0] - 25.1) < 0.05 && Math.abs(o[1] - 27) < 0.05);
  assert(g, 'parade guard collider near (25.1, 27) not found');
  const s = walk(spawn({ x: g[0], z: g[1] + 3, yaw: 0 }), FWD, 80, 0.03);
  assert(s.z >= g[1] + 0.3, `guard crossed: ${fmt(s)}`);
});
test('bollard and lamp post block movement', () => {
  const bollard = walk(spawn({ x: 3.6, z: 17, yaw: 0 }), FWD, 80, 0.03);
  assert(bollard.z >= 14.9 && bollard.z <= 15.1, `bollard: expected stop at z~15.01, got ${fmt(bollard)}`);
  const lamp = walk(spawn({ x: 16, z: 16, yaw: 0 }), FWD, 100, 0.03);
  assert(lamp.z >= 12.6 && lamp.z <= 12.9, `lamp: expected stop at z~12.72, got ${fmt(lamp)}`);
});
test('parked royal car, bus, gatehouse and perimeter wall block movement', () => {
  const car = walk(spawn({ x: -60, z: 11, yaw: 0 }), FWD, 100, 0.03);
  assert(car.z >= 7.7 && car.z <= 7.95, `parked car: expected stop at z~7.82, got ${fmt(car)}`);
  const gatehouse = walk(spawn({ x: -96, z: 24, yaw: 0 }), FWD, 120, 0.03);
  assert(gatehouse.z > 11.0, `gatehouse crossed: ${fmt(gatehouse)}`);
  // North perimeter wall: center (92,-145), rotY=-0.06; approach from its local -X side.
  const wall = obstacles.find((o) => o[3] > 20 && o[6] === 2.2 && o[0] > 0);
  assert(wall, 'north perimeter wall not found');
  const a = wall[4];
  const lx = Math.cos(a), lz = -Math.sin(a);
  const start = spawn({ x: wall[0] - lx * 3, z: wall[1] - lz * 3, yaw: Math.atan2(-lx, -lz) });
  const s = walk(start, FWD, 80, 0.03);
  const rel = (s.x - wall[0]) * lx + (s.z - wall[1]) * lz;
  assert(rel <= -(wall[2] + player.radius - 0.05), `perimeter wall penetrated: localX=${rel.toFixed(2)}`);
  // Bus and market cars use the same generated obstacle boxes.
  const bus = obstacles.find((o) => approx(o[0], -34, 0.2) && approx(o[1], 68, 0.2) && o[3] > 4.5 && o[6] > 4 && o[5] < 0.2);
  assert(bus, 'bus obstacle not found');
  const busStart = startFacingOBB(bus, bus[3] + 2.5);
  const busEnd = walk(busStart, FWD, 80, 0.03);
  assert(obbLocal(bus, busEnd.x, busEnd.z).lz >= bus[3] + player.radius - 0.05, `bus penetrated: ${fmt(busEnd)}`);
});
test('Victoria Memorial steps are climbable but the water pool / plinth core is solid', () => {
  const s = walk(spawn({ x: 0, z: 110, yaw: 0 }), FWD, 200, 0.03);
  assert(s.y >= 1.1 && s.y <= 1.6, `expected to stand on a memorial step (y~1.5), got ${fmt(s)}`);
  const r = Math.hypot(s.x, s.z - 82);
  assert(r >= 12.0, `player entered the memorial core: r=${r.toFixed(2)}, ${fmt(s)}`);
});
test('free-standing palace column blocks while the portico center stays open', () => {
  const col = walk(spawn({ x: 1.5, z: -61, yaw: 0 }), FWD, 80, 0.03);
  assert(col.z >= -64.0 && col.z <= -63.6, `column: expected stop at z~-63.83, got ${fmt(col)}`);
});
test('Queen Gardens topiary shrub blocks movement (approach along OBB axis)', () => {
  const top = obstacles.find((o) => approx(o[2], 0.95, 0.02) && approx(o[3], 0.904, 0.02) && o[6] > 1.4);
  assert(top, 'topiary collider not found');
  const start = startFacingOBB(top, top[3] + 2.5);
  const s = walk(start, FWD, 80, 0.03);
  const local = obbLocal(top, s.x, s.z);
  assert(local.lz >= top[3] + player.radius - 0.05, `topiary penetrated: localZ=${local.lz.toFixed(2)}, ${fmt(s)}`);
});
test('tree trunk blocks movement (approach along OBB axis)', () => {
  const tree = obstacles.find((o) => approx(o[0], 9.73, 0.03) && approx(o[1], 184.84, 0.03) && o[6] > 4);
  assert(tree, 'tree trunk collider not found');
  const start = startFacingOBB(tree, tree[3] + 2.5);
  const s = walk(start, FWD, 80, 0.03);
  const local = obbLocal(tree, s.x, s.z);
  assert(local.lz >= tree[3] + player.radius - 0.05, `tree trunk penetrated: localZ=${local.lz.toFixed(2)}, ${fmt(s)}`);
});

// ---------------------------------------------------------------------------
console.log('\n[4] Vertical physics & bounds');
test('gravity drops the player onto the forecourt slab and jump lands back', () => {
  const dropped = walk(spawn({ x: 0, z: 22, y: 10, grounded: false }), IDLE, 120, 0.03);
  assert(dropped.grounded && approx(dropped.y, 0.08, 0.02), `drop: ${fmt(dropped)}`);
  const jumped = step(spawn({ x: 0, z: 22 }), JUMP, 0.03);
  assert(jumped.y > 0.2 && !jumped.grounded, `jump should rise: ${fmt(jumped)}`);
  const landed = walk(jumped, IDLE, 60, 0.03);
  assert(landed.grounded && approx(landed.y, 0.08, 0.02), `landing: ${fmt(landed)}`);
});
test('player is clamped to the playable bounds', () => {
  const s = walk(spawn({ x: 219.5, z: 22, yaw: -Math.PI / 2 }), FWD, 100, 0.03);
  assert(s.x === 220, `expected x=220, got ${fmt(s)}`);
});

// ---------------------------------------------------------------------------
console.log(`\nSummary: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
