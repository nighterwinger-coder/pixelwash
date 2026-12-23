import * as THREE from 'three';
import { NOZZLES, type NozzleId } from './types';

export interface FirstPersonWand {
  /** Root mounted inside camera space (faces down -Z) */
  group: THREE.Group;
  swayPivot: THREE.Group;
  muzzlePoint: THREE.Object3D;
  nozzleMat: THREE.MeshStandardMaterial;
  setNozzle: (id: NozzleId) => void;
  dispose: () => void;
}

function createKnitCuffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ece9e1';
  ctx.fillRect(0, 0, 128, 128);
  // Subtle ribbed cotton glove weave
  for (let x = 0; x < 128; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(180,176,166,0.34)' : 'rgba(255,255,255,0.4)';
    ctx.fillRect(x, 0, 2, 128);
  }
  for (let y = 0; y < 128; y += 8) {
    ctx.fillStyle = 'rgba(165,160,150,0.16)';
    ctx.fillRect(0, y, 128, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltApronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Warm sunlit PowerWash plaza gray-asphalt base
  ctx.fillStyle = '#8b8f94';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle deterministic aggregate speckle
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const s = 1 + rand() * 2.2;
    const lum = 115 + Math.floor(rand() * 55);
    ctx.fillStyle = `rgba(${lum},${lum + 1},${lum + 2},0.16)`;
    ctx.fillRect(x, y, s, s);
  }

  // Soft concrete expansion joints
  ctx.strokeStyle = 'rgba(65, 70, 76, 0.24)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 256) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCarWashTileTexture(repeatX: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  const tilePx = 64; // 8 tiles wide x 16 tiles tall (2.5m x 5.0m => 0.3125m square tiles)
  const bandTopRow = 12; // bottom 4 rows (~1.25m) faded blue base band

  let seed = 7319;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Grout background
  ctx.fillStyle = '#9ea19c';
  ctx.fillRect(0, 0, c.width, c.height);

  for (let row = 0; row < 16; row++) {
    const isBlueBand = row >= bandTopRow;
    for (let col = 0; col < 8; col++) {
      const jitter = Math.floor((rand() - 0.5) * 14);
      if (isBlueBand) {
        const r = 74 + jitter;
        const g = 122 + jitter;
        const b = 158 + jitter;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      } else {
        const r = 228 + jitter;
        const g = 224 + jitter;
        const b = 216 + jitter;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
      }

      const x = col * tilePx + 2;
      const y = row * tilePx + 2;
      const s = tilePx - 4;
      ctx.fillRect(x, y, s, s);

      // Subtle ceramic bevel highlight & micro-speckle
      ctx.fillStyle = isBlueBand ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.22)';
      ctx.fillRect(x, y, s, 3);
      ctx.fillRect(x, y, 3, s);

      if (rand() > 0.72) {
        ctx.fillStyle = 'rgba(70,68,62,0.07)';
        ctx.fillRect(x + rand() * (s - 10), y + rand() * (s - 10), 8 + rand() * 14, 6 + rand() * 12);
      }
    }
  }

  // Subtle horizontal divider shadow above blue base band
  ctx.fillStyle = 'rgba(42, 62, 82, 0.22)';
  ctx.fillRect(0, bandTopRow * tilePx - 2, c.width, 5);

  // Subtle damp darkening near the very bottom of the wall
  const dampGrad = ctx.createLinearGradient(0, c.height - 150, 0, c.height);
  dampGrad.addColorStop(0, 'rgba(30,42,54,0)');
  dampGrad.addColorStop(1, 'rgba(30,42,54,0.28)');
  ctx.fillStyle = dampGrad;
  ctx.fillRect(0, c.height - 150, c.width, 150);

  // Soft shadow lip directly beneath the top ledge
  const topGrad = ctx.createLinearGradient(0, 0, 0, 72);
  topGrad.addColorStop(0, 'rgba(28,38,48,0.22)');
  topGrad.addColorStop(1, 'rgba(28,38,48,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, c.width, 72);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(Math.max(1, repeatX), 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * First-person rounded, chunky power-washer wand in orange, dark grey, and blue
 * with orange rubber work glove, white knit cuff, and dark sleeve.
 */
export function createFirstPersonWand(): FirstPersonWand {
  const group = new THREE.Group();
  // Positioned comfortably in lower-right foreground angled toward crosshair
  group.position.set(0.31, -0.25, -0.43);

  const swayPivot = new THREE.Group();
  group.add(swayPivot);

  const knitTex = createKnitCuffTexture();

  const darkGreyMat = new THREE.MeshStandardMaterial({
    color: 0x333c47,
    roughness: 0.44,
    metalness: 0.28,
  });
  const orangeBodyMat = new THREE.MeshStandardMaterial({
    color: 0xf28222,
    roughness: 0.36,
    metalness: 0.08,
  });
  const blueAccentMat = new THREE.MeshStandardMaterial({
    color: 0x2665b8,
    roughness: 0.34,
    metalness: 0.16,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd9e1e8,
    roughness: 0.18,
    metalness: 0.9,
  });
  const orangeGloveMat = new THREE.MeshStandardMaterial({
    color: 0xf5922c,
    roughness: 0.54,
    metalness: 0.04,
  });
  const knitCuffMat = new THREE.MeshStandardMaterial({
    map: knitTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const darkSleeveMat = new THREE.MeshStandardMaterial({
    color: 0x1f262e,
    roughness: 0.86,
    metalness: 0.04,
  });
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: NOZZLES.wide40.color,
    roughness: 0.24,
    metalness: 0.36,
    emissive: new THREE.Color(NOZZLES.wide40.color),
    emissiveIntensity: 0.24,
  });

  swayPivot.rotation.set(0.06, 0.15, -0.02);

  // Chunky rounded dark-grey main receiver body
  const bodyCore = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.068, 0.24, 10, 18),
    darkGreyMat,
  );
  bodyCore.rotation.x = Math.PI / 2;
  bodyCore.position.set(0, 0.022, -0.05);
  swayPivot.add(bodyCore);

  // Rounded orange upper shell casing
  const topShell = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.056, 0.22, 8, 16),
    orangeBodyMat,
  );
  topShell.rotation.x = Math.PI / 2;
  topShell.scale.set(1.04, 0.72, 1.0);
  topShell.position.set(0, 0.054, -0.03);
  swayPivot.add(topShell);

  // Chunky blue dorsal stripe & side bumper pads
  const blueTop = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.024, 0.18, 6, 12),
    blueAccentMat,
  );
  blueTop.rotation.x = Math.PI / 2;
  blueTop.position.set(0, 0.088, -0.04);
  swayPivot.add(blueTop);

  for (const side of [-1, 1]) {
    const pad = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.026, 0.13, 6, 12),
      blueAccentMat,
    );
    pad.rotation.x = Math.PI / 2;
    pad.scale.set(0.55, 1.05, 1.0);
    pad.position.set(side * 0.062, 0.018, -0.02);
    swayPivot.add(pad);
  }

  // Soft dark-grey rear bumper vents
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.066, 0.008, 8, 18),
      darkGreyMat,
    );
    rib.position.set(0, 0.022, 0.03 + i * 0.035);
    swayPivot.add(rib);
  }

  // Rounded orange front nose shroud
  const noseShroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.062, 0.14, 18),
    orangeBodyMat,
  );
  noseShroud.rotation.x = Math.PI / 2;
  noseShroud.position.set(0, 0.025, -0.25);
  swayPivot.add(noseShroud);

  // Chunky blue quick-lock collar
  const blueRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.046, 0.056, 16),
    blueAccentMat,
  );
  blueRing.rotation.x = Math.PI / 2;
  blueRing.position.set(0, 0.025, -0.335);
  swayPivot.add(blueRing);

  // Rounded pistol grip & chunky trigger guard
  const grip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.04, 0.11, 6, 12),
    darkGreyMat,
  );
  grip.position.set(0, -0.08, 0.015);
  grip.rotation.x = 0.28;
  swayPivot.add(grip);

  const trigger = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.014, 0.042, 6, 8),
    orangeBodyMat,
  );
  trigger.position.set(0, -0.038, -0.052);
  trigger.rotation.x = 0.24;
  swayPivot.add(trigger);

  // Chunky dark-grey lance barrel with metallic collar
  const lance = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.025, 0.44, 16),
    darkGreyMat,
  );
  lance.rotation.x = Math.PI / 2;
  lance.position.set(0, 0.026, -0.57);
  swayPivot.add(lance);

  const metalTipPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.019, 0.12, 14),
    chromeMat,
  );
  metalTipPipe.rotation.x = Math.PI / 2;
  metalTipPipe.position.set(0, 0.026, -0.8);
  swayPivot.add(metalTipPipe);

  // Rounded orange nozzle bumper guard
  const nozzleGuard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.032, 0.058, 14),
    orangeBodyMat,
  );
  nozzleGuard.rotation.x = Math.PI / 2;
  nozzleGuard.position.set(0, 0.026, -0.84);
  swayPivot.add(nozzleGuard);

  // Color-coded spray nozzle tip (updates with active nozzle 1/2/3)
  const nozzleTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.026, 0.058, 14),
    nozzleMat,
  );
  nozzleTip.rotation.x = Math.PI / 2;
  nozzleTip.position.set(0, 0.026, -0.89);
  swayPivot.add(nozzleTip);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.026, -0.935);
  swayPivot.add(muzzlePoint);

  // --- Orange rubber work glove + white knit cuff + dark sleeve ---
  const palm = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 14, 12),
    orangeGloveMat,
  );
  palm.scale.set(0.9, 0.86, 1.15);
  palm.position.set(-0.02, -0.056, 0.015);
  swayPivot.add(palm);

  const thumb = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.024, 0.068, 6, 10),
    orangeGloveMat,
  );
  thumb.position.set(-0.058, 0.004, -0.015);
  thumb.rotation.set(0.75, 0.1, -0.35);
  swayPivot.add(thumb);

  for (let i = 0; i < 3; i++) {
    const finger = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.019, 0.05, 6, 8),
      orangeGloveMat,
    );
    finger.position.set(0.034, -0.04 - i * 0.024, -0.035 + i * 0.012);
    finger.rotation.z = Math.PI / 2 - 0.18;
    swayPivot.add(finger);
  }

  const knitCuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.068, 0.21, 16),
    knitCuffMat,
  );
  knitCuff.rotation.set(Math.PI / 2 - 0.42, 0.08, -0.38);
  knitCuff.position.set(-0.065, -0.145, 0.145);
  swayPivot.add(knitCuff);

  const cuffBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.071, 0.071, 0.032, 16),
    blueAccentMat,
  );
  cuffBand.rotation.set(Math.PI / 2 - 0.42, 0.08, -0.38);
  cuffBand.position.set(-0.105, -0.195, 0.215);
  swayPivot.add(cuffBand);

  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.078, 0.26, 14),
    darkSleeveMat,
  );
  sleeve.rotation.set(Math.PI / 2 - 0.42, 0.08, -0.38);
  sleeve.position.set(-0.155, -0.265, 0.305);
  swayPivot.add(sleeve);

  const setNozzle = (id: NozzleId): void => {
    const col = NOZZLES[id].color;
    nozzleMat.color.set(col);
    nozzleMat.emissive.set(col);
  };

  const dispose = (): void => {
    knitTex.dispose();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  return { group, swayPivot, muzzlePoint, nozzleMat, setNozzle, dispose };
}

export type WallVisibilityMode = 'full' | 'overhead' | 'cutaway';

export interface EnvironmentRig {
  group: THREE.Group;
  updateWallVisibility: (
    mode: WallVisibilityMode,
    cameraPos?: THREE.Vector3,
    dt?: number,
  ) => void;
  dispose: () => void;
}

const WALL_HEIGHT = 5.0;
const WALL_BASE_DROP = 0.18;
const WALL_THICKNESS = 0.55;
const WALL_GAP = 0.06;

interface WallControl {
  group: THREE.Group;
  propsGroup: THREE.Group;
  currentScale: number;
}

function createWallLamp(
  darkMetalMat: THREE.Material,
  bulbMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), darkMetalMat);
  plate.rotation.x = Math.PI / 2;
  plate.position.set(0, 0.08, 0.02);
  g.add(plate);

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8), darkMetalMat);
  arm.rotation.x = Math.PI / 2 + 0.35;
  arm.position.set(0, 0.04, 0.12);
  g.add(arm);

  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.13, 14, 1, true),
    darkMetalMat,
  );
  shade.position.set(0, -0.05, 0.22);
  g.add(shade);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), bulbMat);
  bulb.position.set(0, -0.1, 0.22);
  g.add(bulb);

  return g;
}

function createVerticalPipe(
  pipeMat: THREE.Material,
  bracketMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const h = WALL_HEIGHT - 0.25;
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, h, 10), pipeMat);
  pipe.position.set(0, h / 2, 0.08);
  g.add(pipe);

  const bracketGeo = new THREE.BoxGeometry(0.16, 0.06, 0.13);
  for (const by of [0.85, 2.35, 3.85]) {
    const br = new THREE.Mesh(bracketGeo, bracketMat);
    br.position.set(0, by, 0.055);
    g.add(br);
  }
  return g;
}

function createHoseReel(
  darkMetalMat: THREE.Material,
  hoseMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.05), darkMetalMat);
  backplate.position.set(0, 0, 0.025);
  g.add(backplate);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 18), darkMetalMat);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(0, 0, 0.15);
  g.add(drum);

  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.24 + i * 0.055, 0.038, 8, 22),
      hoseMat,
    );
    coil.position.set(0, 0, 0.16 + (i % 2) * 0.035);
    g.add(coil);
  }

  return g;
}

function createSpigotWithHose(
  brassMat: THREE.Material,
  redMat: THREE.Material,
  hoseMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();

  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 10), brassMat);
  stub.rotation.x = Math.PI / 2;
  stub.position.set(0, 0, 0.08);
  g.add(stub);

  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 10), redMat);
  valve.position.set(0, 0.08, 0.12);
  g.add(valve);

  const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1.12, 8), hoseMat);
  drop.position.set(0, -0.56, 0.14);
  drop.rotation.z = 0.08;
  g.add(drop);

  return g;
}

function createSwitchBox(
  boxMat: THREE.Material,
  redMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.1), boxMat);
  housing.position.set(0, 0, 0.05);
  g.add(housing);
  const toggle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.05), redMat);
  toggle.position.set(0, 0.02, 0.115);
  g.add(toggle);
  return g;
}

function createMetalBucket(metalMat: THREE.Material, waterMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.18, 0.38, 16, 1, false),
    metalMat,
  );
  body.position.set(0, 0.19, 0.2);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.016, 8, 18), metalMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 0.38, 0.2);
  g.add(rim);

  const water = new THREE.Mesh(new THREE.CircleGeometry(0.21, 14), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.34, 0.2);
  g.add(water);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.01, 6, 16, Math.PI),
    metalMat,
  );
  handle.position.set(0, 0.38, 0.2);
  handle.rotation.x = -0.7;
  g.add(handle);

  return g;
}

function createSqueegee(
  woodMat: THREE.Material,
  bladeMat: THREE.Material,
  darkMetalMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  // Leaning gently against the inner wall surface
  g.rotation.x = -0.14;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.1), bladeMat);
  head.position.set(0, 0.05, 0.18);
  g.add(head);

  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.08), darkMetalMat);
  bracket.position.set(0, 0.11, 0.18);
  g.add(bracket);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.85, 8), woodMat);
  pole.position.set(0, 1.02, 0.18);
  g.add(pole);

  return g;
}

/**
 * Enclosed car-wash bay walls just outside the washable arena edges.
 * Decorative only (non-washable, non-colliding, never shrinks the play area),
 * with dynamic cutaway/overhead lowering so title, 3D orbit, and overhead
 * reveal views always keep the entire artwork unobstructed.
 */
export function createEnvironmentSurroundings(
  arenaW: number,
  arenaD: number,
): EnvironmentRig {
  const group = new THREE.Group();
  const halfW = arenaW / 2;
  const halfD = arenaD / 2;

  const apronTex = createAsphaltApronTexture();
  const wallSpanNS = arenaW + WALL_GAP * 2 + WALL_THICKNESS * 2;
  const wallSpanEW = arenaD + WALL_GAP * 2;
  const tileTexNS = createCarWashTileTexture(wallSpanNS / 2.5);
  const tileTexEW = createCarWashTileTexture(wallSpanEW / 2.5);

  // Clean concrete base slab strictly underneath the enclosed wash bay
  const slabPad = WALL_GAP + WALL_THICKNESS + 0.3;
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(arenaW + slabPad * 2, arenaD + slabPad * 2),
    new THREE.MeshStandardMaterial({
      map: apronTex,
      roughness: 0.90,
      metalness: 0.02,
    }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.18;
  apron.receiveShadow = true;
  group.add(apron);

  // Flush concrete perimeter curb framing the arena edges even when walls lower
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xd9dce0,
    roughness: 0.80,
    metalness: 0.04,
  });
  const rimPad = WALL_GAP + WALL_THICKNESS;
  const plinthH = 0.22;
  const northCurb = new THREE.Mesh(
    new THREE.BoxGeometry(arenaW + rimPad * 2, plinthH, rimPad),
    curbMat,
  );
  northCurb.position.set(0, -0.07, -(halfD + rimPad / 2));
  northCurb.receiveShadow = true;
  const southCurb = northCurb.clone();
  southCurb.position.z = halfD + rimPad / 2;
  const westCurb = new THREE.Mesh(
    new THREE.BoxGeometry(rimPad, plinthH, arenaD),
    curbMat,
  );
  westCurb.position.set(-(halfW + rimPad / 2), -0.07, 0);
  westCurb.receiveShadow = true;
  const eastCurb = westCurb.clone();
  eastCurb.position.x = halfW + rimPad / 2;
  group.add(northCurb, southCurb, westCurb, eastCurb);

  // Shared wall & trim materials
  const outerWallMat = new THREE.MeshStandardMaterial({
    color: 0xdad7cf,
    roughness: 0.85,
    metalness: 0.02,
  });
  const tileMatNS = new THREE.MeshStandardMaterial({
    map: tileTexNS,
    roughness: 0.62,
    metalness: 0.04,
  });
  const tileMatEW = new THREE.MeshStandardMaterial({
    map: tileTexEW,
    roughness: 0.62,
    metalness: 0.04,
  });
  const fasciaBlueMat = new THREE.MeshStandardMaterial({
    color: 0x4f7fa8,
    roughness: 0.56,
    metalness: 0.08,
  });
  const ledgeCapMat = new THREE.MeshStandardMaterial({
    color: 0xd6dae0,
    roughness: 0.72,
    metalness: 0.04,
  });
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4af,
    roughness: 0.36,
    metalness: 0.72,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x2f3944,
    roughness: 0.52,
    metalness: 0.48,
  });
  const hoseMat = new THREE.MeshStandardMaterial({
    color: 0x2b6a48,
    roughness: 0.64,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc29b4a,
    roughness: 0.34,
    metalness: 0.78,
  });
  const redAccentMat = new THREE.MeshStandardMaterial({
    color: 0xb93b32,
    roughness: 0.45,
    metalness: 0.14,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe4a0,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.0,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xb78c5d,
    roughness: 0.85,
    metalness: 0.0,
  });
  const squeegeeBlueMat = new THREE.MeshStandardMaterial({
    color: 0x3b6fa3,
    roughness: 0.56,
    metalness: 0.08,
  });
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x4b6a86,
    roughness: 0.04,
    metalness: 0.18,
    transparent: true,
    opacity: 0.52,
    envMapIntensity: 1.5,
  });

  const totalWallH = WALL_HEIGHT + WALL_BASE_DROP;
  const wallCenterY = WALL_HEIGHT / 2 - WALL_BASE_DROP / 2;

  const makeWall = (
    name: 'north' | 'south' | 'west' | 'east',
  ): WallControl => {
    const wGroup = new THREE.Group();
    const propsGroup = new THREE.Group();

    const isNS = name === 'north' || name === 'south';
    const span = isNS ? wallSpanNS : wallSpanEW;

    const geo = isNS
      ? new THREE.BoxGeometry(span, totalWallH, WALL_THICKNESS)
      : new THREE.BoxGeometry(WALL_THICKNESS, totalWallH, span);

    // BoxGeometry material order: [+x, -x, +y, -y, +z, -z]
    let mats: THREE.Material[];
    if (name === 'north') {
      mats = [outerWallMat, outerWallMat, ledgeCapMat, outerWallMat, tileMatNS, outerWallMat];
    } else if (name === 'south') {
      mats = [outerWallMat, outerWallMat, ledgeCapMat, outerWallMat, outerWallMat, tileMatNS];
    } else if (name === 'west') {
      mats = [tileMatEW, outerWallMat, ledgeCapMat, outerWallMat, outerWallMat, outerWallMat];
    } else {
      mats = [outerWallMat, tileMatEW, ledgeCapMat, outerWallMat, outerWallMat, outerWallMat];
    }

    const wallMesh = new THREE.Mesh(geo, mats);
    wallMesh.position.y = wallCenterY;
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    wGroup.add(wallMesh);

    // Top faded-blue fascia trim & concrete coping ledge (flush mitered corners)
    const fasciaGeo = isNS
      ? new THREE.BoxGeometry(span + 0.16, 0.28, WALL_THICKNESS + 0.16)
      : new THREE.BoxGeometry(WALL_THICKNESS + 0.16, 0.28, Math.max(0.5, span - 0.16));
    const fascia = new THREE.Mesh(fasciaGeo, fasciaBlueMat);
    fascia.position.y = WALL_HEIGHT - 0.08;
    fascia.castShadow = true;
    fascia.receiveShadow = true;
    wGroup.add(fascia);

    const capGeo = isNS
      ? new THREE.BoxGeometry(span + 0.24, 0.15, WALL_THICKNESS + 0.24)
      : new THREE.BoxGeometry(WALL_THICKNESS + 0.24, 0.15, Math.max(0.5, span - 0.24));
    const cap = new THREE.Mesh(capGeo, ledgeCapMat);
    cap.position.y = WALL_HEIGHT + 0.135;
    cap.castShadow = true;
    cap.receiveShadow = true;
    wGroup.add(cap);

    // Position the wall just outside the arena edge and orient props inward
    if (name === 'north') {
      wGroup.position.set(0, 0, -(halfD + WALL_GAP + WALL_THICKNESS / 2));
      propsGroup.position.set(0, 0, WALL_THICKNESS / 2);
      propsGroup.rotation.y = 0;
    } else if (name === 'south') {
      wGroup.position.set(0, 0, halfD + WALL_GAP + WALL_THICKNESS / 2);
      propsGroup.position.set(0, 0, -WALL_THICKNESS / 2);
      propsGroup.rotation.y = Math.PI;
    } else if (name === 'west') {
      wGroup.position.set(-(halfW + WALL_GAP + WALL_THICKNESS / 2), 0, 0);
      propsGroup.position.set(WALL_THICKNESS / 2, 0, 0);
      propsGroup.rotation.y = Math.PI / 2;
    } else {
      wGroup.position.set(halfW + WALL_GAP + WALL_THICKNESS / 2, 0, 0);
      propsGroup.position.set(-WALL_THICKNESS / 2, 0, 0);
      propsGroup.rotation.y = -Math.PI / 2;
    }

    // Evenly spaced industrial wall lamps along upper inner face
    const usableSpan = isNS ? arenaW : arenaD;
    const lampCount = Math.max(2, Math.round(usableSpan / 9.5));
    for (let i = 0; i < lampCount; i++) {
      const t = lampCount === 1 ? 0 : (i / (lampCount - 1)) * 2 - 1;
      const lamp = createWallLamp(darkMetalMat, bulbMat);
      lamp.position.set(t * (usableSpan * 0.34), 3.92, 0);
      propsGroup.add(lamp);
    }

    // Tasteful wall-specific car-wash props
    if (name === 'north') {
      const reel = createHoseReel(darkMetalMat, hoseMat);
      reel.position.set(-usableSpan * 0.22, 1.85, 0);
      propsGroup.add(reel);

      const bucket = createMetalBucket(pipeMat, puddleMat);
      bucket.position.set(-usableSpan * 0.12, 0, 0);
      propsGroup.add(bucket);

      const squeegee = createSqueegee(woodMat, squeegeeBlueMat, darkMetalMat);
      squeegee.position.set(-usableSpan * 0.04, 0, 0);
      propsGroup.add(squeegee);

      const pipe = createVerticalPipe(pipeMat, darkMetalMat);
      pipe.position.set(usableSpan * 0.36, 0, 0);
      propsGroup.add(pipe);
    } else if (name === 'west') {
      const pipe = createVerticalPipe(pipeMat, darkMetalMat);
      pipe.position.set(-usableSpan * 0.34, 0, 0);
      propsGroup.add(pipe);

      const spigot = createSpigotWithHose(brassMat, redAccentMat, hoseMat);
      spigot.position.set(-usableSpan * 0.26, 1.2, 0);
      propsGroup.add(spigot);
    } else if (name === 'east') {
      const sw = createSwitchBox(darkMetalMat, redAccentMat);
      sw.position.set(usableSpan * 0.24, 1.55, 0);
      propsGroup.add(sw);

      const pipe = createVerticalPipe(pipeMat, darkMetalMat);
      pipe.position.set(usableSpan * 0.34, 0, 0);
      propsGroup.add(pipe);
    } else if (name === 'south') {
      const reel = createHoseReel(darkMetalMat, hoseMat);
      reel.position.set(usableSpan * 0.28, 1.8, 0);
      propsGroup.add(reel);

      const bucket = createMetalBucket(pipeMat, puddleMat);
      bucket.position.set(usableSpan * 0.16, 0, 0);
      propsGroup.add(bucket);
    }

    wGroup.add(propsGroup);
    group.add(wGroup);

    return { group: wGroup, propsGroup, currentScale: 1 };
  };

  // Subtle decorative sky-reflecting puddle glints just beside the wall base
  const puddlesGroup = new THREE.Group();
  const puddleSpots: Array<[number, number, number, number, number]> = [
    [-halfW * 0.38, -(halfD - 0.2), 1.35, 0.72, 0.2],
    [halfW * 0.42, halfD - 0.24, 1.15, 0.65, -0.3],
    [-(halfW - 0.22), halfD * 0.22, 0.85, 1.25, 0.1],
  ];
  for (const [px, pz, sx, sz, ry] of puddleSpots) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.9, 20), puddleMat);
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = ry;
    p.scale.set(sx, sz, 1);
    p.position.set(px, 0.008, pz);
    puddlesGroup.add(p);
  }
  group.add(puddlesGroup);

  const walls = {
    north: makeWall('north'),
    south: makeWall('south'),
    west: makeWall('west'),
    east: makeWall('east'),
  };

  const applyWallScale = (w: WallControl, target: number, dt?: number): void => {
    if (dt === undefined || dt <= 0) {
      w.currentScale = target;
    } else {
      w.currentScale = THREE.MathUtils.damp(w.currentScale, target, 10, dt);
      if (Math.abs(w.currentScale - target) < 0.01) {
        w.currentScale = target;
      }
    }
    w.group.scale.y = Math.max(0.001, w.currentScale);
    w.group.visible = w.currentScale > 0.025;
    // Hide protruding lamps/pipes/reels before they squash visibly
    w.propsGroup.visible = w.currentScale > 0.9;
  };

  const updateWallVisibility = (
    mode: WallVisibilityMode,
    cameraPos?: THREE.Vector3,
    dt?: number,
  ): void => {
    puddlesGroup.visible = mode !== 'overhead';

    if (mode === 'full') {
      applyWallScale(walls.north, 1, undefined);
      applyWallScale(walls.south, 1, undefined);
      applyWallScale(walls.west, 1, undefined);
      applyWallScale(walls.east, 1, undefined);
      return;
    }

    if (mode === 'overhead') {
      applyWallScale(walls.north, 0, dt);
      applyWallScale(walls.south, 0, dt);
      applyWallScale(walls.west, 0, dt);
      applyWallScale(walls.east, 0, dt);
      return;
    }

    // Cutaway mode for title & 3D orbit views: hide the walls between camera and arena
    const cx = cameraPos ? cameraPos.x : halfW;
    const cz = cameraPos ? cameraPos.z : halfD;
    const showNorth = cz >= -halfD * 0.25;
    const showSouth = cz <= halfD * 0.25;
    const showWest = cx >= -halfW * 0.25;
    const showEast = cx <= halfW * 0.25;

    applyWallScale(walls.north, showNorth ? 1 : 0, dt);
    applyWallScale(walls.south, showSouth ? 1 : 0, dt);
    applyWallScale(walls.west, showWest ? 1 : 0, dt);
    applyWallScale(walls.east, showEast ? 1 : 0, dt);
  };

  const dispose = (): void => {
    apronTex.dispose();
    tileTexNS.dispose();
    tileTexEW.dispose();
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        if (!disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  };

  return { group, updateWallVisibility, dispose };
}
