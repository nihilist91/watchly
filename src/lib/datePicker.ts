import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform } from 'react-native';

/** Opens the native Android date picker on Android and resolves with the chosen timestamp (or null). */
export function pickDate(initial: number | null, opts: { minimumDate?: Date; maximumDate?: Date } = {}): Promise<number | null> {
  return new Promise((resolve) => {
    if (Platform.OS !== 'android') {
      // This build targets Android; other platforms simply keep the preset dates.
      resolve(null);
      return;
    }
    let done = false;
    DateTimePickerAndroid.open({
      value: new Date(initial ?? Date.now()),
      mode: 'date',
      minimumDate: opts.minimumDate,
      maximumDate: opts.maximumDate,
      onValueChange: (_e, date) => {
        if (done) return;
        done = true;
        const d = new Date(date);
        d.setHours(12, 0, 0, 0);
        resolve(d.getTime());
      },
      onDismiss: () => {
        if (done) return;
        done = true;
        resolve(null);
      },
    });
  });
}

/** Opens the native time picker; resolves with the same day at the chosen hour/minute (or null). */
export function pickTime(initial: number): Promise<number | null> {
  return new Promise((resolve) => {
    if (Platform.OS !== 'android') {
      resolve(null);
      return;
    }
    let done = false;
    DateTimePickerAndroid.open({
      value: new Date(initial),
      mode: 'time',
      is24Hour: true,
      onValueChange: (_e, date) => {
        if (done) return;
        done = true;
        const d = new Date(initial);
        d.setHours(date.getHours(), date.getMinutes(), 0, 0);
        resolve(d.getTime());
      },
      onDismiss: () => {
        if (done) return;
        done = true;
        resolve(null);
      },
    });
  });
}
