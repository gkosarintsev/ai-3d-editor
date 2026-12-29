export type IterationLevel = 1 | 2 | 3 | 4 | 5;

export type LightingMode = 'daylight' | 'golden' | 'dusk';

export type CameraPresetId =
  | 'mall_approach'
  | 'east_balcony'
  | 'victoria_memorial'
  | 'quadrangle'
  | 'garden_bow'
  | 'south_ballroom'
  | 'aerial_plan';

export interface IterationSpec {
  level: IterationLevel;
  shortLabel: string;
  title: string;
  summary: string;
  elements: string[];
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface BayPosition {
  x: number;
  z: number;
  section: 'north_pavilion' | 'north_wing' | 'central_pavilion' | 'south_wing' | 'south_pavilion';
  bayIndex: number;
  hasCarriageArch: boolean;
  hasBalconyDoor: boolean;
  pedimentType: 'triangular' | 'segmental' | 'none';
}

export interface LightingConfig {
  mode: LightingMode;
  label: string;
  skyTopColor: string;
  skyHorizonColor: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  exposure: number;
  windowEmissiveIntensity: number;
  lanternEmissiveIntensity: number;
}

/**
 * Metric coordinate system calibrated to Google Map + Aerial Photo (1 unit = 1 meter):
 *  Origin (0, 0, 0) = Center ground of the 1913 East Front
 *  +X = North-West along East Front (North Screen Wing, Constitution Hill)
 *  -X = South-East along East Front (South Wing, Ballroom, King's Gallery, Buckingham Gate)
 *  +Z = East-North-East toward Forecourt, Victoria Memorial, and The Mall
 *  -Z = West-South-West through Quadrangle toward Bow Room & Palace Gardens
 */
export const PALACE_DIMS = {
  eastFrontWidth: 108,
  eastFrontDepth: 14,
  eastFrontHeight: 24.2,

  centralPavilionWidth: 24.4,
  centralPavilionProjection: 3.2,
  centralPavilionHeight: 25.4,
  pedimentApexHeight: 29.8,

  cornerPavilionWidth: 15.6,
  cornerPavilionProjection: 2.8,
  cornerPavilionHeight: 24.8,

  screenWingLength: 28,
  screenWingDepth: 7,
  screenWingHeight: 8.6,

  wingStartZ: -14,
  wingEndZ: -78,
  wingWidth: 16,
  quadrangleInnerWidth: 76,
  quadrangleInnerDepth: 62,

  westPorticoWidth: 20,
  westPorticoProjection: 13,
  westPorticoZ: -65,

  westFrontZStart: -78,
  westFrontZEnd: -100,
  bowRoomRadius: 8.8,
  bowRoomCenterZ: -100,

  northConservatoryXStart: 54,
  northConservatoryXEnd: 74,
  northConservatoryZStart: -80,
  northConservatoryZEnd: -102,

  southBallroomXStart: -94,
  southBallroomXEnd: -54,
  southBallroomZStart: -64,
  southBallroomZEnd: -102,

  kingsGalleryXStart: -128,
  kingsGalleryXEnd: -104,
  kingsGalleryZStart: -18,
  kingsGalleryZEnd: -48,

  forecourtDepth: 44,
  forecourtTotalWidth: 164,
  forecourtFrontSpan: 112,
  gateLineZ: 44,
  sideFenceCornerZ: 28,
  mainGateCenters: [-25.3, 0, 25.3] as const,

  victoriaMemorialCenterZ: 82,
  victoriaMemorialPlinthRadius: 13.5,
  victoriaMemorialPlazaRadius: 23.5,
  victoriaMemorialRoadOuterRadius: 35.5,
  victoriaMemorialHeight: 25.0,

  mallAngleRad: (22 * Math.PI) / 180,
  mallWidth: 24,
  mallLength: 240,

  floorHeights: {
    ground: 5.6,
    pianoNobile: 6.4,
    second: 5.2,
    attic: 4.4,
    corniceBase: 21.6,
    parapetTop: 24.2,
  },
} as const;

export const ITERATIONS: IterationSpec[] = [
  {
    level: 1,
    shortLabel: 'Ит. 1',
    title: 'План и объёмы по карте',
    summary:
      'Точный асимметричный план: Восточный корпус с боковыми галереями, каре двора с портиком, Зал балов, Галерея короля, Оранжерея и сетка дорог.',
    elements: [
      'Восточный корпус 108 м + Северная и Южная одноэтажные галереи по 28 м',
      'Внутренний двор (Quadrangle) с выступающим портиком Короля',
      'Южное крыло Зала балов, Хозяйственный двор и Галерея короля',
      'Северо-Западный павильон оранжереи, Ротонда и разметка дорог по карте',
    ],
  },
  {
    level: 2,
    shortLabel: 'Ит. 2',
    title: 'Ордер, 3 арки и фасады',
    summary:
      'Подлинная ритмика по фото: три разнесённые арки проезда (-25.3, 0, +25.3), Королевский балкон, пилястры, портик двора и тёплый батский камень.',
    elements: [
      '1 главная арка под балконом и по 1 арке в центре утопленных крыльев',
      'Коринфские полуколонны и пилястры большого ордера по всем крыльям',
      'Королевский балкон и 2-ярусный портик в глубине внутреннего двора',
      'Разделение светлого портлендского фасада и тёплого батского камня',
    ],
  },
  {
    level: 3,
    shortLabel: 'Ит. 3',
    title: 'Кровли, аттики и фронтоны',
    summary:
      'Завершение силуэта по аэрофото: центральный и дворовый фронтоны, кровельные аттиковые тумбы, скатные кровли Зала балов, фонарь и штандарт.',
    elements: [
      'Центральный фронтон с Королевским гербом и 4 кровельных аттика',
      'Треугольный фронтон Западного портика во дворе и портика Оранжереи',
      'Многоскатные сланцевые кровли Зала балов, Галереи короля и Ротонды',
      'Световой фонарь Картинной галереи, дымоходы и Королевский штандарт',
    ],
  },
  {
    level: 4,
    shortLabel: 'Ит. 4',
    title: 'Ограда, мемориал и партер',
    summary:
      'Точная ограда со скошенными флангами, 5 ворот на осях арок, парковка (P), Мемориал Виктории (1911), цветники Садов королевы и гвардия.',
    elements: [
      'Скошенная по краям кованая ограда и трое главных + двое боковых ворот',
      'Южная служебная площадка/парковка (P) и караульные будки с гвардейцами',
      'Мемориал королевы Виктории (1911) с фонтанами, львами и Никой',
      'Парные полукруглые цветники Садов королевы перед мемориалом',
    ],
  },
  {
    level: 5,
    shortLabel: 'Ит. 5',
    title: 'PBR-текстуры, парки и свет',
    summary:
      'Текстуры портлендского и батского камня, проспект Мэлл под 22°, Спер-роуд, Конститьюшен-Хилл, аллеи платанов, озеро и световые сценарии.',
    elements: [
      'Процедурные карты швов портлендского и батского известняка',
      'Мэлл (22°), Спер-роуд, Бёрдкейдж-Уок, Букингем-Гейт и Конститьюшен-Хилл',
      'Двойные аллеи лондонских платанов, Грин-парк, Сент-Джеймс и озеро садов',
      'Режимы освещения: Лондонский день, Золотой час и Сумерки',
    ],
  },
];

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'mall_approach',
    label: 'Как на фото',
    position: [52, 74, 224],
    target: [-4, 8, 22],
    fov: 40,
  },
  {
    id: 'east_balcony',
    label: 'Фасад и балкон',
    position: [0, 14, 52],
    target: [0, 13, 2],
    fov: 42,
  },
  {
    id: 'victoria_memorial',
    label: 'Мемориал',
    position: [-28, 14, 114],
    target: [0, 11, 80],
    fov: 40,
  },
  {
    id: 'quadrangle',
    label: 'Внутренний двор',
    position: [20, 22, -24],
    target: [-4, 10, -72],
    fov: 45,
  },
  {
    id: 'garden_bow',
    label: 'Садовый фасад',
    position: [-48, 26, -158],
    target: [-10, 11, -92],
    fov: 42,
  },
  {
    id: 'south_ballroom',
    label: 'Южное крыло',
    position: [-148, 34, 48],
    target: [-84, 10, -48],
    fov: 44,
  },
  {
    id: 'aerial_plan',
    label: 'План по карте',
    position: [-16, 330, 30],
    target: [-18, 0, -6],
    fov: 46,
  },
];

export const LIGHTING_CONFIGS: Record<LightingMode, LightingConfig> = {
  daylight: {
    mode: 'daylight',
    label: 'Лондонский день',
    skyTopColor: '#6f9bc4',
    skyHorizonColor: '#d7e2ec',
    fogColor: '#d4dfe9',
    fogDensity: 0.0016,
    sunColor: '#fff5e4',
    sunIntensity: 2.25,
    sunPosition: [85, 96, 95],
    hemiSkyColor: '#bfd7f0',
    hemiGroundColor: '#7a7568',
    hemiIntensity: 1.0,
    exposure: 1.04,
    windowEmissiveIntensity: 0.05,
    lanternEmissiveIntensity: 0.15,
  },
  golden: {
    mode: 'golden',
    label: 'Золотой час',
    skyTopColor: '#56739c',
    skyHorizonColor: '#ecc59b',
    fogColor: '#e4be97',
    fogDensity: 0.0019,
    sunColor: '#ffbe73',
    sunIntensity: 2.65,
    sunPosition: [105, 36, 92],
    hemiSkyColor: '#9fb8d8',
    hemiGroundColor: '#6e5c4a',
    hemiIntensity: 0.88,
    exposure: 1.08,
    windowEmissiveIntensity: 0.45,
    lanternEmissiveIntensity: 0.95,
  },
  dusk: {
    mode: 'dusk',
    label: 'Сумерки',
    skyTopColor: '#162138',
    skyHorizonColor: '#4c5c7a',
    fogColor: '#374663',
    fogDensity: 0.0023,
    sunColor: '#9ab3e8',
    sunIntensity: 0.72,
    sunPosition: [-70, 48, 75],
    hemiSkyColor: '#5571a3',
    hemiGroundColor: '#292724',
    hemiIntensity: 0.75,
    exposure: 1.12,
    windowEmissiveIntensity: 1.45,
    lanternEmissiveIntensity: 2.6,
  },
};

export function isLayerEnabled(
  currentIteration: IterationLevel,
  requiredIteration: IterationLevel
): boolean {
  return currentIteration >= requiredIteration;
}

/**
 * Generates the exact 25 East Front bays matching the aerial photograph:
 * - South Corner Pavilion: 3 bays
 * - South Recessed Wing: 7 bays (bayIndex 3 at X=-25.3 is a carriage archway)
 * - Central Pavilion: 5 bays (bayIndex 2 at X=0 is the central carriage archway;
 *   bayIndex 1,2,3 open onto the Royal Balcony on Piano Nobile)
 * - North Recessed Wing: 7 bays (bayIndex 3 at X=+25.3 is a carriage archway)
 * - North Corner Pavilion: 3 bays
 */
export function computeEastFrontBays(): BayPosition[] {
  const bays: BayPosition[] = [];
  const {
    eastFrontWidth,
    centralPavilionWidth,
    centralPavilionProjection,
    cornerPavilionWidth,
    cornerPavilionProjection,
  } = PALACE_DIMS;

  const halfW = eastFrontWidth / 2; // 54
  const southPavCenter = -halfW + cornerPavilionWidth / 2; // -46.2
  const northPavCenter = halfW - cornerPavilionWidth / 2; // +46.2

  const cornerSpacing = 4.3;
  for (let i = -1; i <= 1; i++) {
    bays.push({
      x: southPavCenter + i * cornerSpacing,
      z: cornerPavilionProjection,
      section: 'south_pavilion',
      bayIndex: i + 1,
      hasCarriageArch: false,
      hasBalconyDoor: false,
      pedimentType: i === 0 ? 'triangular' : 'segmental',
    });
  }

  const wingSpanStart = -halfW + cornerPavilionWidth; // -38.4
  const wingSpanEnd = -centralPavilionWidth / 2; // -12.2
  const wingWidth = wingSpanEnd - wingSpanStart; // 26.2
  const wingBays = 7;
  const wingStep = wingWidth / (wingBays + 0.4);
  const wingFirstX = wingSpanStart + (wingWidth - (wingBays - 1) * wingStep) / 2;
  for (let i = 0; i < wingBays; i++) {
    bays.push({
      x: wingFirstX + i * wingStep,
      z: 0,
      section: 'south_wing',
      bayIndex: i,
      hasCarriageArch: i === 3,
      hasBalconyDoor: false,
      pedimentType: i % 2 === 0 ? 'segmental' : 'triangular',
    });
  }

  const centralSpacing = 4.25;
  for (let i = -2; i <= 2; i++) {
    bays.push({
      x: i * centralSpacing,
      z: centralPavilionProjection,
      section: 'central_pavilion',
      bayIndex: i + 2,
      hasCarriageArch: i === 0,
      hasBalconyDoor: Math.abs(i) <= 1,
      pedimentType: i === 0 ? 'triangular' : Math.abs(i) === 1 ? 'segmental' : 'none',
    });
  }

  const northWingStart = centralPavilionWidth / 2; // +12.2
  const northWingFirstX = northWingStart + (wingWidth - (wingBays - 1) * wingStep) / 2;
  for (let i = 0; i < wingBays; i++) {
    bays.push({
      x: northWingFirstX + i * wingStep,
      z: 0,
      section: 'north_wing',
      bayIndex: i,
      hasCarriageArch: i === 3,
      hasBalconyDoor: false,
      pedimentType: i % 2 === 0 ? 'triangular' : 'segmental',
    });
  }

  for (let i = -1; i <= 1; i++) {
    bays.push({
      x: northPavCenter + i * cornerSpacing,
      z: cornerPavilionProjection,
      section: 'north_pavilion',
      bayIndex: i + 1,
      hasCarriageArch: false,
      hasBalconyDoor: false,
      pedimentType: i === 0 ? 'triangular' : 'segmental',
    });
  }

  return bays;
}

export function computeWingZPositions(startZ: number, endZ: number, count: number): number[] {
  const positions: number[] = [];
  const step = (endZ - startZ) / (count + 1);
  for (let i = 1; i <= count; i++) {
    positions.push(startZ + i * step);
  }
  return positions;
}

export function computeVictoriaMemorialPositions(): Array<{ angle: number; x: number; z: number }> {
  const radius = 10.6;
  const angles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  return angles.map((angle) => ({
    angle,
    x: Math.cos(angle) * radius,
    z: PALACE_DIMS.victoriaMemorialCenterZ + Math.sin(angle) * radius,
  }));
}

export function computeMallEndpoint(distance: number): { x: number; z: number } {
  const { mallAngleRad, victoriaMemorialCenterZ } = PALACE_DIMS;
  return {
    x: Math.sin(mallAngleRad) * distance,
    z: victoriaMemorialCenterZ + Math.cos(mallAngleRad) * distance,
  };
}
