import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// server/src 또는 server/dist 에서 저장소 루트를 찾습니다.
// 맥 앱에서는 SMART_PRESENTER_ROOT 와 SMART_PRESENTER_DATA 로 위치를 바꿉니다.
export const ROOT = process.env.SMART_PRESENTER_ROOT
  ? path.resolve(process.env.SMART_PRESENTER_ROOT)
  : path.resolve(here, '../..');
export const DATA = process.env.SMART_PRESENTER_DATA
  ? path.resolve(process.env.SMART_PRESENTER_DATA)
  : path.join(ROOT, 'data');
export const MEDIA_DIR = path.join(DATA, 'media');
export const BIBLE_DIR = path.join(DATA, 'bibles');
export const CUE_DIR = path.join(DATA, 'cuesheets');
export const BRIDGE_PATH = path.join(DATA, 'bridge-mapping.json');
export const LIBRARY_CONFIG_PATH = path.join(DATA, 'library-config.json');
export const LIBRARY_DIR = path.join(DATA, 'library');
export const TESSDATA_DIR = path.join(DATA, 'tessdata');
export const CLIENT_DIST = process.env.SMART_PRESENTER_CLIENT
  ? path.resolve(process.env.SMART_PRESENTER_CLIENT)
  : path.join(ROOT, 'client', 'dist');
