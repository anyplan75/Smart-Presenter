import { searchBible } from '../bibles.js';
import { findHymn, findSong, hymnSlides, songSlides } from '../library/index.js';
import { listMedia } from '../media.js';
import type { CueItem } from '../protocol.js';
import { newId, parseLyrics } from '../slides.js';
import { classifyBulletin, looksLikeHeader, type BulletinKind, type BulletinLine } from './classify.js';

export interface DraftCue {
  kind: CueItem['kind'];
  title: string;
  text: string;
  unlinked: boolean;
  source: string;
  bulletinKind: BulletinKind;
  mediaFile: string | null;
  likelyHeader: boolean;
}

function bibleQuery(query: string): string {
  const found = query.match(/([가-힣]+)\s*(\d+)\s*[:장]\s*(\d+)(?:\s*[-~]\s*(\d+))?/);
  if (!found) return query;
  return `${found[1]} ${found[2]}:${found[3]}${found[4] ? `-${found[4]}` : ''}`;
}

function bibleText(query: string): { title: string; text: string } | null {
  const hits = searchBible(bibleQuery(query));
  if (hits.length === 0) return null;
  const title = hits[0].ref.includes('-') ? hits[0].ref : hits.map((hit) => hit.ref).length > 1 ? `${hits[0].ref}–${hits[hits.length - 1].verse}` : hits[0].ref;
  const text = hits.map((hit) => `${hit.ref}\n${hit.text}`).join('\n\n');
  return { title: hits.length === 1 ? hits[0].ref : title, text };
}

function compactName(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[\s_\-()]/g, '');
}

// 문서의 영상 이름과 보관함 파일 이름이 같거나 서로 들어 있으면 연결합니다.
export function matchMediaFile(query: string): string | null {
  const needle = compactName(query);
  if (!needle) return null;
  const files = listMedia();
  const exact = files.find((file) => compactName(file.name) === needle);
  if (exact) return exact.name;
  const partial = files.find((file) => {
    const name = compactName(file.name);
    return name.includes(needle) || needle.includes(name);
  });
  return partial?.name || null;
}

function lineToDraft(line: BulletinLine): DraftCue {
  const header = line.likelyHeader || looksLikeHeader(line.raw);
  if (line.kind === 'hymn') {
    const hymn = findHymn(line.query) || findHymn(line.raw);
    if (hymn) {
      return {
        kind: 'song',
        title: hymn.title,
        text: hymn.text,
        unlinked: false,
        source: line.raw,
        bulletinKind: line.kind,
        mediaFile: null,
        likelyHeader: header,
      };
    }
    return {
      kind: 'song',
      title: line.title || line.raw,
      text: line.raw,
      unlinked: true,
      source: line.raw,
      bulletinKind: line.kind,
      mediaFile: null,
      likelyHeader: header,
    };
  }
  if (line.kind === 'bible') {
    const bible = bibleText(line.query) || bibleText(line.raw);
    if (bible) {
      return {
        kind: 'bible',
        title: bible.title,
        text: bible.text,
        unlinked: false,
        source: line.raw,
        bulletinKind: line.kind,
        mediaFile: null,
        likelyHeader: header,
      };
    }
    return {
      kind: 'bible',
      title: line.title || line.raw,
      text: line.raw,
      unlinked: true,
      source: line.raw,
      bulletinKind: line.kind,
      mediaFile: null,
      likelyHeader: header,
    };
  }
  if (line.kind === 'song') {
    const song = findSong(line.query) || findSong(line.raw);
    if (song) {
      return {
        kind: 'song',
        title: song.title,
        text: song.text,
        unlinked: false,
        source: line.raw,
        bulletinKind: line.kind,
        mediaFile: null,
        likelyHeader: header,
      };
    }
    return {
      kind: 'song',
      title: line.title || line.raw,
      text: line.raw,
      unlinked: true,
      source: line.raw,
      bulletinKind: line.kind,
      mediaFile: null,
      likelyHeader: header,
    };
  }
  if (line.kind === 'media') {
    const matched = matchMediaFile(line.query) || matchMediaFile(line.raw) || matchMediaFile(line.title);
    if (matched) {
      return {
        kind: 'media',
        title: line.title || line.raw,
        text: line.raw,
        unlinked: false,
        source: line.raw,
        bulletinKind: line.kind,
        mediaFile: matched,
        likelyHeader: header,
      };
    }
    // 이름이 같은 파일이 없으면 슬라이드를 비우지 않고 문서 글을 자막으로 남깁니다.
    return {
      kind: 'song',
      title: line.raw,
      text: line.raw,
      unlinked: false,
      source: line.raw,
      bulletinKind: line.kind,
      mediaFile: null,
      likelyHeader: header,
    };
  }
  const label =
    line.kind === 'sermon' ? '설교' : line.kind === 'notice' ? '광고' : line.kind === 'benediction' ? '축도' : line.title || line.raw;
  return {
    kind: header ? 'title' : 'song',
    title: label,
    text: line.raw,
    unlinked: false,
    source: line.raw,
    bulletinKind: line.kind,
    mediaFile: null,
    likelyHeader: header,
  };
}

export function draftFromBulletin(text: string): { lines: BulletinLine[]; drafts: DraftCue[] } {
  const lines = classifyBulletin(text);
  return { lines, drafts: lines.map(lineToDraft) };
}

export function draftsToItems(drafts: DraftCue[]): CueItem[] {
  return drafts.map((draft) => {
    const body = (draft.text || draft.title || draft.source || '').trim();
    const slides =
      draft.kind === 'media' || draft.kind === 'title'
        ? [{ id: newId('slide'), section: '', text: body || draft.title }]
        : parseLyrics(body || draft.title);
    return {
      id: newId('cue'),
      kind: draft.kind,
      title: draft.title || draft.source,
      style: draft.kind === 'bible' ? 'scripture' : 'center',
      mediaFile: draft.mediaFile || null,
      unlinked: draft.unlinked,
      slides: slides.length > 0 ? slides : [{ id: newId('slide'), section: '', text: body || draft.title }],
    };
  });
}

export function hymnItem(title: string, text: string): CueItem {
  const hymn = findHymn(title);
  const body = hymn?.text || text;
  return {
    id: newId('cue'),
    kind: 'song',
    title: hymn?.title || title,
    style: 'center',
    mediaFile: null,
    unlinked: !hymn,
    slides: hymn ? hymnSlides(hymn) : parseLyrics(body),
  };
}

export function songItem(title: string, text: string): CueItem {
  const song = findSong(title);
  const body = song?.text || text;
  return {
    id: newId('cue'),
    kind: 'song',
    title: song?.title || title,
    style: 'center',
    mediaFile: null,
    unlinked: !song && !text,
    slides: song ? songSlides(song) : parseLyrics(body),
  };
}
