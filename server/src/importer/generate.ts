import { searchBible } from '../bibles.js';
import { findHymn, findSong, hymnSlides, songSlides } from '../library/index.js';
import type { CueItem } from '../protocol.js';
import { newId, parseLyrics } from '../slides.js';
import { classifyBulletin, type BulletinKind, type BulletinLine } from './classify.js';

export interface DraftCue {
  kind: CueItem['kind'];
  title: string;
  text: string;
  unlinked: boolean;
  source: string;
  bulletinKind: BulletinKind;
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

function lineToDraft(line: BulletinLine): DraftCue {
  if (line.kind === 'hymn') {
    const hymn = findHymn(line.query) || findHymn(line.raw);
    if (hymn) {
      return { kind: 'song', title: hymn.title, text: hymn.text, unlinked: false, source: line.raw, bulletinKind: line.kind };
    }
    return { kind: 'song', title: line.title || line.raw, text: '', unlinked: true, source: line.raw, bulletinKind: line.kind };
  }
  if (line.kind === 'bible') {
    const bible = bibleText(line.query) || bibleText(line.raw);
    if (bible) {
      return { kind: 'bible', title: bible.title, text: bible.text, unlinked: false, source: line.raw, bulletinKind: line.kind };
    }
    return { kind: 'bible', title: line.title || line.raw, text: '', unlinked: true, source: line.raw, bulletinKind: line.kind };
  }
  if (line.kind === 'song') {
    const song = findSong(line.query) || findSong(line.raw);
    if (song) {
      return { kind: 'song', title: song.title, text: song.text, unlinked: false, source: line.raw, bulletinKind: line.kind };
    }
    return { kind: 'song', title: line.title || line.raw, text: '', unlinked: true, source: line.raw, bulletinKind: line.kind };
  }
  if (line.kind === 'media') {
    return { kind: 'media', title: line.title || line.raw, text: '', unlinked: true, source: line.raw, bulletinKind: line.kind };
  }
  const label =
    line.kind === 'sermon' ? '설교' : line.kind === 'notice' ? '광고' : line.kind === 'benediction' ? '축도' : line.title || line.raw;
  return {
    kind: 'song',
    title: label,
    text: line.raw,
    unlinked: false,
    source: line.raw,
    bulletinKind: line.kind,
  };
}

export function draftFromBulletin(text: string): { lines: BulletinLine[]; drafts: DraftCue[] } {
  const lines = classifyBulletin(text);
  return { lines, drafts: lines.map(lineToDraft) };
}

export function draftsToItems(drafts: DraftCue[]): CueItem[] {
  return drafts.map((draft) => {
    const slides = draft.unlinked
      ? [{ id: newId('slide'), section: '', text: '' }]
      : draft.kind === 'media'
        ? [{ id: newId('slide'), section: '', text: draft.text || draft.title }]
        : parseLyrics(draft.text || draft.title);
    return {
      id: newId('cue'),
      kind: draft.kind,
      title: draft.title,
      style: draft.kind === 'bible' ? 'scripture' : 'center',
      mediaFile: null,
      unlinked: draft.unlinked,
      slides: slides.length > 0 ? slides : [{ id: newId('slide'), section: '', text: draft.unlinked ? '' : draft.text || draft.title }],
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
