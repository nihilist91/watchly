// Pure-logic tests (no React Native). Run: npm test
import assert from 'node:assert';
import { BUILTIN_SAGAS } from '../src/data/sagas';
import { csvToItems, parseCsv } from '../src/lib/csv';
import { advance, epLabel, isWaiting, nextEpisode, parseEpLabel, tapEpisode, tapSeason, totalEpisodes, upcomingEpisodes, watchedEpisodes } from '../src/lib/episodes';
import { planNotifications } from '../src/lib/notifPlan';
import { candidates, pickTonight, weightedPick } from '../src/lib/pick';
import { autoPlan } from '../src/lib/planner';
import { bucketOf, matchesPart, norm, sagaProgress, suggestSagas } from '../src/lib/sagaLogic';
import { computeStats } from '../src/lib/stats';
import { addDays, atTime, DAY, parseDay, runtimeLabel, startOfDay } from '../src/lib/time';
import { DEFAULT_SETTINGS, type Session, type Title } from '../src/lib/types';
import { upNext } from '../src/lib/upNext';

let n = 0;
const ok = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('✓', name);
};

const now = new Date(2026, 11, 2, 15, 0, 0).getTime(); // Wed 2 Dec 2026, 15:00
let idc = 0;
const T = (p: Partial<Title> & Pick<Title, 'title'>): Title => ({
  id: p.id ?? `t${++idc}`,
  kind: 'movie',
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
  addedAt: now - 10 * DAY,
  updatedAt: now - DAY,
  ...p,
});

ok('time helpers', () => {
  assert.equal(runtimeLabel(112), '1h 52m');
  assert.equal(runtimeLabel(45), '45m');
  assert.equal(runtimeLabel(120), '2h');
  assert.equal(runtimeLabel(null), '');
  assert.equal(new Date(parseDay('2025-12-19')!).getDate(), 19);
  assert.equal(parseDay('nope'), null);
});

const show = T({ title: 'Show', kind: 'tv', seasons: [{ n: 1, episodes: 3 }, { n: 2, episodes: 2 }], runtime: 40 });

ok('episodes: next / tap / advance', () => {
  assert.deepEqual(nextEpisode(show), { s: 1, e: 1 });
  assert.equal(totalEpisodes(show), 5);
  const p1 = tapEpisode(show, { s: 2, e: 1 }); // jumps: everything before counts as watched
  assert.deepEqual(p1, { 1: 3, 2: 1 });
  assert.equal(watchedEpisodes({ ...show, progress: p1 }), 4);
  const p2 = tapEpisode({ ...show, progress: p1 }, { s: 1, e: 2 }); // un-tick → everything after too
  assert.deepEqual(p2, { 1: 1, 2: 0 });
  assert.deepEqual(advance({ ...show, progress: { 1: 3 } }, 2), { 1: 3, 2: 2 });
  assert.equal(nextEpisode({ ...show, progress: { 1: 3, 2: 2 } }), null);
  assert.deepEqual(tapSeason(show, 2), { 1: 3, 2: 2 });
  assert.deepEqual(tapSeason({ ...show, progress: { 1: 3, 2: 2 } }, 1), { 1: 0, 2: 0 });
  assert.deepEqual(upcomingEpisodes({ ...show, progress: { 1: 2 } }, 3).map(epLabel), ['S1E3', 'S2E1', 'S2E2']);
  assert.deepEqual(parseEpLabel('S10E4'), { s: 10, e: 4 });
  assert.equal(isWaiting({ ...show, progress: { 1: 3, 2: 2 }, tvStatus: 'Returning Series' }), true);
  assert.equal(isWaiting({ ...show, progress: { 1: 3, 2: 2 }, tvStatus: 'Ended' }), false);
});

ok('sagas: data is sane', () => {
  const ids = new Set<string>();
  for (const s of BUILTIN_SAGAS) {
    assert.ok(!ids.has(s.id), `duplicate ${s.id}`);
    ids.add(s.id);
    assert.ok(s.parts.length >= 2, `${s.id} has <2 parts`);
    for (const p of s.parts) assert.ok(p.year > 1900 && p.year < 2027, `${s.id}: ${p.title} ${p.year}`);
  }
  const by = (b: string) => BUILTIN_SAGAS.filter((s) => bucketOf(s.parts.length) === b).length;
  console.log(`   ${BUILTIN_SAGAS.length} sagas: ${by('2')} two-parters, ${by('3')} trilogies, ${by('4+')} longer`);
  assert.ok(by('2') >= 15 && by('3') >= 25);
});

ok('sagas: matching & progress', () => {
  assert.equal(norm('The Lord of the Rings: The Two Towers'), norm('lord of rings two towers'));
  const mi = BUILTIN_SAGAS.find((s) => s.id === 'b:mission-impossible')!;
  const gp = T({ title: 'Mission: Impossible - Ghost Protocol', year: 2011, status: 'watched', watchedAt: now - 3 * DAY });
  assert.ok(matchesPart(gp, mi.parts[3]));
  assert.ok(!matchesPart(gp, mi.parts[4]));
  const dune = BUILTIN_SAGAS.find((s) => s.id === 'b:dune')!;
  const d1 = T({ title: 'Dune: Part One', year: 2021, status: 'watched', watchedAt: now - DAY, genres: ['scifi'], rating: 5 });
  const d2 = T({ title: 'Dune: Part Two', year: 2024 });
  const p = sagaProgress(dune, [d1, d2]);
  assert.equal(p.watched, 1);
  assert.equal(p.next?.title?.id, d2.id);
  // "Dune" (1984) must not match Dune: Part One
  assert.ok(!matchesPart(T({ title: 'Dune', year: 1984 }), dune.parts[0]));
  const sugg = suggestSagas(BUILTIN_SAGAS, [d1, d2], 5);
  assert.equal(sugg[0].saga.id, 'b:dune'); // started saga first
  assert.equal(sugg[0].reason, 'continue');
  assert.ok(sugg.slice(1).some((x) => x.saga.genres.includes('scifi')));
});

ok('pick for tonight', () => {
  const a = T({ title: 'Long', runtime: 180, genres: ['drama'] });
  const b = T({ title: 'Short', runtime: 90, genres: ['comedy'], priority: 2 });
  const w = T({ title: 'Seen', status: 'watched' });
  const s = T({ title: 'Series', kind: 'tv', status: 'watching', seasons: [{ n: 1, episodes: 8 }], progress: { 1: 2 }, runtime: 30 });
  const all = [a, b, w, s];
  assert.deepEqual(candidates(all, { kind: 'any', maxMinutes: 120, genres: [] }).map((x) => x.title), ['Short', 'Series']);
  assert.deepEqual(candidates(all, { kind: 'movie', maxMinutes: null, genres: ['drama'] }).map((x) => x.title), ['Long']);
  assert.equal(pickTonight(all, { kind: 'movie', maxMinutes: 100, genres: [] }, () => 0.5)?.title, 'Short');
  assert.equal(weightedPick([1, 2, 3], (x) => (x === 3 ? 1 : 0), () => 0.99), 3);
});

ok('auto-plan', () => {
  const s = T({ id: 'series', title: 'Series', kind: 'tv', status: 'watching', seasons: [{ n: 1, episodes: 4 }], progress: { 1: 1 }, runtime: 30 });
  const f1 = T({ id: 'f1', title: 'F1', priority: 2, runtime: 100 });
  const f2 = T({ id: 'f2', title: 'F2', runtime: 100 });
  const dune = BUILTIN_SAGAS.find((x) => x.id === 'b:dune')!;
  const d1 = T({ id: 'd1', title: 'Dune: Part One', year: 2021, status: 'watched', watchedAt: now - DAY });
  const d2 = T({ id: 'd2', title: 'Dune: Part Two', year: 2024 });
  const existing: Session[] = [{ id: 'x', titleId: 'f2', at: atTime(addDays(now, 1), 21), episode: null, count: 1, remindBefore: 0, done: false, note: null, createdAt: now }];
  const drafts = autoPlan([s, f1, f2, d1, d2], [dune], existing, { from: now, span: 7, weekdays: [0, 1, 2, 3, 4, 5, 6], hour: 21, minute: 0, episodesPerNight: 2, remindBefore: 30, includeWatchlist: true }, now);
  // tonight: series S1E2+E3; tomorrow is busy; then saga part 2 (before the rest of the watchlist), then series S1E4, then F1
  assert.equal(drafts[0].titleId, 'series');
  assert.equal(drafts[0].episode, 'S1E2');
  assert.equal(drafts[0].count, 2);
  assert.equal(startOfDay(drafts[0].at), startOfDay(now));
  assert.ok(!drafts.some((d) => startOfDay(d.at) === startOfDay(addDays(now, 1))));
  assert.equal(drafts[1].titleId, 'd2');
  assert.equal(drafts[2].episode, 'S1E4');
  assert.equal(drafts[2].count, 1);
  assert.equal(drafts[3].titleId, 'f1');
  assert.ok(!drafts.some((d) => d.titleId === 'f2')); // already planned
  console.log('   ', drafts.map((d) => `${new Date(d.at).getDate()}:${d.titleId}${d.episode ? ' ' + d.episode : ''}`).join(', '));
});

ok('up next & notifications', () => {
  const s = T({ id: 's', title: 'Series', kind: 'tv', status: 'watching', seasons: [{ n: 1, episodes: 4 }], progress: { 1: 1 }, runtime: 30, nextAir: { at: addDays(now, 3), s: 2, e: 1 } });
  const f = T({ id: 'f', title: 'Film', runtime: 110, releaseDate: addDays(now, 10) });
  const sess: Session = { id: 'ss', titleId: 'f', at: atTime(now, 21), episode: null, count: 1, remindBefore: 30, done: false, note: null, createdAt: now };
  const u = upNext([s, f], [sess], [], now);
  assert.equal(u[0].kind, 'session');
  assert.equal(u[1].what, 'S1E2');
  const plan = planNotifications([s, f], [sess], [], { ...DEFAULT_SETTINGS, notifyHour: 18 }, now);
  const at = (h: number, m = 0, d = 0) => atTime(addDays(now, d), h, m);
  assert.ok(plan.some((p) => p.at === at(20, 30) && p.sessionId === 'ss')); // 30 min before
  assert.ok(plan.some((p) => p.at === at(18, 0, 1) && p.sessionId === 'ss')); // "did you watch it?" next day
  assert.ok(plan.some((p) => p.at === at(18, 0, 3) && p.url === '/title/s')); // new episode
  assert.ok(plan.some((p) => p.at === at(18, 0, 10) && p.url === '/title/f')); // release day
  assert.ok(plan.some((p) => new Date(p.at).getDay() === 5 && p.title.includes('Weekend'))); // Friday pick
  assert.ok(plan.every((p, i) => i === 0 || plan[i - 1].at <= p.at));
});

ok('stats', () => {
  const s = computeStats(
    [
      T({ title: 'A', status: 'watched', runtime: 100, watchedAt: now, rating: 4, genres: ['drama'], rewatches: 1 }),
      T({ title: 'B', kind: 'tv', status: 'watching', seasons: [{ n: 1, episodes: 10 }], progress: { 1: 4 }, runtime: 30, genres: ['drama', 'crime'] }),
      T({ title: 'C', runtime: 90 }),
    ],
    now,
  );
  assert.equal(s.films, 1);
  assert.equal(s.episodes, 4);
  assert.equal(s.minutes, 200 + 120);
  assert.equal(s.genres[0].genre, 'drama');
  assert.equal(s.backlog, 2);
  assert.equal(s.backlogMinutes, 90 + 180);
  assert.equal(s.months.length, 12);
});

ok('csv import', () => {
  const lb = csvToItems(parseCsv('Date,Name,Year,Letterboxd URI,Rating\n2024-03-01,"Dune: Part Two",2024,https://boxd.it/x,4.5\n2024-03-02,Oppenheimer,2023,https://boxd.it/y,\n'), false);
  assert.equal(lb.length, 2);
  assert.equal(lb[0].title, 'Dune: Part Two');
  assert.equal(lb[0].rating, 4.5);
  assert.equal(lb[1].watched, false);
  const imdb = csvToItems(parseCsv('Const,Your Rating,Date Rated,Title,Title Type,Year\ntt1,8,2023-01-05,Dark,TV Series,2017\n'), false);
  assert.equal(imdb[0].kind, 'tv');
  assert.equal(imdb[0].rating, 4);
  assert.equal(imdb[0].watched, true);
  const plain = csvToItems(parseCsv('Inception;2010\nHeat;1995'), true);
  assert.deepEqual(plain.map((x) => [x.title, x.year, x.watched]), [['Inception', 2010, true], ['Heat', 1995, true]]);
});

console.log(`\nALL ${n} TEST GROUPS PASSED`);
