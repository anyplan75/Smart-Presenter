import {
  detectFormat,
  HwpEncryptedError,
  HwpUnsupportedError,
  HwpxEncryptedDocumentError,
  HwpxReader,
  hwpToText,
} from '@ssabrojs/hwpxjs';

export const HANGUL_LOCKED_MESSAGE =
  '암호화/배포용 한글 파일은 읽을 수 없습니다. PDF나 이미지로 변환해 올려주세요.';

export class HangulLockedError extends Error {
  constructor() {
    super(HANGUL_LOCKED_MESSAGE);
    this.name = 'HangulLockedError';
  }
}

function tidy(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isLocked(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = String((error as { name?: string }).name || '');
  const message = String((error as { message?: string }).message || '');
  return (
    error instanceof HwpEncryptedError ||
    error instanceof HwpUnsupportedError ||
    error instanceof HwpxEncryptedDocumentError ||
    /encrypt|cipher|배포|ViewText|password|암호/i.test(`${name} ${message}`)
  );
}

async function extractHwpx(buf: Buffer): Promise<string> {
  const reader = new HwpxReader();
  const copy = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  await reader.loadFromArrayBuffer(copy);
  const info = await reader.getDocumentInfo();
  if (info?.summary?.hasEncryptionInfo) throw new HangulLockedError();
  return tidy(String((await reader.extractText()) || ''));
}

async function extractHwp(buf: Buffer): Promise<string> {
  return tidy(String((await hwpToText(new Uint8Array(buf))) || ''));
}

// 본문과 표 칸 글을 줄바꿈으로 모아 주보 파서에 넘깁니다.
export async function extractHangul(buf: Buffer, filename = ''): Promise<string> {
  try {
    const format = detectFormat(new Uint8Array(buf));
    const lower = filename.toLowerCase();
    if (format === 'hwpx' || lower.endsWith('.hwpx')) return await extractHwpx(buf);
    if (format === 'hwp' || lower.endsWith('.hwp')) return await extractHwp(buf);
    if (format === 'hwp3') throw new HangulLockedError();
    // 확장자만 있고 감지가 안 되면 두 방식을 차례로 시도합니다.
    try {
      return await extractHwpx(buf);
    } catch (error) {
      if (isLocked(error)) throw new HangulLockedError();
      return await extractHwp(buf);
    }
  } catch (error) {
    if (error instanceof HangulLockedError || isLocked(error)) throw new HangulLockedError();
    throw error;
  }
}
