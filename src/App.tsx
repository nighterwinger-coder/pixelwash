import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Box,
  Check,
  Eye,
  FolderOpen,
  Grid2x2,
  Home,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FolderBrowser, LEVELS_PER_PAGE } from './components/FolderBrowser';
import { PixelWashEngine } from './game/PixelWashEngine';
import {
  getFolderLevelKey,
  loadFolderProgress,
  parseImageFolderFiles,
  recordFolderLevelSolved,
  type FolderLevelEntry,
  type FolderLibrary,
  type FolderProgressMap,
  type FolderTown,
} from './game/folderLibrary';
import {
  NOZZLES,
  STAGE_PRESETS,
  formatTime,
  type FilterMode,
  type HudSnapshot,
  type NozzleId,
  type RevealPreviewStyle,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  stageId: 'astronaut',
  stageTitle: 'STAGE 1: MYSTERY BLOCKS',
  revealName: 'Stage 1',
  isCustomImage: false,
  isFolderLevel: false,
  folderTown: '',
  folderLevelNumber: 0,
  folderTotalInTown: 0,
  folderLoading: false,
  folderError: null,
  isPreviewReveal: false,
  solvedStages: [],
  filterMode: 'mosaic',
  revealPreviewStyle: 'original',
  nozzle: 'wide40',
  cleanedPct: 0,
  imagePct: 0,
  blocksPct: 0,
  stainsPct: 0,
  score: 0,
  elapsedSec: 0,
  muted: false,
  isSpraying: false,
  pointerLocked: false,
  pointerLockFailed: false,
  targetInRange: false,
  targetIsDirty: false,
  targetIsStain: false,
  stainHintVisible: false,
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

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PixelWashEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [inspecting3D, setInspecting3D] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [touchNoticeDismissed, setTouchNoticeDismissed] = useState(false);

  const [folderLibrary, setFolderLibrary] = useState<FolderLibrary | null>(null);
  const [folderProgress, setFolderProgress] = useState<FolderProgressMap>(() =>
    loadFolderProgress(),
  );
  const [browserView, setBrowserView] = useState<'none' | 'towns' | 'levels'>('none');
  const [selectedTownName, setSelectedTownName] = useState<string | null>(null);
  const [levelPage, setLevelPage] = useState(0);

  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
  }, []);

  useEffect(() => {
    const coarse =
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
    setIsTouchDevice(coarse);
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new PixelWashEngine(
      mount,
      (snapshot) => {
        setHud(snapshot);
      },
      (town, filename, elapsedSec) => {
        setFolderProgress((prev) => recordFolderLevelSolved(prev, town, filename, elapsedSec));
      },
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const triggerFileUpload = () => {
    fileInputRef.current?.click();
  };

  const triggerFolderUpload = () => {
    folderInputRef.current?.click();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && engineRef.current) {
      engineRef.current.loadCustomImageFile(file);
      setBrowserView('none');
      setInspecting3D(false);
    }
    e.target.value = '';
  };

  const handleFolderChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const lib = parseImageFolderFiles(files);
      setFolderLibrary(lib);
      setFolderProgress(loadFolderProgress());
      setLevelPage(0);
      if (lib.towns.length === 1) {
        setSelectedTownName(lib.towns[0].name);
        setBrowserView('levels');
      } else {
        setSelectedTownName(null);
        setBrowserView('towns');
      }
      if (hud.mode !== 'title') {
        engineRef.current?.returnToMenu();
      }
    }
    e.target.value = '';
  };

  const playFolderLevel = (entry: FolderLevelEntry, town: FolderTown) => {
    if (!engineRef.current) return;
    const alreadySolved = Boolean(folderProgress[entry.key]?.solved);
    setSelectedTownName(town.name);
    setLevelPage(Math.floor((entry.levelNumber - 1) / LEVELS_PER_PAGE));
    setBrowserView('none');
    setInspecting3D(false);
    engineRef.current.loadFolderLevel(entry, town.levels.length, alreadySolved);
  };

  const playNextFolderLevel = () => {
    if (!folderLibrary || folderLibrary.towns.length === 0) return;
    const currentTownIdx = folderLibrary.towns.findIndex((t) => t.name === hud.folderTown);
    if (currentTownIdx === -1) {
      const firstTown = folderLibrary.towns[0];
      if (firstTown.levels.length > 0) playFolderLevel(firstTown.levels[0], firstTown);
      return;
    }
    const town = folderLibrary.towns[currentTownIdx];
    const nextIdx = hud.folderLevelNumber; // 1-based current === 0-based next
    if (nextIdx < town.levels.length) {
      playFolderLevel(town.levels[nextIdx], town);
      return;
    }
    // Wrap to first level of next non-empty town
    for (let offset = 1; offset <= folderLibrary.towns.length; offset++) {
      const nextTown = folderLibrary.towns[(currentTownIdx + offset) % folderLibrary.towns.length];
      if (nextTown.levels.length > 0) {
        playFolderLevel(nextTown.levels[0], nextTown);
        return;
      }
    }
  };

  const playRandomFolderLevel = (townOverride?: FolderTown) => {
    if (!folderLibrary || folderLibrary.totalLevels === 0) return;

    // Prefer the explicit town (from Level Select) or the currently active town during play
    const targetTown =
      townOverride ??
      (hud.isFolderLevel
        ? folderLibrary.towns.find((t) => t.name === hud.folderTown)
        : undefined);

    if (targetTown && targetTown.levels.length > 0) {
      const pool =
        hud.isFolderLevel &&
        hud.folderTown === targetTown.name &&
        targetTown.levels.length > 1
          ? targetTown.levels.filter((l) => l.levelNumber !== hud.folderLevelNumber)
          : targetTown.levels;
      if (pool.length > 0) {
        const pick = pool[Math.floor(Math.random() * pool.length)];
        playFolderLevel(pick, targetTown);
        return;
      }
    }

    // Fallback: random across entire folder library
    const all: Array<{ entry: FolderLevelEntry; town: FolderTown }> = [];
    for (const town of folderLibrary.towns) {
      for (const entry of town.levels) {
        all.push({ entry, town });
      }
    }
    if (all.length === 0) return;
    const filtered =
      hud.isFolderLevel && all.length > 1
        ? all.filter(
            (item) =>
              !(
                item.town.name === hud.folderTown &&
                item.entry.levelNumber === hud.folderLevelNumber
              ),
          )
        : all;
    const chosen = filtered[Math.floor(Math.random() * filtered.length)];
    playFolderLevel(chosen.entry, chosen.town);
  };

  const openFolderBrowserToCurrentTown = () => {
    if (!folderLibrary) return;
    const targetTownName =
      (hud.isFolderLevel && hud.folderTown) || selectedTownName || null;
    const townObj = targetTownName
      ? folderLibrary.towns.find((t) => t.name === targetTownName)
      : null;

    engineRef.current?.returnToMenu();
    setInspecting3D(false);

    if (townObj) {
      setSelectedTownName(townObj.name);
      if (hud.isFolderLevel && hud.folderTown === townObj.name && hud.folderLevelNumber > 0) {
        setLevelPage(Math.floor((hud.folderLevelNumber - 1) / LEVELS_PER_PAGE));
      }
      setBrowserView('levels');
    } else {
      setBrowserView('towns');
    }
  };

  const activeFolderRecord =
    hud.isFolderLevel && hud.folderTown && hud.revealName && hud.mode === 'revealed' && !hud.isPreviewReveal
      ? folderProgress[getFolderLevelKey(hud.folderTown, hud.revealName)]
      : undefined;

  // Circular SVG progress ring math
  const ringR = 26;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.min(100, Math.max(0, hud.cleanedPct)) / 100);

  const activeNozzle = NOZZLES[hud.nozzle];
  const showCrosshair =
    hud.mode === 'playing' &&
    (hud.pointerLocked || hud.pointerLockFailed);
  const stainBlocked = hud.targetIsStain && hud.nozzle !== 'fan15';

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

      {/* Hidden local folder input for Choose image folder (webkitdirectory) */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFolderChange}
      />

      {/* Image Loading Indicator */}
      {hud.folderLoading && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xl">
          Loading image…
        </div>
      )}

      {/* Folder/Image Load Error Notice */}
      {hud.folderError && (
        <div className="absolute top-14 left-1/2 z-50 flex w-[min(92vw,420px)] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          <span>{hud.folderError}</span>
          <button
            type="button"
            onClick={() => engineRef.current?.clearFolderError()}
            className="shrink-0 rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-bold hover:bg-white/30"
          >
            OK
          </button>
        </div>
      )}

      {/* Touch Device Notice */}
      {isTouchDevice && !touchNoticeDismissed && (
        <div className="absolute top-3 left-1/2 z-50 flex w-[min(92vw,420px)] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
          <span>Best played on desktop with keyboard and mouse</span>
          <button
            type="button"
            onClick={() => setTouchNoticeDismissed(true)}
            className="shrink-0 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/25"
          >
            OK
          </button>
        </div>
      )}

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
              border: `2px ${stainBlocked ? 'dashed' : 'solid'} ${
                stainBlocked
                  ? '#ef4444'
                  : hud.targetIsDirty
                    ? activeNozzle.color
                    : 'rgba(255,255,255,0.78)'
              }`,
              boxShadow: '0 0 0 1px rgba(15,23,42,0.45)',
              transform: `scale(${hud.isSpraying ? 1.12 : 1})`,
              opacity: hud.targetInRange ? 0.96 : 0.48,
            }}
          >
            <div
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: stainBlocked
                  ? '#ef4444'
                  : hud.targetIsDirty
                    ? activeNozzle.color
                    : '#ffffff',
                boxShadow: '0 0 3px rgba(15,23,42,0.75)',
              }}
            />
          </div>
        </div>
      )}

      {/* First-Time Stubborn Stain Nozzle Hint */}
      {hud.stainHintVisible && (
        <div className="pointer-events-none absolute bottom-16 left-1/2 z-30 -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-xl">
          Stubborn stain! Switch to <span className="text-red-400">15° Fan</span> (Key 1) to remove it.
        </div>
      )}

      {/* PAUSE MENU MODAL (Triggered by Esc, P, or Pause button) */}
      {hud.mode === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/42 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <div className="text-center">
              <div className="font-display text-2xl font-extrabold text-slate-900">Paused</div>
              <p className="mt-1 text-xs font-semibold text-slate-500">
                {hud.stageTitle} · {hud.arenaW}×{hud.arenaD}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-3 text-center">
              <div>
                <div className="font-mono-num text-base font-bold text-slate-900">
                  {hud.cleanedPct}%
                </div>
                <div className="text-[11px] font-semibold text-slate-500">Cleaned</div>
              </div>
              <div>
                <div className="font-mono-num text-base font-bold text-slate-900">
                  {hud.score.toLocaleString()}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">Score</div>
              </div>
              <div>
                <div className="font-mono-num text-base font-bold text-slate-900">
                  {formatTime(hud.elapsedSec)}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">Time</div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="font-display flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-5 py-3 text-base font-extrabold text-slate-900 shadow-sm transition-transform hover:scale-[1.02] hover:bg-amber-300 active:scale-95"
              >
                <Play className="h-4 w-4 fill-slate-900" />
                <span>Resume</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-slate-800 active:scale-95"
              >
                <Home className="h-4 w-4" />
                <span>Return to Main Menu</span>
              </button>

              {hud.isFolderLevel && folderLibrary && (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={openFolderBrowserToCurrentTown}
                    className="flex items-center justify-center gap-1 rounded-xl bg-sky-100 px-2 py-2 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-200"
                  >
                    <Grid2x2 className="h-3.5 w-3.5" />
                    <span>Levels</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => playRandomFolderLevel()}
                    className="flex items-center justify-center gap-1 rounded-xl bg-amber-100 px-2 py-2 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-200"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>Random</span>
                  </button>
                  <button
                    type="button"
                    onClick={playNextFolderLevel}
                    className="flex items-center justify-center gap-1 rounded-xl bg-emerald-100 px-2 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-200"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>Next</span>
                  </button>
                </div>
              )}

              <div className="mt-1 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.replayStage()}
                  className="flex items-center justify-center gap-1 rounded-xl bg-slate-100 px-2.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Restart</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  className="flex items-center justify-center gap-1 rounded-xl bg-slate-100 px-2.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200"
                >
                  {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{hud.muted ? 'Muted' : 'Sound'}</span>
                </button>
              </div>
            </div>

            <div className="mt-4 text-center text-[11px] font-medium text-slate-400">
              Press Esc or P to resume
            </div>
          </div>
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
            {/* Compact stage & filter bar */}
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-white/92 px-3 py-2 shadow-lg">
              {STAGE_PRESETS.map((st) => {
                const isSolved = hud.solvedStages.includes(st.id);
                const label = isSolved
                  ? `Stage ${st.stageNumber}: ${st.revealName}`
                  : `Stage ${st.stageNumber}`;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => engineRef.current?.selectPresetStage(st.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      !hud.isCustomImage && hud.stageId === st.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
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
            </div>

            {/* Primary CTA + Custom Image Upload + Image Folder */}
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

              <button
                type="button"
                onClick={triggerFolderUpload}
                className="flex items-center gap-2 rounded-2xl bg-white/95 px-5 py-3.5 text-sm font-bold text-slate-800 shadow-lg transition-all hover:bg-slate-50 active:scale-95"
              >
                <FolderOpen className="h-4 w-4 text-sky-600" />
                <span>Choose image folder</span>
              </button>

              {folderLibrary && (
                <button
                  type="button"
                  onClick={() => setBrowserView(selectedTownName ? 'levels' : 'towns')}
                  className="flex items-center gap-2 rounded-2xl bg-sky-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg transition-all hover:bg-sky-600 active:scale-95"
                >
                  <Grid2x2 className="h-4 w-4" />
                  <span>Browse Towns</span>
                </button>
              )}
            </div>

            <div className="rounded-xl bg-slate-900/78 px-4 py-1.5 text-xs font-medium text-white">
              WASD Move · Mouse Aim &amp; Wash · Space Jump · 1–3 Nozzle
            </div>
          </div>

          {/* Town Select / Paginated Level Select Browser */}
          {browserView !== 'none' && folderLibrary && (
            <FolderBrowser
              library={folderLibrary}
              progress={folderProgress}
              view={browserView}
              selectedTownName={selectedTownName}
              levelPage={levelPage}
              onSelectTown={(townName) => {
                setSelectedTownName(townName);
                setLevelPage(0);
                setBrowserView('levels');
              }}
              onBackToTowns={() => setBrowserView('towns')}
              onChangePage={(page) => setLevelPage(page)}
              onPlayLevel={playFolderLevel}
              onRandomLevel={playRandomFolderLevel}
              onChooseFolder={triggerFolderUpload}
              onClose={() => setBrowserView('none')}
            />
          )}
        </div>
      )}

      {/* ACTIVE PLAYING HUD (Rounded Mobile-Game Style, >= 85% unobstructed viewport) */}
      {(hud.mode === 'playing' || hud.mode === 'revealing') && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            {/* TOP LEFT: Circular Progress Meter */}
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

              <div className="flex flex-col pr-1">
                <span className="font-display text-xs font-extrabold tracking-wide text-slate-500">
                  CLEANED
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
                  <span className="whitespace-nowrap">Image</span>
                  <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all duration-150"
                      style={{ width: `${hud.imagePct}%` }}
                    />
                  </div>
                  <span className="font-mono-num w-8 text-right text-slate-900">{hud.imagePct}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap">Blocks</span>
                  <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-150"
                      style={{ width: `${hud.blocksPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num w-8 text-right text-slate-900">{hud.blocksPct}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap">Stains (Fan)</span>
                  <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-red-500 transition-all duration-150"
                      style={{ width: `${hud.stainsPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num w-8 text-right text-slate-900">{hud.stainsPct}%</span>
                </div>
              </div>
            </div>

            {/* TOP RIGHT: Nozzles, Filter Toggle, Upload, Preview Reveal, Mute */}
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
                  onClick={triggerFileUpload}
                  className="flex items-center gap-1.5 rounded-2xl bg-white/94 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-md transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-sky-600" />
                  <span>Upload Image</span>
                </button>

                <button
                  type="button"
                  onClick={() => engineRef.current?.previewReveal()}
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

                <button
                  type="button"
                  onClick={() => engineRef.current?.pauseGame()}
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/94 text-slate-700 shadow-md transition-colors hover:bg-slate-50"
                  aria-label="Pause game"
                  title="Pause (Esc / P)"
                >
                  <Pause className="h-4 w-4" />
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

      {/* BIRD'S-EYE REVEAL BANNER (Win vs non-winning Preview) */}
      {hud.mode === 'revealed' && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
          <div className="flex items-start justify-between">
            <div className="pointer-events-auto rounded-2xl bg-white/94 px-4 py-2.5 shadow-lg">
              <div className="flex items-center gap-2">
                {hud.isPreviewReveal ? (
                  <Eye className="h-4 w-4 text-sky-600" strokeWidth={2.5} />
                ) : (
                  <Check className="h-4 w-4 text-emerald-600" strokeWidth={3} />
                )}
                <span className="font-display text-sm font-extrabold text-slate-900">
                  {hud.isPreviewReveal ? 'Preview' : hud.revealName}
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

          {hud.isPreviewReveal ? (
            <div className="banner-rise pointer-events-auto absolute bottom-5 left-1/2 flex w-[min(540px,94vw)] flex-col items-center gap-3 rounded-3xl bg-white/96 px-6 py-4 shadow-2xl sm:flex-row sm:justify-between">
              <div>
                <h2 className="font-display text-xl font-extrabold leading-tight text-slate-900">
                  Preview
                </h2>
                <p className="font-mono-num text-xs font-semibold text-slate-500">
                  {hud.cleanedPct}% cleaned · {hud.score.toLocaleString()} pts ·{' '}
                  {formatTime(hud.elapsedSec)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInspecting3D(false);
                  engineRef.current?.exitPreviewReveal();
                }}
                className="font-display flex items-center gap-1.5 rounded-2xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-900 shadow-sm transition-transform hover:scale-[1.03] hover:bg-amber-300 active:scale-95 whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5 fill-slate-900" />
                <span>Back to Game</span>
              </button>
            </div>
          ) : (
            <div className="banner-rise pointer-events-auto absolute bottom-5 left-1/2 flex w-[min(780px,94vw)] flex-col items-center gap-3 rounded-3xl bg-white/96 px-6 py-4 shadow-2xl sm:flex-row sm:justify-between">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="min-w-0">
                  <h2 className="font-display truncate text-xl font-extrabold leading-tight text-slate-900">
                    {hud.isFolderLevel ? hud.revealName : 'Image Revealed!'}
                  </h2>
                  <p className="font-mono-num text-xs font-semibold text-slate-600">
                    {formatTime(hud.elapsedSec)} · {hud.cleanedPct}% CLEAN ·{' '}
                    {hud.score.toLocaleString()} pts
                    {activeFolderRecord ? ` · Best ${formatTime(activeFolderRecord.bestTimeSec)}` : ''}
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

                {hud.isFolderLevel && folderLibrary ? (
                  <>
                    <button
                      type="button"
                      onClick={openFolderBrowserToCurrentTown}
                      className="flex items-center gap-1.5 rounded-2xl bg-slate-100 px-3.5 py-2.5 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-200 whitespace-nowrap"
                    >
                      <Grid2x2 className="h-4 w-4 text-sky-600" />
                      <span>Levels</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => playRandomFolderLevel()}
                      className="flex items-center gap-1.5 rounded-2xl bg-sky-100 px-3.5 py-2.5 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-200 whitespace-nowrap"
                    >
                      <Shuffle className="h-4 w-4" />
                      <span>Random level</span>
                    </button>

                    <button
                      type="button"
                      onClick={playNextFolderLevel}
                      className="font-display flex items-center gap-1.5 rounded-2xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-900 shadow-sm transition-transform hover:scale-[1.03] hover:bg-amber-300 active:scale-95 whitespace-nowrap"
                    >
                      <SkipForward className="h-3.5 w-3.5 fill-slate-900" />
                      <span>Next level</span>
                    </button>
                  </>
                ) : (
                  <>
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
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
