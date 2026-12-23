import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ProceduralAudio } from './audio';
import {
  prepareUploadedArtwork,
  renderPresetArtwork,
  stylizeImageCanvas,
  type PreparedArtwork,
} from './imageProcessor';
import {
  createEnvironmentSurroundings,
  createFirstPersonWand,
  createPressureWasherUnit,
  type EnvironmentRig,
  type FirstPersonWand,
  type PressureWasherUnit,
} from './models';
import {
  DEFAULT_ARENA_DEPTH,
  DEFAULT_ARENA_WIDTH,
  NOZZLES,
  REVEAL_THRESHOLD,
  STAGE_PRESETS,
  WASH_STRENGTH_FACTOR,
  WASH_TICK_DT,
  computeStarsForTime,
  type FilterMode,
  type GameMode,
  type HudSnapshot,
  type NozzleId,
  type RevealPreviewStyle,
  type SparklePopup,
  type StagePresetId,
} from './types';
import { createWashableArena, type WashableArena } from './world';

const SOLVED_STAGES_KEY = 'pixelwash_solved_stages_v1';

function loadSolvedStages(): Set<StagePresetId> {
  try {
    const raw = window.localStorage.getItem(SOLVED_STAGES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const valid = new Set<StagePresetId>(STAGE_PRESETS.map((s) => s.id));
    return new Set(parsed.filter((id): id is StagePresetId => valid.has(id)));
  } catch {
    return new Set();
  }
}

function saveSolvedStages(stages: Set<StagePresetId>): void {
  try {
    window.localStorage.setItem(SOLVED_STAGES_KEY, JSON.stringify(Array.from(stages)));
  } catch {
    // Ignore storage errors (private mode / quota).
  }
}

const PLAYER_RADIUS = 0.42;
const PLAYER_SPEED = 6.6;
const EYE_HEIGHT = 1.68;
const MAX_STEP_HEIGHT = 0.92;
const GRAVITY = -22.5;
const JUMP_VELOCITY = 8.9;
const PARTICLE_COUNT = 260;
const FPS_FOV = 68;
const TITLE_FOV = 46;
const LOOK_SENSITIVITY = 0.0022;
const SPAWN_YAW = -Math.PI * 0.25;

// Scratch objects reused every frame to eliminate GC churn.
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _camPosTarget = new THREE.Vector3();
const _camUpTarget = new THREE.Vector3();
const _hitNormal = new THREE.Vector3(0, 1, 0);
const _upAxis = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _centerNdc = new THREE.Vector2(0, 0);
const _projVec = new THREE.Vector3();
const _quatA = new THREE.Quaternion();

interface ParticleState {
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

function createSoftMistTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(210,245,255,0.85)');
  grad.addColorStop(1, 'rgba(180,235,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyBackdropTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#7cb9e8');
  grad.addColorStop(0.55, '#cce6f8');
  grad.addColorStop(1, '#eaf3ea');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PixelWashEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private fog!: THREE.FogExp2;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fillLight!: THREE.DirectionalLight;
  private skyTex!: THREE.CanvasTexture;
  private pmremTex: THREE.Texture | null = null;
  private isSoftwareGl = false;

  private arena!: WashableArena;
  private environmentRig!: EnvironmentRig;
  private wand!: FirstPersonWand;
  private washerUnit!: PressureWasherUnit;

  private hoseMesh!: THREE.Mesh;
  private hoseMat!: THREE.MeshStandardMaterial;
  private lastHoseUpdate = 0;

  private waterCone!: THREE.Mesh;
  private waterConeMat!: THREE.ShaderMaterial;

  private reticleGroup!: THREE.Group;
  private reticleRing!: THREE.Mesh;
  private reticleCore!: THREE.Mesh;
  private reticleMat!: THREE.MeshBasicMaterial;
  private reticleCoreMat!: THREE.MeshBasicMaterial;

  private particles!: THREE.Points;
  private particleGeo!: THREE.BufferGeometry;
  private particlePositions!: Float32Array;
  private particleStates: ParticleState[] = [];
  private particleCursor = 0;
  private mistTex!: THREE.CanvasTexture;

  private rawArtworkCanvas: HTMLCanvasElement;
  private originalTexture!: THREE.CanvasTexture;
  private revealTexture!: THREE.CanvasTexture;
  private audio = new ProceduralAudio();

  private mode: GameMode = 'title';
  private stageId: StagePresetId = 'astronaut';
  private isCustomImage = false;
  private customImageName = 'Custom Image';
  private filterMode: FilterMode = 'mosaic';
  private revealPreviewStyle: RevealPreviewStyle = 'original';
  private nozzle: NozzleId = 'wide40';

  // First-person player kinematics
  private playerPos = new THREE.Vector3(-8.8, 0, 9.2);
  private playerVy = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private smoothEyeY = EYE_HEIGHT;
  private yaw = SPAWN_YAW;
  private pitch = -0.14;
  private walkPhase = 0;
  private walkBobAmt = 0;
  private swayX = 0;
  private swayY = 0;
  private landDip = 0;
  private swapDip = 0;
  private cameraShake = 0;

  // Input & pointer lock state
  private keys = new Set<string>();
  private pointerLocked = false;
  private pointerLockFailed = false;
  private isPointerDown = false;
  private lastDragX = 0;
  private lastDragY = 0;

  private raycaster = new THREE.Raycaster();
  private hasHit = false;
  private hitObject: THREE.Object3D | null = null;
  private hitPoint = new THREE.Vector3(0, 0, 0);
  private hitNormal = new THREE.Vector3(0, 1, 0);
  private targetInRange = false;
  private targetIsDirty = false;
  private targetIsStain = false;

  // Fixed-rate 30 Hz washing accumulator & stain hint state
  private washAccum = 0;
  private stainHintShown = false;
  private stainHintExpiresAt = 0;

  // In-page shuffle confirmation dialog state
  private confirmShuffleOpen = false;
  private shuffleReturnMode: GameMode = 'playing';

  // Solved stage persistence (shows artwork name only after solving)
  private solvedStages = loadSolvedStages();

  private score = 0;
  private scoreAccum = 0;
  private elapsedSec = 0;
  private popupSeq = 1;
  private popups: Array<SparklePopup & { expiresAt: number }> = [];

  private revealTimer = 0;
  private revealCenter = new THREE.Vector2(0, 0);
  private revealInspect3D = false;
  private isPreviewReveal = false;
  private previewSavedPos = new THREE.Vector3();
  private previewSavedYaw = SPAWN_YAW;
  private previewSavedPitch = -0.14;
  private previewSavedSmoothEyeY = EYE_HEIGHT;
  private previewSavedReturnMode: GameMode = 'playing';
  private revealStartCamPos = new THREE.Vector3();
  private revealStartTarget = new THREE.Vector3();
  private revealStartFov = FPS_FOV;
  private revealStartUp = new THREE.Vector3(0, 1, 0);
  private revealWasTriggeredAt = 0;

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private lastHudEmit = 0;
  private hudDirty = true;
  private webglError: string | null = null;
  private simTime = 0;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    const initialArt = renderPresetArtwork(this.stageId);
    this.rawArtworkCanvas = initialArt.originalCanvas;

    this.isSoftwareGl = this.detectSoftwareWebGl();
    const ok = this.initRenderer();
    if (!ok) {
      this.emitHud(true);
      return;
    }

    this.initScene();
    this.bindEvents();
    this.emitHud(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock.start();
    this.tick();
  }

  private detectSoftwareWebGl(): boolean {
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRenderer(): boolean {
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL is unavailable on this browser or device.';
      return false;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight,
    );

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);
    return true;
  }

  private createCrispTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  private initScene(): void {
    this.scene = new THREE.Scene();
    this.skyTex = createSkyBackdropTexture();
    this.scene.background = this.skyTex;
    this.fog = new THREE.FogExp2(0xd8ebf7, 0.0095);
    this.scene.fog = this.fog;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(TITLE_FOV, w / Math.max(1, h), 0.08, 600);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(17.5, 16.5, 19.5);
    this.camera.lookAt(0, 0.8, 0);
    this.scene.add(this.camera);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.pmremTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    this.scene.environment = this.pmremTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xcbe8ff, 0x7c8a6c, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4dd, 2.0);
    this.keyLight.position.set(16, 26, 14);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 85;
    this.keyLight.shadow.camera.left = -18;
    this.keyLight.shadow.camera.right = 18;
    this.keyLight.shadow.camera.top = 18;
    this.keyLight.shadow.camera.bottom = -18;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0x9bd0ff, 0.55);
    this.fillLight.position.set(-16, 12, -14);
    this.scene.add(this.fillLight);

    this.originalTexture = this.createCrispTexture(this.rawArtworkCanvas);
    this.revealTexture = this.createCrispTexture(
      stylizeImageCanvas(this.rawArtworkCanvas, this.filterMode),
    );

    this.environmentRig = createEnvironmentSurroundings(DEFAULT_ARENA_WIDTH, DEFAULT_ARENA_DEPTH);
    this.scene.add(this.environmentRig.group);

    this.arena = createWashableArena(this.revealTexture, this.originalTexture);
    this.scene.add(this.arena.group);

    this.washerUnit = createPressureWasherUnit();
    this.scene.add(this.washerUnit.group);
    this.positionCornerProps();
    this.seedStarterSplash();

    this.wand = createFirstPersonWand();
    this.wand.setNozzle(this.nozzle);
    this.wand.group.visible = false;
    this.camera.add(this.wand.group);

    this.hoseMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.78,
      metalness: 0.14,
    });
    const initCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-10.4, 0.5, 10.2),
      new THREE.Vector3(-9.6, 0.08, 9.8),
      new THREE.Vector3(-8.8, 1.0, 9.2),
    ]);
    this.hoseMesh = new THREE.Mesh(
      new THREE.TubeGeometry(initCurve, 26, 0.046, 8, false),
      this.hoseMat,
    );
    this.hoseMesh.castShadow = true;
    this.scene.add(this.hoseMesh);

    const coneGeo = new THREE.ConeGeometry(1, 1, 20, 1, true);
    coneGeo.translate(0, -0.5, 0);
    coneGeo.rotateX(Math.PI / 2);
    coneGeo.rotateY(Math.PI);

    this.waterConeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x9ee7ff) },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float streak = 0.55 + 0.45 * sin(vUv.x * 46.0 + uTime * 14.0);
          float pulse = 0.72 + 0.28 * sin(vUv.y * 22.0 + uTime * 28.0);
          float endFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
          float alpha = endFade * streak * pulse * uOpacity;
          vec3 col = mix(uColor, vec3(0.95, 0.99, 1.0), vUv.y);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.waterCone = new THREE.Mesh(coneGeo, this.waterConeMat);
    this.waterCone.visible = false;
    this.scene.add(this.waterCone);

    this.reticleGroup = new THREE.Group();
    this.reticleMat = new THREE.MeshBasicMaterial({
      color: NOZZLES[this.nozzle].ringColor,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.reticleCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.reticleRing = new THREE.Mesh(new THREE.RingGeometry(0.88, 1.0, 36), this.reticleMat);
    this.reticleCore = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), this.reticleCoreMat);
    this.reticleGroup.add(this.reticleRing, this.reticleCore);
    this.reticleGroup.visible = false;
    this.scene.add(this.reticleGroup);

    this.mistTex = createSoftMistTexture();
    this.particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particlePositions[i * 3 + 1] = -999;
      this.particleStates.push({ active: false, life: 0, maxLife: 0.4, vx: 0, vy: 0, vz: 0 });
    }
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xe6f9ff,
      map: this.mistTex,
      size: 0.56,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particles = new THREE.Points(this.particleGeo, pMat);
    this.particles.frustumCulled = false;
    this.scene.add(this.particles);

    this.resetPlayerToSpawn();
    this.updateHoseGeometry(true);
  }

  private getSpawnPos(): THREE.Vector3 {
    return new THREE.Vector3(-this.arena.halfW + 3.2, 0, this.arena.halfD - 2.8);
  }

  private positionCornerProps(): void {
    this.washerUnit.group.position.set(
      -this.arena.halfW + 1.35,
      0,
      this.arena.halfD - 1.45,
    );
    this.washerUnit.group.rotation.y = Math.PI * 0.24;

    // Fit directional shadow frustum tightly around dynamic arena bounds
    const maxHalf = Math.max(this.arena.halfW, this.arena.halfD) + 6;
    this.keyLight.shadow.camera.left = -maxHalf;
    this.keyLight.shadow.camera.right = maxHalf;
    this.keyLight.shadow.camera.top = maxHalf;
    this.keyLight.shadow.camera.bottom = -maxHalf;
    this.keyLight.shadow.camera.updateProjectionMatrix();
  }

  private rebuildEnvironmentForArena(): void {
    this.scene.remove(this.environmentRig.group);
    this.environmentRig.dispose();
    this.environmentRig = createEnvironmentSurroundings(this.arena.arenaW, this.arena.arenaD);
    this.scene.add(this.environmentRig.group);
  }

  private seedStarterSplash(): void {
    const sx = -this.arena.halfW + 4.9;
    const sz = this.arena.halfD - 4.4;
    this.arena.paintWorldHit(sx, 0, sz, 56, 0.92, false);
    this.arena.paintWorldHit(sx + 0.9, 0, sz - 0.8, 42, 0.78, false);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('pointerup', this.handlePointerUp);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer?.domElement;
    this.pointerLocked = locked;
    if (locked) {
      this.pointerLockFailed = false;
      if (this.mode === 'paused') {
        this.mode = 'playing';
      }
    } else {
      this.isPointerDown = false;
      this.audio.setSprayState(false, this.nozzle);
      // Automatically open Pause Menu when player presses Esc to unlock FPS cursor
      if (this.mode === 'playing' && !this.confirmShuffleOpen) {
        this.pauseGame();
        return;
      }
    }
    this.hudDirty = true;
    this.emitHud(true);
  };

  private handlePointerLockError = (): void => {
    this.pointerLocked = false;
    this.pointerLockFailed = true;
    this.hudDirty = true;
    this.emitHud(true);
  };

  public requestPointerLock(): void {
    this.audio.unlock();
    const dom = this.renderer?.domElement;
    if (!dom || document.pointerLockElement === dom) return;
    try {
      const maybePromise = dom.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          this.pointerLockFailed = true;
          this.hudDirty = true;
          this.emitHud(true);
        });
      }
    } catch {
      this.pointerLockFailed = true;
      this.hudDirty = true;
      this.emitHud(true);
    }
  }

  private exitPointerLock(): void {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore if unavailable.
      }
    }
    this.pointerLocked = false;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (this.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      this.startGame();
      return;
    }

    if (this.confirmShuffleOpen) {
      if (e.code === 'Escape' && !e.repeat) {
        this.cancelShuffleConfirm();
      }
      return;
    }

    if (this.mode === 'playing') {
      if (e.code === 'Space' && !e.repeat) {
        this.jumpBufferTimer = 0.14;
      }
      if (e.code === 'Digit1') this.setNozzle('fan15');
      if (e.code === 'Digit2') this.setNozzle('wide40');
      if (e.code === 'Digit3') this.setNozzle('soap');
      if (e.code === 'KeyR' && !e.repeat) this.requestShuffleConfirm();
      if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
        this.pauseGame();
      }
    } else if (this.mode === 'paused') {
      if (e.code === 'KeyR' && !e.repeat) {
        this.requestShuffleConfirm();
      } else if ((e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Enter') && !e.repeat) {
        this.resumeGame();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.isPointerDown = false;
    this.audio.setSprayState(false, this.nozzle);
  };

  private applyLookDelta(dx: number, dy: number): void {
    this.yaw -= dx * LOOK_SENSITIVITY;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - dy * LOOK_SENSITIVITY,
      -Math.PI * 0.45,
      Math.PI * 0.45,
    );
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00055, -0.045, 0.045);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00045, -0.032, 0.032);
  }

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.mode !== 'playing') return;

    if (this.pointerLocked) {
      this.applyLookDelta(e.movementX, e.movementY);
    } else if (this.pointerLockFailed && this.isPointerDown) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.applyLookDelta(dx * 1.15, dy * 1.15);
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.audio.unlock();
    if (this.mode !== 'playing') return;

    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;

    if (this.pointerLocked || this.pointerLockFailed) {
      this.isPointerDown = true;
      this.cameraShake = Math.max(this.cameraShake, 0.018);
    } else {
      this.requestPointerLock();
    }
  };

  private handlePointerUp = (): void => {
    this.isPointerDown = false;
    this.audio.setSprayState(false, this.nozzle);
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.mode !== 'playing') return;
    const order: NozzleId[] = ['fan15', 'wide40', 'soap'];
    const idx = order.indexOf(this.nozzle);
    const dir = e.deltaY > 0 ? 1 : -1;
    const next = order[(idx + dir + order.length) % order.length];
    this.setNozzle(next);
  };

  private handleContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglError = 'WebGL context lost. Attempting to restore…';
    this.emitHud(true);
  };

  private handleContextRestored = (): void => {
    this.webglError = null;
    this.emitHud(true);
  };

  // --- Public Controls ---

  public pauseGame(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.keys.clear();
    this.isPointerDown = false;
    this.washAccum = 0;
    this.audio.setSprayState(false, this.nozzle);
    this.waterCone.visible = false;
    this.reticleGroup.visible = false;
    this.exitPointerLock();
    this.hudDirty = true;
    this.emitHud(true);
  }

  public resumeGame(): void {
    if (this.mode !== 'paused' || this.confirmShuffleOpen) return;
    this.audio.unlock();
    this.mode = 'playing';
    this.keys.clear();
    this.isPointerDown = false;
    this.washAccum = 0;
    this.requestPointerLock();
    this.hudDirty = true;
    this.emitHud(true);
  }

  public requestShuffleConfirm(): void {
    if (this.mode === 'playing' || this.mode === 'paused') {
      this.shuffleReturnMode = this.mode;
      this.confirmShuffleOpen = true;
      this.keys.clear();
      this.isPointerDown = false;
      this.washAccum = 0;
      this.audio.setSprayState(false, this.nozzle);
      this.waterCone.visible = false;
      this.reticleGroup.visible = false;
      this.exitPointerLock();
      this.hudDirty = true;
      this.emitHud(true);
      return;
    }
    this.shuffleMap();
  }

  public cancelShuffleConfirm(): void {
    if (!this.confirmShuffleOpen) return;
    this.confirmShuffleOpen = false;
    this.keys.clear();
    this.isPointerDown = false;
    if (this.shuffleReturnMode === 'playing') {
      this.mode = 'playing';
      this.requestPointerLock();
    }
    this.hudDirty = true;
    this.emitHud(true);
  }

  public confirmShuffle(): void {
    if (!this.confirmShuffleOpen) return;
    this.confirmShuffleOpen = false;
    this.shuffleMap();
    if (this.mode === 'paused' || this.mode === 'playing') {
      this.mode = 'playing';
      this.wand.group.visible = true;
      this.requestPointerLock();
    }
    this.hudDirty = true;
    this.emitHud(true);
  }

  public returnToMenu(): void {
    this.audio.unlock();
    this.keys.clear();
    this.isPointerDown = false;
    this.confirmShuffleOpen = false;
    this.isPreviewReveal = false;
    this.washAccum = 0;
    this.audio.setSprayState(false, this.nozzle);
    this.exitPointerLock();
    this.mode = 'title';
    this.wand.group.visible = false;
    this.reticleGroup.visible = false;
    this.waterCone.visible = false;
    this.arena.resetGrime();
    this.resetRunMetrics();
    this.resetPlayerToSpawn();
    this.seedStarterSplash();
    this.updateHoseGeometry(true);
    this.hudDirty = true;
    this.emitHud(true);
  }

  public startGame(): void {
    this.audio.unlock();
    this.mode = 'playing';
    this.revealInspect3D = false;
    this.revealPreviewStyle = 'original';
    this.arena.uniforms.uOriginalBlend.value = 0;
    this.resetPlayerToSpawn();
    this.camera.fov = FPS_FOV;
    this.camera.up.set(0, 1, 0);
    this.camera.updateProjectionMatrix();
    this.wand.group.visible = true;
    this.hoseMesh.visible = true;
    this.washerUnit.group.visible = true;
    this.updateHoseGeometry(true);
    this.requestPointerLock();
    this.hudDirty = true;
    this.emitHud(true);
  }

  public setNozzle(nozzle: NozzleId): void {
    this.audio.unlock();
    if (this.nozzle === nozzle) return;
    this.nozzle = nozzle;
    this.wand?.setNozzle(nozzle);
    this.swapDip = 0.09;
    if (this.reticleMat) {
      this.reticleMat.color.setHex(NOZZLES[nozzle].ringColor);
    }
    this.audio.playNozzleClick();
    this.hudDirty = true;
    this.emitHud(true);
  }

  public setFilterMode(mode: FilterMode): void {
    this.audio.unlock();
    if (this.filterMode !== mode) {
      this.filterMode = mode;
      this.rebuildStylizedTexture();
    }
    if (this.mode === 'revealed') {
      this.revealPreviewStyle = mode;
    }
    this.audio.playNozzleClick();
    this.hudDirty = true;
    this.emitHud(true);
  }

  public setRevealPreviewStyle(style: RevealPreviewStyle): void {
    this.audio.unlock();
    this.revealPreviewStyle = style;
    if (style !== 'original' && this.filterMode !== style) {
      this.filterMode = style;
      this.rebuildStylizedTexture();
    }
    this.audio.playNozzleClick();
    this.hudDirty = true;
    this.emitHud(true);
  }

  public shuffleMap(): void {
    this.audio.unlock();
    this.arena.rebuildLayout();
    this.resetRunMetrics();
    this.resetPlayerToSpawn();
    this.seedStarterSplash();
    if (this.mode === 'revealed' || this.mode === 'revealing') {
      this.mode = 'playing';
      this.wand.group.visible = true;
      this.camera.fov = FPS_FOV;
      this.camera.up.set(0, 1, 0);
      this.camera.updateProjectionMatrix();
      this.fog.density = 0.0095;
      this.hemiLight.intensity = 0.85;
      this.keyLight.intensity = 2.0;
    }
    this.updateHoseGeometry(true);
    this.audio.playNozzleClick();
    this.hudDirty = true;
    this.emitHud(true);
  }

  private applyArtworkAndResize(prepared: PreparedArtwork, startPlaying: boolean): void {
    this.rawArtworkCanvas = prepared.originalCanvas;

    const prevOrig = this.originalTexture;
    this.originalTexture = this.createCrispTexture(this.rawArtworkCanvas);
    this.arena.setOriginalTexture(this.originalTexture);
    prevOrig?.dispose();

    this.rebuildStylizedTexture();

    const sizeChanged =
      Math.abs(this.arena.arenaW - prepared.arenaW) > 0.05 ||
      Math.abs(this.arena.arenaD - prepared.arenaD) > 0.05;

    this.arena.setDimensions(prepared.arenaW, prepared.arenaD);
    if (sizeChanged) {
      this.rebuildEnvironmentForArena();
    }
    this.positionCornerProps();
    this.resetRunMetrics();
    this.resetPlayerToSpawn();
    this.seedStarterSplash();
    this.updateHoseGeometry(true);

    if (startPlaying) {
      this.startGame();
    } else {
      this.hudDirty = true;
      this.emitHud(true);
    }
  }

  public selectPresetStage(stageId: StagePresetId, shuffleNewMap = true): void {
    this.audio.unlock();
    this.stageId = stageId;
    this.isCustomImage = false;
    const prepared = prepareOrPreset(stageId);
    if (shuffleNewMap) {
      this.applyArtworkAndResize(prepared, false);
    } else {
      this.rawArtworkCanvas = prepared.originalCanvas;
      const prevOrig = this.originalTexture;
      this.originalTexture = this.createCrispTexture(this.rawArtworkCanvas);
      this.arena.setOriginalTexture(this.originalTexture);
      prevOrig?.dispose();
      this.rebuildStylizedTexture();
      this.arena.resetGrime();
      this.resetRunMetrics();
      this.resetPlayerToSpawn();
      this.seedStarterSplash();
      this.updateHoseGeometry(true);
      this.hudDirty = true;
      this.emitHud(true);
    }
  }

  public nextStage(): void {
    const idx = STAGE_PRESETS.findIndex((s) => s.id === this.stageId);
    const next = STAGE_PRESETS[(idx + 1) % STAGE_PRESETS.length];
    this.selectPresetStage(next.id, true);
    this.startGame();
  }

  public loadCustomImageFile(file: File): void {
    this.audio.unlock();
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const gpuMax = this.renderer.capabilities.maxTextureSize || 2048;
        const prepared = prepareUploadedArtwork(img, gpuMax);
        this.isCustomImage = true;
        this.customImageName = file.name.replace(/\.[^.]+$/, '').slice(0, 28) || 'Custom Artwork';
        this.applyArtworkAndResize(prepared, true);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  public replayStage(): void {
    this.audio.unlock();
    this.arena.rebuildLayout();
    this.resetRunMetrics();
    this.resetPlayerToSpawn();
    this.seedStarterSplash();
    this.startGame();
  }

  public previewReveal(): void {
    if (this.mode === 'revealing' || this.mode === 'revealed') return;
    this.audio.unlock();
    this.isPointerDown = false;
    this.washAccum = 0;
    this.confirmShuffleOpen = false;
    this.previewSavedReturnMode = this.mode === 'paused' ? 'playing' : this.mode;
    this.previewSavedPos.copy(this.playerPos);
    this.previewSavedYaw = this.yaw;
    this.previewSavedPitch = this.pitch;
    this.previewSavedSmoothEyeY = this.smoothEyeY;

    this.exitPointerLock();
    this.audio.setSprayState(false, this.nozzle);
    this.audio.playNozzleClick();

    this.isPreviewReveal = true;
    this.mode = 'revealing';
    this.revealInspect3D = false;
    this.revealPreviewStyle = 'original';
    this.revealTimer = 0;
    this.revealWasTriggeredAt = this.simTime;
    this.revealCenter.set(this.playerPos.x, this.playerPos.z);

    this.revealStartCamPos.copy(this.camera.position);
    this.revealStartFov = this.camera.fov;
    this.revealStartUp.copy(this.camera.up);
    this.camera.getWorldDirection(_vecA);
    this.revealStartTarget.copy(this.camera.position).addScaledVector(_vecA, 14);
    this.revealStartTarget.y = Math.max(0, this.revealStartTarget.y);

    this.wand.group.visible = false;
    this.reticleGroup.visible = false;
    this.waterCone.visible = false;
    this.hudDirty = true;
    this.emitHud(true);
  }

  public exitPreviewReveal(): void {
    if (!this.isPreviewReveal) return;
    this.audio.unlock();
    this.isPreviewReveal = false;
    this.revealInspect3D = false;
    this.revealPreviewStyle = 'original';
    this.revealTimer = 0;
    this.washAccum = 0;

    // Restore shader uniforms without touching maskCanvas / coverage / elapsedSec / score
    this.arena.uniforms.uPreviewReveal.value = 0;
    this.arena.uniforms.uWaveActive.value = 0;
    this.arena.uniforms.uWaveRadius.value = 0;
    this.arena.uniforms.uRevealBoost.value = 0;
    this.arena.uniforms.uOriginalBlend.value = 0;

    this.fog.density = 0.0095;
    this.hemiLight.intensity = 0.85;
    this.keyLight.intensity = 2.0;
    this.washerUnit.group.visible = true;
    this.hoseMesh.visible = true;

    this.playerPos.copy(this.previewSavedPos);
    this.yaw = this.previewSavedYaw;
    this.pitch = this.previewSavedPitch;
    this.smoothEyeY = this.previewSavedSmoothEyeY;
    this.camera.fov = FPS_FOV;
    this.camera.up.set(0, 1, 0);
    this.camera.updateProjectionMatrix();

    this.mode = this.previewSavedReturnMode === 'title' ? 'title' : 'playing';
    this.wand.group.visible = this.mode === 'playing';
    this.keys.clear();
    this.isPointerDown = false;
    this.updateHoseGeometry(true);
    if (this.mode === 'playing') {
      this.requestPointerLock();
    }
    this.hudDirty = true;
    this.emitHud(true);
  }

  public triggerReveal(): void {
    if (this.mode === 'revealing' || this.mode === 'revealed') return;
    this.audio.unlock();
    this.isPointerDown = false;
    this.washAccum = 0;
    this.confirmShuffleOpen = false;
    this.exitPointerLock();
    this.audio.setSprayState(false, this.nozzle);
    this.audio.playRevealFanfare();

    // Mark preset stage as solved so its artwork name is revealed on level buttons
    if (!this.isCustomImage && !this.solvedStages.has(this.stageId)) {
      this.solvedStages.add(this.stageId);
      saveSolvedStages(this.solvedStages);
    }

    this.isPreviewReveal = false;
    this.mode = 'revealing';
    this.revealInspect3D = false;
    this.revealPreviewStyle = 'original';
    this.revealTimer = 0;
    this.revealWasTriggeredAt = this.simTime;
    this.revealCenter.set(this.playerPos.x, this.playerPos.z);

    this.revealStartCamPos.copy(this.camera.position);
    this.revealStartFov = this.camera.fov;
    this.revealStartUp.copy(this.camera.up);
    this.camera.getWorldDirection(_vecA);
    this.revealStartTarget.copy(this.camera.position).addScaledVector(_vecA, 14);
    this.revealStartTarget.y = Math.max(0, this.revealStartTarget.y);

    this.wand.group.visible = false;
    this.reticleGroup.visible = false;
    this.waterCone.visible = false;
    this.hudDirty = true;
    this.emitHud(true);
  }

  public toggleInspect3D(): void {
    if (this.mode !== 'revealed') return;
    this.revealInspect3D = !this.revealInspect3D;
    this.hudDirty = true;
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.hudDirty = true;
    this.emitHud(true);
  }

  private resetPlayerToSpawn(): void {
    this.playerPos.copy(this.getSpawnPos());
    this.playerVy = 0;
    this.grounded = true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.smoothEyeY = EYE_HEIGHT;
    this.yaw = SPAWN_YAW;
    this.pitch = -0.14;
    this.walkPhase = 0;
    this.walkBobAmt = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.landDip = 0;
    this.swapDip = 0;
    this.isPointerDown = false;
  }

  private resetRunMetrics(): void {
    this.score = 0;
    this.scoreAccum = 0;
    this.elapsedSec = 0;
    this.washAccum = 0;
    this.popups = [];
    this.revealInspect3D = false;
    this.isPreviewReveal = false;
    this.revealPreviewStyle = 'original';
    this.revealTimer = 0;
    this.fog.density = 0.0095;
    this.hemiLight.intensity = 0.85;
    this.keyLight.intensity = 2.0;
    this.arena.uniforms.uRevealBoost.value = 0;
    this.arena.uniforms.uOriginalBlend.value = 0;
    this.arena.uniforms.uWaveActive.value = 0;
    this.arena.uniforms.uPreviewReveal.value = 0;
    this.washerUnit.group.visible = true;
    this.hoseMesh.visible = true;
  }

  private rebuildStylizedTexture(): void {
    const processed = stylizeImageCanvas(this.rawArtworkCanvas, this.filterMode);
    const prevTex = this.revealTexture;
    this.revealTexture = this.createCrispTexture(processed);
    this.arena.setRevealTexture(this.revealTexture);
    prevTex?.dispose();
  }

  // --- Render & Simulation Loop ---

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state =
        sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync && gl.deleteSync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.simTime += dt;
    this.arena.uniforms.uTime.value = this.simTime;

    if (this.mode === 'playing' && !this.confirmShuffleOpen) {
      this.elapsedSec += dt;
      this.updateFirstPersonPlayer(dt);
      this.updateFirstPersonCameraAndWand(dt);
      this.updateAimAndSpray(dt);
    } else if (this.mode === 'paused' || this.confirmShuffleOpen) {
      // Freeze player movement, timer, and spray while holding current camera frame
      this.audio.setSprayState(false, this.nozzle);
      this.waterCone.visible = false;
      this.reticleGroup.visible = false;
      this.washAccum = 0;
    } else if (this.mode === 'title') {
      this.updateTitleCamera();
      this.wand.group.visible = false;
      this.reticleGroup.visible = false;
      this.waterCone.visible = false;
    } else if (this.mode === 'revealing' || this.mode === 'revealed') {
      this.updateRevealSequence(dt);
    }

    this.updateHoseGeometry(false);
    this.updateParticles(dt);

    const nowMs = performance.now();
    if (this.popups.length > 0) {
      const before = this.popups.length;
      this.popups = this.popups.filter((p) => p.expiresAt > nowMs);
      if (this.popups.length !== before) {
        this.hudDirty = true;
      }
    }
    if (this.stainHintExpiresAt > 0 && nowMs >= this.stainHintExpiresAt) {
      this.stainHintExpiresAt = 0;
      this.hudDirty = true;
    }

    this.renderer.render(this.scene, this.camera);

    if (this.hudDirty || nowMs - this.lastHudEmit > 90) {
      this.emitHud(false);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateTitleCamera(): void {
    const angle = 0.68 + Math.sin(this.simTime * 0.22) * 0.28;
    const dist = Math.max(this.arena.arenaW, this.arena.arenaD) * 1.12;
    this.camera.position.set(
      Math.sin(angle) * dist,
      16.2 + Math.sin(this.simTime * 0.35) * 0.7,
      Math.cos(angle) * dist,
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0.85, 0);
    if (Math.abs(this.camera.fov - TITLE_FOV) > 0.05) {
      this.camera.fov = TITLE_FOV;
      this.camera.updateProjectionMatrix();
    }
  }

  private getSupportHeightAt(x: number, z: number, currentY: number): number {
    let supportY = 0;
    for (const c of this.arena.colliders) {
      if (
        x + PLAYER_RADIUS * 0.88 > c.minX &&
        x - PLAYER_RADIUS * 0.88 < c.maxX &&
        z + PLAYER_RADIUS * 0.88 > c.minZ &&
        z - PLAYER_RADIUS * 0.88 < c.maxZ
      ) {
        if (c.height <= currentY + MAX_STEP_HEIGHT && c.height > supportY) {
          supportY = c.height;
        }
      }
    }
    return supportY;
  }

  private blocksHorizontalAt(x: number, z: number, currentY: number): boolean {
    const dxw = x - this.washerUnit.group.position.x;
    const dzw = z - this.washerUnit.group.position.z;
    if (currentY < 1.35 && dxw * dxw + dzw * dzw < 1.15 * 1.15) return true;

    for (const c of this.arena.colliders) {
      if (
        x + PLAYER_RADIUS > c.minX &&
        x - PLAYER_RADIUS < c.maxX &&
        z + PLAYER_RADIUS > c.minZ &&
        z - PLAYER_RADIUS < c.maxZ
      ) {
        if (c.height > currentY + MAX_STEP_HEIGHT) {
          return true;
        }
      }
    }
    return false;
  }

  private updateFirstPersonPlayer(dt: number): void {
    let moveRight = 0;
    let moveFwd = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;

    const moving = moveRight !== 0 || moveFwd !== 0;

    if (moving) {
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      const moveX = fwdX * moveFwd + rightX * moveRight;
      const moveZ = fwdZ * moveFwd + rightZ * moveRight;
      const len = Math.hypot(moveX, moveZ) || 1;
      const stepX = (moveX / len) * PLAYER_SPEED * dt;
      const stepZ = (moveZ / len) * PLAYER_SPEED * dt;

      const tryX = THREE.MathUtils.clamp(
        this.playerPos.x + stepX,
        -this.arena.halfW + 0.55,
        this.arena.halfW - 0.55,
      );
      if (!this.blocksHorizontalAt(tryX, this.playerPos.z, this.playerPos.y)) {
        this.playerPos.x = tryX;
      }
      const tryZ = THREE.MathUtils.clamp(
        this.playerPos.z + stepZ,
        -this.arena.halfD + 0.55,
        this.arena.halfD - 0.55,
      );
      if (!this.blocksHorizontalAt(this.playerPos.x, tryZ, this.playerPos.y)) {
        this.playerPos.z = tryZ;
      }

      if (this.grounded) {
        this.walkPhase += dt * 10.5;
        this.walkBobAmt = THREE.MathUtils.damp(this.walkBobAmt, 1.0, 12, dt);
      } else {
        this.walkBobAmt = THREE.MathUtils.damp(this.walkBobAmt, 0.15, 8, dt);
      }
    } else {
      this.walkBobAmt = THREE.MathUtils.damp(this.walkBobAmt, 0.0, 10, dt);
    }

    if (this.grounded) {
      this.coyoteTimer = 0.11;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.playerVy = JUMP_VELOCITY;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.landDip = -0.04;
    }

    const wasGrounded = this.grounded;
    const prevVy = this.playerVy;
    this.playerVy += GRAVITY * dt;
    this.playerPos.y += this.playerVy * dt;

    const supportY = this.getSupportHeightAt(this.playerPos.x, this.playerPos.z, this.playerPos.y);
    if (this.playerPos.y <= supportY) {
      if (!wasGrounded && prevVy < -4.2) {
        this.landDip = Math.min(0.11, Math.abs(prevVy) * 0.0085);
      }
      this.playerPos.y = supportY;
      this.playerVy = 0;
      this.grounded = true;
    } else if (wasGrounded && this.playerPos.y - supportY <= MAX_STEP_HEIGHT && this.playerVy <= 0) {
      this.playerPos.y = supportY;
      this.playerVy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    this.smoothEyeY = THREE.MathUtils.damp(this.smoothEyeY, this.playerPos.y + EYE_HEIGHT, 16, dt);
  }

  private updateFirstPersonCameraAndWand(dt: number): void {
    const bobY = Math.abs(Math.sin(this.walkPhase)) * 0.045 * this.walkBobAmt;
    const bobX = Math.cos(this.walkPhase * 0.5) * 0.025 * this.walkBobAmt;

    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0.0005) {
      shakeX = (Math.random() - 0.5) * this.cameraShake * 2;
      shakeY = (Math.random() - 0.5) * this.cameraShake * 2;
      this.cameraShake *= Math.exp(-16 * dt);
    } else {
      this.cameraShake = 0;
    }

    this.camera.position.set(
      this.playerPos.x + shakeX,
      this.smoothEyeY + bobY + shakeY,
      this.playerPos.z,
    );
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.up.set(0, 1, 0);

    if (Math.abs(this.camera.fov - FPS_FOV) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, FPS_FOV, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 10, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 10, dt);
    this.landDip = THREE.MathUtils.damp(this.landDip, 0, 11, dt);
    this.swapDip = THREE.MathUtils.damp(this.swapDip, 0, 12, dt);

    const idleBreath = Math.sin(this.simTime * 2.1) * 0.004;
    const spraying = this.isPointerDown && (this.pointerLocked || this.pointerLockFailed);
    const recoilZ = spraying ? 0.022 + Math.sin(this.simTime * 52) * 0.006 : 0;
    const recoilY = spraying ? Math.cos(this.simTime * 44) * 0.003 : 0;

    this.wand.group.visible = true;
    this.wand.swayPivot.position.set(
      this.swayX + bobX * 0.55,
      this.swayY - bobY * 0.55 - this.landDip - this.swapDip + idleBreath + recoilY,
      recoilZ,
    );
    this.wand.swayPivot.rotation.set(
      0.05 - this.swapDip * 1.4 - this.landDip * 0.8 + (spraying ? 0.02 : 0),
      0.14 + this.swayX * 1.1,
      -0.02 - this.swayX * 0.8,
    );
  }

  private updateAimAndSpray(dt: number): void {
    const nozzleCfg = NOZZLES[this.nozzle];

    this.raycaster.setFromCamera(_centerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.arena.washMeshes, false);

    if (hits.length > 0) {
      const hit = hits[0];
      this.hasHit = true;
      this.hitObject = hit.object;
      this.hitPoint.copy(hit.point);
      if (hit.face) {
        this.hitNormal
          .copy(hit.face.normal)
          .transformDirection(hit.object.matrixWorld)
          .normalize();
      } else {
        this.hitNormal.copy(_upAxis);
      }
      const distFromEye = this.camera.position.distanceTo(this.hitPoint);
      this.targetInRange = distFromEye <= nozzleCfg.range + 0.6;
      const surfaceRef = { mesh: this.hitObject, normal: this.hitNormal };
      this.targetIsDirty =
        this.targetInRange &&
        this.arena.isDirtyAt(this.hitPoint.x, this.hitPoint.y, this.hitPoint.z, surfaceRef);
      this.targetIsStain =
        this.targetInRange &&
        this.arena.isStainAt(this.hitPoint.x, this.hitPoint.y, this.hitPoint.z, surfaceRef);
    } else {
      this.hasHit = false;
      this.hitObject = null;
      this.targetInRange = false;
      this.targetIsDirty = false;
      this.targetIsStain = false;
    }

    const canSpray = this.isPointerDown && (this.pointerLocked || this.pointerLockFailed);
    this.audio.setSprayState(canSpray, this.nozzle);

    this.camera.updateMatrixWorld(true);
    this.wand.muzzlePoint.getWorldPosition(_vecA);

    if (this.hasHit && this.targetInRange) {
      this.reticleGroup.visible = true;
      this.reticleGroup.position.copy(this.hitPoint).addScaledVector(this.hitNormal, 0.032);
      _quatA.setFromUnitVectors(_zAxis, _hitNormal.copy(this.hitNormal));
      this.reticleGroup.quaternion.copy(_quatA);
      const rScale =
        nozzleCfg.sprayWorldRadius *
        (canSpray ? 1.05 + Math.sin(this.simTime * 28) * 0.04 : 0.94);
      this.reticleGroup.scale.set(rScale, rScale, 1);
      this.reticleMat.opacity = canSpray ? 0.9 : 0.62;
    } else {
      this.reticleGroup.visible = false;
    }

    if (canSpray) {
      if (this.hasHit && this.targetInRange) {
        _vecB.copy(this.hitPoint);
      } else {
        this.camera.getWorldDirection(_vecC);
        _vecB.copy(this.camera.position).addScaledVector(_vecC, nozzleCfg.range * 0.85);
      }

      const coneDist = Math.max(0.5, _vecA.distanceTo(_vecB));
      this.waterCone.visible = true;
      this.waterCone.position.copy(_vecA);
      this.waterCone.lookAt(_vecB);
      const radius = nozzleCfg.sprayWorldRadius * 0.68;
      this.waterCone.scale.set(radius, radius, coneDist);
      this.waterConeMat.uniforms.uTime.value = this.simTime;
      this.waterConeMat.uniforms.uColor.value
        .set(nozzleCfg.color)
        .lerp(new THREE.Color(0xdbf7ff), 0.72);
      this.waterConeMat.uniforms.uOpacity.value = this.nozzle === 'soap' ? 0.42 : 0.52;

      if (this.hasHit && this.targetInRange) {
        // Fixed 30 Hz washing tick accumulator for identical wash speed at 30 / 60 / 144 fps
        this.washAccum += dt;
        const tickStrength = nozzleCfg.washStrength * WASH_STRENGTH_FACTOR;
        const canRemoveStain = this.nozzle === 'fan15';

        while (this.washAccum >= WASH_TICK_DT) {
          this.washAccum -= WASH_TICK_DT;
          this.spawnSplashParticles(this.hitPoint, this.hitNormal, this.nozzle === 'soap' ? 5 : 4);

          const res = this.arena.paintWorldHit(
            this.hitPoint.x,
            this.hitPoint.y,
            this.hitPoint.z,
            nozzleCfg.sprayRadiusPx,
            tickStrength,
            canRemoveStain,
            { mesh: this.hitObject, normal: this.hitNormal },
          );

          if (res.hitBlockedStain && !canRemoveStain && !this.stainHintShown) {
            this.stainHintShown = true;
            this.stainHintExpiresAt = performance.now() + 4800;
            this.hudDirty = true;
          }

          if (res.gained > 0) {
            this.scoreAccum += res.gained;
            const threshold = this.nozzle === 'soap' ? 18 : 11;
            if (this.scoreAccum >= threshold) {
              const isBig = this.scoreAccum >= threshold * 1.9;
              const pts = isBig ? 25 : 10;
              this.score += pts;
              this.scoreAccum = 0;
              this.spawnSparklePopup(this.hitPoint, `+${pts}`, isBig ? '#facc15' : '#38bdf8');
              this.audio.playSparkle(isBig);
              this.hudDirty = true;
            }

            const prog = this.arena.getProgress();
            if (prog.cleanedPct >= REVEAL_THRESHOLD && this.mode === 'playing') {
              this.triggerReveal();
              this.washAccum = 0;
              break;
            }
          }
        }
      } else {
        this.washAccum = 0;
      }
    } else {
      this.waterCone.visible = false;
      this.washAccum = 0;
    }
  }

  private updateRevealSequence(dt: number): void {
    this.revealTimer += dt;

    const waveDuration = 1.15;
    const maxDiag = Math.hypot(this.arena.arenaW, this.arena.arenaD) + 12;
    if (this.isPreviewReveal) {
      // Preview mode sweeps visually using uniforms ONLY — never touches maskCanvas or coverage!
      if (this.revealTimer < waveDuration) {
        const wt = this.revealTimer / waveDuration;
        const eased = 1 - Math.pow(1 - wt, 2.2);
        this.arena.applyWaveReveal(eased * maxDiag, this.revealCenter.x, this.revealCenter.y);
        if (wt > 0.92) {
          this.arena.uniforms.uPreviewReveal.value = 1;
        }
      } else {
        this.arena.uniforms.uWaveActive.value = 0;
        this.arena.uniforms.uPreviewReveal.value = 1;
      }
    } else {
      if (this.revealTimer < waveDuration) {
        const wt = this.revealTimer / waveDuration;
        const eased = 1 - Math.pow(1 - wt, 2.2);
        this.arena.applyWaveReveal(eased * maxDiag, this.revealCenter.x, this.revealCenter.y);
        if (wt > 0.92) {
          this.arena.fillAllClean();
        }
      } else {
        this.arena.fillAllClean();
      }
    }

    // Smooth crossfade to full-resolution original during zoom, or let player toggle post-reveal
    const targetOriginalBlend = this.revealPreviewStyle === 'original' ? 1.0 : 0.0;

    if (this.revealInspect3D && this.mode === 'revealed') {
      const angle = 0.65 + (this.simTime - this.revealWasTriggeredAt) * 0.16;
      const dist = Math.max(this.arena.arenaW, this.arena.arenaD) * 1.08;
      _camPosTarget.set(Math.sin(angle) * dist, 15.8, Math.cos(angle) * dist);
      const k = 1 - Math.exp(-5.0 * dt);
      this.camera.position.lerp(_camPosTarget, k);
      this.camera.up.lerp(_upAxis, k);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, TITLE_FOV, 5.0, dt);
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(0, 0.8, 0);
      this.arena.uniforms.uRevealBoost.value = THREE.MathUtils.damp(
        this.arena.uniforms.uRevealBoost.value,
        0.15,
        5.0,
        dt,
      );
      this.arena.uniforms.uOriginalBlend.value = THREE.MathUtils.damp(
        this.arena.uniforms.uOriginalBlend.value,
        targetOriginalBlend,
        7.5,
        dt,
      );
      this.fog.density = THREE.MathUtils.damp(this.fog.density, 0.0095, 5.0, dt);
      this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, 0.9, 5.0, dt);
      this.keyLight.intensity = THREE.MathUtils.damp(this.keyLight.intensity, 1.9, 5.0, dt);
      this.washerUnit.group.visible = true;
      this.hoseMesh.visible = false;
      return;
    }

    const camT = THREE.MathUtils.clamp((this.revealTimer - 0.15) / 1.95, 0, 1);
    const ease = camT < 0.5 ? 4 * camT * camT * camT : 1 - Math.pow(-2 * camT + 2, 3) / 2;

    // Fit full rectangular arena (portrait OR landscape) comfortably between top & bottom HUD
    const aspect = Math.max(0.5, this.camera.aspect || 1);
    const targetFov = 8.0;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(targetFov / 2));
    const hForDepth = (this.arena.arenaD * 1.38) / (2 * tanHalf);
    const hForWidth = (this.arena.arenaW * 1.18) / (2 * tanHalf * aspect);
    const targetHeight = Math.max(hForDepth, hForWidth);

    if (this.camera.far < targetHeight + 120) {
      this.camera.far = targetHeight + 120;
    }

    _camPosTarget.set(0, targetHeight, 0.05);
    _camUpTarget.set(0, 0, -1);

    this.camera.position.lerpVectors(this.revealStartCamPos, _camPosTarget, ease);
    this.camera.up.lerpVectors(this.revealStartUp, _camUpTarget, ease).normalize();
    this.camera.fov = THREE.MathUtils.lerp(this.revealStartFov, targetFov, ease);
    this.camera.updateProjectionMatrix();

    _vecB.lerpVectors(this.revealStartTarget, _vecC.set(0, 0, 0), ease);
    this.camera.lookAt(_vecB);

    this.arena.uniforms.uRevealBoost.value = ease;
    if (this.mode === 'revealing') {
      // Smooth crossfade from stylized filter back to crisp original synced with overhead zoom
      const blendT = THREE.MathUtils.clamp((camT - 0.12) / 0.88, 0, 1);
      const blendEase = blendT * blendT * (3 - 2 * blendT);
      this.arena.uniforms.uOriginalBlend.value = blendEase * targetOriginalBlend;
    } else {
      this.arena.uniforms.uOriginalBlend.value = THREE.MathUtils.damp(
        this.arena.uniforms.uOriginalBlend.value,
        targetOriginalBlend,
        7.5,
        dt,
      );
    }

    this.fog.density = THREE.MathUtils.lerp(0.0095, 0.0, ease);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.85, 1.55, ease);
    this.keyLight.intensity = THREE.MathUtils.lerp(2.0, 0.95, ease);

    const hideProps = ease > 0.72;
    this.washerUnit.group.visible = !hideProps;
    this.hoseMesh.visible = !hideProps;

    if (camT >= 1 && this.mode === 'revealing') {
      this.mode = 'revealed';
      this.hudDirty = true;
      this.emitHud(true);
    }
  }

  private updateHoseGeometry(force: boolean): void {
    if (!this.hoseMesh.visible) return;
    if (!force && this.simTime - this.lastHoseUpdate < 0.05) return;
    this.lastHoseUpdate = this.simTime;

    this.washerUnit.group.updateMatrixWorld(true);
    this.washerUnit.outletAnchor.getWorldPosition(_vecA);

    if (this.mode === 'playing') {
      this.camera.updateMatrixWorld(true);
      this.wand.hoseAnchor.getWorldPosition(_vecB);
    } else {
      _vecB.set(-this.arena.halfW + 3.4, 0.08, this.arena.halfD - 2.9);
    }

    const mid1 = new THREE.Vector3().lerpVectors(_vecA, _vecB, 0.25);
    mid1.y = 0.08;
    const mid2 = new THREE.Vector3().lerpVectors(_vecA, _vecB, 0.56);
    mid2.y = 0.06;
    mid2.x += Math.sin(this.simTime * 0.7) * 0.04;
    const mid3 = new THREE.Vector3().lerpVectors(_vecA, _vecB, 0.85);
    mid3.y = Math.max(0.08, Math.min(mid3.y, _vecB.y - 0.35));

    const curve = new THREE.CatmullRomCurve3([_vecA.clone(), mid1, mid2, mid3, _vecB.clone()]);
    const oldGeo = this.hoseMesh.geometry;
    this.hoseMesh.geometry = new THREE.TubeGeometry(curve, 22, 0.046, 8, false);
    oldGeo.dispose();
  }

  private spawnSplashParticles(origin: THREE.Vector3, normal: THREE.Vector3, count: number): void {
    for (let i = 0; i < count; i++) {
      const idx = this.particleCursor % PARTICLE_COUNT;
      this.particleCursor++;
      const st = this.particleStates[idx];
      st.active = true;
      st.life = 0;
      st.maxLife = 0.24 + Math.random() * 0.24;

      const spread = this.nozzle === 'soap' ? 3.2 : 2.3;
      st.vx = normal.x * (1.8 + Math.random() * 2.1) + (Math.random() - 0.5) * spread;
      st.vy = normal.y * (1.8 + Math.random() * 2.4) + Math.random() * 1.5;
      st.vz = normal.z * (1.8 + Math.random() * 2.1) + (Math.random() - 0.5) * spread;

      this.particlePositions[idx * 3] = origin.x + (Math.random() - 0.5) * 0.35;
      this.particlePositions[idx * 3 + 1] = origin.y + 0.05;
      this.particlePositions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.35;
    }
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const st = this.particleStates[i];
      if (!st.active) continue;
      anyChanged = true;
      st.life += dt;
      if (st.life >= st.maxLife) {
        st.active = false;
        this.particlePositions[i * 3 + 1] = -999;
        continue;
      }
      st.vy -= 9.5 * dt;
      this.particlePositions[i * 3] += st.vx * dt;
      this.particlePositions[i * 3 + 1] += st.vy * dt;
      this.particlePositions[i * 3 + 2] += st.vz * dt;
    }
    if (anyChanged) {
      this.particleGeo.attributes.position.needsUpdate = true;
    }
  }

  private spawnSparklePopup(worldPos: THREE.Vector3, text: string, color: string): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _projVec.copy(worldPos);
    _projVec.y += 0.45;
    _projVec.project(this.camera);

    if (_projVec.z > 1) return;
    const x = THREE.MathUtils.clamp(((_projVec.x + 1) / 2) * rect.width, 60, rect.width - 60);
    const y = THREE.MathUtils.clamp(((-_projVec.y + 1) / 2) * rect.height, 80, rect.height - 80);

    this.popups.push({
      id: this.popupSeq++,
      text,
      x,
      y,
      color,
      expiresAt: performance.now() + 780,
    });
    if (this.popups.length > 7) {
      this.popups.shift();
    }
  }

  private emitHud(force: boolean): void {
    const nowMs = performance.now();
    if (!force && !this.hudDirty && nowMs - this.lastHudEmit < 90) return;
    this.lastHudEmit = nowMs;
    this.hudDirty = false;

    const stage = STAGE_PRESETS.find((s) => s.id === this.stageId) || STAGE_PRESETS[0];
    const prog = this.arena
      ? this.arena.getProgress()
      : { cleanedPct: 0, imagePct: 0, blocksPct: 0, stainsPct: 0 };
    const isWinReveal = (this.mode === 'revealed' || this.mode === 'revealing') && !this.isPreviewReveal;
    const effectiveClean = isWinReveal && this.mode === 'revealed' ? 100 : prog.cleanedPct;
    const stars = this.isPreviewReveal ? 0 : computeStarsForTime(this.elapsedSec);
    const isSolved = this.isCustomImage || this.solvedStages.has(this.stageId);
    const shownRevealName = isSolved ? (this.isCustomImage ? this.customImageName : stage.revealName) : `Stage ${stage.stageNumber}`;

    this.onHudUpdate({
      mode: this.mode,
      stageId: this.stageId,
      stageTitle: this.isCustomImage ? 'CUSTOM: MYSTERY BLOCKS' : stage.title,
      revealName: shownRevealName,
      isCustomImage: this.isCustomImage,
      isPreviewReveal: this.isPreviewReveal,
      solvedStages: Array.from(this.solvedStages),
      filterMode: this.filterMode,
      revealPreviewStyle: this.revealPreviewStyle,
      nozzle: this.nozzle,
      cleanedPct: Math.round(effectiveClean),
      imagePct: Math.round(isWinReveal && this.mode === 'revealed' ? 100 : prog.imagePct),
      blocksPct: Math.round(isWinReveal && this.mode === 'revealed' ? 100 : prog.blocksPct),
      stainsPct: Math.round(isWinReveal && this.mode === 'revealed' ? 100 : prog.stainsPct),
      stars,
      score: this.score,
      elapsedSec: Math.floor(this.elapsedSec),
      muted: this.audio.isMuted(),
      isSpraying:
        this.isPointerDown &&
        this.mode === 'playing' &&
        !this.confirmShuffleOpen &&
        (this.pointerLocked || this.pointerLockFailed),
      pointerLocked: this.pointerLocked,
      pointerLockFailed: this.pointerLockFailed,
      targetInRange: this.targetInRange,
      targetIsDirty: this.targetIsDirty,
      targetIsStain: this.targetIsStain,
      stainHintVisible: this.stainHintExpiresAt > nowMs && this.mode === 'playing',
      confirmShuffleOpen: this.confirmShuffleOpen,
      mapSeed: this.arena ? this.arena.mapSeed : 1,
      arenaW: this.arena ? this.arena.arenaW : DEFAULT_ARENA_WIDTH,
      arenaD: this.arena ? this.arena.arenaD : DEFAULT_ARENA_DEPTH,
      popups: this.popups.map(({ id, text, x, y, color }) => ({ id, text, x, y, color })),
      webglError: this.webglError,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.exitPointerLock();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('pointerup', this.handlePointerUp);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('pointerlockerror', this.handlePointerLockError);

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('pointermove', this.handlePointerMove);
      dom.removeEventListener('pointerdown', this.handlePointerDown);
      dom.removeEventListener('wheel', this.handleWheel);
      dom.removeEventListener('contextmenu', this.handleContextMenu);
      dom.removeEventListener('webglcontextlost', this.handleContextLost);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.audio.dispose();
    this.arena?.dispose();
    this.environmentRig?.dispose();
    this.wand?.dispose();
    this.washerUnit?.dispose();
    this.hoseMesh?.geometry.dispose();
    this.hoseMat?.dispose();
    this.waterCone?.geometry.dispose();
    this.waterConeMat?.dispose();
    this.reticleRing?.geometry.dispose();
    this.reticleCore?.geometry.dispose();
    this.reticleMat?.dispose();
    this.reticleCoreMat?.dispose();
    this.particleGeo?.dispose();
    (this.particles?.material as THREE.Material | undefined)?.dispose();
    this.mistTex?.dispose();
    this.originalTexture?.dispose();
    this.revealTexture?.dispose();
    this.skyTex?.dispose();
    this.pmremTex?.dispose();
    this.renderer?.dispose();
  }
}

function prepareOrPreset(stageId: StagePresetId): PreparedArtwork {
  return renderPresetArtwork(stageId);
}
