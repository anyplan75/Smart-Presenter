export type SttEngine = 'browser' | 'local-whisper';

export interface AiClientSettings {
  engine: SttEngine;
  whisperUrl: string;
  deviceId: string;
  threshold: number;
  bibleEnabled: boolean;
  lyricEnabled: boolean;
}

export interface AiSuggestion {
  id: string;
  kind: 'bible' | 'slide';
  heard: string;
  title: string;
  preview: string;
  cueId?: string;
  slideIndex?: number;
}

export const defaultAiSettings = (): AiClientSettings => ({
  engine: 'browser',
  whisperUrl: '',
  deviceId: '',
  threshold: 0.65,
  bibleEnabled: true,
  lyricEnabled: true,
});
