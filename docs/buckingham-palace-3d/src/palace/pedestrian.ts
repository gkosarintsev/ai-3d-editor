import { PALACE_DIMS } from './architecture';
import {
  BoxSpec,
  FLOOR_LEVELS,
  computeBuildingShellLayout,
} from './buildingLayout';

export const PLAYER_RADIUS = 0.42;
export const PLAYER_HEIGHT = 1.75;
export const PLAYER_EYE_HEIGHT = 1.65;
export const WALK_SPEED = 5.4;
export const SPRINT_SPEED = WALK_SPEED * 3;
export const JUMP_SPEED = 6.2;
export const GRAVITY = 18.0;
export const STEP_UP_MAX = 0.62;

export interface PedestrianState {
  x: number;
  y: number; // Foot elevation in meters
  z: number;
  vy: number;
  yaw: number; // 0 looks along -Z (into East Front Central Arch)
  pitch: number; // Clamped [-1.42, 1.42]
  grounded: boolean;
  currentFloorIndex: number;
}

export interface PedestrianInput {
  forward: number; // -1..+1 (W=+1, S=-1)
  strafe: number; // -1..+1 (D=+1, A=-1)
  sprint: boolean;
  jump: boolean;
}

export interface PedestrianColliders {
  walls: BoxSpec[];
  floors: BoxSpec[];
  ceilings: BoxSpec[];
}

export function createInitialPedestrianState(): PedestrianState {
  return {
    x: 0,
    y: 0.095, // Standing on central Forecourt ceremonial walkway facing Central Arch
    z: 22,
    vy: 0,
    yaw: 0,
    pitch: 0.02,
    grounded: true,
    currentFloorIndex: 0,
  };
}

export function buildPedestrianColliders(): PedestrianColliders {
  const layout = computeBuildingShellLayout();
  const walls: BoxSpec[] = [
    ...layout.walls,
    ...layout.interiorWalls,
    ...layout.stairRailings,
    ...layout.windowGlassColliders,
  ];
  const floors: BoxSpec[] = [...layout.floorSlabs, ...layout.stairSteps];
  const ceilings: BoxSpec[] = [...layout.ceilingSlabs];

  const { bowRoomRadius, bowRoomCenterZ, gateLineZ, forecourtFrontSpan } = PALACE_DIMS;

  // Bow Room curved wall approximation (with open Garden Archway at |x| <= 1.8, Y <= 4.6)
  for (let i = 0; i < 10; i++) {
    const a0 = Math.PI * 1.0 + (i / 10) * Math.PI;
    const a1 = Math.PI * 1.0 + ((i + 1) / 10) * Math.PI;
    const am = (a0 + a1) / 2;
    const cx = Math.cos(am) * (bowRoomRadius - 0.3);
    const cz = bowRoomCenterZ + Math.sin(am) * (bowRoomRadius - 0.3);
    const isGardenArch = Math.abs(cx) < 1.85 && cz < bowRoomCenterZ - 6;
    walls.push({
      minX: cx - 1.35,
      maxX: cx + 1.35,
      minY: isGardenArch ? 4.6 : 0,
      maxY: 23.4,
      minZ: cz - 1.35,
      maxZ: cz + 1.35,
      material: 'bath',
      tag: isGardenArch ? 'bow_arch_lintel' : 'bow_wall_seg',
    });
  }

  // Bow Room semi-circular floor slabs (matching West Spine elevations)
  for (const [idx, fl] of FLOOR_LEVELS.entries()) {
    floors.push({
      minX: -bowRoomRadius + 0.5,
      maxX: bowRoomRadius - 0.5,
      minY: fl.slabTopY - 0.42,
      maxY: fl.slabTopY,
      minZ: bowRoomCenterZ - bowRoomRadius + 0.6,
      maxZ: bowRoomCenterZ + 0.3,
      material: 'floor',
      tag: `bow_f${idx + 1}`,
    });
  }
  ceilings.push({
    minX: -bowRoomRadius + 0.5,
    maxX: bowRoomRadius - 0.5,
    minY: 22.9,
    maxY: 23.4,
    minZ: bowRoomCenterZ - bowRoomRadius + 0.6,
    maxZ: bowRoomCenterZ + 0.3,
    material: 'ceiling',
    tag: 'bow_roof',
  });

  // Courtyard & Forecourt ground paving levels (matching visual 0.08m slabs)
  floors.push(
    { minX: -39.0, maxX: 39.0, minY: 0, maxY: 0.08, minZ: -79, maxZ: -13.0, material: 'floor', tag: 'quadrangle_ground' },
    { minX: -82, maxX: 82, minY: 0, maxY: 0.08, minZ: -0.5, maxZ: 45, material: 'floor', tag: 'forecourt_ground' },
    { minX: -91.0, maxX: -53.0, minY: 0, maxY: 0.08, minZ: -65.0, maxZ: -22.0, material: 'floor', tag: 'service_courtyard_ground' },
    // West Garden Stone Terrace (outside Ballroom Bay & Corner Projections, around Bow Room) + Stepped Bow Threshold
    { minX: -54, maxX: 46, minY: 0, maxY: 1.8, minZ: -114, maxZ: -108.8, material: 'floor', tag: 'west_terrace_outer_band' },
    { minX: -54, maxX: -33, minY: 0, maxY: 1.8, minZ: -108.8, maxZ: -103.2, material: 'floor', tag: 'west_terrace_sc' },
    { minX: -33, maxX: -8.8, minY: 0, maxY: 1.8, minZ: -108.8, maxZ: -100, material: 'floor', tag: 'west_terrace_sm' },
    { minX: 8.8, maxX: 33, minY: 0, maxY: 1.8, minZ: -108.8, maxZ: -100, material: 'floor', tag: 'west_terrace_nm' },
    { minX: 33, maxX: 46, minY: 0, maxY: 1.8, minZ: -108.8, maxZ: -103.2, material: 'floor', tag: 'west_terrace_nc' },
    // Bow threshold steps up to terrace (y=0.6, 1.2, 1.8)
    { minX: -3.2, maxX: 3.2, minY: 0, maxY: 0.6, minZ: -107.6, maxZ: -106.4, material: 'floor', tag: 'bow_step1' },
    { minX: -3.2, maxX: 3.2, minY: 0, maxY: 1.2, minZ: -108.85, maxZ: -107.6, material: 'floor', tag: 'bow_step2' }
  );
  // Exterior Garden Grand Stairs (5 steps down from -114 to -118.2)
  for (let s = 0; s < 5; s++) {
    floors.push({
      minX: -17,
      maxX: 17,
      minY: 0,
      maxY: 1.8 - s * 0.36,
      minZ: -114.8 - s * 0.85,
      maxZ: -114.0 - s * 0.85,
      material: 'floor',
      tag: `garden_stair_${s}`,
    });
  }

  // Forecourt front fence segments (leave 3 main gateways passable at -25.3, 0, +25.3!)
  const halfFront = forecourtFrontSpan / 2;
  const fenceSpans: Array<[number, number]> = [
    [-halfFront, -29.9],
    [-20.7, -4.9],
    [4.9, 20.7],
    [29.9, halfFront],
  ];
  for (const [fx0, fx1] of fenceSpans) {
    walls.push({
      minX: fx0,
      maxX: fx1,
      minY: 0,
      maxY: 3.8,
      minZ: gateLineZ - 0.5,
      maxZ: gateLineZ + 0.5,
      material: 'portland',
      tag: 'forecourt_fence',
    });
  }

  return { walls, floors, ceilings };
}

function resolveCircleAABB(
  cx: number,
  cz: number,
  radius: number,
  box: BoxSpec
): { x: number; z: number } {
  const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
  const dx = cx - closestX;
  const dz = cz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x: cx, z: cz };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return {
      x: cx + (dx / dist) * push,
      z: cz + (dz / dist) * push,
    };
  }

  // Center is inside AABB: push out along nearest edge
  const penLeft = Math.abs(cx - box.minX);
  const penRight = Math.abs(box.maxX - cx);
  const penBack = Math.abs(cz - box.minZ);
  const penFront = Math.abs(box.maxZ - cz);
  const minPen = Math.min(penLeft, penRight, penBack, penFront);

  if (minPen === penLeft) return { x: box.minX - radius, z: cz };
  if (minPen === penRight) return { x: box.maxX + radius, z: cz };
  if (minPen === penBack) return { x: cx, z: box.minZ - radius };
  return { x: cx, z: box.maxZ + radius };
}

export function findSupportingFloorY(
  x: number,
  z: number,
  footY: number,
  radius: number,
  floors: BoxSpec[]
): number {
  let bestY = 0; // Base terrain level
  const pad = radius * 0.5;
  for (const fl of floors) {
    if (
      x + pad >= fl.minX &&
      x - pad <= fl.maxX &&
      z + pad >= fl.minZ &&
      z - pad <= fl.maxZ &&
      fl.maxY <= footY + STEP_UP_MAX
    ) {
      if (fl.maxY > bestY) {
        bestY = fl.maxY;
      }
    }
  }
  return bestY;
}

export function findCeilingLimitY(
  x: number,
  z: number,
  footY: number,
  radius: number,
  slabs: BoxSpec[]
): number {
  let lowestCeiling = Infinity;
  const pad = radius * 0.4;
  for (const s of slabs) {
    if (
      x + pad >= s.minX &&
      x - pad <= s.maxX &&
      z + pad >= s.minZ &&
      z - pad <= s.maxZ &&
      s.minY >= footY + 0.8
    ) {
      if (s.minY < lowestCeiling) {
        lowestCeiling = s.minY;
      }
    }
  }
  return lowestCeiling;
}

export function isPointInsideSupportedFloor(
  x: number,
  z: number,
  floorIndex: number,
  floors: BoxSpec[]
): boolean {
  const targetY = FLOOR_LEVELS[floorIndex]?.slabTopY ?? 0.08;
  for (const fl of floors) {
    if (
      Math.abs(fl.maxY - targetY) < 0.25 &&
      x >= fl.minX + 0.6 &&
      x <= fl.maxX - 0.6 &&
      z >= fl.minZ + 0.6 &&
      z <= fl.maxZ - 0.6
    ) {
      return true;
    }
  }
  return false;
}

export function detectCurrentFloorIndex(footY: number): number {
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (const fl of FLOOR_LEVELS) {
    const diff = Math.abs(footY - fl.slabTopY);
    if (footY >= fl.slabTopY - 0.6 && diff < bestDiff) {
      bestDiff = diff;
      bestIdx = fl.index;
    }
  }
  return bestIdx;
}

export function teleportPedestrianToFloor(
  state: PedestrianState,
  floorIndex: number,
  colliders: PedestrianColliders
): PedestrianState {
  const clampedIdx = Math.max(0, Math.min(FLOOR_LEVELS.length - 1, floorIndex));
  const targetY = FLOOR_LEVELS[clampedIdx].slabTopY;
  const canStayHere = isPointInsideSupportedFloor(state.x, state.z, clampedIdx, colliders.floors);
  return {
    ...state,
    x: canStayHere ? state.x : 0,
    z: canStayHere ? state.z : -10.6, // Inside East Wing Grand Corridor when teleporting from exterior
    y: targetY,
    vy: 0,
    yaw: canStayHere ? state.yaw : -Math.PI / 2, // Look down the Grand Gallery Corridor toward State Rooms & Staircase
    grounded: true,
    currentFloorIndex: clampedIdx,
  };
}

export function stepPedestrian(
  state: PedestrianState,
  input: PedestrianInput,
  dt: number,
  colliders: PedestrianColliders
): PedestrianState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.3);
  const gravDt = Math.min(clampedDt, 0.08);
  const speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;

  // Forward direction in XZ from yaw (yaw=0 looks along -Z)
  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  let moveX = fwdX * input.forward + rightX * input.strafe;
  let moveZ = fwdZ * input.forward + rightZ * input.strafe;
  const moveLen = Math.hypot(moveX, moveZ);
  if (moveLen > 1e-5) {
    moveX = (moveX / moveLen) * speed;
    moveZ = (moveZ / moveLen) * speed;
  }

  let nextX = state.x;
  let nextZ = state.z;
  let nextY = state.y;
  let nextVy = state.vy;
  let grounded = state.grounded;

  // Sub-step horizontal collision so fast sprinting never clips through 0.9m walls
  const totalHoriz = Math.hypot(moveX * clampedDt, moveZ * clampedDt);
  const subSteps = Math.max(1, Math.ceil(totalHoriz / 0.22));
  const subDt = clampedDt / subSteps;

  for (let s = 0; s < subSteps; s++) {
    nextX += moveX * subDt;
    nextZ += moveZ * subDt;

    const bodyBottom = nextY + STEP_UP_MAX;
    const bodyTop = nextY + PLAYER_HEIGHT - 0.1;

    // Resolve walls & higher slabs acting as obstacles at torso height
    for (const wall of colliders.walls) {
      if (wall.maxY > bodyBottom && wall.minY < bodyTop) {
        const res = resolveCircleAABB(nextX, nextZ, PLAYER_RADIUS, wall);
        nextX = res.x;
        nextZ = res.z;
      }
    }

    // Clamp to playable grounds bounds
    nextX = Math.max(-220, Math.min(220, nextX));
    nextZ = Math.max(-240, Math.min(240, nextZ));
  }

  // Vertical jump + gravity + inter-floor slab landing
  if (input.jump && grounded) {
    nextVy = JUMP_SPEED;
    grounded = false;
  }

  nextVy -= GRAVITY * gravDt;
  nextY += nextVy * gravDt;

  // Ceiling head-bonk check against slabs & roofs
  const ceilingY = Math.min(
    findCeilingLimitY(nextX, nextZ, state.y, PLAYER_RADIUS, colliders.ceilings),
    findCeilingLimitY(nextX, nextZ, state.y, PLAYER_RADIUS, colliders.floors)
  );
  if (nextY + PLAYER_HEIGHT > ceilingY) {
    nextY = ceilingY - PLAYER_HEIGHT;
    if (nextVy > 0) nextVy = 0;
  }

  const supportY = findSupportingFloorY(nextX, nextZ, nextY, PLAYER_RADIUS, colliders.floors);
  if (nextY <= supportY) {
    nextY = supportY;
    nextVy = 0;
    grounded = true;
  } else if (nextY > supportY + 0.08) {
    grounded = false;
  }

  return {
    ...state,
    x: nextX,
    y: nextY,
    z: nextZ,
    vy: nextVy,
    grounded,
    currentFloorIndex: detectCurrentFloorIndex(nextY),
  };
}
