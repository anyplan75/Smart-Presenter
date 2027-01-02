// Smart Presenter 통신 규격
// 모든 웹소켓 메시지는 { type, source, timestamp, payload } 형태입니다.

export type MessageType =
  | 'STATE_SYNC'
  | 'CMD_GOTO_CUE'
  | 'STAGE_ALERT'
  | 'OUT_TRIGGER'
  | 'HEARTBEAT'
  | 'HELLO'
  | 'CMD_LIVE'
  | 'CMD_LOAD'
  | 'CMD_SAVE'
  | 'CMD_RENAME'
  | 'CMD_MEDIA'
  | 'CMD_TIMER'
  | 'CMD_LOCK'
  | 'CMD_TRANSITION'
  | 'MEDIA_STATUS'
  | 'AI_SUGGESTION'
  | 'CMD_STYLE'
  | 'MEDIA_PIPELINE'
  | 'MEDIA_READY';

export interface Envelope<T = unknown> {
  type: MessageType | string;
  source: string;
  timestamp: number;
  payload: T;
}

export type LayerFlags = {
  background: boolean;
  text: boolean;
  alert: boolean;
};

export type SlideStyle = 'center' | 'broadcast2' | 'scripture';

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

export type CueKind = 'song' | 'bible' | 'media' | 'title';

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

export interface CueSheet {
  name: string;
  items: CueItem[];
  globalStyle?: GlobalStyle;
}

export interface MediaPlayback {
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
}

export interface TimerState {
  running: boolean;
  durationSec: number;
  endsAt: number | null;
  remainingSec: number;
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
  layers: LayerFlags;
  transition: 'cut' | 'fade';
  currentSlide: PublicSlide | null;
  nextSlide: PublicSlide | null;
  timer: TimerState;
  mediaPlayback: MediaPlayback;
  stageAlert: { level: string; message: string; until: number } | null;
  cueName: string;
  liveCueId: string | null;
  liveSlideIndex: number;
  items: CueItem[];
  outputs: { id: string; role: string; stale: boolean }[];
  staleOutputCount: number;
  globalStyle: GlobalStyle;
}

export function wrap<T>(type: string, source: string, payload: T): Envelope<T> {
  return { type, source, timestamp: Date.now(), payload };
}
