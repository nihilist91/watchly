// Glue between TMDB and the library: add, link to sagas, refresh airing series.
import { allSagas, useApp } from '@/store/useApp';
import { matchesPart, norm, sagaProgress } from './sagaLogic';
import * as tmdb from './tmdb';
import type { Kind, Saga, Status, Title } from './types';

const key = () => tmdb.effectiveKey(useApp.getState().settings.tmdbKey);
export const hasTmdb = () => !!key();

/** Links a film to its TMDB collection (saved as a saga), returning the saga fields for the title. */
async function linkCollection(col: { id: number } | null, tmdbId: number | null | undefined): Promise<Pick<Title, 'sagaId' | 'sagaOrder'>> {
  if (!col || !tmdbId) return { sagaId: null, sagaOrder: null };
  const app = useApp.getState();
  const id = `c:${col.id}`;
  let saga = app.savedSagas.find((s) => s.id === id);
  if (!saga) {
    try {
      saga = await tmdb.collection(key(), col.id);
      app.saveSaga(saga);
    } catch {
      return { sagaId: null, sagaOrder: null };
    }
  }
  const order = saga.parts.findIndex((p) => p.tmdbId === tmdbId);
  return { sagaId: id, sagaOrder: order >= 0 ? order : null };
}

/** Adds a search hit with full details (runtime, seasons, collection). Falls back to the hit alone offline. */
export async function addFromHit(hit: tmdb.SearchHit, status: Status = 'want', extra: Partial<Title> = {}): Promise<Title> {
  const app = useApp.getState();
  let fields: Partial<Title> = tmdb.hitToTitle(hit);
  let saga: Pick<Title, 'sagaId' | 'sagaOrder'> = { sagaId: null, sagaOrder: null };
  try {
    const d = await tmdb.details(key(), hit.kind, hit.tmdbId);
    fields = { ...fields, ...d.title };
    saga = await linkCollection(d.collection, hit.tmdbId);
  } catch {
    // keep basic fields
  }
  return app.addTitle({ ...fields, ...saga, ...extra, kind: hit.kind, title: fields.title ?? hit.title, status });
}

/** Best search match for a title typed offline (same kind, closest year). */
export async function findMatch(title: string, kind: Kind, year: number | null): Promise<tmdb.SearchHit | null> {
  const hits = await tmdb.search(key(), title, kind);
  if (!hits.length) return null;
  const n = norm(title);
  const scored = hits.slice(0, 8).map((h, i) => {
    let s = 10 - i;
    if (norm(h.title) === n || (h.originalTitle && norm(h.originalTitle) === n)) s += 20;
    if (year && h.year) s += Math.abs(h.year - year) === 0 ? 25 : Math.abs(h.year - year) === 1 ? 10 : -15;
    return { h, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored[0].s > 5 ? scored[0].h : null;
}

/** Fills posters/runtime/seasons for a title (searches TMDB if it was added offline). Returns true if updated. */
export async function refreshTitle(id: string): Promise<boolean> {
  const app = useApp.getState();
  const t = app.titles.find((x) => x.id === id);
  if (!t || !key()) return false;
  let tmdbId = t.tmdbId;
  if (!tmdbId) {
    const m = await findMatch(t.title, t.kind, t.year);
    if (!m) return false;
    tmdbId = m.tmdbId;
  }
  const d = await tmdb.details(key(), t.kind, tmdbId);
  const saga = t.sagaId?.startsWith('b:') ? { sagaId: t.sagaId, sagaOrder: t.sagaOrder } : await linkCollection(d.collection, tmdbId);
  // Keep the user's own title text only if it was typed in another language than the results.
  app.updateTitle(id, { ...d.title, ...saga, tmdbId, kind: t.kind });
  return true;
}

let refreshing = false;
/** Refreshes airing series (next episode dates) and upcoming films. Cheap: only titles that can change. */
export async function refreshAiring(force = false) {
  const app = useApp.getState();
  if (refreshing || !key()) return;
  const last = Number(app.settings.lastRefresh ?? 0);
  if (!force && Date.now() - last < 12 * 3600_000) return;
  refreshing = true;
  try {
    const targets = app.titles.filter(
      (t) =>
        t.tmdbId &&
        ((t.kind === 'tv' && (t.status === 'watching' || t.status === 'want') && !/ended|canceled/i.test(t.tvStatus ?? '')) ||
          (t.kind === 'movie' && t.status === 'want' && (!t.releaseDate || t.releaseDate > Date.now() - 30 * 86_400_000))),
    );
    for (const t of targets.slice(0, 40)) {
      try {
        const d = await tmdb.details(key(), t.kind, t.tmdbId!);
        const cur = useApp.getState().titles.find((x) => x.id === t.id);
        if (!cur) continue;
        useApp.getState().updateTitle(t.id, {
          seasons: d.title.seasons ?? cur.seasons,
          nextAir: d.title.nextAir ?? null,
          tvStatus: d.title.tvStatus ?? cur.tvStatus,
          releaseDate: d.title.releaseDate ?? cur.releaseDate,
          runtime: cur.runtime ?? d.title.runtime ?? null,
          poster: cur.poster ?? d.title.poster ?? null,
        });
      } catch (e) {
        if (e instanceof tmdb.TmdbError && (e.code === 'auth' || e.code === 'network')) break;
      }
    }
    useApp.getState().setSetting('lastRefresh', Date.now());
  } finally {
    refreshing = false;
  }
}

/** Adds one part of a saga to the watchlist (with TMDB details when available). */
export async function addSagaPart(saga: Saga, index: number): Promise<Title> {
  const part = saga.parts[index];
  const link = { sagaId: saga.id, sagaOrder: index };
  if (key()) {
    try {
      const hit = part.tmdbId ? ({ tmdbId: part.tmdbId, kind: 'movie', title: part.title } as tmdb.SearchHit) : await findMatch(part.title, 'movie', part.year);
      if (hit) {
        const d = await tmdb.details(key(), 'movie', hit.tmdbId);
        return useApp.getState().addTitle({ ...d.title, ...link, kind: 'movie', title: d.title.title ?? part.title, status: 'want' });
      }
    } catch {
      // fall back to an offline entry
    }
  }
  return useApp.getState().addTitle({ kind: 'movie', title: part.title, year: part.year || null, poster: part.poster ?? null, ...link, genres: saga.genres, status: 'want' });
}

/**
 * Adds every part of a saga that isn't in the library yet, in order, to the watchlist.
 * With TMDB, parts get posters and runtimes; offline they're added by name/year.
 */
export async function addSagaToList(saga: Saga, onProgress?: (done: number, total: number) => void): Promise<number> {
  const p = sagaProgress(saga, useApp.getState().titles);
  const missing = p.parts.filter((x) => !x.title);
  for (const [i, ps] of missing.entries()) {
    onProgress?.(i, missing.length);
    await addSagaPart(saga, ps.index);
  }
  // Titles already in the library that match a part get linked too (so ordering & nudges work).
  for (const ps of p.parts) if (ps.title && ps.title.sagaId !== saga.id) useApp.getState().updateTitle(ps.title.id, { sagaId: saga.id, sagaOrder: ps.index });
  onProgress?.(missing.length, missing.length);
  return missing.length;
}

/** The saga a title belongs to (by link, or by matching a built-in saga's parts). */
export function sagaOfTitle(t: Title): Saga | null {
  const sagas = allSagas(useApp.getState().savedSagas);
  if (t.sagaId) {
    const s = sagas.find((x) => x.id === t.sagaId);
    if (s) return s;
  }
  return sagas.find((s) => s.parts.some((p) => matchesPart(t, p))) ?? null;
}
