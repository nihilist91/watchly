import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChoiceRow, Input, Label, Notice, toast, ToggleRow } from '@/components/kit';
import { Button, Card, T } from '@/components/ui';
import { applyDirection, type Lang } from '@/i18n/core';
import { useT } from '@/i18n/useT';
import { exportJson, importCsv, pickBackup, restore } from '@/lib/backup';
import { refreshAiring } from '@/lib/enrich';
import { requestNotificationPermission } from '@/lib/notifications';
import * as tmdb from '@/lib/tmdb';
import type { ThemeMode } from '@/lib/types';
import { useApp } from '@/store/useApp';
import { useTheme } from '@/theme';

const LANGS: { v: Lang; l: string }[] = [
  { v: 'en', l: 'English' },
  { v: 'fr', l: 'Français' },
  { v: 'ar', l: 'العربية' },
];
const REGIONS = ['MA', 'FR', 'BE', 'ES', 'DE', 'GB', 'US', 'CA', 'AE', 'SA', 'EG', 'DZ', 'TN'];

export default function SettingsScreen() {
  const c = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const settings = useApp((s) => s.settings);
  const set = useApp((s) => s.setSetting);
  const [key, setKey] = useState(settings.tmdbKey);
  const [testing, setTesting] = useState(false);
  const builtin = !!tmdb.builtinKey();

  const setLang = (l: Lang) => {
    set('lang', l);
    if (applyDirection(l)) Alert.alert(t('settings.restartTitle'), t('settings.restartBody'));
  };

  const saveKey = async () => {
    const k = key.trim();
    if (!k) {
      set('tmdbKey', '');
      toast(t('settings.keyCleared'));
      return;
    }
    setTesting(true);
    try {
      await tmdb.testKey(k);
      set('tmdbKey', k);
      toast(t('settings.keyOk'));
      refreshAiring(true).catch(() => {});
    } catch (e) {
      Alert.alert(t('settings.keyBad'), e instanceof tmdb.TmdbError && e.code === 'network' ? t('err.network') : t('settings.keyBadBody'));
    } finally {
      setTesting(false);
    }
  };

  const toggleNotifs = async (v: boolean) => {
    if (v && !(await requestNotificationPermission())) {
      Alert.alert(t('settings.notifDenied'), t('settings.notifDeniedBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('settings.openSettings'), onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    set('notifications', v);
  };

  const doRestore = async () => {
    try {
      const b = await pickBackup();
      if (!b) return;
      Alert.alert(t('backup.restoreTitle'), t('backup.restoreBody', { n: b.titles?.length ?? 0 }), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('backup.restore'),
          style: 'destructive',
          onPress: () => {
            restore(b);
            toast(t('backup.restored'));
          },
        },
      ]);
    } catch (e) {
      Alert.alert(t('backup.failed'), (e as Error).message);
    }
  };

  const doCsv = () =>
    Alert.alert(t('backup.csvTitle'), t('backup.csvBody'), [
      { text: t('backup.csvWant'), onPress: () => runCsv(false) },
      { text: t('backup.csvWatched'), onPress: () => runCsv(true) },
    ], { cancelable: true });
  const runCsv = async (watched: boolean) => {
    try {
      const n = await importCsv(watched);
      if (n !== null) toast(t('backup.csvDone', { n }));
    } catch (e) {
      Alert.alert(t('backup.failed'), (e as Error).message);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 16, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
      <T v="title">{t('tabs.settings')}</T>

      <Card style={{ gap: 18 }}>
        <T v="h2">{t('settings.appearance')}</T>
        <View>
          <Label>{t('settings.language')}</Label>
          <ChoiceRow value={settings.lang} choices={LANGS} onChange={setLang} />
        </View>
        <View>
          <Label>{t('settings.theme')}</Label>
          <ChoiceRow<ThemeMode>
            value={settings.theme}
            choices={[
              { v: 'system', l: t('theme.system') },
              { v: 'dark', l: t('theme.dark') },
              { v: 'light', l: t('theme.light') },
            ]}
            onChange={(v) => set('theme', v)}
          />
        </View>
        <ToggleRow label={t('settings.haptics')} value={settings.haptics} onChange={(v) => set('haptics', v)} />
      </Card>

      <Card style={{ gap: 18 }}>
        <T v="h2">{t('settings.reminders')}</T>
        <ToggleRow label={t('settings.notifications')} hint={t('settings.notificationsHint')} value={settings.notifications} onChange={toggleNotifs} />
        <View>
          <Label hint={t('settings.notifyHourHint')}>{t('settings.notifyHour')}</Label>
          <ChoiceRow value={settings.notifyHour} choices={[9, 12, 17, 18, 19, 20].map((h) => ({ v: h, l: `${h}:00` }))} onChange={(v) => set('notifyHour', v)} />
        </View>
        <View>
          <Label>{t('settings.sessionHour')}</Label>
          <ChoiceRow value={settings.sessionHour} choices={[19, 20, 21, 22, 23].map((h) => ({ v: h, l: `${h}:00` }))} onChange={(v) => set('sessionHour', v)} />
        </View>
        <View>
          <Label>{t('settings.remindBefore')}</Label>
          <ChoiceRow value={settings.remindBefore} choices={[0, 15, 30, 60].map((m) => ({ v: m, l: m ? t('schedule.minBefore', { n: m }) : t('schedule.atTime') }))} onChange={(v) => set('remindBefore', v)} />
        </View>
        <ToggleRow label={t('settings.weekendPick')} hint={t('settings.weekendPickHint')} value={settings.weekendPick} onChange={(v) => set('weekendPick', v)} />
      </Card>

      <Card style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="cloud-outline" size={20} color={c.primary} />
          <T v="h2">{t('settings.tmdb')}</T>
        </View>
        <T muted style={{ lineHeight: 20 }}>
          {t('settings.tmdbBody')}
        </T>
        {builtin && !settings.tmdbKey && <Notice tone="success" icon="checkmark-circle" text={t('settings.tmdbBuiltin')} />}
        <Input value={key} onChangeText={setKey} placeholder={t('settings.tmdbPlaceholder')} autoCapitalize="none" autoCorrect={false} secureTextEntry={!!key && key === settings.tmdbKey} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title={testing ? '…' : t('settings.tmdbSave')} icon="key-outline" onPress={saveKey} disabled={testing} style={{ flex: 1, height: 46 }} />
          <Button title={t('settings.tmdbGet')} kind="ghost" onPress={() => Linking.openURL('https://www.themoviedb.org/settings/api')} style={{ height: 46 }} />
        </View>
        {testing && <ActivityIndicator color={c.primary} />}
        <View>
          <Label hint={t('settings.regionHint')}>{t('settings.region')}</Label>
          <ChoiceRow value={settings.region} choices={REGIONS.map((r) => ({ v: r, l: r }))} onChange={(v) => set('region', v)} />
        </View>
      </Card>

      <Card style={{ gap: 10 }}>
        <T v="h2">{t('settings.data')}</T>
        <Button title={t('backup.export')} icon="download-outline" kind="soft" onPress={() => exportJson().catch((e) => Alert.alert(t('backup.failed'), String(e)))} />
        <Button title={t('backup.import')} icon="push-outline" kind="soft" onPress={doRestore} />
        <Button title={t('backup.csv')} icon="document-text-outline" kind="soft" onPress={doCsv} />
      </Card>

      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="shield-checkmark" size={20} color={c.success} />
          <T v="h2">{t('settings.privacy')}</T>
        </View>
        <T muted style={{ lineHeight: 21 }}>
          {t('settings.privacyBody')}
        </T>
      </Card>

      <T v="caption" faint style={{ textAlign: 'center', marginTop: 6 }}>
        Watchly · {t('settings.version', { v: Constants.expoConfig?.version ?? '1.0.0' })}
      </T>
      <T v="caption" faint style={{ textAlign: 'center', fontSize: 10.5 }}>
        {t('settings.tmdbCredit')}
      </T>
    </ScrollView>
  );
}
