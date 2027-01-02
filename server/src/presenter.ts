import type {
  CueItem,
  CueSheet,
  GlobalStyle,
  MediaPlayback,
  PresenterState,
  SlideStyle,
  TimerState,
} from './protocol.js';
import { defaultStyle, ensureSlides, locate, newId, parseLyrics } from './slides.js';
import { loadCuesheet, saveCuesheet } from './cues.js';
import { DEFAULT_GLOBAL_STYLE, normalizeGlobalStyle } from './style.js';

type Listener = () => void;

export class Presenter {
  sheet: CueSheet;
  liveCueId: string | null = null;
  liveSlideIndex = 0;
  externalSyncLocked = false;
  layers = { background: true, text: true, alert: false };
  transition: 'cut' | 'fade' = 'cut';
  mediaPlayback: MediaPlayback = {
    playing: false,
    currentTime: 0,
    duration: 0,
    volume: 1,
    muted: false,
  };
  timer: TimerState = { running: false, durationSec: 0, endsAt: null, remainingSec: 0 };
  stageAlert: { level: string; message: string; until: number } | null = null;
  outputs: { id: string; role: string; stale: boolean }[] = [];
  private listeners = new Set<Listener>();

  constructor(sheet: CueSheet) {
    this.sheet = {
      ...sheet,
      items: sheet.items.map((item) => ({ ...item, slides: ensureSlides(item) })),
      globalStyle: normalizeGlobalStyle(sheet.globalStyle || DEFAULT_GLOBAL_STYLE),
    };
    this.transition = this.sheet.globalStyle?.transition || 'cut';
    const first = this.sheet.items[0];
    if (first) {
      this.liveCueId = first.id;
      this.liveSlideIndex = 0;
      // 처음부터 영상이 붙어 있으면 현장 화면이 바로 재생하게 합니다.
      this.mediaPlayback.playing = Boolean(first.mediaFile && first.mediaFile.toLowerCase().endsWith('.mp4'));
    }
  }

  onChange(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  snapshot(): PresenterState {
    this.refreshTimer();
    const { current, next } = locate(this.sheet.items, this.liveCueId, this.liveSlideIndex, this.sheet);
    const stale = this.outputs.filter((item) => item.stale);
    return {
      externalSyncLocked: this.externalSyncLocked,
      layers: { ...this.layers },
      transition: this.transition,
      currentSlide: current,
      nextSlide: next,
      timer: { ...this.timer },
      mediaPlayback: { ...this.mediaPlayback },
      stageAlert: this.stageAlert,
      cueName: this.sheet.name,
      liveCueId: this.liveCueId,
      liveSlideIndex: this.liveSlideIndex,
      items: this.sheet.items,
      outputs: this.outputs.map((item) => ({ ...item })),
      staleOutputCount: stale.length,
      globalStyle: normalizeGlobalStyle(this.sheet.globalStyle || DEFAULT_GLOBAL_STYLE),
    };
  }

  setOutputs(outputs: { id: string; role: string; stale: boolean }[]): void {
    this.outputs = outputs;
  }

  load(name: string): boolean {
    const sheet = loadCuesheet(name);
    if (!sheet) return false;
    this.sheet = {
      ...sheet,
      items: sheet.items.map((item) => ({ ...item, slides: ensureSlides(item) })),
      globalStyle: normalizeGlobalStyle(sheet.globalStyle || DEFAULT_GLOBAL_STYLE),
    };
    this.transition = this.sheet.globalStyle?.transition || this.transition;
    const first = this.sheet.items[0];
    this.liveCueId = first ? first.id : null;
    this.liveSlideIndex = 0;
    this.mediaPlayback.currentTime = 0;
    this.mediaPlayback.playing = Boolean(first?.mediaFile && first.mediaFile.toLowerCase().endsWith('.mp4'));
    this.emit();
    return true;
  }

  save(): CueSheet {
    this.sheet = saveCuesheet(this.sheet);
    this.emit();
    return this.sheet;
  }

  rename(name: string): void {
    this.sheet.name = name;
    this.emit();
  }

  replaceItems(items: CueItem[]): void {
    const before = this.sheet.items.find((item) => item.id === this.liveCueId)?.mediaFile ?? null;
    this.sheet.items = items.map((item) => ({ ...item, slides: ensureSlides(item) }));
    if (this.liveCueId && !items.some((item) => item.id === this.liveCueId)) {
      this.liveCueId = items[0]?.id ?? null;
      this.liveSlideIndex = 0;
    }
    const live = this.sheet.items.find((item) => item.id === this.liveCueId);
    const media = live?.mediaFile ?? null;
    // 지금 송출 중인 항목에 영상을 붙이면 바로 재생을 시작합니다.
    if (media !== before) {
      this.mediaPlayback.currentTime = 0;
      this.mediaPlayback.playing = Boolean(media && media.toLowerCase().endsWith('.mp4'));
    }
    this.emit();
  }

  addItem(kind: CueItem['kind'], title: string, text: string, mediaFile: string | null, style?: SlideStyle): CueItem {
    const slides =
      kind === 'media' || kind === 'title'
        ? [{ id: newId('slide'), section: '', text: text || title }]
        : parseLyrics(text || title);
    const item: CueItem = {
      id: newId('cue'),
      kind,
      title,
      style: style || defaultStyle(kind),
      mediaFile,
      slides: slides.length > 0 ? slides : [{ id: newId('slide'), section: '', text: title }],
    };
    this.sheet.items.push(item);
    this.emit();
    return item;
  }

  updateItem(id: string, patch: Partial<CueItem> & { lyrics?: string }): void {
    const item = this.sheet.items.find((row) => row.id === id);
    if (!item) return;
    if (patch.title !== undefined) item.title = patch.title;
    if (patch.style !== undefined) item.style = patch.style;
    if (patch.mediaFile !== undefined) item.mediaFile = patch.mediaFile;
    if (patch.useOverride !== undefined) item.useOverride = patch.useOverride;
    if (patch.overrideStyle !== undefined) item.overrideStyle = patch.overrideStyle;
    if (patch.lyrics !== undefined) {
      const slides = parseLyrics(patch.lyrics);
      item.slides = slides.length > 0 ? slides : [{ id: newId('slide'), section: '', text: patch.lyrics }];
    }
    if (patch.slides) item.slides = patch.slides;
    this.emit();
  }

  goto(cueId: string, slideIndex: number): { ok: boolean; reason?: string } {
    const item = this.sheet.items.find((row) => row.id === cueId);
    if (!item) return { ok: false, reason: 'missing' };
    item.slides = ensureSlides(item);
    if (slideIndex < 0 || slideIndex >= item.slides.length) {
      return { ok: false, reason: 'missing' };
    }
    const changed = this.liveCueId !== cueId || this.liveSlideIndex !== slideIndex;
    this.liveCueId = cueId;
    this.liveSlideIndex = slideIndex;
    if (changed) {
      this.mediaPlayback.currentTime = 0;
      this.mediaPlayback.playing = Boolean(item.mediaFile && item.mediaFile.toLowerCase().endsWith('.mp4'));
      this.emit();
    }
    return { ok: true };
  }

  step(delta: number): void {
    const rows: { cueId: string; index: number }[] = [];
    for (const item of this.sheet.items) {
      item.slides.forEach((_, index) => rows.push({ cueId: item.id, index }));
    }
    if (rows.length === 0) return;
    let at = rows.findIndex((row) => row.cueId === this.liveCueId && row.index === this.liveSlideIndex);
    if (at < 0) at = 0;
    const next = Math.min(rows.length - 1, Math.max(0, at + delta));
    this.goto(rows[next].cueId, rows[next].index);
  }

  setLayer(layer: 'background' | 'text' | 'alert', on: boolean): void {
    this.layers[layer] = on;
    this.emit();
  }

  setLock(locked: boolean): void {
    this.externalSyncLocked = locked;
    this.emit();
  }

  setTransition(transition: 'cut' | 'fade'): void {
    this.transition = transition;
    this.sheet.globalStyle = normalizeGlobalStyle({ ...(this.sheet.globalStyle || DEFAULT_GLOBAL_STYLE), transition });
    this.emit();
  }

  setGlobalStyle(patch: Partial<GlobalStyle>): GlobalStyle {
    const next = normalizeGlobalStyle({ ...(this.sheet.globalStyle || DEFAULT_GLOBAL_STYLE), ...patch });
    this.sheet.globalStyle = next;
    this.transition = next.transition;
    this.emit();
    return next;
  }

  setMedia(patch: Partial<MediaPlayback>): void {
    this.mediaPlayback = { ...this.mediaPlayback, ...patch };
    this.emit();
  }

  startTimer(durationSec: number): void {
    const sec = Math.max(0, Math.floor(durationSec));
    this.timer = {
      running: true,
      durationSec: sec,
      endsAt: Date.now() + sec * 1000,
      remainingSec: sec,
    };
    this.emit();
  }

  pauseTimer(): void {
    this.refreshTimer();
    this.timer.running = false;
    this.timer.endsAt = null;
    this.emit();
  }

  resetTimer(): void {
    this.timer = { running: false, durationSec: this.timer.durationSec, endsAt: null, remainingSec: this.timer.durationSec };
    this.emit();
  }

  refreshTimer(): void {
    if (!this.timer.running || this.timer.endsAt == null) return;
    const left = Math.max(0, Math.ceil((this.timer.endsAt - Date.now()) / 1000));
    this.timer.remainingSec = left;
    if (left <= 0) {
      this.timer.running = false;
      this.timer.endsAt = null;
    }
  }

  showAlert(level: string, message: string, durationSec: number): void {
    const sec = Math.max(1, durationSec || 8);
    this.stageAlert = { level: level || 'info', message, until: Date.now() + sec * 1000 };
    this.emit();
  }

  clearExpiredAlert(): void {
    if (this.stageAlert && this.stageAlert.until <= Date.now()) {
      this.stageAlert = null;
      this.emit();
    }
  }
}
