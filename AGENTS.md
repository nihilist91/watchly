This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

```bash
npx expo install <package>  # ALWAYS use instead of npm add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npm test                    # pure-logic tests (scripts/logic-test.ts)
npx expo-doctor             # diagnose dependency and config issues
```

Run lint, typecheck and tests before declaring any task done.

## Layout

- `src/app/` — Expo Router screens only (`(tabs)/` = Tonight, Library, Sagas, Plan, Settings).
- `src/lib/` — logic. Pure, testable modules: `episodes`, `sagaLogic`, `planner`, `pick`, `stats`, `notifPlan`, `upNext`, `csv`, `time`. React-Native-bound: `notifications`, `enrich` (TMDB ↔ store), `backup`, `tmdb`.
- `src/data/sagas.ts` — built-in offline sagas (2-parters, trilogies, longer franchises), parts in watch order.
- `src/db/database.ts` — SQLite (titles stored as JSON in `data`, sessions, saved TMDB collections). Add migrations by appending to `MIGRATIONS`.
- `src/store/useApp.ts` — zustand store; every mutation writes to SQLite first.
- `src/i18n/` — `en.ts` is the source of truth (`TKey`); `fr.ts` and `ar.ts` must have every key (Arabic = RTL).
- `src/widget/` — Android home-screen widget ("Up next"), rendered headless from the DB.

## Rules

- `ios/` and `android/` are generated (Continuous Native Generation). Never edit them; configure in `app.json`.
- Keep the app fully usable offline; TMDB is optional (`settings.tmdbKey` or `EXPO_PUBLIC_TMDB_KEY` baked at build time).
- Render must stay pure: use `useNow()` instead of `Date.now()` in components.
