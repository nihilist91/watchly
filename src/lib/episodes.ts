import type { Season, Title } from './types';

export interface Ep {
  s: number;
  e: number;
}

export const epLabel = (ep: Ep) => `S${ep.s}E${ep.e}`;

export function parseEpLabel(label: string | null | undefined): Ep | null {
  const m = /^S(\d+)E(\d+)$/i.exec(label ?? '');
  return m ? { s: Number(m[1]), e: Number(m[2]) } : null;
}

const sorted = (seasons: Season[]) => [...seasons].filter((x) => x.n > 0 && x.episodes > 0).sort((a, b) => a.n - b.n);

export const totalEpisodes = (t: Pick<Title, 'seasons'>) => sorted(t.seasons).reduce((n, s) => n + s.episodes, 0);

export function watchedEpisodes(t: Pick<Title, 'seasons' | 'progress'>) {
  return sorted(t.seasons).reduce((n, s) => n + Math.min(s.episodes, Math.max(0, t.progress[s.n] ?? 0)), 0);
}

/** First episode not yet watched, in order. Null when everything known is watched. */
export function nextEpisode(t: Pick<Title, 'seasons' | 'progress'>): Ep | null {
  for (const s of sorted(t.seasons)) {
    const w = t.progress[s.n] ?? 0;
    if (w < s.episodes) return { s: s.n, e: w + 1 };
  }
  return null;
}

export const isEpWatched = (t: Pick<Title, 'progress'>, ep: Ep) => (t.progress[ep.s] ?? 0) >= ep.e;

/**
 * Tapping an episode: if it isn't watched, marks it and everything before it as watched.
 * If it is watched, un-watches it and everything after it.
 */
export function tapEpisode(t: Pick<Title, 'seasons' | 'progress'>, ep: Ep): Record<number, number> {
  const out: Record<number, number> = {};
  const watched = isEpWatched(t, ep);
  for (const s of sorted(t.seasons)) {
    const cur = Math.min(t.progress[s.n] ?? 0, s.episodes);
    if (s.n < ep.s) out[s.n] = watched ? cur : s.episodes;
    else if (s.n === ep.s) out[s.n] = watched ? ep.e - 1 : ep.e;
    else out[s.n] = watched ? 0 : cur;
  }
  return out;
}

/** Marks a whole season watched (and everything before it), or clears it (and everything after). */
export function tapSeason(t: Pick<Title, 'seasons' | 'progress'>, n: number): Record<number, number> {
  const season = t.seasons.find((s) => s.n === n);
  if (!season) return t.progress;
  const full = (t.progress[n] ?? 0) >= season.episodes;
  return full ? tapEpisode(t, { s: n, e: 1 }) : tapEpisode(t, { s: n, e: season.episodes });
}

/** Marks the next episode watched. */
export function advance(t: Pick<Title, 'seasons' | 'progress'>, count = 1): Record<number, number> {
  let cur: Pick<Title, 'seasons' | 'progress'> = t;
  for (let i = 0; i < count; i++) {
    const next = nextEpisode(cur);
    if (!next) break;
    cur = { seasons: cur.seasons, progress: tapEpisode(cur, next) };
  }
  return cur.progress;
}

/** The next `count` episodes after the current position (for planning). */
export function upcomingEpisodes(t: Pick<Title, 'seasons' | 'progress'>, count: number): Ep[] {
  const out: Ep[] = [];
  let cur: Pick<Title, 'seasons' | 'progress'> = t;
  for (let i = 0; i < count; i++) {
    const next = nextEpisode(cur);
    if (!next) break;
    out.push(next);
    cur = { seasons: cur.seasons, progress: tapEpisode(cur, next) };
  }
  return out;
}

export function remainingMinutes(t: Title) {
  return (totalEpisodes(t) - watchedEpisodes(t)) * (t.runtime ?? 0);
}

/** Fraction 0..1 of known episodes watched (films: 0 or 1). */
export function progressFraction(t: Title) {
  if (t.kind === 'movie') return t.status === 'watched' ? 1 : 0;
  const total = totalEpisodes(t);
  return total ? watchedEpisodes(t) / total : 0;
}

/** Caught up with everything aired, but the show is still running. */
export const isWaiting = (t: Title) => t.kind === 'tv' && totalEpisodes(t) > 0 && !nextEpisode(t) && !!t.tvStatus && /return|production|planned/i.test(t.tvStatus);
