import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams, useNavigation, type Href } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { confirm, GenreChips, Meta, Stars, STATUS_ICON, toast } from '@/components/kit';
import { Poster } from '@/components/Poster';
import { Button, Card, EmptyState, IconButton, PressableScale, ProgressBar, SectionHeader, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { addFromHit, hasTmdb, refreshTitle, sagaOfTitle } from '@/lib/enrich';
import { epLabel, isEpWatched, isWaiting, nextEpisode, remainingMinutes, tapEpisode, tapSeason, totalEpisodes, watchedEpisodes } from '@/lib/episodes';
import { dateTimeLabel, relDays, safeDate, sessionEpisodes } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { sagaProgress } from '@/lib/sagaLogic';
import * as tmdb from '@/lib/tmdb';
import { runtimeLabel } from '@/lib/time';
import type { Status, Title } from '@/lib/types';
import { useNow } from '@/lib/useNow';
import { useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';

const HERO = 300;

export default function TitleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useTheme();
  const t = useT();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const item = useApp((s) => s.titles.find((x) => x.id === id));
  const sessions = useApp((s) => s.sessions);
  const titles = useApp((s) => s.titles);
  const region = useApp((s) => s.settings.region);
  const [refreshing, setRefreshing] = useState(false);
  const [providers, setProviders] = useState<tmdb.Provider[] | null>(null);
  const [recs, setRecs] = useState<tmdb.SearchHit[]>([]);
  const [openSeason, setOpenSeason] = useState<number | null>(null);

  const online = hasTmdb();
  const key = tmdb.effectiveKey(useApp.getState().settings.tmdbKey);

  useLayoutEffect(() => {
    if (!item) return;
    nav.setOptions({
      headerRight: () => (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <IconButton icon="share-social-outline" size={19} label={t('common.share')} bg="rgba(0,0,0,0.35)" color="#fff" onPress={() => Share.share({ message: `${item.title}${item.year ? ` (${item.year})` : ''}${item.tmdbId ? `\nhttps://www.themoviedb.org/${item.kind}/${item.tmdbId}` : ''}` })} />
          <IconButton icon="create-outline" size={19} label={t('common.edit')} bg="rgba(0,0,0,0.35)" color="#fff" onPress={() => router.push(`/edit?id=${item.id}` as Href)} />
        </View>
      ),
    });
  }, [nav, item, t]);

  // Fill missing details on first open (offline-added titles get matched on TMDB).
  useEffect(() => {
    if (!item || !online) return;
    const needs = !item.tmdbId || (item.kind === 'tv' && !item.seasons.length) || !item.runtime;
    if (needs) refreshTitle(item.id).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, online]);

  useEffect(() => {
    if (!item?.tmdbId || !online) return;
    tmdb
      .providers(key, item.kind, item.tmdbId, region)
      .then(setProviders)
      .catch(() => setProviders([]));
    tmdb
      .recommendations(key, item.kind, item.tmdbId)
      .then((r) => setRecs(r.slice(0, 12)))
      .catch(() => {});
  }, [item?.tmdbId, item?.kind, online, key, region]);

  const saga = useMemo(() => (item ? sagaOfTitle(item) : null), [item]);
  const sp = useMemo(() => (saga ? sagaProgress(saga, titles) : null), [saga, titles]);
  const now = useNow();
  const mySessions = useMemo(() => sessions.filter((s) => s.titleId === id && !s.done && s.at > now - 6 * 3600_000), [sessions, id, now]);

  if (!item) return <EmptyState icon="film-outline" title={t('title.gone')} body="" />;

  const app = useApp.getState();
  const next = item.kind === 'tv' ? nextEpisode(item) : null;
  const total = totalEpisodes(item);
  const watched = watchedEpisodes(item);
  const backdrop = tmdb.IMG(item.backdrop, 'w780');

  const setStatus = (s: Status) => {
    haptic.light();
    app.setStatus(item.id, s);
  };

  const doRefresh = async () => {
    setRefreshing(true);
    try {
      const ok = await refreshTitle(item.id);
      toast(ok ? t('title.refreshed') : t('title.notFound'));
    } catch {
      toast(t('err.network'));
    } finally {
      setRefreshing(false);
    }
  };

  const statuses: Status[] = item.kind === 'movie' ? ['want', 'watched', 'dropped'] : ['want', 'watching', 'watched', 'dropped'];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 50 + insets.bottom }}>
      {/* Hero */}
      <View style={{ height: HERO + insets.top, backgroundColor: '#0A0A0E' }}>
        {backdrop ? (
          <Image source={{ uri: backdrop }} style={{ position: 'absolute', width: '100%', height: '100%', opacity: 0.55 }} contentFit="cover" transition={200} />
        ) : (
          <View style={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: c.primary, opacity: 0.18 }} />
        )}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 120, backgroundColor: c.bg, opacity: 0.35 }} />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 60, backgroundColor: c.bg, opacity: 0.6 }} />
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 14 }}>
          <Poster path={item.poster} title={item.title} kind={item.kind} width={112} rounded={12} />
          <View style={{ flex: 1, gap: 5, paddingBottom: 2 }}>
            <T v="h2" color="#fff" style={{ fontSize: 22, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 }} numberOfLines={3}>
              {item.title}
            </T>
            {!!item.originalTitle && (
              <T v="caption" color="rgba(255,255,255,0.75)" numberOfLines={1}>
                {item.originalTitle}
              </T>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {!!item.year && <Meta icon="calendar-outline" text={String(item.year)} color="#fff" />}
              <Meta icon={item.kind === 'movie' ? 'film-outline' : 'tv-outline'} text={t(item.kind === 'movie' ? 'kind.movie' : 'kind.tv')} color="#fff" />
              {!!item.runtime && <Meta icon="time-outline" text={item.kind === 'movie' ? runtimeLabel(item.runtime) : t('title.perEp', { time: runtimeLabel(item.runtime) })} color="#fff" />}
            </View>
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16, gap: 14, marginTop: 12 }}>
        <GenreChips genres={item.genres} max={5} />

        {/* Status */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {statuses.map((s) => {
            const active = item.status === s;
            const col = c.status[s];
            return (
              <PressableScale
                key={s}
                onPress={() => setStatus(s)}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: active ? col.bg : c.surface, borderWidth: 1.5, borderColor: active ? col.fg : 'transparent' }}
              >
                <Ionicons name={STATUS_ICON[s]} size={20} color={active ? col.fg : c.textFaint} />
                <T v="caption" style={{ color: active ? col.fg : c.textMuted, marginTop: 3, fontWeight: active ? '800' : '600' }} numberOfLines={1}>
                  {t(`status.${s}`)}
                </T>
              </PressableScale>
            );
          })}
        </View>

        {/* Movie actions */}
        {item.kind === 'movie' && (
          <Card style={{ gap: 12 }}>
            {item.status === 'watched' ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View>
                    <T v="label">{t('title.yourRating')}</T>
                    <T v="caption" muted>
                      {item.watchedAt ? t('title.watchedOn', { date: safeDate(item.watchedAt, { day: 'numeric', month: 'short', year: 'numeric' }) }) : ''}
                      {item.rewatches ? ` · ${t('title.rewatches', { n: item.rewatches })}` : ''}
                    </T>
                  </View>
                  <Stars value={item.rating} size={26} onChange={(v) => (haptic.tap(), app.updateTitle(item.id, { rating: v }))} />
                </View>
                <Button title={t('title.rewatch')} icon="refresh" kind="soft" onPress={() => (app.rewatch(item.id), haptic.success(), toast(t('title.rewatchDone')))} />
              </>
            ) : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title={t('title.markWatched')} icon="checkmark" onPress={() => setStatus('watched')} style={{ flex: 1 }} />
                <Button title={t('home.plan')} icon="alarm-outline" kind="soft" onPress={() => router.push(`/schedule?titleId=${item.id}` as Href)} />
              </View>
            )}
            {item.releaseDate && item.releaseDate > now && <Meta icon="rocket-outline" text={t('title.releases', { when: relDays(item.releaseDate) })} color={c.accent} />}
          </Card>
        )}

        {/* Series progress */}
        {item.kind === 'tv' && (
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <T v="label">{total ? t('title.epsProgress', { w: watched, n: total }) : t('title.noSeasons')}</T>
                {!!total && (
                  <T v="caption" muted>
                    {next ? t('title.left', { time: runtimeLabel(remainingMinutes(item)) || '—' }) : isWaiting(item) ? t('title.caughtUp') : t('title.finished')}
                  </T>
                )}
              </View>
              <Stars value={item.rating} size={20} onChange={(v) => app.updateTitle(item.id, { rating: v })} />
            </View>
            {!!total && <ProgressBar value={watched / total} color={c.accent} height={7} />}
            {next ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title={t('title.watchedEp', { ep: epLabel(next) })} icon="checkmark" onPress={() => (app.watchNextEpisode(item.id), haptic.success())} style={{ flex: 1 }} />
                <Button title={t('home.plan')} icon="alarm-outline" kind="soft" onPress={() => router.push(`/schedule?titleId=${item.id}` as Href)} />
              </View>
            ) : (
              !total && <Button title={t('title.setSeasons')} icon="create-outline" kind="soft" onPress={() => router.push(`/edit?id=${item.id}` as Href)} />
            )}
            {item.nextAir && item.nextAir.at > now - 86_400_000 && (
              <Meta icon="notifications-outline" text={t('title.nextAir', { ep: `S${item.nextAir.s}E${item.nextAir.e}`, when: relDays(item.nextAir.at) })} color={c.accent} />
            )}
            {!!item.tvStatus && <Meta icon="information-circle-outline" text={t('title.showStatus', { s: item.tvStatus })} />}

            {/* Seasons */}
            {item.seasons
              .filter((s) => s.n > 0)
              .map((s) => {
                const w = Math.min(item.progress[s.n] ?? 0, s.episodes);
                const open = openSeason === s.n;
                return (
                  <View key={s.n} style={{ borderTopWidth: 0.5, borderTopColor: c.border, paddingTop: 10 }}>
                    <Pressable onPress={() => setOpenSeason(open ? null : s.n)} onLongPress={() => (haptic.medium(), app.setProgress(item.id, tapSeason(item, s.n)))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name={w >= s.episodes ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={w >= s.episodes ? c.success : c.textFaint} />
                      <T v="label" style={{ flex: 1 }}>
                        {t('title.season', { n: s.n })}
                      </T>
                      <T v="caption" muted>
                        {w}/{s.episodes}
                      </T>
                      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.textFaint} />
                    </Pressable>
                    {open && (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                        {Array.from({ length: s.episodes }, (_, i) => i + 1).map((e) => {
                          const on = isEpWatched(item, { s: s.n, e });
                          return (
                            <PressableScale
                              key={e}
                              onPress={() => (haptic.tap(), app.setProgress(item.id, tapEpisode(item, { s: s.n, e })))}
                              style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : c.surfaceAlt }}
                            >
                              <T v="label" color={on ? '#fff' : c.textMuted} style={{ fontSize: 13 }}>
                                {e}
                              </T>
                            </PressableScale>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })}
            {item.seasons.length > 0 && (
              <T v="caption" faint>
                {t('title.seasonHint')}
              </T>
            )}
          </Card>
        )}

        {/* Planned sessions */}
        {mySessions.length > 0 && (
          <Card style={{ gap: 8 }}>
            {mySessions.map((s) => (
              <PressableScale key={s.id} onPress={() => router.push(`/schedule?sessionId=${s.id}` as Href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name="alarm" size={18} color={c.primary} />
                <T v="label" style={{ flex: 1 }}>
                  {dateTimeLabel(s.at)}
                  {sessionEpisodes(s) ? ` · ${sessionEpisodes(s)}` : ''}
                </T>
                <Ionicons name="create-outline" size={16} color={c.textFaint} />
              </PressableScale>
            ))}
          </Card>
        )}

        {/* Saga */}
        {saga && sp && (
          <PressableScale onPress={() => router.push(`/saga/${encodeURIComponent(saga.id)}` as Href)} scaleTo={0.985}>
            <Card style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="layers" size={18} color={c.accent} />
                <T v="label" style={{ flex: 1 }} numberOfLines={1}>
                  {saga.name}
                </T>
                <T v="caption" muted>
                  {t('saga.watchedOf', { w: sp.watched, n: sp.total })}
                </T>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {sp.parts.map((p) => {
                  const here = p.title?.id === item.id;
                  return (
                    <View key={p.index} style={{ width: 64, opacity: p.watched || here ? 1 : 0.6 }}>
                      <Poster path={p.title?.poster ?? p.part.poster} title={p.part.title} width={64} size="w154" rounded={8} style={here ? { borderWidth: 2, borderColor: c.primary } : undefined} />
                      <T v="caption" faint numberOfLines={1} style={{ marginTop: 3, textAlign: 'center' }}>
                        {p.watched ? '✓ ' : ''}
                        {t('saga.partN', { n: p.index + 1 })}
                      </T>
                    </View>
                  );
                })}
              </ScrollView>
            </Card>
          </PressableScale>
        )}

        {/* Where to watch */}
        {(item.platform || (providers && providers.length > 0)) && (
          <View>
            <SectionHeader title={t('title.where')} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {!!item.platform && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.primarySoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <Ionicons name="star" size={12} color={c.primary} />
                  <T v="caption" color={c.primary}>
                    {item.platform}
                  </T>
                </View>
              )}
              {providers?.slice(0, 8).map((p) => (
                <View key={p.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.surface, borderRadius: radius.pill, paddingEnd: 12, paddingStart: 4, paddingVertical: 4 }}>
                  {p.logo ? <Image source={{ uri: tmdb.IMG(p.logo, 'w154')! }} style={{ width: 22, height: 22, borderRadius: 6 }} /> : <View style={{ width: 8 }} />}
                  <T v="caption">{p.name}</T>
                  <T v="caption" faint style={{ fontSize: 10.5 }}>
                    {t(`prov.${p.type}`)}
                  </T>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Overview & notes */}
        {!!item.overview && (
          <View>
            <SectionHeader title={t('title.story')} />
            <T muted style={{ lineHeight: 22 }}>
              {item.overview}
            </T>
          </View>
        )}
        {!!item.notes && (
          <Card style={{ flexDirection: 'row', gap: 10 }}>
            <Ionicons name="document-text-outline" size={18} color={c.textMuted} />
            <T style={{ flex: 1, lineHeight: 21 }}>{item.notes}</T>
          </Card>
        )}

        {/* Recommendations */}
        {recs.length > 0 && (
          <View>
            <SectionHeader title={t('title.similar')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {recs.map((h) => (
                <RecCard key={h.tmdbId} hit={h} />
              ))}
            </ScrollView>
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {online && <Button title={refreshing ? '…' : t('title.refresh')} icon="cloud-download-outline" kind="soft" onPress={doRefresh} disabled={refreshing} style={{ flex: 1, height: 44 }} />}
          <Button
            title={t('common.delete')}
            icon="trash-outline"
            kind="ghost"
            color={c.danger}
            style={{ height: 44 }}
            onPress={() =>
              confirm(t('edit.deleteTitle'), item.title, t('common.delete'), () => {
                app.removeTitle(item.id);
                router.back();
              })
            }
          />
        </View>
        {refreshing && <ActivityIndicator color={c.primary} />}
        {item.tmdbId && (
          <T v="caption" faint style={{ textAlign: 'center' }}>
            {t('settings.tmdbCredit')}
          </T>
        )}
      </View>
    </ScrollView>
  );
}

function RecCard({ hit }: { hit: tmdb.SearchHit }) {
  const t = useT();
  const c = useTheme();
  const mine = useApp((s) => s.titles.find((x: Title) => x.kind === hit.kind && x.tmdbId === hit.tmdbId));
  const [busy, setBusy] = useState(false);
  return (
    <PressableScale
      style={{ width: 100 }}
      onPress={async () => {
        if (mine) return router.push(`/title/${mine.id}` as Href);
        setBusy(true);
        try {
          const created = await addFromHit(hit, 'want');
          haptic.success();
          toast(t('add.added', { title: created.title, list: t('status.want') }));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Poster path={hit.poster} title={hit.title} kind={hit.kind} width={100} size="w154" />
      <View style={{ position: 'absolute', top: 5, end: 5, width: 26, height: 26, borderRadius: 13, backgroundColor: mine ? c.success : 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}>
        {busy ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name={mine ? 'checkmark' : 'add'} size={16} color="#fff" />}
      </View>
      <T v="caption" numberOfLines={2} style={{ marginTop: 5 }}>
        {hit.title}
      </T>
    </PressableScale>
  );
}
