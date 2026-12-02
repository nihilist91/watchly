// Minimal TMDB client (https://developer.themoviedb.org). Optional: the app works offline without it.
import { tmdbLang } from '@/i18n/core';
import { parseDay } from './time';
import type { Genre, Kind, NextAir, Saga, Season, Title } from './types';

const API = 'https://api.themoviedb.org/3';
export const IMG = (path: string | null | undefined, size: 'w154' | 'w342' | 'w500' | 'w780' | 'original' = 'w342') => (path ? `https://image.tmdb.org/t/p/${size}${path}` : null);

export class TmdbError extends Error {
  constructor(
    message: string,
    public code: 'nokey' | 'auth' | 'network' | 'notfound' | 'other',
  ) {
    super(message);
  }
}

/** The key typed in Settings wins; otherwise the one baked in at build time (GitHub secret TMDB_KEY). */
export const builtinKey = () => (process.env.EXPO_PUBLIC_TMDB_KEY ?? '').trim();
export const effectiveKey = (settingsKey: string) => settingsKey.trim() || builtinKey();

async function get<T>(key: string, path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  key = key.trim();
  if (!key) throw new TmdbError('No TMDB key', 'nokey');
  // v4 "API Read Access Token" is a JWT (eyJ…); v3 keys are 32 hex chars.
  const bearer = key.startsWith('eyJ');
  const q = new URLSearchParams();
  if (!bearer) q.set('api_key', key);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
  let res: Response;
  try {
    res = await fetch(`${API}${path}?${q.toString()}`, { headers: bearer ? { Authorization: `Bearer ${key}`, accept: 'application/json' } : { accept: 'application/json' } });
  } catch {
    throw new TmdbError('Network error', 'network');
  }
  if (res.status === 401) throw new TmdbError('Invalid TMDB key', 'auth');
  if (res.status === 404) throw new TmdbError('Not found', 'notfound');
  if (!res.ok) throw new TmdbError(`TMDB ${res.status}`, 'other');
  return (await res.json()) as T;
}

// ---------- genres ----------
const GENRE_MAP: Record<number, Genre[]> = {
  28: ['action'],
  12: ['adventure'],
  16: ['animation'],
  35: ['comedy'],
  80: ['crime'],
  99: ['documentary'],
  18: ['drama'],
  10751: ['family'],
  14: ['fantasy'],
  36: ['history'],
  27: ['horror'],
  10402: ['music'],
  9648: ['mystery'],
  10749: ['romance'],
  878: ['scifi'],
  53: ['thriller'],
  10752: ['war'],
  37: ['western'],
  10759: ['action', 'adventure'],
  10762: ['kids'],
  10764: ['reality'],
  10765: ['scifi', 'fantasy'],
  10768: ['war'],
};
export function mapGenres(ids: number[] = []): Genre[] {
  const out = new Set<Genre>();
  for (const id of ids) for (const g of GENRE_MAP[id] ?? []) out.add(g);
  return [...out];
}
const REVERSE: Partial<Record<Genre, number>> = Object.fromEntries(Object.entries(GENRE_MAP).filter(([, g]) => g.length === 1).map(([id, g]) => [g[0], Number(id)]));
export const genreId = (g: Genre) => REVERSE[g];

// ---------- search ----------
export interface SearchHit {
  tmdbId: number;
  kind: Kind;
  title: string;
  originalTitle: string | null;
  year: number | null;
  poster: string | null;
  backdrop: string | null;
  overview: string | null;
  genres: Genre[];
  rating: number | null;
  releaseDate: number | null;
}

interface RawItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  genre_ids?: number[];
  vote_average?: number;
  popularity?: number;
}

function toHit(r: RawItem, kind?: Kind): SearchHit | null {
  const k: Kind | null = kind ?? (r.media_type === 'movie' ? 'movie' : r.media_type === 'tv' ? 'tv' : null);
  if (!k) return null;
  const date = k === 'movie' ? r.release_date : r.first_air_date;
  const title = (k === 'movie' ? r.title : r.name) ?? '';
  const orig = (k === 'movie' ? r.original_title : r.original_name) ?? null;
  return {
    tmdbId: r.id,
    kind: k,
    title,
    originalTitle: orig && orig !== title ? orig : null,
    year: date ? Number(date.slice(0, 4)) || null : null,
    poster: r.poster_path ?? null,
    backdrop: r.backdrop_path ?? null,
    overview: r.overview || null,
    genres: mapGenres(r.genre_ids),
    rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
    releaseDate: parseDay(date),
  };
}

export async function search(key: string, query: string, kind: Kind | 'any' = 'any'): Promise<SearchHit[]> {
  const path = kind === 'any' ? '/search/multi' : `/search/${kind}`;
  const res = await get<{ results: RawItem[] }>(key, path, { query, language: tmdbLang(), include_adult: 'false' });
  return res.results.map((r) => toHit(r, kind === 'any' ? undefined : kind)).filter((h): h is SearchHit => !!h && !!h.title);
}

export async function trending(key: string): Promise<SearchHit[]> {
  const res = await get<{ results: RawItem[] }>(key, '/trending/all/week', { language: tmdbLang() });
  return res.results.map((r) => toHit(r)).filter((h): h is SearchHit => !!h);
}

export async function recommendations(key: string, kind: Kind, id: number): Promise<SearchHit[]> {
  const res = await get<{ results: RawItem[] }>(key, `/${kind}/${id}/recommendations`, { language: tmdbLang() });
  return res.results.map((r) => toHit(r, kind)).filter((h): h is SearchHit => !!h);
}

// ---------- details ----------
export interface Details {
  title: Partial<Title>;
  collection: { id: number; name: string } | null;
}

interface RawMovie extends RawItem {
  runtime?: number | null;
  genres?: { id: number }[];
  belongs_to_collection?: { id: number; name: string } | null;
}
interface RawTv extends RawItem {
  episode_run_time?: number[];
  genres?: { id: number }[];
  status?: string;
  seasons?: { season_number: number; episode_count: number; air_date?: string | null }[];
  next_episode_to_air?: { air_date?: string; season_number: number; episode_number: number; name?: string } | null;
  last_episode_to_air?: { runtime?: number | null } | null;
}

export async function details(key: string, kind: Kind, id: number): Promise<Details> {
  if (kind === 'movie') {
    const m = await get<RawMovie>(key, `/movie/${id}`, { language: tmdbLang() });
    const hit = toHit(m, 'movie')!;
    return {
      title: { ...hitFields(hit), genres: mapGenres((m.genres ?? []).map((g) => g.id)), runtime: m.runtime || null, releaseDate: parseDay(m.release_date) },
      collection: m.belongs_to_collection ? { id: m.belongs_to_collection.id, name: m.belongs_to_collection.name } : null,
    };
  }
  const tv = await get<RawTv>(key, `/tv/${id}`, { language: tmdbLang() });
  const hit = toHit(tv, 'tv')!;
  const seasons: Season[] = (tv.seasons ?? []).filter((s) => s.season_number > 0 && s.episode_count > 0).map((s) => ({ n: s.season_number, episodes: s.episode_count, air: parseDay(s.air_date) }));
  const nx = tv.next_episode_to_air;
  const nextAir: NextAir | null = nx?.air_date ? { at: parseDay(nx.air_date)!, s: nx.season_number, e: nx.episode_number, name: nx.name ?? null } : null;
  const runtime = tv.episode_run_time?.[0] || tv.last_episode_to_air?.runtime || null;
  return {
    title: { ...hitFields(hit), genres: mapGenres((tv.genres ?? []).map((g) => g.id)), runtime, seasons: trimUnaired(seasons, nextAir), nextAir, tvStatus: tv.status ?? null },
    collection: null,
  };
}

/** TMDB lists a season's full episode count before it airs; keep only what has aired so "next episode" is real. */
function trimUnaired(seasons: Season[], next: NextAir | null): Season[] {
  if (!next || next.at <= Date.now()) return seasons;
  return seasons
    .filter((s) => s.n <= next.s)
    .map((s) => (s.n === next.s ? { ...s, episodes: next.e - 1 } : s))
    .filter((s) => s.episodes > 0);
}

const hitFields = (h: SearchHit): Partial<Title> => ({
  tmdbId: h.tmdbId,
  kind: h.kind,
  title: h.title,
  originalTitle: h.originalTitle,
  year: h.year,
  poster: h.poster,
  backdrop: h.backdrop,
  overview: h.overview,
  genres: h.genres,
  releaseDate: h.kind === 'movie' ? h.releaseDate : null,
});

export const hitToTitle = hitFields;

// ---------- collections (sagas) ----------
interface RawCollection {
  id: number;
  name: string;
  overview?: string;
  poster_path?: string | null;
  parts: RawItem[];
}

export async function collection(key: string, id: number): Promise<Saga> {
  const c = await get<RawCollection>(key, `/collection/${id}`, { language: tmdbLang() });
  const parts = c.parts
    .filter((p) => p.release_date || p.title)
    .sort((a, b) => (a.release_date || '9999').localeCompare(b.release_date || '9999'))
    .map((p) => ({ title: p.title ?? '', year: Number((p.release_date ?? '').slice(0, 4)) || 0, tmdbId: p.id, poster: p.poster_path ?? null }));
  const genres = mapGenres([...new Set(c.parts.flatMap((p) => p.genre_ids ?? []))]).slice(0, 3);
  return { id: `c:${c.id}`, name: c.name, genres, parts, builtin: false, poster: c.poster_path ?? null, overview: c.overview || null };
}

export async function searchCollections(key: string, query: string): Promise<{ id: number; name: string; poster: string | null }[]> {
  const res = await get<{ results: { id: number; name: string; poster_path?: string | null }[] }>(key, '/search/collection', { query, language: tmdbLang() });
  return res.results.map((r) => ({ id: r.id, name: r.name, poster: r.poster_path ?? null }));
}

// ---------- where to watch ----------
export interface Provider {
  name: string;
  logo: string | null;
  type: 'stream' | 'rent' | 'buy' | 'free';
}

export async function providers(key: string, kind: Kind, id: number, region: string): Promise<Provider[]> {
  const res = await get<{ results: Record<string, Record<string, { provider_name: string; logo_path?: string }[] | string>> }>(key, `/${kind}/${id}/watch/providers`);
  const r = res.results[region.toUpperCase()];
  if (!r) return [];
  const out: Provider[] = [];
  const seen = new Set<string>();
  const add = (list: unknown, type: Provider['type']) => {
    if (!Array.isArray(list)) return;
    for (const p of list as { provider_name: string; logo_path?: string }[]) {
      if (seen.has(p.provider_name)) continue;
      seen.add(p.provider_name);
      out.push({ name: p.provider_name, logo: p.logo_path ?? null, type });
    }
  };
  add(r.flatrate, 'stream');
  add(r.free, 'free');
  add(r.ads, 'free');
  add(r.rent, 'rent');
  add(r.buy, 'buy');
  return out;
}

/** Quick check used by the Settings "Test" button. */
export async function testKey(key: string) {
  await get(key, '/configuration');
}
