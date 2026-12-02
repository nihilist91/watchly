import { router, type Href } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { t } from '@/i18n/core';
import { haptic } from '@/lib/haptics';
import { ACTION_SNOOZE, ACTION_WATCHED, Notifications, syncNotifications } from '@/lib/notifications';
import { MIN } from '@/lib/time';
import { allSagas, useApp } from '@/store/useApp';
import { WatchlyWidget } from '@/widget/WatchlyWidget';
import { WIDGET_NAME, widgetData } from '@/widget/taskHandler';
import { toast } from './kit';

/** Keeps scheduled notifications and the home-screen widget in step with the data; handles notification taps. */
export function Sync() {
  const titles = useApp((s) => s.titles);
  const sessions = useApp((s) => s.sessions);
  const saved = useApp((s) => s.savedSagas);
  const settings = useApp((s) => s.settings);
  const sagas = useMemo(() => allSagas(saved), [saved]);

  useEffect(() => {
    const timer = setTimeout(() => {
      syncNotifications(titles, sessions, sagas, settings);
      if (Platform.OS === 'android') {
        requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => <WatchlyWidget {...widgetData()} /> }).catch(() => {});
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [titles, sessions, sagas, settings]);

  useEffect(() => {
    const handle = (resp: Notifications.NotificationResponse | null) => {
      if (!resp) return;
      Notifications.clearLastNotificationResponse();
      const data = resp.notification.request.content.data ?? {};
      const sessionId = typeof data.sessionId === 'string' ? data.sessionId : null;
      const url = typeof data.url === 'string' ? data.url : null;
      setTimeout(() => {
        const app = useApp.getState();
        if (sessionId && resp.actionIdentifier === ACTION_WATCHED) {
          app.completeSession(sessionId);
          haptic.success();
          toast(t('notif.markedWatched'));
          Notifications.dismissNotificationAsync(resp.notification.request.identifier).catch(() => {});
          return;
        }
        if (sessionId && resp.actionIdentifier === ACTION_SNOOZE) {
          const s = app.sessions.find((x) => x.id === sessionId);
          if (s) app.updateSession(s.id, { at: Math.max(Date.now(), s.at) + 30 * MIN, remindBefore: 0 });
          toast(t('notif.snoozed'));
          Notifications.dismissNotificationAsync(resp.notification.request.identifier).catch(() => {});
          return;
        }
        if (url) router.push(url as Href);
      }, 80);
    };
    handle(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, []);

  return null;
}
