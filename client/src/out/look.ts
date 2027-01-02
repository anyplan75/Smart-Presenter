import type { GlobalStyle, PublicSlide } from '../types';
import { defaultGlobalStyle } from '../types';

export const FONT_GROUPS = ['고딕', '명조', '제주', '영문'] as const;

// 영문 글꼴은 한글 글리프가 없어서, 앱에 넣은 한글 글꼴을 바로 뒤에 둡니다.
export const FONT_CHOICES = [
  { id: 'Pretendard', label: 'Pretendard', css: '"Pretendard"', group: '고딕' },
  { id: 'Noto Sans KR', label: 'Noto Sans KR', css: '"Noto Sans KR"', group: '고딕' },
  { id: 'Nanum Myeongjo', label: '나눔명조', css: '"Nanum Myeongjo"', group: '명조' },
  { id: 'Noto Serif KR', label: 'Noto Serif KR', css: '"Noto Serif KR"', group: '명조' },
  { id: 'Jeju Gothic', label: '제주 고딕', css: '"Jeju Gothic"', group: '제주' },
  { id: 'Jeju Myeongjo', label: '제주 명조', css: '"Jeju Myeongjo"', group: '제주' },
  { id: 'Jeju Hallasan', label: '제주 한라산', css: '"Jeju Hallasan"', group: '제주' },
  { id: 'Inter', label: 'Inter', css: '"Inter", "Pretendard"', group: '영문' },
  { id: 'Source Sans 3', label: 'Source Sans 3', css: '"Source Sans 3", "Pretendard"', group: '영문' },
  { id: 'Source Serif 4', label: 'Source Serif 4', css: '"Source Serif 4", "Nanum Myeongjo"', group: '영문' },
  { id: 'Libre Baskerville', label: 'Libre Baskerville', css: '"Libre Baskerville", "Nanum Myeongjo"', group: '영문' },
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
