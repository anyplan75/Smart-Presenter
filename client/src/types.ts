export type SlideStyle = 'center' | 'broadcast2' | 'scripture';
export type CueKind = 'song' | 'bible' | 'media';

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
}

export interface BibleHit {
  file: string;
  book: string;
  chapter: number;
  verse: number;
  text: string;
  ref: string;
}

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
});
