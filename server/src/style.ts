import type { CueItem, CueSheet, GlobalStyle, PublicSlide, SlideStyle } from './protocol.js';

export const DEFAULT_GLOBAL_STYLE: GlobalStyle = {
  template: 'main_center',
  fontSizeScale: 1,
  textAlign: 'center',
  backgroundMediaUrl: null,
  transition: 'cut',
};

export function normalizeGlobalStyle(raw?: Partial<GlobalStyle> | null): GlobalStyle {
  const template =
    raw?.template === 'broadcast_lower' || raw?.template === 'bible_margin' ? raw.template : 'main_center';
  const textAlign = raw?.textAlign === 'left' || raw?.textAlign === 'right' ? raw.textAlign : 'center';
  const scale = Number(raw?.fontSizeScale);
  return {
    template,
    fontSizeScale: Number.isFinite(scale) ? Math.min(2, Math.max(0.5, scale)) : 1,
    textAlign,
    backgroundMediaUrl: raw?.backgroundMediaUrl ? String(raw.backgroundMediaUrl) : null,
    transition: raw?.transition === 'fade' ? 'fade' : 'cut',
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
