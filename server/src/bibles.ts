import fs from 'node:fs';
import path from 'node:path';
import { decodeText } from './library/decode.js';
import { resolvedLibraryPaths } from './library/config.js';
import { BIBLE_DIR } from './paths.js';

export interface BibleHit {
  file: string;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  ref: string;
}

interface Verse {
  verse: number;
  text: string;
}

interface Chapter {
  chapter: number;
  verses: Verse[];
}

interface Book {
  name: string;
  abbr?: string[];
  chapters: Chapter[];
}

interface BibleFile {
  name: string;
  books: Book[];
}

// 저작권 있는 성경 전문이 아니라, 검색 시험용으로 직접 쓴 짧은 문장입니다.
const SAMPLE: BibleFile = {
  name: '시험용 샘플',
  books: [
    {
      name: '창세기',
      abbr: ['창', '창세'],
      chapters: [
        {
          chapter: 1,
          verses: [
            { verse: 1, text: '시험용 문장입니다. 태초에 하늘과 땅이 있었다는 뜻을 짧게 적었습니다.' },
            { verse: 2, text: '시험용 문장입니다. 땅이 아직 모양을 갖추기 전이었습니다.' },
            { verse: 3, text: '시험용 문장입니다. 빛이 있으라 하니 빛이 있었습니다.' },
          ],
        },
      ],
    },
    {
      name: '시편',
      abbr: ['시'],
      chapters: [
        {
          chapter: 23,
          verses: [
            { verse: 1, text: '시험용 문장입니다. 여호와는 나의 목자시니 부족함이 없습니다.' },
            { verse: 2, text: '시험용 문장입니다. 나를 푸른 풀밭에 누이십니다.' },
            { verse: 3, text: '시험용 문장입니다. 내 영혼을 소생시키십니다.' },
          ],
        },
      ],
    },
    {
      name: '요한복음',
      abbr: ['요', '요한'],
      chapters: [
        {
          chapter: 3,
          verses: [
            { verse: 16, text: '시험용 문장입니다. 하나님이 세상을 이처럼 사랑하셨다는 뜻을 짧게 적었습니다.' },
            { verse: 17, text: '시험용 문장입니다. 아들을 보내신 것은 세상을 심판하려 함이 아닙니다.' },
          ],
        },
      ],
    },
  ],
};

export function ensureSampleBible(): void {
  fs.mkdirSync(BIBLE_DIR, { recursive: true });
  const target = path.join(BIBLE_DIR, 'sample.json');
  if (!fs.existsSync(target)) {
    fs.writeFileSync(target, JSON.stringify(SAMPLE, null, 2), 'utf8');
  }
}

function bibleDirs(): string[] {
  const dirs = [BIBLE_DIR];
  try {
    dirs.push(resolvedLibraryPaths().bibles);
  } catch {
    // 라이브러리 설정이 없어도 기본 성경 폴더는 읽습니다.
  }
  return [...new Set(dirs)];
}

function parseBibleTxt(name: string, text: string): BibleFile | null {
  const books = new Map<string, Book>();
  const blocks = text.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const ref = lines[0].match(/^(.+?)\s*(\d+)\s*[:장]\s*(\d+)\s*절?$/);
    if (!ref) continue;
    const bookName = ref[1].trim();
    const chapterNo = Number(ref[2]);
    const verseNo = Number(ref[3]);
    const body = lines.slice(1).join('\n');
    const book = books.get(bookName) || { name: bookName, abbr: [], chapters: [] };
    let chapter = book.chapters.find((item) => item.chapter === chapterNo);
    if (!chapter) {
      chapter = { chapter: chapterNo, verses: [] };
      book.chapters.push(chapter);
    }
    chapter.verses.push({ verse: verseNo, text: body });
    books.set(bookName, book);
  }
  if (books.size === 0) return null;
  return { name, books: [...books.values()] };
}

function readDir(dir: string): { file: string; data: BibleFile }[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).flatMap((name) => {
    const lower = name.toLowerCase();
    const file = path.join(dir, name);
    try {
      if (lower.endsWith('.json')) {
        const data = JSON.parse(fs.readFileSync(file, 'utf8')) as BibleFile;
        if (!data || !Array.isArray(data.books)) return [];
        return [{ file: name, data }];
      }
      if (lower.endsWith('.txt')) {
        const data = parseBibleTxt(name, decodeText(fs.readFileSync(file)));
        return data ? [{ file: name, data }] : [];
      }
    } catch {
      return [];
    }
    return [];
  });
}

function readBibles(): { file: string; data: BibleFile }[] {
  return bibleDirs().flatMap((dir) => readDir(dir));
}

function bookMatches(book: Book, token: string): boolean {
  const t = token.replace(/\s/g, '');
  if (book.name.replace(/\s/g, '').includes(t) || t.includes(book.name.replace(/\s/g, ''))) return true;
  return (book.abbr || []).some((abbr) => abbr === t || t.startsWith(abbr));
}

// "창 1:1", "시편 23장 2절", "요한복음 3:16-17", 또는 본문 속 낱말 검색
export function searchBible(query: string): BibleHit[] {
  const q = query.trim();
  if (!q) return [];
  const files = readBibles();
  const hits: BibleHit[] = [];

  const ref = q.match(/^(.+?)\s*(\d+)\s*[:장]\s*(\d+)(?:\s*[-~]\s*(\d+))?\s*절?$/);
  if (ref) {
    const bookToken = ref[1].trim();
    const chapter = Number(ref[2]);
    const from = Number(ref[3]);
    const to = ref[4] ? Number(ref[4]) : from;
    for (const { file, data } of files) {
      for (const book of data.books) {
        if (!bookMatches(book, bookToken)) continue;
        const ch = book.chapters.find((item) => item.chapter === chapter);
        if (!ch) continue;
        for (const verse of ch.verses) {
          if (verse.verse < from || verse.verse > to) continue;
          hits.push({
            file,
            book: book.name,
            chapter,
            verse: verse.verse,
            text: verse.text,
            ref: `${book.name} ${chapter}:${verse.verse}`,
          });
        }
      }
    }
    return hits;
  }

  const needle = q.toLowerCase();
  for (const { file, data } of files) {
    for (const book of data.books) {
      for (const ch of book.chapters) {
        for (const verse of ch.verses) {
          const refText = `${book.name} ${ch.chapter}:${verse.verse}`;
          if (verse.text.toLowerCase().includes(needle) || refText.includes(q) || bookMatches(book, q)) {
            hits.push({
              file,
              book: book.name,
              chapter: ch.chapter,
              verse: verse.verse,
              text: verse.text,
              ref: refText,
            });
          }
          if (hits.length >= 40) return hits;
        }
      }
    }
  }
  return hits;
}

export function listBibleFiles(): string[] {
  return readBibles().map((row) => row.file);
}
