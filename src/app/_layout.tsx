import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Sync } from '@/components/Sync';
import { useT } from '@/i18n/useT';
import { refreshAiring } from '@/lib/enrich';
import { useApp } from '@/store/useApp';
import { useTheme } from '@/theme';

// Open + migrate SQLite synchronously before the first frame.
useApp.getState().init();

export default function RootLayout() {
  const c = useTheme();
  const t = useT();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);

  useEffect(() => {
    const timer = setTimeout(() => refreshAiring().catch(() => {}), 2500);
    return () => clearTimeout(timer);
  }, []);

  const base = c.dark ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: c.bg, card: c.bg, text: c.text, border: c.border, primary: c.primary } };
  const modal = { presentation: 'modal', animation: 'slide_from_bottom' } as const;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <ThemeProvider value={navTheme}>
          <StatusBar style={c.dark ? 'light' : 'dark'} />
          <Sync />
          <Stack
            screenOptions={{
              headerShadowVisible: false,
              headerStyle: { backgroundColor: c.bg },
              headerTintColor: c.text,
              headerTitleStyle: { fontWeight: '700' },
              contentStyle: { backgroundColor: c.bg },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="title/[id]" options={{ title: '', headerTransparent: true, headerTintColor: '#fff' }} />
            <Stack.Screen name="saga/[id]" options={{ title: '' }} />
            <Stack.Screen name="add" options={{ ...modal, title: t('add.title') }} />
            <Stack.Screen name="edit" options={{ ...modal, title: t('edit.title') }} />
            <Stack.Screen name="schedule" options={{ ...modal, title: t('schedule.title') }} />
            <Stack.Screen name="autoplan" options={{ ...modal, title: t('autoplan.title') }} />
            <Stack.Screen name="spin" options={{ ...modal, title: t('spin.title') }} />
            <Stack.Screen name="stats" options={{ title: t('stats.title') }} />
          </Stack>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
