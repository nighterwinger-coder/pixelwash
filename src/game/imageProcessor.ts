import type { FilterMode, StagePresetId } from './types';

const PRESET_SIZE = 1024;
const TARGET_AREA = 24 * 24; // Balanced 576 sq-unit arena footprint

export interface PreparedArtwork {
  originalCanvas: HTMLCanvasElement;
  arenaW: number;
  arenaD: number;
  aspect: number;
}

/**
 * Computes comfortable arena dimensions preserving the image's natural aspect ratio,
 * clamped safely between 1:2 and 2:1 so panoramic uploads stay fun to walk in FPS.
 */
export function computeArenaDimensions(naturalW: number, naturalH: number): {
  arenaW: number;
  arenaD: number;
  aspect: number;
} {
  const safeW = Math.max(1, naturalW);
  const safeH = Math.max(1, naturalH);
  const naturalAspect = safeW / safeH;
  const aspect = Math.max(0.5, Math.min(2.0, naturalAspect));

  const arenaW = Math.round(Math.sqrt(TARGET_AREA * aspect) * 10) / 10;
  const arenaD = Math.round(Math.sqrt(TARGET_AREA / aspect) * 10) / 10;
  return { arenaW, arenaD, aspect };
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number,
  color: string,
): void {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function renderPresetArtwork(preset: StagePresetId): PreparedArtwork {
  const canvas = document.createElement('canvas');
  canvas.width = PRESET_SIZE;
  canvas.height = PRESET_SIZE;
  const ctx = canvas.getContext('2d')!;

  if (preset === 'astronaut') {
    const bg = ctx.createRadialGradient(512, 430, 80, 512, 512, 740);
    bg.addColorStop(0, '#2a5bd7');
    bg.addColorStop(0.55, '#19358a');
    bg.addColorStop(1, '#0f1c4d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, PRESET_SIZE, PRESET_SIZE);

    ctx.strokeStyle = 'rgba(255, 224, 130, 0.25)';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(512, 450, 390, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(170, 210, 88, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.ellipse(170, 210, 138, 30, -0.35, 0, Math.PI * 2);
    ctx.stroke();

    drawStar(ctx, 845, 200, 4, 52, 16, '#fde047');
    drawStar(ctx, 795, 340, 4, 28, 9, '#fef08a');
    drawStar(ctx, 185, 480, 4, 34, 11, '#fde047');
    drawStar(ctx, 865, 580, 4, 38, 12, '#fb923c');
    drawStar(ctx, 135, 760, 4, 26, 8, '#e0f2fe');
    drawStar(ctx, 885, 790, 4, 24, 8, '#fef08a');

    ctx.fillStyle = '#ffffff';
    const dots = [
      [310, 115, 9], [665, 110, 11], [910, 420, 8], [100, 355, 7], [710, 250, 6], [285, 350, 7],
    ];
    for (const [x, y, r] of dots) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.roundRect(212, 650, 600, 380, 180);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(245, 675, 534, 360, 165);
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(245, 742, 118, 52);
    ctx.fillRect(661, 742, 118, 52);

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(390, 770, 244, 186, 26);
    ctx.fill();
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.roundRect(410, 790, 204, 146, 16);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(435, 818, 62, 34);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(520, 818, 66, 34);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(466, 892, 20, 0, Math.PI * 2);
    ctx.arc(522, 892, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(576, 892, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(512, 686, 205, 56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 14;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(512, 435, 255, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 16;
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(222, 385, 54, 130, 24);
    ctx.roundRect(748, 385, 54, 130, 24);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(775, 385);
    ctx.lineTo(775, 235);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(775, 222, 24, 0, Math.PI * 2);
    ctx.fill();

    const visor = ctx.createLinearGradient(320, 285, 690, 560);
    visor.addColorStop(0, '#fde047');
    visor.addColorStop(0.42, '#f97316');
    visor.addColorStop(1, '#9a3412');
    ctx.fillStyle = visor;
    ctx.beginPath();
    ctx.ellipse(512, 442, 198, 162, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 16;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.beginPath();
    ctx.ellipse(416, 376, 56, 26, -0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(482, 344, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(30, 64, 175, 0.55)';
    ctx.beginPath();
    ctx.arc(542, 540, 118, Math.PI * 1.15, Math.PI * 1.9);
    ctx.fill();
  } else if (preset === 'fox') {
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, PRESET_SIZE, PRESET_SIZE);

    ctx.fillStyle = '#115e59';
    ctx.beginPath();
    ctx.arc(512, 512, 470, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(512, 465, 360, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(210, 465);
    ctx.lineTo(190, 145);
    ctx.lineTo(430, 315);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(814, 465);
    ctx.lineTo(834, 145);
    ctx.lineTo(594, 315);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff7ed';
    ctx.beginPath();
    ctx.moveTo(255, 415);
    ctx.lineTo(240, 225);
    ctx.lineTo(385, 330);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(769, 415);
    ctx.lineTo(784, 225);
    ctx.lineTo(639, 330);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(230, 740, 564, 170, 80);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(280, 795, 464, 26);

    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(150, 520);
    ctx.quadraticCurveTo(260, 280, 512, 280);
    ctx.quadraticCurveTo(764, 280, 874, 520);
    ctx.lineTo(512, 795);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.moveTo(150, 520);
    ctx.quadraticCurveTo(350, 480, 512, 650);
    ctx.quadraticCurveTo(674, 480, 874, 520);
    ctx.lineTo(512, 795);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(512, 325);
    ctx.lineTo(562, 410);
    ctx.lineTo(512, 470);
    ctx.lineTo(462, 410);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 24;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(365, 515, 42, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(659, 515, 42, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(452, 695);
    ctx.lineTo(572, 695);
    ctx.quadraticCurveTo(512, 790, 452, 695);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(494, 718, 16, 8, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(190, 145);
    ctx.lineTo(200, 245);
    ctx.lineTo(268, 200);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(834, 145);
    ctx.lineTo(824, 245);
    ctx.lineTo(756, 200);
    ctx.closePath();
    ctx.fill();
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, 700);
    sky.addColorStop(0, '#1e1b4b');
    sky.addColorStop(0.45, '#7c3aed');
    sky.addColorStop(0.78, '#fb7185');
    sky.addColorStop(1, '#fde047');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, PRESET_SIZE, PRESET_SIZE);

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(620, 420, 235, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(254, 249, 195, 0.35)';
    ctx.beginPath();
    ctx.moveTo(395, 225);
    ctx.lineTo(0, 90);
    ctx.lineTo(0, 310);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(455, 225);
    ctx.lineTo(1024, 70);
    ctx.lineTo(1024, 290);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 670, PRESET_SIZE, 354);
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 760, PRESET_SIZE, 264);
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 865, PRESET_SIZE, 159);

    ctx.fillStyle = '#fde68a';
    ctx.fillRect(490, 692, 260, 20);
    ctx.fillRect(540, 738, 180, 18);
    ctx.fillRect(575, 790, 120, 16);

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(80, 1024);
    ctx.lineTo(220, 700);
    ctx.lineTo(540, 670);
    ctx.lineTo(700, 1024);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(375, 260);
    ctx.lineTo(475, 260);
    ctx.lineTo(525, 740);
    ctx.lineTo(325, 740);
    ctx.closePath();
    ctx.clip();

    const stripes = ['#f8fafc', '#ef4444', '#f8fafc', '#ef4444', '#f8fafc', '#ef4444'];
    const stripeH = (740 - 260) / stripes.length;
    stripes.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(300, 260 + i * stripeH, 250, stripeH + 2);
    });
    ctx.restore();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(375, 260);
    ctx.lineTo(475, 260);
    ctx.lineTo(525, 740);
    ctx.lineTo(325, 740);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.fillRect(378, 188, 94, 72);
    ctx.strokeRect(378, 188, 94, 72);

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(356, 188);
    ctx.lineTo(425, 108);
    ctx.lineTo(494, 188);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(352, 248, 146, 22);

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(402, 650, 46, 75, 22);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(409, 430, 32, 42);
    ctx.strokeRect(409, 430, 32, 42);
  }

  return {
    originalCanvas: canvas,
    arenaW: 24,
    arenaD: 24,
    aspect: 1,
  };
}

/**
 * Preserves the full uncropped uploaded image at crisp native resolution
 * (capped safely at gpuMaxTex), using clean neutral border padding only when
 * the photo's natural aspect ratio exceeds the clamped 1:2..2:1 arena range.
 */
export function prepareUploadedArtwork(
  img: HTMLImageElement,
  gpuMaxTex: number,
): PreparedArtwork {
  const natW = Math.max(1, img.naturalWidth);
  const natH = Math.max(1, img.naturalHeight);
  const { arenaW, arenaD, aspect } = computeArenaDimensions(natW, natH);

  // Safe crisp high-resolution limit (up to 4096 on desktop GPUs, min 1024)
  const maxDim = Math.max(1024, Math.min(4096, gpuMaxTex || 2048));
  const natLong = Math.max(natW, natH);
  const targetLong = Math.min(maxDim, Math.max(natLong, 1024));

  const outW = aspect >= 1 ? Math.round(targetLong) : Math.round(targetLong * aspect);
  const outH = aspect >= 1 ? Math.round(targetLong / aspect) : Math.round(targetLong);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Soft gallery-white neutral padding matched to the sunlit courtyard aesthetic
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, outW, outH);

  // Contain (show full image with zero cropping or stretching)
  const scale = Math.min(outW / natW, outH / natH);
  const drawW = Math.round(natW * scale);
  const drawH = Math.round(natH * scale);
  const dx = Math.round((outW - drawW) / 2);
  const dy = Math.round((outH - drawH) / 2);
  ctx.drawImage(img, dx, dy, drawW, drawH);

  return {
    originalCanvas: canvas,
    arenaW,
    arenaD,
    aspect,
  };
}

/**
 * Generates the stylized level texture (Mosaic, Posterize, or Halftone)
 * preserving the exact arena aspect ratio so zero stretching occurs.
 */
export function stylizeImageCanvas(
  source: HTMLCanvasElement,
  mode: FilterMode,
): HTMLCanvasElement {
  const srcW = Math.max(1, source.width);
  const srcH = Math.max(1, source.height);
  const aspect = srcW / srcH;

  const maxOut = 1024;
  const outW = aspect >= 1 ? maxOut : Math.round(maxOut * aspect);
  const outH = aspect >= 1 ? Math.round(maxOut / aspect) : maxOut;

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d')!;

  if (mode === 'mosaic') {
    const longCells = 42;
    const cols = aspect >= 1 ? longCells : Math.max(16, Math.round(longCells * aspect));
    const rows = aspect >= 1 ? Math.max(16, Math.round(longCells / aspect)) : longCells;
    const cellW = outW / cols;
    const cellH = outH / rows;

    const small = document.createElement('canvas');
    small.width = cols;
    small.height = rows;
    const sCtx = small.getContext('2d')!;
    sCtx.drawImage(source, 0, 0, cols, rows);
    const data = sCtx.getImageData(0, 0, cols, rows).data;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, outW, outH);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = (y * cols + x) * 4;
        const r = Math.min(255, Math.round(data[i] * 1.06));
        const g = Math.min(255, Math.round(data[i + 1] * 1.06));
        const b = Math.min(255, Math.round(data[i + 2] * 1.06));
        const px = x * cellW;
        const py = y * cellH;

        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(px + 1, py + 1, cellW - 2, cellH - 2);

        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(px + 1, py + 1, cellW - 2, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(px + 1, py + cellH - 4, cellW - 2, 3);
      }
    }
    return out;
  }

  if (mode === 'posterize') {
    const longSample = 280;
    const sW = aspect >= 1 ? longSample : Math.max(96, Math.round(longSample * aspect));
    const sH = aspect >= 1 ? Math.max(96, Math.round(longSample / aspect)) : longSample;
    const small = document.createElement('canvas');
    small.width = sW;
    small.height = sH;
    const sCtx = small.getContext('2d')!;
    sCtx.drawImage(source, 0, 0, sW, sH);

    const imgData = sCtx.getImageData(0, 0, sW, sH);
    const d = imgData.data;
    const levels = 5;
    const step = 255 / (levels - 1);

    const qData = new Uint8ClampedArray(d.length);
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const avg = (r + g + b) / 3;
      const sr = Math.max(0, Math.min(255, avg + (r - avg) * 1.25));
      const sg = Math.max(0, Math.min(255, avg + (g - avg) * 1.25));
      const sb = Math.max(0, Math.min(255, avg + (b - avg) * 1.25));
      qData[i] = Math.round(sr / step) * step;
      qData[i + 1] = Math.round(sg / step) * step;
      qData[i + 2] = Math.round(sb / step) * step;
      qData[i + 3] = 255;
    }

    const finalData = new Uint8ClampedArray(qData);
    for (let y = 1; y < sH - 1; y++) {
      for (let x = 1; x < sW - 1; x++) {
        const idx = (y * sW + x) * 4;
        const idxR = (y * sW + (x + 1)) * 4;
        const idxD = ((y + 1) * sW + x) * 4;
        const diff =
          Math.abs(qData[idx] - qData[idxR]) +
          Math.abs(qData[idx + 1] - qData[idxR + 1]) +
          Math.abs(qData[idx + 2] - qData[idxR + 2]) +
          Math.abs(qData[idx] - qData[idxD]) +
          Math.abs(qData[idx + 1] - qData[idxD + 1]) +
          Math.abs(qData[idx + 2] - qData[idxD + 2]);
        if (diff > 110) {
          finalData[idx] = Math.round(qData[idx] * 0.25);
          finalData[idx + 1] = Math.round(qData[idx + 1] * 0.25);
          finalData[idx + 2] = Math.round(qData[idx + 2] * 0.25);
        }
      }
    }

    imgData.data.set(finalData);
    sCtx.putImageData(imgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, outW, outH);
    return out;
  }

  // Halftone pop-art dot matrix matching arena aspect ratio
  const longSample = 160;
  const sW = aspect >= 1 ? longSample : Math.max(64, Math.round(longSample * aspect));
  const sH = aspect >= 1 ? Math.max(64, Math.round(longSample / aspect)) : longSample;
  const small = document.createElement('canvas');
  small.width = sW;
  small.height = sH;
  const sCtx = small.getContext('2d')!;
  sCtx.drawImage(source, 0, 0, sW, sH);
  const data = sCtx.getImageData(0, 0, sW, sH).data;

  ctx.fillStyle = '#faf7f0';
  ctx.fillRect(0, 0, outW, outH);

  ctx.globalAlpha = 0.22;
  ctx.drawImage(source, 0, 0, outW, outH);
  ctx.globalAlpha = 1;

  const spacing = 16;
  for (let y = spacing / 2; y < outH; y += spacing) {
    const rowOffset = (Math.floor(y / spacing) % 2) * (spacing * 0.5);
    for (let x = spacing / 2 - spacing; x < outW + spacing; x += spacing) {
      const cx = x + rowOffset;
      if (cx < -spacing || cx > outW + spacing) continue;
      const sx = Math.max(0, Math.min(sW - 1, Math.floor((cx / outW) * sW)));
      const sy = Math.max(0, Math.min(sH - 1, Math.floor((y / outH) * sH)));
      const i = (sy * sW + sx) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const radius = Math.max(
        2.6,
        Math.min(spacing * 0.54, (0.36 + (1 - lum) * 0.42 + sat * 0.22) * spacing * 0.65),
      );

      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.arc(cx, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return out;
}
