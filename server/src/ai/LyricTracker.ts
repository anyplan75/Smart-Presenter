import type { CueItem } from '../protocol.js';
import { frontPart, lastLine, similarity } from './similarity.js';
import type { AiSuggestion } from './types.js';

// 최근 들은 가사와 지금 곡의 슬라이드를 비교해 다음 장을 고릅니다.
export function trackLyric(
  heard: string,
  item: CueItem | undefined,
  liveSlideIndex: number,
  threshold: number,
): AiSuggestion | null {
  if (!item || item.kind !== 'song' || item.slides.length === 0) return null;
  const current = item.slides[liveSlideIndex];
  const next = item.slides[liveSlideIndex + 1];
  const chorus = item.slides.find((slide, index) => index !== liveSlideIndex && slide.section.includes('후렴'));

  const heardLast = current ? similarity(heard, lastLine(current.text)) : 0;
  const nextScore = next ? Math.max(similarity(heard, next.text), similarity(heard, frontPart(next.text))) : 0;
  const chorusScore = chorus ? Math.max(similarity(heard, chorus.text), similarity(heard, frontPart(chorus.text))) : 0;

  let targetIndex = -1;
  if (next && (heardLast >= threshold || nextScore >= threshold)) targetIndex = liveSlideIndex + 1;
  else if (chorus && chorusScore >= threshold) targetIndex = item.slides.findIndex((slide) => slide.id === chorus.id);

  if (targetIndex < 0 || targetIndex === liveSlideIndex) return null;
  const slide = item.slides[targetIndex];
  return {
    id: `slide-${item.id}-${targetIndex}-${Date.now()}`,
    kind: 'slide',
    heard,
    title: `${item.title}${slide.section ? ` · ${slide.section}` : ''} · ${targetIndex + 1}장`,
    preview: slide.text,
    cueId: item.id,
    slideIndex: targetIndex,
    createdAt: Date.now(),
  };
}
