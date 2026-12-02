import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { ChoiceRow, confirm, Input, Label, Notice, SearchBar, toast } from '@/components/kit';
import { Poster } from '@/components/Poster';
import { Button, Card, IconButton, PressableScale, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { pickDate, pickTime } from '@/lib/datePicker';
import { epLabel, nextEpisode, parseEpLabel, upcomingEpisodes, type Ep } from '@/lib/episodes';
import { dateTimeLabel, dayLabel, weekdayShort } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { requestNotificationPermission } from '@/lib/notifications';
import { norm } from '@/lib/sagaLogic';
import { addDays, atTime, hhmm, sameDay, startOfDay } from '@/lib/time';
import type { Title } from '@/lib/types';
import { useNow } from '@/lib/useNow';
import { useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';

type Repeat = 'none' | 'daily' | 'weekly';

/** Every episode of a series in order, as a flat list. */
function allEps(t: Title): Ep[] {
  return upcomingEpisodes({ seasons: t.seasons, progress: {} }, 5000);
}

export default function Schedule() {
  const c = useTheme();
  const t = useT();
  const p = useLocalSearchParams<{ titleId?: string; sessionId?: string; day?: string }>();
  const settings = useApp((s) => s.settings);
  const titles = useApp((s) => s.titles);
  const existing = useApp((s) => (p.sessionId ? s.sessions.find((x) => x.id === p.sessionId) : undefined));

  const [titleId, setTitleId] = useState<string | null>(existing?.titleId ?? p.titleId ?? null);
  const title = titles.find((x) => x.id === titleId) ?? null;

  const defaultAt = (): number => {
    const base = p.day ? Number(p.day) : Date.now();
    let at = atTime(base, settings.sessionHour);
    if (at < Date.now() + 10 * 60_000) at = atTime(addDays(base, 1), settings.sessionHour);
    return at;
  };
  const [at, setAt] = useState<number>(() => (existing && existing.at > Date.now() ? existing.at : defaultAt()));
  const [remind, setRemind] = useState(existing?.remindBefore ?? settings.remindBefore);
  const [note, setNote] = useState(existing?.note ?? '');
  const [q, setQ] = useState('');
  const eps = useMemo(() => (title?.kind === 'tv' ? allEps(title) : []), [title]);
  const initialEp = parseEpLabel(existing?.episode) ?? (title ? nextEpisode(title) : null);
  const [epIndex, setEpIndex] = useState(() => Math.max(0, eps.findIndex((e) => initialEp && e.s === initialEp.s && e.e === initialEp.e)));
  const [count, setCount] = useState(existing?.count ?? 1);
  const [repeat, setRepeat] = useState<Repeat>('none');
  const [times, setTimes] = useState(4);

  const pickList = useMemo(() => {
    const nq = norm(q);
    return titles
      .filter((x) => (x.status === 'want' || x.status === 'watching') && (!nq || norm(x.title).includes(nq)))
      .sort((a, b) => Number(b.status === 'watching') - Number(a.status === 'watching') || b.priority - a.priority)
      .slice(0, 30);
  }, [titles, q]);

  const chooseTitle = (x: Title) => {
    setTitleId(x.id);
    const e = x.kind === 'tv' ? nextEpisode(x) : null;
    const list = x.kind === 'tv' ? allEps(x) : [];
    setEpIndex(Math.max(0, list.findIndex((y) => e && y.s === e.s && y.e === e.e)));
    setCount(x.kind === 'tv' && (x.runtime ?? 45) <= 30 ? 2 : 1);
  };

  const now = useNow();
  const today = startOfDay(now);
  const quickDays = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(today, i));

  const save = async () => {
    if (!title) return;
    if (at < Date.now() - 60_000 && !existing) {
      toast(t('schedule.past'));
      return;
    }
    const app = useApp.getState();
    const ep = title.kind === 'tv' && eps.length ? eps[Math.min(epIndex, eps.length - 1)] : null;
    if (existing) {
      app.updateSession(existing.id, { titleId: title.id, at, remindBefore: remind, note: note.trim() || null, episode: ep ? epLabel(ep) : null, count: ep ? count : 1, done: false });
    } else {
      const n = title.kind === 'tv' && repeat !== 'none' ? times : 1;
      for (let i = 0; i < n; i++) {
        const when = repeat === 'daily' ? addDays(at, i) : repeat === 'weekly' ? addDays(at, i * 7) : at;
        const e = ep ? eps[Math.min(epIndex + i * count, eps.length - 1)] : null;
        if (ep && epIndex + i * count >= eps.length) break;
        app.addSession({ titleId: title.id, at: when, remindBefore: remind, note: note.trim() || null, episode: e ? epLabel(e) : null, count: e ? count : 1 });
      }
    }
    haptic.success();
    if (settings.notifications) await requestNotificationPermission().catch(() => false);
    toast(t('schedule.saved', { when: dateTimeLabel(at) }));
    router.back();
  };

  if (!title) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        <T v="h2">{t('schedule.what')}</T>
        <SearchBar value={q} onChange={setQ} placeholder={t('lib.search')} />
        {pickList.length === 0 && <Notice text={t('schedule.nothing')} />}
        {pickList.map((x) => (
          <PressableScale key={x.id} onPress={() => chooseTitle(x)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface, borderRadius: radius.md, padding: 10 }}>
            <Poster path={x.poster} title={x.title} kind={x.kind} width={40} size="w154" rounded={7} />
            <View style={{ flex: 1 }}>
              <T v="label" numberOfLines={1}>
                {x.title}
              </T>
              <T v="caption" muted>
                {t(`status.${x.status}`)}
                {x.kind === 'tv' && nextEpisode(x) ? ` · ${epLabel(nextEpisode(x)!)}` : ''}
              </T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.textFaint} />
          </PressableScale>
        ))}
      </ScrollView>
    );
  }

  const ep = eps[Math.min(epIndex, Math.max(0, eps.length - 1))];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Poster path={title.poster} title={title.title} kind={title.kind} width={50} size="w154" rounded={8} />
          <View style={{ flex: 1 }}>
            <T v="label" numberOfLines={2}>
              {title.title}
            </T>
            <T v="caption" muted>
              {dateTimeLabel(at)}
            </T>
          </View>
          {!existing && !p.titleId && <Button title={t('common.change')} kind="ghost" onPress={() => setTitleId(null)} style={{ height: 36 }} />}
        </Card>

        <Card style={{ gap: 16 }}>
          <View>
            <Label>{t('schedule.day')}</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {quickDays.map((d) => {
                const active = sameDay(d, at);
                return (
                  <PressableScale
                    key={d}
                    onPress={() => setAt(atTime(d, new Date(at).getHours(), new Date(at).getMinutes()))}
                    style={{ minWidth: 58, paddingHorizontal: 8, height: 58, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? c.primary : c.surfaceAlt }}
                  >
                    <T v="caption" color={active ? '#fff' : c.textMuted}>
                      {d === today ? t('day.today') : weekdayShort(d)}
                    </T>
                    <T v="label" color={active ? '#fff' : c.text}>
                      {new Date(d).getDate()}
                    </T>
                  </PressableScale>
                );
              })}
              <PressableScale
                onPress={async () => {
                  const d = await pickDate(at, { minimumDate: new Date() });
                  if (d) setAt(atTime(d, new Date(at).getHours(), new Date(at).getMinutes()));
                }}
                style={{ width: 58, height: 58, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceAlt }}
              >
                <Ionicons name="calendar" size={20} color={c.text} />
              </PressableScale>
            </ScrollView>
          </View>
          <View>
            <Label>{t('schedule.time')}</Label>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <ChoiceRow<string>
                  value={hhmm(at)}
                  onChange={(v) => {
                    const [h, m] = v.split(':').map(Number);
                    setAt(atTime(at, h, m));
                  }}
                  choices={['18:00', '19:00', '20:00', '21:00', '21:30', '22:00', '23:00'].map((v) => ({ v, l: v }))}
                />
              </View>
              <IconButton
                icon="time-outline"
                label={t('schedule.time')}
                onPress={async () => {
                  const v = await pickTime(at);
                  if (v) setAt(v);
                }}
              />
            </View>
          </View>
          <View>
            <Label>{t('schedule.remind')}</Label>
            <ChoiceRow value={remind} onChange={setRemind} choices={[0, 15, 30, 60].map((m) => ({ v: m, l: m ? t('schedule.minBefore', { n: m }) : t('schedule.atTime') }))} />
          </View>
        </Card>

        {title.kind === 'tv' && eps.length > 0 && ep && (
          <Card style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T v="label" style={{ flex: 1 }}>
                {t('schedule.from')}
              </T>
              <IconButton icon="remove" size={16} label="-" onPress={() => setEpIndex(Math.max(0, epIndex - 1))} />
              <T v="money" style={{ minWidth: 70, textAlign: 'center' }}>
                {epLabel(ep)}
              </T>
              <IconButton icon="add" size={16} label="+" onPress={() => setEpIndex(Math.min(eps.length - 1, epIndex + 1))} />
            </View>
            <View>
              <Label>{t('schedule.count')}</Label>
              <ChoiceRow value={count} onChange={setCount} choices={[1, 2, 3, 4, 6].map((n) => ({ v: n, l: t('schedule.eps', { n }) }))} />
            </View>
            {!existing && (
              <>
                <View>
                  <Label hint={t('schedule.repeatHint')}>{t('schedule.repeat')}</Label>
                  <ChoiceRow<Repeat>
                    value={repeat}
                    onChange={setRepeat}
                    choices={[
                      { v: 'none', l: t('schedule.once') },
                      { v: 'daily', l: t('schedule.daily') },
                      { v: 'weekly', l: t('schedule.weekly', { day: weekdayShort(at) }) },
                    ]}
                  />
                </View>
                {repeat !== 'none' && (
                  <View>
                    <Label>{t('schedule.times')}</Label>
                    <ChoiceRow value={times} onChange={setTimes} choices={[2, 3, 4, 6, 8, 10].map((n) => ({ v: n, l: `×${n}` }))} />
                  </View>
                )}
              </>
            )}
          </Card>
        )}

        <Card>
          <Label>{t('schedule.note')}</Label>
          <Input value={note} onChangeText={setNote} placeholder={t('schedule.notePh')} />
        </Card>

        <Button title={existing ? t('common.save') : t('schedule.save')} icon="alarm" onPress={save} />
        {existing && (
          <>
            {!existing.done && (
              <Button
                title={t('home.yesWatched')}
                icon="checkmark"
                kind="soft"
                onPress={() => {
                  useApp.getState().completeSession(existing.id);
                  haptic.success();
                  router.back();
                }}
              />
            )}
            <Button
              title={t('schedule.delete')}
              icon="trash-outline"
              kind="danger"
              onPress={() =>
                confirm(t('plan.deleteTitle'), `${title.title} · ${dayLabel(existing.at)}`, t('common.delete'), () => {
                  useApp.getState().removeSession(existing.id);
                  router.back();
                })
              }
            />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
