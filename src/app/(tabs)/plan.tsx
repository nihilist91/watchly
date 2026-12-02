import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirm } from '@/components/kit';
import { Poster } from '@/components/Poster';
import { openTitle } from '@/components/TitleCard';
import { Button, Card, EmptyState, IconButton, PressableScale, SectionHeader, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { dayLabel, sessionEpisodes, weekdayShort } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { addDays, DAY, hhmm, runtimeLabel, sameDay, startOfDay } from '@/lib/time';
import type { Session, Title } from '@/lib/types';
import { useNow } from '@/lib/useNow';
import { useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';

function SessionCard({ s, title, now }: { s: Session; title: Title; now: number }) {
  const c = useTheme();
  const t = useT();
  const past = s.at < now;
  const len = title.runtime ? runtimeLabel(title.runtime * (title.kind === 'tv' ? s.count || 1 : 1)) : '';
  return (
    <PressableScale onPress={() => openTitle(title.id)} scaleTo={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, opacity: s.done ? 0.55 : 1 }}>
      <View style={{ width: 50, alignItems: 'center' }}>
        <T v="label" style={{ color: s.done ? c.success : past ? c.danger : c.primary, fontVariant: ['tabular-nums'] }}>
          {hhmm(s.at)}
        </T>
        {s.remindBefore > 0 && !s.done && <Ionicons name="notifications-outline" size={12} color={c.textFaint} style={{ marginTop: 2 }} />}
      </View>
      <Poster path={title.poster} title={title.title} kind={title.kind} width={42} size="w154" rounded={8} />
      <View style={{ flex: 1 }}>
        <T v="label" numberOfLines={1} style={{ textDecorationLine: s.done ? 'line-through' : 'none' }}>
          {title.title}
        </T>
        <T v="caption" muted numberOfLines={1}>
          {[sessionEpisodes(s), len, title.platform, s.note].filter(Boolean).join(' · ')}
        </T>
      </View>
      {!s.done ? (
        <>
          <IconButton icon="checkmark" size={18} label={t('home.watched')} bg={c.successSoft} color={c.success} onPress={() => (useApp.getState().completeSession(s.id), haptic.success())} />
          <IconButton icon="create-outline" size={18} label={t('common.edit')} onPress={() => router.push(`/schedule?sessionId=${s.id}` as Href)} />
        </>
      ) : (
        <IconButton icon="trash-outline" size={18} label={t('common.delete')} onPress={() => confirm(t('plan.deleteTitle'), title.title, t('common.delete'), () => useApp.getState().removeSession(s.id))} />
      )}
    </PressableScale>
  );
}

export default function Plan() {
  const c = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const sessions = useApp((s) => s.sessions);
  const titles = useApp((s) => s.titles);
  const byId = useMemo(() => new Map(titles.map((x) => [x.id, x])), [titles]);
  const [day, setDay] = useState<number | null>(null);

  const now = useNow();
  const today = startOfDay(now);
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => addDays(today, i)), [today]);

  const upcoming = useMemo(() => sessions.filter((s) => s.at >= today && byId.has(s.titleId) && (day === null || sameDay(s.at, day))), [sessions, today, day, byId]);
  const groups = useMemo(() => {
    const m = new Map<number, Session[]>();
    for (const s of upcoming) {
      const k = startOfDay(s.at);
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [upcoming]);
  const recent = useMemo(() => sessions.filter((s) => s.done && s.at < today && s.at > today - 14 * DAY && byId.has(s.titleId)).reverse(), [sessions, today, byId]);
  const busy = useMemo(() => new Set(sessions.filter((s) => !s.done).map((s) => startOfDay(s.at))), [sessions]);
  const minutesThisWeek = useMemo(
    () =>
      sessions
        .filter((s) => !s.done && s.at >= today && s.at < today + 7 * DAY)
        .reduce((n, s) => {
          const x = byId.get(s.titleId);
          return n + (x?.runtime ?? 0) * (x?.kind === 'tv' ? s.count || 1 : 1);
        }, 0),
    [sessions, today, byId],
  );

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 40 }}>
      <View style={{ paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T v="title">{t('tabs.plan')}</T>
          <T muted>{minutesThisWeek ? t('plan.thisWeek', { time: runtimeLabel(minutesThisWeek) }) : t('plan.subtitle')}</T>
        </View>
        <IconButton icon="add" label={t('schedule.title')} onPress={() => router.push('/schedule')} bg={c.primary} color="#fff" />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 16 }}>
        <PressableScale
          onPress={() => setDay(null)}
          style={{ width: 54, height: 66, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: day === null ? c.primary : c.surface }}
        >
          <Ionicons name="list" size={18} color={day === null ? '#fff' : c.text} />
          <T v="caption" color={day === null ? '#fff' : c.textMuted} style={{ marginTop: 2 }}>
            {t('lib.all')}
          </T>
        </PressableScale>
        {days.map((d) => {
          const active = day !== null && sameDay(d, day);
          return (
            <PressableScale
              key={d}
              onPress={() => setDay(active ? null : d)}
              style={{ width: 54, height: 66, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? c.primary : c.surface }}
            >
              <T v="caption" color={active ? '#fff' : c.textMuted}>
                {weekdayShort(d)}
              </T>
              <T v="h2" color={active ? '#fff' : sameDay(d, today) ? c.primary : c.text}>
                {new Date(d).getDate()}
              </T>
              <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: busy.has(d) ? (active ? '#fff' : c.accent) : 'transparent', marginTop: 2 }} />
            </PressableScale>
          );
        })}
      </ScrollView>

      <View style={{ paddingHorizontal: 16, gap: 10 }}>
        <Button title={t('autoplan.title')} icon="sparkles" kind="soft" onPress={() => router.push('/autoplan')} />

        {groups.length === 0 ? (
          <Card>
            <EmptyState
              icon="calendar-outline"
              title={day === null ? t('plan.emptyTitle') : t('plan.emptyDay', { day: dayLabel(day) })}
              body={t('plan.emptyBody')}
              action={t('schedule.title')}
              onAction={() => router.push(day ? (`/schedule?day=${day}` as Href) : '/schedule')}
            />
          </Card>
        ) : (
          groups.map(([d, list]) => (
            <View key={d}>
              <SectionHeader title={dayLabel(d)} />
              <Card style={{ paddingVertical: 6 }}>
                {list.map((s) => (
                  <SessionCard key={s.id} s={s} title={byId.get(s.titleId)!} now={now} />
                ))}
              </Card>
            </View>
          ))
        )}

        {recent.length > 0 && day === null && (
          <View>
            <SectionHeader title={t('plan.recent')} />
            <Card style={{ paddingVertical: 6 }}>
              {recent.slice(0, 10).map((s) => (
                <SessionCard key={s.id} s={s} title={byId.get(s.titleId)!} now={now} />
              ))}
            </Card>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
