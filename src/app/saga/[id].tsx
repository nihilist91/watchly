import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useNavigation, type Href } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { GenreChips, Notice, StatusPill, toast } from '@/components/kit';
import { Poster } from '@/components/Poster';
import { Button, Card, EmptyState, IconButton, PressableScale, ProgressBar, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { addSagaPart, addSagaToList, hasTmdb } from '@/lib/enrich';
import { haptic } from '@/lib/haptics';
import { sagaProgress } from '@/lib/sagaLogic';
import * as tmdb from '@/lib/tmdb';
import { runtimeLabel } from '@/lib/time';
import type { Saga } from '@/lib/types';
import { findSaga, useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';

export default function SagaScreen() {
  const { id: raw } = useLocalSearchParams<{ id: string }>();
  const id = decodeURIComponent(raw ?? '');
  const c = useTheme();
  const t = useT();
  const nav = useNavigation();
  const saved = useApp((s) => s.savedSagas);
  const titles = useApp((s) => s.titles);
  const known = useMemo(() => findSaga(id, saved), [id, saved]);
  const [remote, setRemote] = useState<Saga | null>(null);
  const [error, setError] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const saga = known ?? remote;

  // TMDB collections that aren't saved yet are fetched on the fly.
  useEffect(() => {
    if (known || !id.startsWith('c:') || !hasTmdb()) return;
    tmdb
      .collection(tmdb.effectiveKey(useApp.getState().settings.tmdbKey), Number(id.slice(2)))
      .then(setRemote)
      .catch(() => setError(true));
  }, [id, known]);

  useLayoutEffect(() => {
    nav.setOptions({
      title: saga?.name ?? '',
      headerRight: () =>
        saga && !saga.builtin && known ? (
          <IconButton
            icon="bookmark"
            size={18}
            label={t('saga.unsave')}
            color={c.primary}
            onPress={() => {
              useApp.getState().removeSaga(saga.id);
              toast(t('saga.unsaved'));
              router.back();
            }}
          />
        ) : null,
    });
  }, [nav, saga, known, t, c.primary]);

  const loading = !known && id.startsWith('c:') && hasTmdb() && !remote && !error;
  const p = useMemo(() => (saga ? sagaProgress(saga, titles) : null), [saga, titles]);

  if (loading) return <ActivityIndicator style={{ marginTop: 60 }} color={c.primary} />;
  if (!saga || !p) return <EmptyState icon="layers-outline" title={t('saga.notFound')} body={error ? t('err.network') : ''} />;

  const missing = p.parts.filter((x) => !x.title).length;
  const minutesLeft = p.parts.filter((x) => !x.watched).reduce((n, x) => n + (x.title?.runtime ?? 0), 0);
  const years = saga.parts.map((x) => x.year).filter(Boolean);

  const addAll = async () => {
    if (!known) useApp.getState().saveSaga(saga);
    setAdding('all');
    try {
      const n = await addSagaToList(saga);
      haptic.success();
      toast(t('saga.added', { n }));
    } finally {
      setAdding(null);
    }
  };

  const addOne = async (index: number) => {
    if (!known) useApp.getState().saveSaga(saga);
    setAdding(String(index));
    try {
      await addSagaPart(saga, index);
      haptic.success();
    } finally {
      setAdding(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 50 }}>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <View style={{ width: 120, height: 130 }}>
            {p.parts.slice(0, 3).map((x, i) => (
              <Poster
                key={i}
                path={x.title?.poster ?? x.part.poster ?? (i === 0 ? saga.poster : null)}
                title={x.part.title}
                width={70}
                rounded={9}
                style={{ position: 'absolute', start: i * 25, top: i === 1 ? 0 : 10, zIndex: i === 1 ? 3 : 3 - i, borderWidth: 2, borderColor: c.surface, transform: [{ rotate: `${(i - 1) * 7}deg` }] }}
              />
            ))}
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <T v="h2" style={{ fontSize: 20, fontWeight: '800' }}>
              {saga.name}
            </T>
            <T muted>
              {[t('saga.parts', { n: saga.parts.length }), years.length ? `${Math.min(...years)}–${Math.max(...years)}` : null].filter(Boolean).join(' · ')}
            </T>
            <GenreChips genres={saga.genres} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <ProgressBar value={p.watched / p.total} color={p.done ? c.success : c.accent} height={8} />
          </View>
          <T v="label">
            {p.watched}/{p.total}
          </T>
        </View>
        <T v="caption" muted>
          {p.done ? t('saga.complete') : [p.next ? t('saga.nextUp', { n: p.next.index + 1, title: p.next.part.title }) : null, minutesLeft ? t('saga.timeLeft', { time: runtimeLabel(minutesLeft) }) : null].filter(Boolean).join(' · ')}
        </T>
        {!!saga.overview && (
          <T muted style={{ lineHeight: 21 }} numberOfLines={5}>
            {saga.overview}
          </T>
        )}
      </Card>

      {missing > 0 ? (
        <Button title={adding === 'all' ? '…' : t('saga.addAll', { n: missing })} icon="add-circle-outline" onPress={addAll} disabled={!!adding} />
      ) : (
        !p.done && <Button title={t('saga.marathon')} icon="sparkles" onPress={() => router.push(`/autoplan?sagaId=${encodeURIComponent(saga.id)}` as Href)} />
      )}
      {adding === 'all' && <ActivityIndicator color={c.primary} />}
      {saga.builtin && !hasTmdb() && <Notice icon="cloud-offline-outline" text={t('saga.offlineHint')} />}

      <View style={{ gap: 10 }}>
        {p.parts.map((x) => {
          const isNext = p.next?.index === x.index;
          return (
            <PressableScale
              key={x.index}
              onPress={() => (x.title ? router.push(`/title/${x.title.id}` as Href) : addOne(x.index))}
              scaleTo={0.985}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface, borderRadius: radius.lg, padding: 10, borderWidth: isNext ? 1.5 : c.dark ? 0.5 : 0, borderColor: isNext ? c.accent : c.border }}
            >
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: x.watched ? c.success : isNext ? c.accent : c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                {x.watched ? <Ionicons name="checkmark" size={16} color="#fff" /> : <T v="label" color={isNext ? '#fff' : c.textMuted}>{x.index + 1}</T>}
              </View>
              <Poster path={x.title?.poster ?? x.part.poster} title={x.part.title} width={46} size="w154" rounded={8} />
              <View style={{ flex: 1, gap: 3 }}>
                <T v="label" numberOfLines={2}>
                  {x.title?.title ?? x.part.title}
                </T>
                <T v="caption" muted>
                  {[x.part.year || x.title?.year, runtimeLabel(x.title?.runtime)].filter(Boolean).join(' · ')}
                </T>
                {x.title && <StatusPill status={x.title.status} small />}
              </View>
              {!x.title &&
                (adding === String(x.index) ? (
                  <ActivityIndicator color={c.primary} />
                ) : (
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="add" size={20} color={c.primary} />
                  </View>
                ))}
            </PressableScale>
          );
        })}
      </View>
    </ScrollView>
  );
}
