import fs from 'node:fs';
import path from 'node:path';
import { DATA, LIBRARY_CONFIG_PATH, LIBRARY_DIR, ROOT } from '../paths.js';

export interface LibraryConfig {
  biblesPath: string;
  hymnsPath: string;
  songsPath: string;
}

const DEFAULTS: LibraryConfig = {
  biblesPath: 'data/library/bibles',
  hymnsPath: 'data/library/hymns',
  songsPath: 'data/library/songs',
};

function resolveUserPath(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return path.join(LIBRARY_DIR, 'bibles');
  if (path.isAbsolute(trimmed)) return trimmed;
  // 맥 앱 샌드박스는 앱 묶음 안에 쓰지 못합니다. 상대 경로는 쓰기 가능한 자료 폴더 기준으로 풉니다.
  const base = process.env.SMART_PRESENTER_DATA ? path.dirname(DATA) : ROOT;
  return path.resolve(base, trimmed);
}

export function defaultLibraryConfig(): LibraryConfig {
  return { ...DEFAULTS };
}

export function loadLibraryConfig(): LibraryConfig {
  fs.mkdirSync(DATA, { recursive: true });
  if (!fs.existsSync(LIBRARY_CONFIG_PATH)) {
    fs.writeFileSync(LIBRARY_CONFIG_PATH, JSON.stringify(DEFAULTS, null, 2), 'utf8');
    return defaultLibraryConfig();
  }
  try {
    const raw = JSON.parse(fs.readFileSync(LIBRARY_CONFIG_PATH, 'utf8')) as Partial<LibraryConfig>;
    return {
      biblesPath: String(raw.biblesPath || DEFAULTS.biblesPath),
      hymnsPath: String(raw.hymnsPath || DEFAULTS.hymnsPath),
      songsPath: String(raw.songsPath || DEFAULTS.songsPath),
    };
  } catch {
    return defaultLibraryConfig();
  }
}

export function saveLibraryConfig(next: Partial<LibraryConfig>): LibraryConfig {
  const current = loadLibraryConfig();
  const saved: LibraryConfig = {
    biblesPath: String(next.biblesPath || current.biblesPath),
    hymnsPath: String(next.hymnsPath || current.hymnsPath),
    songsPath: String(next.songsPath || current.songsPath),
  };
  fs.writeFileSync(LIBRARY_CONFIG_PATH, JSON.stringify(saved, null, 2), 'utf8');
  return saved;
}

export function resolvedLibraryPaths(config = loadLibraryConfig()): {
  bibles: string;
  hymns: string;
  songs: string;
} {
  return {
    bibles: resolveUserPath(config.biblesPath),
    hymns: resolveUserPath(config.hymnsPath),
    songs: resolveUserPath(config.songsPath),
  };
}
