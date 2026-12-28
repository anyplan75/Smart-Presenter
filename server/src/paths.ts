import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// server/src 또는 server/dist 에서 저장소 루트를 찾습니다.
export const ROOT = path.resolve(here, '../..');
export const DATA = path.join(ROOT, 'data');
export const MEDIA_DIR = path.join(DATA, 'media');
export const BIBLE_DIR = path.join(DATA, 'bibles');
export const CUE_DIR = path.join(DATA, 'cuesheets');
export const BRIDGE_PATH = path.join(DATA, 'bridge-mapping.json');
export const CLIENT_DIST = path.join(ROOT, 'client', 'dist');
