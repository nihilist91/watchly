import { t } from '@/i18n/core';
import { epLabel, isWaiting, nextEpisode } from './episodes';
import { dateTimeLabel, sessionEpisodes } from './format';
import { sagaProgress } from './sagaLogic';
import { DAY, runtimeLabel, startOfDay } from './time';
import type { Saga, Session, Title } from './types';

export interface UpNextItem {
  key: string;
  title: Title;
  /** What to watch: "S2E5", "Part 2 of Dune", runtime… */
  what: string;
  /** When: "Tonight · 21:00", or a reason. */
  when: string;
  kind: 'session' | 'episode' | 'saga' | 'list';
  session?: Session;
}

/** Home "Up next" list: planned sessions, then series in progress, then the next part of started sagas. */
export function upNext(titles: Title[], sessions: Session[], sagas: Saga[], now = Date.now(), limit = 8): UpNextItem[] {
  const byId = new Map(titles.map((x) => [x.id, x]));
  const out: UpNextItem[] = [];
  const used = new Set<string>();

  for (const s of sessions) {
    if (s.done || s.at < startOfDay(now)) continue;
    const title = byId.get(s.titleId);
    if (!title) continue;
    out.push({ key: `s:${s.id}`, title, what: sessionEpisodes(s) || runtimeLabel(title.runtime), when: dateTimeLabel(s.at), kind: 'session', session: s });
    used.add(title.id);
    if (out.length >= 3) break;
  }

  const series = titles.filter((x) => x.kind === 'tv' && x.status === 'watching' && !used.has(x.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  for (const x of series) {
    const next = nextEpisode(x);
    if (next) out.push({ key: `e:${x.id}`, title: x, what: epLabel(next), when: t('home.continue'), kind: 'episode' });
    else if (isWaiting(x) && x.nextAir) out.push({ key: `e:${x.id}`, title: x, what: `S${x.nextAir.s}E${x.nextAir.e}`, when: t('home.airs', { day: dateTimeLabel(x.nextAir.at).split(' · ')[0] }), kind: 'episode' });
    else continue;
    used.add(x.id);
  }

  for (const saga of sagas) {
    const p = sagaProgress(saga, titles);
    if (!p.started || p.done || !p.next?.title || used.has(p.next.title.id)) continue;
    out.push({ key: `g:${saga.id}`, title: p.next.title, what: t('saga.partOf', { n: p.next.index + 1, total: p.total }), when: saga.name, kind: 'saga' });
    used.add(p.next.title.id);
  }

  return out.slice(0, limit);
}

/** Sessions in the past that were never marked done (last 7 days). */
export const missedSessions = (sessions: Session[], now = Date.now()) => sessions.filter((s) => !s.done && s.at < now - 2 * 3600_000 && s.at > now - 7 * DAY);
