export interface FolderLevelEntry {
  town: string;
  filename: string;
  file: File;
  /** 1-based index inside the town after natural sorting */
  levelNumber: number;
  /** Global collision-free key for localStorage progress tracking */
  key: string;
}

export interface FolderTown {
  name: string;
  levels: FolderLevelEntry[];
}

export interface FolderLibrary {
  rootName: string;
  towns: FolderTown[];
  totalLevels: number;
}

export interface FolderLevelRecord {
  solved: true;
  bestTimeSec: number;
}

export type FolderProgressMap = Record<string, FolderLevelRecord>;

export const FOLDER_PROGRESS_STORAGE_KEY = 'pixelwash_folder_progress_v1';

const NATURAL_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'bmp',
  'avif',
  'jfif',
  'svg',
  'tif',
  'tiff',
]);

function isImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) {
    return true;
  }
  const dotIdx = file.name.lastIndexOf('.');
  if (dotIdx === -1) return false;
  const ext = file.name.slice(dotIdx + 1).toLowerCase();
  return IMAGE_EXTENSIONS.has(ext);
}

export function getFolderLevelKey(town: string, filename: string): string {
  return JSON.stringify([town, filename]);
}

/**
 * Parses a <input type="file" webkitdirectory> selection into towns and levels.
 * Keeps raw File references only—zero decoding or thumbnail generation happens here,
 * so folders with 1,700+ images parse in a few milliseconds.
 */
export function parseImageFolderFiles(files: FileList | File[]): FolderLibrary {
  const townMap = new Map<string, FolderLevelEntry[]>();
  let rootName = 'Image Folder';

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (!isImageFile(file)) continue;

    const rawRel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const parts = rawRel.split('/').filter(Boolean);

    let town: string;
    let filename: string;
    if (parts.length >= 3) {
      rootName = parts[0];
      town = parts.slice(1, -1).join('/');
      filename = parts[parts.length - 1];
    } else if (parts.length === 2) {
      rootName = parts[0];
      town = parts[0];
      filename = parts[1];
    } else {
      town = rootName;
      filename = file.name;
    }

    let list = townMap.get(town);
    if (!list) {
      list = [];
      townMap.set(town, list);
    }
    list.push({
      town,
      filename,
      file,
      levelNumber: 0,
      key: getFolderLevelKey(town, filename),
    });
  }

  const towns: FolderTown[] = Array.from(townMap.entries())
    .sort(([a], [b]) => NATURAL_COLLATOR.compare(a, b))
    .map(([name, levels]) => {
      levels.sort((a, b) => NATURAL_COLLATOR.compare(a.filename, b.filename));
      levels.forEach((entry, idx) => {
        entry.levelNumber = idx + 1;
      });
      return { name, levels };
    });

  const totalLevels = towns.reduce((sum, t) => sum + t.levels.length, 0);
  return { rootName, towns, totalLevels };
}

export function loadFolderProgress(): FolderProgressMap {
  try {
    const raw = window.localStorage.getItem(FOLDER_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const clean: FolderProgressMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (
        val &&
        typeof val === 'object' &&
        (val as { solved?: unknown }).solved === true
      ) {
        const rawTime = Number((val as { bestTimeSec?: unknown }).bestTimeSec);
        clean[key] = {
          solved: true,
          bestTimeSec: Number.isFinite(rawTime) && rawTime >= 0 ? Math.floor(rawTime) : 0,
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveFolderProgress(progress: FolderProgressMap): void {
  try {
    window.localStorage.setItem(FOLDER_PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function recordFolderLevelSolved(
  progress: FolderProgressMap,
  town: string,
  filename: string,
  timeSec: number,
): FolderProgressMap {
  const key = getFolderLevelKey(town, filename);
  const safeTime = Math.max(0, Math.floor(timeSec));
  const existing = progress[key];
  const bestTimeSec =
    existing && existing.solved ? Math.min(existing.bestTimeSec, safeTime) : safeTime;
  const next: FolderProgressMap = {
    ...progress,
    [key]: { solved: true, bestTimeSec },
  };
  saveFolderProgress(next);
  return next;
}

export function getTownSolvedCount(town: FolderTown, progress: FolderProgressMap): number {
  let count = 0;
  for (let i = 0; i < town.levels.length; i++) {
    if (progress[town.levels[i].key]?.solved) count++;
  }
  return count;
}

export function getLibrarySolvedCount(library: FolderLibrary, progress: FolderProgressMap): number {
  let count = 0;
  for (let i = 0; i < library.towns.length; i++) {
    count += getTownSolvedCount(library.towns[i], progress);
  }
  return count;
}
