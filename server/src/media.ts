import fs from 'node:fs';
import path from 'node:path';
import { MEDIA_DIR } from './paths.js';

const ALLOWED = new Set(['.mp4', '.jpg', '.jpeg', '.png', '.webp']);

export interface MediaFile {
  name: string;
  kind: 'video' | 'image';
  url: string;
  thumbUrl: string | null;
}

export function ensureMediaDir(): void {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

// 폴더 안의 영상·이미지만 보여 줍니다. 상위 폴더로 나가는 이름은 막습니다.
export function safeMediaName(name: string): string | null {
  const base = path.basename(name);
  if (!base || base !== name) return null;
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED.has(ext)) return null;
  return base;
}

export function listMedia(): MediaFile[] {
  ensureMediaDir();
  return fs
    .readdirSync(MEDIA_DIR)
    .map((name) => safeMediaName(name))
    .filter((name): name is string => Boolean(name))
    .filter((name) => fs.statSync(path.join(MEDIA_DIR, name)).isFile())
    .map((name) => {
      const ext = path.extname(name).toLowerCase();
      const video = ext === '.mp4';
      return {
        name,
        kind: video ? 'video' : 'image',
        url: `/media/${encodeURIComponent(name)}`,
        thumbUrl: video ? `/media/thumbs/${encodeURIComponent(`${name}.jpg`)}` : `/media/${encodeURIComponent(name)}`,
      };
    });
}
