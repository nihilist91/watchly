import { nextEpisode } from './episodes';
import type { Genre, Kind, Title } from './types';

export interface PickFilter {
  kind: Kind | 'any';
  /** Minutes available (null = no limit). For series: one episode must fit. */
  maxMinutes: number | null;
  genres: Genre[];
}

/** Candidates for "what should I watch tonight?" — the watchlist plus series in progress. */
export function candidates(titles: Title[], f: PickFilter): Title[] {
  return titles.filter((t) => {
    if (f.kind !== 'any' && t.kind !== f.kind) return false;
    if (t.kind === 'movie' && t.status !== 'want') return false;
    if (t.kind === 'tv' && !(t.status === 'want' || (t.status === 'watching' && (nextEpisode(t) || !t.seasons.length)))) return false;
    if (t.kind === 'movie' && t.releaseDate && t.releaseDate > Date.now()) return false;
    if (f.maxMinutes && t.runtime && t.runtime > f.maxMinutes) return false;
    if (f.genres.length && !t.genres.some((g) => f.genres.includes(g))) return false;
    return true;
  });
}

/** Weight: priority dominates, long-waiting titles get a boost, series in progress a small one. */
export function weightOf(t: Title, now = Date.now()) {
  const days = Math.max(0, (now - t.addedAt) / 86_400_000);
  return (1 + t.priority * 2) * (1 + Math.min(days, 120) / 60) * (t.status === 'watching' ? 1.4 : 1);
}

export function weightedPick<T>(items: T[], weight: (x: T) => number, rand = Math.random): T | null {
  if (!items.length) return null;
  const ws = items.map(weight);
  const total = ws.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function pickTonight(titles: Title[], f: PickFilter, rand = Math.random, exclude: string[] = []) {
  const pool = candidates(titles, f).filter((t) => !exclude.includes(t.id));
  return weightedPick(pool, (t) => weightOf(t), rand);
}
