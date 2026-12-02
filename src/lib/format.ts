import { locale, t } from '@/i18n/core';
import { epLabel, parseEpLabel } from './episodes';
import { addDays, DAY, hhmm, sameDay, startOfDay } from './time';
import type { Session, Title } from './types';

export function dayLabel(ts: number, now = Date.now()) {
  if (sameDay(ts, now)) return t('day.today');
  if (sameDay(ts, addDays(now, 1))) return t('day.tomorrow');
  if (sameDay(ts, addDays(now, -1))) return t('day.yesterday');
  const diff = Math.round((startOfDay(ts) - startOfDay(now)) / DAY);
  const opts: Intl.DateTimeFormatOptions = diff > 0 && diff < 7 ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' };
  if (Math.abs(diff) > 300) opts.year = 'numeric';
  return safeDate(ts, opts);
}

export const dateTimeLabel = (ts: number) => `${dayLabel(ts)} · ${hhmm(ts)}`;

export function safeDate(ts: number, opts: Intl.DateTimeFormatOptions) {
  try {
    return new Date(ts).toLocaleDateString(locale(), opts);
  } catch {
    return new Date(ts).toDateString();
  }
}

export const weekdayShort = (ts: number) => safeDate(ts, { weekday: 'short' });
export const monthShort = (ts: number) => safeDate(ts, { month: 'short' });

/** "in 3 days", "today", "2 days ago" */
export function relDays(ts: number, now = Date.now()) {
  const d = Math.round((startOfDay(ts) - startOfDay(now)) / DAY);
  if (d === 0) return t('day.today');
  if (d === 1) return t('day.tomorrow');
  if (d > 1) return t('day.inDays', { n: d });
  if (d === -1) return t('day.yesterday');
  return t('day.daysAgo', { n: -d });
}

/** "S2E5" or "S2E5–E6" / "S2E9 +2" for multi-episode sessions. */
export function sessionEpisodes(s: Pick<Session, 'episode' | 'count'>) {
  if (!s.episode) return '';
  const ep = parseEpLabel(s.episode);
  if (!ep) return s.episode;
  if ((s.count || 1) <= 1) return epLabel(ep);
  return `${epLabel(ep)} +${s.count - 1}`;
}

export function titleLine(t0: Pick<Title, 'year' | 'kind'>) {
  return [t0.year ? String(t0.year) : null, t(t0.kind === 'movie' ? 'kind.movie' : 'kind.tv')].filter(Boolean).join(' · ');
}
