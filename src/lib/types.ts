import type { Lang } from '@/i18n/core';

export type Kind = 'movie' | 'tv';
export type Status = 'want' | 'watching' | 'watched' | 'dropped';
export type Priority = 0 | 1 | 2;

export const GENRES = [
  'action',
  'adventure',
  'animation',
  'comedy',
  'crime',
  'documentary',
  'drama',
  'family',
  'fantasy',
  'history',
  'horror',
  'music',
  'mystery',
  'romance',
  'scifi',
  'thriller',
  'war',
  'western',
  'kids',
  'reality',
] as const;
export type Genre = (typeof GENRES)[number];

export const PLATFORMS = ['Netflix', 'Prime Video', 'Disney+', 'Shahid', 'OSN+', 'Apple TV+', 'YouTube', 'Cinema', 'TV', 'Download'];

export interface Season {
  /** Season number (0 = specials are never stored). */
  n: number;
  episodes: number;
  /** First air date of the season, if known. */
  air?: number | null;
}

export interface NextAir {
  at: number;
  s: number;
  e: number;
  name?: string | null;
}

export interface Title {
  id: string;
  kind: Kind;
  tmdbId: number | null;
  title: string;
  originalTitle: string | null;
  year: number | null;
  poster: string | null;
  backdrop: string | null;
  overview: string | null;
  genres: Genre[];
  /** Minutes. For series: average episode length. */
  runtime: number | null;
  status: Status;
  /** 0.5 … 5 stars */
  rating: number | null;
  notes: string | null;
  priority: Priority;
  /** Where the user watches it (Netflix, Shahid, cinema, USB…) */
  platform: string | null;
  watchedAt: number | null;
  rewatches: number;
  /** Saga membership: 'b:<slug>' for built-in sagas, 'c:<tmdbCollectionId>' for TMDB collections. */
  sagaId: string | null;
  sagaOrder: number | null;
  /** Series only. */
  seasons: Season[];
  /** Series only: episodes watched per season number, watched in order. */
  progress: Record<number, number>;
  nextAir: NextAir | null;
  tvStatus: string | null;
  /** Movies only: release date (used for "out today" reminders on upcoming films). */
  releaseDate: number | null;
  addedAt: number;
  updatedAt: number;
}

export interface Session {
  id: string;
  titleId: string;
  at: number;
  /** "S2E5" for an episode, null for a film / free session. */
  episode: string | null;
  /** Number of episodes in this session (series), 1 for films. */
  count: number;
  /** Minutes before `at` to notify (0 = at the time). */
  remindBefore: number;
  done: boolean;
  note: string | null;
  createdAt: number;
}

export interface SagaPart {
  title: string;
  year: number;
  tmdbId?: number | null;
  poster?: string | null;
}

export interface Saga {
  id: string;
  name: string;
  genres: Genre[];
  parts: SagaPart[];
  builtin: boolean;
  /** For TMDB collections */
  poster?: string | null;
  overview?: string | null;
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Settings {
  lang: Lang;
  theme: ThemeMode;
  haptics: boolean;
  notifications: boolean;
  /** Hour of day for date-only reminders (new episode, release day, weekend pick, missed session). */
  notifyHour: number;
  /** Default minutes before a session to remind. */
  remindBefore: number;
  /** TMDB API key (v3) or read access token (v4). */
  tmdbKey: string;
  /** Two-letter region for "where to watch". */
  region: string;
  /** Default hour when planning a session. */
  sessionHour: number;
  weekendPick: boolean;
  onboarded: boolean;
  /** Last time airing series were refreshed from TMDB. */
  lastRefresh: number;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'en',
  theme: 'system',
  haptics: true,
  notifications: true,
  notifyHour: 18,
  remindBefore: 30,
  tmdbKey: '',
  region: 'MA',
  sessionHour: 21,
  weekendPick: true,
  onboarded: false,
  lastRefresh: 0,
};
