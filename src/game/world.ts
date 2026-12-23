import * as THREE from 'three';
import {
  COVERAGE_RES,
  DEFAULT_ARENA_DEPTH,
  DEFAULT_ARENA_WIDTH,
  MASK_SIZE,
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
    worldZ: number,
    brushRadiusPx: number,
    strength: number,
  ) => number;
  isDirtyAt: (worldX: number, worldZ: number) => boolean;
  applyWaveReveal: (radiusWorld: number, centerX: number, centerZ: number) => void;
  fillAllClean: () => void;
  resetGrime: () => void;
  getProgress: () => { cleanedPct: number; imagePct: number; blocksPct: number };
  dispose: () => void;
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

/**
 * Generates a balanced, medium-density architectural arena inside any rectangular
 * arenaW × arenaD footprint with a reserved lower-left spawn corner.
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

  // Dynamic spawn corner pocket in lower-left (-halfW, +halfD)
  const spawnKeepOut: PlacedRect = {
    minX: -halfW,
    maxX: -halfW + Math.min(6.6, arenaW * 0.34),
    minZ: halfD - Math.min(6.6, arenaD * 0.34),
    maxZ: halfD,
  };

  const margin = 1.1;
  const minBoundX = -halfW + margin;
  const maxBoundX = halfW - margin;
  const minBoundZ = -halfD + margin;
  const maxBoundZ = halfD - margin;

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

function createWashableMaterial(
  uniforms: WashableUniforms,
  isFloor: boolean,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: isFloor ? 0.82 : 0.78,
    metalness: 0.04,
  });

  mat.customProgramCacheKey = () => (isFloor ? 'pixelwash-floor-v3' : 'pixelwash-block-v3');

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRevealMap = uniforms.uRevealMap;
    shader.uniforms.uOriginalMap = uniforms.uOriginalMap;
    shader.uniforms.uOriginalBlend = uniforms.uOriginalBlend;
    shader.uniforms.uMaskMap = uniforms.uMaskMap;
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
      `varying vec3 vPwWorldPos;\nvarying vec3 vPwWorldNormal;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPwWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vPwWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    const fragHeader = `
      uniform sampler2D uRevealMap;
      uniform sampler2D uOriginalMap;
      uniform float uOriginalBlend;
      uniform sampler2D uMaskMap;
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
      vec2 pUv = clamp(vec2(
        (vPwWorldPos.x + uHalfW) / uArenaW,
        1.0 - (vPwWorldPos.z + uHalfD) / uArenaD
      ), 0.001, 0.999);

      float maskVal = texture2D(uMaskMap, pUv).r;

      float waveDist = length(vPwWorldPos.xz - uWaveCenter);
      float waveClean = uWaveActive * (1.0 - smoothstep(uWaveRadius - 1.2, uWaveRadius + 0.3, waveDist));
      float waveRing = uWaveActive * exp(-pow((waveDist - uWaveRadius) * 1.15, 2.0));
      float cleanFactor = clamp(max(maskVal, waveClean), 0.0, 1.0);

      // Dual-texture blend: stylized during gameplay -> crisp full-res original on overhead reveal!
      vec3 stylizedCol = texture2D(uRevealMap, pUv).rgb;
      vec3 originalCol = texture2D(uOriginalMap, pUv).rgb;
      vec3 revealCol = mix(stylizedCol, originalCol, clamp(uOriginalBlend, 0.0, 1.0));

      float isTop = step(0.5, abs(vPwWorldNormal.y));
      vec2 nCoord = isTop > 0.5 ? vPwWorldPos.xz : vec2(vPwWorldPos.x + vPwWorldPos.z, vPwWorldPos.y * 1.35);
      float coarse = pwFbm(nCoord * 0.48 + 3.7);
      float fine = pwFbm(nCoord * 2.15 + 11.2);
      float moss = smoothstep(0.54, 0.78, pwFbm(nCoord * 0.65 - 2.4));

      vec3 grimeDark = vec3(0.11, 0.12, 0.13);
      vec3 grimeMid = vec3(0.24, 0.23, 0.21);
      vec3 mossCol = vec3(0.16, 0.25, 0.14);
      vec3 dirtyCol = mix(grimeDark, grimeMid, coarse * 0.7 + fine * 0.3);
      dirtyCol = mix(dirtyCol, mossCol, moss * 0.52);

      float baseAo = mix(1.0, mix(0.76, 1.0, clamp(vPwWorldPos.y / 1.4, 0.0, 1.0)), 1.0 - uRevealBoost * 0.85);
      dirtyCol *= baseAo;

      ${
        isFloor
          ? `
        vec2 tileGrid = abs(fract((vPwWorldPos.xz + vec2(uHalfW, uHalfD)) * 0.5 - 0.5) - 0.5);
        float grout = 1.0 - smoothstep(0.0, 0.032, min(tileGrid.x, tileGrid.y));
        dirtyCol *= 1.0 - grout * 0.32;
        revealCol *= 1.0 - grout * mix(0.09, 0.0, uRevealBoost);
      `
          : `
        float sideShade = mix(0.84, 1.0, isTop);
        revealCol *= mix(sideShade, 1.0, uRevealBoost);
      `
      }

      float wetEdge = smoothstep(0.08, 0.42, cleanFactor) * (1.0 - smoothstep(0.58, 0.94, cleanFactor));
      float foamNoise = pwNoise(vPwWorldPos.xz * 5.2 + uTime * 0.8);
      vec3 foamCol = vec3(0.88, 0.96, 1.0);

      vec3 finalAlbedo = mix(dirtyCol, revealCol, smoothstep(0.18, 0.82, cleanFactor));
      finalAlbedo = mix(finalAlbedo, foamCol, wetEdge * (0.28 + 0.25 * foamNoise) * (1.0 - uRevealBoost));
      finalAlbedo = mix(finalAlbedo, vec3(0.45, 0.90, 1.0), waveRing * 0.72);

      diffuseColor.rgb *= mix(finalAlbedo, revealCol, uRevealBoost * 0.48);
    `;

    const roughReplace = `
      float roughnessFactor = roughness;
      vec2 rUv = clamp(vec2(
        (vPwWorldPos.x + uHalfW) / uArenaW,
        1.0 - (vPwWorldPos.z + uHalfD) / uArenaD
      ), 0.001, 0.999);
      float rMask = max(texture2D(uMaskMap, rUv).r, uWaveActive);
      roughnessFactor = mix(0.94, ${isFloor ? '0.46' : '0.40'}, rMask);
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

  const uniforms: WashableUniforms = {
    uRevealMap: { value: initialRevealTexture },
    uOriginalMap: { value: initialOriginalTexture },
    uOriginalBlend: { value: 0 },
    uMaskMap: { value: maskTexture },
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
  let blockCellCount = 0;
  let totalCleaned = 0;
  let totalBlockCleaned = 0;
  const totalCells = COVERAGE_RES * COVERAGE_RES;
  let currentSeed = initialSeed;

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

    const specs = generateRandomBlockSpecs(currentSeed, currentW, currentD);
    for (const s of specs) {
      const geo = new THREE.BoxGeometry(s.w, s.h, s.d);
      const mesh = new THREE.Mesh(geo, blockMat);
      mesh.position.set(s.x, s.h / 2, s.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `block-${s.id}`;
      blocksGroup.add(mesh);
      washMeshes.push(mesh);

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
    coverage.fill(0);
    totalCleaned = 0;
    totalBlockCleaned = 0;
    uniforms.uWaveActive.value = 0;
    uniforms.uWaveRadius.value = 0;
    uniforms.uRevealBoost.value = 0;
    uniforms.uOriginalBlend.value = 0;
  };

  const paintWorldHit = (
    worldX: number,
    worldZ: number,
    brushRadiusPx: number,
    strength: number,
  ): number => {
    // Scale brush uniformly by world units per mask pixel so sprays stay circular
    const mw = maskCanvas.width;
    const md = maskCanvas.height;
    const longDim = Math.max(currentW, currentD);
    const radiusWorld = (brushRadiusPx / MASK_SIZE) * longDim;
    const rPx = (radiusWorld / currentW) * mw; // equals (radiusWorld / currentD) * md

    const cx = ((worldX + currentHalfW) / currentW) * mw;
    const cy = ((worldZ + currentHalfD) / currentD) * md;
    if (cx < -rPx || cx > mw + rPx || cy < -rPx || cy > md + rPx) {
      return 0;
    }

    const grad = maskCtx.createRadialGradient(cx, cy, rPx * 0.14, cx, cy, rPx);
    const alpha = Math.min(1, Math.max(0.22, strength));
    grad.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
    grad.addColorStop(0.58, `rgba(255,255,255,${(alpha * 0.85).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    maskCtx.fillStyle = grad;
    maskCtx.beginPath();
    maskCtx.arc(cx, cy, rPx, 0, Math.PI * 2);
    maskCtx.fill();
    maskTexture.needsUpdate = true;

    const gx = ((worldX + currentHalfW) / currentW) * COVERAGE_RES;
    const gz = ((worldZ + currentHalfD) / currentD) * COVERAGE_RES;
    const grx = (radiusWorld / currentW) * COVERAGE_RES;
    const grz = (radiusWorld / currentD) * COVERAGE_RES;
    const x0 = Math.max(0, Math.floor(gx - grx));
    const x1 = Math.min(COVERAGE_RES - 1, Math.ceil(gx + grx));
    const z0 = Math.max(0, Math.floor(gz - grz));
    const z1 = Math.min(COVERAGE_RES - 1, Math.ceil(gz + grz));

    let gained = 0;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - gx) / grx;
        const dz = (z + 0.5 - gz) / grz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= 1) continue;
        const distNorm = Math.sqrt(d2);
        const falloff = distNorm < 0.25 ? 1 : 1 - (distNorm - 0.25) / 0.75;
        const idx = z * COVERAGE_RES + x;
        const prev = coverage[idx];
        if (prev >= 0.995) continue;
        const next = Math.min(1, prev + alpha * falloff * 0.95);
        const delta = next - prev;
        if (delta > 0.001) {
          coverage[idx] = next;
          totalCleaned += delta;
          gained += delta;
          if (blockMask[idx] === 1) {
            totalBlockCleaned += delta;
          }
        }
      }
    }

    return gained;
  };

  const isDirtyAt = (worldX: number, worldZ: number): boolean => {
    const gx = Math.floor(((worldX + currentHalfW) / currentW) * COVERAGE_RES);
    const gz = Math.floor(((worldZ + currentHalfD) / currentD) * COVERAGE_RES);
    if (gx < 0 || gx >= COVERAGE_RES || gz < 0 || gz >= COVERAGE_RES) return false;
    return coverage[gz * COVERAGE_RES + gx] < 0.92;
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
    coverage.fill(1);
    totalCleaned = totalCells;
    totalBlockCleaned = blockCellCount;
    uniforms.uWaveActive.value = 0;
  };

  const getProgress = () => {
    const cleanedPct = Math.min(100, (totalCleaned / Math.max(1, totalCells)) * 100);
    const blocksPct =
      blockCellCount > 0 ? Math.min(100, (totalBlockCleaned / blockCellCount) * 100) : cleanedPct;
    return {
      cleanedPct,
      imagePct: cleanedPct,
      blocksPct,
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
    applyWaveReveal,
    fillAllClean,
    resetGrime,
    getProgress,
    dispose,
  };
}
