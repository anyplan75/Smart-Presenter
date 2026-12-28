import { searchBible, type BibleHit } from '../bibles.js';
import { findBook } from './books.js';
import { normalizeKoreanNumbers } from './korean.js';
import type { AiSuggestion } from './types.js';

export interface BibleMatch {
  book: string;
  chapter: number;
  verseFrom: number;
  verseTo: number;
  hits: BibleHit[];
}

// 인식된 문장에서 책·장·절을 찾고, 불러온 성경 파일의 본문을 붙입니다.
export function detectBible(text: string): BibleMatch | null {
  const normalized = normalizeKoreanNumbers(text);
  const book = findBook(normalized);
  if (!book) return null;

  const compact = normalized.replace(/\s/g, '');
  const after = compact.slice(book.index + book.alias.length);
  const range = after.match(/^(\d+)장(\d+)절(?:에서|부터|~|-)(\d+)절?/);
  const single = after.match(/^(\d+)장(\d+)절/) || after.match(/^(\d+)[:.](\d+)(?:[-~](\d+))?/);
  if (!range && !single) return null;

  const chapter = Number((range || single)?.[1]);
  const verseFrom = Number((range || single)?.[2]);
  const verseTo = range ? Number(range[3]) : single?.[3] ? Number(single[3]) : verseFrom;
  if (!chapter || !verseFrom) return null;

  const query = `${book.name} ${chapter}:${verseFrom}${verseTo !== verseFrom ? `-${verseTo}` : ''}`;
  const hits = searchBible(query).filter((hit) => hit.book === book.name || hit.book.includes(book.name) || book.name.includes(hit.book));
  if (hits.length === 0) return null;
  return { book: book.name, chapter, verseFrom, verseTo, hits };
}

export function bibleSuggestion(text: string, match: BibleMatch): AiSuggestion {
  const title =
    match.verseFrom === match.verseTo
      ? `${match.book} ${match.chapter}:${match.verseFrom}`
      : `${match.book} ${match.chapter}:${match.verseFrom}-${match.verseTo}`;
  return {
    id: `bible-${title}-${Date.now()}`,
    kind: 'bible',
    heard: text,
    title,
    preview: match.hits.map((hit) => `${hit.ref}\n${hit.text}`).join('\n\n'),
    book: match.book,
    chapter: match.chapter,
    verseFrom: match.verseFrom,
    verseTo: match.verseTo,
    createdAt: Date.now(),
  };
}
