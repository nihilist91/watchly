import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Alert, I18nManager, View, type StyleProp, type ViewStyle } from 'react-native';
import { useT } from '@/i18n/useT';
import { epLabel, nextEpisode, progressFraction, totalEpisodes, watchedEpisodes } from '@/lib/episodes';
import { haptic } from '@/lib/haptics';
import { runtimeLabel } from '@/lib/time';
import type { Status, Title } from '@/lib/types';
import { useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';
import { Meta, Stars, StatusPill } from './kit';
import { Poster } from './Poster';
import { PressableScale, ProgressBar, T } from './ui';

export const openTitle = (id: string) => router.push(`/title/${id}` as Href);

/** Poster card for grids and carousels. */
export function TitleCard({ t: item, width, onPress, onLongPress, style, sub }: { t: Title; width: number; onPress?: () => void; onLongPress?: () => void; style?: StyleProp<ViewStyle>; sub?: string }) {
  const c = useTheme();
  const t = useT();
  const frac = progressFraction(item);
  const next = item.kind === 'tv' ? nextEpisode(item) : null;
  return (
    <PressableScale onPress={onPress ?? (() => openTitle(item.id))} onLongPress={onLongPress} delayLongPress={350} style={[{ width }, style]} accessibilityLabel={item.title}>
      <View>
        <Poster path={item.poster} title={item.title} kind={item.kind} width={width} />
        {item.priority > 0 && item.status === 'want' && (
          <View style={{ position: 'absolute', top: 6, start: 6, backgroundColor: item.priority === 2 ? c.primary : c.accent, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Ionicons name={item.priority === 2 ? 'flame' : 'arrow-up'} size={11} color="#fff" />
          </View>
        )}
        {item.status === 'watched' && (
          <View style={{ position: 'absolute', top: 6, end: 6, backgroundColor: c.success, borderRadius: 11, width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={14} color="#fff" />
          </View>
        )}
        {item.kind === 'tv' && item.status === 'watching' && frac > 0 && (
          <View style={{ position: 'absolute', left: 6, right: 6, bottom: 6 }}>
            <ProgressBar value={frac} color={c.accent} track="rgba(0,0,0,0.45)" height={4} />
          </View>
        )}
      </View>
      <T v="label" numberOfLines={1} style={{ marginTop: 7, fontSize: 13.5 }}>
        {item.title}
      </T>
      <T v="caption" faint numberOfLines={1}>
        {sub ?? (next ? `${t('lib.next')} ${epLabel(next)}` : [item.year, item.kind === 'tv' ? t('kind.tv') : runtimeLabel(item.runtime)].filter(Boolean).join(' · '))}
      </T>
    </PressableScale>
  );
}

/** List row with poster thumbnail. */
export function TitleRow({ t: item, onPress, right, sub }: { t: Title; onPress?: () => void; right?: React.ReactNode; sub?: string }) {
  const c = useTheme();
  const t = useT();
  const total = item.kind === 'tv' ? totalEpisodes(item) : 0;
  const watched = item.kind === 'tv' ? watchedEpisodes(item) : 0;
  return (
    <PressableScale onPress={onPress ?? (() => openTitle(item.id))} scaleTo={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <Poster path={item.poster} title={item.title} kind={item.kind} width={48} size="w154" rounded={10} />
      <View style={{ flex: 1, gap: 3 }}>
        <T v="label" numberOfLines={1}>
          {item.title}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {sub ? (
            <T v="caption" muted numberOfLines={1}>
              {sub}
            </T>
          ) : (
            <>
              <StatusPill status={item.status} small />
              {!!item.year && <Meta icon="calendar-outline" text={String(item.year)} />}
              {item.kind === 'movie' ? <Meta icon="time-outline" text={runtimeLabel(item.runtime)} /> : total > 0 && <Meta icon="tv-outline" text={t('lib.eps', { w: watched, n: total })} />}
            </>
          )}
        </View>
        {!!item.rating && !sub && <Stars value={item.rating} size={12} />}
      </View>
      {right ?? <Ionicons name="chevron-forward" size={18} color={c.textFaint} style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }} />}
    </PressableScale>
  );
}

const STATUSES: Status[] = ['want', 'watching', 'watched', 'dropped'];

/** Long-press menu: move a title to another list. */
export function quickStatus(x: Title, t: ReturnType<typeof useT>) {
  haptic.medium();
  // Android shows at most 3 buttons: the 3 other lists; tapping outside cancels.
  Alert.alert(
    x.title,
    t('lib.moveTo'),
    STATUSES.filter((s) => s !== x.status).map((s) => ({ text: t(`status.${s}`), onPress: () => useApp.getState().setStatus(x.id, s) })),
    { cancelable: true },
  );
}

