import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirm, toast } from '@/components/kit';
import { Poster } from '@/components/Poster';
import { openTitle, TitleCard } from '@/components/TitleCard';
import { Button, Card, EmptyState, IconButton, PressableScale, ProgressBar, SectionHeader, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { epLabel } from '@/lib/episodes';
import { dateTimeLabel, relDays, sessionEpisodes } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { candidates } from '@/lib/pick';
import { suggestSagas } from '@/lib/sagaLogic';
import { DAY } from '@/lib/time';
import { missedSessions, upNext, type UpNextItem } from '@/lib/upNext';
import { useNow } from '@/lib/useNow';
import { allSagas, useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';

function greetingKey(h: number) {
  if (h < 5) return 'home.night' as const;
  if (h < 12) return 'home.morning' as const;
  if (h < 18) return 'home.afternoon' as const;
  return 'home.evening' as const;
}

export default function Home() {
  const c = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const titles = useApp((s) => s.titles);
  const sessions = useApp((s) => s.sessions);
  const saved = useApp((s) => s.savedSagas);
  const sagas = useMemo(() => allSagas(saved), [saved]);

  const now = useNow();
  const next = useMemo(() => upNext(titles, sessions, sagas, now), [titles, sessions, sagas, now]);
  const missed = useMemo(() => missedSessions(sessions, now), [sessions, now]);
  const pickable = useMemo(() => candidates(titles, { kind: 'any', maxMinutes: null, genres: [] }).length, [titles]);
  const sagaIdeas = useMemo(() => suggestSagas(sagas, titles, 8), [sagas, titles]);
  const soon = useMemo(
    () =>
      titles
        .map((x) => ({ x, at: x.kind === 'tv' ? (x.nextAir?.at ?? 0) : x.status === 'want' ? (x.releaseDate ?? 0) : 0 }))
        .filter(({ x, at }) => at > now - DAY && at < now + 60 * DAY && (x.status === 'want' || x.status === 'watching'))
        .sort((a, b) => a.at - b.at)
        .slice(0, 10),
    [titles, now],
  );
  const watchlist = useMemo(
    () =>
      titles
        .filter((x) => x.status === 'want')
        .sort((a, b) => b.priority - a.priority || b.addedAt - a.addedAt)
        .slice(0, 12),
    [titles],
  );

  const quickDone = (u: UpNextItem) => {
    const app = useApp.getState();
    if (u.session) app.completeSession(u.session.id);
    else if (u.kind === 'episode') app.watchNextEpisode(u.title.id);
    else app.setStatus(u.title.id, 'watched');
    haptic.success();
    toast(t('home.marked', { title: u.title.title }));
  };

  const empty = titles.length === 0;

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 40 }}>
      <View style={{ paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <T v="caption" muted>
            {t(greetingKey(new Date().getHours()))}
          </T>
          <T v="title">{t('home.title')}</T>
        </View>
        <IconButton icon="stats-chart" label={t('stats.title')} onPress={() => router.push('/stats')} />
        <IconButton icon="add" label={t('add.title')} onPress={() => router.push('/add')} bg={c.primary} color="#fff" />
      </View>

      {empty ? (
        <View style={{ paddingHorizontal: 16, marginTop: 20, gap: 14 }}>
          <Card>
            <EmptyState icon="film-outline" title={t('home.emptyTitle')} body={t('home.emptyBody')} action={t('home.addFirst')} onAction={() => router.push('/add')} />
            <Button title={t('home.browseSagas')} icon="layers-outline" kind="soft" onPress={() => router.push('/sagas')} />
          </Card>
        </View>
      ) : (
        <>
          {/* Pick for me */}
          <View style={{ paddingHorizontal: 16, marginTop: 18 }}>
            <PressableScale onPress={() => router.push('/spin')} style={{ backgroundColor: c.primary, borderRadius: radius.lg, padding: 18, overflow: 'hidden' }}>
              <View style={{ position: 'absolute', right: -30, top: -30, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.12)' }} />
              <View style={{ position: 'absolute', right: 40, bottom: -50, width: 110, height: 110, borderRadius: 55, backgroundColor: 'rgba(255,255,255,0.08)' }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="shuffle" size={26} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="h2" color="#fff">
                    {t('home.pickTitle')}
                  </T>
                  <T color="rgba(255,255,255,0.85)" style={{ marginTop: 2 }}>
                    {t('home.pickBody', { n: pickable })}
                  </T>
                </View>
                <Ionicons name="chevron-forward" size={22} color="#fff" />
              </View>
            </PressableScale>
          </View>

          {/* Missed sessions */}
          {missed.length > 0 && (
            <View style={{ paddingHorizontal: 16 }}>
              <SectionHeader title={t('home.missed')} />
              <Card style={{ gap: 12 }}>
                {missed.map((s) => {
                  const title = titles.find((x) => x.id === s.titleId);
                  if (!title) return null;
                  return (
                    <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <Poster path={title.poster} title={title.title} kind={title.kind} width={40} size="w154" rounded={8} />
                      <View style={{ flex: 1 }}>
                        <T v="label" numberOfLines={1}>
                          {title.title} {sessionEpisodes(s) ? `· ${sessionEpisodes(s)}` : ''}
                        </T>
                        <T v="caption" muted>
                          {dateTimeLabel(s.at)}
                        </T>
                      </View>
                      <IconButton icon="checkmark" label={t('home.yesWatched')} size={18} bg={c.successSoft} color={c.success} onPress={() => (useApp.getState().completeSession(s.id), haptic.success())} />
                      <IconButton icon="calendar" label={t('home.reschedule')} size={18} onPress={() => router.push(`/schedule?sessionId=${s.id}` as Href)} />
                      <IconButton
                        icon="close"
                        label={t('common.remove')}
                        size={18}
                        onPress={() => confirm(t('home.skipTitle'), title.title, t('common.remove'), () => useApp.getState().removeSession(s.id))}
                      />
                    </View>
                  );
                })}
              </Card>
            </View>
          )}

          {/* Up next */}
          {next.length > 0 && (
            <>
              <View style={{ paddingHorizontal: 16 }}>
                <SectionHeader title={t('home.upNext')} action={t('tabs.plan')} onAction={() => router.push('/plan')} />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
                {next.map((u) => (
                  <PressableScale key={u.key} onPress={() => openTitle(u.title.id)} style={{ width: 270, backgroundColor: c.surface, borderRadius: radius.lg, padding: 12, flexDirection: 'row', gap: 12, borderWidth: c.dark ? 0.5 : 0, borderColor: c.border }}>
                    <Poster path={u.title.poster} title={u.title.title} kind={u.title.kind} width={62} size="w154" rounded={10} />
                    <View style={{ flex: 1, justifyContent: 'space-between' }}>
                      <View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <Ionicons
                            name={u.kind === 'session' ? 'alarm-outline' : u.kind === 'episode' ? 'play-circle-outline' : 'layers-outline'}
                            size={13}
                            color={u.kind === 'session' ? c.primary : c.accent}
                          />
                          <T v="caption" numberOfLines={1} style={{ color: u.kind === 'session' ? c.primary : c.accent, flex: 1 }}>
                            {u.when}
                          </T>
                        </View>
                        <T v="label" numberOfLines={2} style={{ marginTop: 4 }}>
                          {u.title.title}
                        </T>
                        <T v="caption" muted numberOfLines={1}>
                          {u.what}
                        </T>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        <PressableScale onPress={() => quickDone(u)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.successSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 }}>
                          <Ionicons name="checkmark" size={14} color={c.success} />
                          <T v="caption" color={c.success}>
                            {t('home.watched')}
                          </T>
                        </PressableScale>
                        {!u.session && (
                          <PressableScale
                            onPress={() => router.push(`/schedule?titleId=${u.title.id}` as Href)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 }}
                          >
                            <Ionicons name="alarm-outline" size={14} color={c.text} />
                            <T v="caption">{t('home.plan')}</T>
                          </PressableScale>
                        )}
                      </View>
                    </View>
                  </PressableScale>
                ))}
              </ScrollView>
            </>
          )}

          {/* Sagas */}
          {sagaIdeas.length > 0 && (
            <>
              <View style={{ paddingHorizontal: 16 }}>
                <SectionHeader title={t('home.sagas')} action={t('common.seeAll')} onAction={() => router.push('/sagas')} />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
                {sagaIdeas.map(({ saga, progress, reason }) => (
                  <PressableScale
                    key={saga.id}
                    onPress={() => router.push(`/saga/${encodeURIComponent(saga.id)}` as Href)}
                    style={{ width: 190, backgroundColor: c.surface, borderRadius: radius.lg, padding: 12, borderWidth: c.dark ? 0.5 : 0, borderColor: c.border }}
                  >
                    <View style={{ flexDirection: 'row', marginBottom: 10 }}>
                      {progress.parts.slice(0, 3).map((p, i) => (
                        <Poster
                          key={i}
                          path={p.title?.poster ?? p.part.poster}
                          title={p.part.title}
                          width={52}
                          size="w154"
                          rounded={8}
                          style={{ marginStart: i ? -14 : 0, borderWidth: 2, borderColor: c.surface, transform: [{ rotate: `${(i - 1) * 4}deg` }] }}
                        />
                      ))}
                    </View>
                    <T v="label" numberOfLines={1}>
                      {saga.name}
                    </T>
                    <T v="caption" muted numberOfLines={1} style={{ marginBottom: 8 }}>
                      {reason === 'continue' ? t('saga.watchedOf', { w: progress.watched, n: progress.total }) : t(`saga.reason.${reason}`, { n: progress.total })}
                    </T>
                    <ProgressBar value={progress.watched / progress.total} color={c.accent} height={4} />
                  </PressableScale>
                ))}
              </ScrollView>
            </>
          )}

          {/* Coming soon */}
          {soon.length > 0 && (
            <View style={{ paddingHorizontal: 16 }}>
              <SectionHeader title={t('home.soon')} />
              <Card style={{ gap: 2 }}>
                {soon.map(({ x, at }) => (
                  <PressableScale key={x.id} onPress={() => openTitle(x.id)} scaleTo={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
                    <View style={{ width: 46, alignItems: 'center', backgroundColor: c.surfaceAlt, borderRadius: 10, paddingVertical: 4 }}>
                      <T v="caption" style={{ color: c.primary, fontWeight: '800' }}>
                        {new Date(at).getDate()}
                      </T>
                      <T v="caption" faint style={{ fontSize: 10 }}>
                        {relDays(at)}
                      </T>
                    </View>
                    <View style={{ flex: 1 }}>
                      <T v="label" numberOfLines={1}>
                        {x.title}
                      </T>
                      <T v="caption" muted>
                        {x.kind === 'tv' && x.nextAir ? `${t('home.newEp')} · ${epLabel({ s: x.nextAir.s, e: x.nextAir.e })}` : t('home.release')}
                      </T>
                    </View>
                    <Ionicons name={x.kind === 'tv' ? 'tv-outline' : 'film-outline'} size={18} color={c.textFaint} />
                  </PressableScale>
                ))}
              </Card>
            </View>
          )}

          {/* Watchlist */}
          {watchlist.length > 0 && (
            <>
              <View style={{ paddingHorizontal: 16 }}>
                <SectionHeader title={t('home.watchlist')} action={t('common.seeAll')} onAction={() => router.push('/library')} />
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
                {watchlist.map((x) => (
                  <TitleCard key={x.id} t={x} width={108} />
                ))}
              </ScrollView>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}
