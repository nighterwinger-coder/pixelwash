import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Box,
  Check,
  Droplets,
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
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { FolderBrowser, LEVELS_PER_PAGE } from './components/FolderBrowser';
import { MenuBackdrop } from './components/MenuBackdrop';
import { PixelWashEngine } from './game/PixelWashEngine';
import { renderPresetArtwork } from './game/imageProcessor';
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

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PixelWashEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [inspecting3D, setInspecting3D] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [touchNoticeDismissed, setTouchNoticeDismissed] = useState(false);

  const [menuPanel, setMenuPanel] = useState<'none' | 'stages' | 'settings'>('none');

  const solvedStagesKey = hud.solvedStages.join(',');
  const solvedStageThumbs = useMemo(() => {
    const map: Record<string, string> = {};
    if (!solvedStagesKey) return map;
    for (const id of solvedStagesKey.split(',')) {
      const preset = STAGE_PRESETS.find((s) => s.id === id);
      if (!preset) continue;
      const prepared = renderPresetArtwork(preset.id);
      map[preset.id] = prepared.originalCanvas.toDataURL('image/jpeg', 0.82);
      prepared.originalCanvas.width = 0;
      prepared.originalCanvas.height = 0;
    }
    return map;
  }, [solvedStagesKey]);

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
    setMenuPanel('none');
    fileInputRef.current?.click();
  };

  const triggerFolderUpload = () => {
    setMenuPanel('none');
    folderInputRef.current?.click();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && engineRef.current) {
      engineRef.current.loadCustomImageFile(file);
      setBrowserView('none');
      setMenuPanel('none');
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
      setMenuPanel('none');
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
    setMenuPanel('none');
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
    const nextIdx = hud.folderLevelNumber;
    if (nextIdx < town.levels.length) {
      playFolderLevel(town.levels[nextIdx], town);
      return;
    }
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
    setMenuPanel('none');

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

  const handleFolderMenuClick = () => {
    setMenuPanel('none');
    if (folderLibrary && folderLibrary.totalLevels > 0) {
      setBrowserView(selectedTownName ? 'levels' : 'towns');
    } else {
      triggerFolderUpload();
    }
  };

  const activeFolderRecord =
    hud.isFolderLevel &&
    hud.folderTown &&
    hud.revealName &&
    hud.mode === 'revealed' &&
    !hud.isPreviewReveal
      ? folderProgress[getFolderLevelKey(hud.folderTown, hud.revealName)]
      : undefined;

  // Circular SVG progress ring math (matching PowerWash top-left HUD ring)
  const ringR = 29;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - Math.min(100, Math.max(0, hud.cleanedPct)) / 100);

  const activeNozzle = NOZZLES[hud.nozzle];
  const showCrosshair =
    hud.mode === 'playing' && (hud.pointerLocked || hud.pointerLockFailed);
  const stainBlocked = hud.targetIsStain && hud.nozzle !== 'fan15';

  const renderNozzleIcon = (id: NozzleId) => {
    if (id === 'fan15') return <Wind className="h-5 w-5" strokeWidth={2.2} />;
    if (id === 'wide40') return <Droplets className="h-6 w-6" strokeWidth={2.2} />;
    return <Sparkles className="h-5 w-5" strokeWidth={2.2} />;
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#2f7ac7] text-slate-900">
      {/* Isolated Full-Viewport WebGL Mount */}
      <div
        ref={canvasMountRef}
        className={`absolute inset-0 h-full w-full ${
          hud.mode === 'playing' && hud.pointerLocked ? 'cursor-none' : 'cursor-default'
        }`}
      />

      {/* Hidden local file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFolderChange}
      />

      {/* Image Loading Indicator */}
      {hud.folderLoading && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#1d4e9b] px-4 py-2 text-xs font-bold text-white shadow-xl">
          Loading image…
        </div>
      )}

      {/* Folder/Image Load Error Notice */}
      {hud.folderError && (
        <div className="absolute top-14 left-1/2 z-50 flex w-[min(92vw,420px)] -translate-x-1/2 items-center justify-between gap-3 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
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
        <div className="absolute top-3 left-1/2 z-50 flex w-[min(92vw,420px)] -translate-x-1/2 items-center justify-between gap-3 rounded-xl bg-[#153a75] px-4 py-2.5 text-xs font-semibold text-white shadow-xl">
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
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#1d4e9b] p-6">
          <div className="max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl">
            <h2 className="font-display text-xl font-bold text-slate-900">3D View Unavailable</h2>
            <p className="mt-2 text-sm text-slate-600">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* First-Person Center Double-Ring Crosshair Reticle */}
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
                    ? '#facc15'
                    : 'rgba(255,255,255,0.88)'
              }`,
              boxShadow: '0 0 0 1px rgba(15,23,42,0.45), inset 0 0 0 1px rgba(15,23,42,0.28)',
              transform: `scale(${hud.isSpraying ? 1.12 : 1})`,
              opacity: hud.targetInRange ? 0.96 : 0.55,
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
        <div className="pointer-events-none absolute bottom-20 left-1/2 z-30 -translate-x-1/2 rounded-xl bg-[#153a75] px-4 py-2 text-xs font-bold text-white shadow-xl">
          Stubborn stain — switch to <span className="text-amber-300">15° Fan</span> (Key 1).
        </div>
      )}

      {/* START MENU (Matches reference wash-bay backdrop + clean stacked right-side menu) */}
      {hud.mode === 'title' && (
        <div className="absolute inset-0 z-20 overflow-hidden bg-gradient-to-br from-[#2b74c7] via-[#4a9ae3] to-[#7cbce8]">
          <MenuBackdrop />

          {/* Subtle right-side contrast scrim only where text floats over sky */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-full bg-gradient-to-l from-[#10305e]/42 via-[#10305e]/16 to-transparent sm:w-[58%]"
          />

          {/* Right-side stacked menu with title positioned higher in the sky */}
          <div className="pointer-events-none absolute inset-0 flex items-start justify-center px-6 pt-[12vh] sm:justify-end sm:pt-[15vh] sm:pr-[9vw] md:pr-[12vw]">
            <div className="pointer-events-auto flex flex-col items-center">
              <h1 className="font-display menu-text-shadow text-4xl font-extrabold tracking-[0.14em] text-white whitespace-nowrap sm:text-5xl">
                PIXEL WASH
              </h1>

              <nav
                aria-label="Main menu"
                className="mt-10 flex flex-col items-center gap-2.5 sm:mt-16 sm:gap-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuPanel('none');
                    setBrowserView('none');
                    engineRef.current?.startGame();
                  }}
                  className="menu-item-btn menu-text-shadow font-display text-base font-bold tracking-[0.22em] text-white uppercase whitespace-nowrap focus:outline-none sm:text-lg"
                >
                  Play
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBrowserView('none');
                    setMenuPanel('stages');
                  }}
                  className="menu-item-btn menu-text-shadow font-display text-base font-bold tracking-[0.22em] text-white uppercase whitespace-nowrap focus:outline-none sm:text-lg"
                >
                  Stages
                </button>

                <button
                  type="button"
                  onClick={handleFolderMenuClick}
                  className="menu-item-btn menu-text-shadow font-display text-base font-bold tracking-[0.22em] text-white uppercase whitespace-nowrap focus:outline-none sm:text-lg"
                >
                  Folder Levels
                </button>

                <button
                  type="button"
                  onClick={triggerFileUpload}
                  className="menu-item-btn menu-text-shadow font-display text-base font-bold tracking-[0.22em] text-white uppercase whitespace-nowrap focus:outline-none sm:text-lg"
                >
                  Upload
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBrowserView('none');
                    setMenuPanel('settings');
                  }}
                  className="menu-item-btn menu-text-shadow font-display text-base font-bold tracking-[0.22em] text-amber-300 uppercase whitespace-nowrap focus:outline-none sm:text-lg"
                >
                  Settings
                </button>
              </nav>
            </div>
          </div>

          {/* Stages Picker Modal */}
          {menuPanel === 'stages' && (
            <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[#0c2345]/55 p-4">
              <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
                <div className="flex items-center justify-between bg-[#1d4e9b] px-5 py-4 text-white">
                  <h2 className="font-display text-lg font-extrabold tracking-wide">Stages</h2>
                  <button
                    type="button"
                    onClick={() => setMenuPanel('none')}
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25"
                    aria-label="Close stages"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-5">
                  <div className="flex flex-col gap-2.5">
                    {STAGE_PRESETS.map((st) => {
                      const isSolved = hud.solvedStages.includes(st.id);
                      const isSelected = !hud.isCustomImage && hud.stageId === st.id;
                      const label = isSolved
                        ? `Stage ${st.stageNumber} · ${st.revealName}`
                        : `Stage ${st.stageNumber}`;
                      const thumbUrl = isSolved ? solvedStageThumbs[st.id] : undefined;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            engineRef.current?.selectPresetStage(st.id);
                            engineRef.current?.startGame(false);
                            setMenuPanel('none');
                          }}
                          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all ${
                            isSelected
                              ? 'border-[#1d4e9b] bg-[#1d4e9b]/8 text-[#153a75]'
                              : isSolved
                                ? 'border-emerald-200 bg-emerald-50 text-slate-800 hover:border-emerald-300 hover:bg-emerald-100/70'
                                : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#1d4e9b]/50 hover:bg-white'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {thumbUrl && (
                              <img
                                src={thumbUrl}
                                alt={st.revealName}
                                className="aspect-[3/4] w-12 shrink-0 rounded-xl object-cover shadow-sm"
                              />
                            )}
                            <span className="font-display truncate text-sm font-extrabold">{label}</span>
                          </div>
                          {isSolved ? (
                            <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-600">
                              <Check className="h-4 w-4" strokeWidth={3} />
                              <span>Solved</span>
                            </span>
                          ) : (
                            <span className="shrink-0 text-xs font-semibold text-slate-400">Play →</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="text-xs font-bold text-slate-500">Wash Style</div>
                    <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                      {FILTER_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => engineRef.current?.setFilterMode(opt.id)}
                          className={`rounded-lg px-2.5 py-2 text-xs font-bold transition-colors ${
                            hud.filterMode === opt.id
                              ? 'bg-[#1d4e9b] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Settings Modal */}
          {menuPanel === 'settings' && (
            <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[#0c2345]/55 p-4">
              <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
                <div className="flex items-center justify-between bg-[#1d4e9b] px-5 py-4 text-white">
                  <h2 className="font-display text-lg font-extrabold tracking-wide">Settings</h2>
                  <button
                    type="button"
                    onClick={() => setMenuPanel('none')}
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 hover:bg-white/25"
                    aria-label="Close settings"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-5 p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-slate-900">Sound Effects</div>
                      <div className="text-xs text-slate-500">Water spray &amp; nozzle clicks</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleMute()}
                      className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                        hud.muted
                          ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                          : 'bg-[#1d4e9b] text-white hover:bg-[#153a75]'
                      }`}
                    >
                      {hud.muted ? (
                        <>
                          <VolumeX className="h-4 w-4" />
                          <span>Muted</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-4 w-4" />
                          <span>On</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="border-t border-slate-100 pt-4">
                    <div className="text-sm font-bold text-slate-900">Wash Style</div>
                    <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                      {FILTER_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => engineRef.current?.setFilterMode(opt.id)}
                          className={`rounded-lg px-2.5 py-2 text-xs font-bold transition-colors ${
                            hud.filterMode === opt.id
                              ? 'bg-[#1d4e9b] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-4">
                    <div className="text-sm font-bold text-slate-900">Local Image Folder</div>
                    <p className="mt-1 text-xs text-slate-500">
                      Pick a folder of town subfolders to play your own images offline.
                    </p>
                    <button
                      type="button"
                      onClick={triggerFolderUpload}
                      className="mt-2.5 flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200"
                    >
                      <FolderOpen className="h-4 w-4 text-[#1d4e9b]" />
                      <span>Choose image folder</span>
                    </button>
                  </div>

                  <div className="border-t border-slate-100 pt-4 text-xs text-slate-500">
                    <div className="font-bold text-slate-700">Controls</div>
                    <p className="mt-1">
                      WASD Move · Mouse Aim &amp; Wash · Space Jump · 1–3 Nozzle · Alt Cursor · Esc/P Pause
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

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

      {/* PAUSE MENU MODAL */}
      {hud.mode === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0c2345]/52 p-4">
          <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="bg-[#1d4e9b] px-6 py-5 text-center text-white">
              <div className="font-display text-2xl font-extrabold tracking-wide">Paused</div>
              <p className="mt-0.5 truncate text-xs font-semibold text-blue-100">
                {hud.stageTitle} · {hud.arenaW}×{hud.arenaD}
              </p>
            </div>

            <div className="p-6">
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-100 p-3 text-center">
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
                  onClick={() => {
                    setMenuPanel('none');
                    setBrowserView('none');
                    engineRef.current?.returnToMenu();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1d4e9b] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#153a75] active:scale-95"
                >
                  <Home className="h-4 w-4" />
                  <span>Return to Main Menu</span>
                </button>

                {hud.isFolderLevel && folderLibrary && (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={openFolderBrowserToCurrentTown}
                      className="flex items-center justify-center gap-1 rounded-xl bg-slate-100 px-2 py-2 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-200"
                    >
                      <Grid2x2 className="h-3.5 w-3.5 text-[#1d4e9b]" />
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
                    {hud.muted ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                    <span>{hud.muted ? 'Muted' : 'Sound'}</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 text-center text-[11px] font-medium text-slate-400">
                Press Esc or P to resume
              </div>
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
                textShadow: '0 2px 6px rgba(15,23,42,0.55)',
              }}
            >
              <Sparkles className="h-4 w-4" strokeWidth={2.5} />
              <span>{p.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* ACTIVE PLAYING HUD (PowerWash royal-blue styling matching reference) */}
      {(hud.mode === 'playing' || hud.mode === 'revealing') && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            {/* TOP LEFT: Royal-Blue Circular Percentage Ring + Attached Progress Bar */}
            <div className="pointer-events-auto flex items-center">
              <div className="relative z-10 flex h-[74px] w-[74px] shrink-0 items-center justify-center rounded-full bg-[#1d4e9b] shadow-lg ring-2 ring-[#3c78d8]/60">
                <svg className="h-[68px] w-[68px] -rotate-90" viewBox="0 0 68 68">
                  <circle
                    cx="34"
                    cy="34"
                    r={ringR}
                    fill="none"
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="34"
                    cy="34"
                    r={ringR}
                    fill="none"
                    stroke={hud.cleanedPct >= 90 ? '#22c55e' : '#f59e0b'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-150"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="font-mono-num text-lg font-extrabold leading-none text-white">
                    {hud.cleanedPct}%
                  </span>
                </div>
              </div>

              <div className="-ml-5 flex flex-col rounded-r-full bg-[#1d4e9b]/94 py-2 pr-5 pl-8 shadow-lg">
                <div className="max-w-[230px] truncate font-display text-xs font-bold tracking-wide text-white sm:max-w-[290px]">
                  {hud.stageTitle}
                </div>
                <div className="mt-1.5 h-2 w-44 overflow-hidden rounded-full bg-[#102d5c] sm:w-56">
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${hud.cleanedPct}%`,
                      backgroundColor: hud.cleanedPct >= 90 ? '#22c55e' : '#f59e0b',
                    }}
                  />
                </div>
                <div className="mt-1 flex items-center gap-2 font-mono-num text-[10px] font-semibold text-blue-100">
                  <span>Img {hud.imagePct}%</span>
                  <span aria-hidden="true">·</span>
                  <span>Blocks {hud.blocksPct}%</span>
                  <span aria-hidden="true">·</span>
                  <span>Stains {hud.stainsPct}%</span>
                </div>
              </div>
            </div>

            {/* TOP RIGHT: Compact Royal-Blue Action Strip */}
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
              <div className="flex items-center gap-0.5 rounded-xl bg-[#1d4e9b]/94 p-1 shadow-lg">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => engineRef.current?.setFilterMode(opt.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                      hud.filterMode === opt.id
                        ? 'bg-amber-400 text-slate-900'
                        : 'text-blue-100 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.previewReveal()}
                className="flex items-center gap-1.5 rounded-xl bg-[#1d4e9b]/94 px-3 py-1.5 text-xs font-bold text-white shadow-lg transition-colors hover:bg-[#153a75] whitespace-nowrap"
              >
                <Eye className="h-3.5 w-3.5 text-amber-300" />
                <span>Preview</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1d4e9b]/94 text-white shadow-lg transition-colors hover:bg-[#153a75]"
                aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.pauseGame()}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1d4e9b]/94 text-white shadow-lg transition-colors hover:bg-[#153a75]"
                aria-label="Pause game"
                title="Pause (Esc / P)"
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Bottom Row: Subtle Hint & Radial Royal-Blue Nozzle Cluster */}
          <div className="flex items-end justify-between gap-4">
            <div className="rounded-xl bg-[#153a75]/86 px-3.5 py-1.5 text-[11px] font-semibold text-blue-50 shadow-md whitespace-nowrap">
              {hud.pointerLockFailed
                ? 'WASD Move · Space Jump · Drag Aim & Wash'
                : 'WASD Move · Space Jump · Mouse Aim & Wash · Alt Cursor · Esc Pause'}
            </div>

            {/* Bottom-right circular nozzle cluster echoing PowerWash tool wheel */}
            <div className="pointer-events-auto relative h-[132px] w-[144px] shrink-0">
              {/* 40° Wide (Primary top-right circle, Key 2) */}
              <button
                type="button"
                onClick={() => engineRef.current?.setNozzle('wide40')}
                title="40° Wide — Key 2"
                className={`absolute right-1 bottom-[56px] flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105 active:scale-95 ${
                  hud.nozzle === 'wide40'
                    ? 'bg-[#2b68c4] text-white ring-3 ring-amber-400'
                    : 'bg-[#1d4e9b]/92 text-blue-100 ring-1 ring-white/25 hover:bg-[#235bb3]'
                }`}
              >
                {renderNozzleIcon('wide40')}
                <span className="mt-0.5 text-[9px] font-extrabold tracking-wide">40°</span>
                <span className="absolute -top-1.5 -right-1 rounded bg-white px-1.5 py-0.5 font-mono-num text-[10px] font-bold leading-none text-[#153a75] shadow">
                  2
                </span>
              </button>

              {/* 15° Fan (Lower-right circle, Key 1) */}
              <button
                type="button"
                onClick={() => engineRef.current?.setNozzle('fan15')}
                title="15° Fan (Removes stubborn stains) — Key 1"
                className={`absolute right-2 bottom-0 flex h-[52px] w-[52px] flex-col items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105 active:scale-95 ${
                  hud.nozzle === 'fan15'
                    ? 'bg-[#2b68c4] text-white ring-3 ring-red-400'
                    : 'bg-[#1d4e9b]/92 text-blue-100 ring-1 ring-white/25 hover:bg-[#235bb3]'
                }`}
              >
                {renderNozzleIcon('fan15')}
                <span className="text-[9px] font-extrabold tracking-wide">15°</span>
                <span className="absolute -top-1 -right-1 rounded bg-white px-1.5 py-0.5 font-mono-num text-[10px] font-bold leading-none text-[#153a75] shadow">
                  1
                </span>
              </button>

              {/* Soap (Lower-left circle, Key 3) */}
              <button
                type="button"
                onClick={() => engineRef.current?.setNozzle('soap')}
                title="Soap (Extra-wide) — Key 3"
                className={`absolute right-[66px] bottom-2 flex h-[52px] w-[52px] flex-col items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105 active:scale-95 ${
                  hud.nozzle === 'soap'
                    ? 'bg-[#2b68c4] text-white ring-3 ring-amber-400'
                    : 'bg-[#1d4e9b]/92 text-blue-100 ring-1 ring-white/25 hover:bg-[#235bb3]'
                }`}
              >
                {renderNozzleIcon('soap')}
                <span className="text-[9px] font-extrabold tracking-wide">Soap</span>
                <span className="absolute -top-1 -left-1 rounded bg-white px-1.5 py-0.5 font-mono-num text-[10px] font-bold leading-none text-[#153a75] shadow">
                  3
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BIRD'S-EYE REVEAL BANNER (Win vs non-winning Preview) */}
      {hud.mode === 'revealed' && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="pointer-events-auto rounded-2xl bg-[#1d4e9b]/95 px-4 py-2.5 text-white shadow-lg">
              <div className="flex items-center gap-2">
                {hud.isPreviewReveal ? (
                  <Eye className="h-4 w-4 text-amber-300" strokeWidth={2.5} />
                ) : (
                  <Check className="h-4 w-4 text-emerald-300" strokeWidth={3} />
                )}
                <span className="font-display text-sm font-extrabold">
                  {hud.isPreviewReveal ? 'Preview' : hud.revealName}
                </span>
                <span className="text-blue-200">·</span>
                <span className="font-mono-num text-xs font-semibold text-blue-100">
                  {hud.arenaW}×{hud.arenaD}
                </span>
                <span className="text-blue-200">·</span>
                <span className="font-mono-num text-xs font-semibold text-blue-100">
                  {formatTime(hud.elapsedSec)}
                </span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-xl bg-[#1d4e9b]/95 p-1 shadow-lg">
                {REVEAL_STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => engineRef.current?.setRevealPreviewStyle(opt.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                      hud.revealPreviewStyle === opt.id
                        ? 'bg-amber-400 text-slate-900'
                        : 'text-blue-100 hover:bg-white/15 hover:text-white'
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
                className="flex items-center gap-1.5 rounded-xl bg-[#1d4e9b]/95 px-3.5 py-2 text-xs font-bold text-white shadow-lg transition-colors hover:bg-[#153a75] whitespace-nowrap"
              >
                <Box className="h-4 w-4 text-amber-300" />
                <span>{inspecting3D ? 'Top View' : '3D View'}</span>
              </button>
            </div>
          </div>

          {hud.isPreviewReveal ? (
            <div className="banner-rise pointer-events-auto absolute bottom-5 left-1/2 flex w-[min(540px,94vw)] flex-col items-center gap-3 rounded-3xl bg-white px-6 py-4 shadow-2xl sm:flex-row sm:justify-between">
              <div>
                <h2 className="font-display text-xl font-extrabold leading-tight text-[#153a75]">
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
            <div className="banner-rise pointer-events-auto absolute bottom-5 left-1/2 flex w-[min(780px,94vw)] flex-col items-center gap-3 rounded-3xl bg-white px-6 py-4 shadow-2xl sm:flex-row sm:justify-between">
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="min-w-0">
                  <h2 className="font-display truncate text-xl font-extrabold leading-tight text-[#153a75]">
                    {hud.isFolderLevel ? hud.revealName : 'Image Revealed!'}
                  </h2>
                  <p className="font-mono-num text-xs font-semibold text-slate-600">
                    {formatTime(hud.elapsedSec)} · {hud.cleanedPct}% CLEAN ·{' '}
                    {hud.score.toLocaleString()} pts
                    {activeFolderRecord
                      ? ` · Best ${formatTime(activeFolderRecord.bestTimeSec)}`
                      : ''}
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
                      <Grid2x2 className="h-4 w-4 text-[#1d4e9b]" />
                      <span>Levels</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => playRandomFolderLevel()}
                      className="flex items-center gap-1.5 rounded-2xl bg-[#1d4e9b]/12 px-3.5 py-2.5 text-xs font-bold text-[#153a75] transition-colors hover:bg-[#1d4e9b]/20 whitespace-nowrap"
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
                  <button
                    type="button"
                    onClick={() => {
                      setInspecting3D(false);
                      setMenuPanel('none');
                      setBrowserView('none');
                      engineRef.current?.returnToMenu();
                    }}
                    className="font-display flex items-center gap-1.5 rounded-2xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-900 shadow-sm transition-transform hover:scale-[1.03] hover:bg-amber-300 active:scale-95 whitespace-nowrap"
                  >
                    <Home className="h-3.5 w-3.5" />
                    <span>Main Menu</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
