import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  PALACE_DIMS,
  computeEastFrontBays,
} from '../architecture';
import {
  BoxSpec,
  FLOOR_LEVELS,
  computeBuildingShellLayout,
  computePalaceWindowSlots,
} from '../buildingLayout';
import { PalaceMaterialLibrary } from '../materials';

export interface PalaceStructureResult {
  root: THREE.Group;
  iter1Group: THREE.Group;
  iter2Group: THREE.Group;
  iter3Group: THREE.Group;
  updateFlag: (elapsedTime: number) => void;
  dispose: () => void;
}

function createBoxMesh(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  geometriesToDispose: THREE.BufferGeometry[],
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  geometriesToDispose.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

function createArchwayVoidShape(width: number, height: number, archRadius: number): THREE.Shape {
  const hw = width / 2;
  const springY = height - archRadius;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, springY);
  shape.absarc(0, springY, archRadius, 0, Math.PI, false);
  shape.lineTo(-hw, 0);
  return shape;
}

function createArchSurroundGeometry(
  bayWidth: number,
  bayHeight: number,
  archWidth: number,
  archHeight: number,
  depth: number
): THREE.ExtrudeGeometry {
  const hw = bayWidth / 2;
  const outer = new THREE.Shape();
  outer.moveTo(-hw, 0);
  outer.lineTo(hw, 0);
  outer.lineTo(hw, bayHeight);
  outer.lineTo(-hw, bayHeight);
  outer.closePath();

  const hole = createArchwayVoidShape(archWidth, archHeight, archWidth / 2);
  outer.holes.push(hole);

  return new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 18,
  });
}

function createPedimentGeometry(width: number, height: number, depth: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(0, height);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createCorinthianCapitalGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.34, 0.14),
    new THREE.Vector2(0.42, 0.35),
    new THREE.Vector2(0.54, 0.62),
    new THREE.Vector2(0.62, 0.78),
    new THREE.Vector2(0.62, 0.92),
    new THREE.Vector2(0.01, 0.92),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

function createBalusterGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.11, 0),
    new THREE.Vector2(0.11, 0.12),
    new THREE.Vector2(0.06, 0.24),
    new THREE.Vector2(0.115, 0.54),
    new THREE.Vector2(0.095, 0.84),
    new THREE.Vector2(0.055, 1.08),
    new THREE.Vector2(0.1, 1.24),
    new THREE.Vector2(0.11, 1.35),
    new THREE.Vector2(0.01, 1.35),
  ];
  return new THREE.LatheGeometry(pts, 10);
}

function createConsoleBracketGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0, 1.45);
  shape.lineTo(2.1, 1.45);
  shape.lineTo(2.1, 1.05);
  shape.quadraticCurveTo(1.15, 0.9, 0.75, 0.35);
  shape.quadraticCurveTo(0.45, 0.05, 0, 0);

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.38,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
}

function createRoyalCoatOfArmsRelief(
  stoneTrimMat: THREE.Material,
  giltMat: THREE.Material,
  geometries: THREE.BufferGeometry[]
): THREE.Group {
  const crest = new THREE.Group();

  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(-0.95, 1.15);
  shieldShape.lineTo(0.95, 1.15);
  shieldShape.lineTo(0.95, 0.1);
  shieldShape.quadraticCurveTo(0.85, -0.75, 0, -1.15);
  shieldShape.quadraticCurveTo(-0.85, -0.75, -0.95, 0.1);
  shieldShape.closePath();
  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geometries.push(shieldGeo);
  const shield = new THREE.Mesh(shieldGeo, stoneTrimMat);
  shield.castShadow = true;
  crest.add(shield);

  const crownGeo = new THREE.CylinderGeometry(0.48, 0.58, 0.56, 12);
  geometries.push(crownGeo);
  const crown = new THREE.Mesh(crownGeo, giltMat);
  crown.position.set(0, 1.48, 0.18);
  crest.add(crown);

  const crownOrbGeo = new THREE.SphereGeometry(0.18, 10, 10);
  geometries.push(crownOrbGeo);
  const orb = new THREE.Mesh(crownOrbGeo, giltMat);
  orb.position.set(0, 1.84, 0.18);
  crest.add(orb);

  const supporterShape = new THREE.Shape();
  supporterShape.moveTo(0, -1.05);
  supporterShape.lineTo(0.65, -1.05);
  supporterShape.quadraticCurveTo(1.25, -0.35, 1.1, 0.75);
  supporterShape.quadraticCurveTo(0.75, 1.25, 0.25, 1.05);
  supporterShape.lineTo(0.05, 0.2);
  supporterShape.closePath();

  const supGeo = new THREE.ExtrudeGeometry(supporterShape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geometries.push(supGeo);

  const rightSup = new THREE.Mesh(supGeo, stoneTrimMat);
  rightSup.position.set(1.05, 0, 0);
  crest.add(rightSup);

  const leftSup = new THREE.Mesh(supGeo, stoneTrimMat);
  leftSup.scale.x = -1;
  leftSup.position.set(-1.05, 0, 0);
  crest.add(leftSup);

  const ribbonGeo = new THREE.BoxGeometry(4.4, 0.34, 0.26);
  geometries.push(ribbonGeo);
  const ribbon = new THREE.Mesh(ribbonGeo, stoneTrimMat);
  ribbon.position.set(0, -1.3, 0.12);
  crest.add(ribbon);

  return crest;
}

export function buildPalaceStructure(materials: PalaceMaterialLibrary): PalaceStructureResult {
  const geometries: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'BuckinghamPalaceStructure';

  const iter1Group = new THREE.Group();
  iter1Group.name = 'Iteration1_AccurateMapMassing';
  const iter2Group = new THREE.Group();
  iter2Group.name = 'Iteration2_OrderThreeArchesAndWindows';
  const iter3Group = new THREE.Group();
  iter3Group.name = 'Iteration3_RoofsAtticsPedimentsAndStandard';

  root.add(iter1Group, iter2Group, iter3Group);

  const {
    eastFrontWidth,
    eastFrontDepth,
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
    westPorticoWidth,
    westPorticoProjection,
    westFrontZStart,
    westFrontZEnd,
    bowRoomRadius,
    bowRoomCenterZ,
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
    floorHeights,
  } = PALACE_DIMS;

  const halfW = eastFrontWidth / 2; // 54
  const cornerCenterX = halfW - cornerPavilionWidth / 2; // 46.2

  // =========================================================================
  // ITERATION 1: HOLLOW STRUCTURAL SHELLS, OPEN ARCHWAYS & INTER-FLOOR SLABS
  // =========================================================================
  const shellLayout = computeBuildingShellLayout();

  const buildMergedShellMesh = (
    specs: BoxSpec[],
    mat: THREE.Material,
    useWorldAshlarUVs: boolean
  ): THREE.Mesh | null => {
    if (specs.length === 0) return null;
    const parts: THREE.BufferGeometry[] = [];
    for (const spec of specs) {
      const w = spec.maxX - spec.minX;
      const h = spec.maxY - spec.minY;
      const d = spec.maxZ - spec.minZ;
      if (w <= 0.001 || h <= 0.001 || d <= 0.001) continue;
      const cx = (spec.minX + spec.maxX) / 2;
      const cy = (spec.minY + spec.maxY) / 2;
      const cz = (spec.minZ + spec.maxZ) / 2;
      const geo = new THREE.BoxGeometry(w, h, d);
      geo.translate(cx, cy, cz);
      if (useWorldAshlarUVs) {
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const norm = geo.attributes.normal as THREE.BufferAttribute;
        const uv = geo.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) {
          const nx = Math.abs(norm.getX(i));
          const ny = Math.abs(norm.getY(i));
          const x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          if (nx > 0.5) {
            uv.setXY(i, z / 108, y / 22);
          } else if (ny > 0.5) {
            uv.setXY(i, x / 108, z / 22);
          } else {
            uv.setXY(i, x / 108, y / 22);
          }
        }
        uv.needsUpdate = true;
      }
      parts.push(geo);
    }
    if (parts.length === 0) return null;
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!merged) return null;
    geometries.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const portlandWalls = shellLayout.walls.filter((s) => s.material === 'portland');
  const bathWalls = shellLayout.walls.filter((s) => s.material !== 'portland');

  const shellBatches: Array<THREE.Mesh | null> = [
    buildMergedShellMesh(portlandWalls, materials.portlandStone, true),
    buildMergedShellMesh(bathWalls, materials.bathStone, true),
    buildMergedShellMesh(shellLayout.floorSlabs, materials.granitePaving, false),
    buildMergedShellMesh(shellLayout.ceilingSlabs, materials.bathStoneDark, false),
    buildMergedShellMesh(shellLayout.interiorWalls, materials.bathStone, true),
    buildMergedShellMesh(shellLayout.stairSteps, materials.portlandTrim, false),
    buildMergedShellMesh(shellLayout.stairRailings, materials.portlandRusticated, false),
  ];
  for (const batchMesh of shellBatches) {
    if (batchMesh) iter1Group.add(batchMesh);
  }

  // Hollow Semi-Circular Bow Room Rotunda with Open Garden Archway + 14 Real Window Openings
  const buildHollowArcWall = (
    innerR: number,
    outerR: number,
    startAng: number,
    endAng: number,
    height: number,
    yOffset = 0
  ): THREE.BufferGeometry => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, startAng, endAng, false);
    shape.lineTo(Math.cos(endAng) * innerR, Math.sin(endAng) * innerR);
    shape.absarc(0, 0, innerR, endAng, startAng, true);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      curveSegments: 12,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, yOffset, 0);
    return geo;
  };

  const bowGapRad = Math.asin(1.8 / (bowRoomRadius - 0.45));
  const winHalfAng = (1.65 * 0.46) / bowRoomRadius;
  const bowArcWindows = [0, 1, 2, 3, 4]
    .map((i) => {
      const slotAngle = Math.PI * 1.2 + (i / 4) * Math.PI * 0.6;
      const arcAngle = Math.PI * 2 - slotAngle; // Ascending: 0.2PI, 0.35PI, 0.5PI, 0.65PI, 0.8PI
      const halfSpan = i === 2 ? bowGapRad : winHalfAng;
      return { i, minA: arcAngle - halfSpan, maxA: arcAngle + halfSpan };
    })
    .sort((a, b) => a.minA - b.minA);

  const bowParts: THREE.BufferGeometry[] = [];
  let arcCursor = 0;
  for (const wBay of bowArcWindows) {
    if (wBay.minA > arcCursor + 0.005) {
      bowParts.push(buildHollowArcWall(bowRoomRadius - 0.9, bowRoomRadius, arcCursor, wBay.minA, 23.4, 0));
    }
    if (wBay.i === 2) {
      // Center bay: Open Garden Archway (0..4.6), Floor 2 Window (6.85..10.95), Floor 3 Window (12.8..15.8)
      for (const [y0, y1] of [
        [4.6, 6.85],
        [10.95, 12.8],
        [15.8, 23.4],
      ]) {
        bowParts.push(buildHollowArcWall(bowRoomRadius - 0.9, bowRoomRadius, wBay.minA, wBay.maxA, y1 - y0, y0));
      }
    } else {
      // Outer bays: Floors 1, 2, 3 windows open
      for (const [y0, y1] of [
        [0, 1.15],
        [5.05, 6.85],
        [10.95, 12.8],
        [15.8, 23.4],
      ]) {
        bowParts.push(buildHollowArcWall(bowRoomRadius - 0.9, bowRoomRadius, wBay.minA, wBay.maxA, y1 - y0, y0));
      }
    }
    arcCursor = wBay.maxA;
  }
  if (Math.PI > arcCursor + 0.005) {
    bowParts.push(buildHollowArcWall(bowRoomRadius - 0.9, bowRoomRadius, arcCursor, Math.PI, 23.4, 0));
  }
  const bowMergedGeo = mergeGeometries(bowParts, false);
  bowParts.forEach((p) => p.dispose());
  if (bowMergedGeo) {
    geometries.push(bowMergedGeo);
    const bowMesh = new THREE.Mesh(bowMergedGeo, materials.bathStone);
    bowMesh.position.set(0, 0, bowRoomCenterZ);
    bowMesh.castShadow = true;
    bowMesh.receiveShadow = true;
    iter1Group.add(bowMesh);
  }

  const bowSlabGeo = new THREE.CylinderGeometry(
    bowRoomRadius - 0.25,
    bowRoomRadius - 0.25,
    0.42,
    28,
    1,
    false,
    Math.PI * 0.5,
    Math.PI
  );
  geometries.push(bowSlabGeo);
  for (const fl of FLOOR_LEVELS) {
    const bowSlab = new THREE.Mesh(bowSlabGeo, materials.granitePaving);
    bowSlab.position.set(0, fl.slabTopY - 0.21, bowRoomCenterZ);
    bowSlab.castShadow = true;
    bowSlab.receiveShadow = true;
    iter1Group.add(bowSlab);
  }
  const bowCeilSlab = new THREE.Mesh(bowSlabGeo, materials.bathStoneDark);
  bowCeilSlab.position.set(0, 23.15, bowRoomCenterZ);
  bowCeilSlab.castShadow = true;
  bowCeilSlab.receiveShadow = true;
  iter1Group.add(bowCeilSlab);

  // Inner Grand Quadrangle Gravel Paving, Household Service Courtyard & South Screen Rear Alley Paving
  iter1Group.add(
    createBoxMesh(78, 0.08, 66, materials.quadrangleGravel, 0, 0.04, -46, geometries, false, true),
    createBoxMesh(38, 0.08, 43, materials.granitePaving, -72, 0.04, -43.5, geometries, false, true),
    createBoxMesh(30, 0.08, 4.2, materials.granitePaving, -68.5, 0.04, -8.5, geometries, false, true)
  );

  // Narrow projecting North-West corner tip wing visible on Google Map
  iter1Group.add(
    createBoxMesh(8, 9.2, 16, materials.bathStone, 66, 4.6, -110, geometries)
  );

  // West Garden Stone Terrace hugging Garden Facade, Corner Projections & Bow Room cleanly (no ballroom intrusion)
  const terraceArcR = 8.75;
  const notchAngle = Math.acos(3.25 / terraceArcR);
  const terraceShape = new THREE.Shape();
  terraceShape.moveTo(-54, 114);
  terraceShape.lineTo(46, 114);
  terraceShape.lineTo(46, 103.2);
  terraceShape.lineTo(33, 103.2);
  terraceShape.lineTo(33, 100);
  terraceShape.lineTo(terraceArcR, 100);
  terraceShape.absarc(0, 100, terraceArcR, 0, notchAngle, false);
  terraceShape.lineTo(3.25, 108.85);
  terraceShape.lineTo(-3.25, 108.85);
  terraceShape.absarc(0, 100, terraceArcR, Math.PI - notchAngle, Math.PI, false);
  terraceShape.lineTo(-33, 100);
  terraceShape.lineTo(-33, 103.2);
  terraceShape.lineTo(-54, 103.2);
  terraceShape.closePath();

  const westTerraceGeo = new THREE.ExtrudeGeometry(terraceShape, {
    depth: 1.8,
    bevelEnabled: false,
    curveSegments: 24,
  });
  westTerraceGeo.rotateX(-Math.PI / 2);
  geometries.push(westTerraceGeo);
  const westTerraceMesh = new THREE.Mesh(westTerraceGeo, materials.portlandTrim);
  westTerraceMesh.castShadow = true;
  westTerraceMesh.receiveShadow = true;
  iter1Group.add(westTerraceMesh);

  iter1Group.add(
    createBoxMesh(6.4, 0.6, 1.2, materials.portlandTrim, 0, 0.3, -107.0, geometries, false, true),
    createBoxMesh(6.4, 1.2, 1.25, materials.portlandTrim, 0, 0.6, -108.22, geometries, false, true)
  );
  for (let s = 0; s < 5; s++) {
    iter1Group.add(
      createBoxMesh(
        34 - s * 1.2,
        0.36,
        0.8,
        materials.portlandTrim,
        0,
        1.62 - s * 0.36,
        -114.4 - s * 0.85,
        geometries,
        false,
        true
      )
    );
  }

  // Stone Ground Water-Table Plinths (interrupted cleanly at all walkable archways & portals)
  const addPlinthSpan = (x0: number, x1: number, z: number, h = 0.55) => {
    iter1Group.add(
      createBoxMesh(x1 - x0, h, 0.45, materials.portlandTrim, (x0 + x1) / 2, h / 2, z, geometries)
    );
  };
  addPlinthSpan(-38.6, -27.1, 0.15);
  addPlinthSpan(-23.5, -12.0, 0.15);
  addPlinthSpan(12.0, 23.5, 0.15);
  addPlinthSpan(27.1, 38.6, 0.15);
  addPlinthSpan(-12.6, -1.8, centralPavilionProjection + 0.18);
  addPlinthSpan(1.8, 12.6, centralPavilionProjection + 0.18);
  iter1Group.add(
    createBoxMesh(southBallroomXEnd - southBallroomXStart + 0.8, 0.65, 0.45, materials.portlandTrim, -74, 0.325, southBallroomZEnd - 0.15, geometries),
    createBoxMesh(0.45, 0.65, southBallroomZStart - southBallroomZEnd + 0.8, materials.portlandTrim, southBallroomXStart - 0.15, 0.325, (southBallroomZStart + southBallroomZEnd) / 2, geometries)
  );
  for (const sign of [-1, 1]) {
    iter1Group.add(
      createBoxMesh(cornerPavilionWidth + 0.8, 0.55, 0.45, materials.portlandTrim, sign * cornerCenterX, 0.275, cornerPavilionProjection + 0.18, geometries)
    );
    const sMin = sign === -1 ? -(halfW + screenWingLength) : halfW;
    const sMax = sign === -1 ? -halfW : halfW + screenWingLength;
    const pCenter = sign * 68;
    addPlinthSpan(sMin, pCenter - 1.9, 0.15);
    addPlinthSpan(pCenter + 1.9, sMax, 0.15);
  }

  // =========================================================================
  // ITERATION 2: THREE SPACED ARCHES, COLONNADES, BALCONY & WINDOWS
  // =========================================================================

  const bays = computeEastFrontBays();

  const addBeltCourse = (y: number, h: number, proj: number) => {
    iter2Group.add(
      createBoxMesh(
        eastFrontWidth + 0.5,
        h,
        proj,
        materials.portlandTrim,
        0,
        y,
        proj / 2,
        geometries
      ),
      createBoxMesh(
        centralPavilionWidth + 0.6,
        h,
        proj,
        materials.portlandTrim,
        0,
        y,
        centralPavilionProjection + proj / 2,
        geometries
      )
    );
    for (const sign of [-1, 1]) {
      iter2Group.add(
        createBoxMesh(
          cornerPavilionWidth + 0.6,
          h,
          proj,
          materials.portlandTrim,
          sign * cornerCenterX,
          y,
          cornerPavilionProjection + proj / 2,
          geometries
        )
      );
    }
  };

  addBeltCourse(floorHeights.ground, 0.55, 0.45);
  addBeltCourse(17.4, 0.42, 0.38);

  // Rusticated Ground Floor & 3 Spaced Carriageway Arches (X = -25.3, 0, +25.3)
  const groundH = floorHeights.ground;
  for (const bay of bays) {
    if (bay.hasCarriageArch) {
      const archWidth = bay.x === 0 ? 3.1 : 2.75;
      const archHeight = bay.x === 0 ? 4.65 : 4.35;
      const archGeo = createArchSurroundGeometry(4.2, groundH, archWidth, archHeight, 0.55);
      geometries.push(archGeo);
      const archMesh = new THREE.Mesh(archGeo, materials.portlandRusticated);
      archMesh.position.set(bay.x, 0, bay.z);
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      iter2Group.add(archMesh);

      iter2Group.add(
        // Open carriageway archway with prominent carved keystone seated flush above crown
        createBoxMesh(0.62, 0.72, 0.42, materials.portlandTrim, bay.x, archHeight + 0.34, bay.z + 0.36, geometries)
      );
    } else {
      const archGeo = createArchSurroundGeometry(4.0, groundH, 1.75, 3.65, 0.42);
      geometries.push(archGeo);
      const archMesh = new THREE.Mesh(archGeo, materials.portlandRusticated);
      archMesh.position.set(bay.x, 0, bay.z);
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;
      iter2Group.add(archMesh);
    }
  }

  // North & South Screen Wing Colonnade Portals (centered at X = ±68)
  const screenColGeo = new THREE.CylinderGeometry(0.32, 0.36, 6.8, 12);
  const roundelGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.24, 16);
  roundelGeo.rotateX(Math.PI / 2);
  geometries.push(screenColGeo, roundelGeo);
  for (const sign of [-1, 1]) {
    const portalX = sign * 68;
    iter2Group.add(
      createBoxMesh(0.55, 0.72, 0.32, materials.portlandTrim, portalX, 5.42, 0.2, geometries),
      // Molded colonnade architrave & portal surround pilasters
      createBoxMesh(screenWingLength + 0.3, 0.42, 0.48, materials.portlandTrim, portalX, 6.82, 0.18, geometries),
      createBoxMesh(0.65, 6.8, 0.42, materials.portlandTrim, portalX - 1.95, 3.4, 0.16, geometries),
      createBoxMesh(0.65, 6.8, 0.42, materials.portlandTrim, portalX + 1.95, 3.4, 0.16, geometries),
      // Screen Wing bronze lantern sconces flanking portal
      createBoxMesh(0.35, 0.65, 0.35, materials.lanternGlow, portalX - 2.0, 4.1, 0.45, geometries, false, false),
      createBoxMesh(0.35, 0.65, 0.35, materials.lanternGlow, portalX + 2.0, 4.1, 0.45, geometries, false, false)
    );
    for (const rx of [-3.8, 3.8]) {
      const roundel = new THREE.Mesh(roundelGeo, materials.portlandTrim);
      roundel.position.set(portalX + rx, 5.9, 0.14);
      iter2Group.add(roundel);
    }
    for (const dx of [-12.2, -11.2, -8.5, -5.2, -2.4, 2.4, 5.2, 8.5, 11.2, 12.2]) {
      const col = new THREE.Mesh(screenColGeo, materials.portlandTrim);
      col.position.set(portalX + dx, 3.4, 0.32);
      col.castShadow = true;
      iter2Group.add(col);
    }
  }

  // Quadrangle King's Portico Glazed Porte-Cochere, Brackets & Flanking Courtyard Verandas
  iter2Group.add(
    createBoxMesh(12.8, 0.16, 4.2, materials.wroughtIron, 0, 4.88, PALACE_DIMS.westPorticoZ + 2.1, geometries),
    createBoxMesh(12.2, 0.12, 3.8, materials.windowGlass, 0, 4.98, PALACE_DIMS.westPorticoZ + 2.05, geometries, false, true)
  );
  for (const bx of [-5.8, -2.0, 2.0, 5.8]) {
    iter2Group.add(
      createBoxMesh(0.16, 0.9, 3.6, materials.wroughtIron, bx, 4.42, PALACE_DIMS.westPorticoZ + 1.85, geometries),
      createBoxMesh(0.36, 0.55, 0.36, materials.lanternGlow, bx, 4.35, PALACE_DIMS.westPorticoZ + 3.6, geometries, false, false)
    );
  }
  const verandaPostGeo = new THREE.CylinderGeometry(0.11, 0.13, 4.55, 8);
  geometries.push(verandaPostGeo);
  const verandaPosts: Array<[number, number]> = [];
  for (const sign of [-1, 1]) {
    iter2Group.add(
      createBoxMesh(2.6, 0.18, 48, materials.slateRoof, sign * 36.7, 4.65, -42, geometries, true, true),
      createBoxMesh(0.28, 0.25, 48, materials.wroughtIron, sign * 35.4, 4.55, -42, geometries)
    );
    for (let vz = -64; vz <= -20; vz += 4.4) {
      verandaPosts.push([sign * 35.4, vz]);
    }
  }
  const verandaPostInst = new THREE.InstancedMesh(verandaPostGeo, materials.wroughtIron, verandaPosts.length);
  const vDummy = new THREE.Object3D();
  verandaPosts.forEach(([vx, vz], idx) => {
    vDummy.position.set(vx, 2.275, vz);
    vDummy.updateMatrix();
    verandaPostInst.setMatrixAt(idx, vDummy.matrix);
  });
  verandaPostInst.castShadow = true;
  verandaPostInst.instanceMatrix.needsUpdate = true;
  verandaPostInst.computeBoundingSphere();
  iter2Group.add(verandaPostInst);

  // Giant-Order Fluted Corinthian Pilasters & Engaged Columns
  const pilasterH = 11.4;
  const pilasterShaftGeo = new THREE.BoxGeometry(0.86, pilasterH, 0.46);
  const pilasterBaseGeo = new THREE.BoxGeometry(1.12, 0.55, 0.62);
  const capitalGeo = createCorinthianCapitalGeometry();
  const columnShaftGeo = new THREE.CylinderGeometry(0.42, 0.48, pilasterH, 14);
  geometries.push(pilasterShaftGeo, pilasterBaseGeo, capitalGeo, columnShaftGeo);

  const pilasterPositions: Array<{ x: number; z: number; isColumn: boolean }> = [];

  for (const [idx, x] of [-11.3, -6.4, -2.12, 2.12, 6.4, 11.3].entries()) {
    pilasterPositions.push({
      x,
      z: centralPavilionProjection + 0.15,
      isColumn: idx >= 1 && idx <= 4,
    });
  }
  for (const sign of [-1, 1]) {
    const cx = sign * cornerCenterX;
    for (const offset of [-6.8, -2.15, 2.15, 6.8]) {
      pilasterPositions.push({
        x: cx + offset,
        z: cornerPavilionProjection + 0.15,
        isColumn: Math.abs(offset) < 3,
      });
    }
  }
  for (const sign of [-1, 1]) {
    const start = sign === -1 ? -37.9 : 12.7;
    const end = sign === -1 ? -12.7 : 37.9;
    for (let i = 0; i <= 7; i++) {
      pilasterPositions.push({ x: start + ((end - start) * i) / 7, z: 0.12, isColumn: false });
    }
  }

  // Bow Room Curved Colonnade + West Garden Flanking Pilasters (centered around 1.5*PI facing -Z garden)
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI * 1.12 + (i / 5) * Math.PI * 0.76;
    pilasterPositions.push({
      x: Math.cos(angle) * (bowRoomRadius + 0.32),
      z: bowRoomCenterZ + Math.sin(angle) * (bowRoomRadius + 0.32),
      isColumn: true,
    });
  }
  for (let i = -10; i <= 9; i++) {
    if (i >= -3 && i <= 2) continue;
    pilasterPositions.push({ x: (i + 0.5) * 4.7, z: westFrontZEnd - 0.15, isColumn: false });
  }

  // Quadrangle King's Entrance Portico (6 tall columns facing East into courtyard at Z = -65)
  for (let i = 0; i < 6; i++) {
    pilasterPositions.push({
      x: -7.5 + i * 3.0,
      z: PALACE_DIMS.westPorticoZ + 0.25,
      isColumn: true,
    });
  }
  // West Quadrangle Wing Pilasters flanking King's Portico + Ballroom Garden Pilasters
  for (const qpx of [-31.2, -21.6, -12.0, 12.0, 21.6, 31.2]) {
    pilasterPositions.push({ x: qpx, z: -77.82, isColumn: false });
  }
  for (let bx = -92; bx <= -56; bx += 7.2) {
    const isBay = bx >= -84 && bx <= -64;
    pilasterPositions.push({
      x: bx,
      z: isBay ? southBallroomZEnd - 5.12 : southBallroomZEnd - 0.14,
      isColumn: false,
    });
  }
  // Quadrangle King's Portico Ground Floor Arches are open portals into the West Spine (no solid blocker)

  // Stepped Rusticated Stone Corner Quoins on Central & Corner Pavilions
  const quoinGeo = new THREE.BoxGeometry(0.68, 0.42, 0.42);
  geometries.push(quoinGeo);
  const quoinCoords: Array<[number, number, number]> = [];
  for (let qy = 6.6; qy <= 21.2; qy += 0.95) {
    for (const qx of [-12.05, 12.05]) {
      quoinCoords.push([qx, qy, centralPavilionProjection + 0.08]);
    }
    for (const qx of [-53.95, -38.45, 38.45, 53.95]) {
      quoinCoords.push([qx, qy, cornerPavilionProjection + 0.08]);
    }
  }
  const quoinInst = new THREE.InstancedMesh(quoinGeo, materials.portlandTrim, quoinCoords.length);
  const qDummy = new THREE.Object3D();
  quoinCoords.forEach(([qx, qy, qz], idx) => {
    qDummy.position.set(qx, qy, qz);
    qDummy.scale.set(idx % 2 === 0 ? 1.15 : 0.78, 1, 1);
    qDummy.updateMatrix();
    quoinInst.setMatrixAt(idx, qDummy.matrix);
  });
  quoinInst.castShadow = true;
  quoinInst.instanceMatrix.needsUpdate = true;
  quoinInst.computeBoundingSphere();
  iter2Group.add(quoinInst);

  // Ballroom West/South Belt Courses & King's Gallery Doric Entrance Portico (facing Buckingham Gate)
  const ballW = southBallroomXEnd - southBallroomXStart;
  iter2Group.add(
    createBoxMesh(ballW + 0.6, 0.48, 0.42, materials.portlandTrim, -74, 6.2, southBallroomZEnd - 0.15, geometries),
    createBoxMesh(ballW + 0.6, 0.55, 0.45, materials.portlandTrim, -74, 18.8, southBallroomZEnd - 0.15, geometries),
    // King's Gallery Portico Pedestal, Entablature & Doric Columns at X = -128.4, Z = -33
    createBoxMesh(2.4, 0.6, 11.5, materials.portlandTrim, kingsGalleryXStart - 1.1, 0.3, -33, geometries),
    createBoxMesh(2.2, 0.85, 11.2, materials.portlandTrim, kingsGalleryXStart - 1.0, 9.6, -33, geometries)
  );
  const doricColGeo = new THREE.CylinderGeometry(0.32, 0.38, 8.6, 12);
  geometries.push(doricColGeo);
  for (const dz of [-37.2, -34.4, -31.6, -28.8]) {
    const col = new THREE.Mesh(doricColGeo, materials.portlandTrim);
    col.position.set(kingsGalleryXStart - 1.35, 4.9, dz);
    col.castShadow = true;
    iter2Group.add(col);
  }
  const kgPedGeo = createPedimentGeometry(11.4, 2.3, 1.8);
  kgPedGeo.rotateY(-Math.PI / 2);
  geometries.push(kgPedGeo);
  const kgPed = new THREE.Mesh(kgPedGeo, materials.portlandTrim);
  kgPed.position.set(kingsGalleryXStart - 1.0, 10.02, -33);
  iter2Group.add(kgPed);

  // Decorative Juliette Stone Balustrade Aprons under Piano Nobile Flanking Bays (East Front)
  const apronGeo = new THREE.BoxGeometry(1.9, 0.52, 0.22);
  geometries.push(apronGeo);
  for (const bay of bays) {
    if (!bay.hasBalconyDoor && bay.pedimentType !== 'none') {
      const apron = new THREE.Mesh(apronGeo, materials.portlandTrim);
      apron.position.set(bay.x, 6.46, bay.z + 0.22);
      iter2Group.add(apron);
    }
  }

  const pilasterShaftInst = new THREE.InstancedMesh(
    pilasterShaftGeo,
    materials.portlandTrim,
    pilasterPositions.length
  );
  const pilasterBaseInst = new THREE.InstancedMesh(
    pilasterBaseGeo,
    materials.portlandTrim,
    pilasterPositions.length
  );
  const capitalInst = new THREE.InstancedMesh(
    capitalGeo,
    materials.portlandTrim,
    pilasterPositions.length
  );
  const columnCount = pilasterPositions.filter((p) => p.isColumn).length;
  const engagedColInst = new THREE.InstancedMesh(
    columnShaftGeo,
    materials.portlandTrim,
    Math.max(1, columnCount)
  );

  const dummy = new THREE.Object3D();
  let colIdx = 0;
  pilasterPositions.forEach((p, idx) => {
    dummy.position.set(p.x, floorHeights.ground + 0.28, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pilasterBaseInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, floorHeights.ground + 0.55 + pilasterH / 2, p.z);
    dummy.updateMatrix();
    pilasterShaftInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, floorHeights.ground + 0.5 + pilasterH, p.z);
    dummy.updateMatrix();
    capitalInst.setMatrixAt(idx, dummy.matrix);

    if (p.isColumn) {
      const zSign = p.z > -72 ? (p.z < -50 ? 0.25 : 0.25) : -0.25;
      dummy.position.set(p.x, floorHeights.ground + 0.55 + pilasterH / 2, p.z + zSign);
      dummy.updateMatrix();
      engagedColInst.setMatrixAt(colIdx++, dummy.matrix);
    }
  });

  for (const inst of [pilasterShaftInst, pilasterBaseInst, capitalInst, engagedColInst]) {
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    iter2Group.add(inst);
  }

  // THE ROYAL BALCONY
  const balconyGroup = new THREE.Group();
  const balconyWidth = 14.2;
  const balconyDepth = 2.35;
  const balconyY = 6.0;
  const balconyZ = centralPavilionProjection + balconyDepth / 2;

  balconyGroup.add(
    createBoxMesh(
      balconyWidth,
      0.42,
      balconyDepth,
      materials.portlandTrim,
      0,
      balconyY,
      balconyZ,
      geometries
    )
  );

  const bracketGeo = createConsoleBracketGeometry();
  geometries.push(bracketGeo);
  for (const bx of [-6.0, -2.12, 2.12, 6.0]) {
    const bracket = new THREE.Mesh(bracketGeo, materials.portlandTrim);
    bracket.rotation.y = -Math.PI / 2;
    bracket.position.set(bx + 0.19, balconyY - 1.45, centralPavilionProjection);
    bracket.castShadow = true;
    balconyGroup.add(bracket);
  }

  const railH = 1.15;
  balconyGroup.add(
    createBoxMesh(
      balconyWidth,
      0.1,
      0.14,
      materials.wroughtIron,
      0,
      balconyY + 0.21 + railH,
      centralPavilionProjection + balconyDepth - 0.08,
      geometries
    ),
    createBoxMesh(
      balconyWidth,
      0.08,
      0.1,
      materials.giltGold,
      0,
      balconyY + 0.21 + railH - 0.22,
      centralPavilionProjection + balconyDepth - 0.08,
      geometries
    )
  );

  const barGeo = new THREE.CylinderGeometry(0.032, 0.032, railH, 6);
  geometries.push(barGeo);
  const barPositions: Array<[number, number]> = [];
  for (let bx = -balconyWidth / 2 + 0.25; bx <= balconyWidth / 2 - 0.25; bx += 0.35) {
    barPositions.push([bx, centralPavilionProjection + balconyDepth - 0.08]);
  }
  for (let bz = centralPavilionProjection + 0.2; bz < centralPavilionProjection + balconyDepth - 0.15; bz += 0.35) {
    barPositions.push([-balconyWidth / 2 + 0.08, bz]);
    barPositions.push([balconyWidth / 2 - 0.08, bz]);
  }
  const balconyBars = new THREE.InstancedMesh(barGeo, materials.wroughtIron, barPositions.length);
  barPositions.forEach(([bx, bz], i) => {
    dummy.position.set(bx, balconyY + 0.21 + railH / 2, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    balconyBars.setMatrixAt(i, dummy.matrix);
  });
  balconyBars.instanceMatrix.needsUpdate = true;
  balconyBars.computeBoundingSphere();
  balconyGroup.add(balconyBars);

  balconyGroup.add(
    createBoxMesh(
      1.6,
      0.7,
      0.18,
      materials.giltGold,
      0,
      balconyY + 0.78,
      centralPavilionProjection + balconyDepth - 0.02,
      geometries
    )
  );
  iter2Group.add(balconyGroup);

  // INSTANCED HOLLOW SASH WINDOWS WITH TRANSPARENT GLASS ACROSS ALL WINGS
  const windowSlots = computePalaceWindowSlots();

  const createHollowRectFrameGeo = (
    outerW: number,
    outerH: number,
    innerW: number,
    innerH: number,
    depth: number,
    zCenter: number
  ): THREE.BufferGeometry => {
    const sideW = (outerW - innerW) / 2;
    const barH = (outerH - innerH) / 2;
    const left = new THREE.BoxGeometry(sideW, outerH, depth);
    left.translate(-innerW / 2 - sideW / 2, 0, zCenter);
    const right = new THREE.BoxGeometry(sideW, outerH, depth);
    right.translate(innerW / 2 + sideW / 2, 0, zCenter);
    const top = new THREE.BoxGeometry(innerW, barH, depth);
    top.translate(0, innerH / 2 + barH / 2, zCenter);
    const bottom = new THREE.BoxGeometry(innerW, barH, depth);
    bottom.translate(0, -innerH / 2 - barH / 2, zCenter);
    const merged = mergeGeometries([left, right, top, bottom], false)!;
    left.dispose();
    right.dispose();
    top.dispose();
    bottom.dispose();
    return merged;
  };

  // Hollow stone architrave surround & deep-reveal hollow timber sash frame (open center!)
  const unitArchitraveGeo = createHollowRectFrameGeo(1.16, 1.08, 0.94, 0.94, 0.22, 0.04);
  const unitFrameGeo = createHollowRectFrameGeo(0.98, 0.98, 0.86, 0.88, 0.94, -0.45);
  const unitGlassGeo = new THREE.PlaneGeometry(0.88, 0.9);
  const unitSillGeo = new THREE.BoxGeometry(1.22, 0.15, 1.04);
  const unitMuntinHGeo = new THREE.BoxGeometry(0.86, 0.04, 0.05);
  const unitMuntinVGeo = new THREE.BoxGeometry(0.04, 0.88, 0.05);
  const triPedGeo = createPedimentGeometry(2.35, 0.72, 0.34);
  const segPedGeo = new THREE.CylinderGeometry(1.12, 1.12, 0.32, 12, 1, false, Math.PI / 2, Math.PI);
  segPedGeo.rotateX(Math.PI / 2);
  geometries.push(
    unitArchitraveGeo,
    unitFrameGeo,
    unitGlassGeo,
    unitSillGeo,
    unitMuntinHGeo,
    unitMuntinVGeo,
    triPedGeo,
    segPedGeo
  );

  const count = windowSlots.length;
  const architraveInst = new THREE.InstancedMesh(unitArchitraveGeo, materials.portlandTrim, count);
  const frameInst = new THREE.InstancedMesh(unitFrameGeo, materials.windowFrame, count);
  const glassInst = new THREE.InstancedMesh(unitGlassGeo, materials.windowGlass, count);
  const sillInst = new THREE.InstancedMesh(unitSillGeo, materials.portlandTrim, count);
  const muntinHUpperInst = new THREE.InstancedMesh(unitMuntinHGeo, materials.windowFrame, count);
  const muntinHLowerInst = new THREE.InstancedMesh(unitMuntinHGeo, materials.windowFrame, count);
  const muntinVInst = new THREE.InstancedMesh(unitMuntinVGeo, materials.windowFrame, count);

  const triSlots = windowSlots.filter((s) => s.pediment === 'triangular');
  const segSlots = windowSlots.filter((s) => s.pediment === 'segmental');
  const triPedInst = new THREE.InstancedMesh(
    triPedGeo,
    materials.portlandTrim,
    Math.max(1, triSlots.length)
  );
  const segPedInst = new THREE.InstancedMesh(
    segPedGeo,
    materials.portlandTrim,
    Math.max(1, segSlots.length)
  );

  const offsetVec = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  let triIdx = 0;
  let segIdx = 0;

  windowSlots.forEach((slot, i) => {
    dummy.position.set(slot.x, slot.y, slot.z);
    dummy.rotation.set(0, slot.rotY, 0);
    dummy.scale.set(slot.w, slot.h, 1);
    dummy.updateMatrix();
    architraveInst.setMatrixAt(i, dummy.matrix);
    frameInst.setMatrixAt(i, dummy.matrix);

    offsetVec.set(0, 0, -0.22).applyAxisAngle(yAxis, slot.rotY);
    dummy.position.set(slot.x + offsetVec.x, slot.y, slot.z + offsetVec.z);
    dummy.scale.set(slot.w, slot.h, 1);
    dummy.updateMatrix();
    glassInst.setMatrixAt(i, dummy.matrix);

    offsetVec.set(0, 0, -0.34).applyAxisAngle(yAxis, slot.rotY);
    dummy.position.set(slot.x + offsetVec.x, slot.y - slot.h / 2 - 0.05, slot.z + offsetVec.z);
    dummy.scale.set(slot.w, 1, 1);
    dummy.updateMatrix();
    sillInst.setMatrixAt(i, dummy.matrix);

    offsetVec.set(0, 0, -0.2).applyAxisAngle(yAxis, slot.rotY);
    dummy.position.set(slot.x + offsetVec.x, slot.y + slot.h * 0.14, slot.z + offsetVec.z);
    dummy.scale.set(slot.w, 1, 1);
    dummy.updateMatrix();
    muntinHUpperInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(slot.x + offsetVec.x, slot.y - slot.h * 0.16, slot.z + offsetVec.z);
    dummy.scale.set(slot.w, 1, 1);
    dummy.updateMatrix();
    muntinHLowerInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(slot.x + offsetVec.x, slot.y, slot.z + offsetVec.z);
    dummy.scale.set(1, slot.h, 1);
    dummy.updateMatrix();
    muntinVInst.setMatrixAt(i, dummy.matrix);

    if (slot.pediment === 'triangular') {
      offsetVec.set(0, 0, 0.12).applyAxisAngle(yAxis, slot.rotY);
      dummy.position.set(slot.x + offsetVec.x, slot.y + slot.h / 2 + 0.18, slot.z + offsetVec.z);
      dummy.rotation.set(0, slot.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      triPedInst.setMatrixAt(triIdx++, dummy.matrix);
    } else if (slot.pediment === 'segmental') {
      offsetVec.set(0, 0, 0.12).applyAxisAngle(yAxis, slot.rotY);
      dummy.position.set(slot.x + offsetVec.x, slot.y + slot.h / 2 + 0.12, slot.z + offsetVec.z);
      dummy.rotation.set(0, slot.rotY, 0);
      dummy.scale.set(1.0, 0.48, 1.0);
      dummy.updateMatrix();
      segPedInst.setMatrixAt(segIdx++, dummy.matrix);
    }
  });

  for (const inst of [
    architraveInst,
    frameInst,
    glassInst,
    sillInst,
    muntinHUpperInst,
    muntinHLowerInst,
    muntinVInst,
    triPedInst,
    segPedInst,
  ]) {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    iter2Group.add(inst);
  }

  // =========================================================================
  // ITERATION 3: ENTABLATURE, ATTICS, PEDIMENTS, ROOFS & ROYAL STANDARD
  // =========================================================================

  const corniceY = floorHeights.corniceBase;
  iter3Group.add(
    createBoxMesh(eastFrontWidth + 1.8, 0.95, 1.5, materials.portlandTrim, 0, corniceY, 0.55, geometries),
    createBoxMesh(
      centralPavilionWidth + 1.8,
      1.05,
      1.6,
      materials.portlandTrim,
      0,
      corniceY + 0.2,
      centralPavilionProjection + 0.65,
      geometries
    )
  );
  for (const sign of [-1, 1]) {
    iter3Group.add(
      createBoxMesh(
        cornerPavilionWidth + 1.6,
        1.0,
        1.55,
        materials.portlandTrim,
        sign * cornerCenterX,
        corniceY + 0.1,
        cornerPavilionProjection + 0.55,
        geometries
      ),
      // Screen Wing Cornice
      createBoxMesh(
        screenWingLength + 0.6,
        0.65,
        screenWingDepth + 0.6,
        materials.portlandTrim,
        sign * (halfW + screenWingLength / 2),
        screenWingHeight - 0.1,
        -screenWingDepth / 2,
        geometries
      )
    );
  }

  // Classical Cornice Modillion Dentil Brackets along East Front
  const modillionGeo = new THREE.BoxGeometry(0.28, 0.34, 0.62);
  geometries.push(modillionGeo);
  const modXs: number[] = [];
  for (let mx = -53; mx <= 53; mx += 1.45) {
    modXs.push(mx);
  }
  const modInst = new THREE.InstancedMesh(modillionGeo, materials.portlandTrim, modXs.length);
  modXs.forEach((mx, i) => {
    const mz =
      Math.abs(mx) <= centralPavilionWidth / 2
        ? centralPavilionProjection + 0.9
        : Math.abs(mx) >= halfW - cornerPavilionWidth
          ? cornerPavilionProjection + 0.8
          : 0.78;
    const my =
      Math.abs(mx) <= centralPavilionWidth / 2
        ? corniceY - 0.35
        : Math.abs(mx) >= halfW - cornerPavilionWidth
          ? corniceY - 0.42
          : corniceY - 0.52;
    dummy.position.set(mx, my, mz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    modInst.setMatrixAt(i, dummy.matrix);
  });
  modInst.instanceMatrix.needsUpdate = true;
  modInst.computeBoundingSphere();
  iter3Group.add(modInst);

  // 4 Prominent Rooftop Attic Blocks + Screen Wing Portal Crests seen in Aerial Photo!
  const urnGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.32, 0),
      new THREE.Vector2(0.18, 0.25),
      new THREE.Vector2(0.42, 0.65),
      new THREE.Vector2(0.22, 0.95),
      new THREE.Vector2(0.34, 1.15),
      new THREE.Vector2(0.01, 1.2),
    ],
    10
  );
  geometries.push(urnGeo);

  for (const sign of [-1, 1]) {
    // Central Pavilion twin raised rooftop attic piers + crowning stone urns
    iter3Group.add(
      createBoxMesh(4.4, 2.8, 5.2, materials.portlandStone, sign * 10.2, 26.8, -1.6, geometries),
      createBoxMesh(4.9, 0.4, 5.6, materials.portlandTrim, sign * 10.2, 28.4, -1.6, geometries)
    );
    const urn = new THREE.Mesh(urnGeo, materials.portlandTrim);
    urn.position.set(sign * 10.2, 28.6, -1.2);
    iter3Group.add(urn);

    // Corner Pavilion raised rooftop attic blocks + low slate mansard cap
    iter3Group.add(
      createBoxMesh(10.8, 2.2, 5.4, materials.portlandStone, sign * cornerCenterX, 25.9, -1.4, geometries),
      createBoxMesh(11.4, 0.38, 5.8, materials.portlandTrim, sign * cornerCenterX, 27.15, -1.4, geometries),
      createBoxMesh(9.4, 0.9, 4.2, materials.slateRoof, sign * cornerCenterX, 27.7, -1.6, geometries)
    );

    // Raised stepped attic crest & stone urns over Ambassador's & Privy Purse Screen Wing Portals (X = ±68)
    iter3Group.add(
      createBoxMesh(8.4, 1.45, 1.2, materials.portlandStone, sign * 68, screenWingHeight + 1.4, -0.35, geometries),
      createBoxMesh(9.0, 0.32, 1.45, materials.portlandTrim, sign * 68, screenWingHeight + 2.25, -0.35, geometries)
    );
    for (const ux of [-3.6, 3.6]) {
      const wingUrn = new THREE.Mesh(urnGeo, materials.portlandTrim);
      wingUrn.scale.setScalar(0.72);
      wingUrn.position.set(sign * 68 + ux, screenWingHeight + 2.4, -0.35);
      iter3Group.add(wingUrn);
    }
  }

  // Balustrade Parapets
  const balusterGeo = createBalusterGeometry();
  geometries.push(balusterGeo);
  const balusterPositions: Array<[number, number, number]> = [];
  const addBalustradeRun = (x0: number, x1: number, y: number, z: number) => {
    const len = Math.abs(x1 - x0);
    iter3Group.add(
      createBoxMesh(len, 0.24, 0.52, materials.portlandTrim, (x0 + x1) / 2, y + 1.48, z, geometries)
    );
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    for (let bx = minX + 0.45; bx <= maxX - 0.45; bx += 0.72) {
      balusterPositions.push([bx, y, z]);
    }
  };

  addBalustradeRun(-38.2, -12.4, eastFrontHeight, -0.35);
  addBalustradeRun(12.4, 38.2, eastFrontHeight, -0.35);
  addBalustradeRun(-12.0, 12.0, centralPavilionHeight, centralPavilionProjection - 0.35);
  addBalustradeRun(-53.8, -38.8, cornerPavilionHeight, cornerPavilionProjection - 0.35);
  addBalustradeRun(38.8, 53.8, cornerPavilionHeight, cornerPavilionProjection - 0.35);
  addBalustradeRun(-81.6, -54.4, screenWingHeight + 0.2, -0.25);
  addBalustradeRun(54.4, 81.6, screenWingHeight + 0.2, -0.25);
  addBalustradeRun(-53.8, -9.5, 24.5, westFrontZEnd + 0.35);
  addBalustradeRun(9.5, 53.8, 24.5, westFrontZEnd + 0.35);
  // South Ballroom, Service Wing & King's Gallery Parapets + West Quadrangle Courtyard Parapet
  addBalustradeRun(-93.6, -54.4, 23.6, southBallroomZEnd + 0.35);
  addBalustradeRun(-84.6, -63.4, 23.0, southBallroomZEnd - 4.65);
  addBalustradeRun(-127.6, -104.2, 14.4, kingsGalleryZStart - 0.35);
  addBalustradeRun(-37.5, -10.5, 24.5, -77.65);
  addBalustradeRun(10.5, 37.5, 24.5, -77.65);

  // Curved Balustrade & Cornice Ring atop Bow Room Drum (Z = -100, R = 11.5)
  for (let i = 0; i < 24; i++) {
    const ang = Math.PI * 1.06 + (i / 23) * Math.PI * 0.88;
    balusterPositions.push([
      Math.cos(ang) * (bowRoomRadius + 0.18),
      23.4,
      bowRoomCenterZ + Math.sin(ang) * (bowRoomRadius + 0.18),
    ]);
  }
  const bowCorniceGeo = new THREE.CylinderGeometry(bowRoomRadius + 0.55, bowRoomRadius + 0.35, 0.65, 28, 1, false, Math.PI * 0.5, Math.PI);
  geometries.push(bowCorniceGeo);
  const bowCornice = new THREE.Mesh(bowCorniceGeo, materials.portlandTrim);
  bowCornice.position.set(0, 23.1, bowRoomCenterZ);
  iter3Group.add(bowCornice);

  // West Garden Terrace Balustrade Urns flanking the Grand Stairs
  for (const ux of [-17.5, 17.5]) {
    const terraceUrn = new THREE.Mesh(urnGeo, materials.portlandTrim);
    terraceUrn.scale.setScalar(1.15);
    terraceUrn.position.set(ux, 1.8, -113.6);
    iter3Group.add(terraceUrn);
  }

  const balusterInst = new THREE.InstancedMesh(
    balusterGeo,
    materials.portlandTrim,
    balusterPositions.length
  );
  balusterPositions.forEach(([bx, by, bz], idx) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    balusterInst.setMatrixAt(idx, dummy.matrix);
  });
  balusterInst.castShadow = true;
  balusterInst.instanceMatrix.needsUpdate = true;
  balusterInst.computeBoundingSphere();
  iter3Group.add(balusterInst);

  // Aston Webb's Central Triangular Pediment & Royal Coat of Arms
  const mainPedimentGeo = createPedimentGeometry(21.2, 4.15, 1.45);
  geometries.push(mainPedimentGeo);
  const mainPediment = new THREE.Mesh(mainPedimentGeo, materials.portlandTrim);
  mainPediment.position.set(0, centralPavilionHeight + 1.15, centralPavilionProjection - 0.15);
  mainPediment.castShadow = true;
  iter3Group.add(mainPediment);

  const tympGeo = createPedimentGeometry(18.0, 3.35, 0.28);
  geometries.push(tympGeo);
  const tympanum = new THREE.Mesh(tympGeo, materials.portlandRusticated);
  tympanum.position.set(0, centralPavilionHeight + 1.35, centralPavilionProjection + 0.56);
  iter3Group.add(tympanum);

  const coatOfArms = createRoyalCoatOfArmsRelief(
    materials.portlandTrim,
    materials.giltGold,
    geometries
  );
  coatOfArms.scale.setScalar(1.02);
  coatOfArms.position.set(0, centralPavilionHeight + 2.55, centralPavilionProjection + 0.8);
  iter3Group.add(coatOfArms);

  // Twin Corner Pavilion Triangular Pediments & Sculpted Cartouches (X = ±46.2, matching aerial photo!)
  const cornerPedGeo = createPedimentGeometry(15.2, 3.05, 1.25);
  const cornerTympGeo = createPedimentGeometry(12.6, 2.35, 0.24);
  const cartoucheGeo = new THREE.CylinderGeometry(0.92, 0.92, 0.28, 16);
  cartoucheGeo.rotateX(Math.PI / 2);
  geometries.push(cornerPedGeo, cornerTympGeo, cartoucheGeo);
  for (const sign of [-1, 1]) {
    const cPed = new THREE.Mesh(cornerPedGeo, materials.portlandTrim);
    cPed.position.set(sign * cornerCenterX, cornerPavilionHeight + 1.1, cornerPavilionProjection - 0.1);
    cPed.castShadow = true;
    const cTymp = new THREE.Mesh(cornerTympGeo, materials.portlandRusticated);
    cTymp.position.set(sign * cornerCenterX, cornerPavilionHeight + 1.25, cornerPavilionProjection + 0.5);
    const cMedallion = new THREE.Mesh(cartoucheGeo, materials.portlandTrim);
    cMedallion.position.set(sign * cornerCenterX, cornerPavilionHeight + 2.15, cornerPavilionProjection + 0.66);
    iter3Group.add(cPed, cTymp, cMedallion);
  }

  // Quadrangle King's Portico Entablature + Triangular Pediment (visible in center of courtyard in photo!)
  iter3Group.add(
    createBoxMesh(
      20.6,
      0.9,
      13.8,
      materials.portlandTrim,
      0,
      17.65,
      PALACE_DIMS.westPorticoZ - 6.4,
      geometries
    )
  );
  const porticoPedGeo = createPedimentGeometry(20.0, 3.8, 12.8);
  geometries.push(porticoPedGeo);
  const porticoPediment = new THREE.Mesh(porticoPedGeo, materials.bathStoneDark);
  porticoPediment.position.set(0, 18.1, PALACE_DIMS.westPorticoZ - 6.1);
  porticoPediment.castShadow = true;
  iter3Group.add(porticoPediment);

  // North-West Conservatory West-facing Temple Portico Base Plinth, Columns & Pediment
  iter3Group.add(
    createBoxMesh(17.5, 4.4, 2.2, materials.portlandRusticated, 64, 2.2, northConservatoryZEnd - 0.55, geometries)
  );
  const consColGeo = new THREE.CylinderGeometry(0.36, 0.42, 9.6, 12);
  geometries.push(consColGeo);
  for (const cx of [58, 62, 66, 70]) {
    const col = new THREE.Mesh(consColGeo, materials.portlandTrim);
    col.position.set(cx, 9.2, northConservatoryZEnd - 0.55);
    col.castShadow = true;
    iter3Group.add(col);
  }
  const consPedGeo = createPedimentGeometry(16.0, 3.2, 2.4);
  geometries.push(consPedGeo);
  const consPediment = new THREE.Mesh(consPedGeo, materials.bathStoneDark);
  consPediment.position.set(64, 14.2, northConservatoryZEnd - 0.2);
  iter3Group.add(consPediment);

  // Hipped & Pitched Welsh Slate Roofs across all wings
  const buildSlateRoofBlock = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const geo = new THREE.CylinderGeometry(
      Math.min(w, d) * 0.34,
      Math.min(w, d) * 0.56,
      h,
      4
    );
    geo.rotateY(Math.PI / 4);
    geo.scale(w / Math.min(w, d), 1, d / Math.min(w, d));
    geometries.push(geo);
    const roof = new THREE.Mesh(geo, materials.slateRoof);
    roof.position.set(x, y + h / 2, z);
    roof.castShadow = true;
    roof.receiveShadow = true;
    iter3Group.add(roof);
  };

  buildSlateRoofBlock(104, 3.8, 12.2, 0, eastFrontHeight - 0.3, -7);
  buildSlateRoofBlock(13.5, 4.0, 64, -46, 22.6, -46);
  buildSlateRoofBlock(13.5, 4.0, 64, 46, 22.6, -46);
  buildSlateRoofBlock(104, 4.2, 20, 0, 24.3, -89);
  buildSlateRoofBlock(38, 4.4, 36, -74, 23.4, -83); // Ballroom pitched slate roof
  buildSlateRoofBlock(12, 3.2, 52, -97, 19.0, -37); // South service wing roof
  buildSlateRoofBlock(22, 3.4, 28, -116, 14.2, -33); // King's Gallery pitched roof
  buildSlateRoofBlock(18, 3.2, 20, 64, 14.0, -91); // Conservatory roof

  // Roof Dormers & Skylights on West State Apartments & Quadrangle Wings (seen in photo)
  const dormerCoords: Array<[number, number, number]> = [
    [-34, 26.2, -82.6],
    [-22, 26.2, -82.6],
    [22, 26.2, -82.6],
    [34, 26.2, -82.6],
    [-36, 25.7, -5.0],
    [-20, 25.7, -5.0],
    [20, 25.7, -5.0],
    [36, 25.7, -5.0],
  ];
  for (const [dx, dy, dz] of dormerCoords) {
    iter3Group.add(
      createBoxMesh(0.42, 1.45, 2.1, materials.bathStoneDark, dx - 0.79, dy, dz, geometries),
      createBoxMesh(0.42, 1.45, 2.1, materials.bathStoneDark, dx + 0.79, dy, dz, geometries),
      createBoxMesh(1.16, 0.26, 2.1, materials.bathStoneDark, dx, dy + 0.59, dz, geometries),
      createBoxMesh(1.16, 0.26, 2.1, materials.bathStoneDark, dx, dy - 0.59, dz, geometries),
      createBoxMesh(2.25, 0.32, 2.35, materials.slateRoof, dx, dy + 0.88, dz, geometries),
      createBoxMesh(1.16, 0.92, 0.08, materials.windowGlass, dx, dy, dz + 0.96, geometries, false, false)
    );
  }

  // Bow Room Dome + Glazed Roof Lantern Skylights & Leaded Ridge Caps (prominent in aerial photo!)
  const bowDomeGeo = new THREE.SphereGeometry(bowRoomRadius * 0.96, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42);
  geometries.push(bowDomeGeo);
  const bowDome = new THREE.Mesh(bowDomeGeo, materials.slateRoof);
  bowDome.scale.set(1, 0.55, 1);
  bowDome.position.set(0, 23.2, bowRoomCenterZ);
  iter3Group.add(bowDome);

  iter3Group.add(
    // West State Apartments Picture Gallery Skylight
    createBoxMesh(44, 1.4, 5.0, materials.windowGlass, 0, 28.2, -89, geometries, false, true),
    createBoxMesh(44.6, 0.32, 5.4, materials.portlandTrim, 0, 27.6, -89, geometries),
    // South Ballroom Grand Glazed Roof Lantern (seen left-rear in aerial photo)
    createBoxMesh(16, 1.6, 14, materials.windowGlass, -74, 27.9, -83, geometries, false, true),
    createBoxMesh(16.6, 0.35, 14.6, materials.portlandTrim, -74, 27.2, -83, geometries),
    // King's Gallery Glazed Clerestory Lantern
    createBoxMesh(10, 1.2, 12, materials.windowGlass, -115, 17.6, -33, geometries, false, true),
    // North & South Quadrangle Wing Skylight Ridges + East Front Leaded Ridge (seated flush on apex)
    createBoxMesh(4.2, 0.95, 34, materials.windowGlass, -46, 26.6, -46, geometries, false, true),
    createBoxMesh(4.2, 0.95, 34, materials.windowGlass, 46, 26.6, -46, geometries, false, true),
    createBoxMesh(56, 0.28, 0.45, materials.wroughtIron, 0, eastFrontHeight + 3.08, -7, geometries)
  );

  // Ornate Stone Chimney Stacks
  const potGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.72, 8);
  geometries.push(potGeo);
  const chimneyCoords: Array<[number, number, number]> = [
    [-44, 26.2, -7],
    [-26, 26.8, -7],
    [26, 26.8, -7],
    [44, 26.2, -7],
    [-46, 25.8, -36],
    [-46, 25.8, -62],
    [46, 25.8, -36],
    [46, 25.8, -62],
    [-34, 27.2, -89],
    [34, 27.2, -89],
    [-74, 26.4, -74],
    [-74, 26.4, -92],
  ];
  for (const [cx, cy, cz] of chimneyCoords) {
    iter3Group.add(createBoxMesh(2.4, 2.6, 1.3, materials.portlandTrim, cx, cy, cz, geometries));
    iter3Group.add(createBoxMesh(2.75, 0.35, 1.6, materials.portlandTrim, cx, cy + 1.35, cz, geometries));
    for (const px of [-0.65, 0, 0.65]) {
      const pot = new THREE.Mesh(potGeo, materials.mallAsphalt);
      pot.position.set(cx + px, cy + 1.85, cz);
      iter3Group.add(pot);
    }
  }

  // Flagstaff & Animated Royal Standard
  const mastBaseY = eastFrontHeight + 2.4;
  const mastH = 14.5;
  const mastGeo = new THREE.CylinderGeometry(0.08, 0.16, mastH, 10);
  const mastFinialGeo = new THREE.SphereGeometry(0.28, 12, 12);
  geometries.push(mastGeo, mastFinialGeo);

  const mast = new THREE.Mesh(mastGeo, materials.windowFrame);
  mast.position.set(0, mastBaseY + mastH / 2, -3.6);
  mast.castShadow = true;
  iter3Group.add(mast);

  const finial = new THREE.Mesh(mastFinialGeo, materials.giltGold);
  finial.position.set(0, mastBaseY + mastH + 0.15, -3.6);
  iter3Group.add(finial);

  const flagW = 8.4;
  const flagH = 4.2;
  const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 24, 10);
  flagGeo.translate(flagW / 2, 0, 0);
  geometries.push(flagGeo);

  const basePositions = new Float32Array(flagGeo.attributes.position.array);
  const flagMesh = new THREE.Mesh(flagGeo, materials.royalStandard);
  flagMesh.position.set(0.12, mastBaseY + mastH - flagH / 2 - 0.3, -3.6);
  flagMesh.rotation.y = -0.22;
  flagMesh.castShadow = true;
  iter3Group.add(flagMesh);

  const updateFlag = (elapsedTime: number) => {
    const pos = flagGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const bx = basePositions[i * 3];
      const by = basePositions[i * 3 + 1];
      const normX = bx / flagW;
      const wave =
        Math.sin(bx * 0.95 - elapsedTime * 3.4) * 0.42 * normX +
        Math.cos(by * 1.1 - elapsedTime * 2.2) * 0.12 * normX;
      const droop = -0.35 * normX * normX;
      pos.setY(i, by + droop);
      pos.setZ(i, wave);
    }
    pos.needsUpdate = true;
    flagGeo.computeVertexNormals();
  };

  return {
    root,
    iter1Group,
    iter2Group,
    iter3Group,
    updateFlag,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
