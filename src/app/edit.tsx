import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useNavigation, type Href } from 'expo-router';
import { useLayoutEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { ChoiceRow, confirm, Input, Label, toast } from '@/components/kit';
import { Button, Card, Chip, IconButton, Segmented, T } from '@/components/ui';
import { useT } from '@/i18n/useT';
import { pickDate } from '@/lib/datePicker';
import { safeDate } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { GENRES, PLATFORMS, type Genre, type Kind, type Priority, type Season, type Status } from '@/lib/types';
import { useApp } from '@/store/useApp';
import { useTheme } from '@/theme';

export default function Edit() {
  const c = useTheme();
  const t = useT();
  const nav = useNavigation();
  const p = useLocalSearchParams<{ id?: string; title?: string; kind?: Kind }>();
  const existing = useApp((s) => (p.id ? s.titles.find((x) => x.id === p.id) : undefined));

  const [kind, setKind] = useState<Kind>(existing?.kind ?? p.kind ?? 'movie');
  const [title, setTitle] = useState(existing?.title ?? p.title ?? '');
  const [year, setYear] = useState(existing?.year ? String(existing.year) : '');
  const [runtime, setRuntime] = useState(existing?.runtime ? String(existing.runtime) : '');
  const [genres, setGenres] = useState<Genre[]>(existing?.genres ?? []);
  const [status, setStatus] = useState<Status>(existing?.status ?? 'want');
  const [priority, setPriority] = useState<Priority>(existing?.priority ?? 0);
  const [platform, setPlatform] = useState(existing?.platform ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [release, setRelease] = useState<number | null>(existing?.releaseDate ?? null);
  const [seasons, setSeasons] = useState<Season[]>(existing?.seasons.length ? existing.seasons : [{ n: 1, episodes: 10 }]);

  useLayoutEffect(() => {
    nav.setOptions({ title: existing ? t('edit.title') : t('edit.new') });
  }, [nav, existing, t]);

  const toggleGenre = (g: Genre) => setGenres(genres.includes(g) ? genres.filter((x) => x !== g) : [...genres, g]);
  const setEps = (n: number, delta: number) => setSeasons(seasons.map((s) => (s.n === n ? { ...s, episodes: Math.max(1, s.episodes + delta) } : s)));

  const save = () => {
    const name = title.trim();
    if (!name) {
      toast(t('edit.needTitle'));
      return;
    }
    const y = Number(year) || null;
    const fields = {
      kind,
      title: name,
      year: y && y > 1880 && y < 2100 ? y : null,
      runtime: Number(runtime) || null,
      genres,
      priority,
      platform: platform.trim() || null,
      notes: notes.trim() || null,
      releaseDate: kind === 'movie' ? release : null,
      seasons: kind === 'tv' ? seasons : [],
    };
    const app = useApp.getState();
    haptic.success();
    if (existing) {
      app.updateTitle(existing.id, fields);
      if (status !== existing.status) app.setStatus(existing.id, status);
      router.back();
    } else {
      const created = app.addTitle({ ...fields, status });
      if (status === 'watched' || status === 'want') app.setStatus(created.id, status);
      router.replace(`/title/${created.id}` as Href);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 16 }}>
          {!existing && (
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { value: 'movie', label: t('kind.movie') },
                { value: 'tv', label: t('kind.tv') },
              ]}
            />
          )}
          <View>
            <Label>{t('edit.name')}</Label>
            <Input value={title} onChangeText={setTitle} placeholder={t('edit.namePh')} autoFocus={!existing && !title} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Label>{t('edit.year')}</Label>
              <Input value={year} onChangeText={setYear} keyboardType="number-pad" placeholder="2024" maxLength={4} />
            </View>
            <View style={{ flex: 1 }}>
              <Label>{kind === 'movie' ? t('edit.runtime') : t('edit.epRuntime')}</Label>
              <Input value={runtime} onChangeText={setRuntime} keyboardType="number-pad" placeholder={kind === 'movie' ? '120' : '45'} maxLength={3} />
            </View>
          </View>
          <View>
            <Label>{t('edit.list')}</Label>
            <ChoiceRow<Status> value={status} onChange={setStatus} choices={(['want', 'watching', 'watched', 'dropped'] as Status[]).map((s) => ({ v: s, l: t(`status.${s}`) }))} />
          </View>
          <View>
            <Label>{t('edit.priority')}</Label>
            <ChoiceRow<Priority>
              value={priority}
              onChange={setPriority}
              color={c.accent}
              choices={[
                { v: 0, l: t('prio.0') },
                { v: 1, l: t('prio.1'), icon: 'arrow-up' },
                { v: 2, l: t('prio.2'), icon: 'flame' },
              ]}
            />
          </View>
        </Card>

        {kind === 'tv' && (
          <Card style={{ gap: 10 }}>
            <Label hint={t('edit.seasonsHint')}>{t('edit.seasons')}</Label>
            {seasons.map((s) => (
              <View key={s.n} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T v="label" style={{ flex: 1 }}>
                  {t('title.season', { n: s.n })}
                </T>
                <IconButton icon="remove" size={16} label="-" onPress={() => setEps(s.n, -1)} />
                <T v="money" style={{ minWidth: 34, textAlign: 'center' }}>
                  {s.episodes}
                </T>
                <IconButton icon="add" size={16} label="+" onPress={() => setEps(s.n, 1)} />
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                title={t('edit.addSeason')}
                icon="add"
                kind="soft"
                style={{ flex: 1, height: 44 }}
                onPress={() => setSeasons([...seasons, { n: (seasons[seasons.length - 1]?.n ?? 0) + 1, episodes: seasons[seasons.length - 1]?.episodes ?? 10 }])}
              />
              {seasons.length > 1 && <Button title={t('edit.removeSeason')} kind="ghost" style={{ height: 44 }} onPress={() => setSeasons(seasons.slice(0, -1))} />}
            </View>
          </Card>
        )}

        <Card style={{ gap: 16 }}>
          <View>
            <Label>{t('edit.genres')}</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {GENRES.filter((g) => kind === 'tv' || (g !== 'kids' && g !== 'reality')).map((g) => (
                <Chip key={g} label={t.x(`genre.${g}`)} active={genres.includes(g)} onPress={() => toggleGenre(g)} />
              ))}
            </View>
          </View>
          <View>
            <Label hint={t('edit.platformHint')}>{t('edit.platform')}</Label>
            <ChoiceRow value={PLATFORMS.includes(platform) ? platform : ''} onChange={(v) => setPlatform(v === platform ? '' : v)} choices={PLATFORMS.map((x) => ({ v: x, l: x }))} />
            <Input value={platform} onChangeText={setPlatform} placeholder={t('edit.platformPh')} style={{ marginTop: 8 }} />
          </View>
          {kind === 'movie' && (
            <View>
              <Label hint={t('edit.releaseHint')}>{t('edit.release')}</Label>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  title={release ? safeDate(release, { day: 'numeric', month: 'long', year: 'numeric' }) : t('edit.pickDate')}
                  icon="calendar-outline"
                  kind="soft"
                  style={{ flex: 1, height: 44 }}
                  onPress={async () => {
                    const d = await pickDate(release);
                    if (d) setRelease(d);
                  }}
                />
                {release && <IconButton icon="close" label={t('common.clear')} onPress={() => setRelease(null)} />}
              </View>
            </View>
          )}
          <View>
            <Label>{t('edit.notes')}</Label>
            <Input value={notes} onChangeText={setNotes} placeholder={t('edit.notesPh')} multiline style={{ minHeight: 80, textAlignVertical: 'top' }} />
          </View>
        </Card>

        <Button title={t('common.save')} icon="checkmark" onPress={save} />
        {existing && (
          <Button
            title={t('edit.delete')}
            icon="trash-outline"
            kind="danger"
            onPress={() =>
              confirm(t('edit.deleteTitle'), existing.title, t('common.delete'), () => {
                useApp.getState().removeTitle(existing.id);
                router.dismissTo('/library');
              })
            }
          />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
          <Ionicons name="lock-closed-outline" size={12} color={c.textFaint} />
          <T v="caption" faint>
            {t('edit.local')}
          </T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
