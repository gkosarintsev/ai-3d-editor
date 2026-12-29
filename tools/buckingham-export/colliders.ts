/**
 * Builds `colliders.json` for the viewer walker:
 *  - palace architecture colliders (walls / floors / ceilings) come straight from the
 *    original Three.js project (`buildPedestrianColliders()`), so the source-tested
 *    geometry (arches, portals, partitions, stairs, window glass, terraces) is preserved;
 *  - exterior objects (forecourt fence, gates, piers, sentries, guards, gatehouses,
 *    vehicles, Victoria Memorial, Queen's Gardens topiaries, perimeter walls, lamp posts,
 *    bollards and trees) are converted from the procedural scene graph into oriented
 *    boxes right before the GLB export.
 */
import * as THREE from 'three';
import {
  buildPedestrianColliders,
  createInitialPedestrianState,
  PLAYER_RADIUS,
  PLAYER_HEIGHT,
  PLAYER_EYE_HEIGHT,
  WALK_SPEED,
  SPRINT_SPEED,
  JUMP_SPEED,
  GRAVITY,
  STEP_UP_MAX,
} from '../../docs/buckingham-palace-3d/src/palace/pedestrian';
import { FLOOR_LEVELS } from '../../docs/buckingham-palace-3d/src/palace/buildingLayout';
import { PALACE_DIMS } from '../../docs/buckingham-palace-3d/src/palace/architecture';

/** [minX, minY, minZ, maxX, maxY, maxZ] */
export type Box6 = [number, number, number, number, number, number];
/** [cx, cz, halfX, halfZ, angleY, minY, maxY] (OBB in XZ, rotation.y = angleY) */
export type ObstacleBox = [number, number, number, number, number, number, number];

export interface SceneColliderFile {
  version: number;
  generatedBy: string;
  source: string;
  player: {
    radius: number;
    height: number;
    eyeHeight: number;
    walkSpeed: number;
    sprintSpeed: number;
    jumpSpeed: number;
    gravity: number;
    stepUpMax: number;
  };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  spawn: { x: number; y: number; z: number; yaw: number };
  floorLevels: Array<{ index: number; label: string; slabTopY: number }>;
  colliders: {
    walls: Box6[];
    floors: Box6[];
    ceilings: Box6[];
    obstacles: ObstacleBox[];
  };
  stats: Record<string, number>;
}

const n3 = (v: number) => Math.round(v * 1000) / 1000;
const n4 = (v: number) => Math.round(v * 10000) / 10000;

// Materials that only paint the ground / water surface and must never become obstacles.
const SKIP_MATERIALS = new Set([
  'contactShadow',
  'forecourtGravel',
  'gardenLawn',
  'flowerbedRed',
  'fountainWater',
  'granitePavingGroundOnly',
  'mallAsphalt',
  'roadTarmac',
  'windowFrame',
]);

interface Ctx {
  materialKeys: Map<THREE.Material, string>;
  obstacles: ObstacleBox[];
  instanced: Map<string, ObstacleBox>;
  stats: Record<string, number>;
}

function materialKey(ctx: Ctx, material: any): string {
  const m = Array.isArray(material) ? material[0] : material;
  if (!m) return 'none';
  return ctx.materialKeys.get(m) || m.name || m.type || 'unknown';
}

function bump(ctx: Ctx, key: string, by = 1) {
  ctx.stats[key] = (ctx.stats[key] || 0) + by;
}

function addBox(
  ctx: Ctx,
  kind: string,
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  angle: number,
  minY: number,
  maxY: number,
  opts: { mergeKey?: string; countsAs?: string } = {}
) {
  if (!(hx > 0.02 && hz > 0.02)) return;
  if (!(maxY - minY > 0.04)) return;
  if (maxY < -0.5) return;
  const box: ObstacleBox = [n3(cx), n3(cz), n3(hx), n3(hz), n4(angle), n3(minY), n3(maxY)];
  if (opts.mergeKey !== undefined) {
    const prev = ctx.instanced.get(opts.mergeKey);
    if (prev) {
      prev[2] = n3(Math.max(prev[2], box[2]));
      prev[3] = n3(Math.max(prev[3], box[3]));
      prev[5] = n3(Math.min(prev[5], box[5]));
      prev[6] = n3(Math.max(prev[6], box[6]));
      bump(ctx, (opts.countsAs || kind) + ':merged');
      return;
    }
    ctx.instanced.set(opts.mergeKey, box);
  }
  ctx.obstacles.push(box);
  bump(ctx, opts.countsAs || kind);
}

function matrixIsYUp(e: number[] | Float32Array): boolean {
  // Column 1 (local +Y) must stay vertical, i.e. no tilt around X/Z.
  return Math.abs(e[1]) < 1e-4 && Math.abs(e[7]) < 1e-4;
}

function roundShapeCross(
  ctx: Ctx,
  kind: string,
  geoType: string,
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  angle: number,
  minY: number,
  maxY: number
) {
  const roundGeo =
    geoType === 'CylinderGeometry' ||
    geoType === 'TorusGeometry' ||
    geoType === 'SphereGeometry' ||
    geoType === 'CapsuleGeometry';
  const big = Math.max(hx, hz) >= 2.0;
  const equal = Math.abs(hx - hz) <= 0.18 * Math.max(hx, hz);
  if (!roundGeo || !big || !equal) {
    addBox(ctx, kind, cx, cz, hx, hz, angle, minY, maxY);
    return;
  }
  // Approximate big round footprints (memorial steps, pools) with two crossed bands
  // instead of a square, so corners don't block diagonal approaches.
  const R = Math.max(hx, hz);
  const band = R * 0.7071;
  addBox(ctx, kind + ':round', cx, cz, R, band, angle, minY, maxY);
  addBox(ctx, kind + ':round', cx, cz, band, R, angle, minY, maxY);
}

interface MeshOptions {
  kind: string;
  minHeight?: number;
  /** Fence rails / closed side-gate bars: extend thin elevated bars down to the ground. */
  groundBarrier?: boolean;
  /** Override bottom of the collider (e.g. collect from ground). */
  forceMinY?: number;
}

function addMeshObstacle(ctx: Ctx, mesh: THREE.Mesh, opts: MeshOptions) {
  const geo = mesh.geometry as THREE.BufferGeometry;
  if (!geo || !(geo as any).attributes?.position) return;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return;
  const material = materialKey(ctx, (mesh as any).material);
  if (SKIP_MATERIALS.has(material)) return;

  const lsize = bb.getSize(new THREE.Vector3());
  if (lsize.x <= 1e-4 || lsize.y <= 1e-4 || lsize.z <= 1e-4) return;
  const lcenter = bb.getCenter(new THREE.Vector3());

  // Skip tall foliage (poplar crowns); clipped topiary shrubs (1.9m) stay collidable.
  if (material === 'treeFoliage' && lsize.y > 6) return;

  const e = mesh.matrixWorld.elements;
  const worldBox = bb.clone().applyMatrix4(mesh.matrixWorld);
  const height = worldBox.max.y - worldBox.min.y;
  const minHeight = opts.minHeight ?? 0.3;

  // Fence rails and closed side-gate bars are thin elevated horizontal bars that
  // would slip under the min-height filter, yet they must block the player from
  // stepping through the fence line. Extend those bars down to the ground.
  let groundBarrier = false;
  if (opts.groundBarrier) {
    const longSide = Math.max(lsize.x, lsize.z);
    const thinSide = Math.min(lsize.x, lsize.z);
    const barCenterY = (worldBox.min.y + worldBox.max.y) / 2;
    groundBarrier = lsize.y <= 0.3 && thinSide <= 0.3 && longSide >= 2.0 && barCenterY > 1.0;
  }
  if (!groundBarrier && height < minHeight) return;

  const yUp = matrixIsYUp(e);
  let cx: number, cz: number, hx: number, hz: number, angle: number, minY: number, maxY: number;
  if (yUp) {
    const sx = Math.hypot(e[0], e[1], e[2]);
    const sy = Math.hypot(e[4], e[5], e[6]);
    const sz = Math.hypot(e[8], e[9], e[10]);
    angle = Math.atan2(-e[2], e[0]);
    cx = e[0] * lcenter.x + e[4] * lcenter.y + e[8] * lcenter.z + e[12];
    const cy = e[1] * lcenter.x + e[5] * lcenter.y + e[9] * lcenter.z + e[13];
    cz = e[2] * lcenter.x + e[6] * lcenter.y + e[10] * lcenter.z + e[14];
    hx = (lsize.x * 0.5) * sx;
    hz = (lsize.z * 0.5) * sz;
    minY = cy - lsize.y * 0.5 * sy;
    maxY = cy + lsize.y * 0.5 * sy;
  } else {
    cx = (worldBox.min.x + worldBox.max.x) / 2;
    cz = (worldBox.min.z + worldBox.max.z) / 2;
    hx = (worldBox.max.x - worldBox.min.x) / 2;
    hz = (worldBox.max.z - worldBox.min.z) / 2;
    angle = 0;
    minY = worldBox.min.y;
    maxY = worldBox.max.y;
  }

  if (groundBarrier) minY = 0;
  if (opts.forceMinY !== undefined) minY = Math.min(minY, opts.forceMinY);

  roundShapeCross(ctx, opts.kind, geo.type, cx, cz, hx, hz, angle, minY, maxY);
}

function getLocalBoundsInGroup(group: THREE.Object3D): THREE.Box3 | null {
  group.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const localBox = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  const rel = new THREE.Matrix4();
  let any = false;
  group.traverse((child: any) => {
    if (!child.isMesh || child.isInstancedMesh) return;
    const geo = child.geometry as THREE.BufferGeometry;
    if (!geo || !(geo as any).attributes?.position) return;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox) return;
    rel.multiplyMatrices(inv, child.matrixWorld);
    tmpBox.copy(geo.boundingBox).applyMatrix4(rel);
    localBox.union(tmpBox);
    any = true;
  });
  return any ? localBox : null;
}

/** Solid OBB for a small composite object (gate pier, sentry box, guard, gatehouse, vehicle, gate leaf). */
function addGroupObstacle(ctx: Ctx, group: THREE.Object3D, kind: string) {
  const localBox = getLocalBoundsInGroup(group);
  if (!localBox) return;
  const lc = localBox.getCenter(new THREE.Vector3());
  const ls = localBox.getSize(new THREE.Vector3());
  const e = group.matrixWorld.elements;
  if (matrixIsYUp(e)) {
    const sx = Math.hypot(e[0], e[1], e[2]);
    const sy = Math.hypot(e[4], e[5], e[6]);
    const sz = Math.hypot(e[8], e[9], e[10]);
    const angle = Math.atan2(-e[2], e[0]);
    const cx = e[0] * lc.x + e[4] * lc.y + e[8] * lc.z + e[12];
    const cy = e[1] * lc.x + e[5] * lc.y + e[9] * lc.z + e[13];
    const cz = e[2] * lc.x + e[6] * lc.y + e[10] * lc.z + e[14];
    addBox(ctx, kind, cx, cz, (ls.x * 0.5) * sx, (ls.z * 0.5) * sz, angle, cy - ls.y * 0.5 * sy, cy + ls.y * 0.5 * sy);
  } else {
    const wb = localBox.clone().applyMatrix4(group.matrixWorld);
    addBox(
      ctx,
      kind + ':aabb',
      (wb.min.x + wb.max.x) / 2,
      (wb.min.z + wb.max.z) / 2,
      (wb.max.x - wb.min.x) / 2,
      (wb.max.z - wb.min.z) / 2,
      0,
      wb.min.y,
      wb.max.y
    );
  }
}

function addInstancedObstacles(ctx: Ctx, inst: THREE.InstancedMesh, kind: string, mergeKind: string) {
  const geo = inst.geometry as THREE.BufferGeometry;
  if (!geo || !(geo as any).attributes?.position) return;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return;
  const material = materialKey(ctx, (inst as any).material);
  if (SKIP_MATERIALS.has(material)) return;
  // Long grass / picket-thin geometry is handled by the fence plinths, rails and closed gates.
  if (material === 'treeFoliage') return;
  const lsize = bb.getSize(new THREE.Vector3());
  if (Math.max(lsize.x, lsize.z) <= 0.3) {
    bump(ctx, kind + ':thin-skip', inst.count);
    return;
  }
  const lcenter = bb.getCenter(new THREE.Vector3());
  const m = new THREE.Matrix4();
  for (let i = 0; i < inst.count; i++) {
    inst.getMatrixAt(i, m);
    m.premultiply(inst.matrixWorld);
    const e = m.elements;
    let cx: number, cz: number, hx: number, hz: number, angle: number, minY: number, maxY: number;
    if (matrixIsYUp(e)) {
      const sx = Math.hypot(e[0], e[1], e[2]);
      const sy = Math.hypot(e[4], e[5], e[6]);
      const sz = Math.hypot(e[8], e[9], e[10]);
      angle = Math.atan2(-e[2], e[0]);
      cx = e[0] * lcenter.x + e[4] * lcenter.y + e[8] * lcenter.z + e[12];
      const cy = e[1] * lcenter.x + e[5] * lcenter.y + e[9] * lcenter.z + e[13];
      cz = e[2] * lcenter.x + e[6] * lcenter.y + e[10] * lcenter.z + e[14];
      hx = (lsize.x * 0.5) * sx;
      hz = (lsize.z * 0.5) * sz;
      minY = cy - lsize.y * 0.5 * sy;
      maxY = cy + lsize.y * 0.5 * sy;
    } else {
      // Fallback: world-space AABB from the 8 transformed bounding-box corners.
      const wb = new THREE.Box3();
      const c = new THREE.Vector3();
      for (let k = 0; k < 8; k++) {
        c.set(
          k & 1 ? bb.max.x : bb.min.x,
          k & 2 ? bb.max.y : bb.min.y,
          k & 4 ? bb.max.z : bb.min.z
        ).applyMatrix4(m);
        wb.expandByPoint(c);
      }
      cx = (wb.min.x + wb.max.x) / 2;
      cz = (wb.min.z + wb.max.z) / 2;
      hx = (wb.max.x - wb.min.x) / 2;
      hz = (wb.max.z - wb.min.z) / 2;
      angle = 0;
      minY = wb.min.y;
      maxY = wb.max.y;
    }
    addBox(ctx, kind, cx, cz, hx, hz, angle, minY, maxY, {
      mergeKey: `${mergeKind}:${i}`,
      countsAs: kind,
    });
  }
}

function hasGroundLikeMaterial(ctx: Ctx, group: THREE.Object3D): boolean {
  let found = false;
  group.traverse((o: any) => {
    if (!o.isMesh) return;
    const key = materialKey(ctx, o.material);
    if (key === 'gardenLawn' || key === 'flowerbedRed' || key === 'forecourtGravel' || key === 'fountainWater') found = true;
  });
  return found;
}

function hasNestedGroup(group: THREE.Object3D): boolean {
  return group.children.some((c: any) => !c.isMesh && c.children && c.children.length > 0);
}

export function buildSceneColliders(args: {
  forecourt: any;
  environment: any;
  materials: any;
}): SceneColliderFile {
  const { forecourt, environment, materials } = args;
  const materialKeys = new Map<THREE.Material, string>();
  for (const key of Object.keys(materials)) {
    const v = materials[key];
    if (v && v.isMaterial) materialKeys.set(v, key);
  }
  const ctx: Ctx = { materialKeys, obstacles: [], instanced: new Map(), stats: {} };

  // --- 1) Forecourt, gates, memorial, gardens, lamps -------------------------
  const iter4: THREE.Object3D = forecourt.iter4Group;
  iter4.updateWorldMatrix(true, true);
  iter4.children.forEach((child: any, idx: number) => {
    if (child.isInstancedMesh) {
      const matKey = materialKey(ctx, child.material);
      let kind = 'inst';
      let mergeKind = matKey;
      if (matKey === 'guardTunicRed' || matKey === 'guardBearskinBlack') {
        kind = 'parade_guard';
        mergeKind = 'parade';
      } else if (matKey === 'lanternGlow') {
        kind = 'lamp_globe';
        mergeKind = 'lamp';
      } else if (matKey === 'wroughtIron') {
        const g = child.geometry as THREE.BufferGeometry;
        if (!g.boundingBox) g.computeBoundingBox();
        const sy = g.boundingBox ? g.boundingBox.max.y - g.boundingBox.min.y : 0;
        if (sy > 2) {
          kind = 'lamp_post';
          mergeKind = 'lamp';
        } else {
          kind = 'bollard';
          mergeKind = 'bollard';
        }
      }
      addInstancedObstacles(ctx, child, kind, mergeKind);
      return;
    }
    if (child.isMesh) {
      const material = materialKey(ctx, child.material);
      const kind = material === 'wroughtIron' ? 'fence_rail' : material === 'portlandTrim' ? 'fence_plinth' : 'forecourt_mesh';
      addMeshObstacle(ctx, child, { kind, minHeight: 0.3, groundBarrier: true });
      return;
    }
    if (child.isGroup || child.isObject3D) {
      // Complex set pieces (Victoria Memorial with nested stair/lion groups, Queen's Gardens
      // with flat lawns/beds) are decomposed per mesh; compact objects collapse to one OBB.
      if (hasNestedGroup(child) || hasGroundLikeMaterial(ctx, child)) {
        child.traverse((o: any) => {
          if (!o.isMesh || o.isInstancedMesh) return;
          const matKey = materialKey(ctx, o.material);
          const kind = matKey === 'treeFoliage' ? 'topiary' : 'memorial_part';
          addMeshObstacle(ctx, o, { kind, minHeight: 0.3 });
        });
      } else {
        const kind = idx >= 30 && idx <= 35 ? 'gate_leaf' : idx >= 60 && idx <= 61 ? 'gatehouse' : idx >= 74 && idx <= 79 ? 'vehicle' : idx >= 44 && idx <= 59 ? 'forecourt_fixture' : 'forecourt_group';
        addGroupObstacle(ctx, child, kind);
      }
    }
  });

  // --- 2) Palace gardens, perimeter walls, poplars & trees -------------------
  const iter5: THREE.Object3D = environment.iter5Group;
  iter5.updateWorldMatrix(true, true);
  iter5.children.forEach((child: any) => {
    if (child.isInstancedMesh) {
      const matKey = materialKey(ctx, child.material);
      if (matKey === 'treeBark') {
        addInstancedObstacles(ctx, child, 'tree_trunk', 'tree');
      }
      // Foliage canopies (treeFoliage) are ignored above.
      return;
    }
    if (child.isMesh) {
      addMeshObstacle(ctx, child, { kind: 'garden_object', minHeight: 0.35 });
    }
  });

  // --- 2b) Free-standing columns / posts (not covered by buildingLayout walls) ---
  // Coordinates mirror docs/buckingham-palace-3d/src/palace/builders/palaceStructure.ts:
  //  - Quadrangle King's Portico: 6 tall columns at Z = westPorticoZ + 0.25.
  //  - Bow Room curved colonnade: 6 columns around the west garden bow exterior.
  //  - Screen Wing portal colonnade: 10 columns either side of X = ±68.
  //  - Quadrangle veranda posts along X = ±35.4, Z = -64..-20 every 4.4 m.
  //  - King's Gallery Doric entrance portico (pedestal + 4 columns at X = -129.35).
  const addColumn = (x: number, z: number, radius: number, minY: number, maxY: number) => {
    addBox(ctx, 'palace_column', x, z, radius, radius, 0, minY, maxY);
  };
  for (let i = 0; i < 6; i++) {
    addColumn(-7.5 + i * 3.0, PALACE_DIMS.westPorticoZ + 0.25, 0.5, 0, 13.0);
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * 1.12 + (i / 5) * Math.PI * 0.76;
    addColumn(
      Math.cos(a) * (PALACE_DIMS.bowRoomRadius + 0.32),
      PALACE_DIMS.bowRoomCenterZ + Math.sin(a) * (PALACE_DIMS.bowRoomRadius + 0.32) - 0.25,
      0.5,
      0,
      13.0
    );
  }
  for (const sign of [-1, 1]) {
    const portalX = sign * 68;
    for (const dx of [-12.2, -11.2, -8.5, -5.2, -2.4, 2.4, 5.2, 8.5, 11.2, 12.2]) {
      addColumn(portalX + dx, 0.32, 0.36, 0, 6.8);
    }
  }
  for (const sign of [-1, 1]) {
    for (let vz = -64; vz <= -20; vz += 4.4) {
      addColumn(sign * 35.4, vz, 0.15, 0, 4.6);
    }
  }
  // King's Gallery portico pedestal (a 0.6 m step up to the Doric columns).
  addBox(ctx, 'palace_portico_pedestal', PALACE_DIMS.kingsGalleryXStart - 1.1, -33, 1.2, 5.75, 0, 0, 0.6);
  for (const dz of [-37.2, -34.4, -31.6, -28.8]) {
    addColumn(PALACE_DIMS.kingsGalleryXStart - 1.35, dz, 0.4, 0, 9.3);
  }

  // --- 3) Palace architecture from the source-tested pedestrian colliders ----
  const arch = buildPedestrianColliders();
  // BoxSpec stores axes as minX/maxX/minY/maxY/minZ/maxZ; colliders.json uses
  // [minX, minY, minZ, maxX, maxY, maxZ].
  const toBox6 = (b: any): Box6 => [n3(b.minX), n3(b.minY), n3(b.minZ), n3(b.maxX), n3(b.maxY), n3(b.maxZ)];
  const walls6 = arch.walls.map(toBox6).filter((b) => b[3] > b[0] && b[4] > b[1] && b[5] > b[2]);
  const floors6 = arch.floors.map(toBox6).filter((b) => b[3] > b[0] && b[4] > b[1] && b[5] > b[2]);
  const ceilings6 = arch.ceilings.map(toBox6).filter((b) => b[3] > b[0] && b[4] > b[1] && b[5] > b[2]);

  const spawn = createInitialPedestrianState();
  const stats: Record<string, number> = {
    ...ctx.stats,
    walls: walls6.length,
    floors: floors6.length,
    ceilings: ceilings6.length,
    obstacles: ctx.obstacles.length,
  };
  return {
    version: 1,
    generatedBy: 'tools/buckingham-export/colliders.ts',
    source: 'docs/buckingham-palace-3d/src/palace/pedestrian.ts + procedural scene graph obstacles',
    player: {
      radius: PLAYER_RADIUS,
      height: PLAYER_HEIGHT,
      eyeHeight: PLAYER_EYE_HEIGHT,
      walkSpeed: WALK_SPEED,
      sprintSpeed: SPRINT_SPEED,
      jumpSpeed: JUMP_SPEED,
      gravity: GRAVITY,
      stepUpMax: STEP_UP_MAX,
    },
    bounds: { minX: -220, maxX: 220, minZ: -240, maxZ: 240 },
    spawn: { x: spawn.x, y: spawn.y, z: spawn.z, yaw: spawn.yaw },
    floorLevels: FLOOR_LEVELS.map((f) => ({ index: f.index, label: f.label, slabTopY: f.slabTopY })),
    colliders: {
      walls: walls6,
      floors: floors6,
      ceilings: ceilings6,
      obstacles: ctx.obstacles,
    },
    stats,
  };
}
