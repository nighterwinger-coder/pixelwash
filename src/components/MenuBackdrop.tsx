import { useEffect, useRef, useState } from 'react';
import menuBackdropUrl from '../assets/images/pixelwash_menu_backdrop_1797994544560.jpg';

const IMG_W = 1376;
const IMG_H = 768;
const IMG_ASPECT = IMG_W / IMG_H;

// Normalized region around the mascot and pressure-washer wand in the 1376x768 artwork.
const PATCH_X0 = Math.floor(0.195 * IMG_W);
const PATCH_Y0 = Math.floor(0.265 * IMG_H);
const PATCH_X1 = Math.ceil(0.472 * IMG_W);
const PATCH_Y1 = Math.ceil(0.742 * IMG_H);
const PATCH_W = PATCH_X1 - PATCH_X0;
const PATCH_H = PATCH_Y1 - PATCH_Y0;

interface FrameRect {
  width: number;
  height: number;
  top: number;
  left: number;
}

function computeCoverLeftRect(vw: number, vh: number): FrameRect {
  if (vw <= 0 || vh <= 0) {
    return { width: IMG_W, height: IMG_H, top: 0, left: 0 };
  }
  if (vw / vh > IMG_ASPECT) {
    const height = vw / IMG_ASPECT;
    return {
      width: vw,
      height,
      left: 0,
      top: (vh - height) * 0.5,
    };
  }
  return {
    width: vh * IMG_ASPECT,
    height: vh,
    left: 0,
    top: 0,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function raisedCosineEllipse(
  nx: number,
  ny: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  innerRatio: number,
): number {
  const dx = (nx - cx) / rx;
  const dy = (ny - cy) / ry;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d >= 1) return 0;
  if (d <= innerRatio) return 1;
  const t = (d - innerRatio) / (1 - innerRatio);
  return 0.5 * (1 + Math.cos(Math.PI * t));
}

function segmentWeight(
  nx: number,
  ny: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;
  const t = Math.max(0, Math.min(1, ((nx - ax) * abx + (ny - ay) * aby) / abLenSq));
  const px = ax + t * abx;
  const py = ay + t * aby;
  const dist = Math.hypot(nx - px, (ny - py) * (IMG_H / IMG_W));
  if (dist >= radius) return 0;
  const u = dist / radius;
  return 0.5 * (1 + Math.cos(Math.PI * u));
}

interface WarpField {
  activeIdx: Int32Array;
  activePx: Int16Array;
  activePy: Int16Array;
  bodyWeight: Float32Array;
  wandWeight: Float32Array;
  heightFactor: Float32Array;
  bellySide: Float32Array;
}

function buildWarpField(): WarpField {
  const tmpIdx: number[] = [];
  const tmpPx: number[] = [];
  const tmpPy: number[] = [];
  const tmpBody: number[] = [];
  const tmpWand: number[] = [];
  const tmpHeight: number[] = [];
  const tmpBelly: number[] = [];

  for (let py = 0; py < PATCH_H; py++) {
    const iy = PATCH_Y0 + py;
    const ny = iy / IMG_H;

    // Boots stay anchored on the concrete around y = 0.722.
    const footAnchor = 1 - smoothstep(0.655, 0.726, ny);
    // Top border fade guarantees seamless join with the static backdrop.
    const topFade = smoothstep(PATCH_Y0 / IMG_H + 0.008, PATCH_Y0 / IMG_H + 0.06, ny);
    // Height ratio above feet (0 at boots, 1 at top of cap).
    const hFactor = Math.max(0, Math.min(1, (0.72 - ny) / 0.405));

    for (let px = 0; px < PATCH_W; px++) {
      const ix = PATCH_X0 + px;
      const nx = ix / IMG_W;

      const leftFade = smoothstep(PATCH_X0 / IMG_W + 0.006, PATCH_X0 / IMG_W + 0.045, nx);
      const rightFade = 1 - smoothstep(PATCH_X1 / IMG_W - 0.04, PATCH_X1 / IMG_W - 0.006, nx);
      const edgeFade = topFade * leftFade * rightFade * footAnchor;
      if (edgeFade <= 0.001) continue;

      // Rounded body/head/cap + backpack silhouette.
      const head = raisedCosineEllipse(nx, ny, 0.295, 0.408, 0.088, 0.125, 0.42);
      const torso = raisedCosineEllipse(nx, ny, 0.293, 0.548, 0.102, 0.165, 0.44);
      const backpack = raisedCosineEllipse(nx, ny, 0.242, 0.515, 0.045, 0.115, 0.3);
      const bodyRaw = Math.max(head, torso, backpack);

      // Compact lobe hugging the wand from hands to nozzle tip so wand moves with body.
      const wandRaw = segmentWeight(nx, ny, 0.335, 0.505, 0.453, 0.427, 0.029);

      const bw = bodyRaw * edgeFade;
      const ww = wandRaw * (1 - bodyRaw * 0.55) * edgeFade;
      if (bw <= 0.002 && ww <= 0.002) continue;

      const idx = py * PATCH_W + px;
      tmpIdx.push(idx);
      tmpPx.push(px);
      tmpPy.push(py);
      tmpBody.push(bw);
      tmpWand.push(ww);
      tmpHeight.push(hFactor);

      // Subtle belly breathing horizontal push centered around (0.295, 0.565).
      const bellyEnv = raisedCosineEllipse(nx, ny, 0.295, 0.565, 0.095, 0.12, 0.1);
      tmpBelly.push(((nx - 0.295) / 0.095) * bellyEnv * edgeFade);
    }
  }

  return {
    activeIdx: new Int32Array(tmpIdx),
    activePx: new Int16Array(tmpPx),
    activePy: new Int16Array(tmpPy),
    bodyWeight: new Float32Array(tmpBody),
    wandWeight: new Float32Array(tmpWand),
    heightFactor: new Float32Array(tmpHeight),
    bellySide: new Float32Array(tmpBelly),
  };
}

interface MenuBackdropProps {
  onError?: () => void;
}

export function MenuBackdrop({ onError }: MenuBackdropProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [frame, setFrame] = useState<FrameRect>(() =>
    computeCoverLeftRect(
      typeof window !== 'undefined' ? window.innerWidth : IMG_W,
      typeof window !== 'undefined' ? window.innerHeight : IMG_H,
    ),
  );
  const [failed, setFailed] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      setFrame(computeCoverLeftRect(rect.width, rect.height));
    };
    update();

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (failed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;

    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    let cancelled = false;
    let rafId = 0;

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;

      canvas.width = PATCH_W;
      canvas.height = PATCH_H;

      // Capture the crisp source patch once for zero-allocation bilinear warping.
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = PATCH_W;
      srcCanvas.height = PATCH_H;
      const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!srcCtx) return;

      srcCtx.drawImage(img, PATCH_X0, PATCH_Y0, PATCH_W, PATCH_H, 0, 0, PATCH_W, PATCH_H);
      const srcImg = srcCtx.getImageData(0, 0, PATCH_W, PATCH_H);
      const src = srcImg.data;
      const outImg = new ImageData(new Uint8ClampedArray(src), PATCH_W, PATCH_H);
      const out = outImg.data;

      ctx.putImageData(outImg, 0, 0);
      setCanvasReady(true);

      const field = buildWarpField();
      const { activeIdx, activePx, activePy, bodyWeight, wandWeight, heightFactor, bellySide } =
        field;
      const activeCount = activeIdx.length;
      const maxX = PATCH_W - 1.001;
      const maxY = PATCH_H - 1.001;
      const startTime = performance.now();

      const renderFrame = (now: number) => {
        if (cancelled) return;
        const t = (now - startTime) * 0.001;

        // Playful idle bob, gentle side sway, and subtle wand lag.
        const breath = 0.5 - 0.5 * Math.cos(t * 2.45);
        const bobY = -(breath * 6.4 + Math.sin(t * 4.9) * 0.7);
        const swayX = Math.sin(t * 1.48) * 3.8 + Math.sin(t * 0.74) * 1.1;
        const bellyExpand = (breath - 0.35) * 2.6;
        const wandBobY = -(0.5 - 0.5 * Math.cos(t * 2.45 - 0.45)) * 7.4;
        const wandSwayX = Math.sin(t * 1.48 - 0.35) * 2.6;

        for (let k = 0; k < activeCount; k++) {
          const px = activePx[k];
          const py = activePy[k];
          const bw = bodyWeight[k];
          const ww = wandWeight[k];
          const hf = heightFactor[k];

          const dx =
            bw * swayX * (0.38 + 0.62 * hf) +
            bellySide[k] * bellyExpand +
            ww * wandSwayX;
          const dy = bw * bobY * (0.32 + 0.68 * hf) + ww * wandBobY;

          // Inverse sample from cached source patch with bilinear interpolation.
          let sx = px - dx;
          let sy = py - dy;
          if (sx < 0) sx = 0;
          else if (sx > maxX) sx = maxX;
          if (sy < 0) sy = 0;
          else if (sy > maxY) sy = maxY;

          const x0 = sx | 0;
          const y0 = sy | 0;
          const fx = sx - x0;
          const fy = sy - y0;
          const ifx = 1 - fx;
          const ify = 1 - fy;

          const w00 = ifx * ify;
          const w10 = fx * ify;
          const w01 = ifx * fy;
          const w11 = fx * fy;

          const row0 = (y0 * PATCH_W + x0) << 2;
          const row1 = row0 + (PATCH_W << 2);
          const dst = activeIdx[k] << 2;

          out[dst] =
            src[row0] * w00 +
            src[row0 + 4] * w10 +
            src[row1] * w01 +
            src[row1 + 4] * w11;
          out[dst + 1] =
            src[row0 + 1] * w00 +
            src[row0 + 5] * w10 +
            src[row1 + 1] * w01 +
            src[row1 + 5] * w11;
          out[dst + 2] =
            src[row0 + 2] * w00 +
            src[row0 + 6] * w10 +
            src[row1 + 2] * w01 +
            src[row1 + 6] * w11;
        }

        ctx.putImageData(outImg, 0, 0);
        rafId = requestAnimationFrame(renderFrame);
      };

      rafId = requestAnimationFrame(renderFrame);
    };

    img.onerror = () => {
      if (cancelled) return;
      setFailed(true);
      onError?.();
    };

    img.src = menuBackdropUrl;

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [failed, onError]);

  if (failed) return null;

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute"
        style={{
          width: `${frame.width}px`,
          height: `${frame.height}px`,
          left: `${frame.left}px`,
          top: `${frame.top}px`,
        }}
      >
        <img
          src={menuBackdropUrl}
          alt="Pixel Wash sunlit wash bay with character and power washer"
          referrerPolicy="no-referrer"
          onError={() => {
            setFailed(true);
            onError?.();
          }}
          className="block h-full w-full select-none"
          draggable={false}
        />

        {/* Animated character & wand patch aligned 1:1 with the artwork */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`pointer-events-none absolute transition-opacity duration-200 ${
            canvasReady ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            left: `${(PATCH_X0 / IMG_W) * 100}%`,
            top: `${(PATCH_Y0 / IMG_H) * 100}%`,
            width: `${(PATCH_W / IMG_W) * 100}%`,
            height: `${(PATCH_H / IMG_H) * 100}%`,
          }}
        />

        {/* Subtle drifting spray mist over the wet concrete near the wand */}
        <div
          aria-hidden="true"
          className="menu-mist-drift pointer-events-none absolute rounded-full"
          style={{
            left: '34%',
            top: '57%',
            width: '15%',
            height: '13%',
            background:
              'radial-gradient(ellipse at center, rgba(255,255,255,0.28) 0%, rgba(230,244,255,0.12) 45%, rgba(255,255,255,0) 75%)',
          }}
        />
      </div>
    </div>
  );
}
