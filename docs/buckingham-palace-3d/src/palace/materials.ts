import * as THREE from 'three';
import { IterationLevel, LIGHTING_CONFIGS, LightingMode } from './architecture';
import { PalaceTextureSet } from './textures';

export interface PalaceMaterialLibrary {
  portlandStone: THREE.MeshStandardMaterial;
  portlandRusticated: THREE.MeshStandardMaterial;
  portlandTrim: THREE.MeshStandardMaterial;
  bathStone: THREE.MeshStandardMaterial;
  bathStoneDark: THREE.MeshStandardMaterial;
  archVoidDark: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshPhysicalMaterial;
  windowFrame: THREE.MeshStandardMaterial;
  windowInteriorGlow: THREE.MeshStandardMaterial;
  wroughtIron: THREE.MeshStandardMaterial;
  giltGold: THREE.MeshStandardMaterial;
  carraraMarble: THREE.MeshStandardMaterial;
  fountainWater: THREE.MeshPhysicalMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  forecourtGravel: THREE.MeshStandardMaterial;
  quadrangleGravel: THREE.MeshStandardMaterial;
  mallAsphalt: THREE.MeshStandardMaterial;
  londonRoadAsphalt: THREE.MeshStandardMaterial;
  granitePaving: THREE.MeshStandardMaterial;
  gardenLawn: THREE.MeshStandardMaterial;
  flowerbedRed: THREE.MeshStandardMaterial;
  londonBusRed: THREE.MeshStandardMaterial;
  guardTunicRed: THREE.MeshStandardMaterial;
  guardBearskinBlack: THREE.MeshStandardMaterial;
  sentryWood: THREE.MeshStandardMaterial;
  treeBark: THREE.MeshStandardMaterial;
  treeFoliage: THREE.MeshStandardMaterial;
  royalStandard: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  applyIterationMode: (iteration: IterationLevel) => void;
  applyLightingMode: (mode: LightingMode) => void;
  setWireframe: (enabled: boolean) => void;
  dispose: () => void;
}

export function createPalaceMaterials(
  textures: PalaceTextureSet,
  isSoftwareGl: boolean
): PalaceMaterialLibrary {
  const portlandStone = new THREE.MeshStandardMaterial({
    color: 0xf1ece2,
    map: textures.portlandAlbedo,
    bumpMap: textures.portlandBump,
    bumpScale: 0.1,
    roughness: 0.84,
    metalness: 0.04,
  });

  const portlandRusticated = new THREE.MeshStandardMaterial({
    color: 0xd4c8b2,
    map: textures.portlandAlbedo,
    bumpMap: textures.rusticatedBump,
    bumpScale: 0.18,
    roughness: 0.88,
    metalness: 0.03,
  });

  const portlandTrim = new THREE.MeshStandardMaterial({
    color: 0xd9ceba,
    bumpMap: textures.portlandBump,
    bumpScale: 0.05,
    roughness: 0.74,
    metalness: 0.05,
  });

  // 1820s Nash / Blore warm honey-ochre Bath stone for Quadrangle, Ballroom & Garden Front
  const bathStone = new THREE.MeshStandardMaterial({
    color: 0xd5bb92,
    map: textures.portlandAlbedo,
    bumpMap: textures.portlandBump,
    bumpScale: 0.11,
    roughness: 0.86,
    metalness: 0.03,
  });

  const bathStoneDark = new THREE.MeshStandardMaterial({
    color: 0xb99d74,
    map: textures.portlandAlbedo,
    bumpMap: textures.rusticatedBump,
    bumpScale: 0.16,
    roughness: 0.9,
    metalness: 0.03,
  });

  const archVoidDark = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.94,
    metalness: 0.06,
  });

  const slateRoof = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.slateAlbedo,
    bumpMap: textures.slateBump,
    bumpScale: 0.12,
    roughness: 0.56,
    metalness: 0.14,
  });

  const windowGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd6eaf8,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: isSoftwareGl ? 0.25 : 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.92,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const windowFrame = new THREE.MeshStandardMaterial({
    color: 0xe9e1d0,
    roughness: 0.54,
    metalness: 0.05,
  });

  const windowInteriorGlow = new THREE.MeshStandardMaterial({
    color: 0x1f1a14,
    emissive: new THREE.Color(0xffb85c),
    emissiveIntensity: 0.08,
    roughness: 0.9,
  });

  const wroughtIron = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    roughness: 0.38,
    metalness: 0.84,
  });

  const giltGold = new THREE.MeshStandardMaterial({
    color: 0xe6b544,
    roughness: 0.19,
    metalness: 0.92,
  });

  const carraraMarble = new THREE.MeshStandardMaterial({
    color: 0xe7e3da,
    roughness: 0.36,
    metalness: 0.04,
  });

  const fountainWater = new THREE.MeshPhysicalMaterial({
    color: 0x3b8c92,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.84,
  });

  const lanternGlow = new THREE.MeshStandardMaterial({
    color: 0xffe8b8,
    emissive: new THREE.Color(0xffc66d),
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });

  const forecourtGravel = new THREE.MeshStandardMaterial({
    color: 0xebe0cd,
    map: textures.gravelAlbedo,
    bumpMap: textures.gravelBump,
    bumpScale: 0.14,
    roughness: 0.94,
    metalness: 0.02,
  });

  const quadrangleGravel = new THREE.MeshStandardMaterial({
    color: 0xd9bf9a,
    map: textures.gravelAlbedo,
    bumpMap: textures.gravelBump,
    bumpScale: 0.12,
    roughness: 0.94,
    metalness: 0.02,
  });

  const mallAsphalt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.mallAsphaltAlbedo,
    roughness: 0.88,
    metalness: 0.04,
  });

  const londonRoadAsphalt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.roadTarmacAlbedo,
    bumpMap: textures.gravelBump,
    bumpScale: 0.04,
    roughness: 0.86,
    metalness: 0.04,
  });

  const granitePaving = new THREE.MeshStandardMaterial({
    color: 0xa6a198,
    bumpMap: textures.gravelBump,
    bumpScale: 0.06,
    roughness: 0.8,
    metalness: 0.05,
  });

  const gardenLawn = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.lawnAlbedo,
    roughness: 0.92,
    metalness: 0.0,
  });

  const flowerbedRed = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.flowerbedAlbedo,
    roughness: 0.9,
    metalness: 0.0,
  });

  const londonBusRed = new THREE.MeshStandardMaterial({
    color: 0xc21e24,
    roughness: 0.34,
    metalness: 0.25,
  });

  const guardTunicRed = new THREE.MeshStandardMaterial({
    color: 0xb51924,
    roughness: 0.72,
    metalness: 0.04,
  });

  const guardBearskinBlack = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    roughness: 0.9,
    metalness: 0.02,
  });

  const sentryWood = new THREE.MeshStandardMaterial({
    color: 0x7b5a3b,
    roughness: 0.74,
    metalness: 0.05,
  });

  const treeBark = new THREE.MeshStandardMaterial({
    color: 0x564b3f,
    roughness: 0.92,
    metalness: 0.02,
  });

  const treeFoliage = new THREE.MeshStandardMaterial({
    color: 0x527340,
    roughness: 0.86,
    metalness: 0.0,
  });

  const royalStandard = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.royalStandardAlbedo,
    roughness: 0.7,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadowAlpha,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const allMaterials = [
    portlandStone,
    portlandRusticated,
    portlandTrim,
    bathStone,
    bathStoneDark,
    archVoidDark,
    slateRoof,
    windowGlass,
    windowFrame,
    windowInteriorGlow,
    wroughtIron,
    giltGold,
    carraraMarble,
    fountainWater,
    lanternGlow,
    forecourtGravel,
    quadrangleGravel,
    mallAsphalt,
    londonRoadAsphalt,
    granitePaving,
    gardenLawn,
    flowerbedRed,
    londonBusRed,
    guardTunicRed,
    guardBearskinBlack,
    sentryWood,
    treeBark,
    treeFoliage,
    royalStandard,
    contactShadow,
  ];

  const applyIterationMode = (iteration: IterationLevel) => {
    const useRichTextures = iteration >= 5;

    portlandStone.map = useRichTextures ? textures.portlandAlbedo : null;
    portlandStone.bumpMap = useRichTextures ? textures.portlandBump : null;
    portlandStone.color.setHex(useRichTextures ? 0xf1ece2 : iteration === 1 ? 0xcac2b0 : 0xd3cab7);
    portlandStone.needsUpdate = true;

    portlandRusticated.map = useRichTextures ? textures.portlandAlbedo : null;
    portlandRusticated.bumpMap = useRichTextures ? textures.rusticatedBump : null;
    portlandRusticated.color.setHex(useRichTextures ? 0xd4c8b2 : 0xb5a891);
    portlandRusticated.needsUpdate = true;

    bathStone.map = useRichTextures ? textures.portlandAlbedo : null;
    bathStone.bumpMap = useRichTextures ? textures.portlandBump : null;
    bathStone.color.setHex(useRichTextures ? 0xd5bb92 : iteration === 1 ? 0xc0aa86 : 0xc6af89);
    bathStone.needsUpdate = true;

    bathStoneDark.map = useRichTextures ? textures.portlandAlbedo : null;
    bathStoneDark.bumpMap = useRichTextures ? textures.rusticatedBump : null;
    bathStoneDark.color.setHex(useRichTextures ? 0xb99d74 : 0xa58e6b);
    bathStoneDark.needsUpdate = true;

    slateRoof.map = useRichTextures ? textures.slateAlbedo : null;
    slateRoof.bumpMap = useRichTextures ? textures.slateBump : null;
    slateRoof.color.setHex(useRichTextures ? 0xffffff : 0x3b424d);
    slateRoof.needsUpdate = true;

    forecourtGravel.map = useRichTextures ? textures.gravelAlbedo : null;
    forecourtGravel.bumpMap = useRichTextures ? textures.gravelBump : null;
    forecourtGravel.color.setHex(useRichTextures ? 0xebe0cd : 0xb5a387);
    forecourtGravel.needsUpdate = true;

    quadrangleGravel.map = useRichTextures ? textures.gravelAlbedo : null;
    quadrangleGravel.bumpMap = useRichTextures ? textures.gravelBump : null;
    quadrangleGravel.color.setHex(useRichTextures ? 0xd9bf9a : 0xb09370);
    quadrangleGravel.needsUpdate = true;

    mallAsphalt.map = useRichTextures ? textures.mallAsphaltAlbedo : null;
    mallAsphalt.color.setHex(useRichTextures ? 0xffffff : 0x7e433d);
    mallAsphalt.needsUpdate = true;

    londonRoadAsphalt.map = useRichTextures ? textures.roadTarmacAlbedo : null;
    londonRoadAsphalt.color.setHex(useRichTextures ? 0xffffff : 0x5d6470);
    londonRoadAsphalt.needsUpdate = true;

    flowerbedRed.map = useRichTextures ? textures.flowerbedAlbedo : null;
    flowerbedRed.color.setHex(useRichTextures ? 0xffffff : 0xb6242a);
    flowerbedRed.needsUpdate = true;

    gardenLawn.map = useRichTextures ? textures.lawnAlbedo : null;
    gardenLawn.color.setHex(useRichTextures ? 0xffffff : 0x4d6b3d);
    gardenLawn.needsUpdate = true;
  };

  const applyLightingMode = (mode: LightingMode) => {
    const cfg = LIGHTING_CONFIGS[mode];
    windowInteriorGlow.emissiveIntensity = cfg.windowEmissiveIntensity;
    windowGlass.emissive.setHex(mode === 'daylight' ? 0x000000 : 0xffb357);
    windowGlass.emissiveIntensity = mode === 'dusk' ? 0.16 : mode === 'golden' ? 0.06 : 0;
    lanternGlow.emissiveIntensity = cfg.lanternEmissiveIntensity;
  };

  const setWireframe = (enabled: boolean) => {
    for (const mat of allMaterials) {
      if ('wireframe' in mat && mat !== contactShadow) {
        (mat as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
  };

  return {
    portlandStone,
    portlandRusticated,
    portlandTrim,
    bathStone,
    bathStoneDark,
    archVoidDark,
    slateRoof,
    windowGlass,
    windowFrame,
    windowInteriorGlow,
    wroughtIron,
    giltGold,
    carraraMarble,
    fountainWater,
    lanternGlow,
    forecourtGravel,
    quadrangleGravel,
    mallAsphalt,
    londonRoadAsphalt,
    granitePaving,
    gardenLawn,
    flowerbedRed,
    londonBusRed,
    guardTunicRed,
    guardBearskinBlack,
    sentryWood,
    treeBark,
    treeFoliage,
    royalStandard,
    contactShadow,
    applyIterationMode,
    applyLightingMode,
    setWireframe,
    dispose: () => {
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
