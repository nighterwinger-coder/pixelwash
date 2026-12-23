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

function createCardboardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d39f6f';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle paper fiber lines
  ctx.strokeStyle = 'rgba(130, 88, 52, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 8; y < 256; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Packing tape strip & clean stencil label
  ctx.fillStyle = '#c48d59';
  ctx.fillRect(108, 0, 40, 256);
  ctx.fillStyle = '#f8f5ef';
  ctx.fillRect(28, 84, 88, 62);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 88, 80, 54);
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(42, 102, 54, 7);
  ctx.fillStyle = '#475569';
  ctx.fillRect(42, 117, 38, 5);
  ctx.fillRect(42, 128, 46, 5);

  // Up arrows
  ctx.fillStyle = '#292524';
  for (const ax of [196, 220]) {
    ctx.fillRect(ax - 2, 198, 4, 24);
    ctx.beginPath();
    ctx.moveTo(ax, 186);
    ctx.lineTo(ax - 7, 199);
    ctx.lineTo(ax + 7, 199);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWashBayFacadeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  // Warm sunlit off-white stucco lower wall
  ctx.fillStyle = '#dcd9d2';
  ctx.fillRect(0, 0, 512, 256);

  // Lower blue wainscot tile band matching start menu
  ctx.fillStyle = '#3c77b0';
  ctx.fillRect(0, 176, 512, 80);

  // Subtle tile grid lines
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.14)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Rolling blue shutter door bay
  ctx.fillStyle = '#1e4e9b';
  ctx.fillRect(300, 74, 152, 182);
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 2;
  for (let y = 86; y < 256; y += 14) {
    ctx.beginPath();
    ctx.moveTo(304, y);
    ctx.lineTo(448, y);
    ctx.stroke();
  }
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 6;
  ctx.strokeRect(300, 74, 152, 182);

  // Side personnel door
  ctx.fillStyle = '#334155';
  ctx.fillRect(88, 108, 66, 148);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(88, 108, 66, 148);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * First-person ergonomic white-and-blue power-washer wand with brass/yellow
 * quick-connect collar, orange rubber work glove, white knit cuff, and dark sleeve.
 */
export function createFirstPersonWand(): FirstPersonWand {
  const group = new THREE.Group();
  // Positioned comfortably in lower-right foreground angled toward crosshair
  group.position.set(0.31, -0.25, -0.43);

  const swayPivot = new THREE.Group();
  group.add(swayPivot);

  const knitTex = createKnitCuffTexture();

  const whiteBodyMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f9,
    roughness: 0.30,
    metalness: 0.06,
  });
  const royalBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1d52a8,
    roughness: 0.32,
    metalness: 0.14,
  });
  const ventSlateMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.56,
    metalness: 0.18,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf2,
    roughness: 0.14,
    metalness: 0.94,
  });
  const yellowCollarMat = new THREE.MeshStandardMaterial({
    color: 0xf5b31a,
    roughness: 0.28,
    metalness: 0.36,
  });
  const orangeGloveMat = new THREE.MeshStandardMaterial({
    color: 0xf58220,
    roughness: 0.52,
    metalness: 0.04,
  });
  const knitCuffMat = new THREE.MeshStandardMaterial({
    map: knitTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const darkSleeveMat = new THREE.MeshStandardMaterial({
    color: 0x1e242b,
    roughness: 0.86,
    metalness: 0.04,
  });
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: NOZZLES.wide40.color,
    roughness: 0.24,
    metalness: 0.38,
    emissive: new THREE.Color(NOZZLES.wide40.color),
    emissiveIntensity: 0.24,
  });

  // Slightly angle inward toward screen center crosshair
  swayPivot.rotation.set(0.06, 0.15, -0.02);

  // Tapered white ergonomic gun shell (rounded capsule-like silhouette)
  const bodyCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.066, 0.34, 20),
    whiteBodyMat,
  );
  bodyCore.rotation.x = Math.PI / 2;
  bodyCore.position.set(0, 0.022, -0.055);
  swayPivot.add(bodyCore);

  // Rounded rear cap with subtle vent slats
  const rearCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 18, 12),
    whiteBodyMat,
  );
  rearCap.scale.set(1.0, 0.96, 1.15);
  rearCap.position.set(0, 0.022, 0.11);
  swayPivot.add(rearCap);

  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(
      new THREE.BoxGeometry(0.064 - i * 0.008, 0.008, 0.016),
      ventSlateMat,
    );
    slat.position.set(0, 0.046 - i * 0.015, 0.168 - i * 0.003);
    slat.rotation.x = -0.3;
    swayPivot.add(slat);
  }

  // Royal-blue dorsal racing stripe
  const blueStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.022, 0.31),
    royalBlueMat,
  );
  blueStripe.position.set(0, 0.072, -0.055);
  swayPivot.add(blueStripe);

  // Royal-blue side emblem badge on outer & inner cheeks
  for (const side of [-1, 1]) {
    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.012, 16),
      royalBlueMat,
    );
    badge.rotation.z = Math.PI / 2;
    badge.position.set(side * 0.058, 0.018, 0.03);
    swayPivot.add(badge);
  }

  // Front tapered nose collar
  const noseCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.048, 0.15, 18),
    whiteBodyMat,
  );
  noseCone.rotation.x = Math.PI / 2;
  noseCone.position.set(0, 0.025, -0.28);
  swayPivot.add(noseCone);

  const noseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.031, 0.035, 0.038, 18),
    royalBlueMat,
  );
  noseRing.rotation.x = Math.PI / 2;
  noseRing.position.set(0, 0.025, -0.35);
  swayPivot.add(noseRing);

  // Pistol grip & trigger
  const grip = new THREE.Mesh(
    new THREE.BoxGeometry(0.062, 0.165, 0.088),
    royalBlueMat,
  );
  grip.position.set(0, -0.075, 0.015);
  grip.rotation.x = 0.28;
  swayPivot.add(grip);

  const trigger = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.065, 0.028),
    yellowCollarMat,
  );
  trigger.position.set(0, -0.038, -0.048);
  trigger.rotation.x = 0.22;
  swayPivot.add(trigger);

  // Brushed chrome lance barrel
  const lance = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.020, 0.48, 16),
    chromeMat,
  );
  lance.rotation.x = Math.PI / 2;
  lance.position.set(0, 0.026, -0.59);
  swayPivot.add(lance);

  // Yellow flared quick-connect collar (iconic PowerWash silhouette)
  const yellowCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.026, 0.056, 10),
    yellowCollarMat,
  );
  yellowCollar.rotation.x = Math.PI / 2;
  yellowCollar.position.set(0, 0.026, -0.82);
  swayPivot.add(yellowCollar);

  // Color-coded spray nozzle tip
  const nozzleTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.024, 0.062, 12),
    nozzleMat,
  );
  nozzleTip.rotation.x = Math.PI / 2;
  nozzleTip.position.set(0, 0.026, -0.875);
  swayPivot.add(nozzleTip);

  // Spray emitter muzzle point
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.026, -0.92);
  swayPivot.add(muzzlePoint);

  // --- Orange rubber work glove + white knit cuff + dark sleeve ---
  const palm = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 14, 12),
    orangeGloveMat,
  );
  palm.scale.set(0.88, 0.85, 1.15);
  palm.position.set(-0.02, -0.055, 0.015);
  swayPivot.add(palm);

  // Thumb curving up alongside left cheek of white gun body
  const thumb = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.022, 0.068, 6, 10),
    orangeGloveMat,
  );
  thumb.position.set(-0.058, 0.004, -0.015);
  thumb.rotation.set(0.75, 0.1, -0.35);
  swayPivot.add(thumb);

  // Curled gloved fingers wrapping forward under barrel
  for (let i = 0; i < 3; i++) {
    const finger = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.018, 0.05, 6, 8),
      orangeGloveMat,
    );
    finger.position.set(0.032, -0.04 - i * 0.024, -0.035 + i * 0.012);
    finger.rotation.z = Math.PI / 2 - 0.18;
    swayPivot.add(finger);
  }

  // White knit cotton cuff extending diagonally down-left toward bottom edge
  const knitCuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.068, 0.21, 16),
    knitCuffMat,
  );
  knitCuff.rotation.set(Math.PI / 2 - 0.42, 0.08, -0.38);
  knitCuff.position.set(-0.065, -0.145, 0.145);
  swayPivot.add(knitCuff);

  // Royal-blue ribbed elastic cuff band
  const cuffBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.071, 0.071, 0.032, 16),
    royalBlueMat,
  );
  cuffBand.rotation.set(Math.PI / 2 - 0.42, 0.08, -0.38);
  cuffBand.position.set(-0.105, -0.195, 0.215);
  swayPivot.add(cuffBand);

  // Dark jacket forearm exiting bottom edge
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

export interface EnvironmentRig {
  group: THREE.Group;
  dispose: () => void;
}

function addFoldingStepStool(
  parent: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  blueMat: THREE.Material,
  darkMat: THREE.Material,
): void {
  const stool = new THREE.Group();
  stool.position.set(x, 0, z);
  stool.rotation.y = rotY;

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.42), blueMat);
  top.position.y = 0.62;
  top.castShadow = true;
  top.receiveShadow = true;
  stool.add(top);

  const legGeo = new THREE.BoxGeometry(0.07, 0.72, 0.07);
  const footGeo = new THREE.BoxGeometry(0.11, 0.06, 0.11);
  for (const sx of [-0.52, 0.52]) {
    for (const sz of [-0.17, 0.17]) {
      const leg = new THREE.Mesh(legGeo, blueMat);
      leg.position.set(sx, 0.32, sz);
      leg.rotation.z = sx > 0 ? -0.18 : 0.18;
      leg.castShadow = true;
      stool.add(leg);

      const foot = new THREE.Mesh(footGeo, darkMat);
      foot.position.set(sx * 1.12, 0.03, sz);
      stool.add(foot);
    }
  }
  parent.add(stool);
}

/**
 * Sunlit PowerWash courtyard surrounding the washable artwork arena.
 * All architectural props, crate clusters, wash-bay facade, trees, and mountain
 * ridges live strictly outside the playable arena perimeter so spawns and
 * bird's-eye reveal framing stay completely unobstructed.
 */
export function createEnvironmentSurroundings(
  arenaW: number,
  arenaD: number,
): EnvironmentRig {
  const group = new THREE.Group();
  const halfW = arenaW / 2;
  const halfD = arenaD / 2;

  const apronTex = createAsphaltApronTexture();
  const cardboardTex = createCardboardTexture();
  const bayTex = createWashBayFacadeTexture();

  // Wide sunlit asphalt/concrete courtyard apron
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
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

  // Subtle white painted lane lines around the washable pad
  const paintMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.85,
    metalness: 0.0,
  });
  const laneOff = 2.6;
  const dashGeoX = new THREE.PlaneGeometry(2.2, 0.16);
  for (let x = -halfW - 1; x <= halfW + 1; x += 4.2) {
    for (const sz of [-(halfD + laneOff), halfD + laneOff]) {
      const dash = new THREE.Mesh(dashGeoX, paintMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, -0.165, sz);
      dash.receiveShadow = true;
      group.add(dash);
    }
  }
  const dashGeoZ = new THREE.PlaneGeometry(0.16, 2.2);
  for (let z = -halfD - 1; z <= halfD + 1; z += 4.2) {
    for (const sx of [-(halfW + laneOff), halfW + laneOff]) {
      const dash = new THREE.Mesh(dashGeoZ, paintMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(sx, -0.165, z);
      dash.receiveShadow = true;
      group.add(dash);
    }
  }

  // Concrete & royal-blue trimmed curb framing the artwork footprint
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xd9dce0,
    roughness: 0.80,
    metalness: 0.04,
  });
  const royalBlueMat = new THREE.MeshStandardMaterial({
    color: 0x1d52a8,
    roughness: 0.38,
    metalness: 0.18,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262f3a,
    roughness: 0.55,
    metalness: 0.35,
  });

  const rimPad = 1.05;
  const plinthH = 0.24;
  const north = new THREE.Mesh(
    new THREE.BoxGeometry(arenaW + rimPad * 2, plinthH, rimPad),
    curbMat,
  );
  north.position.set(0, -0.06, -(halfD + rimPad / 2));
  north.receiveShadow = true;
  north.castShadow = true;
  const south = north.clone();
  south.position.z = halfD + rimPad / 2;
  const west = new THREE.Mesh(
    new THREE.BoxGeometry(rimPad, plinthH, arenaD),
    curbMat,
  );
  west.position.set(-(halfW + rimPad / 2), -0.06, 0);
  west.receiveShadow = true;
  west.castShadow = true;
  const east = west.clone();
  east.position.x = halfW + rimPad / 2;
  group.add(north, south, west, east);

  // Corner bollards with royal-blue anodized caps
  const bollardGeo = new THREE.BoxGeometry(0.62, 0.54, 0.62);
  const capGeo = new THREE.BoxGeometry(0.72, 0.11, 0.72);
  const corners: Array<[number, number]> = [
    [-halfW - 0.52, -halfD - 0.52],
    [halfW + 0.52, -halfD - 0.52],
    [-halfW - 0.52, halfD + 0.52],
    [halfW + 0.52, halfD + 0.52],
  ];
  for (const [cx, cz] of corners) {
    const b = new THREE.Mesh(bollardGeo, curbMat);
    b.position.set(cx, 0.25, cz);
    b.castShadow = true;
    b.receiveShadow = true;
    const c = new THREE.Mesh(capGeo, royalBlueMat);
    c.position.set(cx, 0.56, cz);
    c.castShadow = true;
    group.add(b, c);
  }

  // Stylized Wash-Bay building tucked along outer north-west edge (outside arena)
  const bayMat = new THREE.MeshStandardMaterial({
    map: bayTex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const wallSideMat = new THREE.MeshStandardMaterial({
    color: 0xdad7cf,
    roughness: 0.82,
    metalness: 0.02,
  });
  const bayBuilding = new THREE.Mesh(
    new THREE.BoxGeometry(16, 6.2, 5.2),
    [wallSideMat, wallSideMat, wallSideMat, wallSideMat, bayMat, wallSideMat],
  );
  bayBuilding.position.set(-halfW + 5.5, 2.92, -(halfD + 11.2));
  bayBuilding.castShadow = true;
  bayBuilding.receiveShadow = true;
  group.add(bayBuilding);

  // Iconic blue fascia awning strip on top of the wash-bay building
  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(16.6, 1.15, 5.8),
    royalBlueMat,
  );
  fascia.position.set(-halfW + 5.5, 6.25, -(halfD + 11.0));
  fascia.castShadow = true;
  group.add(fascia);

  const roofTrim = new THREE.Mesh(
    new THREE.BoxGeometry(16.8, 0.24, 6.0),
    curbMat,
  );
  roofTrim.position.set(-halfW + 5.5, 6.92, -(halfD + 11.0));
  group.add(roofTrim);

  // Cardboard moving boxes & wooden crates on outer west apron
  const boxMat = new THREE.MeshStandardMaterial({
    map: cardboardTex,
    roughness: 0.88,
    metalness: 0.0,
  });
  const woodCrateMat = new THREE.MeshStandardMaterial({
    color: 0xb98250,
    roughness: 0.85,
    metalness: 0.02,
  });
  const crateBaseX = -(halfW + 5.6);
  const crateSpecs: Array<[number, number, number, number, number, number, boolean]> = [
    [crateBaseX, 0.65, -2.2, 2.2, 1.65, 2.2, true],
    [crateBaseX + 0.15, 2.22, -2.15, 1.75, 1.5, 1.75, false],
    [crateBaseX - 0.1, 0.55, 0.4, 2.1, 1.45, 2.1, true],
    [crateBaseX + 0.1, 1.92, 0.35, 1.5, 1.3, 1.5, false],
    [crateBaseX - 0.2, 0.52, -4.6, 1.85, 1.4, 1.85, false],
  ];
  for (const [bx, by, bz, bw, bh, bd, isWood] of crateSpecs) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, bd),
      isWood ? woodCrateMat : boxMat,
    );
    m.position.set(bx, by - 0.18, bz);
    m.rotation.y = (bx + bz) * 0.04;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  // Anodized blue folding step-stools outside perimeter
  addFoldingStepStool(group, -(halfW + 3.6), 2.5, 0.42, royalBlueMat, darkMetalMat);
  addFoldingStepStool(group, halfW + 4.4, -3.5, -0.58, royalBlueMat, darkMetalMat);

  // Outer grass planter ring & sunlit trees (green + golden autumn accents)
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x5c8b47,
    roughness: 0.94,
    metalness: 0.0,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4f35,
    roughness: 0.92,
    metalness: 0.0,
  });

  const planterGeo = new THREE.BoxGeometry(8.5, 0.32, 3.6);
  const planterCoords: Array<[number, number, number]> = [
    [halfW + 9.2, 2.5, Math.PI / 2],
    [halfW + 9.2, -9.0, Math.PI / 2],
    [-halfW + 6.0, halfD + 8.8, 0],
    [halfW - 6.0, halfD + 8.8, 0],
    [halfW - 4.0, -(halfD + 9.6), 0],
  ];
  for (const [px, pz, ry] of planterCoords) {
    const p = new THREE.Mesh(planterGeo, grassMat);
    p.position.set(px, -0.02, pz);
    p.rotation.y = ry;
    p.receiveShadow = true;
    group.add(p);
  }

  // Trees (varied lush greens & warm autumn golds matching reference background)
  const treeSpots: Array<[number, number, number, number]> = [
    [halfW + 10.5, -(halfD + 7.5), 1.35, 0xdca13b],
    [halfW + 13.5, -(halfD + 1.5), 1.15, 0xc9922c],
    [halfW + 12.2, 5.5, 1.4, 0x4f8a42],
    [halfW + 10.8, 12.0, 1.05, 0x629e4a],
    [-(halfW + 11.2), -(halfD + 6.0), 1.25, 0x4f8a42],
    [-(halfW + 12.0), 4.8, 1.18, 0xd4a03a],
    [-(halfW + 10.5), 12.5, 1.28, 0x5c9648],
    [-6.5, halfD + 10.5, 1.3, 0x538e45],
    [7.2, halfD + 10.8, 1.22, 0xd9a13b],
    [0.5, -(halfD + 15.5), 1.45, 0x4d8740],
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 3.1, 8);
  const crownGeo = new THREE.DodecahedronGeometry(2.1, 1);
  for (const [tx, tz, sc, hex] of treeSpots) {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, -0.18, tz);
    tGroup.scale.setScalar(sc);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.55;
    trunk.castShadow = true;
    tGroup.add(trunk);
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.86,
      metalness: 0.0,
    });
    const crown = new THREE.Mesh(crownGeo, mat);
    crown.position.y = 3.85;
    crown.scale.set(1.05, 0.92, 1.0);
    crown.castShadow = true;
    crown.receiveShadow = true;
    tGroup.add(crown);
    group.add(tGroup);
  }

  // Trim hedge shrubs around outer planters (instanced for fast rendering)
  const shrubGeo = new THREE.DodecahedronGeometry(0.68, 1);
  const shrubMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
  });
  const shrubSpots: Array<[number, number, number]> = [];
  for (let x = -halfW - 2; x <= halfW + 2; x += 4.6) {
    shrubSpots.push([x, -(halfD + 5.6), 0.78 + Math.abs(Math.sin(x * 1.4)) * 0.28]);
    shrubSpots.push([x, halfD + 5.6, 0.76 + Math.abs(Math.cos(x * 1.1)) * 0.25]);
  }
  for (let z = -halfD + 1.5; z <= halfD - 1.5; z += 4.8) {
    shrubSpots.push([-(halfW + 9.2), z, 0.75 + Math.abs(Math.sin(z * 1.7)) * 0.28]);
    shrubSpots.push([halfW + 6.4, z, 0.78 + Math.abs(Math.cos(z * 1.5)) * 0.26]);
  }
  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubSpots.length);
  shrubs.castShadow = true;
  shrubs.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const shrubPalette = [0x3d7a42, 0x4b8c4c, 0x366d3b, 0x569650];
  const tmpColor = new THREE.Color();
  shrubSpots.forEach(([sx, sz, s], i) => {
    dummy.position.set(sx, s * 0.36 - 0.14, sz);
    dummy.rotation.set(i * 0.3, i * 1.1, 0);
    dummy.scale.set(s * 1.15, s * 0.78, s * 1.0);
    dummy.updateMatrix();
    shrubs.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(shrubPalette[i % shrubPalette.length]);
    shrubs.setColorAt(i, tmpColor);
  });
  shrubs.instanceMatrix.needsUpdate = true;
  if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
  shrubs.computeBoundingSphere();
  group.add(shrubs);

  // Distant mountain ridge ring giving crisp outdoor horizon scale
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0x7a96b2,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xeaf3fa,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
  });
  const peakCount = 16;
  const ringR = Math.max(halfW, halfD) + 74;
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2 + 0.18;
    const h = 18 + (Math.sin(i * 2.7) * 0.5 + 0.5) * 24;
    const r = 18 + (Math.cos(i * 1.9) * 0.5 + 0.5) * 14;
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), mountainMat);
    m.position.set(Math.cos(angle) * ringR, h * 0.5 - 1.5, Math.sin(angle) * ringR);
    m.rotation.y = i * 0.7;
    group.add(m);

    if (h > 26) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.36, h * 0.36, 5), snowMat);
      cap.position.set(
        m.position.x,
        h * 0.82 - 1.5,
        m.position.z,
      );
      cap.rotation.y = m.rotation.y;
      group.add(cap);
    }
  }

  const dispose = (): void => {
    apronTex.dispose();
    cardboardTex.dispose();
    bayTex.dispose();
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

  return { group, dispose };
}
