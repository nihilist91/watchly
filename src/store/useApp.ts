import { create } from 'zustand';
import { BUILTIN_SAGAS } from '@/data/sagas';
import * as db from '@/db/database';
import { setLang } from '@/i18n/core';
import { advance, isEpWatched, nextEpisode, parseEpLabel, tapEpisode, totalEpisodes, upcomingEpisodes, watchedEpisodes } from '@/lib/episodes';
import type { Saga, Session, Settings, Status, Title } from '@/lib/types';
import { DEFAULT_SETTINGS } from '@/lib/types';

export type NewTitle = Partial<Title> & Pick<Title, 'kind' | 'title'>;

interface AppState {
  ready: boolean;
  settings: Settings;
  titles: Title[];
  sessions: Session[];
  /** TMDB collections the user saved (built-in sagas come from code). */
  savedSagas: Saga[];

  init: () => void;
  reload: () => void;
  setSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void;

  addTitle: (t: NewTitle) => Title;
  updateTitle: (id: string, patch: Partial<Title>) => Title | null;
  removeTitle: (id: string) => void;
  setStatus: (id: string, status: Status) => void;
  setProgress: (id: string, progress: Record<number, number>) => void;
  watchNextEpisode: (id: string, count?: number) => void;
  rewatch: (id: string) => void;

  addSession: (s: Omit<Session, 'id' | 'createdAt' | 'done' | 'note'> & { note?: string | null }) => Session;
  updateSession: (id: string, patch: Partial<Session>) => void;
  removeSession: (id: string) => void;
  /** Marks a session done and records what was watched (film watched, or episodes ticked). */
  completeSession: (id: string) => void;

  saveSaga: (s: Saga) => void;
  removeSaga: (id: string) => void;
}

/** Keeps a series' status in step with its episode progress. */
function statusFromProgress(t: Title): Pick<Title, 'status' | 'watchedAt'> {
  const total = totalEpisodes(t);
  const w = watchedEpisodes(t);
  if (total && w >= total && !nextEpisode(t)) {
    const running = !!t.tvStatus && /return|production|planned/i.test(t.tvStatus);
    // Caught up with a show that is still running → keep it in "Watching" so new episodes show up.
    if (running) return { status: 'watching', watchedAt: t.watchedAt };
    return { status: 'watched', watchedAt: t.watchedAt ?? Date.now() };
  }
  if (w > 0) return { status: t.status === 'dropped' ? 'dropped' : 'watching', watchedAt: null };
  return { status: t.status === 'watched' ? 'want' : t.status, watchedAt: null };
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  settings: DEFAULT_SETTINGS,
  titles: [],
  sessions: [],
  savedSagas: [],

  init: () => {
    if (get().ready) return;
    db.migrate();
    const settings = db.loadSettings();
    setLang(settings.lang);
    // Finished sessions older than 60 days are just noise.
    db.deleteSessionsBefore(Date.now() - 60 * 86_400_000);
    set({ ready: true, settings, titles: db.listTitles(), sessions: db.listSessions(), savedSagas: db.listSavedSagas() });
  },
  reload: () => {
    const settings = db.loadSettings();
    setLang(settings.lang);
    set({ settings, titles: db.listTitles(), sessions: db.listSessions(), savedSagas: db.listSavedSagas() });
  },

  setSetting: (key, value) => {
    db.saveSetting(key, value);
    if (key === 'lang') setLang(value as Settings['lang']);
    set({ settings: { ...get().settings, [key]: value } });
  },

  addTitle: (input) => {
    if (input.tmdbId) {
      const dup = get().titles.find((t) => t.kind === input.kind && t.tmdbId === input.tmdbId);
      if (dup) return get().updateTitle(dup.id, { ...input, id: dup.id, status: dup.status, addedAt: dup.addedAt, rating: dup.rating, notes: dup.notes, progress: dup.progress }) ?? dup;
    }
    const now = Date.now();
    const t = db.normalizeTitle({ ...input, id: db.newId(), addedAt: now, updatedAt: now });
    if (t.status === 'watched' && !t.watchedAt && t.kind === 'movie') t.watchedAt = now;
    db.upsertTitle(t);
    set({ titles: [t, ...get().titles] });
    return t;
  },
  updateTitle: (id, patch) => {
    const cur = get().titles.find((t) => t.id === id);
    if (!cur) return null;
    const next: Title = { ...cur, ...patch, id, updatedAt: Date.now() };
    db.upsertTitle(next);
    set({ titles: get().titles.map((t) => (t.id === id ? next : t)) });
    return next;
  },
  removeTitle: (id) => {
    db.deleteTitle(id);
    set({ titles: get().titles.filter((t) => t.id !== id), sessions: get().sessions.filter((s) => s.titleId !== id) });
  },
  setStatus: (id, status) => {
    const t = get().titles.find((x) => x.id === id);
    if (!t) return;
    const patch: Partial<Title> = { status };
    if (status === 'watched') {
      patch.watchedAt = t.watchedAt ?? Date.now();
      if (t.kind === 'tv' && t.seasons.length) patch.progress = Object.fromEntries(t.seasons.map((s) => [s.n, s.episodes]));
    } else if (t.status === 'watched') patch.watchedAt = null;
    if (status === 'want' && t.kind === 'tv') patch.progress = {};
    get().updateTitle(id, patch);
  },
  setProgress: (id, progress) => {
    const t = get().titles.find((x) => x.id === id);
    if (!t) return;
    const merged = { ...t, progress };
    get().updateTitle(id, { progress, ...statusFromProgress(merged) });
  },
  watchNextEpisode: (id, count = 1) => {
    const t = get().titles.find((x) => x.id === id);
    if (!t) return;
    get().setProgress(id, advance(t, count));
  },
  rewatch: (id) => {
    const t = get().titles.find((x) => x.id === id);
    if (t) get().updateTitle(id, { rewatches: (t.rewatches || 0) + 1, watchedAt: Date.now(), status: 'watched' });
  },

  addSession: (s) => {
    const sess: Session = { note: null, ...s, id: db.newId(), done: false, createdAt: Date.now() };
    db.upsertSession(sess);
    set({ sessions: [...get().sessions, sess].sort((a, b) => a.at - b.at) });
    return sess;
  },
  updateSession: (id, patch) => {
    const cur = get().sessions.find((s) => s.id === id);
    if (!cur) return;
    const next = { ...cur, ...patch, id };
    db.upsertSession(next);
    set({ sessions: get().sessions.map((s) => (s.id === id ? next : s)).sort((a, b) => a.at - b.at) });
  },
  removeSession: (id) => {
    db.deleteSession(id);
    set({ sessions: get().sessions.filter((s) => s.id !== id) });
  },
  completeSession: (id) => {
    const s = get().sessions.find((x) => x.id === id);
    if (!s || s.done) return;
    get().updateSession(id, { done: true });
    const t = get().titles.find((x) => x.id === s.titleId);
    if (!t) return;
    if (t.kind === 'movie') {
      if (t.status === 'watched') get().rewatch(t.id);
      else get().setStatus(t.id, 'watched');
      return;
    }
    const ep = parseEpLabel(s.episode);
    if (!ep || !t.seasons.length) {
      if (t.status === 'want') get().setStatus(t.id, 'watching');
      return;
    }
    // The last episode of this session: start at `ep` and count forward over season boundaries.
    const start = tapEpisode({ seasons: t.seasons, progress: {} }, ep);
    start[ep.s] = ep.e - 1;
    const block = upcomingEpisodes({ seasons: t.seasons, progress: start }, Math.max(1, s.count || 1));
    const last = block[block.length - 1] ?? ep;
    // Never un-ticks: only moves forward if this session goes further than what's already watched.
    const progress = isEpWatched(t, last) ? t.progress : tapEpisode(t, last);
    get().setProgress(t.id, progress);
  },

  saveSaga: (s) => {
    db.saveSaga(s);
    set({ savedSagas: [s, ...get().savedSagas.filter((x) => x.id !== s.id)] });
  },
  removeSaga: (id) => {
    db.deleteSaga(id);
    set({ savedSagas: get().savedSagas.filter((x) => x.id !== id) });
  },
}));

/** All sagas: TMDB collections you saved first, then the built-in ones. */
export function allSagas(saved: Saga[]): Saga[] {
  return [...saved, ...BUILTIN_SAGAS];
}

export const findSaga = (id: string, saved: Saga[]) => allSagas(saved).find((s) => s.id === id) ?? null;
