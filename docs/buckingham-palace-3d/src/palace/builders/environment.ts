import * as THREE from 'three';
import { PALACE_DIMS } from '../architecture';
import { PalaceMaterialLibrary } from '../materials';

export interface EnvironmentResult {
  baseGroundGroup: THREE.Group;
  iter5Group: THREE.Group;
  dispose: () => void;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 91.345) * 47453.5453;
  return x - Math.floor(x);
}

function createXZPolygonGeometry(
  points: Array<[number, number]>,
  thickness: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  points.forEach(([x, z], idx) => {
    if (idx === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function addSmoothRoadRibbon(
  parent: THREE.Group,
  controlPoints: Array<[number, number]>,
  width: number,
  y: number,
  mat: THREE.Material,
  geometries: THREE.BufferGeometry[],
  withSidewalks = false,
  sidewalkMat?: THREE.Material,
  sidewalkY = 0.018
) {
  const curve = new THREE.CatmullRomCurve3(
    controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.45
  );
  const sampled = curve.getPoints(Math.max(18, controlPoints.length * 9));

  const buildOffsetStrip = (
    offsetMin: number,
    offsetMax: number,
    stripY: number,
    stripMat: THREE.Material
  ) => {
    const stripW = Math.max(0.5, offsetMax - offsetMin);
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    let dist = 0;
    for (let i = 0; i < sampled.length; i++) {
      const p = sampled[i];
      const prev = sampled[Math.max(0, i - 1)];
      const next = sampled[Math.min(sampled.length - 1, i + 1)];
      if (i > 0) dist += p.distanceTo(sampled[i - 1]);

      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;

      positions.push(p.x + nx * offsetMin, stripY, p.z + nz * offsetMin);
      positions.push(p.x + nx * offsetMax, stripY, p.z + nz * offsetMax);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, dist / stripW, 1, dist / stripW);

      if (i < sampled.length - 1) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2);
        indices.push(b + 1, b + 3, b + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, stripMat);
    mesh.receiveShadow = true;
    parent.add(mesh);
  };

  const halfW = width / 2;
  if (withSidewalks && sidewalkMat) {
    // Flanking outer curb/sidewalk ribbons ONLY outside [-halfW, +halfW] -> zero overlap with road!
    buildOffsetStrip(-halfW - 2.3, -halfW, sidewalkY, sidewalkMat);
    buildOffsetStrip(halfW, halfW + 2.3, sidewalkY, sidewalkMat);
  }
  buildOffsetStrip(-halfW, halfW, y, mat);
}

/**
 * Checks whether a candidate tree point sits safely outside all palace wings
 * (with >=6.5m canopy clearance), roads, memorial plaza, Queen's Gardens parterres,
 * and the central Bow Room vista.
 */
export function isValidTreeSpot(x: number, z: number): boolean {
  // East Front, Quadrangle & West Spine (+6.5m canopy margin)
  if (x > -61 && x < 61 && z > -110 && z < 10) return false;
  // North & South Screen Wings + Forecourt
  if (x > -89 && x < 89 && z > -14 && z < 54) return false;
  // West Garden Terrace & Corner Projections
  if (x > -61 && x < 53 && z > -122 && z < -94) return false;
  // South Ballroom & Bay (-94..-54, -107..-64)
  if (x > -101.5 && x < -47 && z > -114.5 && z < -57) return false;
  // South Service Wings (-104..-54, -64..-10)
  if (x > -111.5 && x < -47 && z > -71 && z < -3) return false;
  // King's Gallery & Portico (-129..-104, -48..-18)
  if (x > -136.5 && x < -97 && z > -56 && z < -11) return false;
  // South Forecourt Gatehouses & Annex (-96,6) / (-91,15.5)
  if (x > -109 && x < -78 && z > -6 && z < 28) return false;
  // North-West Conservatory & NW Tip Wing (54..74, -118..-80)
  if (x > 47 && x < 82 && z > -126 && z < -72) return false;
  // Bow Room Garden Vista & Ornamental Lake
  if (Math.abs(x) < 42 && z <= -100 && z > -210) return false;
  if (x > -105 && x < 38 && z < -180 && z > -272) return false;

  const dzMem = z - PALACE_DIMS.victoriaMemorialCenterZ;
  if (Math.hypot(x, dzMem) < 45) return false;

  const cosA = Math.cos(PALACE_DIMS.mallAngleRad);
  const sinA = Math.sin(PALACE_DIMS.mallAngleRad);
  const mallLocalX = x * cosA - dzMem * sinA;
  const mallLocalZ = x * sinA + dzMem * cosA;
  if (mallLocalZ > 0 && Math.abs(mallLocalX) < 20.5) return false;
  if (mallLocalZ > 20 && mallLocalZ < 90 && Math.abs(mallLocalX) < 60) return false;

  if (x < -98 && x > -168 && z > -70 && z < 48) return false;
  if (x > 80 && x < 128 && z > -185 && z < 78) return false;

  return true;
}

export function buildPalaceEnvironment(materials: PalaceMaterialLibrary): EnvironmentResult {
  const geometries: THREE.BufferGeometry[] = [];
  const baseGroundGroup = new THREE.Group();
  baseGroundGroup.name = 'BaseUrbanGround';
  const iter5Group = new THREE.Group();
  iter5Group.name = 'Iteration5_GardensMallAndTrees';

  const {
    gateLineZ,
    sideFenceCornerZ,
    forecourtTotalWidth,
    forecourtFrontSpan,
    mainGateCenters,
    victoriaMemorialCenterZ,
    mallAngleRad,
    mallWidth,
    mallLength,
  } = PALACE_DIMS;

  const halfFrontW = forecourtFrontSpan / 2; // 56
  const halfTotalW = forecourtTotalWidth / 2; // 82

  // =========================================================================
  // 1) BASE GROUND & SMOOTH CURVED LONDON ROAD NETWORK
  // =========================================================================
  const outerGroundGeo = new THREE.PlaneGeometry(880, 880);
  outerGroundGeo.rotateX(-Math.PI / 2);
  geometries.push(outerGroundGeo);
  const outerGround = new THREE.Mesh(outerGroundGeo, materials.gardenLawn);
  outerGround.position.set(-20, -0.05, -20);
  outerGround.receiveShadow = true;
  baseGroundGroup.add(outerGround);

  // Tapered 164m Forecourt Gravel Esplanade matching exact fence perimeter (top = 0.072)
  const forecourtGeo = createXZPolygonGeometry(
    [
      [-halfTotalW, -0.45],
      [halfTotalW, -0.45],
      [halfTotalW, sideFenceCornerZ],
      [halfFrontW, gateLineZ],
      [-halfFrontW, gateLineZ],
      [-halfTotalW, sideFenceCornerZ],
    ],
    0.06
  );
  geometries.push(forecourtGeo);
  const forecourt = new THREE.Mesh(forecourtGeo, materials.forecourtGravel);
  forecourt.position.y = 0.012;
  forecourt.receiveShadow = true;
  baseGroundGroup.add(forecourt);

  // 3 Ceremonial Stone Walkways across the Forecourt aligned with the 3 East Front Arches (top = 0.095)
  for (const gx of mainGateCenters) {
    const walkGeo = new THREE.BoxGeometry(6.8, 0.024, gateLineZ - 0.5);
    geometries.push(walkGeo);
    const walk = new THREE.Mesh(walkGeo, materials.granitePaving);
    walk.position.set(gx, 0.083, gateLineZ / 2 - 0.25);
    walk.receiveShadow = true;
    baseGroundGroup.add(walk);
  }

  // South Service / Parking Apron (P) outside the South Screen Wing (top = 0.030)
  const parkingGeo = new THREE.BoxGeometry(36, 0.04, 26);
  geometries.push(parkingGeo);
  const parkingApron = new THREE.Mesh(parkingGeo, materials.granitePaving);
  parkingApron.position.set(-91, 0.01, 8);
  parkingApron.rotation.y = -0.52;
  parkingApron.receiveShadow = true;
  baseGroundGroup.add(parkingApron);

  // Connector Plaza between Forecourt Gates (Z=44) and Memorial Roundabout (top = 0.022, cleanly under ringRoad)
  const plazaConnectorGeo = createXZPolygonGeometry(
    [
      [-60, gateLineZ],
      [60, gateLineZ],
      [36, victoriaMemorialCenterZ - 12],
      [-36, victoriaMemorialCenterZ - 12],
    ],
    0.04
  );
  geometries.push(plazaConnectorGeo);
  const plazaConnector = new THREE.Mesh(plazaConnectorGeo, materials.forecourtGravel);
  plazaConnector.position.y = -0.018;
  plazaConnector.receiveShadow = true;
  baseGroundGroup.add(plazaConnector);

  // Victoria Memorial Granite Circle (R = 23.5 at Z = 82, top = 0.082)
  const memorialPlazaGeo = new THREE.CylinderGeometry(23.5, 23.5, 0.05, 56);
  geometries.push(memorialPlazaGeo);
  const memorialPlaza = new THREE.Mesh(memorialPlazaGeo, materials.granitePaving);
  memorialPlaza.position.set(0, 0.057, victoriaMemorialCenterZ);
  memorialPlaza.receiveShadow = true;
  baseGroundGroup.add(memorialPlaza);

  // Red-Oxide Ceremonial Ring Road encircling Victoria Memorial (R = 23.5 .. 35.5 at y = 0.064)
  const ringRoadGeo = new THREE.RingGeometry(23.5, 35.5, 64);
  ringRoadGeo.rotateX(-Math.PI / 2);
  geometries.push(ringRoadGeo);
  const ringRoad = new THREE.Mesh(ringRoadGeo, materials.mallAsphalt);
  ringRoad.position.set(0, 0.064, victoriaMemorialCenterZ);
  ringRoad.receiveShadow = true;
  baseGroundGroup.add(ringRoad);

  // THE MALL (+22° North-East Boulevard exiting Victoria Memorial, top = 0.052)
  const mallGroup = new THREE.Group();
  mallGroup.position.set(0, 0, victoriaMemorialCenterZ);
  mallGroup.rotation.y = mallAngleRad;

  const mallRoadGeo = new THREE.BoxGeometry(mallWidth, 0.04, mallLength);
  geometries.push(mallRoadGeo);
  const mallRoad = new THREE.Mesh(mallRoadGeo, materials.mallAsphalt);
  mallRoad.position.set(0, 0.032, 34 + mallLength / 2);
  mallRoad.receiveShadow = true;
  mallGroup.add(mallRoad);

  for (const sign of [-1, 1]) {
    const walkGeo = new THREE.BoxGeometry(5.5, 0.05, mallLength);
    geometries.push(walkGeo);
    const walk = new THREE.Mesh(walkGeo, materials.granitePaving);
    walk.position.set(sign * (mallWidth / 2 + 2.75), 0.038, 35.5 + mallLength / 2);
    walk.receiveShadow = true;
    mallGroup.add(walk);
  }
  baseGroundGroup.add(mallGroup);

  // SPUR ROAD (Smooth Red-Oxide ceremonial curve exiting South past (P) to Buckingham Gate, y = 0.056)
  addSmoothRoadRibbon(
    baseGroundGroup,
    [
      [-26, 66],
      [-58, 52],
      [-96, 28],
      [-128, 2],
      [-152, -24],
    ],
    14,
    0.056,
    materials.mallAsphalt,
    geometries,
    true,
    materials.granitePaving,
    0.018
  );

  // Eastern Spur Road branch around St James's Park triangular island (y = 0.034)
  addSmoothRoadRibbon(
    baseGroundGroup,
    [
      [-32, 82],
      [-82, 68],
      [-126, 40],
      [-158, 6],
      [-168, -24],
    ],
    13,
    0.034,
    materials.londonRoadAsphalt,
    geometries,
    true,
    materials.granitePaving,
    0.016
  );

  // BUCKINGHAM GATE & BIRDCAGE WALK (London tarmac with separated Y layers)
  addSmoothRoadRibbon(
    baseGroundGroup,
    [
      [-118, 8],
      [-152, -24],
      [-206, -80],
    ],
    15,
    0.046,
    materials.londonRoadAsphalt,
    geometries,
    true,
    materials.granitePaving,
    0.016
  );
  addSmoothRoadRibbon(
    baseGroundGroup,
    [
      [-152, -24],
      [-164, 34],
      [-176, 94],
    ],
    15,
    0.04,
    materials.londonRoadAsphalt,
    geometries,
    true,
    materials.granitePaving,
    0.016
  );

  // CONSTITUTION HILL (Smooth warm ceremonial tarmac curving North-West along Green Park, y = 0.056)
  addSmoothRoadRibbon(
    baseGroundGroup,
    [
      [26, 76],
      [74, 54],
      [98, 22],
      [107, -34],
      [118, -175],
    ],
    14,
    0.056,
    materials.mallAsphalt,
    geometries,
    true,
    materials.granitePaving,
    0.018
  );

  // Zebra Crosswalks at Buckingham Gate / Spur Road & Constitution Hill (top = 0.074)
  const zebraGeo = new THREE.BoxGeometry(0.65, 0.014, 3.2);
  geometries.push(zebraGeo);
  const addZebra = (cx: number, cz: number, rotY: number) => {
    for (let s = -4; s <= 4; s++) {
      const stripe = new THREE.Mesh(zebraGeo, materials.windowFrame);
      stripe.position.set(cx + Math.cos(rotY) * s * 1.35, 0.068, cz - Math.sin(rotY) * s * 1.35);
      stripe.rotation.y = rotY;
      baseGroundGroup.add(stripe);
    }
  };
  addZebra(-142, -13, 0.72);
  addZebra(86, 42, -0.58);

  // Soft Radial Contact Shadow under the expanded asymmetric Palace footprint
  const contactGeo = new THREE.PlaneGeometry(210, 145);
  contactGeo.rotateX(-Math.PI / 2);
  geometries.push(contactGeo);
  const contactShadow = new THREE.Mesh(contactGeo, materials.contactShadow);
  contactShadow.position.set(-16, 0.074, -55);
  baseGroundGroup.add(contactShadow);

  // =========================================================================
  // 2) ITERATION 5: PALACE GARDENS, LAKE, PERIMETER WALL & LUSH MULTI-LOBE TREES
  // =========================================================================
  const gardenSweepGeo = new THREE.CylinderGeometry(36, 36, 0.06, 40, 1, false, Math.PI * 0.5, Math.PI);
  geometries.push(gardenSweepGeo);
  const gardenSweep = new THREE.Mesh(gardenSweepGeo, materials.forecourtGravel);
  gardenSweep.position.set(0, 0.015, -112);
  gardenSweep.receiveShadow = true;
  iter5Group.add(gardenSweep);

  addSmoothRoadRibbon(
    iter5Group,
    [
      [-46, -114],
      [-64, -142],
      [-58, -178],
      [-22, -206],
      [24, -196],
      [54, -158],
      [56, -120],
    ],
    4.2,
    0.018,
    materials.forecourtGravel,
    geometries
  );

  // Ornamental Buckingham Palace Garden Lake
  const lakeShape = new THREE.Shape();
  lakeShape.moveTo(-82, 186);
  lakeShape.bezierCurveTo(-48, 174, -4, 194, 24, 218);
  lakeShape.bezierCurveTo(34, 246, -14, 266, -54, 254);
  lakeShape.bezierCurveTo(-92, 242, -104, 206, -82, 186);
  const lakeGeo = new THREE.ShapeGeometry(lakeShape, 28);
  lakeGeo.rotateX(-Math.PI / 2);
  geometries.push(lakeGeo);
  const lake = new THREE.Mesh(lakeGeo, materials.fountainWater);
  lake.position.set(0, 0.032, 0);
  iter5Group.add(lake);

  // Perimeter Weathered Stone Garden Walls framing Constitution Hill & Buckingham Gate (outside all buildings)
  const northWallGeo = new THREE.BoxGeometry(0.95, 2.2, 180);
  geometries.push(northWallGeo);
  const northWall = new THREE.Mesh(northWallGeo, materials.bathStoneDark);
  northWall.position.set(92, 1.1, -145);
  northWall.rotation.y = -0.06;
  northWall.castShadow = true;
  northWall.receiveShadow = true;
  iter5Group.add(northWall);

  const southWallGeo = new THREE.BoxGeometry(0.95, 2.2, 130);
  geometries.push(southWallGeo);
  const southWall = new THREE.Mesh(southWallGeo, materials.bathStoneDark);
  southWall.position.set(-127, 1.1, -161);
  southWall.rotation.y = 0.498;
  southWall.castShadow = true;
  southWall.receiveShadow = true;
  iter5Group.add(southWall);

  // =========================================================================
  // 3) COMPOSITE 4-LOBE LONDON PLANE TREES + LOMBARDY POPLARS
  // =========================================================================
  interface TreeSpot {
    x: number;
    z: number;
    scale: number;
    tint: number;
  }
  const treeSpots: TreeSpot[] = [];

  const pushIfClear = (spot: TreeSpot) => {
    if (isValidTreeSpot(spot.x, spot.z)) {
      treeSpots.push(spot);
    }
  };

  // Double Avenue of London Plane Trees flanking The Mall (+22° axis) past Queen's Gardens
  const cosA = Math.cos(mallAngleRad);
  const sinA = Math.sin(mallAngleRad);
  for (let d = 92; d <= 265; d += 14) {
    for (const sign of [-1, 1]) {
      for (const lateral of [19.5, 29.5]) {
        const lx = sign * lateral;
        const lz = d + (lateral > 25 ? 7 : 0);
        const wx = lx * cosA + lz * sinA;
        const wz = victoriaMemorialCenterZ - lx * sinA + lz * cosA;
        pushIfClear({
          x: wx,
          z: wz,
          scale: 0.92 + seededRand(d * 3 + sign * lateral) * 0.28,
          tint: seededRand(d + sign * 7),
        });
      }
    }
  }

  // Dense Green Park grove on North (+X) side of Constitution Hill (right edge of aerial photo)
  for (let i = 0; i < 65; i++) {
    const x = 114 + seededRand(i * 11 + 3) * 125;
    const z = -155 + seededRand(i * 17 + 9) * 305;
    pushIfClear({
      x,
      z,
      scale: 0.92 + seededRand(i * 23) * 0.48,
      tint: seededRand(i * 31),
    });
  }

  // Dense South-West / St James's Park groves (left edge of aerial photo)
  for (let i = 0; i < 48; i++) {
    const x = -104 - seededRand(i * 13 + 5) * 98;
    const z = 40 + seededRand(i * 19 + 11) * 155;
    pushIfClear({
      x,
      z,
      scale: 0.92 + seededRand(i * 29) * 0.45,
      tint: seededRand(i * 37),
    });
  }

  // Photo-accurate clusters framing South Garden & North Conservatory garden edge (validated against buildings)
  const photoEdgeClusters: Array<[number, number, number]> = [
    [-114, -76, 1.12],
    [-118, -92, 1.15],
    [-108, -110, 1.08],
    [76, -30, 1.08],
    [82, -48, 1.18],
    [84, -66, 1.12],
    [78, -135, 1.15],
    [68, -148, 1.02],
  ];
  for (let i = 0; i < photoEdgeClusters.length; i++) {
    const [cx, cz, s] = photoEdgeClusters[i];
    pushIfClear({ x: cx, z: cz, scale: s, tint: seededRand(i * 53) });
  }

  // Private Palace Garden Groves framing the West Bow Room Lawn & Lake
  for (let i = 0; i < 82; i++) {
    const angle = Math.PI * 0.08 + seededRand(i * 19 + 5) * Math.PI * 0.84;
    const radius = 64 + seededRand(i * 29 + 7) * 122;
    const x = Math.cos(angle) * radius * (i % 2 === 0 ? 1 : -1) * 0.95 - 10;
    const z = -118 - Math.abs(Math.sin(angle)) * radius;
    pushIfClear({
      x,
      z,
      scale: 0.9 + seededRand(i * 41) * 0.48,
      tint: seededRand(i * 47),
    });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.54, 4.6, 8);
  const canopyMainGeo = new THREE.IcosahedronGeometry(3.5, 2);
  const canopyLobeGeo = new THREE.IcosahedronGeometry(2.65, 1);
  geometries.push(trunkGeo, canopyMainGeo, canopyLobeGeo);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, materials.treeBark, treeSpots.length);
  const canopyMainInst = new THREE.InstancedMesh(canopyMainGeo, materials.treeFoliage, treeSpots.length);
  const canopyLobeAInst = new THREE.InstancedMesh(canopyLobeGeo, materials.treeFoliage, treeSpots.length);
  const canopyLobeBInst = new THREE.InstancedMesh(canopyLobeGeo, materials.treeFoliage, treeSpots.length);
  const canopyTopInst = new THREE.InstancedMesh(canopyLobeGeo, materials.treeFoliage, treeSpots.length);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  treeSpots.forEach((t, idx) => {
    const s = t.scale;
    const yaw = t.tint * Math.PI * 2;
    dummy.position.set(t.x, 2.3 * s, t.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x, 6.1 * s, t.z);
    dummy.scale.set(s * 1.12, s * 0.9, s * 1.08);
    dummy.updateMatrix();
    canopyMainInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x + Math.cos(yaw) * 1.65 * s, 5.7 * s, t.z + Math.sin(yaw) * 1.65 * s);
    dummy.scale.set(s * 0.95, s * 0.85, s * 0.95);
    dummy.updateMatrix();
    canopyLobeAInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x - Math.cos(yaw + 0.7) * 1.55 * s, 6.4 * s, t.z - Math.sin(yaw + 0.7) * 1.55 * s);
    dummy.scale.set(s * 0.92, s * 0.86, s * 0.92);
    dummy.updateMatrix();
    canopyLobeBInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x + 0.4 * s, 8.2 * s, t.z - 0.35 * s);
    dummy.scale.set(s * 0.96, s * 0.88, s * 0.96);
    dummy.updateMatrix();
    canopyTopInst.setMatrixAt(idx, dummy.matrix);

    color.setHSL(0.26 + (t.tint - 0.5) * 0.05, 0.27 + t.tint * 0.12, 0.31 + t.tint * 0.1);
    canopyMainInst.setColorAt(idx, color);
    color.offsetHSL(0.01, 0.02, 0.03);
    canopyLobeAInst.setColorAt(idx, color);
    color.offsetHSL(-0.015, 0.01, -0.02);
    canopyLobeBInst.setColorAt(idx, color);
    color.offsetHSL(0.01, 0.02, 0.04);
    canopyTopInst.setColorAt(idx, color);
  });

  for (const inst of [trunkInst, canopyMainInst, canopyLobeAInst, canopyLobeBInst, canopyTopInst]) {
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    iter5Group.add(inst);
  }

  // Twin Slender Lombardy Poplar Silhouettes on North Garden Edge (distinctive in aerial photo!)
  const poplarTrunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 4.5, 6);
  const poplarCrownGeo = new THREE.CapsuleGeometry(1.75, 11.5, 6, 10);
  geometries.push(poplarTrunkGeo, poplarCrownGeo);
  for (const [px, pz] of [
    [62, -142],
    [67, -145],
  ]) {
    const pTrunk = new THREE.Mesh(poplarTrunkGeo, materials.treeBark);
    pTrunk.position.set(px, 2.25, pz);
    const pCrown = new THREE.Mesh(poplarCrownGeo, materials.treeFoliage);
    pCrown.position.set(px, 10.5, pz);
    pCrown.castShadow = true;
    iter5Group.add(pTrunk, pCrown);
  }

  return {
    baseGroundGroup,
    iter5Group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
