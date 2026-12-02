import { randomUUID } from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import type { Saga, Session, Settings, Title } from '@/lib/types';
import { DEFAULT_SETTINGS } from '@/lib/types';

export const db = SQLite.openDatabaseSync('watchly.db');

const MIGRATIONS: string[] = [
  // v1
  `
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS titles (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    tmdb_id INTEGER,
    status TEXT NOT NULL,
    data TEXT NOT NULL,
    added_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_titles_tmdb ON titles(kind, tmdb_id) WHERE tmdb_id IS NOT NULL;
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY NOT NULL,
    title_id TEXT NOT NULL,
    at INTEGER NOT NULL,
    episode TEXT,
    count INTEGER NOT NULL DEFAULT 1,
    remind_before INTEGER NOT NULL DEFAULT 0,
    done INTEGER NOT NULL DEFAULT 0,
    note TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_at ON sessions(at);
  CREATE TABLE IF NOT EXISTS sagas (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, saved_at INTEGER NOT NULL);
  `,
];

export function migrate() {
  db.execSync('PRAGMA journal_mode = WAL;');
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  let v = row?.user_version ?? 0;
  while (v < MIGRATIONS.length) {
    db.withTransactionSync(() => {
      db.execSync(MIGRATIONS[v]);
      db.execSync(`PRAGMA user_version = ${v + 1}`);
    });
    v++;
  }
}

export const newId = () => randomUUID();

const parse = <T,>(s: string | null | undefined, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
};

// ---------- settings ----------
export function loadSettings(): Settings {
  const rows = db.getAllSync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const s: Settings = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in s) (s as unknown as Record<string, unknown>)[r.key] = parse(r.value, null);
  return s;
}
export function saveSetting(key: keyof Settings, value: unknown) {
  db.runSync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, JSON.stringify(value));
}

// ---------- titles ----------
/** Fills fields added in later versions so old rows always have the full shape. */
export function normalizeTitle(t: Partial<Title> & Pick<Title, 'id' | 'kind' | 'title'>): Title {
  const now = Date.now();
  return {
    tmdbId: null,
    originalTitle: null,
    year: null,
    poster: null,
    backdrop: null,
    overview: null,
    genres: [],
    runtime: null,
    status: 'want',
    rating: null,
    notes: null,
    priority: 0,
    platform: null,
    watchedAt: null,
    rewatches: 0,
    sagaId: null,
    sagaOrder: null,
    seasons: [],
    progress: {},
    nextAir: null,
    tvStatus: null,
    releaseDate: null,
    addedAt: now,
    updatedAt: now,
    ...t,
  };
}

type TRow = { id: string; kind: string; data: string };
export function listTitles(): Title[] {
  return db.getAllSync<TRow>('SELECT id, kind, data FROM titles ORDER BY updated_at DESC').map((r) => {
    const d = parse<Partial<Title>>(r.data, {});
    return normalizeTitle({ ...d, id: r.id, kind: r.kind as Title['kind'], title: d.title ?? '?' });
  });
}

export function upsertTitle(t: Title) {
  db.runSync(
    'INSERT OR REPLACE INTO titles (id, kind, tmdb_id, status, data, added_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    t.id,
    t.kind,
    t.tmdbId,
    t.status,
    JSON.stringify(t),
    t.addedAt,
    t.updatedAt,
  );
}
export const deleteTitle = (id: string) =>
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM sessions WHERE title_id = ?', id);
    db.runSync('DELETE FROM titles WHERE id = ?', id);
  });

// ---------- sessions ----------
type SRow = { id: string; title_id: string; at: number; episode: string | null; count: number; remind_before: number; done: number; note: string | null; created_at: number };
const toSession = (r: SRow): Session => ({ id: r.id, titleId: r.title_id, at: r.at, episode: r.episode, count: r.count || 1, remindBefore: r.remind_before, done: !!r.done, note: r.note, createdAt: r.created_at });
export const listSessions = () => db.getAllSync<SRow>('SELECT * FROM sessions ORDER BY at').map(toSession);
export function upsertSession(s: Session) {
  db.runSync(
    'INSERT OR REPLACE INTO sessions (id, title_id, at, episode, count, remind_before, done, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    s.id,
    s.titleId,
    s.at,
    s.episode,
    s.count,
    s.remindBefore,
    s.done ? 1 : 0,
    s.note,
    s.createdAt,
  );
}
export const deleteSession = (id: string) => db.runSync('DELETE FROM sessions WHERE id = ?', id);
export const deleteSessionsBefore = (ts: number) => db.runSync('DELETE FROM sessions WHERE done = 1 AND at < ?', ts);

// ---------- saved sagas (TMDB collections) ----------
export const listSavedSagas = (): Saga[] => db.getAllSync<{ data: string }>('SELECT data FROM sagas ORDER BY saved_at DESC').map((r) => parse<Saga>(r.data, null as unknown as Saga)).filter(Boolean);
export const saveSaga = (s: Saga) => db.runSync('INSERT OR REPLACE INTO sagas (id, data, saved_at) VALUES (?, ?, ?)', s.id, JSON.stringify(s), Date.now());
export const deleteSaga = (id: string) => db.runSync('DELETE FROM sagas WHERE id = ?', id);

// ---------- backup ----------
export interface BackupFile {
  app: 'watchly';
  version: 1;
  exportedAt: number;
  settings: Partial<Settings>;
  titles: Title[];
  sessions: Session[];
  sagas: Saga[];
}

export function exportAll(): BackupFile {
  const { tmdbKey: _secret, ...settings } = loadSettings();
  return { app: 'watchly', version: 1, exportedAt: Date.now(), settings, titles: listTitles(), sessions: listSessions(), sagas: listSavedSagas() };
}

/** Replaces everything with the backup's content (the TMDB key on this phone is kept). */
export function importAll(b: BackupFile) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM titles');
    db.runSync('DELETE FROM sessions');
    db.runSync('DELETE FROM sagas');
    for (const t of b.titles ?? []) upsertTitle(normalizeTitle(t));
    for (const s of b.sessions ?? []) upsertSession({ ...s, count: s.count || 1 });
    for (const s of b.sagas ?? []) saveSaga(s);
    for (const [k, v] of Object.entries(b.settings ?? {})) if (k !== 'tmdbKey' && k in DEFAULT_SETTINGS) saveSetting(k as keyof Settings, v);
  });
}
