import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { Stars } from '@/components/kit';
import { TitleRow } from '@/components/TitleCard';
import { Card, EmptyState, ProgressBar, SectionHeader, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { monthShort } from '@/lib/format';
import { computeStats } from '@/lib/stats';
import { useApp } from '@/store/useApp';
import { radius, useTheme } from '@/theme';

function bigTime(min: number, t: ReturnType<typeof useT>) {
  const h = Math.round(min / 60);
  if (h >= 48) return t('stats.days', { d: Math.floor(h / 24), h: h % 24 });
  return t('stats.hours', { h });
}

export default function StatsScreen() {
  const c = useTheme();
  const t = useT();
  const titles = useApp((s) => s.titles);
  const s = useMemo(() => computeStats(titles), [titles]);
  const maxMonth = Math.max(1, ...s.months.map((m) => m.count));
  const maxGenre = Math.max(1, ...s.genres.map((g) => g.count));

  if (!titles.length) return <EmptyState icon="stats-chart" title={t('stats.empty')} body={t('stats.emptyBody')} />;

  const tiles = [
    { v: String(s.films), l: t('stats.films'), col: c.primary },
    { v: String(s.episodes), l: t('stats.episodes'), col: c.accent },
    { v: bigTime(s.minutes, t), l: t('stats.watched'), col: c.success },
    { v: s.avgRating ? `★ ${s.avgRating}` : '—', l: t('stats.avg'), col: c.star },
  ];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 50 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {tiles.map((x) => (
          <Card key={x.l} style={{ width: '48%', flexGrow: 1, gap: 4 }}>
            <T v="display" style={{ fontSize: 28, color: x.col }} numberOfLines={1} adjustsFontSizeToFit>
              {x.v}
            </T>
            <T v="caption" muted>
              {x.l}
            </T>
          </Card>
        ))}
      </View>

      <Card style={{ gap: 6 }}>
        <T v="label">{t('stats.backlog', { n: s.backlog })}</T>
        <T muted>{s.backlogMinutes ? t('stats.backlogTime', { time: bigTime(s.backlogMinutes, t) }) : t('stats.backlogNone')}</T>
      </Card>

      <SectionHeader title={t('stats.months')} />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 6 }}>
          {s.months.map((m) => {
            const [y, mo] = m.key.split('-').map(Number);
            return (
              <View key={m.key} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                {m.count > 0 && (
                  <T v="caption" faint style={{ fontSize: 10 }}>
                    {m.count}
                  </T>
                )}
                <View style={{ width: '100%', height: Math.max(3, (m.count / maxMonth) * 84), borderRadius: 5, backgroundColor: m.count ? c.primary : c.surfaceAlt }} />
                <T v="caption" faint style={{ fontSize: 9.5 }} numberOfLines={1}>
                  {monthShort(new Date(y, mo - 1, 15).getTime()).slice(0, 3)}
                </T>
              </View>
            );
          })}
        </View>
      </Card>

      {s.genres.length > 0 && (
        <>
          <SectionHeader title={t('stats.genres')} />
          <Card style={{ gap: 10 }}>
            {s.genres.slice(0, 8).map((g) => (
              <View key={g.genre} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T v="label">{t.x(`genre.${g.genre}`)}</T>
                  <T v="caption" muted>
                    {g.count}
                  </T>
                </View>
                <ProgressBar value={g.count / maxGenre} color={c.accent} height={6} />
              </View>
            ))}
          </Card>
        </>
      )}

      {s.topRated.length > 0 && (
        <>
          <SectionHeader title={t('stats.top')} />
          <Card style={{ paddingVertical: 6, borderRadius: radius.lg }}>
            {s.topRated.map((x) => (
              <TitleRow key={x.id} t={x} sub={x.year ? String(x.year) : undefined} right={<Stars value={x.rating} size={13} />} />
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}
