import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Box,
  Check,
  Crosshair,
  Eye,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PixelWashEngine } from './game/PixelWashEngine';
import {
  NOZZLES,
  STAGE_PRESETS,
  type FilterMode,
  type HudSnapshot,
  type NozzleId,
  type RevealPreviewStyle,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  stageId: 'astronaut',
  stageTitle: 'STAGE 1: MYSTERY BLOCKS',
  revealName: 'Starlight Astronaut',
  isCustomImage: false,
  filterMode: 'mosaic',
  revealPreviewStyle: 'original',
  nozzle: 'wide40',
  cleanedPct: 0,
  imagePct: 0,
  blocksPct: 0,
  stars: 0,
  score: 0,
  elapsedSec: 0,
  muted: false,
  isSpraying: false,
  pointerLocked: false,
  pointerLockFailed: false,
  targetInRange: false,
  targetIsDirty: false,
  mapSeed: 1,
  arenaW: 24,
  arenaD: 24,
  popups: [],
  webglError: null,
};

const FILTER_OPTIONS: Array<{ id: FilterMode; label: string }> = [
  { id: 'mosaic', label: 'Mosaic' },
  { id: 'posterize', label: 'Posterize' },
  { id: 'halftone', label: 'Halftone' },
];

const REVEAL_STYLE_OPTIONS: Array<{ id: RevealPreviewStyle; label: string }> = [
  { id: 'original', label: 'Original' },
  ...FILTER_OPTIONS,
];

const NOZZLE_ORDER: NozzleId[] = ['fan15', 'wide40', 'soap'];

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PixelWashEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [inspecting3D, setInspecting3D] = useState(false);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new PixelWashEngine(mount, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const triggerFileUpload = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && engineRef.current) {
      engineRef.current.loadCustomImageFile(file);
      setInspecting3D(false);
    }
    e.target.value = '';
  };

  // Circular SVG progress ring math
  const ringR = 26;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.min(100, Math.max(0, hud.cleanedPct)) / 100);

  const activeNozzle = NOZZLES[hud.nozzle];
  const showCrosshair = hud.mode === 'playing' && (hud.pointerLocked || hud.pointerLockFailed);
  const showResumePrompt = hud.mode === 'playing' && !hud.pointerLocked && !hud.pointerLockFailed;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#d9ecfa] text-slate-900">
      {/* Isolated Full-Viewport WebGL Mount */}
      <div
        ref={canvasMountRef}
        className={`absolute inset-0 h-full w-full ${
          hud.mode === 'playing' && hud.pointerLocked ? 'cursor-none' : 'cursor-default'
        }`}
      />

      {/* Hidden local file input for Upload Mystery Image */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* WebGL Error Fallback */}
      {hud.webglError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#d9ecfa] p-6">
          <div className="max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl">
            <h2 className="font-display text-xl font-bold text-slate-900">3D View Unavailable</h2>
            <p className="mt-2 text-sm text-slate-600">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* First-Person Center Crosshair Reticle */}
      {showCrosshair && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div
            className="relative flex items-center justify-center rounded-full transition-transform duration-75"
            style={{
              width: `${activeNozzle.reticleSizePx}px`,
              height: `${activeNozzle.reticleSizePx}px`,
              border: `2px solid ${hud.targetIsDirty ? activeNozzle.color : 'rgba(255,255,255,0.78)'}`,
              boxShadow: '0 0 0 1px rgba(15,23,42,0.45)',
              transform: `scale(${hud.isSpraying ? 1.12 : 1})`,
              opacity: hud.targetInRange ? 0.96 : 0.48,
            }}
          >
            <div
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: hud.targetIsDirty ? activeNozzle.color : '#ffffff',
                boxShadow: '0 0 3px rgba(15,23,42,0.75)',
              }}
            />
          </div>
        </div>
      )}

      {/* Click-to-Resume Pointer Lock Overlay (Esc unlocks cursor cleanly) */}
      {showResumePrompt && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <button
            type="button"
            onClick={() => engineRef.current?.requestPointerLock()}
            className="pointer-events-auto flex items-center gap-3 rounded-3xl bg-slate-900/90 px-6 py-4 text-white shadow-2xl transition-transform hover:scale-[1.03] active:scale-95"
          >
            <Crosshair className="h-5 w-5 text-amber-400" />
            <div className="text-left">
              <div className="font-display text-base font-extrabold leading-tight">
                Click to Lock Aim &amp; Wash
              </div>
              <div className="text-xs font-medium text-slate-300">
                WASD Move · Space Jump · Esc Release Cursor
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Floating +10 / +25 Sparkle Popups */}
      {hud.mode === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {hud.popups.map((p) => (
            <div
              key={p.id}
              className="sparkle-popup font-display absolute flex items-center gap-1 text-lg font-extrabold tracking-tight"
              style={{
                left: `${p.x}px`,
                top: `${p.y}px`,
                color: p.color,
                textShadow: '0 2px 6px rgba(15,23,42,0.45)',
              }}
            >
              <Sparkles className="h-4 w-4" strokeWidth={2.5} />
              <span>{p.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* TITLE SCREEN OVERLAY (Live sunlit randomized diorama behind) */}
      {hud.mode === 'title' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
          <div className="flex items-start justify-between">
            <div className="pointer-events-auto rounded-3xl bg-white/92 px-6 py-5 shadow-lg">
              <div className="flex items-center gap-3">
                <svg
                  width="44"
                  height="44"
                  viewBox="0 0 44 44"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <rect width="44" height="44" rx="14" fill="#0EA5E9" />
                  <rect x="9" y="9" width="11" height="11" rx="3" fill="#FACC15" />
                  <rect x="24" y="9" width="11" height="11" rx="3" fill="#FFFFFF" />
                  <rect x="9" y="24" width="11" height="11" rx="3" fill="#38BDF8" />
                  <path
                    d="M29.5 23C29.5 23 24 28.4 24 31.6C24 34.6 26.46 37 29.5 37C32.54 37 35 34.6 35 31.6C35 28.4 29.5 23 29.5 23Z"
                    fill="#FACC15"
                  />
                </svg>
                <div>
                  <h1 className="font-display text-3xl font-extrabold leading-none tracking-tight text-slate-900 sm:text-4xl">
                    Pixel<span className="text-sky-500">Wash</span>
                  </h1>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    First-Person Forced-Perspective Reveal
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white/92 text-slate-700 shadow-md transition-transform hover:scale-105 active:scale-95"
              aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
            >
              {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>

          <div className="flex flex-col items-center gap-3 pb-2">
            {/* Compact stage, filter & map shuffle bar */}
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-white/92 px-3 py-2 shadow-lg">
              {STAGE_PRESETS.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => engineRef.current?.selectPresetStage(st.id, true)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    !hud.isCustomImage && hud.stageId === st.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {idx + 1}. {st.revealName}
                </button>
              ))}
              <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />
              <div className="flex items-center gap-1">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => engineRef.current?.setFilterMode(opt.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      hud.filterMode === opt.id
                        ? 'bg-sky-500 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />
              <button
                type="button"
                onClick={() => engineRef.current?.shuffleMap()}
                className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-800 whitespace-nowrap transition-colors hover:bg-slate-200"
              >
                <Shuffle className="h-3.5 w-3.5 text-sky-600" />
                <span>Shuffle Map</span>
              </button>
            </div>

            {/* Primary CTA + Custom Image Upload */}
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="font-display flex items-center gap-2.5 rounded-2xl bg-amber-400 px-8 py-3.5 text-lg font-extrabold text-slate-900 shadow-lg transition-all hover:scale-[1.03] hover:bg-amber-300 active:scale-95"
              >
                <Play className="h-5 w-5 fill-slate-900" />
                <span>Start Washing</span>
              </button>

              <button
                type="button"
                onClick={triggerFileUpload}
                className="flex items-center gap-2 rounded-2xl bg-white/95 px-5 py-3.5 text-sm font-bold text-slate-800 shadow-lg transition-all hover:bg-slate-50 active:scale-95"
              >
                <Upload className="h-4 w-4 text-sky-600" />
                <span>Upload Mystery Image</span>
              </button>
            </div>

            <div className="rounded-xl bg-slate-900/78 px-4 py-1.5 text-xs font-medium text-white">
              WASD Move · Mouse Aim &amp; Wash · Space Jump · 1–3 Nozzle · R Shuffle
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD (Rounded Mobile-Game Style, >= 85% unobstructed viewport) */}
      {(hud.mode === 'playing' || hud.mode === 'revealing') && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            {/* TOP LEFT: Circular Progress Meter & 3-Star Rating */}
            <div className="pointer-events-auto flex items-center gap-3 rounded-3xl bg-white/94 px-3.5 py-2.5 shadow-lg">
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
                <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                  <circle cx="32" cy="32" r={ringR} fill="none" stroke="#e2e8f0" strokeWidth="6" />
                  <circle
                    cx="32"
                    cy="32"
                    r={ringR}
                    fill="none"
                    stroke={hud.cleanedPct >= 90 ? '#22c55e' : '#0ea5e9'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-150"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono-num text-base font-bold leading-none text-slate-900">
                    {hud.cleanedPct}%
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1 pr-1">
                <span className="font-display text-xs font-extrabold tracking-wide text-slate-500">
                  CLEANED
                </span>
                <div className="flex items-center gap-1" aria-label={`${hud.stars} of 3 stars`}>
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`h-5 w-5 transition-transform duration-200 ${
                        hud.stars >= n
                          ? 'scale-105 fill-amber-400 text-amber-500'
                          : 'fill-slate-200 text-slate-300'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono-num text-xs font-semibold text-slate-600">
                  {hud.score.toLocaleString()} pts
                </span>
              </div>
            </div>

            {/* TOP CENTER: Stage Title & Checklist */}
            <div className="pointer-events-auto hidden flex-col items-center rounded-3xl bg-white/94 px-5 py-2.5 shadow-lg lg:flex">
              <div className="font-display text-sm font-extrabold tracking-wide text-slate-900">
                {hud.stageTitle}
              </div>
              <div className="mt-1.5 flex items-center gap-4 text-xs font-semibold text-slate-600">
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap">Reveal Mystery Image</span>
                  <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all duration-150"
                      style={{ width: `${hud.imagePct}%` }}
                    />
                  </div>
                  <span className="font-mono-num w-8 text-right text-slate-900">{hud.imagePct}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap">Clean Obstacle Blocks</span>
                  <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-150"
                      style={{ width: `${hud.blocksPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num w-8 text-right text-slate-900">{hud.blocksPct}%</span>
                </div>
              </div>
            </div>

            {/* TOP RIGHT: Nozzles, Filter Toggle, Shuffle Map, Upload, Preview Reveal, Mute */}
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <div className="flex items-center gap-1.5 rounded-3xl bg-white/94 p-1.5 shadow-lg">
                {NOZZLE_ORDER.map((id, i) => {
                  const cfg = NOZZLES[id];
                  const active = hud.nozzle === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => engineRef.current?.setNozzle(id)}
                      title={`${cfg.label} (${cfg.detail}) — Key ${i + 1}`}
                      className={`flex items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-extrabold whitespace-nowrap transition-all ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: cfg.color }}
                      />
                      <span>{cfg.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <div className="flex items-center gap-0.5 rounded-2xl bg-white/94 p-1 shadow-md">
                  {FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => engineRef.current?.setFilterMode(opt.id)}
                      className={`rounded-xl px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                        hud.filterMode === opt.id
                          ? 'bg-sky-500 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => engineRef.current?.shuffleMap()}
                  className="flex items-center gap-1.5 rounded-2xl bg-white/94 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-md transition-colors hover:bg-slate-50 whitespace-nowrap"
                  title="Generate a new randomized map (R)"
                >
                  <Shuffle className="h-3.5 w-3.5 text-sky-600" />
                  <span>Shuffle</span>
                </button>

                <button
                  type="button"
                  onClick={triggerFileUpload}
                  className="flex items-center gap-1.5 rounded-2xl bg-white/94 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-md transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-sky-600" />
                  <span>Upload Image</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerReveal()}
                  className="flex items-center gap-1.5 rounded-2xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white shadow-md transition-colors hover:bg-emerald-600 whitespace-nowrap"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview Reveal</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/94 text-slate-700 shadow-md transition-colors hover:bg-slate-50"
                  aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
                >
                  {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Row: Subtle Control Hint Pill */}
          <div className="flex items-end justify-between">
            <div className="pointer-events-auto rounded-2xl bg-white/92 px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-md lg:hidden">
              Image <span className="font-mono-num">{hud.imagePct}%</span> · Blocks{' '}
              <span className="font-mono-num">{hud.blocksPct}%</span>
            </div>
            <div className="hidden lg:block" />

            <div className="rounded-2xl bg-slate-900/82 px-4 py-2 text-xs font-semibold text-white shadow-md whitespace-nowrap">
              {hud.pointerLockFailed
                ? 'WASD: Move · Space: Jump · Drag: Aim & Wash'
                : 'WASD: Move · Space: Jump · Mouse: Look & Wash · Esc: Cursor'}
            </div>
          </div>
        </div>
      )}

      {/* BIRD'S-EYE REVEAL CELEBRATORY BANNER */}
      {hud.mode === 'revealed' && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
          <div className="flex items-start justify-between">
            <div className="pointer-events-auto rounded-2xl bg-white/94 px-4 py-2.5 shadow-lg">
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-600" strokeWidth={3} />
                <span className="font-display text-sm font-extrabold text-slate-900">
                  {hud.revealName}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-mono-num text-xs font-semibold text-slate-600">
                  {hud.arenaW}×{hud.arenaD}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-mono-num text-xs font-semibold text-slate-600">
                  {formatTime(hud.elapsedSec)}
                </span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-2xl bg-white/94 p-1 shadow-lg">
                {REVEAL_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => engineRef.current?.setRevealPreviewStyle(opt.id)}
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                      hud.revealPreviewStyle === opt.id
                        ? opt.id === 'original'
                          ? 'bg-slate-900 text-white'
                          : 'bg-sky-500 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setInspecting3D((v) => !v);
                  engineRef.current?.toggleInspect3D();
                }}
                className="flex items-center gap-1.5 rounded-2xl bg-white/94 px-3.5 py-2 text-xs font-bold text-slate-800 shadow-lg transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Box className="h-4 w-4 text-sky-600" />
                <span>{inspecting3D ? 'Top View' : '3D View'}</span>
              </button>
            </div>
          </div>

          <div className="banner-rise pointer-events-auto absolute bottom-5 left-1/2 flex w-[min(680px,94vw)] flex-col items-center gap-3 rounded-3xl bg-white/96 px-6 py-4 shadow-2xl sm:flex-row sm:justify-between">
            <div className="flex items-center gap-3.5">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3].map((n) => (
                  <Star key={n} className="h-7 w-7 fill-amber-400 text-amber-500" />
                ))}
              </div>
              <div>
                <h2 className="font-display text-xl font-extrabold leading-tight text-slate-900">
                  Image Revealed!
                </h2>
                <p className="font-mono-num text-xs font-semibold text-slate-500">
                  100% CLEAN · {hud.score.toLocaleString()} pts
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setInspecting3D(false);
                  engineRef.current?.replayStage();
                }}
                className="flex items-center gap-1.5 rounded-2xl bg-slate-100 px-3.5 py-2.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-200 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Replay</span>
              </button>

              <button
                type="button"
                onClick={triggerFileUpload}
                className="flex items-center gap-1.5 rounded-2xl bg-sky-100 px-3.5 py-2.5 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-200 whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                <span>Upload Image</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInspecting3D(false);
                  engineRef.current?.nextStage();
                }}
                className="font-display flex items-center gap-1.5 rounded-2xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-900 shadow-sm transition-transform hover:scale-[1.03] hover:bg-amber-300 active:scale-95 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-slate-900" />
                <span>Wash Another Image</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
