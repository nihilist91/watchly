import { parseDay } from './time';
import type { Kind } from './types';

// ---------- CSV import (Letterboxd, IMDb, TV Time-like exports, or any "Title,Year" list) ----------
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',' || ch === ';' || ch === '\t') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

export interface CsvItem {
  title: string;
  year: number | null;
  kind: Kind;
  rating: number | null;
  watchedAt: number | null;
  watched: boolean;
}

/** Understands Letterboxd (Name, Year, Rating, Watched Date), IMDb (Title, Year, Your Rating, Title Type, Date Rated) and plain lists. */
export function csvToItems(rows: string[][], defaultWatched: boolean): CsvItem[] {
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  let iTitle = col('title', 'name', 'film', 'movie', 'show', 'titre', 'nom');
  const hasHeader = iTitle >= 0;
  if (!hasHeader) iTitle = 0;
  const iYear = hasHeader ? col('year', 'année', 'annee', 'release year') : 1;
  const iRating = col('rating', 'your rating', 'note');
  const iType = col('title type', 'type', 'kind');
  // Only explicit "watched" dates mean watched; a plain "Date" (e.g. Letterboxd watchlist: date added) doesn't.
  const iWatchedDate = col('watched date', 'date rated', 'date watched', 'watched');
  const iDate = iWatchedDate >= 0 ? iWatchedDate : col('date');
  const out: CsvItem[] = [];
  for (const r of rows.slice(hasHeader ? 1 : 0)) {
    const title = (r[iTitle] ?? '').trim();
    if (!title) continue;
    const year = Number((r[iYear] ?? '').trim().slice(0, 4)) || null;
    const type = iType >= 0 ? (r[iType] ?? '').toLowerCase() : '';
    const kind: Kind = /tv|series|série|mini/.test(type) ? 'tv' : 'movie';
    let rating = iRating >= 0 ? Number((r[iRating] ?? '').replace(',', '.')) || null : null;
    if (rating && rating > 5) rating = Math.round(rating) / 2; // IMDb is out of 10
    if (rating) rating = Math.min(5, Math.max(0.5, Math.round(rating * 2) / 2));
    const watchedAt = iDate >= 0 ? parseDay((r[iDate] ?? '').trim()) : null;
    const watched = defaultWatched || !!rating || (iWatchedDate >= 0 && !!watchedAt);
    out.push({ title, year, kind, rating, watchedAt: watched ? watchedAt : null, watched });
  }
  return out;
}

