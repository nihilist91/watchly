import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { t } from '@/i18n/core';
import { ACTION_SNOOZE, ACTION_WATCHED, CAT_SESSION, planNotifications } from './notifPlan';
import type { Saga, Session, Settings, Title } from './types';

const CHANNEL_ID = 'watch';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export { ACTION_SNOOZE, ACTION_WATCHED, CAT_SESSION };

async function ensureCategories() {
  await Notifications.setNotificationCategoryAsync(CAT_SESSION, [
    { identifier: ACTION_WATCHED, buttonTitle: '✓ ' + t('notif.actionWatched'), options: { opensAppToForeground: true } },
    { identifier: ACTION_SNOOZE, buttonTitle: '⏰ ' + t('notif.actionSnooze'), options: { opensAppToForeground: true } },
  ]);
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: t('notif.channel'),
    description: t('notif.channelDesc'),
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 180, 120, 180],
    lightColor: '#FF5A5F',
  });
}

export async function hasNotificationPermission() {
  const { granted } = await Notifications.getPermissionsAsync();
  return granted;
}

/** Asks only if the user hasn't answered yet; returns whether we may notify. */
export async function requestNotificationPermission(): Promise<boolean> {
  await ensureChannel(); // Android 13+ needs a channel before the prompt appears
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const res = await Notifications.requestPermissionsAsync();
  return res.granted;
}

let queue: Promise<void> = Promise.resolve();

/** Rebuilds the whole schedule from current data. Serialised so overlapping calls can't interleave. */
export function syncNotifications(titles: Title[], sessions: Session[], sagas: Saga[], settings: Settings) {
  queue = queue
    .then(async () => {
      await Notifications.cancelAllScheduledNotificationsAsync();
      if (!settings.notifications || !(await hasNotificationPermission())) return;
      await ensureChannel();
      await ensureCategories().catch(() => {});
      for (const n of planNotifications(titles, sessions, sagas, settings)) {
        await Notifications.scheduleNotificationAsync({
          content: { title: n.title, body: n.body, data: { url: n.url, sessionId: n.sessionId ?? null }, categoryIdentifier: n.category },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL_ID },
        });
      }
    })
    .catch(() => {});
  return queue;
}

export { Notifications };
