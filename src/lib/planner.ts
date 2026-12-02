import { epLabel, nextEpisode, upcomingEpisodes } from './episodes';
import { sagaProgress } from './sagaLogic';
import { addDays, atTime, sameDay, startOfDay } from './time';
import type { Saga, Session, Title } from './types';

export interface PlanOptions {
  /** First day considered (any time that day). */
  from: number;
  /** How many days ahead to fill (7 = one week). */
  span: number;
  /** Weekdays to use, 0 = Monday … 6 = Sunday. */
  weekdays: number[];
  hour: number;
  minute: number;
  /** Episodes per night when the slot is a series. */
  episodesPerNight: number;
  remindBefore: number;
  /** Also plan films/series from the watchlist (not only what's in progress). */
  includeWatchlist: boolean;
}

export type Draft = Pick<Session, 'titleId' | 'at' | 'episode' | 'count' | 'remindBefore'>;

const released = (t: Title, now: number) => !(t.kind === 'movie' && t.releaseDate && t.releaseDate > now);

/** Fills free evenings with: series in progress, next saga parts, then the watchlist by priority. */
export function autoPlan(titles: Title[], sagas: Saga[], sessions: Session[], o: PlanOptions, now = Date.now()): Draft[] {
  const upcoming = sessions.filter((s) => !s.done && s.at >= startOfDay(now));
  const busyFilm = new Set(upcoming.filter((s) => !s.episode).map((s) => s.titleId));
  // Episodes already planned per series, so we continue after them.
  const plannedEps = new Map<string, number>();
  for (const s of upcoming) if (s.episode) plannedEps.set(s.titleId, (plannedEps.get(s.titleId) ?? 0) + (s.count || 1));

  // --- queues
  const series = titles
    .filter((t) => t.kind === 'tv' && t.status === 'watching' && nextEpisode(t))
    .sort((a, b) => b.priority - a.priority || b.updatedAt - a.updatedAt);
  const sagaNext: Title[] = [];
  for (const saga of sagas) {
    const p = sagaProgress(saga, titles);
    if (!p.started || !p.next?.title) continue;
    const t = p.next.title;
    if (t.status === 'want' && released(t, now) && !busyFilm.has(t.id)) sagaNext.push(t);
  }
  const watch = o.includeWatchlist
    ? titles
        .filter((t) => t.status === 'want' && released(t, now) && !busyFilm.has(t.id) && !sagaNext.includes(t))
        .sort((a, b) => b.priority - a.priority || a.addedAt - b.addedAt)
    : [];
  // A film from a saga part shouldn't be planned before its earlier parts: only the "next" part is queued above,
  // so drop later parts of started sagas from the watchlist queue.
  const blocked = new Set<string>();
  for (const saga of sagas) {
    const p = sagaProgress(saga, titles);
    if (!p.next) continue;
    for (const ps of p.parts) if (ps.title && ps.index > p.next.index && !ps.watched) blocked.add(ps.title.id);
  }
  const films = [...sagaNext, ...watch.filter((t) => !blocked.has(t.id))];

  // Series cursor: virtual progress that moves forward as we plan.
  const cursors = new Map(series.map((t) => [t.id, upcomingEpisodes(t, 999).slice(plannedEps.get(t.id) ?? 0)]));
  let si = 0;
  let fi = 0;
  let preferSeries = series.length > 0;

  const drafts: Draft[] = [];
  for (let d = 0; d < o.span; d++) {
    const day = addDays(startOfDay(o.from), d);
    const dow = (new Date(day).getDay() + 6) % 7;
    if (!o.weekdays.includes(dow)) continue;
    const at = atTime(day, o.hour, o.minute);
    if (at <= now) continue;
    if (upcoming.some((s) => sameDay(s.at, day))) continue;

    let placed = false;
    for (let attempt = 0; attempt < 2 && !placed; attempt++) {
      const trySeries = preferSeries ? attempt === 0 : attempt === 1;
      if (trySeries) {
        // Round-robin over series that still have episodes left.
        for (let k = 0; k < series.length && !placed; k++) {
          const t = series[(si + k) % series.length];
          const eps = cursors.get(t.id) ?? [];
          if (!eps.length) continue;
          const block = eps.splice(0, Math.max(1, o.episodesPerNight));
          drafts.push({ titleId: t.id, at, episode: epLabel(block[0]), count: block.length, remindBefore: o.remindBefore });
          si = (si + k + 1) % series.length;
          placed = true;
        }
      } else if (fi < films.length) {
        const t = films[fi++];
        if (t.kind === 'tv') {
          const first = nextEpisode(t) ?? { s: 1, e: 1 };
          drafts.push({ titleId: t.id, at, episode: epLabel(first), count: Math.max(1, o.episodesPerNight), remindBefore: o.remindBefore });
        } else drafts.push({ titleId: t.id, at, episode: null, count: 1, remindBefore: o.remindBefore });
        placed = true;
      }
    }
    if (!placed) break;
    preferSeries = !preferSeries;
  }
  return drafts;
}
