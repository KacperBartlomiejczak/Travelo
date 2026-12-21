# Zadanie: Sentry — raportowanie błędów w aplikacji

Status: w trakcie (zaakceptowany przez Kacpra 2026-12-17; kroki 2f i 2g zaakceptowane 2026-12-21: „tak”)
Gałąź: `feature/sentry` (z świeżego `origin/main`, osobny worktree)

### Decyzje (Kacper, 2026-12-17: „Akceptuję z rekomendacjami”)
- D0: projekt `umk-3i/travelo` w Sentry i wpisy w EAS env: tak.
- D1: zakres to tylko błędy i crashe. Bez tracingu, replay, feedbacku, profilingu i logów.
- D2: `sendDefaultPii: false`, bez `setUser`.
- D3: Edge Functions poza zakresem (osobne zadanie).
- D4: Sentry tylko w preview i production. W dev (`__DEV__`) wyłączone.
- D5: polityka prywatności i ekran prawny dostają wpis o Sentry w tym planie (K4b).
- D6: bez raportowania postępu onboardingu do Sentry.
- D7: skill `sentry-cli` zostaje globalnie, ale nie jest deklarowany w planie ani dawany subagentom.
- D8 (2026-12-17): środowisko z `EXPO_PUBLIC_APP_ENV` ustawionego w `eas.json`, jako `env` w profilach `preview` i `production`. Brak lub błędna wartość oznacza `development`, czyli Sentry wyłączone. `eas.json` dochodzi do plików kroku 1.
- D9 (2026-12-17, po audycie CVE): `beforeBreadcrumb` usuwa query string i fragment z URL-i w breadcrumbs (`data.url`, a dla `navigation` także `data.from`/`data.to`). Powód: podpisane linki Storage z `?token=` mogłyby trafić do Sentry przez natywne breadcrumbs HTTP. Nowy krok 2b.
- D11 (2026-12-18, P8 = a, po audycie CVE): `scrubBreadcrumb` usuwa `data.arguments` z breadcrumbs `console` (logowane obiekty błędów mogą cytować dane wpisane przez użytkownika). Nowy krok 2d przed buildem testowym. Doprecyzowanie z kodu `@sentry/browser` (`_consoleBreadcrumb`): `message` = `safeJoin(args, " ")`, czyli powtarza wszystkie argumenty. Dlatego `message` zostaje tylko jako pierwszy argument, gdy jest stringiem; w przeciwnym razie zostaje usunięte.
- D12 (2026-12-18, Kacper: „zróbmy a”): test Sentry kończymy na Androidzie z testerem. `.mcp.json`: mobile-mcp uruchamiany przez `npx` (było `cmd /c`, czyli Windows); dochodzi do commita kroku 3. Kacper instaluje `adb` (`brew install android-platform-tools`) i restartuje sesję. iPhone (lokalny build Release przez Xcode) to osobne zadanie.
- D13 (2026-12-18, Kacper: „zróbmy to na iphone”, nie może podłączyć Androida): test kroku 3 na iPhonie (iPhone14,5, sparowany). Lokalny build Release przez Xcode 27.3 (`DEVELOPER_DIR`, bez `sudo xcode-select`) i darmowe Apple ID (aplikacja ważna 7 dni): `EXPO_PUBLIC_APP_ENV=preview npx expo run:ios --configuration Release --device`. `ios/` jest gitignored. Tymczasowe, poza commitem: `ios.bundleIdentifier` `com.baxton.travelo` w `app.json` (taki sam jak pakiet Androida; ostateczny bundle ID to decyzja Kacpra przy wydaniu na iOS) oraz `.env` skopiowany do worktree. Source maps tylko wtedy, gdy Kacper wpisze `SENTRY_AUTH_TOKEN` do `.env.local`; bez tokenu `SENTRY_DISABLE_AUTO_UPLOAD=true` (stack trace zminifikowany, ale zdarzenie i breadcrumbs da się sprawdzić). Tester przez mobile-mcp na fizycznym iOS wymaga WebDriverAgent, więc aplikację uruchamia Kacper ręcznie.
- D14 (2026-12-18, Kacper: „a”, po teście na iPhonie): natywne breadcrumbs HTTP z iOS trzymają query string w osobnym polu `data['http.query']` (i `http.fragment`), a nie w `url`. Zdarzenie testowe pokazało `select=…&id=eq.<tripId>`, a token podpisanego linku ukrył dopiero filtr serwera Sentry. `scrubBreadcrumb` usuwa także `http.query` i `http.fragment` (krok 2e, uzupełnienie D9). UUID użytkownika w ścieżce Storage (`avatars/<uuid>/…`) zostaje (RLS, audyt: nie jest PII sam w sobie).
- D15 (2026-12-21, Kacper): `@sentry/react-native` zostaje na `~8.28.1`, czyli wersji dobranej przez `expo install` dla SDK 58. Bez aktualizacji do 8.40.2 (latest). Instalacje tylko przez pnpm, nigdy npm.
- D16 (2026-12-21, Kacper, P9 = a): krok 2f, czyli `enableNetworkBreadcrumbs: false`. Natywne breadcrumbs HTTP z iOS omijają `beforeBreadcrumb`, a breadcrumbs JS z `fetch`/XHR zostają i są czyszczone.
- D17 (2026-12-21, Kacper, P10 = „dodaj do tego planu”, **zmienia D1**): tracing i profiling w tym planie (krok 2g). Profiling w trybie `profilesSampleRate` (względem `tracesSampleRate`), według instrukcji Sentry wklejonej przez Kacpra. Propozycja do akceptacji: `tracesSampleRate` 1.0 w `preview` i 0.2 w `production`, `profilesSampleRate` 1.0. Spany są czyszczone tak samo jak breadcrumbs (bez query i fragmentu). `tracePropagationTargets: []`, czyli bez nagłówków `sentry-trace`/`baggage` do Supabase i Google, bo nie mamy backendu z Sentry. Bez integracji nawigacji expo-router (spany startu aplikacji i `fetch` wystarczą na start). `dataCollection` z instrukcji pomijamy, bo typy SDK 8.28.1 wykluczają tę opcję (`Omit<…, 'dataCollection'>`), a `sendDefaultPii: false` zostaje. Replay i logi nadal poza zakresem. Polityka prywatności (krok 4) wspomina też dane wydajności.
- D10 (2026-12-17, po audycie CVE): skrypt instalacyjny `@sentry/cli` (pobiera binarkę przy `pnpm install`) zaakceptowany. Pakiet jest oficjalny, a hashe są przypięte w lockfile.

## Zrozumienie i założenia
- Travelo nie ma dziś żadnego raportowania błędów: brak pakietu, globalnego error boundary, `ErrorUtils` i wspólnego loggera. Są tylko `console.*` w aplikacji i w Edge Functions.
- Kacper zainstalował Sentry CLI v4.8.0 (handoff z 2026-12-17) i jest zalogowany do organizacji `umk-3i` (UMK). W tej organizacji nie ma jeszcze projektu dla Travelo.
- Stack: Expo `~58.0.23`, React Native `0.88.1`, expo-router `~58.0.30`. Sentry wymaga Expo SDK 50+, więc warunek jest spełniony. Pakiet: `@sentry/react-native` z pluginem `@sentry/react-native/expo`. `sentry-expo` jest przestarzały.
- `@sentry/react-native` jest już na liście `transformIgnorePatterns` w jest (pozostałość), więc mock w testach powinien działać bez zmian konfiguracji.
- Cel minimalny: niezłapane wyjątki JS i crashe natywne z buildów preview i production trafiają do Sentry z czytelnym stack trace (source maps).
- **Poza zakresem (do potwierdzenia, P1 i P3):** tracing wydajności, Session Replay, widget feedbacku, profiling, logi, Edge Functions.

### Fakty sprawdzone
- `src/app/_layout.tsx:36`: `export default function RootLayout()` renderuje `<AppProviders><Gate /></AppProviders>`.
- `metro.config.js`: `getDefaultConfig` + `resolver.blockList` dla `.claude/worktrees/` + `config.maxWorkers = 2`. Oba ustawienia muszą przetrwać zamianę na `getSentryExpoConfig`.
- `app.json`: lista pluginów bez Sentry. Zmienne środowiskowe aplikacja czyta jako `EXPO_PUBLIC_*`.
- `eas.json`: profile `development`, `preview` (environment `preview`) i `production` (environment `production`).
- `.env.example`: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY`, `EXPO_PUBLIC_REVENUECAT_API_KEY`.

## Podejście
1. Utworzyć projekt Sentry przez CLI: `sentry project create umk-3i/travelo:react-native`, a potem `sentry dsn list umk-3i/travelo`. To krok konta zewnętrznego i wymaga zgody (P0).
2. DSN zapisać w `EXPO_PUBLIC_SENTRY_DSN`. DSN nie jest sekretem, ale trzymamy go poza kodem. `SENTRY_AUTH_TOKEN` (do source maps) trafia **tylko** do `.env.local` (gitignored) i do EAS env z `--visibility sensitive`, osobno dla `preview` i `production`. Nigdy nie trafia do repo.
3. Instalacja ręczna, bez wizarda (wizard zmienia wiele plików naraz i nie da się go poprowadzić test-first): `pnpm exec expo install @sentry/react-native`.
4. Czysta funkcja `buildSentryOptions(env)` w `src/lib/sentry.ts` zwraca opcje `Sentry.init` i jest testowana jednostkowo. `initSentry()` wywołuje `Sentry.init` z tymi opcjami. Root layout eksportuje `Sentry.wrap(RootLayout)`.
5. Domyślne opcje (do potwierdzenia, P1, P2, P4):
   - `sendDefaultPii: false`, bez `setUser`, czyli bez IP, e-maila i id użytkownika;
   - `enabled: false`, gdy brak DSN albo `__DEV__`;
   - `environment` z `eas.json` (`preview` / `production`);
   - `tracesSampleRate` nieustawione (tracing wyłączony);
   - bez integracji replay i feedback.
6. Plugin `@sentry/react-native/expo` w `app.json` (`organization: "umk-3i"`, `project: "travelo"`, `url: "https://sentry.io/"`) oraz `getSentryExpoConfig` w `metro.config.js`. Release buildy wysyłają wtedy source maps automatycznie.
7. Weryfikacja na urządzeniu: build preview, tymczasowo wywołany prawdziwy błąd w aplikacji, `sentry issue list umk-3i/travelo --query "Sentry test error" --period 1h`. Na koniec trzeba usunąć wyzwalacz i błąd testowy.

## Struktury danych (Zod)
- `src/schemas/monitoring.ts`:
  - `SentryEnvSchema = z.object({ dsn: z.url().optional(), environment: z.enum(['development', 'preview', 'production']) })`;
  - typ `SentryEnv = z.infer<typeof SentryEnvSchema>`;
  - walidacja na granicy, czyli przy odczycie `process.env` w `initSentry`. Niepoprawny DSN oznacza wyłączone Sentry i ostrzeżenie w konsoli, bez crasha aplikacji.
- Bez migracji i bez zmian w Supabase.

## Testy
- K1 (`src/schemas/__tests__/monitoring.test.ts`), najpierw red:
  - poprawny DSN przechodzi;
  - pusty lub niepoprawny DSN zostaje odrzucony;
  - nieznane `environment` zostaje odrzucone.
- K1 (`src/lib/__tests__/sentry.test.ts`), najpierw red:
  - `buildSentryOptions` zwraca `enabled: false` bez DSN i dla `__DEV__`;
  - zwraca `sendDefaultPii: false`;
  - nie ustawia `tracesSampleRate` ani integracji replay/feedback;
  - przekazuje `environment`;
  - przy niepoprawnym env zwraca opcje z `enabled: false` (nie rzuca wyjątku);
  - `initSentry` woła `Sentry.init` dokładnie raz (mock `@sentry/react-native`).
- K2: bez nowych testów jednostkowych (konfiguracja). Weryfikacja: `pnpm exec expo config --type public` pokazuje plugin, a Metro startuje z zachowanym `blockList` i `maxWorkers = 2`.
- Wszystkie kroki: `pnpm test --maxWorkers=2`, `pnpm typecheck`, `pnpm lint` zielone.

## Pliki
- K0 (orkiestrator, za zgodą): projekt w Sentry, `.env` / `.env.local` lokalnie, `eas env:set` (DSN i token), `.env.example` (`EXPO_PUBLIC_SENTRY_DSN=`).
- K1 [frontend]: `package.json`, `pnpm-lock.yaml`, `eas.json` (D8), `src/schemas/monitoring.ts`, `src/lib/sentry.ts`, testy z K1, `src/app/_layout.tsx` (wywołanie `initSentry()` + `export default Sentry.wrap(RootLayout)`).
- K2 [frontend]: `app.json` (plugin, `url: "https://sentry.io/"`; dokumentacja nie wspomina o osobnym adresie EU, a Organization Auth Token zawiera adres regionu. Krok 3 potwierdzi to stack trace'em), `metro.config.js`, `src/lib/__tests__/sentry.test.ts` i ewentualnie `src/lib/sentry.ts` (test z uwagi verifiera: brak lub błędna wartość `EXPO_PUBLIC_APP_ENV` oznacza `Sentry.init` z `enabled: false`).
- K3: tymczasowy wyzwalacz błędu, poza commitem albo cofnięty w tym samym kroku; cve-auditor → tester.
- K4 (orkiestrator): `docs/architecture/overview.md` (Sentry jako usługa zewnętrzna), `docs/architecture/decisions.md` (zakres i PII), `docs/development/commands.md` (komendy `sentry`, EAS env). Jeśli P5 = tak: `docs/legal/privacy-policy*` i `src/schemas/legal.ts` (K4b [frontend], z testem).

## Skille
- test-driven-development — krok 1 — red/green dla schematu i `buildSentryOptions`
- source-driven-development — kroki 1–2 — API `@sentry/react-native` i pluginu Expo według aktualnej dokumentacji (Context7 / docs.sentry.io), nie z pamięci
- security-and-hardening — krok 0 i 3 — token tylko w sensitive env, brak PII w zdarzeniach

## Kroki
- [x] 0. [orkiestrator] Projekt Sentry `umk-3i/travelo` (react-native) + DSN + EAS env (DSN, `SENTRY_AUTH_TOKEN` sensitive dla preview i production) + `.env.example` — skill: security-and-hardening — weryfikacja: `sentry project list umk-3i/`, `eas env:list` (bez wypisywania wartości tokenu)
- [x] 1. [frontend] Instalacja `@sentry/react-native`, schemat `SentryEnvSchema`, `buildSentryOptions` / `initSentry`, `Sentry.wrap(RootLayout)` — skill: test-driven-development, source-driven-development — najpierw testy: K1 — weryfikacja: verifier; test / typecheck / lint zielone
- [x] 2. [frontend] Plugin Expo w `app.json` + `getSentryExpoConfig` w `metro.config.js` z zachowanym `blockList` i `maxWorkers` — skill: source-driven-development — weryfikacja: verifier; `expo config` pokazuje plugin; Metro startuje
- [x] 2b. [frontend] `beforeBreadcrumb` w `buildSentryOptions` obcina query string i fragment z URL-i (D9) — skill: test-driven-development — najpierw testy: breadcrumb `http` z `?token=` zostaje oczyszczony; URL bez query bez zmian; breadcrumb bez `data` bez zmian; niepoprawny URL nie rzuca wyjątku — weryfikacja: verifier; test / typecheck / lint zielone
- [x] 2c. [frontend] `pnpm-workspace.yaml`: `allowBuilds` dostaje `"@sentry/cli": true` (D10). Build EAS 02441e62 padł na `ERR_PNPM_IGNORED_BUILDS` (`@sentry/cli@2.58.6`, `@3.8.0`), odtworzone lokalnie przez `CI=true pnpm install --frozen-lockfile` — skill: brak — weryfikacja: ta sama komenda przechodzi; verifier
- [x] 2d. [frontend] `scrubBreadcrumb` usuwa `data.arguments` z breadcrumbs `category === 'console'` (D11) — skill: test-driven-development — najpierw testy: breadcrumb `console` traci `data.arguments` (reszta `data`, np. `logger`, zostaje), a `message` staje się pierwszym argumentem, gdy jest stringiem (np. `['Skipped damaged expense 7', err]` → `'Skipped damaged expense 7'`); gdy pierwszy argument nie jest stringiem, `message` znika; breadcrumb `console` bez `data` bez zmian; breadcrumb `http` z polem `arguments` bez zmian — weryfikacja: verifier; test / typecheck / lint zielone
- [x] 2e. [frontend] `scrubBreadcrumb` usuwa `data['http.query']` i `data['http.fragment']` z każdego breadcrumba (D14) — skill: test-driven-development — najpierw testy: breadcrumb `http` z `http.query` i `http.fragment` traci oba pola (reszta `data`, np. `method`, `status_code`, `url` bez query, zostaje); breadcrumb bez tych pól bez zmian; wejście nie jest mutowane — weryfikacja: verifier; test / typecheck / lint zielone
- [x] 2f. [frontend] `enableNetworkBreadcrumbs: false` w opcjach włączonego Sentry (D16) — skill: test-driven-development — najpierw testy: `buildSentryOptions` dla preview/production zwraca `enableNetworkBreadcrumbs: false` — weryfikacja: verifier; test / typecheck / lint zielone
- [ ] 2g. [frontend] Tracing i profiling (D17): `tracesSampleRate` (preview 1.0, production 0.2), `profilesSampleRate: 1.0`, `tracePropagationTargets: []`, `beforeSendSpan` przez nowe `scrubSpan` (usuwa `http.query`/`http.fragment` z `data`, obcina query i fragment w `url`, `http.url` i `description`), `beforeSendTransaction` czyści w ten sam sposób spany transakcji. Wyłączone Sentry dalej bez tych opcji — skill: test-driven-development, source-driven-development — najpierw testy: stawki dla preview/production; brak tracingu przy `enabled: false`; `scrubSpan` czyści span `http.client` z `?token=` i nie mutuje wejścia; span bez `data` bez zmian; `tracePropagationTargets` puste — weryfikacja: verifier; test / typecheck / lint zielone
- [ ] 3. [tester] cve-auditor (pełny audyt) → build preview → prawdziwy błąd testowy w aplikacji → zdarzenie widoczne przez Sentry MCP z czytelnym stack trace, bez PII i bez `http.query` w breadcrumbs, a transakcja widoczna w tracingu bez query w spanach → usunięcie wyzwalacza — skill: security-and-hardening — weryfikacja: link do issue + zrzut stack trace
- [ ] 4. [orkiestrator] Dokumentacja architektury + polityka prywatności (D5, z danymi wydajności, D17) → verifier końcowy z CodeRabbit → PR — skill: brak — weryfikacja: verifier PASS

## Dziennik postępu
- Krok 0: projekt `umk-3i/travelo` (react-native, team `umk`) utworzony przez CLI. Region **EU**: DSN na `o4512616759492608.ingest.de.sentry.io` (w kroku 2 sprawdzić, czy plugin Expo potrzebuje `url: "https://de.sentry.io/"` zamiast `https://sentry.io/`). `EXPO_PUBLIC_SENTRY_DSN` jest w `.env` (lokalnie, gitignored), w `.env.example` (pusty) i w EAS env (`preview`, `production`, plaintext). **Otwarte:** `SENTRY_AUTH_TOKEN`. Agent nie wpisuje tokenów, więc Kacper sam tworzy Organization Auth Token w Sentry i ustawia go w `.env.local` oraz w `eas env:create --visibility sensitive` (preview + production). Potrzebny dopiero w kroku 3, więc token jest świadomie odłożony do tego kroku. Weryfikacja: `sentry project list umk-3i/` pokazuje projekt, a `eas-cli env:create` potwierdził zmienną. Verifier: PASS. Użyty skill: brak (security-and-hardening niepotrzebny, bo nie było kodu; zasady dla tokenu zapisane wyżej).
- Krok 1: testy napisane (red ✓: 8 testów, brak modułów) · `@sentry/react-native ~8.28.1`, `SentryEnvSchema`, `buildSentryOptions`/`initSentry`, `export default Sentry.wrap(RootLayout) as typeof RootLayout` (rzutowanie, bo `wrap` poszerza typ propsów i psuł typecheck testów routera), `EXPO_PUBLIC_APP_ENV` w `eas.json` · green ✓ (290 plików testów, 6088 testów; typecheck i lint czyste) · verifier PASS · użyty skill: test-driven-development · odstępstwa: (1) `transformIgnorePatterns` `@sentry/react-native` → `@sentry`, bo `@sentry/core` (ESM) psuł 27 plików testów renderujących layout; (2) Context7 był niedostępny dla subagenta, więc API sprawdzone w typach pakietu, a dokumentację sprawdzi krok 2; (3) uwaga verifiera: brak testu, że brak lub błędna wartość `EXPO_PUBLIC_APP_ENV` oznacza `enabled: false` w `initSentry`. Ten test dochodzi w kroku 2.
- Krok 2: testy napisane (red ✓: brak `EXPO_PUBLIC_APP_ENV` dawał `enabled: true`, czyli **realny błąd z kroku 1**) · `sentry.ts`: `enabled = dsn && environment !== 'development' && !isDev`; plugin `@sentry/react-native/expo` w `app.json`; `getSentryExpoConfig` w `metro.config.js` (`blockList` i `maxWorkers = 2` zachowane, sprawdzone `require`) · green ✓ (6091 testów; typecheck i lint czyste; `expo config` pokazuje plugin) · verifier PASS · użyty skill: test-driven-development, source-driven-development (Context7: dokumentacja pluginu podaje `url: "https://sentry.io/"` i nie wspomina o EU) · **otwarte do kroku 3:** potwierdzić, że upload source maps trafia do regionu EU (domyślne `https://sentry.io/` w pluginie). Metro nie był uruchamiany.
- Krok 2b: testy napisane (red ✓: 7 testów, brak `scrubBreadcrumb`) · `scrubBreadcrumb` (kopia breadcrumba, `data.url` oraz dla `navigation` `from`/`to` bez `?…`/`#…`), `beforeBreadcrumb` w gałęzi włączonej · green ✓ (6098 testów; typecheck i lint czyste) · verifier PASS · użyty skill: test-driven-development · uwaga: polyfill `URL` w RN 0.88 nie ma settera `hash`, więc na urządzeniu zawsze działa fallback `split(/[?#]/)`. Ta ścieżka jest pokryta testami adresów względnych i niepoprawnych, a verifier sprawdził ją symulacją polyfillu. Gałąź z API `URL` działa tylko w Node (możliwe uproszczenie później).
- Krok 2c: build EAS 02441e62 padł na `ERR_PNPM_IGNORED_BUILDS` dla `@sentry/cli` (odtworzone lokalnie w trybie CI) · `allowBuilds."@sentry/cli": true` · `CI=true pnpm install --frozen-lockfile` ✓, `sentry-cli 3.8.0` ✓, typecheck i lint czyste, lockfile bez zmian · verifier PASS · użyty skill: brak.

- Krok 2d: testy napisane (red ✓: breadcrumb `console` zachowywał `arguments`, `message` = `"[object]"`) · gałąź `console` w `scrubBreadcrumb` (bez `data.arguments`, `message` = pierwszy argument-string) · green ✓ (6103 testy; typecheck i lint czyste) · verifier PASS · użyty skill: test-driven-development · uwagi verifiera (nieblokujące): `console.assert` traci etykietę „Assertion failed”; breadcrumb `console` z `data` bez `arguments` traci `message` (Sentry zawsze ustawia `arguments`).
- Krok 2e: testy napisane (red ✓: 2 testy, `http.query`/`http.fragment` zostawały w `data`) · rest destructure w `scrubBreadcrumb` przed gałęziami `console`/URL · green ✓ (290 plików, 6107 testów; typecheck i lint czyste; pełny przebieg bez tymczasowego wyzwalacza) · verifier PASS · użyty skill: test-driven-development.
- Krok 3, test na iPhonie (2026-12-18, D13): lokalny build Release z tokenem org (`org:ci`). Obejście: 13 prekompilowanych frameworków (Expo, React, hermesvm…) Xcode osadził bez podpisu (`ApplicationVerificationFailed`), więc zostały podpisane ręcznie `codesign`. Dotyczy tylko lokalnego buildu, EAS podpisuje sam. Zdarzenie `4ef54638` w Sentry: `Error: Sentry test error`, fatal, `environment: preview`, release `1.0.0 (1)`, stack trace z source map (`/src/app/_layout.tsx:38:18` z kodem, upload do EU działa), użytkownik tylko jako ID instalacji. Breadcrumb `console`: sama treść „Sentry test breadcrumb”, bez `PRIVATE-TITLE…` (D11 ✓). Luka: `http.query` (D14, krok 2e).
- Krok 3 (w toku, 2026-12-18): `SENTRY_AUTH_TOKEN` jest w EAS (preview i production). Region EU: token organizacji (`sntrys_`) zawiera URL regionu i ma pierwszeństwo przed `url` pluginu (sentry-cli `reconcile_auth_url`), więc `app.json` zostaje bez zmian, a potwierdzi to build. cve-auditor: CLEAN, bez blokerów. Jedna uwaga niskiej wagi: breadcrumbs `console` niosą surowe obiekty błędów, np. `src/data/app-expense.ts:7` (Zod może cytować tytuł wydatku). Brak `beforeSend`. mobile-mcp nie działał (`cmd` nie jest w PATH), naprawione w D12. Build preview `5c5b3ddb-f164-4a70-bef1-67d606de5713` FINISHED (z tymczasowym wyzwalaczem w `_layout.tsx`, poza commitem). APK: https://expo.dev/artifacts/eas/5hoRshs6gnvTN3u-bq-zffPpjaubTLAJiCZl-uduj3g.apk. Logów buildu nie dało się pobrać przez CLI, więc upload source maps zostanie sprawdzony w zdarzeniu w Sentry.
- Krok 3, sprawdzenie przez Sentry MCP (2026-12-21): w projekcie jest tylko `TRAVELO-1` („Sentry test error”, 2 zdarzenia, ostatnie `2b7f0933` z 2026-12-18 13:25 UTC). To zamierzony błąd testowy, nie błąd aplikacji. Stack trace czytelny (`/src/app/_layout.tsx:38:18`), `environment: preview`, bez e-maila i IP, breadcrumb `console` czysty (D11 ✓). Breadcrumbs HTTP nadal mają `http.query` (UUID wycieczek i zapytania PostgREST), ale zdarzenie pochodzi sprzed commita kroku 2e (14:09 UTC). Nie ma zdarzenia z buildu z 2e. **Następne:** nowy build Release na iPhonie z kodem 2e → nowe zdarzenie → sprawdzenie przez MCP, że `http.query` zniknęło → usunięcie wyzwalacza i tymczasowego `bundleIdentifier`.
- Krok 3, build z 2e (2026-12-21): Release z worktree (HEAD `1ad6012`) zainstalowany przez `devicectl` i uruchomiony. Zdarzenie `1928afeb` (10:55 UTC): stack trace czytelny, `preview`, bez PII, breadcrumb `console` czysty. **2e nie działa na iOS:** breadcrumbs HTTP nadal mają `http.query` (UUID wycieczek, zapytania PostgREST). Przyczyna z typów SDK 8.28.1 (`options.d.ts`, `enableNetworkBreadcrumbs`): te breadcrumbs dodaje natywny SDK iOS po stronie natywnej, więc JS-owy `beforeBreadcrumb` ich nie widzi. JS i tak zapisuje własne breadcrumbs dla `fetch`/XHR (te są czyszczone), więc natywne to duplikaty. Propozycja (P9): krok 2f, czyli `enableNetworkBreadcrumbs: false` w `buildSentryOptions` (test-first), potem ponowny build na iPhonie.
- Krok 2f: testy napisane (red ✓: 2 testy, brak `enableNetworkBreadcrumbs`) · `enableNetworkBreadcrumbs: false` w gałęzi włączonej `buildSentryOptions` · green ✓ (290 plików, 6109 testów; typecheck i lint czyste; pełny przebieg bez tymczasowego wyzwalacza, który zapisany jako patch wraca przed buildem w kroku 3) · verifier PASS · użyty skill: test-driven-development · do sprawdzenia na urządzeniu w kroku 3: brak `http.query` w breadcrumbs.

## Ryzyka i otwarte pytania
- **P9 — natywne breadcrumbs HTTP z iOS omijają `scrubBreadcrumb`.** (a) krok 2f: `enableNetworkBreadcrumbs: false` (zostają oczyszczone breadcrumbs JS z `fetch`), (b) zostawić i polegać na filtrze serwera Sentry. Rekomendacja: **(a)**.
- **P10 — tracing i profiling (Kacper wkleił instrukcję z Sentry, 2026-12-21).** To zmiana D1. Instrukcja wymaga SDK ≥ 5.32.0, a mamy 8.28.1, więc aktualizacja nie jest potrzebna. Spany HTTP niosą URL-e z query, więc potrzebne byłoby też czyszczenie spanów.
- **P8 — breadcrumbs `console` (audyt CVE 2026-12-18).** (a) przed buildem testowym dodać krok 2d: `scrubBreadcrumb` usuwa `data.arguments` z breadcrumbs `console` (test-first), (b) zostawić. Rekomendacja: **(a)**.
- **P0 — utworzenie projektu w Sentry i wpisy w EAS env.** To zmiany na kontach zewnętrznych. Rekomendacja: tak, w kroku 0, nazwa projektu `travelo`.
- **P1 — zakres.** (a) tylko błędy i crashe, (b) + tracing wydajności (`tracesSampleRate` ok. 0.1 w produkcji), (c) + Session Replay. Rekomendacja: **(a)**. Replay nagrywa ekran, a w Travelo są imiona i zainteresowania znajomych oraz bilety.
- **P2 — dane osobowe.** (a) `sendDefaultPii: false` i bez id użytkownika, (b) anonimowe id użytkownika z Supabase (`setUser({ id })`), (c) `sendDefaultPii: true` jak w przykładzie Sentry. Rekomendacja: **(a)**. Przykład z dokumentacji wysyła IP i dane użytkownika.
- **P3 — Edge Functions.** (a) poza zakresem, (b) w tym samym planie. Rekomendacja: **(a)**. SDK dla Deno jest w becie, dokumentacja nie opisuje Supabase Edge Functions, a funkcje nie mają wspólnego modułu `_shared`. Lepiej zrobić to jako osobne zadanie.
- **P4 — środowiska.** (a) tylko preview i production, w dev wyłączone, (b) także development. Rekomendacja: **(a)**, żeby nie zaśmiecać Sentry błędami z hot reloadu.
- **P5 — polityka prywatności.** Sentry przetwarza dane o błędach (urządzenie, wersja systemu, stack trace), więc staje się podmiotem przetwarzającym. (a) dopisać Sentry do `docs/legal/privacy-policy` i ekranu prawnego w tym planie, (b) osobno później. Rekomendacja: **(a)**, przed wydaniem buildu production z Sentry.
- **P6 — raportowanie postępu onboardingu do Sentry.** Przewodnik Sentry każe wysyłać statusy etapów z kodem onboardingu: tylko etap/status i slug projektu, bez kodu i danych. (a) pominąć, (b) wysyłać. Rekomendacja: **(a)**, bo niczego nie wnosi do aplikacji.
- **P7 — skill `sentry-cli`** zainstalowany przez instalator globalnie w `C:\Users\Baxton\.agents\skills\sentry-cli\`, bez pytania. (a) zostawić, (b) usunąć. Rekomendacja: **(a)**, ale nie deklarujemy go w tym planie ani nie dajemy subagentom.
- Ryzyko: `getSentryExpoConfig` zastępuje `getDefaultConfig`. Jeśli `blockList` dla worktree zniknie, Metro zacznie skanować `.claude/worktrees/` (RAM). Pilnuje tego test ręczny w kroku 2.
- Ryzyko: source maps wysyłają się tylko w release buildach z tokenem. Bez tokenu w EAS stack trace będzie zminifikowany. Kontrola w kroku 3.
- Ryzyko: iOS jest testowany tylko w Expo Go (brak konta Apple Developer). Natywne crashe iOS nie zostaną zweryfikowane, weryfikacja tylko na Androidzie.
