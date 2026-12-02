import { totalEpisodes, watchedEpisodes } from './episodes';
import { monthKey } from './time';
import type { Genre, Title } from './types';

export interface Stats {
  films: number;
  series: number;
  episodes: number;
  minutes: number;
  avgRating: number | null;
  genres: { genre: Genre; count: number }[];
  months: { key: string; count: number }[];
  topRated: Title[];
  backlog: number;
  backlogMinutes: number;
}

export function computeStats(titles: Title[], now = Date.now()): Stats {
  let films = 0;
  let episodes = 0;
  let minutes = 0;
  let series = 0;
  let backlog = 0;
  let backlogMinutes = 0;
  const genreCount = new Map<Genre, number>();
  const monthCount = new Map<string, number>();
  const rated: number[] = [];

  for (const t of titles) {
    if (t.kind === 'movie') {
      if (t.status === 'watched') {
        const times = 1 + (t.rewatches || 0);
        films += 1;
        minutes += (t.runtime ?? 0) * times;
        if (t.watchedAt) monthCount.set(monthKey(t.watchedAt), (monthCount.get(monthKey(t.watchedAt)) ?? 0) + 1);
      } else if (t.status === 'want') {
        backlog++;
        backlogMinutes += t.runtime ?? 0;
      }
    } else {
      const w = watchedEpisodes(t);
      episodes += w;
      minutes += w * (t.runtime ?? 0);
      if (t.status === 'watched' || w > 0) series += 1;
      if (t.status === 'want' || t.status === 'watching') {
        backlog++;
        backlogMinutes += (totalEpisodes(t) - w) * (t.runtime ?? 0);
      }
      if (t.status === 'watched' && t.watchedAt) monthCount.set(monthKey(t.watchedAt), (monthCount.get(monthKey(t.watchedAt)) ?? 0) + 1);
    }
    if (t.status === 'watched' || t.status === 'watching') for (const g of t.genres) genreCount.set(g, (genreCount.get(g) ?? 0) + 1);
    if (t.rating) rated.push(t.rating);
  }

  const months: { key: string; count: number }[] = [];
  const d = new Date(now);
  for (let i = 11; i >= 0; i--) {
    const k = monthKey(new Date(d.getFullYear(), d.getMonth() - i, 15).getTime());
    months.push({ key: k, count: monthCount.get(k) ?? 0 });
  }

  return {
    films,
    series,
    episodes,
    minutes,
    avgRating: rated.length ? Math.round((rated.reduce((a, b) => a + b, 0) / rated.length) * 10) / 10 : null,
    genres: [...genreCount.entries()].map(([genre, count]) => ({ genre, count })).sort((a, b) => b.count - a.count),
    months,
    topRated: titles.filter((t) => (t.rating ?? 0) >= 4).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.watchedAt ?? 0) - (a.watchedAt ?? 0)).slice(0, 10),
    backlog,
    backlogMinutes,
  };
}
