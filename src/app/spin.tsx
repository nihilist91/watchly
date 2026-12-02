import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { ChoiceRow, GenreChips, Label } from '@/components/kit';
import { Poster } from '@/components/Poster';
import { Button, Card, Chip, EmptyState, Segmented, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { epLabel, nextEpisode } from '@/lib/episodes';
import { haptic } from '@/lib/haptics';
import { candidates, pickTonight, type PickFilter } from '@/lib/pick';
import { runtimeLabel } from '@/lib/time';
import { GENRES, type Genre, type Kind, type Title } from '@/lib/types';
import { useApp } from '@/store/useApp';
import { useTheme } from '@/theme';

export default function Spin() {
  const c = useTheme();
  const t = useT();
  const titles = useApp((s) => s.titles);
  const [kind, setKind] = useState<Kind | 'any'>('any');
  const [maxMinutes, setMax] = useState<number>(0);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [shown, setShown] = useState<Title | null>(null);
  const [result, setResult] = useState<Title | null>(null);
  const [spinning, setSpinning] = useState(false);
  const seen = useRef<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const filter: PickFilter = useMemo(() => ({ kind, maxMinutes: maxMinutes || null, genres }), [kind, maxMinutes, genres]);
  const pool = useMemo(() => candidates(titles, filter), [titles, filter]);
  const poolGenres = useMemo(() => GENRES.filter((g) => candidates(titles, { ...filter, genres: [] }).some((x) => x.genres.includes(g))), [titles, filter]);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const spin = () => {
    if (!pool.length || spinning) return;
    const pick = pickTonight(titles, filter, Math.random, pool.length > 1 ? seen.current.slice(-Math.min(3, pool.length - 1)) : []);
    if (!pick) return;
    seen.current.push(pick.id);
    setResult(null);
    setSpinning(true);
    let step = 0;
    const steps = 14;
    const tick = () => {
      step++;
      if (step >= steps) {
        setShown(pick);
        setResult(pick);
        setSpinning(false);
        haptic.success();
        scale.set(withSequence(withTiming(1.08, { duration: 140 }), withSpring(1, { damping: 8 })));
        return;
      }
      setShown(pool[Math.floor(Math.random() * pool.length)]);
      haptic.tap();
      timer.current = setTimeout(tick, 50 + step * step * 2.2);
    };
    tick();
  };

  const toggleGenre = (g: Genre) => setGenres(genres.includes(g) ? genres.filter((x) => x !== g) : [...genres, g]);
  const next = result?.kind === 'tv' ? nextEpisode(result) : null;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 50 }}>
      <Card style={{ gap: 14 }}>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'any', label: t('lib.all') },
            { value: 'movie', label: t('kind.movie') },
            { value: 'tv', label: t('kind.tv') },
          ]}
        />
        <View>
          <Label>{t('spin.time')}</Label>
          <ChoiceRow
            value={maxMinutes}
            onChange={setMax}
            color={c.accent}
            choices={[
              { v: 0, l: t('spin.anyTime') },
              { v: 45, l: '≤ 45m' },
              { v: 100, l: '≤ 1h40' },
              { v: 130, l: '≤ 2h10' },
              { v: 160, l: '≤ 2h40' },
            ]}
          />
        </View>
        {poolGenres.length > 0 && (
          <View>
            <Label>{t('spin.mood')}</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {poolGenres.map((g) => (
                <Chip key={g} label={t.x(`genre.${g}`)} active={genres.includes(g)} onPress={() => toggleGenre(g)} />
              ))}
            </View>
          </View>
        )}
      </Card>

      {pool.length === 0 ? (
        <EmptyState icon="shuffle" title={t('spin.empty')} body={t('spin.emptyBody')} action={t('add.title')} onAction={() => router.replace('/add')} />
      ) : (
        <View style={{ alignItems: 'center', gap: 14, marginTop: 6 }}>
          <Animated.View style={anim}>
            {shown ? (
              <Poster path={shown.poster} title={shown.title} kind={shown.kind} width={190} rounded={18} />
            ) : (
              <View style={{ width: 190, height: 285, borderRadius: 18, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: c.border }}>
                <Ionicons name="help" size={64} color={c.textFaint} />
              </View>
            )}
          </Animated.View>
          <T muted>{t('spin.pool', { n: pool.length })}</T>
          {result && (
            <View style={{ alignItems: 'center', gap: 6 }}>
              <T v="h2" style={{ fontSize: 22, fontWeight: '800', textAlign: 'center' }}>
                {result.title}
              </T>
              <T muted>{[result.year, result.kind === 'movie' ? runtimeLabel(result.runtime) : next ? epLabel(next) : t('kind.tv')].filter(Boolean).join(' · ')}</T>
              <GenreChips genres={result.genres} />
            </View>
          )}
          <Button title={result ? t('spin.again') : t('spin.go')} icon="shuffle" onPress={spin} disabled={spinning} style={{ alignSelf: 'stretch' }} />
          {result && (
            <View style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch' }}>
              <Button title={t('spin.tonight')} icon="alarm-outline" kind="soft" style={{ flex: 1 }} onPress={() => router.replace(`/schedule?titleId=${result.id}` as Href)} />
              <Button title={t('common.open')} kind="soft" style={{ flex: 1 }} onPress={() => router.replace(`/title/${result.id}` as Href)} />
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}
