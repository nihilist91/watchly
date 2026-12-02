import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as db from '@/db/database';
import { t } from '@/i18n/core';
import { useApp } from '@/store/useApp';
import { csvToItems, parseCsv } from './csv';
import { norm } from './sagaLogic';
import type { Title } from './types';

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

async function writeAndShare(name: string, content: string, mimeType: string) {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.writeSync(content);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: t('backup.dialog') });
  return file.uri;
}

export const exportJson = () => writeAndShare(`watchly-backup-${stamp()}.json`, JSON.stringify(db.exportAll(), null, 2), 'application/json');

async function pickText(types: string[]): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  return new File(res.assets[0].uri).text();
}

/** Returns the parsed backup, or null if the user cancelled. Throws on an invalid file. */
export async function pickBackup(): Promise<db.BackupFile | null> {
  const text = await pickText(['application/json', 'text/plain', '*/*']);
  if (text === null) return null;
  let parsed: db.BackupFile;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(t('backup.invalid'));
  }
  if (parsed?.app !== 'watchly') throw new Error(t('backup.notWatchly'));
  return parsed;
}

export function restore(b: db.BackupFile) {
  db.importAll(b);
  useApp.getState().reload();
}

/** Imports a CSV picked by the user. Skips titles already in the library. Returns how many were added, or null if cancelled. */
export async function importCsv(asWatched: boolean): Promise<number | null> {
  const text = await pickText(['text/csv', 'text/comma-separated-values', 'text/plain', '*/*']);
  if (text === null) return null;
  const items = csvToItems(parseCsv(text), asWatched);
  const app = useApp.getState();
  const have = new Set(app.titles.map((x) => `${x.kind}|${norm(x.title)}|${x.year ?? ''}`));
  let n = 0;
  for (const it of items) {
    const k = `${it.kind}|${norm(it.title)}|${it.year ?? ''}`;
    if (have.has(k)) continue;
    have.add(k);
    const status: Title['status'] = it.watched ? 'watched' : 'want';
    app.addTitle({ kind: it.kind, title: it.title, year: it.year, rating: it.rating, status, watchedAt: it.watched ? (it.watchedAt ?? Date.now()) : null });
    n++;
  }
  return n;
}

/** Plain-text list to share with friends. */
export function shareText(titles: Title[], heading: string) {
  const lines = titles.map((x) => `• ${x.title}${x.year ? ` (${x.year})` : ''}${x.rating ? ` ${'★'.repeat(Math.floor(x.rating))}${x.rating % 1 ? '½' : ''}` : ''}`);
  return `${heading}\n\n${lines.join('\n')}\n\n— Watchly`;
}
