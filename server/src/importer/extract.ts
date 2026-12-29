import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { TESSDATA_DIR } from '../paths.js';
import { decodeText } from '../library/decode.js';
import { extractHangul } from './hangul.js';

const require = createRequire(import.meta.url);

export type ImportKind = 'text' | 'txt' | 'pdf' | 'docx' | 'image' | 'hwp' | 'hwpx';

function extOf(name: string): string {
  return path.extname(name).toLowerCase();
}

export function kindOf(name: string, mime = ''): ImportKind {
  const ext = extOf(name);
  if (ext === '.pdf' || mime.includes('pdf')) return 'pdf';
  if (ext === '.docx' || mime.includes('wordprocessingml')) return 'docx';
  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext) || mime.startsWith('image/')) return 'image';
  if (ext === '.hwpx' || mime.includes('hwpx')) return 'hwpx';
  if (ext === '.hwp' || mime.includes('hwp')) return 'hwp';
  if (ext === '.txt' || mime.startsWith('text/')) return 'txt';
  return 'text';
}

async function extractPdf(buf: Buffer): Promise<string> {
  const mod = require('pdf-parse') as { default?: (data: Buffer) => Promise<{ text: string }> } & ((
    data: Buffer,
  ) => Promise<{ text: string }>);
  const pdf = mod.default || mod;
  const result = await pdf(buf);
  return String(result.text || '');
}

async function extractDocx(buf: Buffer): Promise<string> {
  const mammoth = require('mammoth') as { extractRawText: (input: { buffer: Buffer }) => Promise<{ value: string }> };
  const result = await mammoth.extractRawText({ buffer: buf });
  return String(result.value || '');
}

async function extractImage(buf: Buffer): Promise<string> {
  fs.mkdirSync(TESSDATA_DIR, { recursive: true });
  const { createWorker } = require('tesseract.js') as {
    createWorker: (
      langs: string,
      oem?: number,
      options?: Record<string, unknown>,
    ) => Promise<{ recognize: (image: Buffer) => Promise<{ data: { text: string } }>; terminate: () => Promise<void> }>;
  };
  const worker = await createWorker('kor+eng', 1, {
    langPath: TESSDATA_DIR,
    cachePath: TESSDATA_DIR,
    gzip: false,
    logger: () => undefined,
  });
  try {
    const result = await worker.recognize(buf);
    return String(result.data.text || '');
  } finally {
    await worker.terminate();
  }
}

export async function extractText(input: {
  text?: string;
  filename?: string;
  mime?: string;
  buffer?: Buffer;
}): Promise<{ text: string; kind: ImportKind }> {
  if (input.text && !input.buffer) {
    return { text: input.text, kind: 'text' };
  }
  const buf = input.buffer || Buffer.from(input.text || '', 'utf8');
  const kind = kindOf(input.filename || 'paste.txt', input.mime || '');
  if (kind === 'pdf') return { text: cleanExtractedText(await extractPdf(buf)), kind };
  if (kind === 'docx') return { text: cleanExtractedText(await extractDocx(buf)), kind };
  if (kind === 'image') return { text: cleanExtractedText(await extractImage(buf)), kind };
  if (kind === 'hwp' || kind === 'hwpx') return { text: cleanExtractedText(await extractHangul(buf, input.filename || '')), kind };
  return { text: cleanExtractedText(decodeText(buf)), kind: kind === 'txt' ? 'txt' : 'text' };
}

// PDF 추출기가 띄어쓰기 자리에 넣는 제어 문자를 빈칸으로 바꿔, 성경 구절 검색이 끊기지 않게 합니다.
export function cleanExtractedText(text: string): string {
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').replace(/[ \t]{2,}/g, ' ');
}
