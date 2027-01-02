import type { GlobalStyle, PublicSlide } from '../types';
import { defaultGlobalStyle } from '../types';

export const FONT_CHOICES = [
  { id: 'Pretendard', label: 'Pretendard', css: '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' },
  { id: 'Nanum Myeongjo', label: '나눔명조', css: '"Nanum Myeongjo", "NanumMyeongjo", "AppleMyungjo", serif' },
  { id: 'Apple SD Gothic Neo', label: '시스템 기본 고딕', css: '"Apple SD Gothic Neo", "Malgun Gothic", sans-serif' },
] as const;

export function lookOf(slide: PublicSlide | null | undefined, fallback?: GlobalStyle): GlobalStyle {
  return { ...defaultGlobalStyle(), ...(fallback || {}), ...(slide?.look || {}) };
}

export function fontCss(family: string): string {
  return FONT_CHOICES.find((item) => item.id === family)?.css || `"${family}", "Apple SD Gothic Neo", sans-serif`;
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
