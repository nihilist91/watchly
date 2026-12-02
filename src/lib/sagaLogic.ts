import type { Genre, Saga, SagaPart, Title } from './types';

/** Lower-case, accents/punctuation removed, "&"→"and", leading articles dropped. */
export function norm(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[–—-]/g, ' ')
    .replace(/[^a-z0-9؀-ۿ ]+/g, '')
    .replace(/\b(the|a|an|le|la|les)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Does a library title correspond to this saga part? */
export function matchesPart(t: Pick<Title, 'title' | 'originalTitle' | 'year' | 'tmdbId' | 'kind'>, p: SagaPart): boolean {
  if (t.kind !== 'movie') return false;
  if (p.tmdbId && t.tmdbId) return p.tmdbId === t.tmdbId;
  const yearOk = !t.year || !p.year || Math.abs(t.year - p.year) <= 1;
  if (!yearOk) return false;
  const pn = norm(p.title);
  for (const name of [t.title, t.originalTitle]) {
    if (!name) continue;
    const tn = norm(name);
    if (!tn || !pn) continue;
    if (tn === pn) return true;
    // "Ghost Protocol" ⊂ "Mission Impossible Ghost Protocol" — only when the year matches exactly.
    if (t.year === p.year && (tn.endsWith(pn) || pn.endsWith(tn)) && Math.min(tn.length, pn.length) >= 4) return true;
  }
  return false;
}

export interface PartState {
  part: SagaPart;
  index: number;
  title: Title | null;
  watched: boolean;
}

export interface SagaProgress {
  parts: PartState[];
  watched: number;
  total: number;
  /** First unwatched part, in order. */
  next: PartState | null;
  started: boolean;
  done: boolean;
}

export function sagaProgress(saga: Saga, titles: Title[]): SagaProgress {
  const parts = saga.parts.map((part, index) => {
    const title = titles.find((t) => (t.sagaId === saga.id && t.sagaOrder === index) || matchesPart(t, part)) ?? null;
    return { part, index, title, watched: title?.status === 'watched' };
  });
  const watched = parts.filter((p) => p.watched).length;
  const next = parts.find((p) => !p.watched) ?? null;
  return { parts, watched, total: parts.length, next, started: watched > 0, done: watched === parts.length };
}

export type PartsBucket = '2' | '3' | '4+';
export const bucketOf = (n: number): PartsBucket => (n <= 2 ? '2' : n === 3 ? '3' : '4+');

/** How much the user likes each genre, from what they watched and rated (0 when nothing known). */
export function genreAffinity(titles: Title[]): Partial<Record<Genre, number>> {
  const out: Partial<Record<Genre, number>> = {};
  for (const t of titles) {
    if (t.status !== 'watched' && t.status !== 'watching') continue;
    const w = t.rating ? (t.rating - 2.5) / 2.5 + 0.5 : 0.5; // 0 (hated) … 1.5 (loved)
    for (const g of t.genres) out[g] = (out[g] ?? 0) + w;
  }
  return out;
}

export interface SagaSuggestion {
  saga: Saga;
  progress: SagaProgress;
  score: number;
  reason: 'continue' | 'genre' | 'short' | 'popular';
}

/**
 * Ranks sagas to suggest: the ones you've started first, then by how well they fit
 * the genres you watch, preferring short sagas (2–3 parts) for an easy weekend.
 */
export function suggestSagas(sagas: Saga[], titles: Title[], limit = 12): SagaSuggestion[] {
  const aff = genreAffinity(titles);
  const max = Math.max(1, ...Object.values(aff).map((v) => v ?? 0));
  const out: SagaSuggestion[] = [];
  for (const saga of sagas) {
    const progress = sagaProgress(saga, titles);
    if (progress.done) continue;
    let score = 0;
    let reason: SagaSuggestion['reason'] = 'popular';
    if (progress.started) {
      score += 100 + (progress.watched / progress.total) * 50;
      reason = 'continue';
    }
    const g = saga.genres.reduce((s, x) => s + (aff[x] ?? 0), 0) / max;
    if (g > 0) {
      score += g * 20;
      if (reason === 'popular') reason = 'genre';
    }
    if (saga.parts.length <= 3) {
      score += 6;
      if (reason === 'popular') reason = 'short';
    }
    // A little stable variety so the list isn't always alphabetical.
    score += (hash(saga.id) % 100) / 100;
    out.push({ saga, progress, score, reason });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
