export type GameMode = 'title' | 'playing' | 'paused' | 'revealing' | 'revealed';

export type NozzleId = 'fan15' | 'wide40' | 'soap';

export type FilterMode = 'mosaic' | 'posterize' | 'halftone';

export type RevealPreviewStyle = 'original' | FilterMode;

export type StagePresetId = 'astronaut' | 'fox' | 'lighthouse';

export type BlockKind = 'cube' | 'platform' | 'step' | 'pillar';

export interface NozzleConfig {
  id: NozzleId;
  label: string;
  shortLabel: string;
  detail: string;
  color: string;
  ringColor: number;
  sprayRadiusPx: number;
  sprayWorldRadius: number;
  washStrength: number;
  coneAngleRad: number;
  range: number;
  reticleSizePx: number;
}

export const NOZZLES: Record<NozzleId, NozzleConfig> = {
  fan15: {
    id: 'fan15',
    label: '15° Fan',
    shortLabel: '15° FAN',
    detail: 'Narrow · Fast',
    color: '#ef4444',
    ringColor: 0xff5a5a,
    sprayRadiusPx: 30,
    sprayWorldRadius: 0.78,
    washStrength: 1.0,
    coneAngleRad: 0.14,
    range: 10.5,
    reticleSizePx: 26,
  },
  wide40: {
    id: 'wide40',
    label: '40° Wide',
    shortLabel: '40° WIDE',
    detail: 'Wide · Balanced',
    color: '#0ea5e9',
    ringColor: 0x38bdf8,
    sprayRadiusPx: 54,
    sprayWorldRadius: 1.32,
    washStrength: 0.62,
    coneAngleRad: 0.30,
    range: 9.5,
    reticleSizePx: 42,
  },
  soap: {
    id: 'soap',
    label: 'Soap',
    shortLabel: 'SOAP',
    detail: 'Extra-Wide Boost',
    color: '#f59e0b',
    ringColor: 0xfbbf24,
    sprayRadiusPx: 82,
    sprayWorldRadius: 1.98,
    washStrength: 0.44,
    coneAngleRad: 0.44,
    range: 9.0,
    reticleSizePx: 58,
  },
};

export const STAGE_PRESETS: Array<{
  id: StagePresetId;
  stageNumber: number;
  title: string;
  revealName: string;
  accent: string;
}> = [
  {
    id: 'astronaut',
    stageNumber: 1,
    title: 'STAGE 1: MYSTERY BLOCKS',
    revealName: 'Starlight Astronaut',
    accent: '#2563eb',
  },
  {
    id: 'fox',
    stageNumber: 2,
    title: 'STAGE 2: COURTYARD RELIC',
    revealName: 'Golden Fox',
    accent: '#ea580c',
  },
  {
    id: 'lighthouse',
    stageNumber: 3,
    title: 'STAGE 3: HARBOR TERRACE',
    revealName: 'Harbor Lighthouse',
    accent: '#0d9488',
  },
];

export interface SparklePopup {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
}

export interface HudSnapshot {
  mode: GameMode;
  stageId: StagePresetId;
  stageTitle: string;
  revealName: string;
  isCustomImage: boolean;
  isPreviewReveal: boolean;
  solvedStages: StagePresetId[];
  filterMode: FilterMode;
  revealPreviewStyle: RevealPreviewStyle;
  nozzle: NozzleId;
  cleanedPct: number;
  imagePct: number;
  blocksPct: number;
  stainsPct: number;
  stars: number;
  score: number;
  elapsedSec: number;
  muted: boolean;
  isSpraying: boolean;
  pointerLocked: boolean;
  pointerLockFailed: boolean;
  targetInRange: boolean;
  targetIsDirty: boolean;
  targetIsStain: boolean;
  stainHintVisible: boolean;
  confirmShuffleOpen: boolean;
  mapSeed: number;
  arenaW: number;
  arenaD: number;
  popups: SparklePopup[];
  webglError: string | null;
}

export const DEFAULT_ARENA_WIDTH = 24;
export const DEFAULT_ARENA_DEPTH = 24;
export const MASK_SIZE = 1024;
export const COVERAGE_RES = 128;
export const REVEAL_THRESHOLD = 90;

/** Fixed washing simulation rate (Hz) for frame-rate independent cleaning */
export const WASH_TICK_HZ = 30;
export const WASH_TICK_DT = 1 / WASH_TICK_HZ;
export const WASH_STRENGTH_FACTOR = 0.667;

/** Fraction of arena covered by stubborn stains (only 15° Fan removes them) */
export const STUBBORN_STAIN_RATIO = 0.15;

/** Completion-time star limits in seconds (easy to tune) */
export const STAR_THREE_LIMIT_SEC = 180; // 3:00
export const STAR_TWO_LIMIT_SEC = 300; // 5:00

export function computeStarsForTime(elapsedSec: number): number {
  if (elapsedSec <= STAR_THREE_LIMIT_SEC) return 3;
  if (elapsedSec <= STAR_TWO_LIMIT_SEC) return 2;
  return 1;
}

export function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
