# Commands and tooling

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

Marketing site (`website/`, a separate Vite project, not part of the app's tsc/lint/Jest): `pnpm --dir website install`, then `pnpm --dir website dev` (localhost:5173, never `--host`), `test` (Vitest), `typecheck`, `build` (→ `website/dist/`). Deployment (Cloudflare Workers): `website/README.md`.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Release (Google Play)

Set the app's public config once as EAS environment variables (values from `.env.example`; no secrets in `eas.json`), for both `preview` and `production`:

```bash
pnpm dlx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_URL --environment preview --environment production --visibility plaintext
pnpm dlx eas-cli env:create --name EXPO_PUBLIC_SUPABASE_KEY --environment preview --environment production --visibility plaintext
pnpm dlx eas-cli env:create --name EXPO_PUBLIC_REVENUECAT_API_KEY --environment preview --environment production --visibility plaintext  # the goog_ key
pnpm dlx eas-cli env:create --name EXPO_PUBLIC_SENTRY_DSN --environment preview --environment production --visibility plaintext
pnpm dlx eas-cli env:create --name SENTRY_AUTH_TOKEN --environment preview --environment production --visibility sensitive  # Sentry org token (sntrys_), uploads source maps
```

`EXPO_PUBLIC_REVENUECAT_API_KEY` must be a public SDK key (`goog_`, `appl_`, `test_`), never a secret `sk_` key: every `EXPO_PUBLIC_*` value is baked into the JS bundle. The secret key lives only in the Supabase secret `REVENUECAT_SECRET_KEY`. RevenueCat crashes a Release build on purpose when it gets a `test_` key, so a local iOS Release build without an `appl_` key needs the variable empty (purchases then stay off).

Build (Android): `pnpm dlx eas-cli build --profile preview --platform android` (APK, internal) or `pnpm dlx eas-cli build --profile production --platform android` (AAB for Play, version auto-incremented). Install a preview APK on a USB phone with `adb install -r <file>.apk`.

Local iOS Release build on a USB iPhone (free Apple ID, app valid 7 days; `ios/` is git-ignored): set `ios.bundleIdentifier` in `app.json` locally (not committed; the final bundle id is decided at the iOS release), put `SENTRY_AUTH_TOKEN` in `.env.local` for source maps (or set `SENTRY_DISABLE_AUTO_UPLOAD=true`), then `EXPO_PUBLIC_APP_ENV=preview CI=1 npx expo run:ios --configuration Release --device <UDID> --no-bundler`. The first launch from the Mac fails until the developer profile is trusted on the phone (Settings → General → VPN & Device Management).

Sentry from the terminal: `sentry issue list umk-3i/travelo`, `sentry project list umk-3i/`; agents use the Sentry MCP (`search_issues`, `search_traces`, `find_dropped_events`).

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios` or `npx expo run:android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Project tooling

| Area | Setup |
|---|---|
| Runtime | Expo SDK 58, React Native 0.88 (Strict TypeScript API), React 19.3, New Architecture, React Compiler and typed routes enabled in `app.json` |
| Language | TypeScript 6 strict; `types: ["jest"]` (TS 6 no longer includes `@types/*` automatically); aliases `@/*` → `src/*`, `@/assets/*` → `assets/*` |
| Package manager | **pnpm 12** pinned in `package.json` → `packageManager` (`pnpm-lock.yaml`; `nodeLinker: hoisted` in `pnpm-workspace.yaml` — pnpm 12 ignores pnpm settings in `.npmrc`). Add dependencies with `npx expo install` (it detects pnpm); where it cannot reach the Expo API, `pnpm add <pkg>@<version from node_modules/expo/bundledNativeModules.json>`. |
| Lint | `pnpm lint` (`expo lint`) |
| Typecheck | `pnpm typecheck` (`tsc --noEmit`) |
| Doctor | `pnpm doctor` (`npx expo-doctor`, not a dependency) — run after every Expo / dependency bump, then `npx expo start -c` and open the app before committing |
| Metro | `metro.config.js` = Expo defaults + `resolver.blockList` for `.claude/worktrees/` (also the watcher's ignore list) |
| Tests | `pnpm test` (Jest); `pnpm test:db` (SQL tests, needs `DB_URL`) |
| Supabase | `pnpm supabase …` (CLI, devDependency); `pnpm db:types` (types from local Supabase) |
| Web preview | `.claude/launch.json` → `expo-web` (Expo web on :8081) |
| Native projects | `ios/` and `android/` are generated (Continuous Native Generation) and git-ignored |

### Metro does not start
Read the **first** error in the Metro log, not the last. `Failed to construct transformer: Error: Failed to start watch mode.` means the file watcher did not start within 4 minutes; Metro keeps serving, but every request then fails (e.g. `Cannot read properties of undefined (reading 'exists')` on assets). On Windows Metro uses the slow `fallback` watcher, so the cause is almost always too many files under the project root: start Metro with debug logs — bash / Git Bash: `DEBUG=Metro:* npx expo start -c`; PowerShell: `$env:DEBUG='Metro:*'; npx expo start -c` — and read `Crawler "node" returned N` (healthy: ~40 k). Big folders inside the project (worktrees, a nested `node_modules`) go into `resolver.blockList` in `metro.config.js`; the `.claude/worktrees/` entry is anchored to the project root, so Metro started from inside a worktree still sees its own files.

### Dependencies in use
`expo-router` (incl. `expo-router/drawer`, on `react-native-drawer-layout` + `react-native-gesture-handler` + `react-native-reanimated` / `react-native-worklets`, already installed), `expo-font`, `expo-splash-screen`, `expo-localization`, `i18next`, `react-i18next`, `@formatjs/intl-pluralrules`, `@expo-google-fonts/manrope`, `@expo-google-fonts/inter`, `expo-linear-gradient`, `expo-clipboard`, `expo-haptics`, `lucide-react-native`, `react-native-svg`, `react-native-safe-area-context`, `react-native-gifted-charts`, `react-native-purchases`, `react-native-purchases-ui`, `zod`, `@tanstack/react-query`, `@expo/ui` (date/time pickers), `expo-camera` (boarding-pass scanner), `expo-document-picker` (ticket PDF import), `expo-crypto` (UUIDs), `expo-image-picker` (cover photo and trip photos from the gallery), `expo-image` (cover preview, trip hero, side panel thumbnails, trip photos and their disk cache), `expo-status-bar` (light bar over the hero), `@supabase/supabase-js` (trips, auth), `expo-sqlite` (auth session `localStorage`, and the database for budget changes, trip copies and the chosen trip), `expo-network` (offline detection, reconnect), `react-native-url-polyfill` (Supabase on React Native), `expo-image-manipulator` (downscale and re-encode trip photos without EXIF), `expo-file-system` (read the photo bytes for upload), `expo-web-browser` (the OAuth browser session), `expo-linking` (the OAuth redirect URL), `lottie-react-native` 7.5 (the animated splash), `@sentry/react-native` 8.40.1 (error reporting, tracing and profiling; pinned exactly, newer than the SDK 58 pick, so `expo install --check` warns). Dev: `supabase` (CLI), `@types/node` (tests: `fs`, `node:sqlite`).

### Dependencies installed for planned features (not used by any code yet)

| Package | Intended use |
|---|---|
| `expo-asset` | Was used only for the example trip photos (removed in trips-supabase); no code imports it now — keep or remove is Kacper's call |

## Sign-in code e-mail

Sending from `no-reply@gettravelo.app` through Resend (dashboard steps): [`email.md`](email.md).
