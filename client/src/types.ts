export type SlideStyle = 'center' | 'broadcast2' | 'scripture';
export type CueKind = 'song' | 'bible' | 'media' | 'title';
export type StyleTemplate = 'ceremony' | 'main_center' | 'broadcast_lower' | 'bible_margin';
export type StyleAlign = 'left' | 'center' | 'right';
export type StyleWeight = 'normal' | 'bold';

export interface GlobalStyle {
  template: StyleTemplate;
  fontSizeScale: number;
  textAlign: StyleAlign;
  backgroundMediaUrl: string | null;
  transition: 'cut' | 'fade';
  eventTitle: string;
  showEventTitle: boolean;
  fontFamily: string;
  titleSize: number;
  subtitleSize: number;
  fontWeight: StyleWeight;
  textColor: string;
  accentColor: string;
}

export interface Slide {
  id: string;
  section: string;
  text: string;
  triggerValue?: string;
}

export interface CueItem {
  id: string;
  kind: CueKind;
  title: string;
  style: SlideStyle;
  mediaFile: string | null;
  slides: Slide[];
  unlinked?: boolean;
  useOverride?: boolean;
  overrideStyle?: Partial<GlobalStyle>;
}

export interface PublicSlide {
  cueId: string;
  cueTitle: string;
  kind: CueKind;
  style: SlideStyle;
  mediaFile: string | null;
  mediaUrl: string | null;
  slideIndex: number;
  section: string;
  text: string;
  fontSizeScale?: number;
  textAlign?: StyleAlign;
  look?: GlobalStyle;
}

export interface PresenterState {
  externalSyncLocked: boolean;
  layers: { background: boolean; text: boolean; alert: boolean };
  transition: 'cut' | 'fade';
  currentSlide: PublicSlide | null;
  nextSlide: PublicSlide | null;
  timer: { running: boolean; durationSec: number; endsAt: number | null; remainingSec: number };
  mediaPlayback: {
    playing: boolean;
    currentTime: number;
    duration: number;
    volume: number;
    muted: boolean;
  };
  stageAlert: { level: string; message: string; until: number } | null;
  cueName: string;
  liveCueId: string | null;
  liveSlideIndex: number;
  items: CueItem[];
  outputs: { id: string; role: string; stale: boolean }[];
  staleOutputCount: number;
  globalStyle: GlobalStyle;
}

export interface Envelope<T = unknown> {
  type: string;
  source: string;
  timestamp: number;
  payload: T;
}

export interface MediaFile {
  name: string;
  kind: 'video' | 'image';
  url: string;
  thumbUrl?: string | null;
}

export interface MediaPipeline {
  active: boolean;
  done: number;
  total: number;
  percent: number;
  currentName: string;
  failures: { name: string; error: string }[];
}

export interface BibleHit {
  file: string;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  ref: string;
}

export const defaultGlobalStyle = (): GlobalStyle => ({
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
});

export const emptyState = (): PresenterState => ({
  externalSyncLocked: false,
  layers: { background: true, text: true, alert: false },
  transition: 'cut',
  currentSlide: null,
  nextSlide: null,
  timer: { running: false, durationSec: 0, endsAt: null, remainingSec: 0 },
  mediaPlayback: { playing: false, currentTime: 0, duration: 0, volume: 1, muted: false },
  stageAlert: null,
  cueName: '',
  liveCueId: null,
  liveSlideIndex: 0,
  items: [],
  outputs: [],
  staleOutputCount: 0,
  globalStyle: defaultGlobalStyle(),
});
