import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { Notice, SearchBar, toast } from '@/components/kit';
import { Poster } from '@/components/Poster';
import { Button, PressableScale, Segmented, SectionHeader, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { addFromHit, hasTmdb } from '@/lib/enrich';
import { haptic } from '@/lib/haptics';
import * as tmdb from '@/lib/tmdb';
import type { Kind, Status } from '@/lib/types';
import { useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';

export default function Add() {
  const c = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ q?: string; kind?: Kind }>();
  const [q, setQ] = useState(params.q ?? '');
  const [kind, setKind] = useState<Kind | 'any'>(params.kind ?? 'any');
  const [hits, setHits] = useState<tmdb.SearchHit[]>([]);
  const [trend, setTrend] = useState<tmdb.SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const titles = useApp((s) => s.titles);
  const online = hasTmdb();
  const key = tmdb.effectiveKey(useApp.getState().settings.tmdbKey);
  const reqId = useRef(0);

  const inLib = useMemo(() => new Map(titles.filter((x) => x.tmdbId).map((x) => [`${x.kind}:${x.tmdbId}`, x])), [titles]);

  useEffect(() => {
    if (!online) return;
    tmdb
      .trending(key)
      .then(setTrend)
      .catch(() => {});
  }, [online, key]);

  useEffect(() => {
    if (!online || q.trim().length < 2) return;
    const id = ++reqId.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await tmdb.search(key, q.trim(), kind);
        if (id === reqId.current) {
          setHits(res);
          setError(null);
        }
      } catch (e) {
        if (id === reqId.current) setError(e instanceof tmdb.TmdbError && e.code === 'auth' ? t('settings.keyBadBody') : t('err.network'));
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [q, kind, online, key, t]);

  const add = async (h: tmdb.SearchHit, status: Status) => {
    setBusy(h.tmdbId);
    try {
      const created = await addFromHit(h, status);
      haptic.success();
      toast(t('add.added', { title: created.title, list: t(`status.${status}`) }));
      router.replace(`/title/${created.id}` as Href);
    } finally {
      setBusy(null);
    }
  };

  const searchingNow = q.trim().length >= 2;
  const shownError = searchingNow ? error : null;
  const list = searchingNow ? hits : trend.filter((h) => kind === 'any' || h.kind === kind);

  return (
    <FlatList
      data={online ? list : []}
      keyExtractor={(h) => `${h.kind}:${h.tmdbId}`}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 10 }}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 6 }}>
          <SearchBar value={q} onChange={setQ} placeholder={t('add.search')} autoFocus />
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'any', label: t('lib.all') },
              { value: 'movie', label: t('kind.movie') },
              { value: 'tv', label: t('kind.tv') },
            ]}
          />
          {!online && <Notice icon="cloud-offline-outline" text={t('add.offline')} />}
          {shownError && <Notice tone="danger" icon="alert-circle" text={shownError} />}
          {online && q.trim().length < 2 && trend.length > 0 && <SectionHeader title={t('add.trending')} />}
          {loading && searchingNow && <ActivityIndicator color={c.primary} />}
        </View>
      }
      ListFooterComponent={
        <View style={{ marginTop: 14, gap: 8 }}>
          {online && q.trim().length >= 2 && !loading && hits.length === 0 && !shownError && (
            <T muted style={{ textAlign: 'center' }}>
              {t('add.noResults')}
            </T>
          )}
          <Button
            title={q.trim() ? t('add.manualNamed', { title: q.trim() }) : t('add.manual')}
            icon="create-outline"
            kind="soft"
            onPress={() => router.replace(`/edit?title=${encodeURIComponent(q.trim())}&kind=${kind === 'any' ? 'movie' : kind}` as Href)}
          />
        </View>
      }
      renderItem={({ item: h }) => {
        const mine = inLib.get(`${h.kind}:${h.tmdbId}`);
        return (
          <PressableScale
            onPress={() => (mine ? router.replace(`/title/${mine.id}` as Href) : add(h, 'want'))}
            scaleTo={0.985}
            style={{ flexDirection: 'row', gap: 12, backgroundColor: c.surface, borderRadius: radius.md, padding: 10, borderWidth: c.dark ? 0.5 : 0, borderColor: c.border }}
          >
            <Poster path={h.poster} title={h.title} kind={h.kind} width={58} size="w154" rounded={8} />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="label" numberOfLines={2}>
                {h.title}
              </T>
              <T v="caption" muted>
                {[h.year, t(h.kind === 'movie' ? 'kind.movie' : 'kind.tv'), h.rating ? `★ ${h.rating}` : null].filter(Boolean).join(' · ')}
              </T>
              {!!h.overview && (
                <T v="caption" faint numberOfLines={2}>
                  {h.overview}
                </T>
              )}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                {mine ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="checkmark-circle" size={15} color={c.success} />
                    <T v="caption" color={c.success}>
                      {t('add.inLibrary', { list: t(`status.${mine.status}`) })}
                    </T>
                  </View>
                ) : busy === h.tmdbId ? (
                  <ActivityIndicator color={c.primary} />
                ) : (
                  <>
                    <Pill icon="bookmark" label={t('add.toWatch')} color={c.status.want.fg} bg={c.status.want.bg} onPress={() => add(h, 'want')} />
                    {h.kind === 'tv' ? (
                      <Pill icon="play" label={t('status.watching')} color={c.status.watching.fg} bg={c.status.watching.bg} onPress={() => add(h, 'watching')} />
                    ) : (
                      <Pill icon="checkmark" label={t('add.seen')} color={c.status.watched.fg} bg={c.status.watched.bg} onPress={() => add(h, 'watched')} />
                    )}
                  </>
                )}
              </View>
            </View>
          </PressableScale>
        );
      }}
    />
  );
}

function Pill({ icon, label, color, bg, onPress }: { icon: 'bookmark' | 'play' | 'checkmark'; label: string; color: string; bg: string; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 }}>
      <Ionicons name={icon} size={13} color={color} />
      <T v="caption" color={color}>
        {label}
      </T>
    </PressableScale>
  );
}
