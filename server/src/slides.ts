import type { CueItem, CueSheet, PublicSlide, Slide, SlideStyle } from './protocol.js';
import { applyResolvedLook, resolveItemStyle } from './style.js';

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// 빈 줄로 슬라이드를 나누고, [1절] [후렴] 같은 꼬리표를 구역으로 기억합니다.
export function parseLyrics(text: string): Slide[] {
  const chunks = text.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  const slides: Slide[] = [];
  let section = '';

  for (const raw of chunks) {
    const lines = raw.split('\n').map((line) => line.trimEnd());
    const body: string[] = [];
    for (const line of lines) {
      const tag = line.trim().match(/^\[([^\]]+)\]$/);
      if (tag) {
        section = tag[1].trim();
        continue;
      }
      if (line.trim()) body.push(line.trim());
    }
    if (body.length === 0) continue;
    slides.push({
      id: newId('slide'),
      section,
      text: body.join('\n'),
    });
  }

  return slides;
}

export function flatten(items: CueItem[]): { item: CueItem; slide: Slide; index: number }[] {
  const rows: { item: CueItem; slide: Slide; index: number }[] = [];
  for (const item of items) {
    item.slides.forEach((slide, index) => rows.push({ item, slide, index }));
  }
  return rows;
}

// 빈 슬라이드는 송출 화면을 비우지 않고 항목 제목을 보여 줍니다.
export function shownSlideText(item: CueItem, slide: Slide): string {
  const text = (slide.text || '').trim();
  return text || item.title || '';
}

export function ensureSlides(item: CueItem): Slide[] {
  if (Array.isArray(item.slides) && item.slides.length > 0) return item.slides;
  return [{ id: newId('slide'), section: '', text: item.title || '' }];
}

export function toPublic(item: CueItem, slide: Slide, slideIndex: number, sheet?: CueSheet): PublicSlide {
  const look = sheet ? resolveItemStyle(sheet, item) : null;
  const mediaFile = item.mediaFile || look?.backgroundMediaUrl || null;
  const base: PublicSlide = {
    cueId: item.id,
    cueTitle: item.title,
    kind: item.kind,
    style: item.style,
    mediaFile,
    mediaUrl: mediaFile
      ? mediaFile.startsWith('/') || mediaFile.startsWith('http')
        ? mediaFile
        : `/media/${encodeURIComponent(mediaFile)}`
      : null,
    slideIndex,
    section: slide.section,
    text: shownSlideText(item, slide),
  };
  return look ? applyResolvedLook(base, look) : base;
}

export function locate(
  items: CueItem[],
  cueId: string | null,
  slideIndex: number,
  sheet?: CueSheet,
): { current: PublicSlide | null; next: PublicSlide | null } {
  const rows = flatten(items);
  if (rows.length === 0) return { current: null, next: null };
  let at = 0;
  if (cueId) {
    const found = rows.findIndex((row) => row.item.id === cueId && row.index === slideIndex);
    at = found >= 0 ? found : 0;
  }
  const cur = rows[at];
  const nxt = rows[at + 1] ?? null;
  return {
    current: toPublic(cur.item, cur.slide, cur.index, sheet),
    next: nxt ? toPublic(nxt.item, nxt.slide, nxt.index, sheet) : null,
  };
}

export function defaultStyle(kind: CueItem['kind']): SlideStyle {
  if (kind === 'bible') return 'scripture';
  if (kind === 'media' || kind === 'title') return 'center';
  return 'center';
}
