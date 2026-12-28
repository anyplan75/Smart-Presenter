export type SuggestionKind = 'bible' | 'slide';

export interface AiSuggestion {
  id: string;
  kind: SuggestionKind;
  heard: string;
  title: string;
  preview: string;
  cueId?: string;
  slideIndex?: number;
  book?: string;
  chapter?: number;
  verseFrom?: number;
  verseTo?: number;
  createdAt: number;
}

export interface AiSettings {
  bibleEnabled: boolean;
  lyricEnabled: boolean;
  threshold: number;
}
