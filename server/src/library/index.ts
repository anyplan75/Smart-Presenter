import fs from 'node:fs';
import path from 'node:path';
import { searchBible, type BibleHit } from '../bibles.js';
import { parseLyrics } from '../slides.js';
import { similarity } from '../ai/similarity.js';
import { decodeText } from './decode.js';
import { loadLibraryConfig, resolvedLibraryPaths, saveLibraryConfig, type LibraryConfig } from './config.js';
import { ensureLibrarySamples } from './samples.js';

export interface HymnEntry {
  id: string;
  number: number | null;
  title: string;
  file: string;
  text: string;
}

export interface SongEntry {
  id: string;
  title: string;
  file: string;
  text: string;
}

export interface LibraryIndex {
  scannedAt: number;
  hymns: HymnEntry[];
  songs: SongEntry[];
  bibleFiles: string[];
}

let index: LibraryIndex = { scannedAt: 0, hymns: [], songs: [], bibleFiles: [] };

function listFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => exts.includes(path.extname(name).toLowerCase()))
    .filter((name) => fs.statSync(path.join(dir, name)).isFile());
}

function hymnNumber(file: string, text: string): number | null {
  const fromName = file.match(/(\d+)\s*장/) || file.match(/찬송가\s*(\d+)/) || file.match(/^(\d+)/);
  if (fromName) return Number(fromName[1]);
  const first = text.split('\n').map((line) => line.trim()).find(Boolean) || '';
  const fromFirst = first.match(/(\d+)\s*장/) || first.match(/찬송(?:가)?\s*(\d+)/);
  if (fromFirst) return Number(fromFirst[1]);
  const fromText = text.match(/(\d+)\s*장/);
  return fromText ? Number(fromText[1]) : null;
}

function foldName(value: string): string {
  // 한글은 \\W 에 들어가므로, 글자와 숫자만 남기고 공백·기호만 뺍니다.
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

function hymnTitle(file: string, number: number | null): string {
  const base = file.replace(/\.[^.]+$/, '');
  if (number) return `${base}`;
  return base;
}

function readTextFile(dir: string, name: string): string {
  return decodeText(fs.readFileSync(path.join(dir, name)));
}

export function scanLibrary(): LibraryIndex {
  ensureLibrarySamples();
  const paths = resolvedLibraryPaths();
  const hymns: HymnEntry[] = [];
  for (const file of listFiles(paths.hymns, ['.txt'])) {
    const text = readTextFile(paths.hymns, file);
    const number = hymnNumber(file, text);
    hymns.push({
      id: `hymn-${file}`,
      number,
      title: hymnTitle(file, number),
      file,
      text,
    });
  }
  const songs: SongEntry[] = [];
  for (const file of listFiles(paths.songs, ['.txt'])) {
    const title = file.replace(/\.[^.]+$/, '');
    songs.push({
      id: `song-${file}`,
      title,
      file,
      text: readTextFile(paths.songs, file),
    });
  }
  const bibleFiles = [
    ...listFiles(paths.bibles, ['.json', '.txt']),
    ...listFiles(path.join(paths.bibles), ['.JSON']),
  ];
  index = { scannedAt: Date.now(), hymns, songs, bibleFiles };
  return getLibraryIndex();
}

export function getLibraryIndex(): LibraryIndex {
  if (!index.scannedAt) scanLibrary();
  return {
    scannedAt: index.scannedAt,
    hymns: index.hymns.map((row) => ({ ...row })),
    songs: index.songs.map((row) => ({ ...row })),
    bibleFiles: [...index.bibleFiles],
  };
}

export function libraryStatus() {
  const config = loadLibraryConfig();
  const current = getLibraryIndex();
  return {
    config,
    paths: resolvedLibraryPaths(config),
    hymnCount: current.hymns.length,
    songCount: current.songs.length,
    bibleFiles: current.bibleFiles,
    scannedAt: current.scannedAt,
  };
}

export function updateLibraryConfig(next: Partial<LibraryConfig>) {
  saveLibraryConfig(next);
  return scanLibrary() && libraryStatus();
}

export function findHymn(query: string): HymnEntry | null {
  const q = query.trim();
  if (!q) return null;
  const current = getLibraryIndex();
  const num = q.match(/(\d+)\s*장/) || q.match(/찬송(?:가)?\s*(\d+)/) || q.match(/^(\d+)$/);
  if (num) {
    const n = Number(num[1]);
    const hit = current.hymns.find((row) => row.number === n);
    if (hit) return hit;
  }
  const needle = q.replace(/\s/g, '');
  return (
    current.hymns.find((row) => row.title.replace(/\s/g, '').includes(needle) || needle.includes(row.title.replace(/\s/g, ''))) ||
    null
  );
}

export function findSong(query: string): SongEntry | null {
  const q = foldName(query);
  if (!q) return null;
  const current = getLibraryIndex();
  const exact = current.songs.find((row) => foldName(row.title) === q);
  if (exact) return exact;
  let best: SongEntry | null = null;
  let score = 0;
  for (const row of current.songs) {
    const name = foldName(row.title);
    if (!name) continue;
    if (name.includes(q) || q.includes(name)) {
      const next = Math.max(similarity(q, name), 0.8);
      if (next > score) {
        score = next;
        best = row;
      }
      continue;
    }
    const next = similarity(q, name);
    if (next > score) {
      score = next;
      best = row;
    }
  }
  return score >= 0.55 ? best : null;
}

export function searchLibrary(query: string): {
  hymns: HymnEntry[];
  songs: SongEntry[];
  bibles: BibleHit[];
} {
  const q = query.trim();
  if (!q) return { hymns: [], songs: [], bibles: [] };
  const current = getLibraryIndex();
  const needle = q.toLowerCase();
  const hymnHit = findHymn(q);
  const hymns = current.hymns.filter(
    (row) =>
      row === hymnHit ||
      row.title.toLowerCase().includes(needle) ||
      row.text.toLowerCase().includes(needle) ||
      String(row.number || '').includes(q),
  );
  const folded = foldName(q);
  const songs = current.songs.filter((row) => {
    const name = foldName(row.title);
    // 공백·기호를 뺀 파일명으로도 찾습니다. 예: 샘플찬양 → 샘플 찬양
    return (
      row.title.toLowerCase().includes(needle) ||
      row.text.toLowerCase().includes(needle) ||
      (folded.length > 0 && (name.includes(folded) || folded.includes(name)))
    );
  });
  return { hymns: hymns.slice(0, 20), songs: songs.slice(0, 20), bibles: searchBible(q) };
}

export function hymnSlides(entry: HymnEntry) {
  return parseLyrics(entry.text);
}

export function songSlides(entry: SongEntry) {
  return parseLyrics(entry.text);
}
