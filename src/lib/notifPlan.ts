import { t } from '@/i18n/core';
import { sessionEpisodes } from './format';
import { pickTonight } from './pick';
import { sagaProgress } from './sagaLogic';
import { addDays, atTime, DAY, hhmm, MIN, runtimeLabel, startOfDay } from './time';
import type { Saga, Session, Settings, Title } from './types';

/** Android caps pending alarms per app; stay well below it. */
const MAX_SCHEDULED = 60;

export const CAT_SESSION = 'watchly-session';
export const ACTION_WATCHED = 'WATCHED';
export const ACTION_SNOOZE = 'SNOOZE';

export interface Planned {
  at: number;
  title: string;
  body: string;
  url: string;
  category?: string;
  sessionId?: string;
}

/** Everything Watchly wants to remind you about, as plain data (easy to test). */
export function planNotifications(titles: Title[], sessions: Session[], sagas: Saga[], settings: Settings, now = Date.now()): Planned[] {
  const out: Planned[] = [];
  const byId = new Map(titles.map((x) => [x.id, x]));
  const h = settings.notifyHour;

  // 1) Planned watch sessions: before the start, and a "did you watch it?" the next day if still not done.
  for (const s of sessions) {
    if (s.done) continue;
    const title = byId.get(s.titleId);
    if (!title) continue;
    const eps = sessionEpisodes(s);
    const what = eps ? `${title.title} · ${eps}` : title.title;
    const len = title.kind === 'movie' ? runtimeLabel(title.runtime) : title.runtime ? runtimeLabel(title.runtime * (s.count || 1)) : '';
    out.push({
      at: s.at - s.remindBefore * MIN,
      title: '🎬 ' + (s.remindBefore ? t('notif.sessionSoonTitle', { title: what, time: hhmm(s.at) }) : t('notif.sessionNowTitle', { title: what })),
      body: [len, title.platform, s.note].filter(Boolean).join(' · ') || t('notif.sessionBody'),
      url: `/title/${title.id}`,
      category: CAT_SESSION,
      sessionId: s.id,
    });
    const followUp = atTime(addDays(s.at, 1), h);
    out.push({
      at: Math.max(followUp, s.at + 3 * 60 * MIN),
      title: '🤔 ' + t('notif.missedTitle', { title: what }),
      body: t('notif.missedBody'),
      url: `/schedule?sessionId=${s.id}`,
      category: CAT_SESSION,
      sessionId: s.id,
    });
  }

  for (const x of titles) {
    // 2) New episodes of series you follow.
    if (x.kind === 'tv' && x.nextAir && (x.status === 'watching' || x.status === 'want')) {
      out.push({
        at: atTime(x.nextAir.at, h),
        title: '📺 ' + t('notif.newEpTitle', { title: x.title }),
        body: t('notif.newEpBody', { ep: `S${x.nextAir.s}E${x.nextAir.e}`, name: x.nextAir.name ?? '' }).trim(),
        url: `/title/${x.id}`,
      });
    }
    // 3) Release day of films on your list.
    if (x.kind === 'movie' && x.status === 'want' && x.releaseDate && x.releaseDate > now) {
      out.push({ at: atTime(x.releaseDate, h), title: '🍿 ' + t('notif.releaseTitle', { title: x.title }), body: t('notif.releaseBody'), url: `/title/${x.id}` });
    }
  }

  // 4) Saga nudge: two days after you watched a part, if the next one is waiting on your list.
  for (const saga of sagas) {
    const p = sagaProgress(saga, titles);
    if (!p.started || !p.next?.title || p.next.title.status !== 'want') continue;
    const prev = p.parts[p.next.index - 1];
    const watchedAt = prev?.title?.watchedAt;
    if (!watchedAt || now - watchedAt > 14 * DAY) continue;
    out.push({
      at: atTime(addDays(watchedAt, 2), h),
      title: '🎞️ ' + t('notif.sagaTitle', { n: p.next.index + 1, saga: saga.name }),
      body: p.next.title.title,
      url: `/saga/${encodeURIComponent(saga.id)}`,
    });
  }

  // 5) Weekend pick: Friday evening, a suggestion from your watchlist (stable for the week).
  if (settings.weekendPick) {
    const day = startOfDay(now);
    const dow = new Date(day).getDay(); // 5 = Friday
    const friday = addDays(day, (5 - dow + 7) % 7);
    let seed = Math.floor(friday / DAY);
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const pick = pickTonight(titles, { kind: 'any', maxMinutes: null, genres: [] }, rand);
    if (pick) {
      out.push({
        at: atTime(friday, h),
        title: '🍿 ' + t('notif.weekendTitle', { title: pick.title }),
        body: [pick.kind === 'movie' ? runtimeLabel(pick.runtime) : t('kind.tv'), t('notif.weekendBody')].filter(Boolean).join(' · '),
        url: `/title/${pick.id}`,
      });
    }
  }

  return out
    .filter((n) => n.at > now + 30_000)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_SCHEDULED);
}

