import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { ChoiceRow, Label, Notice, toast, ToggleRow } from '@/components/kit';
import { Poster } from '@/components/Poster';
import { Button, Card, Chip, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { dateTimeLabel, sessionEpisodes, weekdayShort } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { requestNotificationPermission } from '@/lib/notifications';
import { autoPlan, type Draft } from '@/lib/planner';
import { sagaProgress } from '@/lib/sagaLogic';
import { addDays, atTime, runtimeLabel, sameDay, startOfDay, startOfWeek } from '@/lib/time';
import { useNow } from '@/lib/useNow';
import { allSagas, findSaga, useApp } from '@/store/useApp';

export default function AutoPlan() {
  const t = useT();
  const { sagaId } = useLocalSearchParams<{ sagaId?: string }>();
  const settings = useApp((s) => s.settings);
  const titles = useApp((s) => s.titles);
  const sessions = useApp((s) => s.sessions);
  const saved = useApp((s) => s.savedSagas);
  const saga = sagaId ? findSaga(decodeURIComponent(sagaId), saved) : null;

  const [weekdays, setWeekdays] = useState<number[]>(saga ? [4, 5, 6] : [0, 1, 2, 3, 4, 5, 6]);
  const [hour, setHour] = useState(settings.sessionHour);
  const [span, setSpan] = useState(saga ? 14 : 7);
  const [perNight, setPerNight] = useState(2);
  const [includeWatchlist, setIncludeWatchlist] = useState(true);

  const now = useNow();
  const monday = startOfWeek(now);
  const dayNames = [0, 1, 2, 3, 4, 5, 6].map((i) => weekdayShort(addDays(monday, i)));

  const drafts: Draft[] = useMemo(() => {
    const o = { from: now, span, weekdays, hour, minute: 0, episodesPerNight: perNight, remindBefore: settings.remindBefore, includeWatchlist };
    if (!saga) return autoPlan(titles, allSagas(saved), sessions, o, now);
    // Marathon: the remaining parts of this saga, in order, one per chosen night.
    const parts = sagaProgress(saga, titles).parts.filter((p) => p.title && !p.watched).map((p) => p.title!);
    const out: Draft[] = [];
    const busy = sessions.filter((s) => !s.done);
    for (let d = 0; d < span && out.length < parts.length; d++) {
      const day = addDays(startOfDay(now), d);
      if (!weekdays.includes((new Date(day).getDay() + 6) % 7)) continue;
      const at = atTime(day, hour);
      if (at <= now || busy.some((s) => sameDay(s.at, day))) continue;
      out.push({ titleId: parts[out.length].id, at, episode: null, count: 1, remindBefore: settings.remindBefore });
    }
    return out;
  }, [now, saga, titles, saved, sessions, span, weekdays, hour, perNight, includeWatchlist, settings.remindBefore]);

  const byId = useMemo(() => new Map(titles.map((x) => [x.id, x])), [titles]);
  const total = drafts.reduce((n, d) => {
    const x = byId.get(d.titleId);
    return n + (x?.runtime ?? 0) * (x?.kind === 'tv' ? d.count : 1);
  }, 0);

  const apply = async () => {
    const app = useApp.getState();
    for (const d of drafts) app.addSession(d);
    haptic.success();
    if (settings.notifications) await requestNotificationPermission().catch(() => false);
    toast(t('autoplan.done', { n: drafts.length }));
    router.back();
  };

  const toggleDay = (i: number) => setWeekdays(weekdays.includes(i) ? weekdays.filter((x) => x !== i) : [...weekdays, i].sort());

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 50 }}>
      {saga ? <Notice icon="layers" text={t('autoplan.marathon', { saga: saga.name })} /> : <Notice icon="sparkles" text={t('autoplan.intro')} />}
      <Card style={{ gap: 16 }}>
        <View>
          <Label>{t('autoplan.days')}</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {dayNames.map((n, i) => (
              <Chip key={i} label={n} active={weekdays.includes(i)} onPress={() => toggleDay(i)} />
            ))}
          </View>
        </View>
        <View>
          <Label>{t('schedule.time')}</Label>
          <ChoiceRow value={hour} onChange={setHour} choices={[18, 19, 20, 21, 22, 23].map((h) => ({ v: h, l: `${h}:00` }))} />
        </View>
        <View>
          <Label>{t('autoplan.span')}</Label>
          <ChoiceRow
            value={span}
            onChange={setSpan}
            choices={[
              { v: 7, l: t('autoplan.week1') },
              { v: 14, l: t('autoplan.week2') },
              { v: 30, l: t('autoplan.month') },
            ]}
          />
        </View>
        {!saga && (
          <>
            <View>
              <Label>{t('autoplan.perNight')}</Label>
              <ChoiceRow value={perNight} onChange={setPerNight} choices={[1, 2, 3, 4].map((n) => ({ v: n, l: t('schedule.eps', { n }) }))} />
            </View>
            <ToggleRow label={t('autoplan.watchlist')} hint={t('autoplan.watchlistHint')} value={includeWatchlist} onChange={setIncludeWatchlist} />
          </>
        )}
      </Card>

      <T v="h2">{drafts.length ? t('autoplan.preview', { n: drafts.length, time: runtimeLabel(total) || '—' }) : t('autoplan.nothing')}</T>
      {drafts.length > 0 && (
        <Card style={{ gap: 10 }}>
          {drafts.map((d, i) => {
            const x = byId.get(d.titleId);
            if (!x) return null;
            return (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Poster path={x.poster} title={x.title} kind={x.kind} width={36} size="w154" rounded={6} />
                <View style={{ flex: 1 }}>
                  <T v="label" numberOfLines={1}>
                    {x.title}
                  </T>
                  <T v="caption" muted>
                    {[dateTimeLabel(d.at), sessionEpisodes(d)].filter(Boolean).join(' · ')}
                  </T>
                </View>
              </View>
            );
          })}
        </Card>
      )}
      {!drafts.length && <T muted>{saga ? t('autoplan.nothingSaga') : t('autoplan.nothingBody')}</T>}
      <Button title={t('autoplan.apply', { n: drafts.length })} icon="checkmark" onPress={apply} disabled={!drafts.length} />
    </ScrollView>
  );
}
