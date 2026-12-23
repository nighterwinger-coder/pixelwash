import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FolderOpen,
  LockOpen,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getLibrarySolvedCount,
  getTownSolvedCount,
  type FolderLevelEntry,
  type FolderLibrary,
  type FolderProgressMap,
  type FolderTown,
} from '../game/folderLibrary';
import { formatTime } from '../game/types';

export const LEVELS_PER_PAGE = 48;

interface FolderBrowserProps {
  library: FolderLibrary;
  progress: FolderProgressMap;
  view: 'towns' | 'levels';
  selectedTownName: string | null;
  levelPage: number;
  onSelectTown: (townName: string) => void;
  onBackToTowns: () => void;
  onChangePage: (page: number) => void;
  onPlayLevel: (entry: FolderLevelEntry, town: FolderTown) => void;
  onRandomLevel: (town?: FolderTown) => void;
  onChooseFolder: () => void;
  onClose: () => void;
}

function SolvedLevelThumbnail({ file, alt }: { file: File; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  if (!url) {
    return <div className="aspect-[3/4] w-full rounded-xl bg-emerald-100/70" />;
  }

  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      className="aspect-[3/4] w-full rounded-xl object-cover shadow-sm"
    />
  );
}

export function FolderBrowser({
  library,
  progress,
  view,
  selectedTownName,
  levelPage,
  onSelectTown,
  onBackToTowns,
  onChangePage,
  onPlayLevel,
  onRandomLevel,
  onChooseFolder,
  onClose,
}: FolderBrowserProps) {
  const [pageJumpInput, setPageJumpInput] = useState('');

  const activeTown = useMemo(() => {
    if (view !== 'levels' || !selectedTownName) return null;
    return library.towns.find((t) => t.name === selectedTownName) ?? null;
  }, [library, view, selectedTownName]);

  const totalLibrarySolved = useMemo(
    () => getLibrarySolvedCount(library, progress),
    [library, progress],
  );

  const totalPages = activeTown ? Math.max(1, Math.ceil(activeTown.levels.length / LEVELS_PER_PAGE)) : 1;
  const clampedPage = Math.min(Math.max(0, levelPage), totalPages - 1);
  const pageStart = clampedPage * LEVELS_PER_PAGE;
  const pageEnd = activeTown ? Math.min(activeTown.levels.length, pageStart + LEVELS_PER_PAGE) : 0;
  const visibleLevels = activeTown ? activeTown.levels.slice(pageStart, pageEnd) : [];

  const activeTownSolved = useMemo(
    () => (activeTown ? getTownSolvedCount(activeTown, progress) : 0),
    [activeTown, progress],
  );

  const handlePageJump = (e: FormEvent) => {
    e.preventDefault();
    const num = parseInt(pageJumpInput, 10);
    if (!Number.isNaN(num)) {
      const target = Math.min(Math.max(1, num), totalPages) - 1;
      onChangePage(target);
    }
    setPageJumpInput('');
  };

  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-[#0c2345]/58 p-3 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#1d4e9b] px-5 py-4 text-white">
          <div className="flex min-w-0 items-center gap-3">
            {view === 'levels' && activeTown ? (
              <button
                type="button"
                onClick={onBackToTowns}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-white/25 whitespace-nowrap"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Towns</span>
              </button>
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-amber-300">
                <FolderOpen className="h-5 w-5" />
              </div>
            )}

            <div className="min-w-0">
              <h2 className="font-display truncate text-xl font-extrabold text-white">
                {view === 'levels' && activeTown ? activeTown.name : library.rootName}
              </h2>
              <p className="font-mono-num text-xs font-semibold text-blue-100">
                {view === 'levels' && activeTown
                  ? `${activeTownSolved} / ${activeTown.levels.length} solved · All unlocked`
                  : `${library.towns.length} ${library.towns.length === 1 ? 'town' : 'towns'} · ${totalLibrarySolved} / ${library.totalLevels} solved`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onRandomLevel(activeTown ?? undefined)}
              disabled={library.totalLevels === 0}
              className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-900 transition-colors hover:bg-amber-300 disabled:opacity-50 whitespace-nowrap"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Random level</span>
            </button>

            <button
              type="button"
              onClick={onChooseFolder}
              className="flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-white/25 whitespace-nowrap"
            >
              <FolderOpen className="h-3.5 w-3.5 text-amber-300" />
              <span>Change folder</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white transition-colors hover:bg-white/25"
              aria-label="Close folder browser"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          {library.totalLevels === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <FolderOpen className="h-6 w-6" />
              </div>
              <p className="font-display mt-3 text-lg font-extrabold text-slate-800">
                No images found
              </p>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Pick a folder containing town subfolders with image files (.jpg, .png, .webp, etc.).
              </p>
              <button
                type="button"
                onClick={onChooseFolder}
                className="mt-4 rounded-2xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-900 hover:bg-amber-300"
              >
                Choose image folder
              </button>
            </div>
          ) : view === 'towns' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {library.towns.map((town) => {
                const solved = getTownSolvedCount(town, progress);
                const pct = town.levels.length > 0 ? Math.round((solved / town.levels.length) * 100) : 0;
                const allDone = town.levels.length > 0 && solved === town.levels.length;
                return (
                  <button
                    key={town.name}
                    type="button"
                    onClick={() => onSelectTown(town.name)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all hover:scale-[1.01] hover:shadow-md active:scale-[0.99] ${
                      allDone
                        ? 'border-emerald-200 bg-emerald-50'
                        : 'border-slate-200 bg-slate-50 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display truncate text-base font-extrabold text-slate-900">
                        {town.name}
                      </span>
                      {allDone ? (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      ) : (
                        <span className="font-mono-num shrink-0 text-xs font-bold text-slate-500">
                          {pct}%
                        </span>
                      )}
                    </div>

                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span className="font-mono-num">
                          {solved} / {town.levels.length} solved
                        </span>
                        <span className="text-sky-600">Open →</span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className={`h-full rounded-full transition-all ${
                            allDone ? 'bg-emerald-500' : 'bg-sky-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : activeTown ? (
            <div className="grid grid-flow-row-dense grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
              {visibleLevels.map((entry) => {
                const record = progress[entry.key];
                const solved = Boolean(record?.solved);
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => onPlayLevel(entry, activeTown)}
                    title={solved ? entry.filename : `Level ${entry.levelNumber}`}
                    className={`flex flex-col items-center justify-between rounded-2xl border px-2 py-2.5 text-center transition-all hover:scale-[1.03] hover:shadow-md active:scale-95 ${
                      solved
                        ? 'row-span-2 min-h-[164px] border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                        : 'min-h-[78px] border-slate-200 bg-slate-50 hover:border-sky-300 hover:bg-sky-50'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between text-[11px] font-bold">
                      <span className="font-mono-num text-slate-500">#{entry.levelNumber}</span>
                      {solved ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={3} />
                      ) : (
                        <LockOpen className="h-3 w-3 text-slate-300" />
                      )}
                    </div>

                    {solved ? (
                      <div className="mt-1.5 flex w-full flex-1 flex-col items-center justify-between gap-1.5">
                        <SolvedLevelThumbnail file={entry.file} alt={entry.filename} />
                        <div className="w-full">
                          <div className="w-full truncate text-[10px] font-bold text-slate-800">
                            {entry.filename}
                          </div>
                          <div className="font-mono-num text-[10px] font-semibold text-emerald-700">
                            {formatTime(record.bestTimeSec)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 text-slate-300" />
                        <div className="text-[10px] font-semibold text-slate-400">Mystery</div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Pagination Footer (Level Select only) */}
        {view === 'levels' && activeTown && activeTown.levels.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <span className="font-mono-num text-xs font-semibold text-slate-600">
              Showing {pageStart + 1}–{pageEnd} of {activeTown.levels.length}
            </span>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangePage(0)}
                  disabled={clampedPage === 0}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm hover:bg-slate-100 disabled:opacity-40"
                  aria-label="First page"
                >
                  <ChevronsLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangePage(clampedPage - 1)}
                  disabled={clampedPage === 0}
                  className="flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Prev</span>
                </button>

                <span className="font-mono-num px-2 text-xs font-bold text-slate-700">
                  Page {clampedPage + 1} / {totalPages}
                </span>

                <button
                  type="button"
                  onClick={() => onChangePage(clampedPage + 1)}
                  disabled={clampedPage >= totalPages - 1}
                  className="flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-100 disabled:opacity-40"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangePage(totalPages - 1)}
                  disabled={clampedPage >= totalPages - 1}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-700 shadow-sm hover:bg-slate-100 disabled:opacity-40"
                  aria-label="Last page"
                >
                  <ChevronsRight className="h-4 w-4" />
                </button>

                <form onSubmit={handlePageJump} className="ml-2 flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={totalPages}
                    value={pageJumpInput}
                    onChange={(e) => setPageJumpInput(e.target.value)}
                    placeholder="Go"
                    className="font-mono-num h-8 w-14 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 outline-none focus:border-sky-400"
                    aria-label="Jump to page number"
                  />
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
