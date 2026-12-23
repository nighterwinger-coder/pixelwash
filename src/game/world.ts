import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  COVERAGE_RES,
  DEFAULT_ARENA_DEPTH,
  DEFAULT_ARENA_WIDTH,
  MASK_SIZE,
  STUBBORN_STAIN_RATIO,
  type BlockKind,
} from './types';

export interface ArenaBlockSpec {
  id: string;
  kind: BlockKind;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

export interface ArenaBlockCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  kind: BlockKind;
}

export interface WashableUniforms {
  uRevealMap: { value: THREE.Texture };
  uOriginalMap: { value: THREE.Texture };
  uOriginalBlend: { value: number };
  uMaskMap: { value: THREE.CanvasTexture };
  uFanMaskMap: { value: THREE.CanvasTexture };
  uStainMap: { value: THREE.DataTexture };
  uWallMaskMap: { value: THREE.CanvasTexture };
  uWallFanMaskMap: { value: THREE.CanvasTexture };
  uWallStainMap: { value: THREE.DataTexture };
  uDirtyFloorMap: { value: THREE.CanvasTexture };
  uDirtyWallTileMap: { value: THREE.CanvasTexture };
  uPreviewReveal: { value: number };
  uArenaW: { value: number };
  uArenaD: { value: number };
  uHalfW: { value: number };
  uHalfD: { value: number };
  uTime: { value: number };
  uWaveActive: { value: number };
  uWaveRadius: { value: number };
  uWaveCenter: { value: THREE.Vector2 };
  uRevealBoost: { value: number };
}

export interface PaintHitResult {
  gained: number;
  hitBlockedStain: boolean;
}

export interface HitSurfaceRef {
  mesh?: THREE.Object3D | null;
  normal?: THREE.Vector3 | null;
}

export interface WashableArena {
  group: THREE.Group;
  washMeshes: THREE.Mesh[];
  colliders: ArenaBlockCollider[];
  readonly arenaW: number;
  readonly arenaD: number;
  readonly halfW: number;
  readonly halfD: number;
  readonly mapSeed: number;
  maskCanvas: HTMLCanvasElement;
  maskCtx: CanvasRenderingContext2D;
  maskTexture: THREE.CanvasTexture;
  uniforms: WashableUniforms;
  setRevealTexture: (tex: THREE.Texture) => void;
  setOriginalTexture: (tex: THREE.Texture) => void;
  setDimensions: (arenaW: number, arenaD: number, seed?: number) => number;
  rebuildLayout: (seed?: number) => number;
  paintWorldHit: (
    worldX: number,
    worldY: number,
    worldZ: number,
    brushRadiusPx: number,
    strength: number,
    canRemoveStain: boolean,
    surface?: HitSurfaceRef,
  ) => PaintHitResult;
  isDirtyAt: (worldX: number, worldY: number, worldZ: number, surface?: HitSurfaceRef) => boolean;
  isStainAt: (worldX: number, worldY: number, worldZ: number, surface?: HitSurfaceRef) => boolean;
  getSafeSpawnPosition: (playerRadius?: number) => { x: number; z: number };
  applyWaveReveal: (radiusWorld: number, centerX: number, centerZ: number) => void;
  fillAllClean: () => void;
  resetGrime: () => void;
  getProgress: () => {
    cleanedPct: number;
    imagePct: number;
    blocksPct: number;
    stainsPct: number;
  };
  dispose: () => void;
}

type WallFaceDir = '+X' | '-X' | '+Z' | '-Z';

interface WallFaceRecord {
  dir: WallFaceDir;
  blockSpec: ArenaBlockSpec;
  w: number; // horizontal width in world meters
  h: number; // vertical height in world meters
  area: number; // w * h
  // Atlas rect in canvas top-down pixel coordinates (interior, excluding padding)
  px: number;
  py: number;
  pw: number;
  ph: number;
  // CPU coverage grid proportional to physical face dimensions
  cols: number;
  rows: number;
  cellArea: number;
  coverage: Float32Array;
  stainMask: Uint8Array;
  cleanedArea: number;
  stainArea: number;
  stainCleanedArea: number;
}

const WALL_ATLAS_SIZE = 1024;
const WALL_ATLAS_PAD = 2;
const WALL_COV_CELLS_PER_M = 4.5;

function normalToWallDir(normal?: THREE.Vector3 | null): WallFaceDir | null {
  if (!normal) return null;
  if (Math.abs(normal.y) >= 0.5) return null;
  if (Math.abs(normal.x) >= Math.abs(normal.z)) {
    return normal.x >= 0 ? '+X' : '-X';
  }
  return normal.z >= 0 ? '+Z' : '-Z';
}

function worldPointToWallUv(
  face: WallFaceRecord,
  worldX: number,
  worldY: number,
  worldZ: number,
): { u: number; v: number } {
  const s = face.blockSpec;
  const uRaw =
    face.dir === '+X' || face.dir === '-X'
      ? (worldZ - (s.z - s.d / 2)) / Math.max(0.001, s.d)
      : (worldX - (s.x - s.w / 2)) / Math.max(0.001, s.w);
  const vRaw = worldY / Math.max(0.001, s.h);
  return {
    u: Math.min(1, Math.max(0, uRaw)),
    v: Math.min(1, Math.max(0, vRaw)),
  };
}

/** Deterministic Mulberry32 PRNG for reproducible & shuffleable layouts */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PlacedRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function rectsOverlap(a: PlacedRect, b: PlacedRect, pad: number): boolean {
  return (
    a.minX - pad < b.maxX &&
    a.maxX + pad > b.minX &&
    a.minZ - pad < b.maxZ &&
    a.maxZ + pad > b.minZ
  );
}

/** Distance from point (px, pz) to segment (ax, az) -> (bx, bz) */
function distToSegmentSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
  const cx = ax + t * vx;
  const cz = az + t * vz;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

function getDefaultSpawnCoord(arenaW: number, arenaD: number): { x: number; z: number } {
  const halfW = arenaW / 2;
  const halfD = arenaD / 2;
  return {
    x: -halfW + Math.min(3.2, arenaW * 0.24),
    z: halfD - Math.min(2.8, arenaD * 0.24),
  };
}

/**
 * Generates a balanced, medium-density architectural arena inside any rectangular
 * arenaW × arenaD footprint with a guaranteed clear spawn pocket & escape corridor.
 */
function generateRandomBlockSpecs(
  seed: number,
  arenaW: number,
  arenaD: number,
): ArenaBlockSpec[] {
  const rng = createRng(seed);
  const halfW = arenaW / 2;
  const halfD = arenaD / 2;
  const specs: ArenaBlockSpec[] = [];
  const footprints: PlacedRect[] = [];

  const spawn = getDefaultSpawnCoord(arenaW, arenaD);

  // Guaranteed clear spawn corner pocket in lower-left (-halfW, +halfD)
  const spawnKeepOut: PlacedRect = {
    minX: -halfW,
    maxX: Math.min(halfW - 2, spawn.x + 3.4),
    minZ: Math.max(-halfD + 2, spawn.z - 3.4),
    maxZ: halfD,
  };

  const margin = 1.1;
  const minBoundX = -halfW + margin;
  const maxBoundX = halfW - margin;
  const minBoundZ = -halfD + margin;
  const maxBoundZ = halfD - margin;

  // Keep a walkable escape corridor from spawn toward the center so the player is never boxed in
  const blocksSpawnCorridor = (rect: PlacedRect): boolean => {
    const cx = (rect.minX + rect.maxX) * 0.5;
    const cz = (rect.minZ + rect.maxZ) * 0.5;
    const halfDiag = Math.hypot((rect.maxX - rect.minX) * 0.5, (rect.maxZ - rect.minZ) * 0.5);
    const minClear = 1.55 + halfDiag * 0.65;
    // Corridor runs from spawn halfway toward arena center
    const d2 = distToSegmentSq(cx, cz, spawn.x, spawn.z, spawn.x * 0.35, spawn.z * 0.35);
    return d2 < minClear * minClear;
  };

  const canPlace = (rect: PlacedRect, pad: number): boolean => {
    if (
      rect.minX < minBoundX ||
      rect.maxX > maxBoundX ||
      rect.minZ < minBoundZ ||
      rect.maxZ > maxBoundZ
    ) {
      return false;
    }
    if (rectsOverlap(rect, spawnKeepOut, 0.35)) {
      return false;
    }
    if (blocksSpawnCorridor(rect)) {
      return false;
    }
    for (const fp of footprints) {
      if (rectsOverlap(rect, fp, pad)) return false;
    }
    return true;
  };

  let idCounter = 1;
  const nextId = (prefix: string) => `${prefix}-${idCounter++}`;

  // 1) 3–4 stepped staircase + raised platform assemblies
  const stairGroupTarget = 3 + Math.floor(rng() * 2);
  let placedStairs = 0;
  for (let attempt = 0; attempt < 110 && placedStairs < stairGroupTarget; attempt++) {
    const dirIdx = Math.floor(rng() * 4);
    const platW = 2.6 + rng() * 1.8;
    const platD = 2.6 + rng() * 1.8;
    const platH = 1.65 + rng() * 1.15;
    const tiers = platH > 2.25 ? 3 : 2;
    const stepLen = 1.0 + rng() * 0.25;
    const stepWidth = Math.min(platW, platD) * (0.72 + rng() * 0.2);

    const cx = minBoundX + 1.8 + rng() * Math.max(1, maxBoundX - minBoundX - 3.6);
    const cz = minBoundZ + 1.8 + rng() * Math.max(1, maxBoundZ - minBoundZ - 3.6);

    const dx = dirIdx === 0 ? 1 : dirIdx === 1 ? -1 : 0;
    const dz = dirIdx === 2 ? 1 : dirIdx === 3 ? -1 : 0;
    const totalStepReach = tiers * stepLen;

    const platRect: PlacedRect = {
      minX: cx - platW / 2,
      maxX: cx + platW / 2,
      minZ: cz - platD / 2,
      maxZ: cz + platD / 2,
    };

    const footprint: PlacedRect = {
      minX: Math.min(platRect.minX, dx < 0 ? platRect.minX - totalStepReach : platRect.minX),
      maxX: Math.max(platRect.maxX, dx > 0 ? platRect.maxX + totalStepReach : platRect.maxX),
      minZ: Math.min(platRect.minZ, dz < 0 ? platRect.minZ - totalStepReach : platRect.minZ),
      maxZ: Math.max(platRect.maxZ, dz > 0 ? platRect.maxZ + totalStepReach : platRect.maxZ),
    };

    if (!canPlace(footprint, 1.3)) continue;

    footprints.push(footprint);
    specs.push({
      id: nextId('plat'),
      kind: 'platform',
      x: cx,
      z: cz,
      w: platW,
      d: platD,
      h: platH,
    });

    for (let t = 1; t <= tiers; t++) {
      const ratio = 1 - t / (tiers + 1);
      const stepH = platH * ratio;
      const distFromCenter =
        (Math.abs(dx) > 0 ? platW / 2 : platD / 2) + (t - 0.5) * stepLen;
      specs.push({
        id: nextId('step'),
        kind: 'step',
        x: cx + dx * distFromCenter,
        z: cz + dz * distFromCenter,
        w: Math.abs(dx) > 0 ? stepLen : stepWidth,
        d: Math.abs(dz) > 0 ? stepLen : stepWidth,
        h: stepH,
      });
    }
    placedStairs++;
  }

  // 2) 6–8 varying-height cubes / architectural monoliths
  const cubeTarget = 6 + Math.floor(rng() * 3);
  let placedCubes = 0;
  for (let attempt = 0; attempt < 160 && placedCubes < cubeTarget; attempt++) {
    const w = 1.6 + rng() * 1.85;
    const d = 1.6 + rng() * 1.85;
    const tallRoll = rng();
    const h =
      tallRoll < 0.35
        ? 0.72 + rng() * 0.55
        : tallRoll < 0.78
          ? 1.45 + rng() * 0.9
          : 2.4 + rng() * 1.1;

    const x = minBoundX + w / 2 + rng() * Math.max(0.5, maxBoundX - minBoundX - w);
    const z = minBoundZ + d / 2 + rng() * Math.max(0.5, maxBoundZ - minBoundZ - d);

    const rect: PlacedRect = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
    };

    if (!canPlace(rect, 1.25)) continue;

    footprints.push(rect);
    specs.push({
      id: nextId('cube'),
      kind: 'cube',
      x,
      z,
      w,
      d,
      h,
    });
    placedCubes++;
  }

  // 3) 5–7 slender low & tall pillars
  const pillarTarget = 5 + Math.floor(rng() * 3);
  let placedPillars = 0;
  for (let attempt = 0; attempt < 140 && placedPillars < pillarTarget; attempt++) {
    const size = 0.85 + rng() * 0.65;
    const h = rng() < 0.4 ? 0.8 + rng() * 0.65 : 2.1 + rng() * 1.6;
    const x = minBoundX + size / 2 + rng() * Math.max(0.5, maxBoundX - minBoundX - size);
    const z = minBoundZ + size / 2 + rng() * Math.max(0.5, maxBoundZ - minBoundZ - size);

    const rect: PlacedRect = {
      minX: x - size / 2,
      maxX: x + size / 2,
      minZ: z - size / 2,
      maxZ: z + size / 2,
    };

    if (!canPlace(rect, 1.2)) continue;

    footprints.push(rect);
    specs.push({
      id: nextId('pillar'),
      kind: 'pillar',
      x,
      z,
      w: size,
      d: size,
      h,
    });
    placedPillars++;
  }

  return specs;
}

function createDirtyFloorConcreteTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  let seed = 4817;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Warm weathered concrete base
  ctx.fillStyle = '#8b867d';
  ctx.fillRect(0, 0, size, size);

  // Soft blotchy grime & damp staining
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 26 + rand() * 72;
    const dark = rand() > 0.38;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, dark ? 'rgba(66, 54, 42, 0.24)' : 'rgba(176, 170, 158, 0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine mineral aggregate speckle
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2.2;
    const lum = 88 + Math.floor(rand() * 88);
    ctx.fillStyle = `rgba(${lum}, ${lum - 2}, ${lum - 6}, 0.22)`;
    ctx.fillRect(x, y, s, s);
  }

  // Concrete slab expansion joints
  ctx.strokeStyle = 'rgba(54, 50, 44, 0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(size, 2);
  ctx.moveTo(2, 0);
  ctx.lineTo(2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();

  // Subtle branching hairline cracks
  ctx.strokeStyle = 'rgba(42, 36, 30, 0.48)';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 5; k++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rand() - 0.5) * 34;
      cy += (rand() - 0.5) * 34;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDirtyWallTileTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  let seed = 9183;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Recessed warm dark grout
  ctx.fillStyle = '#6d685f';
  ctx.fillRect(0, 0, size, size);

  const tiles = 8;
  const tilePx = size / tiles;
  for (let row = 0; row < tiles; row++) {
    for (let col = 0; col < tiles; col++) {
      const jitter = Math.floor((rand() - 0.5) * 20);
      const r = 214 + jitter;
      const g = 208 + jitter;
      const b = 196 + jitter;
      const x = col * tilePx + 2.5;
      const y = row * tilePx + 2.5;
      const s = tilePx - 5;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, s, s);

      // Subtle ceramic bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, y, s, 2.5);
      ctx.fillRect(x, y, 2.5, s);

      // Grubby grime corner / dirt blotch
      if (rand() > 0.35) {
        const gx = x + rand() * s;
        const gy = y + rand() * s;
        const gr = 12 + rand() * 26;
        const grad = ctx.createRadialGradient(gx, gy, 1, gx, gy, gr);
        grad.addColorStop(0, 'rgba(84, 62, 42, 0.34)');
        grad.addColorStop(1, 'rgba(84, 62, 42, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, s, s);
      }

      // Occasional hairline tile crack
      if (rand() > 0.86) {
        ctx.strokeStyle = 'rgba(62, 54, 46, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + rand() * s, y + rand() * s);
        ctx.lineTo(x + rand() * s, y + rand() * s);
        ctx.stroke();
      }
    }
  }

  // Subtle vertical water/dirt streaks
  for (let i = 0; i < 18; i++) {
    const sx = rand() * size;
    const sw = 3 + rand() * 9;
    const grad = ctx.createLinearGradient(sx, 0, sx, size);
    grad.addColorStop(0, 'rgba(72, 56, 40, 0.14)');
    grad.addColorStop(0.5, 'rgba(72, 56, 40, 0.04)');
    grad.addColorStop(1, 'rgba(72, 56, 40, 0.2)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, 0, sw, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWashableMaterial(
  uniforms: WashableUniforms,
  isFloor: boolean,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: isFloor ? 0.84 : 0.76,
    metalness: 0.04,
  });

  mat.customProgramCacheKey = () => (isFloor ? 'pixelwash-floor-v6' : 'pixelwash-block-v6');

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRevealMap = uniforms.uRevealMap;
    shader.uniforms.uOriginalMap = uniforms.uOriginalMap;
    shader.uniforms.uOriginalBlend = uniforms.uOriginalBlend;
    shader.uniforms.uMaskMap = uniforms.uMaskMap;
    shader.uniforms.uFanMaskMap = uniforms.uFanMaskMap;
    shader.uniforms.uStainMap = uniforms.uStainMap;
    shader.uniforms.uWallMaskMap = uniforms.uWallMaskMap;
    shader.uniforms.uWallFanMaskMap = uniforms.uWallFanMaskMap;
    shader.uniforms.uWallStainMap = uniforms.uWallStainMap;
    shader.uniforms.uDirtyFloorMap = uniforms.uDirtyFloorMap;
    shader.uniforms.uDirtyWallTileMap = uniforms.uDirtyWallTileMap;
    shader.uniforms.uPreviewReveal = uniforms.uPreviewReveal;
    shader.uniforms.uArenaW = uniforms.uArenaW;
    shader.uniforms.uArenaD = uniforms.uArenaD;
    shader.uniforms.uHalfW = uniforms.uHalfW;
    shader.uniforms.uHalfD = uniforms.uHalfD;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWaveActive = uniforms.uWaveActive;
    shader.uniforms.uWaveRadius = uniforms.uWaveRadius;
    shader.uniforms.uWaveCenter = uniforms.uWaveCenter;
    shader.uniforms.uRevealBoost = uniforms.uRevealBoost;

    shader.vertexShader =
      (isFloor
        ? `varying vec3 vPwWorldPos;\nvarying vec3 vPwWorldNormal;\n`
        : `attribute vec4 aWallUvRect;\nattribute vec2 aWallLocalUv;\nvarying vec3 vPwWorldPos;\nvarying vec3 vPwWorldNormal;\nvarying vec4 vPwWallRect;\nvarying vec2 vPwWallLocal;\n`) +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        isFloor
          ? `#include <begin_vertex>
          vPwWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vPwWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
          : `#include <begin_vertex>
          vPwWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vPwWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
          vPwWallRect = aWallUvRect;
          vPwWallLocal = aWallLocalUv;`,
      );

    const fragHeader = `
      uniform sampler2D uRevealMap;
      uniform sampler2D uOriginalMap;
      uniform float uOriginalBlend;
      uniform sampler2D uMaskMap;
      uniform sampler2D uFanMaskMap;
      uniform sampler2D uStainMap;
      uniform sampler2D uWallMaskMap;
      uniform sampler2D uWallFanMaskMap;
      uniform sampler2D uWallStainMap;
      uniform sampler2D uDirtyFloorMap;
      uniform sampler2D uDirtyWallTileMap;
      uniform float uPreviewReveal;
      uniform float uArenaW;
      uniform float uArenaD;
      uniform float uHalfW;
      uniform float uHalfD;
      uniform float uTime;
      uniform float uWaveActive;
      uniform float uWaveRadius;
      uniform vec2 uWaveCenter;
      uniform float uRevealBoost;
      varying vec3 vPwWorldPos;
      varying vec3 vPwWorldNormal;
      ${isFloor ? '' : 'varying vec4 vPwWallRect;\nvarying vec2 vPwWallLocal;'}

      float pwHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float pwNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        float a = pwHash(i);
        float b = pwHash(i + vec2(1.0, 0.0));
        float c = pwHash(i + vec2(0.0, 1.0));
        float d = pwHash(i + vec2(1.0, 1.0));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
      }

      float pwFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * pwNoise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }
    `;

    const mapReplace = `
      // Planar top-down UVs for the hidden artwork (keeps overhead reveal exact)
      vec2 pUv = clamp(vec2(
        (vPwWorldPos.x + uHalfW) / uArenaW,
        1.0 - (vPwWorldPos.z + uHalfD) / uArenaD
      ), 0.001, 0.999);

      ${
        isFloor
          ? `
        float rawStain = texture2D(uStainMap, pUv).r;
        float normalMaskVal = texture2D(uMaskMap, pUv).r;
        float fanMaskVal = texture2D(uFanMaskMap, pUv).r;
      `
          : `
        // Vertical walls read their own atlas rectangle; rooftops keep reading top-down masks
        float useWallMask = step(0.0001, vPwWallRect.z);
        vec2 wallUv = clamp(vPwWallRect.xy + clamp(vPwWallLocal, 0.0, 1.0) * vPwWallRect.zw, 0.0005, 0.9995);
        float rawStainTop = texture2D(uStainMap, pUv).r;
        float normalMaskTop = texture2D(uMaskMap, pUv).r;
        float fanMaskTop = texture2D(uFanMaskMap, pUv).r;
        float rawStainWall = texture2D(uWallStainMap, wallUv).r;
        float normalMaskWall = texture2D(uWallMaskMap, wallUv).r;
        float fanMaskWall = texture2D(uWallFanMaskMap, wallUv).r;
        float rawStain = mix(rawStainTop, rawStainWall, useWallMask);
        float normalMaskVal = mix(normalMaskTop, normalMaskWall, useWallMask);
        float fanMaskVal = mix(fanMaskTop, fanMaskWall, useWallMask);
      `
      }

      float isStain = smoothstep(0.32, 0.68, rawStain);
      float stainRim = smoothstep(0.18, 0.45, rawStain) * (1.0 - smoothstep(0.55, 0.85, rawStain));
      float maskVal = mix(normalMaskVal, fanMaskVal, isStain);

      float waveDist = length(vPwWorldPos.xz - uWaveCenter);
      float waveClean = max(
        uPreviewReveal,
        uWaveActive * (1.0 - smoothstep(uWaveRadius - 1.2, uWaveRadius + 0.3, waveDist))
      );
      float waveRing = uWaveActive * exp(-pow((waveDist - uWaveRadius) * 1.15, 2.0));
      float cleanFactor = clamp(max(maskVal, waveClean), 0.0, 1.0);

      // Dual-texture blend: stylized during gameplay -> crisp full-res original on overhead reveal!
      vec3 stylizedCol = texture2D(uRevealMap, pUv).rgb;
      vec3 originalCol = texture2D(uOriginalMap, pUv).rgb;
      vec3 revealCol = mix(stylizedCol, originalCol, clamp(uOriginalBlend, 0.0, 1.0));

      float isTop = step(0.5, abs(vPwWorldNormal.y));
      vec2 nCoord = isTop > 0.5 ? vPwWorldPos.xz : vec2(vPwWorldPos.x + vPwWorldPos.z, vPwWorldPos.y * 1.35);

      // Rich blotchy grime modulation blended over weathered concrete / grubby tile maps
      float blotch = smoothstep(0.26, 0.74, pwFbm(nCoord * 0.36 + 1.9));
      float mudPatch = smoothstep(0.46, 0.78, pwFbm(nCoord * 0.78 - 4.1));
      vec3 dirtTint = mix(vec3(0.46, 0.38, 0.30), vec3(0.86, 0.80, 0.72), blotch);

      ${
        isFloor
          ? `
        vec3 concreteTex = texture2D(uDirtyFloorMap, vPwWorldPos.xz * 0.19).rgb;
        vec3 dirtyCol = concreteTex * dirtTint * 0.86;
        dirtyCol = mix(dirtyCol, vec3(0.16, 0.11, 0.07), mudPatch * 0.52);

        // Subtle wet puddle patches on unwashed concrete floor (reflect sky/sun via roughness)
        float puddleNoise = pwFbm(vPwWorldPos.xz * 0.24 + vec2(5.1, -2.7));
        float puddleMask = smoothstep(0.58, 0.72, puddleNoise) * (1.0 - isStain);
        dirtyCol *= mix(1.0, 0.72, puddleMask * 0.78);
      `
          : `
        vec3 roofConcrete = texture2D(uDirtyFloorMap, vPwWorldPos.xz * 0.21).rgb;
        float wallU = abs(vPwWorldNormal.x) > 0.5 ? vPwWorldPos.z : vPwWorldPos.x;
        vec3 tileTex = texture2D(uDirtyWallTileMap, vec2(wallU * 0.42, vPwWorldPos.y * 0.42)).rgb;

        // Faded car-wash slate-blue base band along lower wall tiles
        float blueBand = 1.0 - smoothstep(0.54, 0.60, vPwWorldPos.y);
        vec3 wallBase = mix(tileTex, tileTex * vec3(0.42, 0.65, 0.86), blueBand * 0.88);
        vec3 wallDirty = wallBase * mix(vec3(0.52, 0.42, 0.33), vec3(0.95, 0.90, 0.84), blotch);
        wallDirty = mix(wallDirty, vec3(0.18, 0.12, 0.08), mudPatch * 0.48);

        vec3 roofDirty = roofConcrete * dirtTint * 0.88;
        vec3 dirtyCol = mix(wallDirty, roofDirty, isTop);
      `
      }

      // Stubborn stains: unmistakable dark oily tar/soot patches removable only by 15° Fan
      float stainGrain = pwFbm(nCoord * 2.8 + 7.4);
      vec3 stainCol = mix(vec3(0.018, 0.015, 0.018), vec3(0.052, 0.042, 0.036), stainGrain);
      dirtyCol = mix(dirtyCol, stainCol, isStain * 0.95);
      dirtyCol *= 1.0 - stainRim * 0.46;

      float baseAo = mix(1.0, mix(0.76, 1.0, clamp(vPwWorldPos.y / 1.2, 0.0, 1.0)), 1.0 - uRevealBoost * 0.88);
      dirtyCol *= baseAo;

      ${
        isFloor
          ? `
        vec2 tileGrid = abs(fract((vPwWorldPos.xz + vec2(uHalfW, uHalfD)) * 0.5 - 0.5) - 0.5);
        float grout = 1.0 - smoothstep(0.0, 0.025, min(tileGrid.x, tileGrid.y));
        dirtyCol *= 1.0 - grout * 0.18;
        revealCol *= 1.0 - grout * mix(0.05, 0.0, uRevealBoost);
      `
          : `
        float sideShade = mix(0.88, 1.0, isTop);
        revealCol *= mix(sideShade, 1.0, uRevealBoost);
      `
      }

      float wetEdge = smoothstep(0.08, 0.42, cleanFactor) * (1.0 - smoothstep(0.58, 0.94, cleanFactor));
      float foamNoise = pwNoise(nCoord * 5.2 + uTime * 0.8);
      vec3 foamCol = vec3(0.90, 0.96, 1.0);

      vec3 finalAlbedo = mix(dirtyCol, revealCol, smoothstep(0.18, 0.82, cleanFactor));
      finalAlbedo = mix(finalAlbedo, foamCol, wetEdge * (0.28 + 0.24 * foamNoise) * (1.0 - uRevealBoost));
      finalAlbedo = mix(finalAlbedo, vec3(0.45, 0.90, 1.0), waveRing * 0.72);

      diffuseColor.rgb *= mix(finalAlbedo, revealCol, uRevealBoost * 0.52);
    `;

    const roughReplace = `
      float roughnessFactor = roughness;
      vec2 rUv = clamp(vec2(
        (vPwWorldPos.x + uHalfW) / uArenaW,
        1.0 - (vPwWorldPos.z + uHalfD) / uArenaD
      ), 0.001, 0.999);
      ${
        isFloor
          ? `
        float rStain = smoothstep(0.32, 0.68, texture2D(uStainMap, rUv).r);
        float rMaskRaw = mix(texture2D(uMaskMap, rUv).r, texture2D(uFanMaskMap, rUv).r, rStain);
        float rPuddle = smoothstep(0.58, 0.72, pwFbm(vPwWorldPos.xz * 0.24 + vec2(5.1, -2.7))) * (1.0 - rStain);
      `
          : `
        float rUseWall = step(0.0001, vPwWallRect.z);
        vec2 rWallUv = clamp(vPwWallRect.xy + clamp(vPwWallLocal, 0.0, 1.0) * vPwWallRect.zw, 0.0005, 0.9995);
        float rStainTop = smoothstep(0.32, 0.68, texture2D(uStainMap, rUv).r);
        float rStainWall = smoothstep(0.32, 0.68, texture2D(uWallStainMap, rWallUv).r);
        float rStain = mix(rStainTop, rStainWall, rUseWall);
        float rMaskTop = mix(texture2D(uMaskMap, rUv).r, texture2D(uFanMaskMap, rUv).r, rStainTop);
        float rMaskWall = mix(texture2D(uWallMaskMap, rWallUv).r, texture2D(uWallFanMaskMap, rWallUv).r, rStainWall);
        float rMaskRaw = mix(rMaskTop, rMaskWall, rUseWall);
      `
      }
      float rMask = max(rMaskRaw, max(uWaveActive, uPreviewReveal));
      float dirtyRough = ${isFloor ? 'mix(mix(0.92, 0.07, rPuddle), 0.28, rStain)' : 'mix(0.84, 0.28, rStain)'};
      roughnessFactor = mix(dirtyRough, ${isFloor ? '0.44' : '0.38'}, rMask);
      roughnessFactor = mix(roughnessFactor, 0.88, uRevealBoost);
    `;

    shader.fragmentShader =
      fragHeader +
      shader.fragmentShader
        .replace('#include <map_fragment>', mapReplace)
        .replace('#include <roughnessmap_fragment>', roughReplace);
  };

  return mat;
}

export function createWashableArena(
  initialRevealTexture: THREE.Texture,
  initialOriginalTexture: THREE.Texture,
  initialSeed = Math.floor(Math.random() * 999999) + 1,
): WashableArena {
  const group = new THREE.Group();
  const blocksGroup = new THREE.Group();
  group.add(blocksGroup);

  const washMeshes: THREE.Mesh[] = [];
  const colliders: ArenaBlockCollider[] = [];

  let currentW = DEFAULT_ARENA_WIDTH;
  let currentD = DEFAULT_ARENA_DEPTH;
  let currentHalfW = currentW / 2;
  let currentHalfD = currentD / 2;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = MASK_SIZE;
  maskCanvas.height = MASK_SIZE;
  const maskCtx = maskCanvas.getContext('2d')!;
  maskCtx.fillStyle = '#000000';
  maskCtx.fillRect(0, 0, MASK_SIZE, MASK_SIZE);

  let maskTexture = new THREE.CanvasTexture(maskCanvas);
  maskTexture.colorSpace = THREE.NoColorSpace;
  maskTexture.wrapS = THREE.ClampToEdgeWrapping;
  maskTexture.wrapT = THREE.ClampToEdgeWrapping;
  maskTexture.needsUpdate = true;

  // Dedicated mask canvas for stubborn stains (painted ONLY by 15° Fan)
  const fanMaskCanvas = document.createElement('canvas');
  fanMaskCanvas.width = MASK_SIZE;
  fanMaskCanvas.height = MASK_SIZE;
  const fanMaskCtx = fanMaskCanvas.getContext('2d')!;
  fanMaskCtx.fillStyle = '#000000';
  fanMaskCtx.fillRect(0, 0, MASK_SIZE, MASK_SIZE);

  let fanMaskTexture = new THREE.CanvasTexture(fanMaskCanvas);
  fanMaskTexture.colorSpace = THREE.NoColorSpace;
  fanMaskTexture.wrapS = THREE.ClampToEdgeWrapping;
  fanMaskTexture.wrapT = THREE.ClampToEdgeWrapping;
  fanMaskTexture.needsUpdate = true;

  // Stubborn stain DataTexture with flipY=false and inverted row write for universal GPU alignment
  const stainData = new Uint8Array(COVERAGE_RES * COVERAGE_RES * 4);
  const stainTexture = new THREE.DataTexture(stainData, COVERAGE_RES, COVERAGE_RES, THREE.RGBAFormat);
  stainTexture.colorSpace = THREE.NoColorSpace;
  stainTexture.minFilter = THREE.LinearFilter;
  stainTexture.magFilter = THREE.LinearFilter;
  stainTexture.wrapS = THREE.ClampToEdgeWrapping;
  stainTexture.wrapT = THREE.ClampToEdgeWrapping;
  stainTexture.flipY = false;
  stainTexture.needsUpdate = true;

  // Shared atlas mask canvases for all vertical block faces (each face gets its own clipped tile)
  const wallMaskCanvas = document.createElement('canvas');
  wallMaskCanvas.width = WALL_ATLAS_SIZE;
  wallMaskCanvas.height = WALL_ATLAS_SIZE;
  const wallMaskCtx = wallMaskCanvas.getContext('2d')!;
  wallMaskCtx.fillStyle = '#000000';
  wallMaskCtx.fillRect(0, 0, WALL_ATLAS_SIZE, WALL_ATLAS_SIZE);

  const wallMaskTexture = new THREE.CanvasTexture(wallMaskCanvas);
  wallMaskTexture.colorSpace = THREE.NoColorSpace;
  wallMaskTexture.wrapS = THREE.ClampToEdgeWrapping;
  wallMaskTexture.wrapT = THREE.ClampToEdgeWrapping;
  wallMaskTexture.needsUpdate = true;

  const wallFanMaskCanvas = document.createElement('canvas');
  wallFanMaskCanvas.width = WALL_ATLAS_SIZE;
  wallFanMaskCanvas.height = WALL_ATLAS_SIZE;
  const wallFanMaskCtx = wallFanMaskCanvas.getContext('2d')!;
  wallFanMaskCtx.fillStyle = '#000000';
  wallFanMaskCtx.fillRect(0, 0, WALL_ATLAS_SIZE, WALL_ATLAS_SIZE);

  const wallFanMaskTexture = new THREE.CanvasTexture(wallFanMaskCanvas);
  wallFanMaskTexture.colorSpace = THREE.NoColorSpace;
  wallFanMaskTexture.wrapS = THREE.ClampToEdgeWrapping;
  wallFanMaskTexture.wrapT = THREE.ClampToEdgeWrapping;
  wallFanMaskTexture.needsUpdate = true;

  // Wall stubborn stain DataTexture (512x512, flipY=false with inverted row writes for exact alignment)
  const WALL_STAIN_SIZE = 512;
  const wallStainData = new Uint8Array(WALL_STAIN_SIZE * WALL_STAIN_SIZE * 4);
  const wallStainTexture = new THREE.DataTexture(
    wallStainData,
    WALL_STAIN_SIZE,
    WALL_STAIN_SIZE,
    THREE.RGBAFormat,
  );
  wallStainTexture.colorSpace = THREE.NoColorSpace;
  wallStainTexture.minFilter = THREE.LinearFilter;
  wallStainTexture.magFilter = THREE.LinearFilter;
  wallStainTexture.wrapS = THREE.ClampToEdgeWrapping;
  wallStainTexture.wrapT = THREE.ClampToEdgeWrapping;
  wallStainTexture.flipY = false;
  wallStainTexture.needsUpdate = true;

  const dirtyFloorTexture = createDirtyFloorConcreteTexture();
  const dirtyWallTileTexture = createDirtyWallTileTexture();

  const uniforms: WashableUniforms = {
    uRevealMap: { value: initialRevealTexture },
    uOriginalMap: { value: initialOriginalTexture },
    uOriginalBlend: { value: 0 },
    uMaskMap: { value: maskTexture },
    uFanMaskMap: { value: fanMaskTexture },
    uStainMap: { value: stainTexture },
    uWallMaskMap: { value: wallMaskTexture },
    uWallFanMaskMap: { value: wallFanMaskTexture },
    uWallStainMap: { value: wallStainTexture },
    uDirtyFloorMap: { value: dirtyFloorTexture },
    uDirtyWallTileMap: { value: dirtyWallTileTexture },
    uPreviewReveal: { value: 0 },
    uArenaW: { value: currentW },
    uArenaD: { value: currentD },
    uHalfW: { value: currentHalfW },
    uHalfD: { value: currentHalfD },
    uTime: { value: 0 },
    uWaveActive: { value: 0 },
    uWaveRadius: { value: 0 },
    uWaveCenter: { value: new THREE.Vector2(0, 0) },
    uRevealBoost: { value: 0 },
  };

  const floorMat = createWashableMaterial(uniforms, true);
  const blockMat = createWashableMaterial(uniforms, false);

  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(currentW, currentD, 1, 1), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  floorMesh.name = 'arena-floor';
  group.add(floorMesh);

  const coverage = new Float32Array(COVERAGE_RES * COVERAGE_RES);
  const blockMask = new Uint8Array(COVERAGE_RES * COVERAGE_RES);
  const stainMask = new Uint8Array(COVERAGE_RES * COVERAGE_RES);
  let blockCellCount = 0;
  let stainCellCount = 0;
  let totalCleaned = 0;
  let totalBlockCleaned = 0;
  let totalStainCleaned = 0;
  const totalCells = COVERAGE_RES * COVERAGE_RES;
  let currentSeed = initialSeed;

  // Per-block vertical wall face registry & area totals
  const blockFacesMap = new Map<THREE.Object3D, Record<WallFaceDir, WallFaceRecord>>();
  const allWallFaces: WallFaceRecord[] = [];
  let totalWallArea = 0;
  let totalWallCleanedArea = 0;
  let totalWallStainArea = 0;
  let totalWallStainCleanedArea = 0;
  let wallPxPerMeter = 40;

  const resizeMaskForDimensions = (w: number, d: number): void => {
    // Keep longer edge at MASK_SIZE so water spray circles stay 100% round in world space
    const mw = w >= d ? MASK_SIZE : Math.max(256, Math.round(MASK_SIZE * (w / d)));
    const md = d >= w ? MASK_SIZE : Math.max(256, Math.round(MASK_SIZE * (d / w)));
    if (maskCanvas.width === mw && maskCanvas.height === md) return;

    maskCanvas.width = mw;
    maskCanvas.height = md;
    const oldTex = maskTexture;
    maskTexture = new THREE.CanvasTexture(maskCanvas);
    maskTexture.colorSpace = THREE.NoColorSpace;
    maskTexture.wrapS = THREE.ClampToEdgeWrapping;
    maskTexture.wrapT = THREE.ClampToEdgeWrapping;
    uniforms.uMaskMap.value = maskTexture;
    oldTex.dispose();

    fanMaskCanvas.width = mw;
    fanMaskCanvas.height = md;
    const oldFanTex = fanMaskTexture;
    fanMaskTexture = new THREE.CanvasTexture(fanMaskCanvas);
    fanMaskTexture.colorSpace = THREE.NoColorSpace;
    fanMaskTexture.wrapS = THREE.ClampToEdgeWrapping;
    fanMaskTexture.wrapT = THREE.ClampToEdgeWrapping;
    uniforms.uFanMaskMap.value = fanMaskTexture;
    oldFanTex.dispose();
  };

  /** Generates blotchy organic stubborn stain patches covering ~15% of the arena */
  const rebuildStubbornStains = (seed: number): void => {
    const rng = createRng(seed ^ 0x9e3779b9);
    const field = new Float32Array(totalCells);

    // Layer 7–10 organic elliptical stain clusters scattered across the arena
    const blobCount = 7 + Math.floor(rng() * 4);
    const splashX = -currentHalfW + 4.9;
    const splashZ = currentHalfD - 4.4;

    const blobs: Array<{
      x: number;
      z: number;
      rx: number;
      rz: number;
      rotCos: number;
      rotSin: number;
      weight: number;
    }> = [];

    for (let i = 0; i < blobCount; i++) {
      let bx = 0;
      let bz = 0;
      for (let attempt = 0; attempt < 25; attempt++) {
        bx = -currentHalfW + 2.2 + rng() * Math.max(2, currentW - 4.4);
        bz = -currentHalfD + 2.2 + rng() * Math.max(2, currentD - 4.4);
        const dx = bx - splashX;
        const dz = bz - splashZ;
        if (dx * dx + dz * dz > 18) break;
      }
      const angle = rng() * Math.PI;
      blobs.push({
        x: bx,
        z: bz,
        rx: 1.7 + rng() * 2.1,
        rz: 1.4 + rng() * 2.0,
        rotCos: Math.cos(angle),
        rotSin: Math.sin(angle),
        weight: 0.75 + rng() * 0.55,
      });
    }

    // Small phase offsets for organic wobble so edges aren't smooth ovals
    const p1 = rng() * 10;
    const p2 = rng() * 10;
    const scores: number[] = [];

    for (let z = 0; z < COVERAGE_RES; z++) {
      const wz = (z + 0.5) / COVERAGE_RES * currentD - currentHalfD;
      for (let x = 0; x < COVERAGE_RES; x++) {
        const wx = (x + 0.5) / COVERAGE_RES * currentW - currentHalfW;
        const idx = z * COVERAGE_RES + x;

        // Keep starter splash spot clean of stubborn stains
        const sdx = wx - splashX;
        const sdz = wz - splashZ;
        if (sdx * sdx + sdz * sdz < 11.5) {
          field[idx] = -1;
          continue;
        }

        let val = 0;
        for (const b of blobs) {
          const lx = wx - b.x;
          const lz = wz - b.z;
          const rx = (lx * b.rotCos - lz * b.rotSin) / b.rx;
          const rz = (lx * b.rotSin + lz * b.rotCos) / b.rz;
          const d2 = rx * rx + rz * rz;
          if (d2 < 2.2) {
            val += Math.exp(-d2 * 1.45) * b.weight;
          }
        }

        // Add subtle multi-frequency wobble for natural blotchy silhouette
        const wob =
          Math.sin(wx * 0.75 + p1) * Math.cos(wz * 0.68 + p2) * 0.12 +
          Math.sin(wx * 1.7 - wz * 1.4 + p2) * 0.06;
        const finalVal = val + wob;
        field[idx] = finalVal;
        scores.push(finalVal);
      }
    }

    // Pick exact threshold so ~STUBBORN_STAIN_RATIO (15%) of total cells are stubborn stains
    scores.sort((a, b) => b - a);
    const targetCount = Math.min(scores.length, Math.round(totalCells * STUBBORN_STAIN_RATIO));
    const threshold = targetCount > 0 ? scores[targetCount - 1] : 999;

    stainMask.fill(0);
    stainCellCount = 0;
    for (let z = 0; z < COVERAGE_RES; z++) {
      const flipZ = COVERAGE_RES - 1 - z;
      for (let x = 0; x < COVERAGE_RES; x++) {
        const i = z * COVERAGE_RES + x;
        const isStain = field[i] >= threshold && field[i] > -0.5;
        if (isStain) {
          stainMask[i] = 1;
          stainCellCount++;
        }
        const p = (flipZ * COVERAGE_RES + x) * 4;
        const v = isStain ? 255 : 0;
        stainData[p] = v;
        stainData[p + 1] = v;
        stainData[p + 2] = v;
        stainData[p + 3] = 255;
      }
    }
    stainTexture.needsUpdate = true;
  };

  /** Shelf-packs all vertical wall faces into the shared atlas with uniform world-space texel density */
  const packWallFaces = (faces: WallFaceRecord[]): number => {
    const sorted = [...faces].sort((a, b) => b.h - a.h || b.w - a.w);
    const tryPack = (pxPerM: number): boolean => {
      let cx = WALL_ATLAS_PAD;
      let cy = WALL_ATLAS_PAD;
      let rowH = 0;
      for (const f of sorted) {
        const pw = Math.max(8, Math.round(f.w * pxPerM));
        const ph = Math.max(8, Math.round(f.h * pxPerM));
        if (pw + WALL_ATLAS_PAD * 2 > WALL_ATLAS_SIZE) return false;
        if (cx + pw + WALL_ATLAS_PAD > WALL_ATLAS_SIZE) {
          cx = WALL_ATLAS_PAD;
          cy += rowH + WALL_ATLAS_PAD;
          rowH = 0;
        }
        if (cy + ph + WALL_ATLAS_PAD > WALL_ATLAS_SIZE) return false;
        f.px = cx;
        f.py = cy;
        f.pw = pw;
        f.ph = ph;
        cx += pw + WALL_ATLAS_PAD;
        if (ph > rowH) rowH = ph;
      }
      return true;
    };

    // Binary search largest uniform px/m scale so sprays stay perfectly round on every wall face
    let lo = 12;
    let hi = 96;
    let best = 12;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) * 0.5;
      if (tryPack(mid)) {
        best = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }
    tryPack(best);
    return best;
  };

  /** Generates blotchy organic stubborn stains covering ~15% of total vertical wall area */
  const rebuildWallStains = (seed: number): void => {
    const rng = createRng(seed ^ 0x51a7b3c1);
    wallStainData.fill(0);
    // Default alpha=255
    for (let i = 3; i < wallStainData.length; i += 4) {
      wallStainData[i] = 255;
    }

    const candidates: Array<{ face: WallFaceRecord; idx: number; score: number }> = [];
    totalWallStainArea = 0;
    totalWallStainCleanedArea = 0;

    for (const f of allWallFaces) {
      f.stainMask.fill(0);
      f.stainArea = 0;
      f.stainCleanedArea = 0;

      const phaseA = rng() * 10;
      const phaseB = rng() * 10;
      const blobU = 0.25 + rng() * 0.5;
      const blobV = 0.2 + rng() * 0.6;
      const blobRad = 0.34 + rng() * 0.3;

      for (let r = 0; r < f.rows; r++) {
        const v = (r + 0.5) / f.rows;
        for (let c = 0; c < f.cols; c++) {
          const u = (c + 0.5) / f.cols;
          const idx = r * f.cols + c;
          const du = (u - blobU) / blobRad;
          const dv = (v - blobV) / blobRad;
          const wob =
            Math.sin(u * f.w * 2.1 + phaseA) * Math.cos(v * f.h * 2.4 + phaseB) * 0.32 +
            Math.sin((u * f.w - v * f.h) * 3.1 + phaseB) * 0.14;
          const score = Math.exp(-(du * du + dv * dv) * 1.15) + wob;
          candidates.push({ face: f, idx, score });
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const targetArea = totalWallArea * STUBBORN_STAIN_RATIO;
    let accumArea = 0;
    for (const cand of candidates) {
      if (accumArea >= targetArea) break;
      cand.face.stainMask[cand.idx] = 1;
      cand.face.stainArea += cand.face.cellArea;
      accumArea += cand.face.cellArea;
      totalWallStainArea += cand.face.cellArea;
    }

    // Bake each face's stainMask into wallStainData (flipY=false, inverted row index)
    const scale = WALL_STAIN_SIZE / WALL_ATLAS_SIZE;
    for (const f of allWallFaces) {
      const sx0 = Math.max(0, Math.floor(f.px * scale));
      const sy0 = Math.max(0, Math.floor(f.py * scale));
      const sx1 = Math.min(WALL_STAIN_SIZE - 1, Math.ceil((f.px + f.pw) * scale));
      const sy1 = Math.min(WALL_STAIN_SIZE - 1, Math.ceil((f.py + f.ph) * scale));
      const sw = Math.max(1, sx1 - sx0);
      const sh = Math.max(1, sy1 - sy0);

      for (let py = sy0; py <= sy1; py++) {
        const localV = 1 - Math.min(1, Math.max(0, (py - sy0) / sh));
        const r = Math.min(f.rows - 1, Math.floor(localV * f.rows));
        const flipY = WALL_STAIN_SIZE - 1 - py;
        for (let px = sx0; px <= sx1; px++) {
          const localU = Math.min(1, Math.max(0, (px - sx0) / sw));
          const c = Math.min(f.cols - 1, Math.floor(localU * f.cols));
          const val = f.stainMask[r * f.cols + c] === 1 ? 255 : 0;
          const p = (flipY * WALL_STAIN_SIZE + px) * 4;
          wallStainData[p] = val;
          wallStainData[p + 1] = val;
          wallStainData[p + 2] = val;
          wallStainData[p + 3] = 255;
        }
      }
    }
    wallStainTexture.needsUpdate = true;
  };

  /** Writes per-vertex aWallUvRect & aWallLocalUv attributes onto block geometry */
  const assignWallAtlasAttributes = (
    geo: THREE.BufferGeometry,
    spec: ArenaBlockSpec,
    faces: Record<WallFaceDir, WallFaceRecord>,
  ): void => {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const vertCount = pos.count;
    const rectArr = new Float32Array(vertCount * 4);
    const localArr = new Float32Array(vertCount * 2);

    const minX = spec.x - spec.w / 2;
    const minZ = spec.z - spec.d / 2;

    for (let i = 0; i < vertCount; i++) {
      const nx = norm.getX(i);
      const ny = norm.getY(i);
      const nz = norm.getZ(i);

      if (Math.abs(ny) >= 0.5) {
        // Horizontal rooftop / bottom face: zSpan=0 signals shader to use top-down mask
        rectArr[i * 4 + 2] = 0;
        continue;
      }

      const dir: WallFaceDir =
        Math.abs(nx) >= Math.abs(nz) ? (nx >= 0 ? '+X' : '-X') : nz >= 0 ? '+Z' : '-Z';
      const f = faces[dir];

      // Convert canvas top-down pixel rect to GL bottom-up UV rect (half-texel inset)
      const u0 = (f.px + 0.5) / WALL_ATLAS_SIZE;
      const uSpan = Math.max(0.0001, (f.pw - 1) / WALL_ATLAS_SIZE);
      const v0 = 1 - (f.py + f.ph - 0.5) / WALL_ATLAS_SIZE;
      const vSpan = Math.max(0.0001, (f.ph - 1) / WALL_ATLAS_SIZE);

      rectArr[i * 4] = u0;
      rectArr[i * 4 + 1] = v0;
      rectArr[i * 4 + 2] = uSpan;
      rectArr[i * 4 + 3] = vSpan;

      const wx = pos.getX(i) + spec.x;
      const wy = pos.getY(i) + spec.h / 2;
      const wz = pos.getZ(i) + spec.z;

      const lu =
        dir === '+X' || dir === '-X'
          ? (wz - minZ) / Math.max(0.001, spec.d)
          : (wx - minX) / Math.max(0.001, spec.w);
      const lv = wy / Math.max(0.001, spec.h);
      localArr[i * 2] = Math.min(1, Math.max(0, lu));
      localArr[i * 2 + 1] = Math.min(1, Math.max(0, lv));
    }

    geo.setAttribute('aWallUvRect', new THREE.BufferAttribute(rectArr, 4));
    geo.setAttribute('aWallLocalUv', new THREE.BufferAttribute(localArr, 2));
  };

  const rebuildLayout = (seed?: number): number => {
    currentSeed =
      typeof seed === 'number'
        ? seed
        : ((currentSeed * 1664525 + 1013904223 + Math.floor(Math.random() * 10000)) >>> 0) % 999999 + 1;

    while (blocksGroup.children.length > 0) {
      const child = blocksGroup.children[0];
      blocksGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }

    washMeshes.length = 0;
    washMeshes.push(floorMesh);
    colliders.length = 0;
    blockMask.fill(0);
    blockCellCount = 0;
    blockFacesMap.clear();
    allWallFaces.length = 0;
    totalWallArea = 0;

    const specs = generateRandomBlockSpecs(currentSeed, currentW, currentD);
    const pendingBlocks: Array<{
      spec: ArenaBlockSpec;
      mesh: THREE.Mesh;
      geo: THREE.BufferGeometry;
      faces: Record<WallFaceDir, WallFaceRecord>;
    }> = [];

    const makeFace = (spec: ArenaBlockSpec, dir: WallFaceDir): WallFaceRecord => {
      const w = dir === '+X' || dir === '-X' ? spec.d : spec.w;
      const h = spec.h;
      const area = w * h;
      const cols = Math.min(24, Math.max(4, Math.round(w * WALL_COV_CELLS_PER_M)));
      const rows = Math.min(20, Math.max(4, Math.round(h * WALL_COV_CELLS_PER_M)));
      const cellArea = area / (cols * rows);
      const rec: WallFaceRecord = {
        dir,
        blockSpec: spec,
        w,
        h,
        area,
        px: 0,
        py: 0,
        pw: 8,
        ph: 8,
        cols,
        rows,
        cellArea,
        coverage: new Float32Array(cols * rows),
        stainMask: new Uint8Array(cols * rows),
        cleanedArea: 0,
        stainArea: 0,
        stainCleanedArea: 0,
      };
      allWallFaces.push(rec);
      totalWallArea += area;
      return rec;
    };

    for (const s of specs) {
      const bevelR = Math.min(0.075, s.w * 0.08, s.h * 0.08, s.d * 0.08);
      const geo = new RoundedBoxGeometry(s.w, s.h, s.d, 2, bevelR);
      const mesh = new THREE.Mesh(geo, blockMat);
      mesh.position.set(s.x, s.h / 2, s.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `block-${s.id}`;
      blocksGroup.add(mesh);
      washMeshes.push(mesh);

      const faces: Record<WallFaceDir, WallFaceRecord> = {
        '+X': makeFace(s, '+X'),
        '-X': makeFace(s, '-X'),
        '+Z': makeFace(s, '+Z'),
        '-Z': makeFace(s, '-Z'),
      };
      blockFacesMap.set(mesh, faces);
      pendingBlocks.push({ spec: s, mesh, geo, faces });

      const minX = s.x - s.w / 2;
      const maxX = s.x + s.w / 2;
      const minZ = s.z - s.d / 2;
      const maxZ = s.z + s.d / 2;
      colliders.push({
        minX,
        maxX,
        minZ,
        maxZ,
        height: s.h,
        kind: s.kind,
      });

      const ix0 = Math.max(0, Math.floor(((minX + currentHalfW) / currentW) * COVERAGE_RES));
      const ix1 = Math.min(
        COVERAGE_RES - 1,
        Math.ceil(((maxX + currentHalfW) / currentW) * COVERAGE_RES),
      );
      const iz0 = Math.max(0, Math.floor(((minZ + currentHalfD) / currentD) * COVERAGE_RES));
      const iz1 = Math.min(
        COVERAGE_RES - 1,
        Math.ceil(((maxZ + currentHalfD) / currentD) * COVERAGE_RES),
      );
      for (let z = iz0; z <= iz1; z++) {
        for (let x = ix0; x <= ix1; x++) {
          const idx = z * COVERAGE_RES + x;
          if (blockMask[idx] === 0) {
            blockMask[idx] = 1;
            blockCellCount++;
          }
        }
      }
    }

    wallPxPerMeter = packWallFaces(allWallFaces);
    for (const pb of pendingBlocks) {
      assignWallAtlasAttributes(pb.geo, pb.spec, pb.faces);
    }

    rebuildStubbornStains(currentSeed);
    rebuildWallStains(currentSeed);
    resetGrime();
    return currentSeed;
  };

  const setDimensions = (arenaW: number, arenaD: number, seed?: number): number => {
    currentW = arenaW;
    currentD = arenaD;
    currentHalfW = arenaW / 2;
    currentHalfD = arenaD / 2;

    uniforms.uArenaW.value = currentW;
    uniforms.uArenaD.value = currentD;
    uniforms.uHalfW.value = currentHalfW;
    uniforms.uHalfD.value = currentHalfD;

    const oldFloorGeo = floorMesh.geometry;
    floorMesh.geometry = new THREE.PlaneGeometry(currentW, currentD, 1, 1);
    oldFloorGeo.dispose();

    resizeMaskForDimensions(currentW, currentD);
    return rebuildLayout(seed);
  };

  const resetGrime = (): void => {
    maskCtx.fillStyle = '#000000';
    maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
    maskTexture.needsUpdate = true;
    fanMaskCtx.fillStyle = '#000000';
    fanMaskCtx.fillRect(0, 0, fanMaskCanvas.width, fanMaskCanvas.height);
    fanMaskTexture.needsUpdate = true;

    wallMaskCtx.fillStyle = '#000000';
    wallMaskCtx.fillRect(0, 0, WALL_ATLAS_SIZE, WALL_ATLAS_SIZE);
    wallMaskTexture.needsUpdate = true;
    wallFanMaskCtx.fillStyle = '#000000';
    wallFanMaskCtx.fillRect(0, 0, WALL_ATLAS_SIZE, WALL_ATLAS_SIZE);
    wallFanMaskTexture.needsUpdate = true;

    coverage.fill(0);
    totalCleaned = 0;
    totalBlockCleaned = 0;
    totalStainCleaned = 0;

    for (const f of allWallFaces) {
      f.coverage.fill(0);
      f.cleanedArea = 0;
      f.stainCleanedArea = 0;
    }
    totalWallCleanedArea = 0;
    totalWallStainCleanedArea = 0;

    uniforms.uWaveActive.value = 0;
    uniforms.uWaveRadius.value = 0;
    uniforms.uPreviewReveal.value = 0;
    uniforms.uRevealBoost.value = 0;
    uniforms.uOriginalBlend.value = 0;
  };

  const paintCanvasBrush = (
    ctx: CanvasRenderingContext2D,
    tex: THREE.CanvasTexture,
    cx: number,
    cy: number,
    rPx: number,
    alpha: number,
    clipRect?: { x: number; y: number; w: number; h: number },
  ): void => {
    if (clipRect) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(clipRect.x, clipRect.y, clipRect.w, clipRect.h);
      ctx.clip();
    }
    const grad = ctx.createRadialGradient(cx, cy, rPx * 0.14, cx, cy, rPx);
    grad.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
    grad.addColorStop(0.58, `rgba(255,255,255,${(alpha * 0.85).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.fill();
    if (clipRect) {
      ctx.restore();
    }
    tex.needsUpdate = true;
  };

  const resolveWallFace = (surface?: HitSurfaceRef): WallFaceRecord | null => {
    if (!surface?.mesh || !surface?.normal) return null;
    const faces = blockFacesMap.get(surface.mesh);
    if (!faces) return null;
    const dir = normalToWallDir(surface.normal);
    if (!dir) return null;
    return faces[dir];
  };

  const paintWorldHit = (
    worldX: number,
    worldY: number,
    worldZ: number,
    brushRadiusPx: number,
    strength: number,
    canRemoveStain: boolean,
    surface?: HitSurfaceRef,
  ): PaintHitResult => {
    // No 0.22 minimum clamp: exact fixed-tick strength controls wash rate
    const alpha = Math.min(1, Math.max(0, strength));
    if (alpha <= 0) {
      return { gained: 0, hitBlockedStain: false };
    }

    const longDim = Math.max(currentW, currentD);
    const radiusWorld = (brushRadiusPx / MASK_SIZE) * longDim;

    // 1) Independent vertical block wall face hit
    const wallFace = resolveWallFace(surface);
    if (wallFace) {
      const { u, v } = worldPointToWallUv(wallFace, worldX, worldY, worldZ);
      const cx = wallFace.px + u * wallFace.pw;
      const cy = wallFace.py + (1 - v) * wallFace.ph;
      const rPx = Math.max(2, radiusWorld * wallPxPerMeter);
      const clip = { x: wallFace.px, y: wallFace.py, w: wallFace.pw, h: wallFace.ph };

      paintCanvasBrush(wallMaskCtx, wallMaskTexture, cx, cy, rPx, alpha, clip);
      if (canRemoveStain) {
        paintCanvasBrush(wallFanMaskCtx, wallFanMaskTexture, cx, cy, rPx, alpha, clip);
      }

      const gx = u * wallFace.cols;
      const gz = v * wallFace.rows;
      const grx = (radiusWorld / Math.max(0.001, wallFace.w)) * wallFace.cols;
      const grz = (radiusWorld / Math.max(0.001, wallFace.h)) * wallFace.rows;
      const x0 = Math.max(0, Math.floor(gx - grx));
      const x1 = Math.min(wallFace.cols - 1, Math.ceil(gx + grx));
      const z0 = Math.max(0, Math.floor(gz - grz));
      const z1 = Math.min(wallFace.rows - 1, Math.ceil(gz + grz));

      let gained = 0;
      let hitBlockedStain = false;
      const topCellArea = (currentW * currentD) / totalCells;

      for (let r = z0; r <= z1; r++) {
        for (let c = x0; c <= x1; c++) {
          const du = (c + 0.5 - gx) / grx;
          const dv = (r + 0.5 - gz) / grz;
          const d2 = du * du + dv * dv;
          if (d2 >= 1) continue;

          const idx = r * wallFace.cols + c;
          const prev = wallFace.coverage[idx];
          if (prev >= 0.995) continue;

          const isStain = wallFace.stainMask[idx] === 1;
          if (isStain && !canRemoveStain) {
            hitBlockedStain = true;
            continue;
          }

          const distNorm = Math.sqrt(d2);
          const falloff = distNorm < 0.25 ? 1 : 1 - (distNorm - 0.25) / 0.75;
          const next = Math.min(1, prev + alpha * falloff * 0.95);
          const delta = next - prev;
          if (delta > 0.001) {
            wallFace.coverage[idx] = next;
            const deltaArea = delta * wallFace.cellArea;
            wallFace.cleanedArea += deltaArea;
            totalWallCleanedArea += deltaArea;
            if (isStain) {
              wallFace.stainCleanedArea += deltaArea;
              totalWallStainCleanedArea += deltaArea;
            }
            // Express score gain in the same cell-equivalent units as top-down washing
            gained += deltaArea / topCellArea;
          }
        }
      }

      return { gained, hitBlockedStain };
    }

    // 2) Horizontal floor / rooftop hit (existing top-down mask for overhead reveal)
    const mw = maskCanvas.width;
    const md = maskCanvas.height;
    const rPx = (radiusWorld / currentW) * mw; // equals (radiusWorld / currentD) * md

    const cx = ((worldX + currentHalfW) / currentW) * mw;
    const cy = ((worldZ + currentHalfD) / currentD) * md;
    if (cx < -rPx || cx > mw + rPx || cy < -rPx || cy > md + rPx) {
      return { gained: 0, hitBlockedStain: false };
    }

    paintCanvasBrush(maskCtx, maskTexture, cx, cy, rPx, alpha);
    if (canRemoveStain) {
      paintCanvasBrush(fanMaskCtx, fanMaskTexture, cx, cy, rPx, alpha);
    }

    const gx = ((worldX + currentHalfW) / currentW) * COVERAGE_RES;
    const gz = ((worldZ + currentHalfD) / currentD) * COVERAGE_RES;
    const grx = (radiusWorld / currentW) * COVERAGE_RES;
    const grz = (radiusWorld / currentD) * COVERAGE_RES;
    const x0 = Math.max(0, Math.floor(gx - grx));
    const x1 = Math.min(COVERAGE_RES - 1, Math.ceil(gx + grx));
    const z0 = Math.max(0, Math.floor(gz - grz));
    const z1 = Math.min(COVERAGE_RES - 1, Math.ceil(gz + grz));

    let gained = 0;
    let hitBlockedStain = false;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - gx) / grx;
        const dz = (z + 0.5 - gz) / grz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= 1) continue;

        const idx = z * COVERAGE_RES + x;
        const prev = coverage[idx];
        if (prev >= 0.995) continue;

        const isStain = stainMask[idx] === 1;
        if (isStain && !canRemoveStain) {
          hitBlockedStain = true;
          continue;
        }

        const distNorm = Math.sqrt(d2);
        const falloff = distNorm < 0.25 ? 1 : 1 - (distNorm - 0.25) / 0.75;
        const next = Math.min(1, prev + alpha * falloff * 0.95);
        const delta = next - prev;
        if (delta > 0.001) {
          coverage[idx] = next;
          totalCleaned += delta;
          gained += delta;
          if (blockMask[idx] === 1) {
            totalBlockCleaned += delta;
          }
          if (isStain) {
            totalStainCleaned += delta;
          }
        }
      }
    }

    return { gained, hitBlockedStain };
  };

  const isDirtyAt = (
    worldX: number,
    worldY: number,
    worldZ: number,
    surface?: HitSurfaceRef,
  ): boolean => {
    const wallFace = resolveWallFace(surface);
    if (wallFace) {
      const { u, v } = worldPointToWallUv(wallFace, worldX, worldY, worldZ);
      const c = Math.min(wallFace.cols - 1, Math.floor(u * wallFace.cols));
      const r = Math.min(wallFace.rows - 1, Math.floor(v * wallFace.rows));
      return wallFace.coverage[r * wallFace.cols + c] < 0.92;
    }
    const gx = Math.floor(((worldX + currentHalfW) / currentW) * COVERAGE_RES);
    const gz = Math.floor(((worldZ + currentHalfD) / currentD) * COVERAGE_RES);
    if (gx < 0 || gx >= COVERAGE_RES || gz < 0 || gz >= COVERAGE_RES) return false;
    return coverage[gz * COVERAGE_RES + gx] < 0.92;
  };

  const isStainAt = (
    worldX: number,
    worldY: number,
    worldZ: number,
    surface?: HitSurfaceRef,
  ): boolean => {
    const wallFace = resolveWallFace(surface);
    if (wallFace) {
      const { u, v } = worldPointToWallUv(wallFace, worldX, worldY, worldZ);
      const c = Math.min(wallFace.cols - 1, Math.floor(u * wallFace.cols));
      const r = Math.min(wallFace.rows - 1, Math.floor(v * wallFace.rows));
      const idx = r * wallFace.cols + c;
      return wallFace.stainMask[idx] === 1 && wallFace.coverage[idx] < 0.92;
    }
    const gx = Math.floor(((worldX + currentHalfW) / currentW) * COVERAGE_RES);
    const gz = Math.floor(((worldZ + currentHalfD) / currentD) * COVERAGE_RES);
    if (gx < 0 || gx >= COVERAGE_RES || gz < 0 || gz >= COVERAGE_RES) return false;
    const idx = gz * COVERAGE_RES + gx;
    return stainMask[idx] === 1 && coverage[idx] < 0.92;
  };

  /** Returns a guaranteed unobstructed spawn coordinate with generous clearance from all blocks */
  const getSafeSpawnPosition = (playerRadius = 0.42): { x: number; z: number } => {
    const clearance = playerRadius + 0.55;
    const preferred = getDefaultSpawnCoord(currentW, currentD);
    const isSpotClear = (px: number, pz: number): boolean => {
      if (
        px < -currentHalfW + clearance ||
        px > currentHalfW - clearance ||
        pz < -currentHalfD + clearance ||
        pz > currentHalfD - clearance
      ) {
        return false;
      }
      for (const c of colliders) {
        if (
          px + clearance > c.minX &&
          px - clearance < c.maxX &&
          pz + clearance > c.minZ &&
          pz - clearance < c.maxZ
        ) {
          return false;
        }
      }
      return true;
    };

    if (isSpotClear(preferred.x, preferred.z)) {
      return preferred;
    }

    // Defensive outward spiral search if an extreme aspect ratio ever crowded preferred spawn
    for (let ring = 1; ring <= 16; ring++) {
      const step = ring * 0.75;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const px = preferred.x + Math.cos(ang) * step;
        const pz = preferred.z + Math.sin(ang) * step;
        if (isSpotClear(px, pz)) {
          return { x: px, z: pz };
        }
      }
    }
    return preferred;
  };

  const applyWaveReveal = (radiusWorld: number, centerX: number, centerZ: number): void => {
    uniforms.uWaveActive.value = 1;
    uniforms.uWaveRadius.value = radiusWorld;
    uniforms.uWaveCenter.value.set(centerX, centerZ);
  };

  const fillAllClean = (): void => {
    maskCtx.fillStyle = '#ffffff';
    maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
    maskTexture.needsUpdate = true;
    fanMaskCtx.fillStyle = '#ffffff';
    fanMaskCtx.fillRect(0, 0, fanMaskCanvas.width, fanMaskCanvas.height);
    fanMaskTexture.needsUpdate = true;

    wallMaskCtx.fillStyle = '#ffffff';
    wallMaskCtx.fillRect(0, 0, WALL_ATLAS_SIZE, WALL_ATLAS_SIZE);
    wallMaskTexture.needsUpdate = true;
    wallFanMaskCtx.fillStyle = '#ffffff';
    wallFanMaskCtx.fillRect(0, 0, WALL_ATLAS_SIZE, WALL_ATLAS_SIZE);
    wallFanMaskTexture.needsUpdate = true;

    coverage.fill(1);
    totalCleaned = totalCells;
    totalBlockCleaned = blockCellCount;
    totalStainCleaned = stainCellCount;

    for (const f of allWallFaces) {
      f.coverage.fill(1);
      f.cleanedArea = f.area;
      f.stainCleanedArea = f.stainArea;
    }
    totalWallCleanedArea = totalWallArea;
    totalWallStainCleanedArea = totalWallStainArea;
    uniforms.uWaveActive.value = 0;
  };

  const getProgress = () => {
    const topArea = currentW * currentD;
    const topCellArea = topArea / totalCells;

    const topCleanedArea = totalCleaned * topCellArea;
    const blockTopArea = blockCellCount * topCellArea;
    const blockTopCleanedArea = totalBlockCleaned * topCellArea;
    const topStainArea = stainCellCount * topCellArea;
    const topStainCleanedArea = totalStainCleaned * topCellArea;

    const totalArea = topArea + totalWallArea;
    const allCleanedArea = topCleanedArea + totalWallCleanedArea;
    const allBlockArea = blockTopArea + totalWallArea;
    const allBlockCleanedArea = blockTopCleanedArea + totalWallCleanedArea;
    const allStainArea = topStainArea + totalWallStainArea;
    const allStainCleanedArea = topStainCleanedArea + totalWallStainCleanedArea;

    const cleanedPct = Math.min(100, (allCleanedArea / Math.max(1, totalArea)) * 100);
    const imagePct = Math.min(100, (topCleanedArea / Math.max(1, topArea)) * 100);
    const blocksPct =
      allBlockArea > 0 ? Math.min(100, (allBlockCleanedArea / allBlockArea) * 100) : cleanedPct;
    const stainsPct =
      allStainArea > 0 ? Math.min(100, (allStainCleanedArea / allStainArea) * 100) : 100;

    return {
      cleanedPct,
      imagePct,
      blocksPct,
      stainsPct,
    };
  };

  const setRevealTexture = (tex: THREE.Texture): void => {
    uniforms.uRevealMap.value = tex;
  };

  const setOriginalTexture = (tex: THREE.Texture): void => {
    uniforms.uOriginalMap.value = tex;
  };

  rebuildLayout(initialSeed);

  const dispose = (): void => {
    maskTexture.dispose();
    fanMaskTexture.dispose();
    stainTexture.dispose();
    wallMaskTexture.dispose();
    wallFanMaskTexture.dispose();
    wallStainTexture.dispose();
    dirtyFloorTexture.dispose();
    dirtyWallTileTexture.dispose();
    floorMat.dispose();
    blockMat.dispose();
    floorMesh.geometry.dispose();
    while (blocksGroup.children.length > 0) {
      const child = blocksGroup.children[0];
      blocksGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }
  };

  return {
    group,
    washMeshes,
    colliders,
    get arenaW() {
      return currentW;
    },
    get arenaD() {
      return currentD;
    },
    get halfW() {
      return currentHalfW;
    },
    get halfD() {
      return currentHalfD;
    },
    get mapSeed() {
      return currentSeed;
    },
    maskCanvas,
    maskCtx,
    get maskTexture() {
      return maskTexture;
    },
    uniforms,
    setRevealTexture,
    setOriginalTexture,
    setDimensions,
    rebuildLayout,
    paintWorldHit,
    isDirtyAt,
    isStainAt,
    getSafeSpawnPosition,
    applyWaveReveal,
    fillAllClean,
    resetGrime,
    getProgress,
    dispose,
  };
}
