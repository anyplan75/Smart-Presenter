import type { Presenter } from '../presenter.js';
import { bibleSuggestion, detectBible } from './BibleDetector.js';
import { trackLyric } from './LyricTracker.js';
import type { AiSettings, AiSuggestion } from './types.js';

const BIBLE_COOLDOWN_MS = 10000;
const LYRIC_WINDOW_MS = 4000;

// 들은 글을 성경·가사 규칙으로만 맞춰 보고, 화면은 바꾸지 않습니다.
export class SuggestionEngine {
  private settings: AiSettings = { bibleEnabled: true, lyricEnabled: true, threshold: 0.65 };
  private lastBible = new Map<string, number>();
  private lyricBits: { at: number; text: string }[] = [];
  current: AiSuggestion | null = null;

  constructor(private presenter: Presenter) {}

  getSettings(): AiSettings {
    return { ...this.settings };
  }

  setSettings(next: Partial<AiSettings>): AiSettings {
    this.settings = {
      bibleEnabled: next.bibleEnabled ?? this.settings.bibleEnabled,
      lyricEnabled: next.lyricEnabled ?? this.settings.lyricEnabled,
      threshold: clamp(next.threshold ?? this.settings.threshold, 0.5, 0.9),
    };
    return this.getSettings();
  }

  hear(text: string): AiSuggestion | null {
    const heard = text.trim();
    if (!heard) return null;

    if (this.settings.bibleEnabled) {
      const match = detectBible(heard);
      if (match) {
        const key = `${match.book}:${match.chapter}:${match.verseFrom}-${match.verseTo}`;
        const last = this.lastBible.get(key) || 0;
        if (Date.now() - last < BIBLE_COOLDOWN_MS) return this.current;
        this.lastBible.set(key, Date.now());
        this.current = bibleSuggestion(heard, match);
        return this.current;
      }
    }

    if (this.settings.lyricEnabled) {
      const now = Date.now();
      this.lyricBits = [...this.lyricBits, { at: now, text: heard }].filter((bit) => now - bit.at <= LYRIC_WINDOW_MS);
      const windowText = this.lyricBits.map((bit) => bit.text).join(' ');
      const item = this.presenter.sheet.items.find((row) => row.id === this.presenter.liveCueId);
      const found = trackLyric(windowText, item, this.presenter.liveSlideIndex, this.settings.threshold);
      if (found) {
        this.current = found;
        return found;
      }
    }
    return null;
  }

  clear(): void {
    this.current = null;
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}
