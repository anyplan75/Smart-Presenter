import fs from 'node:fs';
import path from 'node:path';
import { CUE_DIR } from './paths.js';
import type { CueSheet } from './protocol.js';
import { newId } from './slides.js';
import { DEFAULT_GLOBAL_STYLE, normalizeGlobalStyle } from './style.js';

export function ensureCueDir(): void {
  fs.mkdirSync(CUE_DIR, { recursive: true });
}

export function safeCueName(name: string): string | null {
  const cleaned = name.replace(/[\\/]/g, '').trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return null;
  return cleaned.replace(/\.json$/i, '');
}

function fileOf(name: string): string {
  return path.join(CUE_DIR, `${name}.json`);
}

export function listCuesheets(): string[] {
  ensureCueDir();
  return fs
    .readdirSync(CUE_DIR)
    .filter((name) => name.toLowerCase().endsWith('.json'))
    .map((name) => name.replace(/\.json$/i, ''));
}

export function loadCuesheet(name: string): CueSheet | null {
  const safe = safeCueName(name);
  if (!safe) return null;
  const file = fileOf(safe);
  if (!fs.existsSync(file)) return null;
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as CueSheet;
  if (!data || !Array.isArray(data.items)) return null;
  return {
    name: data.name || safe,
    items: data.items,
    globalStyle: normalizeGlobalStyle(data.globalStyle || DEFAULT_GLOBAL_STYLE),
  };
}

export function saveCuesheet(sheet: CueSheet): CueSheet {
  ensureCueDir();
  const safe = safeCueName(sheet.name) || '순서표';
  const next: CueSheet = {
    name: safe,
    items: sheet.items,
    globalStyle: normalizeGlobalStyle(sheet.globalStyle || DEFAULT_GLOBAL_STYLE),
  };
  fs.writeFileSync(fileOf(safe), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

export function ensureStarterCuesheet(): CueSheet {
  ensureCueDir();
  const existing = listCuesheets();
  if (existing.length > 0) {
    return loadCuesheet(existing[0]) || saveCuesheet(starter());
  }
  return saveCuesheet(starter());
}

function starter(): CueSheet {
  return {
    name: '샘플예배',
    globalStyle: { ...DEFAULT_GLOBAL_STYLE },
    items: [
      {
        id: newId('cue'),
        kind: 'song',
        title: '샘플 찬양',
        style: 'center',
        mediaFile: null,
        slides: [
          { id: newId('slide'), section: '1절', text: '주님 앞에 나와\n마음을 모읍니다' },
          { id: newId('slide'), section: '후렴', text: '함께 노래하며\n이름을 높입니다' },
        ],
      },
    ],
  };
}
