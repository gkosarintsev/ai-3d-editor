import * as THREE from 'three';
import { PALACE_DIMS, computeVictoriaMemorialPositions } from '../architecture';
import { PalaceMaterialLibrary } from '../materials';

export interface ForecourtAndMemorialResult {
  iter4Group: THREE.Group;
  updateFountains: (elapsedTime: number) => void;
  dispose: () => void;
}

function createGatePierGroup(
  materials: PalaceMaterialLibrary,
  geometries: THREE.BufferGeometry[],
  withFinial: 'lion' | 'urn'
): THREE.Group {
  const pier = new THREE.Group();

  const baseGeo = new THREE.BoxGeometry(2.1, 0.9, 2.1);
  const shaftGeo = new THREE.BoxGeometry(1.65, 4.4, 1.65);
  const capGeo = new THREE.BoxGeometry(2.05, 0.48, 2.05);
  const plinthTopGeo = new THREE.BoxGeometry(1.4, 0.45, 1.4);
  geometries.push(baseGeo, shaftGeo, capGeo, plinthTopGeo);

  const base = new THREE.Mesh(baseGeo, materials.portlandTrim);
  base.position.y = 0.45;
  base.castShadow = true;
  base.receiveShadow = true;

  const shaft = new THREE.Mesh(shaftGeo, materials.portlandStone);
  shaft.position.y = 3.1;
  shaft.castShadow = true;
  shaft.receiveShadow = true;

  const cap = new THREE.Mesh(capGeo, materials.portlandTrim);
  cap.position.y = 5.54;
  cap.castShadow = true;

  const topPlinth = new THREE.Mesh(plinthTopGeo, materials.portlandTrim);
  topPlinth.position.y = 6.0;

  pier.add(base, shaft, cap, topPlinth);

  if (withFinial === 'lion') {
    const bodyGeo = new THREE.BoxGeometry(0.62, 0.68, 1.05);
    const headGeo = new THREE.SphereGeometry(0.32, 10, 10);
    const shieldGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.14, 12);
    geometries.push(bodyGeo, headGeo, shieldGeo);

    const body = new THREE.Mesh(bodyGeo, materials.portlandTrim);
    body.position.set(0, 6.62, 0);
    body.castShadow = true;
    const head = new THREE.Mesh(headGeo, materials.portlandTrim);
    head.position.set(0, 7.12, 0.32);
    const shield = new THREE.Mesh(shieldGeo, materials.giltGold);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(0, 6.6, 0.56);
    pier.add(body, head, shield);
  } else {
    const stemGeo = new THREE.CylinderGeometry(0.14, 0.24, 0.5, 8);
    const glassGeo = new THREE.CylinderGeometry(0.38, 0.28, 0.85, 8);
    const roofGeo = new THREE.ConeGeometry(0.46, 0.48, 8);
    geometries.push(stemGeo, glassGeo, roofGeo);

    const stem = new THREE.Mesh(stemGeo, materials.wroughtIron);
    stem.position.y = 6.45;
    const lanternGlass = new THREE.Mesh(glassGeo, materials.lanternGlow);
    lanternGlass.position.y = 7.1;
    const lanternRoof = new THREE.Mesh(roofGeo, materials.giltGold);
    lanternRoof.position.y = 7.75;
    pier.add(stem, lanternGlass, lanternRoof);
  }

  return pier;
}

function createFootGuardGroup(
  materials: PalaceMaterialLibrary,
  geometries: THREE.BufferGeometry[]
): THREE.Group {
  const guard = new THREE.Group();

  const legGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.88, 8);
  const torsoGeo = new THREE.CylinderGeometry(0.2, 0.17, 0.68, 10);
  const beltGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.08, 10);
  const headGeo = new THREE.SphereGeometry(0.13, 10, 10);
  const bearskinGeo = new THREE.CapsuleGeometry(0.155, 0.26, 6, 10);
  const rifleGeo = new THREE.CylinderGeometry(0.02, 0.025, 1.12, 6);
  geometries.push(legGeo, torsoGeo, beltGeo, headGeo, bearskinGeo, rifleGeo);

  for (const lx of [-0.1, 0.1]) {
    const leg = new THREE.Mesh(legGeo, materials.guardBearskinBlack);
    leg.position.set(lx, 0.44, 0);
    leg.castShadow = true;
    guard.add(leg);
  }

  const torso = new THREE.Mesh(torsoGeo, materials.guardTunicRed);
  torso.position.y = 1.18;
  torso.castShadow = true;
  guard.add(torso);

  const belt = new THREE.Mesh(beltGeo, materials.windowFrame);
  belt.position.y = 1.02;
  guard.add(belt);

  const head = new THREE.Mesh(headGeo, materials.portlandTrim);
  head.position.y = 1.64;
  guard.add(head);

  const bearskin = new THREE.Mesh(bearskinGeo, materials.guardBearskinBlack);
  bearskin.position.y = 1.88;
  bearskin.castShadow = true;
  guard.add(bearskin);

  const rifle = new THREE.Mesh(rifleGeo, materials.wroughtIron);
  rifle.position.set(0.24, 1.15, 0.08);
  guard.add(rifle);

  return guard;
}

function createSentryBoxGroup(
  materials: PalaceMaterialLibrary,
  geometries: THREE.BufferGeometry[]
): THREE.Group {
  const box = new THREE.Group();
  const baseGeo = new THREE.BoxGeometry(1.38, 0.2, 1.38);
  const bodyGeo = new THREE.BoxGeometry(1.18, 2.35, 1.18);
  const trimGeo = new THREE.BoxGeometry(1.26, 0.16, 1.26);
  const roofGeo = new THREE.ConeGeometry(0.98, 0.72, 4);
  roofGeo.rotateY(Math.PI / 4);
  const finialGeo = new THREE.SphereGeometry(0.11, 8, 8);
  geometries.push(baseGeo, bodyGeo, trimGeo, roofGeo, finialGeo);

  const base = new THREE.Mesh(baseGeo, materials.portlandTrim);
  base.position.y = 0.1;
  const body = new THREE.Mesh(bodyGeo, materials.sentryWood);
  body.position.y = 1.35;
  body.castShadow = true;
  const cornice = new THREE.Mesh(trimGeo, materials.portlandTrim);
  cornice.position.y = 2.55;
  const doorVoid = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 2.05, 0.2),
    materials.guardBearskinBlack
  );
  geometries.push(doorVoid.geometry);
  doorVoid.position.set(0, 1.2, 0.54);

  const roof = new THREE.Mesh(roofGeo, materials.slateRoof);
  roof.position.y = 2.95;
  roof.castShadow = true;
  const finial = new THREE.Mesh(finialGeo, materials.giltGold);
  finial.position.y = 3.36;

  box.add(base, body, cornice, doorVoid, roof, finial);
  return box;
}

function createWingedVictoryGroup(
  giltMat: THREE.Material,
  geometries: THREE.BufferGeometry[]
): THREE.Group {
  const victory = new THREE.Group();

  const orbGeo = new THREE.SphereGeometry(0.75, 14, 14);
  const torsoGeo = new THREE.CylinderGeometry(0.3, 0.44, 2.0, 10);
  const headGeo = new THREE.SphereGeometry(0.28, 10, 10);
  geometries.push(orbGeo, torsoGeo, headGeo);

  const orb = new THREE.Mesh(orbGeo, giltMat);
  orb.position.y = 0.75;
  const torso = new THREE.Mesh(torsoGeo, giltMat);
  torso.position.y = 2.25;
  const head = new THREE.Mesh(headGeo, giltMat);
  head.position.y = 3.45;
  victory.add(orb, torso, head);

  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(1.6, 1.8, 2.75, 2.3);
  wingShape.quadraticCurveTo(2.1, 0.7, 0.9, -0.35);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geometries.push(wingGeo);

  const rightWing = new THREE.Mesh(wingGeo, giltMat);
  rightWing.position.set(0.2, 2.6, -0.2);
  rightWing.rotation.y = -0.32;
  victory.add(rightWing);

  const leftWing = new THREE.Mesh(wingGeo, giltMat);
  leftWing.scale.x = -1;
  leftWing.position.set(-0.2, 2.6, -0.2);
  leftWing.rotation.y = 0.32;
  victory.add(leftWing);

  const armGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.35, 8);
  geometries.push(armGeo);
  const arm = new THREE.Mesh(armGeo, giltMat);
  arm.position.set(0.28, 3.65, 0.25);
  arm.rotation.z = -0.32;
  victory.add(arm);

  return victory;
}

function createParkedRoyalVehicle(
  bodyMat: THREE.Material,
  trimMat: THREE.Material,
  geometries: THREE.BufferGeometry[]
): THREE.Group {
  const car = new THREE.Group();
  const lowerGeo = new THREE.BoxGeometry(1.9, 0.75, 4.4);
  const cabinGeo = new THREE.BoxGeometry(1.65, 0.65, 2.2);
  geometries.push(lowerGeo, cabinGeo);

  const lower = new THREE.Mesh(lowerGeo, bodyMat);
  lower.position.y = 0.5;
  lower.castShadow = true;
  const cabin = new THREE.Mesh(cabinGeo, trimMat);
  cabin.position.set(0, 1.15, -0.2);
  cabin.castShadow = true;
  car.add(lower, cabin);
  return car;
}

/**
 * Builds an extruded flat polygon in XZ space with top at Y = depth (via rotateX(-PI/2)).
 * Note: (x, -z) in Shape coordinates maps directly to (+x, +z) in world space after rotateX(-PI/2).
 */
function createFlatShapeGeometry(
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

export function buildForecourtAndMemorial(
  materials: PalaceMaterialLibrary
): ForecourtAndMemorialResult {
  const geometries: THREE.BufferGeometry[] = [];
  const iter4Group = new THREE.Group();
  iter4Group.name = 'Iteration4_ForecourtGatesAndVictoriaMemorial';

  const {
    gateLineZ,
    sideFenceCornerZ,
    forecourtTotalWidth,
    forecourtFrontSpan,
    mainGateCenters,
    victoriaMemorialCenterZ,
    mallAngleRad,
  } = PALACE_DIMS;

  const halfFrontW = forecourtFrontSpan / 2; // 56
  const halfTotalW = forecourtTotalWidth / 2; // 82

  // =========================================================================
  // 1) TAPERED FORECOURT FENCE, 3 MAIN GATES (-25.3, 0, +25.3) & 2 SIDE GATES
  // =========================================================================
  const centralGateOpenWidth = 7.8;
  const flankGateOpenWidth = 7.2;
  const sideGateOpenWidth = 5.6;

  const fenceSegments: Array<{ x0: number; z0: number; x1: number; z1: number }> = [
    // Front straight fence at Z = 44 (around the 3 main gate openings)
    {
      x0: -halfFrontW,
      z0: gateLineZ,
      x1: mainGateCenters[0] - flankGateOpenWidth / 2 - 1.0,
      z1: gateLineZ,
    },
    {
      x0: mainGateCenters[0] + flankGateOpenWidth / 2 + 1.0,
      z0: gateLineZ,
      x1: mainGateCenters[1] - centralGateOpenWidth / 2 - 1.0,
      z1: gateLineZ,
    },
    {
      x0: mainGateCenters[1] + centralGateOpenWidth / 2 + 1.0,
      z0: gateLineZ,
      x1: mainGateCenters[2] - flankGateOpenWidth / 2 - 1.0,
      z1: gateLineZ,
    },
    {
      x0: mainGateCenters[2] + flankGateOpenWidth / 2 + 1.0,
      z0: gateLineZ,
      x1: halfFrontW,
      z1: gateLineZ,
    },
    // Side returns from outer corners (+/-82, 28) back to Screen Wing front piers (+/-82, 0.55)
    { x0: -halfTotalW, z0: 0.55, x1: -halfTotalW, z1: sideFenceCornerZ },
    { x0: halfTotalW, z0: 0.55, x1: halfTotalW, z1: sideFenceCornerZ },
  ];

  // Diagonal flanks from (+/-56, 44) to (+/-82, 28), each interrupted by a side gate
  const sideGateLocations: Array<{
    cx: number;
    cz: number;
    angle: number;
    nx: number;
    nz: number;
  }> = [];

  for (const sign of [-1, 1]) {
    const sx0 = sign * halfFrontW;
    const sz0 = gateLineZ;
    const sx1 = sign * halfTotalW;
    const sz1 = sideFenceCornerZ;
    const dx = sx1 - sx0;
    const dz = sz1 - sz0;
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const midX = (sx0 + sx1) / 2;
    const midZ = (sz0 + sz1) / 2;
    const halfGap = sideGateOpenWidth / 2 + 1.0;

    fenceSegments.push(
      { x0: sx0, z0: sz0, x1: midX - ux * halfGap, z1: midZ - uz * halfGap },
      { x0: midX + ux * halfGap, z0: midZ + uz * halfGap, x1: sx1, z1: sz1 }
    );

    sideGateLocations.push({
      cx: midX,
      cz: midZ,
      angle: Math.atan2(dx, dz),
      nx: ux,
      nz: uz,
    });
  }

  const picketGeo = new THREE.CylinderGeometry(0.036, 0.036, 2.85, 6);
  const spearGeo = new THREE.ConeGeometry(0.085, 0.34, 4);
  geometries.push(picketGeo, spearGeo);

  const picketCoords: Array<[number, number]> = [];

  for (const seg of fenceSegments) {
    const dx = seg.x1 - seg.x0;
    const dz = seg.z1 - seg.z0;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const angle = Math.atan2(dx, dz);
    const cx = (seg.x0 + seg.x1) / 2;
    const cz = (seg.z0 + seg.z1) / 2;

    const plinthGeo = new THREE.BoxGeometry(0.76, 0.92, len);
    geometries.push(plinthGeo);
    const plinth = new THREE.Mesh(plinthGeo, materials.portlandTrim);
    plinth.position.set(cx, 0.46, cz);
    plinth.rotation.y = angle;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    iter4Group.add(plinth);

    for (const ry of [1.15, 3.45]) {
      const railGeo = new THREE.BoxGeometry(0.12, 0.1, len);
      geometries.push(railGeo);
      const rail = new THREE.Mesh(railGeo, materials.wroughtIron);
      rail.position.set(cx, ry, cz);
      rail.rotation.y = angle;
      iter4Group.add(rail);
    }

    const steps = Math.max(2, Math.floor(len / 0.48));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      picketCoords.push([seg.x0 + dx * t, seg.z0 + dz * t]);
    }
  }

  // Ceremonially swung-open gate leaves flanking the 3 front gateways
  for (const gx of mainGateCenters) {
    const openW = gx === 0 ? centralGateOpenWidth : flankGateOpenWidth;
    const leafW = openW / 2 - 0.15;
    const cypherGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.14, 14);
    const leafRailGeo = new THREE.BoxGeometry(leafW, 0.12, 0.12);
    geometries.push(cypherGeo, leafRailGeo);

    for (const leafSign of [-1, 1]) {
      const leafGroup = new THREE.Group();
      leafGroup.position.set(gx + leafSign * (openW / 2), 0, gateLineZ);
      // Swing inward toward the Forecourt (-Z) by 80 degrees
      leafGroup.rotation.y = -leafSign * Math.PI * 0.44;

      const railTop = new THREE.Mesh(leafRailGeo, materials.wroughtIron);
      railTop.position.set(-leafSign * (leafW / 2), 3.3, 0);
      const railMid = new THREE.Mesh(leafRailGeo, materials.wroughtIron);
      railMid.position.set(-leafSign * (leafW / 2), 1.8, 0);
      const cypher = new THREE.Mesh(cypherGeo, materials.giltGold);
      cypher.rotation.x = Math.PI / 2;
      cypher.position.set(-leafSign * (leafW * 0.52), 2.3, 0);
      leafGroup.add(railTop, railMid, cypher);

      for (let d = 0.32; d < leafW - 0.15; d += 0.42) {
        const bar = new THREE.Mesh(picketGeo, materials.wroughtIron);
        bar.position.set(-leafSign * d, 2.35, 0);
        bar.castShadow = true;
        const spear = new THREE.Mesh(spearGeo, materials.giltGold);
        spear.position.set(-leafSign * d, 3.92, 0);
        leafGroup.add(bar, spear);
      }
      iter4Group.add(leafGroup);
    }
  }

  // Gate leaves & piers across the 2 diagonal side gateways
  for (const sg of sideGateLocations) {
    const gateCrossGeo = new THREE.BoxGeometry(0.14, 0.14, sideGateOpenWidth);
    geometries.push(gateCrossGeo);
    const gateCross = new THREE.Mesh(gateCrossGeo, materials.wroughtIron);
    gateCross.position.set(sg.cx, 2.2, sg.cz);
    gateCross.rotation.y = sg.angle;
    iter4Group.add(gateCross);

    for (let offset = -sideGateOpenWidth / 2 + 0.4; offset <= sideGateOpenWidth / 2 - 0.4; offset += 0.44) {
      picketCoords.push([sg.cx + sg.nx * offset, sg.cz + sg.nz * offset]);
    }

    for (const side of [-1, 1]) {
      const pier = createGatePierGroup(materials, geometries, 'urn');
      pier.position.set(
        sg.cx + sg.nx * side * (sideGateOpenWidth / 2 + 0.9),
        0,
        sg.cz + sg.nz * side * (sideGateOpenWidth / 2 + 0.9)
      );
      pier.rotation.y = sg.angle;
      iter4Group.add(pier);
    }
  }

  const picketInst = new THREE.InstancedMesh(picketGeo, materials.wroughtIron, picketCoords.length);
  const spearInst = new THREE.InstancedMesh(spearGeo, materials.giltGold, picketCoords.length);
  const dummy = new THREE.Object3D();

  picketCoords.forEach(([px, pz], i) => {
    dummy.position.set(px, 2.35, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    picketInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px, 3.92, pz);
    dummy.updateMatrix();
    spearInst.setMatrixAt(i, dummy.matrix);
  });

  picketInst.castShadow = true;
  picketInst.instanceMatrix.needsUpdate = true;
  picketInst.computeBoundingSphere();
  spearInst.instanceMatrix.needsUpdate = true;
  spearInst.computeBoundingSphere();
  iter4Group.add(picketInst, spearInst);

  // Monumental Gate Piers flanking all 3 front gateways + front/outer corner piers
  for (const gx of mainGateCenters) {
    const isCenterGate = gx === 0;
    const openW = isCenterGate ? centralGateOpenWidth : flankGateOpenWidth;
    for (const side of [-1, 1]) {
      const pier = createGatePierGroup(materials, geometries, isCenterGate ? 'lion' : 'urn');
      pier.position.set(gx + side * (openW / 2 + 0.95), 0, gateLineZ);
      iter4Group.add(pier);
    }
  }
  for (const sign of [-1, 1]) {
    const frontBendPier = createGatePierGroup(materials, geometries, 'urn');
    frontBendPier.position.set(sign * halfFrontW, 0, gateLineZ);
    iter4Group.add(frontBendPier);

    const outerCornerPier = createGatePierGroup(materials, geometries, 'urn');
    outerCornerPier.position.set(sign * halfTotalW, 0, sideFenceCornerZ);
    iter4Group.add(outerCornerPier);
  }

  // Sentry Boxes & Royal Foot Guards inside the 3 main gates
  for (const sign of [-1, 1]) {
    const sentry = createSentryBoxGroup(materials, geometries);
    sentry.position.set(sign * 16.4, 0, gateLineZ - 2.3);
    iter4Group.add(sentry);

    const guard1 = createFootGuardGroup(materials, geometries);
    guard1.position.set(sign * 16.4, 0, gateLineZ - 0.9);
    iter4Group.add(guard1);

    const guard2 = createFootGuardGroup(materials, geometries);
    guard2.position.set(sign * 5.8, 0, gateLineZ - 2.5);
    iter4Group.add(guard2);
  }

  // =========================================================================
  // 2) SOUTH FORECOURT GATEHOUSES (P) & PARKED ROYAL VEHICLES
  // =========================================================================
  // Detailed lodge gatehouses at (P) beside South Screen Wing & Spur Road
  const gatehouseGroup = new THREE.Group();
  gatehouseGroup.position.set(-96, 0, 6);
  gatehouseGroup.rotation.y = -0.52;

  const ghPlinthGeo = new THREE.BoxGeometry(10.9, 0.45, 13.9);
  const ghMainGeo = new THREE.BoxGeometry(10.5, 4.4, 13.5);
  const ghCorniceGeo = new THREE.BoxGeometry(11.1, 0.35, 14.1);
  const ghRoofGeo = new THREE.CylinderGeometry(3.2, 5.4, 1.5, 4);
  ghRoofGeo.rotateY(Math.PI / 4);
  ghRoofGeo.scale(1.35, 1, 1.75);
  const ghChimneyGeo = new THREE.BoxGeometry(1.2, 1.8, 0.95);
  const ghWinFrameGeo = new THREE.BoxGeometry(0.24, 1.85, 1.25);
  const ghWinGlassGeo = new THREE.BoxGeometry(0.28, 1.55, 0.98);
  const ghDoorGeo = new THREE.BoxGeometry(0.28, 2.75, 1.65);
  geometries.push(
    ghPlinthGeo,
    ghMainGeo,
    ghCorniceGeo,
    ghRoofGeo,
    ghChimneyGeo,
    ghWinFrameGeo,
    ghWinGlassGeo,
    ghDoorGeo
  );

  const ghPlinth = new THREE.Mesh(ghPlinthGeo, materials.portlandTrim);
  ghPlinth.position.y = 0.225;
  const ghMain = new THREE.Mesh(ghMainGeo, materials.bathStone);
  ghMain.position.y = 2.65;
  ghMain.castShadow = true;
  ghMain.receiveShadow = true;
  const ghCornice = new THREE.Mesh(ghCorniceGeo, materials.portlandTrim);
  ghCornice.position.y = 5.0;
  const ghRoof = new THREE.Mesh(ghRoofGeo, materials.slateRoof);
  ghRoof.position.y = 5.85;
  ghRoof.castShadow = true;
  const ghChimney = new THREE.Mesh(ghChimneyGeo, materials.portlandTrim);
  ghChimney.position.set(-2.2, 6.2, -3.5);
  gatehouseGroup.add(ghPlinth, ghMain, ghCornice, ghRoof, ghChimney);

  const ghDoor = new THREE.Mesh(ghDoorGeo, materials.archVoidDark);
  ghDoor.position.set(5.26, 1.65, 0);
  gatehouseGroup.add(ghDoor);
  for (const wz of [-4.2, 4.2]) {
    const wf = new THREE.Mesh(ghWinFrameGeo, materials.windowFrame);
    wf.position.set(5.24, 2.75, wz);
    const wg = new THREE.Mesh(ghWinGlassGeo, materials.windowGlass);
    wg.position.set(5.28, 2.75, wz);
    gatehouseGroup.add(wf, wg);
  }
  iter4Group.add(gatehouseGroup);

  const annexGroup = new THREE.Group();
  annexGroup.position.set(-91, 0, 15.5);
  annexGroup.rotation.y = -0.52;
  const annexBodyGeo = new THREE.BoxGeometry(7.2, 4.1, 8.2);
  const annexTrimGeo = new THREE.BoxGeometry(7.6, 0.3, 8.6);
  const annexRoofGeo = new THREE.BoxGeometry(7.0, 0.75, 8.0);
  geometries.push(annexBodyGeo, annexTrimGeo, annexRoofGeo);
  const annexBody = new THREE.Mesh(annexBodyGeo, materials.bathStoneDark);
  annexBody.position.y = 2.05;
  annexBody.castShadow = true;
  const annexTrim = new THREE.Mesh(annexTrimGeo, materials.portlandTrim);
  annexTrim.position.y = 4.25;
  const annexRoof = new THREE.Mesh(annexRoofGeo, materials.slateRoof);
  annexRoof.position.y = 4.75;
  annexGroup.add(annexBody, annexTrim, annexRoof);
  for (const wz of [-2.1, 2.1]) {
    const wf = new THREE.Mesh(ghWinFrameGeo, materials.windowFrame);
    wf.position.set(3.58, 2.45, wz);
    const wg = new THREE.Mesh(ghWinGlassGeo, materials.windowGlass);
    wg.position.set(3.62, 2.45, wz);
    annexGroup.add(wf, wg);
  }
  iter4Group.add(annexGroup);

  // Subtle parked ceremonial cars along the South & North Screen Wings (matching aerial photo)
  for (let i = 0; i < 4; i++) {
    const carSouth = createParkedRoyalVehicle(
      materials.wroughtIron,
      materials.windowGlass,
      geometries
    );
    carSouth.position.set(-60 - i * 4.2, 0.05, 5.2);
    iter4Group.add(carSouth);

    const carNorth = createParkedRoyalVehicle(
      materials.wroughtIron,
      materials.windowGlass,
      geometries
    );
    carNorth.position.set(60 + i * 4.2, 0.05, 5.2);
    iter4Group.add(carNorth);
  }

  // Changing of the Guard Parade Platoons on the Forecourt (iconic feature of aerial photo)
  const paradeSpots: Array<[number, number]> = [];
  const addPlatoon = (x0: number, z0: number, cols: number, rows: number, spacing = 1.45) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        paradeSpots.push([x0 + (c - (cols - 1) / 2) * spacing, z0 + r * spacing]);
      }
    }
  };
  addPlatoon(-25, 22, 6, 4);
  addPlatoon(-10, 27, 6, 3);
  addPlatoon(9, 22, 6, 4);
  addPlatoon(28, 27, 5, 4);

  const pLegGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.85, 6);
  const pTunicGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.68, 8);
  const pHatGeo = new THREE.CapsuleGeometry(0.145, 0.25, 4, 8);
  geometries.push(pLegGeo, pTunicGeo, pHatGeo);

  const pLegInst = new THREE.InstancedMesh(pLegGeo, materials.guardBearskinBlack, paradeSpots.length);
  const pTunicInst = new THREE.InstancedMesh(pTunicGeo, materials.guardTunicRed, paradeSpots.length);
  const pHatInst = new THREE.InstancedMesh(pHatGeo, materials.guardBearskinBlack, paradeSpots.length);

  paradeSpots.forEach(([px, pz], idx) => {
    dummy.position.set(px, 0.45, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pLegInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(px, 1.18, pz);
    dummy.updateMatrix();
    pTunicInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(px, 1.84, pz);
    dummy.updateMatrix();
    pHatInst.setMatrixAt(idx, dummy.matrix);
  });
  for (const inst of [pLegInst, pTunicInst, pHatInst]) {
    inst.castShadow = true;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    iter4Group.add(inst);
  }

  // Ceremonial Forecourt Bollards lining the 3 gravel walkways & Memorial ring
  const bollardGeo = new THREE.CylinderGeometry(0.14, 0.19, 0.95, 8);
  geometries.push(bollardGeo);
  const bollardCoords: Array<[number, number]> = [];
  for (const gx of mainGateCenters) {
    for (let bz = 8; bz <= 40; bz += 6.4) {
      bollardCoords.push([gx - 3.6, bz], [gx + 3.6, bz]);
    }
  }
  const bollardInst = new THREE.InstancedMesh(bollardGeo, materials.wroughtIron, bollardCoords.length);
  bollardCoords.forEach(([bx, bz], i) => {
    dummy.position.set(bx, 0.5, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bollardInst.setMatrixAt(i, dummy.matrix);
  });
  bollardInst.castShadow = true;
  bollardInst.instanceMatrix.needsUpdate = true;
  bollardInst.computeBoundingSphere();
  iter4Group.add(bollardInst);

  // Iconic Red London Double-Decker Bus & Vehicles on Roundabout / Spur Road (from aerial photo)
  const busGroup = new THREE.Group();
  const busBodyGeo = new THREE.BoxGeometry(2.5, 3.85, 9.4);
  const busRoofGeo = new THREE.BoxGeometry(2.35, 0.28, 9.0);
  const busBeltGeo = new THREE.BoxGeometry(2.54, 0.22, 9.42);
  const busGlassBandGeo = new THREE.BoxGeometry(2.56, 0.84, 8.6);
  const busWheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.28, 12);
  busWheelGeo.rotateZ(Math.PI / 2);
  geometries.push(busBodyGeo, busRoofGeo, busBeltGeo, busGlassBandGeo, busWheelGeo);

  const busBody = new THREE.Mesh(busBodyGeo, materials.londonBusRed);
  busBody.position.y = 2.22;
  busBody.castShadow = true;
  const busRoof = new THREE.Mesh(busRoofGeo, materials.londonBusRed);
  busRoof.position.y = 4.24;
  const busBelt = new THREE.Mesh(busBeltGeo, materials.portlandTrim);
  busBelt.position.y = 2.3;
  const busUpperWin = new THREE.Mesh(busGlassBandGeo, materials.windowGlass);
  busUpperWin.position.y = 3.35;
  const busLowerWin = new THREE.Mesh(busGlassBandGeo, materials.windowGlass);
  busLowerWin.position.y = 1.48;
  busGroup.add(busBody, busRoof, busBelt, busUpperWin, busLowerWin);

  for (const [wx, wz] of [
    [-1.18, 2.8],
    [1.18, 2.8],
    [-1.18, -2.8],
    [1.18, -2.8],
  ]) {
    const wheel = new THREE.Mesh(busWheelGeo, materials.guardBearskinBlack);
    wheel.position.set(wx, 0.46, wz);
    busGroup.add(wheel);
  }
  busGroup.position.set(-34, 0.06, victoriaMemorialCenterZ - 14);
  busGroup.rotation.y = 0.72;
  iter4Group.add(busGroup);

  const roadCarSpecs: Array<[number, number, number]> = [
    [-46, 56, 0.92],
    [-64, 42, 0.85],
    [-82, 26, 0.78],
    [22, 108, -0.35],
    [32, 128, -0.38],
  ];
  for (const [cx, cz, ry] of roadCarSpecs) {
    const roadCar = createParkedRoyalVehicle(
      materials.wroughtIron,
      materials.windowGlass,
      geometries
    );
    roadCar.position.set(cx, 0.04, cz);
    roadCar.rotation.y = ry;
    iter4Group.add(roadCar);
  }

  // =========================================================================
  // 3) QUEEN VICTORIA MEMORIAL (1911) AT Z = 82 (ALIGNED TO THE MALL +22°)
  // =========================================================================
  const memorialGroup = new THREE.Group();
  memorialGroup.position.set(0, 0, victoriaMemorialCenterZ);
  memorialGroup.rotation.y = mallAngleRad;

  const steps = [
    { r: 16.5, h: 0.45, y: 0.225, mat: materials.granitePaving },
    { r: 15.2, h: 0.45, y: 0.675, mat: materials.granitePaving },
    { r: 13.8, h: 0.55, y: 1.225, mat: materials.carraraMarble },
  ];
  for (const st of steps) {
    const geo = new THREE.CylinderGeometry(st.r, st.r + 0.25, st.h, 48);
    geometries.push(geo);
    const m = new THREE.Mesh(geo, st.mat);
    m.position.y = st.y;
    m.receiveShadow = true;
    m.castShadow = true;
    memorialGroup.add(m);
  }

  const waterPoolGeo = new THREE.CylinderGeometry(12.6, 12.6, 0.32, 48);
  const rimGeo = new THREE.TorusGeometry(13.1, 0.48, 12, 48);
  rimGeo.rotateX(Math.PI / 2);
  geometries.push(waterPoolGeo, rimGeo);

  const waterPool = new THREE.Mesh(waterPoolGeo, materials.fountainWater);
  waterPool.position.y = 1.62;
  memorialGroup.add(waterPool);

  const poolRim = new THREE.Mesh(rimGeo, materials.carraraMarble);
  poolRim.position.y = 1.66;
  poolRim.castShadow = true;
  memorialGroup.add(poolRim);

  const innerBaseGeo = new THREE.CylinderGeometry(5.6, 6.2, 2.2, 24);
  const middlePlinthGeo = new THREE.BoxGeometry(5.8, 5.2, 5.8);
  const upperPylonGeo = new THREE.BoxGeometry(3.4, 9.6, 3.4);
  const pylonCorniceGeo = new THREE.BoxGeometry(4.1, 0.85, 4.1);
  geometries.push(innerBaseGeo, middlePlinthGeo, upperPylonGeo, pylonCorniceGeo);

  const innerBase = new THREE.Mesh(innerBaseGeo, materials.carraraMarble);
  innerBase.position.y = 2.6;
  innerBase.castShadow = true;
  memorialGroup.add(innerBase);

  const middlePlinth = new THREE.Mesh(middlePlinthGeo, materials.carraraMarble);
  middlePlinth.position.y = 6.2;
  middlePlinth.castShadow = true;
  memorialGroup.add(middlePlinth);

  const upperPylon = new THREE.Mesh(upperPylonGeo, materials.carraraMarble);
  upperPylon.position.y = 13.4;
  upperPylon.castShadow = true;
  memorialGroup.add(upperPylon);

  const pylonCornice = new THREE.Mesh(pylonCorniceGeo, materials.carraraMarble);
  pylonCornice.position.y = 18.5;
  pylonCornice.castShadow = true;
  memorialGroup.add(pylonCornice);

  // Gilt Bronze Ornamental Frieze Bands around Memorial Pylon
  const giltBandGeo = new THREE.BoxGeometry(3.62, 0.28, 3.62);
  geometries.push(giltBandGeo);
  for (const gy of [9.0, 17.85]) {
    const band = new THREE.Mesh(giltBandGeo, materials.giltGold);
    band.position.y = gy;
    memorialGroup.add(band);
  }

  // 4 Projecting Grand Marble Stairways extending radially from the Circular Fountain Rim
  const stairBlockGeo = new THREE.BoxGeometry(5.6, 0.52, 4.4);
  const stairWingGeo = new THREE.BoxGeometry(0.65, 1.35, 4.5);
  geometries.push(stairBlockGeo, stairWingGeo);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    const stairGrp = new THREE.Group();
    stairGrp.rotation.y = ang;
    for (let st = 0; st < 3; st++) {
      const tread = new THREE.Mesh(stairBlockGeo, materials.carraraMarble);
      tread.position.set(0, 0.26 + st * 0.42, 16.4 - st * 1.15);
      tread.receiveShadow = true;
      tread.castShadow = true;
      stairGrp.add(tread);
    }
    for (const sx of [-3.0, 3.0]) {
      const cheek = new THREE.Mesh(stairWingGeo, materials.carraraMarble);
      cheek.position.set(sx, 0.85, 15.2);
      cheek.castShadow = true;
      stairGrp.add(cheek);
    }
    memorialGroup.add(stairGrp);
  }

  // Seated Queen Victoria facing East down The Mall
  const throneGeo = new THREE.BoxGeometry(2.1, 2.8, 1.8);
  const queenBodyGeo = new THREE.CylinderGeometry(0.55, 0.92, 2.2, 12);
  const queenHeadGeo = new THREE.SphereGeometry(0.38, 10, 10);
  geometries.push(throneGeo, queenBodyGeo, queenHeadGeo);

  const throne = new THREE.Mesh(throneGeo, materials.carraraMarble);
  throne.position.set(0, 5.6, 3.2);
  throne.castShadow = true;
  const queenBody = new THREE.Mesh(queenBodyGeo, materials.carraraMarble);
  queenBody.position.set(0, 5.8, 3.55);
  const queenHead = new THREE.Mesh(queenHeadGeo, materials.carraraMarble);
  queenHead.position.set(0, 7.15, 3.55);
  memorialGroup.add(throne, queenBody, queenHead);

  for (const [rx, rz] of [
    [0, -3.25],
    [3.25, 0],
    [-3.25, 0],
  ]) {
    const allegGeo = new THREE.CylinderGeometry(0.55, 0.72, 3.2, 10);
    geometries.push(allegGeo);
    const alleg = new THREE.Mesh(allegGeo, materials.carraraMarble);
    alleg.position.set(rx, 5.8, rz);
    alleg.castShadow = true;
    memorialGroup.add(alleg);
  }

  const wingedVictory = createWingedVictoryGroup(materials.giltGold, geometries);
  wingedVictory.position.set(0, 18.9, 0);
  memorialGroup.add(wingedVictory);

  const radialPositions = computeVictoriaMemorialPositions();
  const radialPlinthGeo = new THREE.BoxGeometry(2.8, 2.3, 2.8);
  const lionBodyGeo = new THREE.BoxGeometry(1.1, 0.95, 1.9);
  const lionChestGeo = new THREE.CylinderGeometry(0.58, 0.62, 1.15, 10);
  const lionHeadGeo = new THREE.SphereGeometry(0.46, 10, 10);
  geometries.push(radialPlinthGeo, lionBodyGeo, lionChestGeo, lionHeadGeo);

  for (const rp of radialPositions) {
    const lx = rp.x;
    const lz = rp.z - victoriaMemorialCenterZ;
    const radialGroup = new THREE.Group();
    radialGroup.position.set(lx, 0, lz);
    radialGroup.rotation.y = Math.atan2(lx, lz);

    const rPlinth = new THREE.Mesh(radialPlinthGeo, materials.carraraMarble);
    rPlinth.position.y = 2.45;
    rPlinth.castShadow = true;
    radialGroup.add(rPlinth);

    const lionBody = new THREE.Mesh(lionBodyGeo, materials.wroughtIron);
    lionBody.position.set(0, 4.05, 0);
    lionBody.castShadow = true;
    const lionChest = new THREE.Mesh(lionChestGeo, materials.wroughtIron);
    lionChest.position.set(0, 4.35, 0.55);
    const lionHead = new THREE.Mesh(lionHeadGeo, materials.wroughtIron);
    lionHead.position.set(0, 4.95, 0.72);
    radialGroup.add(lionBody, lionChest, lionHead);

    memorialGroup.add(radialGroup);
  }

  const jetGeo = new THREE.CylinderGeometry(0.1, 0.42, 2.4, 10, 1, true);
  geometries.push(jetGeo);
  const fountainJets: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const jet = new THREE.Mesh(jetGeo, materials.fountainWater);
    jet.position.set(Math.cos(a) * 8.6, 2.5, Math.sin(a) * 8.6);
    memorialGroup.add(jet);
    fountainJets.push(jet);
  }

  iter4Group.add(memorialGroup);

  // =========================================================================
  // 4) QUEEN'S GARDENS TWIN CRESCENT LAWNS & SCARLET FLOWERBED PARTERRES
  // =========================================================================
  // Framed cleanly in the foreground of the aerial photo flanking The Mall exit
  const queensGardensGroup = new THREE.Group();
  queensGardensGroup.position.set(0, 0, victoriaMemorialCenterZ);
  queensGardensGroup.rotation.y = mallAngleRad;

  for (const side of [-1, 1]) {
    // Granite outer curb framing the crescent lawn
    const curbPts: Array<[number, number]> = [
      [side * 16.5, 38],
      [side * 42, 24],
      [side * 54, 42],
      [side * 52, 68],
      [side * 34, 80],
      [side * 16.5, 76],
    ];
    const curbGeo = createFlatShapeGeometry(curbPts, 0.04);
    geometries.push(curbGeo);
    const curbMesh = new THREE.Mesh(curbGeo, materials.granitePaving);
    curbMesh.position.y = 0.02;
    curbMesh.receiveShadow = true;
    queensGardensGroup.add(curbMesh);

    // Emerald lawn inside the crescent
    const lawnPts: Array<[number, number]> = [
      [side * 18.0, 40],
      [side * 41, 27],
      [side * 51.5, 43],
      [side * 49.5, 66],
      [side * 33.5, 77],
      [side * 18.0, 73.5],
    ];
    const lawnGeo = createFlatShapeGeometry(lawnPts, 0.04);
    geometries.push(lawnGeo);
    const lawnMesh = new THREE.Mesh(lawnGeo, materials.gardenLawn);
    lawnMesh.position.y = 0.048;
    lawnMesh.receiveShadow = true;
    queensGardensGroup.add(lawnMesh);

    // Outer scarlet geranium ribbon bed + inner central scarlet parterre (seen in aerial photo)
    const outerBedPts: Array<[number, number]> = [
      [side * 22, 44],
      [side * 39.5, 33],
      [side * 46, 44.5],
      [side * 44, 62],
      [side * 33, 70],
      [side * 22, 67],
    ];
    const outerBedGeo = createFlatShapeGeometry(outerBedPts, 0.04);
    geometries.push(outerBedGeo);
    const outerBedMesh = new THREE.Mesh(outerBedGeo, materials.flowerbedRed);
    outerBedMesh.position.y = 0.076;
    queensGardensGroup.add(outerBedMesh);

    // Inner grass ring separating outer ribbon from central flowerbed island
    const innerLawnPts: Array<[number, number]> = [
      [side * 24.5, 46.5],
      [side * 38.2, 37.5],
      [side * 43, 46],
      [side * 41.2, 59.5],
      [side * 32.5, 66],
      [side * 24.5, 63.5],
    ];
    const innerLawnGeo = createFlatShapeGeometry(innerLawnPts, 0.04);
    geometries.push(innerLawnGeo);
    const innerLawnMesh = new THREE.Mesh(innerLawnGeo, materials.gardenLawn);
    innerLawnMesh.position.y = 0.104;
    innerLawnMesh.receiveShadow = true;
    queensGardensGroup.add(innerLawnMesh);

    const centerBedPts: Array<[number, number]> = [
      [side * 29.5, 49.5],
      [side * 36.2, 44.5],
      [side * 38.5, 50.5],
      [side * 36.5, 58.5],
      [side * 30.0, 59.5],
    ];
    const centerBedGeo = createFlatShapeGeometry(centerBedPts, 0.04);
    geometries.push(centerBedGeo);
    const centerBedMesh = new THREE.Mesh(centerBedGeo, materials.flowerbedRed);
    centerBedMesh.position.y = 0.132;
    queensGardensGroup.add(centerBedMesh);

    // Clipped Evergreen Topiary Shrubs along the crescent corners (seen in aerial photo)
    const topiaryGeo = new THREE.SphereGeometry(0.95, 10, 8);
    geometries.push(topiaryGeo);
    for (const [tx, tz] of [
      [side * 20, 42],
      [side * 20, 68],
      [side * 44, 38],
      [side * 45, 62],
    ]) {
      const shrub = new THREE.Mesh(topiaryGeo, materials.treeFoliage);
      shrub.scale.set(1.0, 0.85, 1.0);
      shrub.position.set(tx, 0.72, tz);
      shrub.castShadow = true;
      queensGardensGroup.add(shrub);
    }
  }

  iter4Group.add(queensGardensGroup);

  // =========================================================================
  // 5) VICTORIAN CAST-IRON LAMP STANDARDS AROUND FORECOURT & MEMORIAL PLAZA
  // =========================================================================
  const lampPostGeo = new THREE.CylinderGeometry(0.08, 0.16, 4.4, 8);
  const lampGlobeGeo = new THREE.SphereGeometry(0.32, 10, 10);
  geometries.push(lampPostGeo, lampGlobeGeo);

  const lampCoords: Array<[number, number]> = [
    [-58, 16],
    [58, 16],
    [-44, 34],
    [44, 34],
    [-16, 12],
    [16, 12],
    [-25.3, 56],
    [25.3, 56],
    [-28, 80],
    [28, 80],
    [-22, 104],
    [22, 104],
  ];

  const postInst = new THREE.InstancedMesh(lampPostGeo, materials.wroughtIron, lampCoords.length);
  const globeInst = new THREE.InstancedMesh(lampGlobeGeo, materials.lanternGlow, lampCoords.length);
  lampCoords.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 2.2, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, 4.6, lz);
    dummy.updateMatrix();
    globeInst.setMatrixAt(i, dummy.matrix);
  });
  postInst.castShadow = true;
  postInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  globeInst.instanceMatrix.needsUpdate = true;
  globeInst.computeBoundingSphere();
  iter4Group.add(postInst, globeInst);

  const updateFountains = (elapsedTime: number) => {
    fountainJets.forEach((jet, idx) => {
      const pulse = 0.88 + Math.sin(elapsedTime * 4.5 + idx * 0.9) * 0.18;
      jet.scale.set(1, pulse, 1);
      jet.position.y = 1.65 + pulse * 1.1;
    });
  };

  return {
    iter4Group,
    updateFountains,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
