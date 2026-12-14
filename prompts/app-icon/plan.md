# Task: Ikona aplikacji i splash z nowego logo Travelo
Status: approved 2026-12-14 (Kacper: „Tak, zmień nazwę” = P1 A); krok 3 zrobiony, krok 4 czeka na decyzję P2. Kroki 1–2 zastąpione krokiem 23f redesignu Alpine.

## Stan względem `origin/main` (2026-12-14, `5f7a3f0`)
Plan z 2026-10-22 zakładał kolory Sunline i Expo SDK 57. Od tego czasu:
- **Redesign Alpine Origin, krok 23f (`d9c26d9`, decyzje D50, D56–D58 w `prompts/alpine-redesign/plan.md`)** zrobił
  prawie cały ten plan, ale w kolorach Alpine zamiast Sunline:
  - kit logo ma wersję Alpine `design/logo/kit/alpine/` (ikony light/dark, Android adaptacyjne, monochrom, favicon,
    splash light/dark, bundle Icon Composer `travelo.icon`);
  - `assets/images/` = PNG z kitu Alpine bajt w bajt (sprawdzone `git hash-object`);
  - `app.json`: adaptive icon i splash na `#F8FAF7`, ciemny splash `#101813` + `splash-icon-dark.png`;
  - iOS: `ios.icon` = `./assets/expo.icon` — **to już nie szablon Expo**, tylko bundle Icon Composer z warstwami
    „t” i słońca w Alpine (D58). Czyli Q1 rozstrzygnięte jako wariant B; ikona tinted/dark na iOS 26 powstaje z warstw
    bundla, więc osobny PNG tinted nie jest potrzebny;
  - `src/__tests__/app-config.test.ts` pilnuje kolorów, rozmiarów, zgodności z kitem i braku kolorów szablonu Expo.
- **Expo SDK 58** (`b50f4a8`) — konfiguracja ikon i splasha bez zmian w formacie.
- **`eas.json`** istnieje (profil `development`, APK), więc dev build przez EAS jest już możliwy (Q3 wariant B gotowy).

| Krok starego planu | Stan |
|---|---|
| 1. [design] tinted iOS + ciemny splash | **zrobione inaczej** w 23f (bundle Icon Composer + `splash-icon-dark.png`) |
| 2. [frontend] test konfiguracji, podmiana ikon, usunięcie `assets/expo.icon/` | **zrobione** w 23f; `assets/expo.icon/` zostaje, bo to teraz ikona iOS Travelo |
| 3. [manual] sprawdzenie na urządzeniu | **otwarte** — 23f: „widoczne dopiero w nowym dev buildzie”; brak wpisu, że ktoś to sprawdził |
| Q4. nazwa pod ikoną | **otwarte** — `expo.name` nadal `"traveling"` |

## Co zostało (do decyzji Kacpra)
- **P1 — Nazwa pod ikoną.** `expo.name` = `"traveling"`; pod nową ikoną na ekranie głównym widać „traveling”.
  - **A (rekomendacja):** zmienić tylko `name` na `"Travelo"` (test w `app-config.test.ts` najpierw na czerwono).
    `slug`, `scheme` (`traveling`, jest w URL-ach przekierowań OAuth) i `android.package` zostają.
  - **B:** zostawić `"traveling"`.
- **Decyzja P1 (2026-12-14): A** — Kacper: „Tak, zmień nazwę”. P3 nie dotyczy.
- **P2 — Sprawdzenie na urządzeniu.** (otwarte — zapytać przed krokiem 4)
  - **A (rekomendacja):** przy następnym dev buildzie (EAS `development` albo `expo run:android`) przejść kroki
    ręczne poniżej — bez osobnego builda tylko dla ikony.
  - **B:** zrobić dev build teraz specjalnie dla tego (zajmuje jedyny emulator, potrzebna zgoda).
- **P3 — Zamknięcie planu.** Jeśli P1 = B i P2 = A, plan zamykam jako zastąpiony przez krok 23f, bez gałęzi i kodu.

## Zakres (jeśli P1 = A)
Zmiana jednej wartości w `app.json` + jeden test. Bez Zod (konfiguracja aplikacji to nie dane), bez migracji,
bez nowych zależności. Pliki szablonu w `assets/images/` (`react-logo*`, `expo-*`, `tabIcons/`, `tutorial-web.png`,
`logo-glow.png`) to martwe pliki sprzed zadania — zostają (osobny porządek, tylko na prośbę Kacpra).

## Testy
- `src/__tests__/app-config.test.ts`: `expo.name === 'Travelo'`; `slug` i `scheme` nadal `'traveling'`
  (strażnik, żeby nie zepsuć OAuth). Red dziś na `name`.

## Pliki
- Zmienione: `app.json` (`expo.name`), `src/__tests__/app-config.test.ts`.
- Dokumentacja: `docs/architecture/decisions.md` (wpis o nazwie).

## Skills
- `test-driven-development` — krok 1 — red → green.

## Kroki
- [x] 1. [design] Warianty logo (tinted iOS, ciemny splash) — zrobione w Alpine 23f (`d9c26d9`).
- [x] 2. [frontend] Test konfiguracji i podmiana ikon — zrobione w Alpine 23f (`d9c26d9`).
- [x] 3. [frontend] (P1 = A) Test `name`/`slug`/`scheme` (red), potem `expo.name = "Travelo"` (green).
  — skill: test-driven-development — verify: pełny suite (`--maxWorkers=2`), typecheck, lint zielone;
  `pnpm exec expo config --type public` pokazuje `name: Travelo`; verifier PASS.
- [ ] 4. [manual] Sprawdzenie ikony i splasha w dev buildzie (wg P2). Przed testerem: cve-auditor i zgoda Kacpra.

## Weryfikacja ręczna (krok 4)
1. Ikona na ekranie głównym: „t” w kolorze tekstu + zielone słońce Alpine na jasnym tle; podpis „Travelo” (jeśli P1 = A).
2. Android 13+: ikony motywowe włączone → monochromatyczne „t”.
3. Android: maska launchera (koło, squircle) nie ucina znaku.
4. Zimny start w Light: splash `#F8FAF7` z symbolem; w Dark: `#101813` z odwróconym symbolem; bez skoku koloru
   przy przejściu w `AnimatedSplash`.
5. iOS (jeśli jest urządzenie): ikona light, dark i tinted.
6. Web (`expo start --web`): favicon w karcie.

## Progress log
- 2026-12-14 — weryfikacja planu względem `origin/main` (`5f7a3f0`): kroki 1–2 zrobione w Alpine 23f, otwarte P1–P3.

- 2026-12-14 — krok 3: frontend (test `app identity`: red „traveling” → green) · suite 286/6000 ✓, typecheck ✓, lint ✓, `expo config` pokazuje `name: Travelo` · verifier PASS · wpis w `decisions.md`.

- 2026-12-14 — krok 4: P2 = B (Kacper: „Teraz, dev build”). CVE audit czysty (brak EXISTS/UNKNOWN na urządzeniu). EAS dev build Android `04cf1303-3cb7-4dfe-98ea-d58e3449757f` FINISHED (APK: https://expo.dev/artifacts/eas/5bAYN48JWXL8dMzAIxqaXdlMv8ufuNNka9zFx_W69Qo.apk). Instalacja nie doszła do skutku: emulatory zniknęły z `adb devices`. Zostało: zainstalować APK, tester przechodzi kroki ręczne.

## Ryzyka
- R1 — Zmiana `name` zmienia tylko podpis pod ikoną i nazwę w ustawieniach systemu; ikona i dane aplikacji zostają
  (ten sam `android.package`).
- R2 — Brak badania znaku towarowego dla logo (bez zmian).
