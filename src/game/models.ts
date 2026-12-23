import * as THREE from 'three';
import { NOZZLES, type NozzleId } from './types';

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface FirstPersonWand {
  /** Root mounted inside camera space (faces down -Z) */
  group: THREE.Group;
  swayPivot: THREE.Group;
  muzzlePoint: THREE.Object3D;
  hoseAnchor: THREE.Object3D;
  nozzleMat: THREE.MeshStandardMaterial;
  setNozzle: (id: NozzleId) => void;
  dispose: () => void;
}

/**
 * Composite multi-part first-person power-washer wand anchored in camera space.
 * Includes gloved hand, navy sleeve cuff, yellow/slate gun body, chrome lance,
 * brass coupler, and color-coded quick-swap nozzle tip.
 */
export function createFirstPersonWand(): FirstPersonWand {
  const group = new THREE.Group();
  // Positioned comfortably in lower-right foreground of FPS camera
  group.position.set(0.32, -0.26, -0.44);

  const swayPivot = new THREE.Group();
  group.add(swayPivot);

  const darkPolymerMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.58,
    metalness: 0.22,
  });
  const yellowShellMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.34,
    metalness: 0.08,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    roughness: 0.14,
    metalness: 0.95,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.24,
    metalness: 0.88,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.84,
    metalness: 0.02,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.82,
    metalness: 0.12,
  });
  const triggerMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.38,
    metalness: 0.15,
  });
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: NOZZLES.wide40.color,
    roughness: 0.26,
    metalness: 0.42,
    emissive: new THREE.Color(NOZZLES.wide40.color),
    emissiveIntensity: 0.28,
  });

  // Slightly angle inward toward screen center crosshair
  swayPivot.rotation.set(0.05, 0.14, -0.02);

  // Pistol grip & guard
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.18, 0.092), darkPolymerMat);
  grip.position.set(0, -0.08, 0.03);
  grip.rotation.x = 0.24;
  swayPivot.add(grip);

  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.075, 0.032), triggerMat);
  trigger.position.set(0, -0.035, -0.035);
  trigger.rotation.x = 0.18;
  swayPivot.add(trigger);

  // Brass bottom hose coupler & world anchor
  const hoseFitting = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.09, 12), brassMat);
  hoseFitting.position.set(0, -0.185, 0.05);
  swayPivot.add(hoseFitting);

  const hoseAnchor = new THREE.Object3D();
  hoseAnchor.position.set(0, -0.23, 0.05);
  swayPivot.add(hoseAnchor);

  // Molded yellow & dark gun receiver
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.095, 0.29), yellowShellMat);
  receiver.position.set(0, 0.02, -0.06);
  swayPivot.add(receiver);

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.028, 0.30), darkPolymerMat);
  topRail.position.set(0, 0.075, -0.065);
  swayPivot.add(topRail);

  // Side accent vent ribs
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.012, 0.032), darkPolymerMat);
    rib.position.set(0, 0.025, -0.01 - i * 0.055);
    swayPivot.add(rib);
  }

  // Brushed chrome lance barrel pointing straight down -Z
  const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.62, 16), chromeMat);
  lance.rotation.x = Math.PI / 2;
  lance.position.set(0, 0.028, -0.49);
  swayPivot.add(lance);

  // Ribbed heat-shield collar halfway along the lance
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.14, 14), darkPolymerMat);
  shield.rotation.x = Math.PI / 2;
  shield.position.set(0, 0.028, -0.34);
  swayPivot.add(shield);

  // Brass quick-connect nozzle ring
  const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.055, 14), brassMat);
  coupler.rotation.x = Math.PI / 2;
  coupler.position.set(0, 0.028, -0.80);
  swayPivot.add(coupler);

  // Color-coded fan spray tip
  const nozzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.028, 0.075, 12), nozzleMat);
  nozzleTip.rotation.x = Math.PI / 2;
  nozzleTip.position.set(0, 0.028, -0.86);
  swayPivot.add(nozzleTip);

  // Spray emitter muzzle point (front tip of nozzle)
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.028, -0.91);
  swayPivot.add(muzzlePoint);

  // Gloved right hand & navy sleeve cuff for character identity continuity
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.125), gloveMat);
  hand.position.set(0.01, -0.06, 0.03);
  swayPivot.add(hand);

  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.072, 0.24, 14), sleeveMat);
  wrist.rotation.x = Math.PI / 2 - 0.35;
  wrist.position.set(0.045, -0.14, 0.18);
  swayPivot.add(wrist);

  const cuffStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 14), yellowShellMat);
  cuffStripe.rotation.x = Math.PI / 2 - 0.35;
  cuffStripe.position.set(0.032, -0.105, 0.09);
  swayPivot.add(cuffStripe);

  const setNozzle = (id: NozzleId): void => {
    const col = NOZZLES[id].color;
    nozzleMat.color.set(col);
    nozzleMat.emissive.set(col);
  };

  const dispose = (): void => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  return { group, swayPivot, muzzlePoint, hoseAnchor, nozzleMat, setNozzle, dispose };
}

export interface PressureWasherUnit {
  group: THREE.Group;
  outletAnchor: THREE.Object3D;
  dispose: () => void;
}

export function createPressureWasherUnit(): PressureWasherUnit {
  const group = new THREE.Group();

  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.34,
    metalness: 0.06,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.2,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.9,
    metalness: 0.04,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.94,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.25,
    metalness: 0.88,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 1.38), blackMat);
  base.position.set(0, 0.34, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.16, 18);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.19, 12);
  [-0.64, 0.64].forEach((x) => {
    const wheel = new THREE.Mesh(wheelGeo, rubberMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.32, -0.34);
    wheel.castShadow = true;
    group.add(wheel);

    const hub = new THREE.Mesh(hubGeo, yellowMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(x, 0.32, -0.34);
    group.add(hub);
  });

  [-0.42, 0.42].forEach((x) => {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.28, 10), rubberMat);
    foot.position.set(x, 0.14, 0.48);
    foot.castShadow = true;
    group.add(foot);
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.86, 1.06), yellowMat);
  body.position.set(0, 0.82, -0.05);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.18, 0.84), yellowMat);
  topCap.position.set(0, 1.32, -0.05);
  topCap.castShadow = true;
  group.add(topCap);

  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.01, 0.055, 0.42), blackMat);
    slat.position.set(0, 0.62 + i * 0.12, -0.05);
    group.add(slat);
  }

  const dialBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 16), chromeMat);
  dialBezel.rotation.x = Math.PI / 2;
  dialBezel.position.set(0, 0.96, 0.49);
  group.add(dialBezel);

  const dialCanvas = document.createElement('canvas');
  dialCanvas.width = 64;
  dialCanvas.height = 64;
  const dCtx = dialCanvas.getContext('2d')!;
  dCtx.fillStyle = '#f8fafc';
  dCtx.beginPath();
  dCtx.arc(32, 32, 30, 0, Math.PI * 2);
  dCtx.fill();
  dCtx.strokeStyle = '#ef4444';
  dCtx.lineWidth = 5;
  dCtx.beginPath();
  dCtx.arc(32, 32, 22, -Math.PI * 0.25, Math.PI * 0.15);
  dCtx.stroke();
  dCtx.strokeStyle = '#0f172a';
  dCtx.lineWidth = 4;
  dCtx.beginPath();
  dCtx.moveTo(32, 32);
  dCtx.lineTo(48, 22);
  dCtx.stroke();
  const dialTex = new THREE.CanvasTexture(dialCanvas);
  dialTex.colorSpace = THREE.SRGBColorSpace;
  const dialFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.105, 16),
    new THREE.MeshBasicMaterial({ map: dialTex }),
  );
  dialFace.position.set(0, 0.96, 0.525);
  group.add(dialFace);

  const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.24, 12), brassMat);
  manifold.rotation.x = Math.PI / 2;
  manifold.position.set(0.24, 0.55, 0.62);
  group.add(manifold);

  const outletAnchor = new THREE.Object3D();
  outletAnchor.position.set(0.24, 0.55, 0.74);
  group.add(outletAnchor);

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, 0.42, -0.58),
    new THREE.Vector3(-0.42, 1.85, -0.74),
    new THREE.Vector3(0.42, 1.85, -0.74),
    new THREE.Vector3(0.42, 0.42, -0.58),
  ]);
  const handleBar = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 20, 0.048, 10, false), chromeMat);
  handleBar.castShadow = true;
  group.add(handleBar);

  const gripSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.62, 10), rubberMat);
  gripSleeve.rotation.z = Math.PI / 2;
  gripSleeve.position.set(0, 1.85, -0.74);
  group.add(gripSleeve);

  const shadowTex = createContactShadowTexture();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const dispose = (): void => {
    dialTex.dispose();
    shadowTex.dispose();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  return { group, outletAnchor, dispose };
}

export interface EnvironmentRig {
  group: THREE.Group;
  dispose: () => void;
}

export function createEnvironmentSurroundings(
  arenaW: number,
  arenaD: number,
): EnvironmentRig {
  const group = new THREE.Group();

  const apronCanvas = document.createElement('canvas');
  apronCanvas.width = 256;
  apronCanvas.height = 256;
  const ctx = apronCanvas.getContext('2d')!;
  ctx.fillStyle = '#dce8d8';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(100, 128, 96, 0.14)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const apronTex = new THREE.CanvasTexture(apronCanvas);
  apronTex.wrapS = THREE.RepeatWrapping;
  apronTex.wrapT = THREE.RepeatWrapping;
  apronTex.repeat.set(36, 36);
  apronTex.colorSpace = THREE.SRGBColorSpace;

  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({
      map: apronTex,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.18;
  apron.receiveShadow = true;
  group.add(apron);

  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.82,
    metalness: 0.04,
  });
  const borderTrimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.72,
    metalness: 0.08,
  });

  const rimPad = 1.1;
  const plinthH = 0.24;
  const north = new THREE.Mesh(new THREE.BoxGeometry(arenaW + rimPad * 2, plinthH, rimPad), curbMat);
  north.position.set(0, -0.06, -(arenaD / 2 + rimPad / 2));
  north.receiveShadow = true;
  north.castShadow = true;

  const south = north.clone();
  south.position.z = arenaD / 2 + rimPad / 2;

  const west = new THREE.Mesh(new THREE.BoxGeometry(rimPad, plinthH, arenaD), curbMat);
  west.position.set(-(arenaW / 2 + rimPad / 2), -0.06, 0);
  west.receiveShadow = true;
  west.castShadow = true;

  const east = west.clone();
  east.position.x = arenaW / 2 + rimPad / 2;

  group.add(north, south, west, east);

  const bollardGeo = new THREE.BoxGeometry(0.68, 0.56, 0.68);
  const capGeo = new THREE.BoxGeometry(0.78, 0.1, 0.78);
  const corners = [
    [-arenaW / 2 - 0.55, -arenaD / 2 - 0.55],
    [arenaW / 2 + 0.55, -arenaD / 2 - 0.55],
    [-arenaW / 2 - 0.55, arenaD / 2 + 0.55],
    [arenaW / 2 + 0.55, arenaD / 2 + 0.55],
  ];
  for (const [cx, cz] of corners) {
    const b = new THREE.Mesh(bollardGeo, borderTrimMat);
    b.position.set(cx, 0.26, cz);
    b.castShadow = true;
    b.receiveShadow = true;
    const c = new THREE.Mesh(capGeo, curbMat);
    c.position.set(cx, 0.57, cz);
    c.castShadow = true;
    group.add(b, c);
  }

  const foliageGeo = new THREE.DodecahedronGeometry(0.65, 1);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
  });
  const shrubSpots: Array<[number, number, number]> = [];
  const halfW = arenaW / 2;
  const halfD = arenaD / 2;
  const shrubOffset = 3.2;

  for (let x = -halfW - 1.5; x <= halfW + 1.5; x += 3.5) {
    shrubSpots.push([x, -(halfD + shrubOffset), 0.88 + Math.abs(Math.sin(x * 1.7)) * 0.42]);
    shrubSpots.push([x, halfD + shrubOffset + 0.4, 0.85 + Math.abs(Math.cos(x * 1.3)) * 0.36]);
  }
  for (let z = -halfD + 1.5; z <= halfD - 1.5; z += 3.8) {
    shrubSpots.push([-(halfW + shrubOffset + 0.5), z, 0.85 + Math.abs(Math.sin(z * 1.9)) * 0.4]);
    shrubSpots.push([halfW + shrubOffset + 0.5, z, 0.82 + Math.abs(Math.cos(z * 2.1)) * 0.38]);
  }

  const inst = new THREE.InstancedMesh(foliageGeo, foliageMat, shrubSpots.length);
  inst.castShadow = true;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const palette = [0x4d9a5b, 0x5caa66, 0x3f844e, 0x67b86d];
  const color = new THREE.Color();
  shrubSpots.forEach(([sx, sz, s], i) => {
    dummy.position.set(sx, s * 0.45 - 0.14, sz);
    dummy.rotation.set(i * 0.4, i * 1.1, 0);
    dummy.scale.set(s * 1.2, s * 0.82, s * 1.05);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    color.setHex(palette[i % palette.length]);
    inst.setColorAt(i, color);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  group.add(inst);

  const dispose = (): void => {
    apronTex.dispose();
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
