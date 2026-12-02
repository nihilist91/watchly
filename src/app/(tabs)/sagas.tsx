import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChoiceRow, SearchBar } from '@/components/kit';
import { Poster } from '@/components/Poster';
import { openSaga, SagaRow } from '@/components/SagaRow';
import { Chip, EmptyState, PressableScale, SectionHeader, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { hasTmdb } from '@/lib/enrich';
import { bucketOf, norm, sagaProgress, suggestSagas, type PartsBucket } from '@/lib/sagaLogic';
import * as tmdb from '@/lib/tmdb';
import { GENRES, type Genre } from '@/lib/types';
import { allSagas, useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';

type Filter = 'all' | PartsBucket | 'started' | 'done';

export default function Sagas() {
  const c = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const titles = useApp((s) => s.titles);
  const saved = useApp((s) => s.savedSagas);
  const sagas = useMemo(() => allSagas(saved), [saved]);
  const [filter, setFilter] = useState<Filter>('all');
  const [genre, setGenre] = useState<Genre | null>(null);
  const [q, setQ] = useState('');
  const [remote, setRemote] = useState<{ id: number; name: string; poster: string | null }[]>([]);
  const [searching, setSearching] = useState(false);

  const rows = useMemo(() => {
    const nq = norm(q);
    return sagas
      .map((saga) => ({ saga, progress: sagaProgress(saga, titles) }))
      .filter(({ saga, progress }) => {
        if (nq && !norm(saga.name).includes(nq) && !saga.parts.some((p) => norm(p.title).includes(nq))) return false;
        if (genre && !saga.genres.includes(genre)) return false;
        if (filter === 'started') return progress.started && !progress.done;
        if (filter === 'done') return progress.done;
        if (filter !== 'all') return bucketOf(saga.parts.length) === filter;
        return true;
      })
      .sort((a, b) => Number(b.progress.started && !b.progress.done) - Number(a.progress.started && !a.progress.done) || a.saga.parts.length - b.saga.parts.length || a.saga.name.localeCompare(b.saga.name));
  }, [sagas, titles, q, filter, genre]);

  const forYou = useMemo(() => (q || filter !== 'all' || genre ? [] : suggestSagas(sagas, titles, 6)), [sagas, titles, q, filter, genre]);
  const usedGenres = useMemo(() => GENRES.filter((g) => sagas.some((s) => s.genres.includes(g))), [sagas]);

  // TMDB collection search (any franchise, not just the built-in list).
  useEffect(() => {
    if (!hasTmdb() || q.trim().length < 2) return;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const key = tmdb.effectiveKey(useApp.getState().settings.tmdbKey);
        const res = await tmdb.searchCollections(key, q.trim());
        const have = new Set(sagas.map((s) => s.id));
        setRemote(res.filter((r) => !have.has(`c:${r.id}`)).slice(0, 8));
      } catch {
        setRemote([]);
      } finally {
        setSearching(false);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [q, sagas]);

  const showRemote = q.trim().length >= 2 ? remote : [];
  const isSearching = searching && q.trim().length >= 2;

  const header = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <View style={{ paddingHorizontal: 16 }}>
        <T v="title">{t('tabs.sagas')}</T>
        <T muted style={{ marginTop: 2 }}>
          {t('sagas.subtitle')}
        </T>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <SearchBar value={q} onChange={setQ} placeholder={hasTmdb() ? t('sagas.searchTmdb') : t('sagas.search')} />
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <ChoiceRow<Filter>
          value={filter}
          onChange={setFilter}
          choices={[
            { v: 'all', l: t('lib.all') },
            { v: '2', l: t('sagas.two'), icon: 'copy-outline' },
            { v: '3', l: t('sagas.three'), icon: 'layers-outline' },
            { v: '4+', l: t('sagas.more') },
            { v: 'started', l: t('sagas.started'), icon: 'play-outline' },
            { v: 'done', l: t('sagas.done'), icon: 'trophy-outline' },
          ]}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {usedGenres.map((g) => (
          <Chip key={g} label={t.x(`genre.${g}`)} active={genre === g} color={c.accent} onPress={() => setGenre(genre === g ? null : g)} />
        ))}
      </ScrollView>

      {(isSearching || showRemote.length > 0) && (
        <View style={{ paddingHorizontal: 16 }}>
          <SectionHeader title={t('sagas.fromTmdb')} />
          {isSearching && <ActivityIndicator color={c.primary} />}
          <View style={{ gap: 8 }}>
            {showRemote.map((r) => (
              <PressableScale
                key={r.id}
                onPress={() => openSaga(`c:${r.id}`)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.surface, borderRadius: radius.md, padding: 10 }}
              >
                <Poster path={r.poster} title={r.name} width={40} size="w154" rounded={6} />
                <T v="label" style={{ flex: 1 }} numberOfLines={2}>
                  {r.name}
                </T>
                <Ionicons name="cloud-download-outline" size={18} color={c.textFaint} />
              </PressableScale>
            ))}
          </View>
        </View>
      )}

      {forYou.length > 0 && (
        <>
          <View style={{ paddingHorizontal: 16 }}>
            <SectionHeader title={t('sagas.forYou')} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
            {forYou.map(({ saga, progress, reason }) => (
              <PressableScale key={saga.id} onPress={() => openSaga(saga.id)} style={{ width: 128 }}>
                <Poster path={progress.next?.title?.poster ?? progress.parts[0]?.title?.poster ?? saga.poster ?? saga.parts[0]?.poster} title={saga.name} width={128} />
                <View style={{ position: 'absolute', top: 6, start: 6, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 }}>
                  <T v="caption" color="#fff" style={{ fontSize: 11, fontWeight: '800' }}>
                    {t('saga.parts', { n: saga.parts.length })}
                  </T>
                </View>
                <T v="label" numberOfLines={1} style={{ marginTop: 6, fontSize: 13.5 }}>
                  {saga.name}
                </T>
                <T v="caption" faint numberOfLines={1}>
                  {reason === 'continue' ? t('saga.watchedOf', { w: progress.watched, n: progress.total }) : t(`saga.reason.${reason}`, { n: progress.total })}
                </T>
              </PressableScale>
            ))}
          </ScrollView>
          <View style={{ paddingHorizontal: 16 }}>
            <SectionHeader title={t('sagas.all', { n: rows.length })} />
          </View>
        </>
      )}
    </View>
  );

  return (
    <FlatList
      style={{ paddingTop: insets.top + 14 }}
      data={rows}
      keyExtractor={(r) => r.saga.id}
      ListHeaderComponent={header}
      ListEmptyComponent={!isSearching && !showRemote.length ? <EmptyState icon="layers-outline" title={t('sagas.none')} body={t('sagas.noneBody')} /> : undefined}
      contentContainerStyle={{ paddingBottom: 60 + insets.top, gap: 10 }}
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: 16 }}>
          <SagaRow saga={item.saga} progress={item.progress} />
        </View>
      )}
    />
  );
}
