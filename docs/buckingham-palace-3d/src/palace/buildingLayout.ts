import {
  PALACE_DIMS,
  computeEastFrontBays,
  computeWingZPositions,
} from './architecture';

export interface BoxSpec {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  material: 'portland' | 'bath' | 'floor' | 'ceiling';
  tag: string;
}

export interface WindowSlot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  w: number;
  h: number;
  pediment: 'triangular' | 'segmental' | 'none';
  wallId: string;
}

export interface FloorLevelSpec {
  index: number;
  label: string;
  shortLabel: string;
  slabTopY: number;
  elevationLabel: string;
}

export const FLOOR_LEVELS: FloorLevelSpec[] = [
  { index: 0, label: '1 этаж (Цокольный / Вестибюль)', shortLabel: '1 эт.', slabTopY: 0.08, elevationLabel: '0.1 м' },
  { index: 1, label: '2 этаж (Бельэтаж)', shortLabel: '2 эт.', slabTopY: 5.81, elevationLabel: '5.8 м' },
  { index: 2, label: '3 этаж (Апартаменты)', shortLabel: '3 эт.', slabTopY: 12.21, elevationLabel: '12.2 м' },
  { index: 3, label: '4 этаж (Аттик)', shortLabel: '4 эт.', slabTopY: 17.39, elevationLabel: '17.4 м' },
];

export interface StaircaseSpec {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  turn: 'west_turn' | 'east_turn';
  maxFloorIdx: number;
}

export const STAIRCASES: StaircaseSpec[] = [
  {
    id: 'east_north_stair',
    minX: 41.5,
    maxX: 51.0,
    minZ: -24.5,
    maxZ: -16.5,
    turn: 'east_turn',
    maxFloorIdx: 3,
  },
  {
    id: 'east_south_stair',
    minX: -51.0,
    maxX: -41.5,
    minZ: -24.5,
    maxZ: -16.5,
    turn: 'west_turn',
    maxFloorIdx: 3,
  },
  {
    id: 'west_grand_stair',
    minX: -22.5,
    maxX: -12.0,
    minZ: -92.5,
    maxZ: -84.0,
    turn: 'west_turn',
    maxFloorIdx: 3,
  },
  {
    id: 'ballroom_stair',
    minX: -88.5,
    maxX: -78.0,
    minZ: -75.0,
    maxZ: -67.0,
    turn: 'west_turn',
    maxFloorIdx: 3,
  },
  {
    id: 'kings_gallery_stair',
    minX: -115.0,
    maxX: -105.5,
    minZ: -28.0,
    maxZ: -21.0,
    turn: 'west_turn',
    maxFloorIdx: 1,
  },
  {
    id: 'conservatory_stair',
    minX: 57.5,
    maxX: 67.0,
    minZ: -90.0,
    maxZ: -83.0,
    turn: 'east_turn',
    maxFloorIdx: 1,
  },
];

const T = 0.9; // Exterior structural masonry wall thickness (m)
const Ti = 0.44; // Interior room partition wall thickness (m)

function box(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  material: BoxSpec['material'],
  tag: string
): BoxSpec {
  return { minX, maxX, minY, maxY, minZ, maxZ, material, tag };
}

/**
 * Splits a wall along X with one or more doorway/archway openings.
 * Openings span [minY .. openTopY]; lintel wall resumes above openTopY to maxY.
 */
function wallAlongXWithOpenings(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  openings: Array<{ cx: number; width: number; topY: number }>,
  material: BoxSpec['material'],
  tag: string
): BoxSpec[] {
  const sorted = [...openings].sort((a, b) => a.cx - b.cx);
  const res: BoxSpec[] = [];
  let cursor = minX;

  for (const op of sorted) {
    const opMin = Math.max(minX, op.cx - op.width / 2);
    const opMax = Math.min(maxX, op.cx + op.width / 2);
    if (opMax <= opMin + 0.05) continue;
    if (opMin > cursor + 0.05) {
      res.push(box(cursor, opMin, minY, maxY, minZ, maxZ, material, tag));
    }
    if (op.topY < maxY - 0.05) {
      res.push(box(opMin, opMax, op.topY, maxY, minZ, maxZ, material, `${tag}_lintel`));
    }
    cursor = Math.max(cursor, opMax);
  }
  if (maxX > cursor + 0.05) {
    res.push(box(cursor, maxX, minY, maxY, minZ, maxZ, material, tag));
  }
  return res;
}

/**
 * Splits a wall along Z with doorway openings.
 */
function wallAlongZWithOpenings(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  openings: Array<{ cz: number; width: number; topY: number }>,
  material: BoxSpec['material'],
  tag: string
): BoxSpec[] {
  const sorted = [...openings].sort((a, b) => a.cz - b.cz);
  const res: BoxSpec[] = [];
  let cursor = minZ;

  for (const op of sorted) {
    const opMin = Math.max(minZ, op.cz - op.width / 2);
    const opMax = Math.min(maxZ, op.cz + op.width / 2);
    if (opMax <= opMin + 0.05) continue;
    if (opMin > cursor + 0.05) {
      res.push(box(minX, maxX, minY, maxY, cursor, opMin, material, tag));
    }
    if (op.topY < maxY - 0.05) {
      res.push(box(minX, maxX, op.topY, maxY, opMin, opMax, material, `${tag}_lintel`));
    }
    cursor = Math.max(cursor, opMax);
  }
  if (maxZ > cursor + 0.05) {
    res.push(box(minX, maxX, minY, maxY, cursor, maxZ, material, tag));
  }
  return res;
}

interface Rect2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function subtractHolesFromRect(base: Rect2D, holes: Rect2D[]): Rect2D[] {
  let rects: Rect2D[] = [base];
  const sorted = [...holes].sort((a, b) => a.minX - b.minX || a.minZ - b.minZ);
  for (const hole of sorted) {
    const next: Rect2D[] = [];
    for (const r of rects) {
      const ix0 = Math.max(r.minX, hole.minX);
      const ix1 = Math.min(r.maxX, hole.maxX);
      const iz0 = Math.max(r.minZ, hole.minZ);
      const iz1 = Math.min(r.maxZ, hole.maxZ);
      if (ix1 <= ix0 + 0.04 || iz1 <= iz0 + 0.04) {
        next.push(r);
        continue;
      }
      if (ix0 > r.minX + 0.04) {
        next.push({ minX: r.minX, maxX: ix0, minZ: r.minZ, maxZ: r.maxZ });
      }
      if (r.maxX > ix1 + 0.04) {
        next.push({ minX: ix1, maxX: r.maxX, minZ: r.minZ, maxZ: r.maxZ });
      }
      if (iz0 > r.minZ + 0.04) {
        next.push({ minX: ix0, maxX: ix1, minZ: r.minZ, maxZ: iz0 });
      }
      if (r.maxZ > iz1 + 0.04) {
        next.push({ minX: ix0, maxX: ix1, minZ: iz1, maxZ: r.maxZ });
      }
    }
    rects = next;
  }
  return rects;
}

interface WallHole2D {
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
}

function wallAlongXWithHoles(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  openings: Array<{ cx: number; width: number; topY: number }>,
  windows: WindowSlot[],
  material: BoxSpec['material'],
  tag: string
): BoxSpec[] {
  const holes: WallHole2D[] = [
    ...openings.map((op) => ({
      minU: op.cx - op.width / 2,
      maxU: op.cx + op.width / 2,
      minV: minY,
      maxV: op.topY,
    })),
    ...windows
      .filter((w) => w.wallId === tag)
      .map((w) => ({
        minU: w.x - w.w * 0.47,
        maxU: w.x + w.w * 0.47,
        minV: w.y - w.h * 0.47,
        maxV: w.y + w.h * 0.47,
      })),
  ];
  const pieces = subtractHolesFromRect(
    { minX, maxX, minZ: minY, maxZ: maxY },
    holes.map((h) => ({ minX: h.minU, maxX: h.maxU, minZ: h.minV, maxZ: h.maxV }))
  );
  return pieces.map((p, idx) => box(p.minX, p.maxX, p.minZ, p.maxZ, minZ, maxZ, material, `${tag}_${idx}`));
}

function wallAlongZWithHoles(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  openings: Array<{ cz: number; width: number; topY: number }>,
  windows: WindowSlot[],
  material: BoxSpec['material'],
  tag: string
): BoxSpec[] {
  const holes: WallHole2D[] = [
    ...openings.map((op) => ({
      minU: op.cz - op.width / 2,
      maxU: op.cz + op.width / 2,
      minV: minY,
      maxV: op.topY,
    })),
    ...windows
      .filter((w) => w.wallId === tag)
      .map((w) => ({
        minU: w.z - w.w * 0.47,
        maxU: w.z + w.w * 0.47,
        minV: w.y - w.h * 0.47,
        maxV: w.y + w.h * 0.47,
      })),
  ];
  const pieces = subtractHolesFromRect(
    { minX: minZ, maxX: maxZ, minZ: minY, maxZ: maxY },
    holes.map((h) => ({ minX: h.minU, maxX: h.maxU, minZ: h.minV, maxZ: h.maxV }))
  );
  return pieces.map((p, idx) => box(minX, maxX, p.minZ, p.maxZ, p.minX, p.maxX, material, `${tag}_${idx}`));
}

export function computePalaceWindowSlots(): WindowSlot[] {
  const {
    eastFrontWidth,
    wingWidth,
    westFrontZEnd,
    bowRoomRadius,
    bowRoomCenterZ,
    northConservatoryXEnd,
    northConservatoryZEnd,
    southBallroomXStart,
    southBallroomZStart,
    southBallroomZEnd,
    kingsGalleryXStart,
    kingsGalleryZStart,
  } = PALACE_DIMS;

  const halfW = eastFrontWidth / 2; // 54
  const bays = computeEastFrontBays();
  const windowSlots: WindowSlot[] = [];

  // 1) East Front (25 bays)
  for (const bay of bays) {
    const frontWallId =
      bay.section === 'central_pavilion'
        ? 'east_central_front'
        : bay.section === 'north_pavilion'
          ? 'east_corner_n_front'
          : bay.section === 'south_pavilion'
            ? 'east_corner_s_front'
            : bay.section === 'north_wing'
              ? 'east_north_wing_front'
              : 'east_south_wing_front';

    if (!bay.hasCarriageArch) {
      windowSlots.push({
        x: bay.x,
        y: 2.25,
        z: bay.z + 0.04,
        rotY: 0,
        w: 1.56,
        h: 2.55,
        pediment: 'none',
        wallId: frontWallId,
      });
    }
    windowSlots.push({
      x: bay.x,
      y: 8.85,
      z: bay.z + 0.04,
      rotY: 0,
      w: bay.hasBalconyDoor ? 2.15 : 1.85,
      h: bay.hasBalconyDoor ? 4.6 : 4.1,
      pediment: bay.pedimentType,
      wallId: frontWallId,
    });
    windowSlots.push({
      x: bay.x,
      y: 14.3,
      z: bay.z + 0.04,
      rotY: 0,
      w: 1.8,
      h: 3.1,
      pediment: 'none',
      wallId: frontWallId,
    });
    windowSlots.push({
      x: bay.x,
      y: 19.3,
      z: bay.z + 0.04,
      rotY: 0,
      w: 1.65,
      h: 2.1,
      pediment: 'none',
      wallId: frontWallId,
    });
  }

  // 2) Quadrangle Inner & Outer Side Walls
  const wingZs = computeWingZPositions(-16, -76, 11);
  for (const wz of wingZs) {
    for (const sign of [-1, 1]) {
      for (const [wy, wh] of [
        [2.5, 3.0],
        [8.6, 3.8],
        [14.1, 3.0],
        [19.1, 2.0],
      ]) {
        // Outer facade (+X North wing only; South wing joins Ballroom/Service)
        if (sign === 1 && !(wy === 2.5 && Math.abs(wz + 46) < 2.6)) {
          windowSlots.push({
            x: halfW + 0.04,
            y: wy,
            z: wz,
            rotY: Math.PI / 2,
            w: 1.75,
            h: wh,
            pediment: wy === 8.6 ? 'segmental' : 'none',
            wallId: 'quad_north_outer',
          });
        }
        // Inner Quadrangle facade (skip ground-floor doors at Z=-30, -60)
        if (!(wy === 2.5 && (Math.abs(wz + 30) < 2.6 || Math.abs(wz + 60) < 2.6))) {
          windowSlots.push({
            x: sign * (halfW - wingWidth - 0.04),
            y: wy,
            z: wz,
            rotY: -sign * (Math.PI / 2),
            w: 1.75,
            h: wh,
            pediment: 'none',
            wallId: sign === 1 ? 'quad_north_inner' : 'quad_south_inner',
          });
        }
      }
    }
  }

  // 3) Quadrangle East & West Inner Walls + King's Portico
  for (let i = -6; i <= 6; i++) {
    const qx = i * 4.8;
    for (const [wy, wh] of [
      [2.5, 3.0],
      [8.6, 3.8],
      [14.1, 3.0],
      [19.1, 2.0],
    ]) {
      if (Math.abs(qx) > 11.5 && !(wy === 2.5 && Math.abs(Math.abs(qx) - 24) < 2.6)) {
        windowSlots.push({
          x: qx,
          y: wy,
          z: -77.96,
          rotY: 0,
          w: 1.75,
          h: wh,
          pediment: wy === 8.6 ? 'triangular' : 'none',
          wallId: qx < 0 ? 'west_quad_south' : 'west_quad_north',
        });
      }
      if (!(wy === 2.5 && (Math.abs(qx) < 3.0 || Math.abs(Math.abs(qx) - 25.3) < 2.6))) {
        windowSlots.push({
          x: qx,
          y: wy,
          z: -14.04,
          rotY: Math.PI,
          w: 1.75,
          h: wh,
          pediment: 'none',
          wallId: 'east_quad_inner_wall',
        });
      }
    }
  }
  for (const px of [-6.0, -3.0, 0, 3.0, 6.0]) {
    for (const [wy, wh] of [
      [8.6, 3.7],
      [13.8, 2.6],
    ]) {
      windowSlots.push({
        x: px,
        y: wy,
        z: PALACE_DIMS.westPorticoZ + 0.04,
        rotY: 0,
        w: 1.5,
        h: wh,
        pediment: wy === 8.6 ? 'triangular' : 'none',
        wallId: 'kings_portico_front',
      });
    }
  }

  // 4) West Garden Front + Corner Projections + Bow Room
  for (let i = -10; i <= 10; i++) {
    if (Math.abs(i) < 3) continue;
    const wx = i * 4.7;
    const isCorner = Math.abs(wx) > 33;
    const wz = isCorner ? westFrontZEnd - 3.24 : westFrontZEnd - 0.04;
    const wallId = isCorner
      ? wx < 0
        ? 'west_corner_s_back'
        : 'west_corner_n_back'
      : 'west_garden_wall';
    for (const [wy, wh] of [
      [3.1, 3.8],
      [8.9, 4.1],
      [14.3, 3.1],
      [19.2, 2.0],
    ]) {
      windowSlots.push({
        x: wx,
        y: wy,
        z: wz,
        rotY: Math.PI,
        w: 1.85,
        h: wh,
        pediment: wy === 8.9 ? 'triangular' : 'none',
        wallId,
      });
    }
  }
  for (let i = 0; i < 5; i++) {
    const angle = Math.PI * 1.2 + (i / 4) * Math.PI * 0.6;
    const bx = Math.cos(angle) * (bowRoomRadius + 0.04);
    const bz = bowRoomCenterZ + Math.sin(angle) * (bowRoomRadius + 0.04);
    const rotY = Math.atan2(bx, bz - bowRoomCenterZ);
    for (const [wy, wh] of [
      [3.1, 3.9],
      [8.9, 4.1],
      [14.3, 3.0],
    ]) {
      // Keep center ground-floor Garden Archway open for walking onto West Terrace
      if (i === 2 && wy === 3.1) continue;
      windowSlots.push({
        x: bx,
        y: wy,
        z: bz,
        rotY,
        w: 1.65,
        h: wh,
        pediment: 'none',
        wallId: 'bow_room',
      });
    }
  }

  // 5) South Ballroom Wing Windows (West Garden Side + South Side)
  for (const bx of [-89.5, -80.5, -74.0, -67.5, -58.5]) {
    const isBay = bx >= -84 && bx <= -64;
    const wz = isBay ? southBallroomZEnd - 5.04 : southBallroomZEnd - 0.04;
    const wallId = isBay
      ? 'ballroom_bay_west'
      : bx < -85
        ? 'ballroom_west_s'
        : 'ballroom_west_n';
    for (const [wy, wh] of [
      [3.2, 3.8],
      [9.4, 4.6],
      [15.4, 3.0],
    ]) {
      windowSlots.push({
        x: bx,
        y: wy,
        z: wz,
        rotY: Math.PI,
        w: 2.0,
        h: wh,
        pediment: wy === 9.4 ? 'segmental' : 'none',
        wallId,
      });
    }
  }
  for (let bz = -98; bz <= -24; bz += 6.2) {
    const isBallroom = bz < -64;
    if (!isBallroom && bz >= -49.5 && bz <= -16.5) continue; // King's Gallery abuts service_south_wall here
    const wx = isBallroom ? southBallroomXStart - 0.04 : -104.04;
    for (const [wy, wh] of [
      [2.8, 3.0],
      [8.6, 3.8],
      [14.2, 2.8],
    ]) {
      windowSlots.push({
        x: wx,
        y: wy,
        z: bz,
        rotY: -Math.PI / 2,
        w: 1.75,
        h: wh,
        pediment: 'none',
        wallId: isBallroom ? 'ballroom_south' : 'service_south_wall',
      });
    }
  }
  // South Service Wing East facade (extending cleanly from -103.1 to -54 at Z = -10.0)
  for (let sx = -101.4; sx <= -58; sx += 5.4) {
    for (const [wy, wh] of [
      [2.8, 2.9],
      [8.2, 3.5],
      [13.4, 2.6],
    ]) {
      if (wy === 2.8 && Math.abs(sx + 68) < 2.8) continue;
      windowSlots.push({
        x: sx,
        y: wy,
        z: -9.96,
        rotY: 0,
        w: 1.65,
        h: wh,
        pediment: wy === 8.2 ? 'segmental' : 'none',
        wallId: 'service_east_front',
      });
    }
  }

  // Household Inner Courtyard Facades
  for (let hx = -86; hx <= -60; hx += 6.5) {
    for (const [wy, wh] of [
      [3.0, 3.0],
      [8.6, 3.6],
      [14.2, 2.8],
    ]) {
      windowSlots.push({
        x: hx,
        y: wy,
        z: southBallroomZStart + 0.04,
        rotY: 0,
        w: 1.75,
        h: wh,
        pediment: 'none',
        wallId: 'ballroom_east',
      });
    }
    for (const wy of [3.0, 8.4, 13.2]) {
      if (wy === 3.0 && Math.abs(hx + 72) < 2.8) continue;
      windowSlots.push({
        x: hx,
        y: wy,
        z: -23.04,
        rotY: Math.PI,
        w: 1.65,
        h: 2.8,
        pediment: 'none',
        wallId: 'service_east_courtyard',
      });
    }
  }
  for (let hz = -58; hz <= -28; hz += 6.0) {
    for (const wy of [3.0, 8.6, 14.0]) {
      if (wy === 3.0 && Math.abs(hz + 42) < 2.8) continue;
      windowSlots.push({
        x: -89.96,
        y: wy,
        z: hz,
        rotY: Math.PI / 2,
        w: 1.7,
        h: 3.0,
        pediment: 'none',
        wallId: 'service_inner_wall',
      });
    }
  }

  // 6) King's Gallery Windows facing Buckingham Gate (-X) and East (+Z)
  for (let kz = -44; kz <= -22; kz += 5.4) {
    for (const wy of [3.2, 9.2]) {
      if (wy === 3.2 && Math.abs(kz + 33) < 2.6) continue;
      windowSlots.push({
        x: kingsGalleryXStart - 0.04,
        y: wy,
        z: kz,
        rotY: -Math.PI / 2,
        w: 1.9,
        h: 3.4,
        pediment: 'none',
        wallId: 'kings_gallery_west',
      });
    }
  }
  for (let kx = -124; kx <= -106; kx += 5.8) {
    windowSlots.push({
      x: kx,
      y: 7.4,
      z: kingsGalleryZStart + 0.04,
      rotY: 0,
      w: 1.9,
      h: 4.0,
      pediment: 'triangular',
      wallId: 'kings_gallery_east',
    });
  }

  // 7) North-West Conservatory Arched Glass Bays (West + East facades)
  for (let nx = 58; nx <= 71; nx += 4.3) {
    windowSlots.push({
      x: nx,
      y: 7.4,
      z: northConservatoryZEnd - 0.04,
      rotY: Math.PI,
      w: 1.9,
      h: 5.2,
      pediment: 'none',
      wallId: 'conservatory_west',
    });
  }
  for (let nz = -98; nz <= -84; nz += 4.6) {
    windowSlots.push({
      x: northConservatoryXEnd + 0.04,
      y: 7.4,
      z: nz,
      rotY: Math.PI / 2,
      w: 2.1,
      h: 5.4,
      pediment: 'segmental',
      wallId: 'conservatory_north',
    });
  }

  return windowSlots;
}

function buildStaircaseFlightGeometry(spec: StaircaseSpec): {
  steps: BoxSpec[];
  railings: BoxSpec[];
} {
  const steps: BoxSpec[] = [];
  const railings: BoxSpec[] = [];

  const midZ = (spec.minZ + spec.maxZ) / 2;
  const landingDepth = 2.6;
  const dir = spec.turn === 'west_turn' ? -1 : 1; // +1 means entry at minX, half-landing at maxX
  const entryX = spec.turn === 'west_turn' ? spec.maxX : spec.minX;
  const landingInnerX = spec.turn === 'west_turn' ? spec.minX + landingDepth : spec.maxX - landingDepth;
  const runLength = Math.abs(entryX - landingInnerX);
  const armSteps = 12;
  const stepRun = runLength / armSteps;

  const halfArmZ0 = spec.minZ + 0.25;
  const halfArmZ1 = midZ - 0.15;
  const upperArmZ0 = midZ + 0.15;
  const upperArmZ1 = spec.maxZ - 0.25;

  for (let f = 0; f < spec.maxFloorIdx; f++) {
    const y0 = FLOOR_LEVELS[f].slabTopY;
    const y1 = FLOOR_LEVELS[f + 1].slabTopY;
    const yHalf = (y0 + y1) / 2;

    // Lower Arm: entryX -> landingInnerX along Z in [minZ .. midZ]
    for (let i = 1; i <= armSteps; i++) {
      const topY = y0 + ((yHalf - y0) * i) / (armSteps + 1);
      const xA = entryX + dir * (i - 1) * stepRun;
      const xB = entryX + dir * i * stepRun;
      steps.push(
        box(
          Math.min(xA, xB),
          Math.max(xA, xB),
          topY - 0.34,
          topY,
          halfArmZ0,
          halfArmZ1,
          'floor',
          `${spec.id}_f${f}_low_${i}`
        )
      );
    }

    // Half-Landing spanning full Z at back of stairwell
    const lMinX = spec.turn === 'west_turn' ? spec.minX + 0.25 : landingInnerX;
    const lMaxX = spec.turn === 'west_turn' ? landingInnerX : spec.maxX - 0.25;
    steps.push(
      box(
        lMinX,
        lMaxX,
        yHalf - 0.36,
        yHalf,
        spec.minZ + 0.25,
        spec.maxZ - 0.25,
        'floor',
        `${spec.id}_f${f}_landing`
      )
    );

    // Upper Arm: landingInnerX -> entryX along Z in [midZ .. maxZ]
    for (let j = 1; j <= armSteps; j++) {
      const topY = yHalf + ((y1 - yHalf) * j) / (armSteps + 1);
      const xA = landingInnerX - dir * (j - 1) * stepRun;
      const xB = landingInnerX - dir * j * stepRun;
      steps.push(
        box(
          Math.min(xA, xB),
          Math.max(xA, xB),
          topY - 0.34,
          topY,
          upperArmZ0,
          upperArmZ1,
          'floor',
          `${spec.id}_f${f}_up_${j}`
        )
      );
    }

    // Central stringer divider wall separating Lower & Upper arms (stops at landingInnerX)
    const divMinX = Math.min(entryX, landingInnerX);
    const divMaxX = Math.max(entryX, landingInnerX);
    railings.push(
      box(
        divMinX,
        divMaxX,
        y0,
        y1 + 0.95,
        midZ - 0.14,
        midZ + 0.14,
        'portland',
        `${spec.id}_f${f}_center_rail`
      )
    );
  }

  // Stairwell perimeter enclosure/balustrades on the 3 closed sides across all flights & top landing
  const farX = spec.turn === 'west_turn' ? spec.minX : spec.maxX;
  const farMinX = spec.turn === 'west_turn' ? farX : farX - 0.24;
  const farMaxX = spec.turn === 'west_turn' ? farX + 0.24 : farX;
  for (let f = 0; f <= spec.maxFloorIdx; f++) {
    const floorY = FLOOR_LEVELS[f].slabTopY;
    const nextY = f < spec.maxFloorIdx ? FLOOR_LEVELS[f + 1].slabTopY : floorY;
    const topY = nextY + 0.98;
    // South & North long enclosure rails along stairwell rim
    railings.push(
      box(spec.minX, spec.maxX, floorY, topY, spec.minZ, spec.minZ + 0.24, 'portland', `${spec.id}_rim_s_${f}`),
      box(spec.minX, spec.maxX, floorY, topY, spec.maxZ - 0.24, spec.maxZ, 'portland', `${spec.id}_rim_n_${f}`),
      // Back wall side rail
      box(farMinX, farMaxX, floorY, topY, spec.minZ + 0.24, spec.maxZ - 0.24, 'portland', `${spec.id}_rim_back_${f}`)
    );
    // On the very top floor, close the unused South half of entryX so nobody walks into the shaft
    if (f === spec.maxFloorIdx) {
      const entMinX = spec.turn === 'west_turn' ? entryX - 0.24 : entryX;
      const entMaxX = spec.turn === 'west_turn' ? entryX : entryX + 0.24;
      railings.push(
        box(entMinX, entMaxX, floorY, floorY + 0.98, spec.minZ + 0.24, midZ, 'portland', `${spec.id}_top_guard_${f}`)
      );
    }
  }

  return { steps, railings };
}

export interface BuildingShellLayout {
  walls: BoxSpec[];
  interiorWalls: BoxSpec[];
  floorSlabs: BoxSpec[];
  ceilingSlabs: BoxSpec[];
  stairSteps: BoxSpec[];
  stairRailings: BoxSpec[];
  windowGlassColliders: BoxSpec[];
}

export function computeBuildingShellLayout(): BuildingShellLayout {
  const {
    eastFrontHeight,
    centralPavilionWidth,
    centralPavilionProjection,
    centralPavilionHeight,
    cornerPavilionWidth,
    cornerPavilionProjection,
    cornerPavilionHeight,
    screenWingLength,
    screenWingDepth,
    screenWingHeight,
    wingWidth,
    westPorticoProjection,
    westFrontZStart,
    westFrontZEnd,
    northConservatoryXStart,
    northConservatoryXEnd,
    northConservatoryZStart,
    northConservatoryZEnd,
    southBallroomXStart,
    southBallroomXEnd,
    southBallroomZStart,
    southBallroomZEnd,
    kingsGalleryXStart,
    kingsGalleryXEnd,
    kingsGalleryZStart,
    kingsGalleryZEnd,
  } = PALACE_DIMS;

  const windowSlots = computePalaceWindowSlots();
  const walls: BoxSpec[] = [];
  const interiorWalls: BoxSpec[] = [];
  const floorSlabs: BoxSpec[] = [];
  const ceilingSlabs: BoxSpec[] = [];
  const stairSteps: BoxSpec[] = [];
  const stairRailings: BoxSpec[] = [];

  const halfW = PALACE_DIMS.eastFrontWidth / 2; // 54
  const cHalfW = centralPavilionWidth / 2; // 12.2
  const wingEdgeX = halfW - cornerPavilionWidth; // 38.4
  const quadInnerX = halfW - wingWidth; // 38

  // =========================================================================
  // 1) EAST FRONT HOLLOW SHELL (Portland Stone, X: -54..+54, Z: -14..0 + pavilions)
  // =========================================================================
  for (const sign of [-1, 1]) {
    const pMinX = sign === -1 ? -halfW : wingEdgeX;
    const pMaxX = sign === -1 ? -wingEdgeX : halfW;
    const frontTag = sign === -1 ? 'east_corner_s_front' : 'east_corner_n_front';
    walls.push(
      ...wallAlongXWithHoles(
        pMinX,
        pMaxX,
        0,
        cornerPavilionHeight,
        cornerPavilionProjection - T,
        cornerPavilionProjection,
        [],
        windowSlots,
        'portland',
        frontTag
      )
    );
    const retX = sign === -1 ? -wingEdgeX : wingEdgeX;
    walls.push(
      box(
        sign === -1 ? retX - T : retX,
        sign === -1 ? retX : retX + T,
        0,
        cornerPavilionHeight,
        0,
        cornerPavilionProjection - T,
        'portland',
        'east_corner_return'
      )
    );
  }

  walls.push(
    ...wallAlongXWithHoles(
      -wingEdgeX,
      -cHalfW,
      0,
      eastFrontHeight,
      -T,
      0,
      [{ cx: -25.3, width: 2.75, topY: 4.35 }],
      windowSlots,
      'portland',
      'east_south_wing_front'
    ),
    ...wallAlongXWithHoles(
      cHalfW,
      wingEdgeX,
      0,
      eastFrontHeight,
      -T,
      0,
      [{ cx: 25.3, width: 2.75, topY: 4.35 }],
      windowSlots,
      'portland',
      'east_north_wing_front'
    )
  );

  walls.push(
    ...wallAlongXWithHoles(
      -cHalfW,
      cHalfW,
      0,
      centralPavilionHeight,
      centralPavilionProjection - T,
      centralPavilionProjection,
      [{ cx: 0, width: 3.1, topY: 4.65 }],
      windowSlots,
      'portland',
      'east_central_front'
    ),
    box(-cHalfW, -cHalfW + T, 0, centralPavilionHeight, 0, centralPavilionProjection - T, 'portland', 'east_central_return_s'),
    box(cHalfW - T, cHalfW, 0, centralPavilionHeight, 0, centralPavilionProjection - T, 'portland', 'east_central_return_n')
  );

  walls.push(
    ...wallAlongZWithOpenings(
      -halfW,
      -halfW + T,
      0,
      eastFrontHeight,
      -14,
      cornerPavilionProjection - T,
      [{ cz: -3.5, width: 3.2, topY: 4.5 }],
      'portland',
      'east_end_south'
    ),
    ...wallAlongZWithOpenings(
      halfW - T,
      halfW,
      0,
      eastFrontHeight,
      -14,
      cornerPavilionProjection - T,
      [{ cz: -3.5, width: 3.2, topY: 4.5 }],
      'portland',
      'east_end_north'
    )
  );

  walls.push(
    ...wallAlongXWithHoles(
      -quadInnerX,
      quadInnerX,
      0,
      eastFrontHeight,
      -14,
      -14 + T,
      [
        { cx: -25.3, width: 3.6, topY: 4.6 },
        { cx: 0, width: 3.8, topY: 4.7 },
        { cx: 25.3, width: 3.6, topY: 4.6 },
      ],
      windowSlots,
      'bath',
      'east_quad_inner_wall'
    )
  );

  // =========================================================================
  // 2) NORTH & SOUTH SCREEN COLONNADE WINGS (X: ±54..±82, Z: -7..0, H: 8.6)
  // =========================================================================
  for (const sign of [-1, 1]) {
    const sMinX = sign === -1 ? -(halfW + screenWingLength) : halfW;
    const sMaxX = sign === -1 ? -halfW : halfW + screenWingLength;
    const portalX = sign * 68;
    walls.push(
      ...wallAlongXWithOpenings(
        sMinX + (sign === -1 ? T : 0),
        sMaxX - (sign === 1 ? T : 0),
        0,
        screenWingHeight,
        -T,
        0,
        [{ cx: portalX, width: 3.4, topY: 5.2 }],
        'portland',
        'screen_front'
      ),
      ...wallAlongXWithOpenings(
        sMinX + (sign === -1 ? T : 0),
        sMaxX - (sign === 1 ? T : 0),
        0,
        screenWingHeight,
        -screenWingDepth,
        -screenWingDepth + T,
        [{ cx: portalX, width: 3.4, topY: 5.2 }],
        'portland',
        'screen_rear'
      ),
      box(
        sign === -1 ? sMinX : sMaxX - T,
        sign === -1 ? sMinX + T : sMaxX,
        0,
        screenWingHeight,
        -screenWingDepth,
        0,
        'portland',
        'screen_outer_end'
      )
    );
    floorSlabs.push(
      box(
        sign === -1 ? sMinX + 0.3 : sMinX - 0.5,
        sign === -1 ? sMaxX + 0.5 : sMaxX - 0.3,
        -0.05,
        0.08,
        -screenWingDepth + 0.3,
        -0.2,
        'floor',
        'screen_ground'
      )
    );
    ceilingSlabs.push(box(sMinX + 0.2, sMaxX - 0.2, screenWingHeight - 0.5, screenWingHeight, -screenWingDepth + 0.2, -0.2, 'ceiling', 'screen_roof_slab'));
  }

  // =========================================================================
  // 3) NORTH & SOUTH QUADRANGLE WINGS (X: ±38..±54, Z: -78..-14, H: 22.8)
  // =========================================================================
  walls.push(
    ...wallAlongZWithHoles(
      quadInnerX,
      quadInnerX + T,
      0,
      22.8,
      westFrontZStart,
      -14,
      [
        { cz: -30, width: 3.4, topY: 4.5 },
        { cz: -60, width: 3.4, topY: 4.5 },
      ],
      windowSlots,
      'bath',
      'quad_north_inner'
    ),
    ...wallAlongZWithHoles(
      halfW - T,
      halfW,
      0,
      22.8,
      westFrontZStart,
      -14,
      [{ cz: -46, width: 3.2, topY: 4.4 }],
      windowSlots,
      'bath',
      'quad_north_outer'
    ),
    ...wallAlongZWithHoles(
      -quadInnerX - T,
      -quadInnerX,
      0,
      22.8,
      westFrontZStart,
      -14,
      [
        { cz: -30, width: 3.4, topY: 4.5 },
        { cz: -60, width: 3.4, topY: 4.5 },
      ],
      windowSlots,
      'bath',
      'quad_south_inner'
    ),
    ...wallAlongZWithOpenings(
      -halfW,
      -halfW + T,
      0,
      22.8,
      westFrontZStart,
      -14,
      [
        { cz: -17, width: 5.5, topY: 4.6 },
        { cz: -70, width: 8.0, topY: 5.0 },
      ],
      'bath',
      'quad_south_outer'
    )
  );

  // =========================================================================
  // 4) WEST STATE APARTMENTS SPINE & KING'S PORTICO (Z: -100..-78, H: 24.5)
  // =========================================================================
  const porticoZ = westFrontZStart + westPorticoProjection; // -65
  walls.push(
    ...wallAlongXWithHoles(
      -quadInnerX,
      -10,
      0,
      24.5,
      westFrontZStart,
      westFrontZStart + T,
      [{ cx: -24, width: 3.4, topY: 4.5 }],
      windowSlots,
      'bath',
      'west_quad_south'
    ),
    ...wallAlongXWithHoles(
      10,
      quadInnerX,
      0,
      24.5,
      westFrontZStart,
      westFrontZStart + T,
      [{ cx: 24, width: 3.4, topY: 4.5 }],
      windowSlots,
      'bath',
      'west_quad_north'
    ),
    ...wallAlongXWithHoles(
      -10,
      10,
      0,
      17.6,
      porticoZ - T,
      porticoZ,
      [
        { cx: -3.0, width: 1.9, topY: 4.5 },
        { cx: 0, width: 1.9, topY: 4.5 },
        { cx: 3.0, width: 1.9, topY: 4.5 },
      ],
      windowSlots,
      'bath',
      'kings_portico_front'
    ),
    box(-10, -10 + T, 0, 17.6, westFrontZStart, porticoZ - T, 'bath', 'kings_portico_south'),
    box(10 - T, 10, 0, 17.6, westFrontZStart, porticoZ - T, 'bath', 'kings_portico_north')
  );

  walls.push(
    ...wallAlongXWithHoles(
      -halfW,
      halfW,
      0,
      24.5,
      westFrontZEnd,
      westFrontZEnd + T,
      [
        { cx: -42, width: 16.2, topY: 22.8 },
        { cx: 0, width: 15.8, topY: 22.8 },
        { cx: 42, width: 16.2, topY: 22.8 },
      ],
      windowSlots,
      'bath',
      'west_garden_wall'
    ),
    ...wallAlongZWithOpenings(
      -halfW,
      -halfW + T,
      0,
      24.5,
      westFrontZEnd - 2.0,
      westFrontZStart,
      [{ cz: -89, width: 8.0, topY: 5.0 }],
      'bath',
      'west_end_south'
    ),
    ...wallAlongZWithOpenings(
      halfW - T,
      halfW,
      0,
      24.5,
      westFrontZEnd - 2.0,
      westFrontZStart,
      [{ cz: -89, width: 4.2, topY: 4.6 }],
      'bath',
      'west_end_north'
    )
  );

  for (const sign of [-1, 1]) {
    const cx = sign * 42;
    const cornerTag = sign === -1 ? 'west_corner_s_back' : 'west_corner_n_back';
    walls.push(
      ...wallAlongXWithHoles(
        cx - 9,
        cx + 9,
        0,
        24.2,
        westFrontZEnd - 3.2,
        westFrontZEnd - 3.2 + T,
        [],
        windowSlots,
        'bath',
        cornerTag
      ),
      box(cx - 9, cx - 9 + T, 0, 24.2, westFrontZEnd - 3.2 + T, westFrontZEnd, 'bath', 'west_corner_proj_s'),
      box(cx + 9 - T, cx + 9, 0, 24.2, westFrontZEnd - 3.2 + T, westFrontZEnd, 'bath', 'west_corner_proj_n')
    );
  }

  // =========================================================================
  // 5) NORTH-WEST CONSERVATORY (X: 54..74, Z: -102..-80, H: 14.2)
  // =========================================================================
  walls.push(
    ...wallAlongXWithHoles(
      northConservatoryXStart,
      northConservatoryXEnd,
      0,
      14.2,
      northConservatoryZEnd,
      northConservatoryZEnd + T,
      [{ cx: 64, width: 3.4, topY: 4.5 }],
      windowSlots,
      'bath',
      'conservatory_west'
    ),
    box(northConservatoryXStart, northConservatoryXEnd, 0, 14.2, northConservatoryZStart - T, northConservatoryZStart, 'bath', 'conservatory_east'),
    ...wallAlongZWithHoles(
      northConservatoryXEnd - T,
      northConservatoryXEnd,
      0,
      14.2,
      northConservatoryZEnd + T,
      northConservatoryZStart - T,
      [],
      windowSlots,
      'bath',
      'conservatory_north'
    )
  );

  // =========================================================================
  // 6) ASYMMETRIC SOUTH BALLROOM, SERVICE WINGS & KING'S GALLERY
  // =========================================================================
  walls.push(
    ...wallAlongZWithHoles(
      southBallroomXStart,
      southBallroomXStart + T,
      0,
      23.6,
      southBallroomZEnd,
      southBallroomZStart,
      [],
      windowSlots,
      'bath',
      'ballroom_south'
    ),
    ...wallAlongXWithHoles(
      southBallroomXStart + T,
      southBallroomXEnd,
      0,
      23.6,
      southBallroomZStart - T,
      southBallroomZStart,
      [{ cx: -92.0, width: 2.1, topY: 4.5 }],
      windowSlots,
      'bath',
      'ballroom_east'
    ),
    ...wallAlongXWithHoles(
      southBallroomXStart + T,
      -85,
      0,
      23.6,
      southBallroomZEnd,
      southBallroomZEnd + T,
      [],
      windowSlots,
      'bath',
      'ballroom_west_s'
    ),
    ...wallAlongXWithHoles(
      -63,
      southBallroomXEnd,
      0,
      23.6,
      southBallroomZEnd,
      southBallroomZEnd + T,
      [],
      windowSlots,
      'bath',
      'ballroom_west_n'
    ),
    ...wallAlongXWithHoles(
      -85,
      -63,
      0,
      23.0,
      southBallroomZEnd - 5.0,
      southBallroomZEnd - 5.0 + T,
      [{ cx: -74, width: 3.4, topY: 4.6 }],
      windowSlots,
      'bath',
      'ballroom_bay_west'
    ),
    box(-85, -85 + T, 0, 23.0, southBallroomZEnd - 5.0 + T, southBallroomZEnd, 'bath', 'ballroom_bay_s'),
    box(-63 - T, -63, 0, 23.0, southBallroomZEnd - 5.0 + T, southBallroomZEnd, 'bath', 'ballroom_bay_n')
  );

  walls.push(
    ...wallAlongZWithHoles(
      -104,
      -104 + T,
      0,
      19.2,
      -64,
      -10,
      [{ cz: -33, width: 3.6, topY: 4.8 }],
      windowSlots,
      'bath',
      'service_south_wall'
    ),
    ...wallAlongZWithHoles(
      -90 - T,
      -90,
      0,
      19.2,
      -64,
      -23,
      [{ cz: -42, width: 3.4, topY: 4.4 }],
      windowSlots,
      'bath',
      'service_inner_wall'
    ),
    ...wallAlongXWithOpenings(
      -104 + T,
      -90 - T,
      0,
      19.2,
      -64,
      -64 + T,
      [{ cx: -92.0, width: 2.1, topY: 4.5 }],
      'bath',
      'service_west_join'
    )
  );

  walls.push(
    ...wallAlongXWithHoles(
      -104 + T,
      -54,
      0,
      17.5,
      -10 - T,
      -10,
      [{ cx: -68, width: 3.4, topY: 4.6 }],
      windowSlots,
      'bath',
      'service_east_front'
    ),
    // Upper cornice/attic closures sealing the 19.2m outer Service Wing above 17.5m
    box(-104 + T, -90.0, 17.5, 19.2, -10 - T, -10, 'bath', 'service_outer_front_attic'),
    box(-90.0 - T, -90.0, 17.5, 19.2, -23.0, -10 - T, 'bath', 'service_outer_east_attic'),
    ...wallAlongXWithHoles(
      -90,
      -54,
      0,
      17.5,
      -23,
      -23 + T,
      [{ cx: -72, width: 3.4, topY: 4.5 }],
      windowSlots,
      'bath',
      'service_east_courtyard'
    )
  );

  walls.push(
    ...wallAlongZWithHoles(
      kingsGalleryXStart,
      kingsGalleryXStart + T,
      0,
      14.4,
      kingsGalleryZEnd,
      kingsGalleryZStart,
      [{ cz: -33, width: 3.6, topY: 4.8 }],
      windowSlots,
      'bath',
      'kings_gallery_west'
    ),
    ...wallAlongXWithHoles(
      kingsGalleryXStart + T,
      kingsGalleryXEnd,
      0,
      14.4,
      kingsGalleryZStart - T,
      kingsGalleryZStart,
      [],
      windowSlots,
      'bath',
      'kings_gallery_east'
    ),
    box(kingsGalleryXStart + T, kingsGalleryXEnd, 0, 14.4, kingsGalleryZEnd, kingsGalleryZEnd + T, 'bath', 'kings_gallery_west_end')
  );

  // =========================================================================
  // 7) MULTI-STORY INTER-FLOOR SLABS WITH EXACT STAIRWELL CUTOUTS
  // =========================================================================
  const slabRegions: Array<{
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    ceilingY: number;
    maxFloorIdx: number;
    tag: string;
  }> = [
    // East Front Main Block
    { minX: -53.9, maxX: 53.9, minZ: -13.9, maxZ: -0.2, ceilingY: eastFrontHeight, maxFloorIdx: 3, tag: 'east_main' },
    { minX: -11.9, maxX: 11.9, minZ: -0.2, maxZ: 2.9, ceilingY: centralPavilionHeight, maxFloorIdx: 3, tag: 'east_central_proj' },
    { minX: -53.9, maxX: -38.7, minZ: -0.2, maxZ: 2.5, ceilingY: cornerPavilionHeight, maxFloorIdx: 3, tag: 'east_sc_proj' },
    { minX: 38.7, maxX: 53.9, minZ: -0.2, maxZ: 2.5, ceilingY: cornerPavilionHeight, maxFloorIdx: 3, tag: 'east_nc_proj' },
    // North & South Quadrangle Wings
    { minX: -53.9, maxX: -38.1, minZ: -77.9, maxZ: -13.6, ceilingY: 22.8, maxFloorIdx: 3, tag: 'quad_south' },
    { minX: 38.1, maxX: 53.9, minZ: -77.9, maxZ: -13.6, ceilingY: 22.8, maxFloorIdx: 3, tag: 'quad_north' },
    // West State Apartments Spine, Corner Projections & King's Portico
    { minX: -53.9, maxX: 53.9, minZ: -100.0, maxZ: -77.7, ceilingY: 24.5, maxFloorIdx: 3, tag: 'west_spine' },
    { minX: -50.8, maxX: -33.2, minZ: -102.9, maxZ: -99.8, ceilingY: 24.2, maxFloorIdx: 3, tag: 'west_corner_s' },
    { minX: 33.2, maxX: 50.8, minZ: -102.9, maxZ: -99.8, ceilingY: 24.2, maxFloorIdx: 3, tag: 'west_corner_n' },
    { minX: -9.7, maxX: 9.7, minZ: -77.9, maxZ: -65.1, ceilingY: 17.6, maxFloorIdx: 2, tag: 'kings_portico' },
    // South Ballroom Wing & Bay
    { minX: -93.8, maxX: -53.6, minZ: -101.8, maxZ: -64.1, ceilingY: 23.6, maxFloorIdx: 3, tag: 'ballroom' },
    { minX: -84.8, maxX: -63.2, minZ: -106.8, maxZ: -101.6, ceilingY: 23.0, maxFloorIdx: 3, tag: 'ballroom_bay' },
    // South Service Wings (continuous floor & ceiling coverage to X=-103.8, Z=-10.2)
    { minX: -103.8, maxX: -90.0, minZ: -64.3, maxZ: -10.2, ceilingY: 19.2, maxFloorIdx: 2, tag: 'service_outer' },
    { minX: -90.2, maxX: -53.6, minZ: -22.9, maxZ: -10.2, ceilingY: 17.5, maxFloorIdx: 2, tag: 'service_east' },
    // North-West Conservatory & King's Gallery
    {
      minX: northConservatoryXStart - 0.4,
      maxX: northConservatoryXEnd - 0.2,
      minZ: northConservatoryZEnd + 0.2,
      maxZ: northConservatoryZStart - 0.2,
      ceilingY: 14.2,
      maxFloorIdx: 1,
      tag: 'conservatory',
    },
    {
      minX: kingsGalleryXStart + 0.2,
      maxX: kingsGalleryXEnd + 0.5,
      minZ: kingsGalleryZEnd + 0.2,
      maxZ: kingsGalleryZStart - 0.2,
      ceilingY: 14.4,
      maxFloorIdx: 1,
      tag: 'kings_gallery',
    },
  ];

  const slabElevations: Array<{ idx: number; minY: number; maxY: number }> = [
    { idx: 1, minY: 5.39, maxY: 5.81 },
    { idx: 2, minY: 11.79, maxY: 12.21 },
    { idx: 3, minY: 17.01, maxY: 17.39 },
  ];

  for (const reg of slabRegions) {
    // Solid Ground Floor Slab (top at y = 0.08)
    floorSlabs.push(box(reg.minX, reg.maxX, -0.05, 0.08, reg.minZ, reg.maxZ, 'floor', `${reg.tag}_f1`));

    // Inter-floor Slabs (f2, f3, f4) with clean rectangular openings for every staircase reaching that floor
    for (const se of slabElevations) {
      if (reg.maxFloorIdx < se.idx) continue;
      const holes: Rect2D[] = STAIRCASES.filter((st) => st.maxFloorIdx >= se.idx).map((st) => ({
        minX: st.minX,
        maxX: st.maxX,
        minZ: st.minZ,
        maxZ: st.maxZ,
      }));
      const pieces = subtractHolesFromRect(
        { minX: reg.minX, maxX: reg.maxX, minZ: reg.minZ, maxZ: reg.maxZ },
        holes
      );
      pieces.forEach((p, pIdx) => {
        floorSlabs.push(
          box(p.minX, p.maxX, se.minY, se.maxY, p.minZ, p.maxZ, 'floor', `${reg.tag}_f${se.idx + 1}_${pIdx}`)
        );
      });
    }

    // Roof Ceiling Slab enclosing top floor
    ceilingSlabs.push(
      box(reg.minX - 0.1, reg.maxX + 0.1, reg.ceilingY - 0.55, reg.ceilingY, reg.minZ - 0.1, reg.maxZ + 0.1, 'ceiling', `${reg.tag}_roof`)
    );
  }

  // =========================================================================
  // 8) MULTI-FLIGHT STAIRCASES CONNECTING ALL FLOORS
  // =========================================================================
  for (const st of STAIRCASES) {
    const built = buildStaircaseFlightGeometry(st);
    stairSteps.push(...built.steps);
    stairRailings.push(...built.railings);
  }

  // =========================================================================
  // 9) INTERIOR ROOM PARTITIONS & ARCHED/CASED DOORWAYS ACROSS ALL FLOORS
  // =========================================================================
  const storyWallBounds: Array<{ floorIdx: number; minY: number; maxY: number; doorTopY: number }> = [
    { floorIdx: 0, minY: 0.08, maxY: 5.39, doorTopY: 3.75 },
    { floorIdx: 1, minY: 5.81, maxY: 11.79, doorTopY: 9.65 },
    { floorIdx: 2, minY: 12.21, maxY: 17.01, doorTopY: 15.65 },
    { floorIdx: 3, minY: 17.39, maxY: 22.8, doorTopY: 20.85 },
  ];

  for (const sw of storyWallBounds) {
    const { floorIdx, minY, maxY, doorTopY } = sw;

    // A) East Front Wing Rooms & Quadrangle Corridor
    // Longitudinal corridor wall at Z = -8.2 separating State Rooms (front) from Grand Gallery Corridor (rear)
    interiorWalls.push(
      ...wallAlongXWithOpenings(
        -53.1,
        53.1,
        minY,
        maxY,
        -8.2 - Ti / 2,
        -8.2 + Ti / 2,
        [
          { cx: -46.0, width: 3.0, topY: doorTopY },
          { cx: -32.0, width: 2.8, topY: doorTopY },
          { cx: -25.3, width: 3.6, topY: doorTopY },
          { cx: -18.5, width: 2.8, topY: doorTopY },
          { cx: 0, width: 4.2, topY: doorTopY },
          { cx: 18.5, width: 2.8, topY: doorTopY },
          { cx: 25.3, width: 3.6, topY: doorTopY },
          { cx: 32.0, width: 2.8, topY: doorTopY },
          { cx: 46.0, width: 3.0, topY: doorTopY },
        ],
        'bath',
        `east_corridor_f${floorIdx}`
      )
    );

    // Transverse room dividers across East Wing front rooms (clear of all ±25.3 window bays!)
    const eastCrossXs = [-38.4, -27.8, -22.8, -12.2, 12.2, 22.8, 27.8, 38.4];
    for (const ex of eastCrossXs) {
      const zStart = Math.abs(ex) === 38.4 || Math.abs(ex) === 12.2 ? -13.1 : -8.0;
      const openings =
        zStart < -10
          ? [
              { cz: -10.8, width: 3.2, topY: doorTopY },
              { cz: -4.2, width: 3.0, topY: doorTopY },
            ]
          : [{ cz: -4.2, width: 3.0, topY: doorTopY }];
      interiorWalls.push(
        ...wallAlongZWithOpenings(
          ex - Ti / 2,
          ex + Ti / 2,
          minY,
          maxY,
          zStart,
          -0.9,
          openings,
          'bath',
          `east_div_${ex}_f${floorIdx}`
        )
      );
    }

    // B) North & South Quadrangle Wings (X: ±38.9 .. ±53.1, Z: -77.1 .. -14.0)
    // Transverse dividers aligned strictly between window bays (-27, -43, -55, -67)
    for (const sign of [-1, 1]) {
      const xMin = sign === -1 ? -53.1 : 38.9;
      const xMax = sign === -1 ? -38.9 : 53.1;
      const doorX = sign * 42.5;
      for (const qz of [-27.0, -43.0, -55.0, -67.0]) {
        interiorWalls.push(
          ...wallAlongXWithOpenings(
            xMin,
            xMax,
            minY,
            maxY,
            qz - Ti / 2,
            qz + Ti / 2,
            [{ cx: doorX, width: 3.0, topY: doorTopY }],
            'bath',
            `quad_${sign > 0 ? 'n' : 's'}_${qz}_f${floorIdx}`
          )
        );
      }
      // Subtle room-corridor partition between Z=-27 and Z=-67 (keeps Stairhall Z>-27 completely unobstructed)
      const corrX = sign * 44.5;
      interiorWalls.push(
        ...wallAlongZWithOpenings(
          corrX - Ti / 2,
          corrX + Ti / 2,
          minY,
          maxY,
          -67.0,
          -27.0,
          [
            { cz: -34.5, width: 2.8, topY: doorTopY },
            { cz: -49.0, width: 3.2, topY: doorTopY },
            { cz: -61.0, width: 2.8, topY: doorTopY },
          ],
          'bath',
          `quad_${sign > 0 ? 'n' : 's'}_corr_f${floorIdx}`
        )
      );
    }

    // C) West State Apartments Spine (X: -53.1 .. +53.1, Z: -99.1 .. -78.0)
    // Transverse room dividers separating West Drawing Rooms, Grand Stair Hall, Throne/Bow Hall & North State Rooms
    for (const wx of [-32.0, -10.5, 10.5, 32.0]) {
      interiorWalls.push(
        ...wallAlongZWithOpenings(
          wx - Ti / 2,
          wx + Ti / 2,
          minY,
          maxY,
          -99.1,
          -78.0,
          [
            { cz: -95.2, width: 3.2, topY: doorTopY },
            { cz: -81.2, width: 3.4, topY: doorTopY },
          ],
          'bath',
          `west_div_${wx}_f${floorIdx}`
        )
      );
    }
    // Longitudinal Picture Gallery Spine Wall at Z = -89.2 in outer bays (leaving Grand Staircase X=-22.5..-12.0 unobstructed!)
    for (const [gx0, gx1, doorCxs] of [
      [-53.1, -32.2, [-42.5]] as const,
      [10.7, 53.1, [21.5, 42.5]] as const,
    ]) {
      interiorWalls.push(
        ...wallAlongXWithOpenings(
          gx0,
          gx1,
          minY,
          maxY,
          -89.2 - Ti / 2,
          -89.2 + Ti / 2,
          doorCxs.map((cx) => ({ cx, width: 3.2, topY: doorTopY })),
          'bath',
          `west_gallery_${gx0}_f${floorIdx}`
        )
      );
    }

    // D) South Ballroom Wing (X: -93.1 .. -54.0, Z: -101.1 .. -64.9)
    // Ballroom Hall vs Ballroom Stairhall divider at Z = -77.5
    interiorWalls.push(
      ...wallAlongXWithOpenings(
        -93.1,
        -54.0,
        minY,
        maxY,
        -77.5 - Ti / 2,
        -77.5 + Ti / 2,
        [
          { cx: -74.0, width: 4.2, topY: doorTopY },
          { cx: -60.0, width: 3.2, topY: doorTopY },
        ],
        'bath',
        `ballroom_ante_div_f${floorIdx}`
      ),
      // Ante-Ballroom east partition at X = -65.5 (clear of -67.5 and -63.0 windows)
      ...wallAlongZWithOpenings(
        -65.5 - Ti / 2,
        -65.5 + Ti / 2,
        minY,
        maxY,
        -101.1,
        -77.7,
        [{ cz: -89.0, width: 4.0, topY: doorTopY }],
        'bath',
        `ballroom_east_div_f${floorIdx}`
      )
    );

    // E) Service Wings (Floors 1..3), King's Gallery & Conservatory (Floors 1..2)
    if (floorIdx <= 2) {
      for (const sz of [-25.0, -45.0]) {
        interiorWalls.push(
          ...wallAlongXWithOpenings(
            -103.1,
            -90.9,
            minY,
            maxY,
            sz - Ti / 2,
            sz + Ti / 2,
            [{ cx: -97.0, width: 2.8, topY: doorTopY }],
            'bath',
            `service_outer_div_${sz}_f${floorIdx}`
          )
        );
      }
      interiorWalls.push(
        ...wallAlongZWithOpenings(
          -76.5 - Ti / 2,
          -76.5 + Ti / 2,
          minY,
          maxY,
          -22.1,
          -10.9,
          [{ cz: -16.5, width: 3.0, topY: doorTopY }],
          'bath',
          `service_east_div_f${floorIdx}`
        )
      );
    }

    if (floorIdx <= 1) {
      // King's Gallery room divider at Z = -30.5 (clear of Staircase Z=-27.5..-20.5 and Entrance Z=-33)
      interiorWalls.push(
        ...wallAlongXWithOpenings(
          -127.1,
          -104.0,
          minY,
          maxY,
          -30.5 - Ti / 2,
          -30.5 + Ti / 2,
          [
            { cx: -120.0, width: 3.2, topY: doorTopY },
            { cx: -109.0, width: 3.2, topY: doorTopY },
          ],
          'bath',
          `kg_div_f${floorIdx}`
        )
      );
      // Conservatory room divider at Z = -91.5 (clear of Staircase Z=-89..-82)
      interiorWalls.push(
        ...wallAlongXWithOpenings(
          northConservatoryXStart,
          northConservatoryXEnd - T,
          minY,
          maxY,
          -91.5 - Ti / 2,
          -91.5 + Ti / 2,
          [{ cx: 64.0, width: 3.4, topY: doorTopY }],
          'bath',
          `cons_div_f${floorIdx}`
        )
      );
    }
  }

  // Thin physical glass-pane colliders matching every WindowSlot so pedestrian can look through glass without falling out
  const windowGlassColliders: BoxSpec[] = windowSlots.map((slot, idx) => {
    const alongX = Math.abs(Math.sin(slot.rotY)) < 0.707;
    const hw = alongX ? slot.w / 2 : 0.14;
    const hd = alongX ? 0.14 : slot.w / 2;
    return box(
      slot.x - hw,
      slot.x + hw,
      slot.y - slot.h / 2,
      slot.y + slot.h / 2,
      slot.z - hd,
      slot.z + hd,
      'bath',
      `window_glass_col_${idx}`
    );
  });

  return {
    walls,
    interiorWalls,
    floorSlabs,
    ceilingSlabs,
    stairSteps,
    stairRailings,
    windowGlassColliders,
  };
}
