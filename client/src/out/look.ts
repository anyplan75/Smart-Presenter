import type { GlobalStyle, PublicSlide } from '../types';
import { defaultGlobalStyle } from '../types';

export const FONT_CHOICES = [
  { id: 'Pretendard', label: 'Pretendard', css: '"Pretendard"' },
  { id: 'Nanum Myeongjo', label: '나눔명조', css: '"Nanum Myeongjo"' },
  { id: 'Jeju Gothic', label: '제주 고딕', css: '"Jeju Gothic"' },
  { id: 'Jeju Myeongjo', label: '제주 명조', css: '"Jeju Myeongjo"' },
  { id: 'Jeju Hallasan', label: '제주 한라산', css: '"Jeju Hallasan"' },
] as const;

export function canonicalFontFamily(family?: string | null): string {
  const value = String(family || '').trim();
  return FONT_CHOICES.some((item) => item.id === value) ? value : 'Pretendard';
}

export function lookOf(slide: PublicSlide | null | undefined, fallback?: GlobalStyle): GlobalStyle {
  const look = { ...defaultGlobalStyle(), ...(fallback || {}), ...(slide?.look || {}) };
  return { ...look, fontFamily: canonicalFontFamily(look.fontFamily) };
}

export function fontCss(family: string): string {
  return FONT_CHOICES.find((item) => item.id === canonicalFontFamily(family))?.css || '"Pretendard"';
}

export function vhPx(vh: number): number {
  const height = typeof window === 'undefined' ? 1080 : window.innerHeight || 1080;
  return Math.max(12, Math.round((height * vh) / 100));
}

export function splitTitleBody(text: string): { title: string; subtitle: string } {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return { title: lines[0] || '', subtitle: lines.slice(1).join('\n') };
}
