import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { WatchlyWidget, type WidgetRow } from './WatchlyWidget';

export const WIDGET_NAME = 'Watchly';

/** Reads the database directly: the widget runs headless, before/without the app UI. */
export function widgetData(): { heading: string; rows: WidgetRow[]; empty: string; add: string } {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const core = require('../i18n/core') as typeof import('../i18n/core');
  try {
    const db = require('../db/database') as typeof import('../db/database');
    const { upNext } = require('../lib/upNext') as typeof import('../lib/upNext');
    const { BUILTIN_SAGAS } = require('../data/sagas') as typeof import('../data/sagas');
    /* eslint-enable @typescript-eslint/no-require-imports */
    db.migrate();
    core.setLang(db.loadSettings().lang);
    const titles = db.listTitles();
    const rows = upNext(titles, db.listSessions(), [...db.listSavedSagas(), ...BUILTIN_SAGAS], Date.now(), 3).map((u) => ({
      title: u.title.title,
      what: u.what,
      when: u.when,
      uri: `watchly:///title/${u.title.id}`,
    }));
    return { heading: core.t('widget.heading'), rows, empty: core.t('widget.empty'), add: core.t('common.add') };
  } catch {
    core.setLang('en');
    return { heading: core.t('widget.heading'), rows: [], empty: core.t('widget.empty'), add: core.t('common.add') };
  }
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(<WatchlyWidget {...widgetData()} />);
      break;
    default:
      break;
  }
}
