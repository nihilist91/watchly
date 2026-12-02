# Watchly 🎬

Offline Android app to keep track of the **films and series** you want to watch or already watched — with reminders, an evening planner and **sagas** (films in 2, 3 or more parts) to watch in order.

Same stack and pipeline as Ledgerly and Morphly: Expo SDK 58 · Expo Router · SQLite · zustand · AR/FR/EN · GitHub Actions → signed APK → GitHub Release + email + Telegram.

## Features

- **Tonight** — “What should I watch?” spinner (by time available, mood, film/series), *Up next* (planned sessions, next episode of each series, next part of started sagas), “Did you watch these?” for missed sessions, coming soon (new episodes, release days), your watchlist.
- **Library** — To watch / Watching / Watched / Dropped, films & series, search, sort (recent, priority, rating, A–Z, year), grid or list, long-press to move, share your list as text.
- **Series tracking** — seasons & episodes, tap an episode to tick it (and the ones before), long-press a season, “Watched S2E5” button, time left, caught-up / waiting for new episodes.
- **Sagas** — 91 built-in sagas that work offline (26 two-parters, 37 trilogies, 28 longer: Dune, Kill Bill, LOTR, Godfather, Harry Potter, Fast & Furious, El Feel El Azraq, Welad Rizk…), filters 2 parts / trilogies / 4+ / in progress / completed / genre, *Picked for you* (started sagas first, then your genres, short sagas favoured), add all missing parts in order, plan a marathon. With TMDB: any franchise (collections) and auto-linking when you add a film.
- **Plan** — sessions with reminders (at start / 15 / 30 / 60 min before), episodes per session, repeat daily/weekly for series, 3-week day strip, **“Plan my week for me”** (fills free evenings: series in progress → next saga part → watchlist by priority).
- **Reminders** — before a session (with ✓ Watched and +30 min buttons), “did you watch it?” the next day if not marked, new episode days, film release days, saga nudge (“Part 2 is waiting”), Friday weekend pick.
- **Stats** — films, episodes, hours, average rating, last 12 months, your genres, favourites, how long your watchlist would take.
- **Home-screen widget** — Up next (3 rows) + quick Add.
- **Data** — JSON backup/restore, CSV import (Letterboxd, IMDb, or a plain `Title,Year` list).
- **Optional TMDB** — search with posters, trending, seasons/episodes, next-episode dates, where to watch (your country), recommendations. Without a key everything works offline with manual entry.

## TMDB key (optional, free)

1. Create an account on themoviedb.org → Settings → API → request a free key.
2. Either paste it in the app (Settings → Online info), **or** add it as the GitHub secret `TMDB_KEY` so every APK has it built in.

## Build the APK (GitHub Actions)

One-time, on your PC in this folder:

```bash
npm install
npx eas-cli@latest init                      # links the Expo project (adds extra.eas.projectId to app.json)
npx eas-cli@latest credentials -p android    # creates the release keystore on Expo
```

Repo secrets (same as Ledgerly/Morphly): `EXPO_TOKEN`, optional `TMDB_KEY`, `MAIL_USERNAME` / `MAIL_PASSWORD` / `MAIL_TO`, `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID`.

Every push to `main`/`master` type-checks, lints, runs the tests, builds the APK, publishes a GitHub Release and sends it to you by email and Telegram.

## Develop

```bash
npm install
npx tsc --noEmit && npx expo lint && npm test
npx expo run:android      # dev build on a phone / emulator
```

## Privacy

No account, no ads, no tracking. Everything is stored in SQLite on the phone. Only the titles you search are sent to TMDB.

This product uses the TMDB API but is not endorsed or certified by TMDB.
