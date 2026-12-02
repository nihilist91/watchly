import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Share, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChoiceRow, SearchBar } from '@/components/kit';
import { quickStatus, TitleCard, TitleRow } from '@/components/TitleCard';
import { EmptyState, IconButton, PressableScale, Segmented, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { shareText } from '@/lib/backup';
import { norm } from '@/lib/sagaLogic';
import type { Kind, Status, Title } from '@/lib/types';
import { useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';

type Sort = 'recent' | 'priority' | 'rating' | 'az' | 'year';
const STATUSES: Status[] = ['want', 'watching', 'watched', 'dropped'];

export default function Library() {
  const c = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const titles = useApp((s) => s.titles);
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [status, setStatus] = useState<Status | 'all'>('want');
  const [sort, setSort] = useState<Sort>('recent');
  const [q, setQ] = useState('');
  const [grid, setGrid] = useState(true);

  const counts = useMemo(() => {
    const out: Record<string, number> = { all: 0 };
    for (const x of titles) if (kind === 'all' || x.kind === kind) {
      out.all++;
      out[x.status] = (out[x.status] ?? 0) + 1;
    }
    return out;
  }, [titles, kind]);

  const list = useMemo(() => {
    const nq = norm(q);
    const out = titles.filter(
      (x) => (kind === 'all' || x.kind === kind) && (status === 'all' || x.status === status) && (!nq || norm(x.title).includes(nq) || (x.originalTitle && norm(x.originalTitle).includes(nq))),
    );
    const by: Record<Sort, (a: Title, b: Title) => number> = {
      recent: (a, b) => (b.watchedAt ?? b.updatedAt) - (a.watchedAt ?? a.updatedAt),
      priority: (a, b) => b.priority - a.priority || a.addedAt - b.addedAt,
      rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0),
      az: (a, b) => a.title.localeCompare(b.title),
      year: (a, b) => (b.year ?? 0) - (a.year ?? 0),
    };
    return out.sort(by[sort]);
  }, [titles, kind, status, sort, q]);

  const cols = width > 600 ? 5 : 3;
  const gap = 12;
  const cardW = Math.floor((width - 32 - gap * (cols - 1)) / cols);

  const header = (
    <View style={{ paddingHorizontal: 16, gap: 12, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T v="title" style={{ flex: 1 }}>
          {t('tabs.library')}
        </T>
        <IconButton icon="share-outline" label={t('common.share')} onPress={() => Share.share({ message: shareText(list, `${t('tabs.library')} · ${status === 'all' ? t('lib.all') : t(`status.${status}`)}`) })} />
        <IconButton icon={grid ? 'list' : 'grid'} label={t('lib.view')} onPress={() => setGrid(!grid)} />
      </View>
      <SearchBar value={q} onChange={setQ} placeholder={t('lib.search')} />
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'all', label: t('lib.all') },
          { value: 'movie', label: t('kind.movies') },
          { value: 'tv', label: t('kind.series') },
        ]}
      />
      <ChoiceRow<Status | 'all'>
        value={status}
        onChange={setStatus}
        choices={[...STATUSES.map((s) => ({ v: s as Status | 'all', l: `${t(`status.${s}`)} ${counts[s] ?? 0}` })), { v: 'all', l: `${t('lib.all')} ${counts.all}` }]}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="swap-vertical" size={15} color={c.textFaint} />
        <ChoiceRow<Sort>
          value={sort}
          onChange={setSort}
          color={c.accent}
          choices={[
            { v: 'recent', l: t('sort.recent') },
            { v: 'priority', l: t('sort.priority') },
            { v: 'rating', l: t('sort.rating') },
            { v: 'az', l: t('sort.az') },
            { v: 'year', l: t('sort.year') },
          ]}
        />
      </View>
    </View>
  );

  const empty = (
    <EmptyState
      icon={q ? 'search' : 'albums-outline'}
      title={q ? t('lib.noMatch') : t('lib.emptyTitle')}
      body={q ? t('lib.noMatchBody') : t('lib.emptyBody')}
      action={t('add.title')}
      onAction={() => router.push(q ? `/add?q=${encodeURIComponent(q)}` : '/add')}
    />
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 14 }}>
      {grid ? (
        <FlatList
          key={`g${cols}`}
          data={list}
          numColumns={cols}
          keyExtractor={(x) => x.id}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          columnWrapperStyle={{ gap, paddingHorizontal: 16 }}
          contentContainerStyle={{ paddingBottom: 100, gap: 16 }}
          renderItem={({ item }) => <TitleCard t={item} width={cardW} onLongPress={() => quickStatus(item, t)} />}
        />
      ) : (
        <FlatList
          key="list"
          data={list}
          keyExtractor={(x) => x.id}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          contentContainerStyle={{ paddingBottom: 100 }}
          renderItem={({ item }) => (
            <View style={{ paddingHorizontal: 16 }}>
              <TitleRow t={item} />
            </View>
          )}
        />
      )}
      <PressableScale
        onPress={() => router.push('/add')}
        accessibilityLabel={t('add.title')}
        style={{ position: 'absolute', end: 18, bottom: 18, width: 58, height: 58, borderRadius: radius.pill, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } }}
      >
        <Ionicons name="add" size={30} color="#fff" />
      </PressableScale>
    </View>
  );
}
