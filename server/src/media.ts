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

export function isImageUpload(name: string): boolean {
  return /\.(jpe?g|png|webp)$/i.test(name);
}

function uniqueImageName(originalName: string): string {
  const base = path.basename(originalName);
  const ext = path.extname(base).toLowerCase() || '.jpg';
  const stem = base.replace(/\.[^.]+$/, '').replace(/[^\w.\-가-힣 ()]/g, '_').trim() || '사진';
  let candidate = `${stem}${ext}`;
  let index = 2;
  while (fs.existsSync(path.join(MEDIA_DIR, candidate))) {
    candidate = `${stem}-${index}${ext}`;
    index += 1;
  }
  return candidate;
}

// 사진은 변환 없이 보관함에 바로 넣습니다.
export function saveUploadedImage(sourcePath: string, originalName: string): string {
  ensureMediaDir();
  const name = uniqueImageName(originalName);
  fs.copyFileSync(sourcePath, path.join(MEDIA_DIR, name));
  fs.rmSync(sourcePath, { force: true });
  return name;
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
