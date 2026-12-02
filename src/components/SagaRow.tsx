import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { useT } from '@/i18n/useT';
import type { SagaProgress } from '@/lib/sagaLogic';
import type { Saga } from '@/lib/types';
import { radius, useTheme } from '@/theme';
import { Poster } from './Poster';
import { PressableScale, ProgressBar, T } from './ui';

export const openSaga = (id: string) => router.push(`/saga/${encodeURIComponent(id)}` as Href);

export function SagaRow({ saga, progress }: { saga: Saga; progress: SagaProgress }) {
  const c = useTheme();
  const t = useT();
  const years = saga.parts.map((p) => p.year).filter(Boolean);
  const span = years.length ? (Math.min(...years) === Math.max(...years) ? `${years[0]}` : `${Math.min(...years)}–${Math.max(...years)}`) : '';
  return (
    <PressableScale onPress={() => openSaga(saga.id)} scaleTo={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.surface, borderRadius: radius.lg, padding: 12, borderWidth: c.dark ? 0.5 : 0, borderColor: c.border }}>
      <View style={{ width: 86, height: 78, justifyContent: 'center' }}>
        {progress.parts.slice(0, 3).map((p, i) => (
          <Poster
            key={i}
            path={p.title?.poster ?? p.part.poster}
            title={p.part.title}
            width={46}
            size="w154"
            rounded={7}
            style={{ position: 'absolute', start: i * 20, top: i === 1 ? 0 : 4, zIndex: i === 1 ? 3 : 3 - i, borderWidth: 2, borderColor: c.surface, transform: [{ rotate: `${(i - 1) * 6}deg` }] }}
          />
        ))}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <T v="label" numberOfLines={1}>
          {saga.name}
        </T>
        <T v="caption" muted numberOfLines={1}>
          {[t('saga.parts', { n: saga.parts.length }), span].filter(Boolean).join(' · ')}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
          <View style={{ flex: 1 }}>
            <ProgressBar value={progress.watched / progress.total} color={progress.done ? c.success : c.accent} height={5} />
          </View>
          <T v="caption" faint>
            {progress.watched}/{progress.total}
          </T>
        </View>
        {progress.started && !progress.done && progress.next && (
          <T v="caption" style={{ color: c.accent }} numberOfLines={1}>
            {t('saga.nextUp', { n: progress.next.index + 1, title: progress.next.part.title })}
          </T>
        )}
      </View>
      {progress.done && <Ionicons name="trophy" size={20} color={c.star} />}
    </PressableScale>
  );
}

