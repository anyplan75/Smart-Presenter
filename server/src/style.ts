import type { CueItem, CueSheet, GlobalStyle, PublicSlide, SlideStyle } from './protocol.js';

export const DEFAULT_GLOBAL_STYLE: GlobalStyle = {
  template: 'main_center',
  fontSizeScale: 1,
  textAlign: 'center',
  backgroundMediaUrl: null,
  transition: 'cut',
  eventTitle: '',
  showEventTitle: false,
  fontFamily: 'Pretendard',
  titleSize: 9,
  subtitleSize: 4.8,
  fontWeight: 'bold',
  textColor: '#FFFFFF',
  accentColor: '#3B82F6',
};

function clamp(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function colorOf(value: unknown, fallback: string): string {
  const text = String(value || '').trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(text) ? text : fallback;
}

const BUNDLED_FONTS = new Set([
  'Pretendard',
  'Noto Sans KR',
  'Nanum Myeongjo',
  'Noto Serif KR',
  'Jeju Gothic',
  'Jeju Myeongjo',
  'Jeju Hallasan',
  'Inter',
  'Source Sans 3',
  'Source Serif 4',
  'Libre Baskerville',
]);

// 목록에 없는 예전 글꼴 이름은 기본 고딕으로 바꿉니다.
export function canonicalFontFamily(family?: string | null): string {
  const value = String(family || '').trim();
  return BUNDLED_FONTS.has(value) ? value : DEFAULT_GLOBAL_STYLE.fontFamily;
}

export function normalizeGlobalStyle(raw?: Partial<GlobalStyle> | null): GlobalStyle {
  const template =
    raw?.template === 'ceremony' || raw?.template === 'broadcast_lower' || raw?.template === 'bible_margin'
      ? raw.template
      : 'main_center';
  const textAlign = raw?.textAlign === 'left' || raw?.textAlign === 'right' ? raw.textAlign : 'center';
  const scale = Number(raw?.fontSizeScale);
  return {
    template,
    fontSizeScale: Number.isFinite(scale) ? Math.min(2, Math.max(0.5, scale)) : 1,
    textAlign,
    backgroundMediaUrl: raw?.backgroundMediaUrl ? String(raw.backgroundMediaUrl) : null,
    transition: raw?.transition === 'fade' ? 'fade' : 'cut',
    eventTitle: String(raw?.eventTitle || ''),
    showEventTitle: Boolean(raw?.showEventTitle),
    fontFamily: canonicalFontFamily(raw?.fontFamily),
    titleSize: clamp(Number(raw?.titleSize), 5, 14, DEFAULT_GLOBAL_STYLE.titleSize),
    subtitleSize: clamp(Number(raw?.subtitleSize), 2.5, 7, DEFAULT_GLOBAL_STYLE.subtitleSize),
    fontWeight: raw?.fontWeight === 'normal' ? 'normal' : 'bold',
    textColor: colorOf(raw?.textColor, DEFAULT_GLOBAL_STYLE.textColor),
    accentColor: colorOf(raw?.accentColor, DEFAULT_GLOBAL_STYLE.accentColor),
  };
}

export function templateToSlideStyle(template: GlobalStyle['template']): SlideStyle {
  if (template === 'broadcast_lower') return 'broadcast2';
  if (template === 'bible_margin') return 'scripture';
  return 'center';
}

export function slideStyleToTemplate(style: SlideStyle): GlobalStyle['template'] {
  if (style === 'broadcast2') return 'broadcast_lower';
  if (style === 'scripture') return 'bible_margin';
  return 'main_center';
}

// 개별 예외가 켜져 있으면 그 값을, 아니면 행사 전체 스타일을 씁니다.
export function resolveItemStyle(sheet: CueSheet, item: CueItem): GlobalStyle {
  const globalStyle = normalizeGlobalStyle(sheet.globalStyle);
  if (!item.useOverride || !item.overrideStyle) return globalStyle;
  return normalizeGlobalStyle({ ...globalStyle, ...item.overrideStyle });
}

export function applyResolvedLook(slide: PublicSlide, look: GlobalStyle): PublicSlide {
  return {
    ...slide,
    style: templateToSlideStyle(look.template),
    fontSizeScale: look.fontSizeScale,
    textAlign: look.textAlign,
    look,
  };
}
