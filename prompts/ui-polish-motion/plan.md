# Zadanie: ui-polish-motion — poprawki UI wg `ui-design-critic` + animacje wg `animate`
Status: zrobione, czeka na PR (2026-12-09); wcześniej: w realizacji — gałąź `feature/ui-polish-motion` z `origin/main` (P0 spełnione: #57 zmergowany 2026-12-02)

## Zrozumienie i założenia
- Kacper (2026-12-02): „oceń nasze UI wg /ui-design-critic i /animate, zrób plan naprawy i animacji — aplikacja ma trochę ożyć”.
- Źródła: dwa raporty explorera (audyt ekranów wg R1–R23, inwentarz ruchu). Kod nie był zmieniany.
- Stan wyjściowy ruchu: Reanimated 4.7.1, Lottie (tylko splash), core `Animated`. Brak `expo-haptics`, `moti`, `@gorhom/bottom-sheet`. Tokeny `motion` w `src/theme/tokens.ts:373-395` istnieją, część nieużywana (`addRowOffset`, `reorderLift`, `sheet.close`, `copyFeedback`, `aiIconRotation`, `imageTransition`, `duration.emphasis`).
- Stan wyjściowy UI: brak R1, R3–R7, R12, R14, R15, R21. Realne problemy są punktowe (lista „UI” niżej).
- `animate` jest pisany pod web (CSS/Motion). Jego reguły tłumaczymy na Reanimated. Siostrzany skill `animate-expo` (RN) nie jest zainstalowany.
- Pierwszeństwo: Kacper → `CLAUDE.md` → `context/design-context.md` (§7 ruch, §7.3 reduce motion) → skille. Konflikty skilli z designem są niżej; tam, gdzie się kłócą, wygrywa design.
- Każda animacja przechodzi bramkę `animate`: częstotliwość → cel (feedback / spójność przestrzenna / stan / zapobieganie skokowi / radość) → tylko `transform` + `opacity` → easeOut na wejście/wyjście → reduce motion w tym samym kroku.

### Konflikty skill ↔ design (wygrywa design, nie naprawiamy)
- Karta `outlined` = surface + border 1 (design A.4, §8.8). To nie jest R10. Naprawiamy tylko `grouped` (alpine `.group` nie ma bordera).
- Licznik „X z 4” obok paska w `StepIndicator` zostaje (design wizard), mimo R17.
- Tytuł ekranu h1 > imię na Profilu zostaje (design §3.2), mimo R22.
- Baner Go PRO z gradientem AI zostaje (D43).

## Podejście
Dwie ścieżki niezależne plikowo: **U** (poprawki UI z audytu) i **M** (ruch). Wszystko to frontend, bez zmian w Zod i backendzie. Ruch w Reanimated (`useSharedValue`/`withTiming`/`withSpring`, `entering`/`exiting`/`layout`), wartości tylko z tokenów `motion`, reduce motion przez `useReduceMotion` zgodnie z §7.3.

Bramka `animate` dla każdego kroku M (częstotliwość · cel):
| Krok | Częstotliwość | Cel | Decyzja |
|---|---|---|---|
| M2 press feedback na brakujących elementach | dziesiątki/dzień | feedback | subtelnie: `press.*`, 100 ms |
| M3 PillTabBar/PillNav aktywny element rośnie | dziesiątki/dzień | stan | szybko: 160–220 ms, easeOut, bez bounce |
| M4 Chip/Checkbox zmiana stanu | dziesiątki/dzień | feedback/stan | kolor 160 ms, ptaszek scale 0.9→1 + opacity |
| M5 StepIndicator/Stepper | okazjonalnie | stan | `scaleX`, nie `width`; 220 ms |
| M6 wejście/wyjście **dodanego** wiersza (wydatek, przyjaciel, segment lotu) | okazjonalnie | spójność przestrzenna | fade + 8 dp (`addRowOffset`), 220 ms; **nie** animujemy pierwszego renderu listy |
| M7 BottomSheet | okazjonalnie | spójność przestrzenna | open 220 / close 180 (`sheet.*`), Reanimated na UI thread, puszczenie po dragu na springu |
| M8 Snackbar | okazjonalnie | stan | wjazd od dołu + opacity, wyjazd tą samą drogą |
| M9 kopiowanie kodu znajomego (ikona → ptaszek) | rzadko | feedback | crossfade 160 ms, powrót po `copyFeedback` |
| M10 „Wycieczka utworzona” (koniec kreatora) | rzadko / pierwszy raz | radość | jedyny budżet na „delight”, patrz pytanie P5 |
| — skróty / akcje 100+/dzień | — | — | brak animacji |
| — przełącznik Plan/Discover, formularz planu AI | — | — | brak animacji (decyzje 2026-11-07 i 2026-11-19) |

## Struktury danych (Zod)
Brak zmian. Zadanie dotyczy tylko UI.

## Testy
Testy przed kodem (Jest, `--maxWorkers=2`):
- U1: `PlanScreen` w stanie loading pokazuje skeleton, a w stanie error tekst błędu i przycisk „Spróbuj ponownie”. Nigdy „coming soon”.
- U2: tekst Welcome na zdjęciu ma kolor `textInverse`/`neutral[0]`.
- U3/U4/U5: snapshot-free asercje struktury (ilustracja w empty state, `Card variant="grouped"`, brak ramki).
- U5: na podsumowaniu kreatora i w `PlaceCard` nie ma tekstowego linku powtarzanego w każdym wierszu. Jest `IconButton` z zachowanym `accessibilityLabel`, a cały wiersz jest pressable.
- U6: kwoty mają `fontVariant: ['tabular-nums']`.
- M*: przy `reduceMotion=true` komponent nie ustawia translacji/skali (tylko opacity ≤ `reducedMaxDuration` lub natychmiast). Przy `false` używa wartości z tokenów `motion`, bez liczb wpisanych w kod. Reanimated jest zmockowany w Jest, więc testujemy przekazane konfiguracje i propsy (`entering`, `layout`), a nie klatki.
- Istniejący test `src/theme/__tests__/no-hex.test.ts` (kolory spoza tokenów) musi zostać zielony; globalnego testu „no-raw-number” nie ma — surowe liczby w stylach sprawdza verifier (R19).

## Pliki
- U: `src/features/plan/PlanScreen.tsx`, `src/features/nav/EmptyScreen.tsx` (tylko jeśli trzeba), `src/features/auth/WelcomeScreen.tsx`, `src/features/expenses/ExpensesScreen.tsx`, `src/features/profile/SettingsScreen.tsx`, `src/app/trips/new/summary.tsx`, `src/features/discover/PlaceCard.tsx`, `src/features/home/CurrentTrip.tsx`, `src/features/profile/ProfileScreen.tsx`, `src/i18n/*` (nowe klucze PL/EN).
- M: `src/theme/tokens.ts` (tylko jeśli P1 = tak), `src/components/{usePressScale,SegmentedControl,PillNav,Chip,Checkbox,StepIndicator,Stepper,BottomSheet,Snackbar,FriendCodeBox}.tsx`, `src/app/(drawer)/(tabs)/_layout.tsx` (PillTabBar), `src/features/drawer/TripsDrawer.tsx`, listy wydatków/przyjaciół/segmentów, ekran końca kreatora.
- Docs (ostatni krok): `docs/architecture/frontend.md` (rozjazdy: Snackbar `duration.small`/3500, ConfirmDialog `duration.dialog`, SegmentedControl D7), `docs/architecture/decisions.md`.

## Skille
- `ui-design-critic`: kroki U1–U6 (audyt → poprawka) oraz review każdego kroku przez verifier.
- `animate`: kroki M1–M11 (bramka, właściwości, easing, reduce motion). Tłumaczony na Reanimated.
- `emil-design-eng`: M2–M4 (detale press/stanów).
- `test-driven-development`: wszystkie kroki.

## Kroki
Ścieżka U (poprawki z audytu, kolejność wg wagi):
- [x] U1. [frontend] Plan tab: prawdziwy loading (skeleton) i error z retry zamiast „This screen is coming soon.” (`PlanScreen.tsx:39`). R23 — skill: ui-design-critic — najpierw testy: stany loading/error — weryfikacja: verifier.
- [x] U1b. [frontend] Plan bez żadnej wycieczki: zamiast „coming soon” pusty stan jak w Wydatkach (`TripsEmptyIllustration` + istniejące teksty + akcja utworzenia wycieczki). R23 (P8) — verifier.
- [x] U1c. [frontend] Plan bez wycieczki: przycisk menu (`IconButton` Menu, `trips.openList`) otwierający szufladę jak w pustych Wydatkach (P9). Usunięcie martwego kodu po U1b: `EmptyScreen` + test, klucz `nav.comingSoon` (P10) — verifier.
- [x] U2. [frontend] Welcome: body i linia „konto usunięte” na zdjęciu w `neutral[0]` (`WelcomeScreen.tsx:138,145`). R18/F3 — skill: ui-design-critic — testy: kolor tekstu — verifier.
- [x] U3. [frontend] Wydatki bez wycieczki: `TripsEmptyIllustration` jak na Home (`ExpensesScreen.tsx:70-77`), a pusta lista jako `Card grouped` bez ramki (`:184-187`). R23/R10 — skill: ui-design-critic — verifier.
- [x] U4. [frontend] Ustawienia: `SettingsGroup` → `Card variant="grouped"` (`SettingsScreen.tsx:160-167`). R10 — verifier.
- [x] U5. [frontend] Powtarzane linki: „Zmień” ×3 na podsumowaniu kreatora (`summary.tsx:257-262`) → chevron `IconButton`, cały kafel pressable. „Otwórz mapy” w `PlaceCard.tsx:59-64` → ikona strzałki w prawym dolnym rogu (P6). R11/E3 — verifier.
- [x] U6. [frontend] Kwoty tabularne: `CurrentTrip.tsx:728`, `summary.tsx:206`. Surowe `borderWidth: 1` → token (`ProfileScreen.tsx:240`). C4/R19 — verifier.

Ścieżka M (ruch):
- [x] M1. [frontend] Tokeny ruchu: tylko jeśli P1 = tak, dodać mocniejszy `easing.easeOutStrong` `[0.23,1,0.32,1]` i `spring.gentle` do `motion` (rozszerzamy, nie tworzymy równoległego systemu) — skill: animate — testy: kształt tokenów — verifier.
- [x] M1b. [frontend] (P14) Token `motion.enterScale = 0.9`; użycie w M4/M5/M9 wchodzi w ich commity — verifier PASS.
- [x] M2. [frontend] Press feedback tam, gdzie go brak: `SegmentedControl`, `PillNav`, wiersze `TripsDrawer`, `AISuggestionCard`, wiersze Ustawień — `usePressScale` z `press.*` — skill: animate, emil-design-eng — verifier.
- [x] M3. [frontend] PillTabBar + PillNav: aktywny element „rośnie” (decyzja `decisions.md:69-70`, dziś niezrealizowana): scale/opacity etykiety 220 ms easeOut, wskaźnik przez `transform` — verifier.
- [x] M4. [frontend] Chip i Checkbox: płynna zmiana stanu (`interpolateColor` 160 ms, ptaszek scale 0.9→1 + opacity) — verifier.
- [x] M5. [frontend] StepIndicator/Stepper: postęp przez `scaleX` z `transformOrigin` po lewej, 220 ms — verifier.
- [x] M6. [frontend] Dodawanie/usuwanie wierszy (wydatki, przyjaciele w kreatorze, segmenty lotu): `entering` fade + `addRowOffset` 8 dp, 220 ms; `exiting` tą samą drogą; `layout` dla sąsiadów. Pierwszy render listy bez animacji — verifier.
- [x] M7. [frontend] BottomSheet: przejście z JS-drivera na Reanimated (UI thread), zamykanie na `sheet.close` 180 ms, puszczenie po dragu na springu bez bounce — verifier.
- [x] M8. [frontend] Snackbar: wjazd od dołu (translateY własnej wysokości + opacity) i wyjazd tą samą drogą; reduce motion = sama opacity ≤120 ms — verifier.
- [x] M8b. [frontend] Domknięcie M8 (uwagi verifiera, minor): trzymać opacity 0, dopóki `onLayout` nie da wysokości (bez skoku w 1. klatce); test przypina translateY = własna wysokość w t=0 — verifier.
- [x] M9. [frontend] FriendCodeBox: ikona kopiuj → ptaszek crossfade 160 ms, powrót po `copyFeedback` — verifier.
- [x] M9b. [frontend] (P15) Toast „Skopiowano kod” wg design §7/§8.12: `FriendCodeBox` dostaje `onCopied`, `ProfileScreen` pokazuje `Snackbar` na `components.snackbar.copyDuration` (2200 ms), `Snackbar` dostaje opcjonalny czas wyświetlania. Po M1b i M8 (te same pliki) — verifier.
- [x] M10. [frontend] (zależne od P5) Moment „wycieczka utworzona” — jedyne miejsce na delight — verifier.
- [x] M11. [frontend] (zależne od P2) Haptyka: wybór chipa, sukces (utworzenie wycieczki, dodanie wydatku), potwierdzenie akcji destrukcyjnej — verifier.

Ścieżka N (nawigacja i przejścia między ekranami, Kacper 2026-12-03; skill `animate`):
Stan dziś (explorer 2026-12-03): żaden layout nie ustawia opcji przejścia. Zakładki zmieniają się natychmiast (Tabs `animation` domyślnie `'none'`), stosy idą na domyślnych przejściach platformy, `avatar`/`pro-welcome`/`trips/[tripId]/photos` mają tylko `presentation: 'fullScreenModal'`, a szuflada (`expo-router/drawer`, `drawerType: 'front'`) już się wysuwa.
| Krok | Częstotliwość | Cel | Decyzja |
|---|---|---|---|
| N1 zmiana zakładki (PillTabBar) | dziesiątki/dzień | zapobieganie skokowi | ledwo widoczne przenikanie: `duration.fast` 160 ms, `easeOutStrong`, bez przesuwania (P20) |
| N2 wejście/wyjście ekranu w stosie | okazjonalnie | spójność przestrzenna | natywne `slide_from_right` (UI thread, gest wstecz zostaje), wspólne dla iOS i Androida (P21) |
| N2 ekrany pełnoekranowe (`avatar`, `pro-welcome`, zdjęcia) | rzadko | spójność przestrzenna | `slide_from_bottom`: wchodzą od dołu i tą samą drogą wychodzą |
| — szuflada | okazjonalnie | — | bez zmian, już animowana (biblioteka) |
| — przełącznik Plan/Discover | — | — | bez animacji (decyzja 2026-11-07) |
- [x] N1. [frontend] `src/app/(drawer)/(tabs)/_layout.tsx`: `screenOptions` Tabs → `animation: 'fade'` + `transitionSpec` timing `motion.duration.fast` z `motion.easing.easeOutStrong`; reduce motion (`=== true`) → przenikanie ≤ `reducedMaxDuration` (P22). Najpierw testy: opcje przekazane do `Tabs` przy reduce motion false/true, wartości tylko z tokenów — skill: animate — verifier.
- [x] N2. [frontend] Stosy: `src/app/_layout.tsx` (root), `src/app/(auth)/_layout.tsx`, `src/app/trips/new/_layout.tsx` → `screenOptions.animation: 'slide_from_right'`; trzy ekrany `fullScreenModal` → `slide_from_bottom`; reduce motion → `'fade'` (sama opacity, P22). Najpierw testy: opcje stosów i ekranów modalnych przy reduce motion false/true — skill: animate — verifier.
- [x] N3. Docs: `decisions.md` (P20–P22), `frontend.md` (przejścia nawigacji), `flows/features/pill-navigation.md:5` (nadal pisze o przesuwanej kapsule — rozjazd z M3/Z1).

Ścieżka R (przegląd ruchu skillami `animate` + `emil-design-eng`, Kacper 2026-12-07: „Wszystkie siedem”):
Inwentarz (explorer 2026-12-07): wszędzie `easeOutStrong`, brak ease-in i startu od skali 0, wyjścia arkusza/dialogu/snackbara krótsze od wejść. Do poprawy siedem punktów; punkt szuflady kończy się tylko wpisem w dokumentacji (P23).
- [x] R1. [frontend] `PillNav.tsx`: usunąć wzrost aktywnej ikony i etykiety (`grow` 0.9 → 1, 220 ms) przy zmianie zakładki; zostaje `usePressScale(press.chip)` i przenikanie ekranów 160 ms (N1). Powód: zakładki przełącza się dziesiątki razy dziennie, a wzrost dubluje reakcję na naciśnięcie. Najpierw test: po zmianie zakładki ikona i etykieta nie mają animowanego `scale` — skill: animate — verifier.
- [x] R2. [frontend] `rowMotion.ts`: wyjście `duration.fast` 160 ms (wejście zostaje 220 ms), `useRowMotion` przechodzi z `=== true` na `!== false` (nieznany stan Reduce Motion = bez ruchu). Najpierw testy: czas wyjścia 160 i wejścia 220 z tokenów; przy `null` brak `entering`/`exiting` z przesunięciem — skill: animate — verifier.
- [x] R3. [frontend] Jednorazowe wejścia na konwencję `!== false`: `Snackbar.tsx:48`, `Checkbox.tsx:32`, `CoverImage.tsx:29`, `PlaceCard.tsx:219`. Do tego czas przejścia obrazu w `CoverImage` i `PlaceCard` z tokenu `motion.imageTransition` zamiast stałej 220. Przejścia stosu w layoutach, `PlanWizard` i `BoardingPassScanner` bez zmian (nawigacja ma animować, dopóki system nie odpowie). Najpierw testy: przy `useReduceMotion() === null` każdy z czterech komponentów zachowuje się jak przy `true`; obraz używa `motion.imageTransition` — skill: animate — verifier.
- [x] R4. [frontend] `PlanGenerating.tsx:103`: `FadeIn.duration(220)` → `FadeIn.duration(motion.duration.standard).easing(Easing.bezier(...motion.easing.easeOutStrong))`. Najpierw test: wejście komunikatu ma krzywą `easeOutStrong` — skill: animate — verifier.
- [x] R5. [frontend] `useStaggerEntrance.ts`: nierówne opóźnienia z nowego tokenu `motion.welcomeRevealed.delays` = `[0, 50, 90, 120]` (zamiast `index * stagger`); indeks poza tablicą bierze ostatnią wartość; na koniec usuwa `welcomeRevealed.stagger` z `tokens.ts` (+ asercja w teście tokenów). Dotyczy `WelcomeScreen` (3 elementy) i `ProWelcomeScreen` (4). Najpierw testy: opóźnienia 0/50/90/120, indeks 4 → 120 — zależy od R6 (`tokens.ts`) — skill: animate — verifier.
- [x] R6. [frontend] `src/theme/tokens.ts`: `motion.imageTransition` 250 → 220 (obecny czas obrazów, wizualnie bez zmian); dodać `welcomeRevealed.delays` `[0, 50, 90, 120]` (`welcomeRevealed.stagger` usuwa dopiero R5, bo dziś czyta go `useStaggerEntrance.ts`); usunąć nieużywane (P24): `aiIconRotation`, `reorderLift`, `press.heroImage`, `welcomeRevealed.itemDuration`, `easing.easeOut`, `easing.emphasis`. Przed usunięciem grep całego repo (testy, `docs/design` eksport tokenów, `context/design-context.md`) — odwołanie poza `src/` → `Status: question`. Najpierw testy tokenów (nowe wartości, brak usuniętych kluczy) — skill: none — verifier.
- [x] R7. [orkiestrator] Docs: `known-limitations.md` (szuflada ignoruje Reduce Motion — biblioteka, P23), `frontend.md` (konwencja `!== false` dla jednorazowych wejść, wyjście wierszy 160 ms, brak wzrostu ikony w PillNav, nierówny stagger), `decisions.md` (P23, P24).

Ścieżka F (poprawki po końcowym przeglądzie gałęzi z CodeRabbit, 2026-12-07; zaakceptowane przez Kacpra „Akceptuję F1–F3”; F1 ‖ F2 ‖ F3 równolegle z resztą fali R, rozłączne pliki):
- [x] F1. [frontend] **(poważny)** `src/features/home/BudgetSheet.tsx:36-37,63-64`: arkusz jest teraz zawsze zamontowany (`CurrentTrip.tsx:244`, `visible`), a `texts` resetuje się tylko przy otwarciu. Gdy przybędzie towarzysz przy zamontowanym Home, `errorFor(i)` woła `texts[i].trim()` na `undefined` → crash w trybie indywidualnym. Poprawka: dopasować `texts` do liczby osób (np. `texts[i] ?? ''` w odczycie albo `key` arkusza z identyfikatorów osób). Najpierw test: arkusz zamontowany, `members` rośnie o jedną osobę → render bez błędu, nowe pole puste.
- [x] F2. [frontend] `src/features/plan/PlanDayPicker.tsx:31,90`: `onLayout` jest na wewnętrznym `Pressable` zamiast na `Animated.View`, więc `x` ≈ 0 i wybrany dalszy dzień może zostać poza ekranem; przy okazji ostrzeżenie lint `exhaustive-deps` dla `reveal` (linia 90). Najpierw test: wybór dnia przewija do `x` opakowania pigułki.
- [x] F3. [frontend] `src/components/SegmentedControl.tsx:62`: opakowanie 44 dp przycina `hitSlop`, więc cel dotyku 48 dp nie jest osiągnięty (niezweryfikowane — agent najpierw potwierdza testem/odczytem, inaczej `Status: question`).
- [x] F4. [frontend] **(poważny, z testera Z2)** `src/app/trips/new/summary.tsx`: Wstecz (sprzętowy, przycisk w nagłówku, swipe) w trakcie zapisu (`createTrip.isPending`) jest zablokowany (P26). Przyczyna (explorer, hipoteza): `usePreventRemove` w `trips/new/_layout.tsx:23` pilnuje tylko wyjścia z całego kreatora, a cofnięcie Podsumowanie → Budżet to zdjęcie ekranu w zagnieżdżonym stosie, którego nic nie blokuje; nakładka M10 (`TripCreatedOverlay`, Modal z pustym `onRequestClose`) montuje się dopiero po `onSuccess`. Poprawka: w `summary.tsx` `usePreventRemove(createTrip.isPending, () => {})` (ten sam import co w layoucie). Po błędzie zapisu Wstecz znów działa. Najpierw testy w `src/__tests__/app/trips/new/summary.test.tsx` (wstrzymany zapis przez `mockHoldSave`): blokada aktywna w trakcie zapisu, nieaktywna przed zapisem i po błędzie; widziane na czerwono przed poprawką. Jeśli test pokaże inną przyczynę → `Status: question` — skill: none — verifier.
- Odrzucone jako szum (verifier): rowMotion test, StrictMode w `PlanResult`, zmiana indeksu w `useStaggerEntrance`, testy WelcomeScreen/PlanScreen/AuthFormScreen. PillNav `grow` — nieaktualne po R1.
- CodeRabbit objął tylko `src/features` i `src/components` (limit 150 plików na darmowym planie); `src/app`, `src/hooks`, `src/theme`, testy i docs bez przeglądu.

- [x] M12. [frontend] (P27–P30, skill: animate) `src/features/trip-create/TripCreatedOverlay.tsx`: nowa sekwencja „wycieczka utworzona”. Kolejność (ruch włączony, wszystko `easeOutStrong`, opóźnienia to sumy tokenów, bez nowych liczb): t0 nakładka fade `duration.fast`; t0 obwódka kółka (`Circle` SVG, kolor `semantic.success` z motywu) rysuje się przez `strokeDashoffset` w `duration.slow` (420); t420 wypełnienie na zielono: opacity 0→1 + scale `enterScale`→1 w `duration.standard`; t640 ptaszek rysuje się (`strokeDashoffset`, `duration.standard`) w kolorze kontrastowym do zielonego (jasny motyw biały, ciemny ciemny — agent sprawdza kontrast ≥ 3:1), w tej chwili `haptics.success()`; t860 napis „Podróż utworzona” wchodzi z kółka: opacity + translateY z `-addRowOffset` do 0, `duration.standard`. Kropki `primary` usunięte. `motion.tripCreatedHold` 1000 → 2400 (`onDone` po 2,4 s). Reduce motion (`!== false`): sama opacity ≤ `reducedMaxDuration`, od razu stan końcowy (zielone kółko, ptaszek, napis), haptyka przy montażu, ten sam czas 2,4 s. Bez zmian: Modal połyka Wstecz, ogłoszenie dla czytnika raz, `onDone` raz. Najpierw testy (`TripCreatedOverlay.test.tsx` + test tokenów): hold 2400; brak kropek; kółko w kolorze success; haptyka nie przy montażu, tylko po opóźnieniu ptaszka (przy reduce motion od razu); kolejność opóźnień z tokenów. Pliki: overlay, jego test, `tokens.ts` + test tokenów; motyw bez klucza `success` → `Status: question` — verifier.

Ścieżka A (audyt designu wg `emil-design-eng` + `apple-design`, 2026-12-09; explorer ×2 → planner zweryfikował każde ustalenie w kodzie; Kacper wybrał „H i M” i odpowiedział na P31–P38; wszystko frontend, bez zmian w Zod, migracjach, zależnościach i `tokens.ts`). Odpadają: A3 (Gesture Handler w arkuszu, P33 = odłożyć → wpis w `known-limitations.md`) i A5 (tytuły w nagłówku, P34 = zostawić).
- [x] A1. [frontend] (P31-a) `BottomSheet`: zamknąć czy wrócić decyduje rzut pędu, a prędkość palca przechodzi do animacji — skill: apple-design (§5–6), animate, test-driven-development.
  - Pliki: `src/components/BottomSheet.tsx`, nowy `src/components/sheetGesture.ts` (czyste funkcje), `src/components/__tests__/BottomSheet.test.tsx`, nowy `src/components/__tests__/sheetGesture.test.ts`.
  - Zmiana: `projectOffset(offsetDp, velocityDpPerS)` = `offset + (v/1000)·d/(1−d)`, `d = 0.998` (stała z komentarzem „UIScrollView normal deceleration”); `shouldClose(offset, velocity, sheetHeight)` = rzut > ½ zmierzonej wysokości arkusza (przed pomiarem `windowHeight`). Znikają `SWIPE_TO_CLOSE` (60) i `FLICK_VELOCITY_TO_CLOSE` (0,5). `vy` z PanRespondera jest w dp/ms → ×1000. Powrót: `withSpring(0, { ...motion.spring.gentle, velocity })`. Zamknięcie gestem: prędkość z puszczenia (ref ustawiany przed `onClose()`, czytany i zerowany w efekcie `visible=false`) → `progress` przez `withSpring(0, { ...spring.gentle, velocity: −v/travel })` z tym samym callbackiem odmontowania. Zamknięcie przyciskiem X, tłem i Wstecz bez zmian (`withTiming` `sheet.close` 180 + `easeOutStrong`). Reduce motion (`!== false`) bez zmian. `dismissible={false}` → zawsze powrót, także z prędkością.
  - Najpierw testy: `sheetGesture.test.ts`: `projectOffset(40, 0) === 40`; `projectOffset(0, 1000) ≈ 499`; `shouldClose(40, 0, 400) === false`; `shouldClose(20, 1000, 400) === true`; `shouldClose(250, 0, 400) === true`; `shouldClose(150, −800, 400) === false`. `BottomSheet.test.tsx`: puszczenie poniżej progu → `withSpring` z `velocity = vy·1000` i polami `spring.gentle`; flick → `onClose` raz, a po `visible=false` `progress` dostaje `withSpring` z niezerową `velocity`; X → nadal `withTiming(0, { duration: motion.sheet.close })`; reduce motion → brak `withSpring`, offset 0; `dismissible=false` + flick → brak `onClose`, `withSpring` z prędkością; dwa palce → powrót jak dziś. Testy „60 dp zamyka” zmieniają się świadomie (P31) — agent wypisuje je w raporcie, innych asercji nie osłabia.
  - Ręcznie (tester): każdy arkusz (budżet, wydatek, import biletu, avatar, styl wykresu, loty, menu wycieczki): krótki szybki flick zamyka bez szarpnięcia; wolne przeciągnięcie do ⅓ wraca; w dół i z powrotem w górę wraca; Reduce Motion on/off.
- [x] A2. [frontend] (P32-a) `ProfileSetupScreen`: widoczny powód nieprawidłowego nicku — skill: ui-design-critic, test-driven-development.
  - Pliki: `src/features/auth/ProfileSetupScreen.tsx`, `src/features/auth/__tests__/ProfileSetupScreen.test.tsx`. Bez nowych kluczy i18n (`validation.usernameFormat` istnieje).
  - Zmiana: pole nicku pokazuje błąd ze schematu (`parsed.error.issues` dla `username`, przetłumaczony), gdy nick jest niepusty i nieprawidłowy, także dla podpowiedzi z konta. Pusty nick bez błędu. „Nick zajęty” ma pierwszeństwo do czasu pisania (jak dziś). Przycisk zostaje wyłączony (auth-onboarding D4 bez zmian).
  - Najpierw testy: `1abc` → tekst `validation.usernameFormat` przy polu; poprawa na `abc1` → błąd znika; puste pole → brak błędu; nieprawidłowa podpowiedź z `appProviderProfile.read` → błąd od razu; zajęty nick → nadal `auth.profile.usernameTaken`; przycisk wyłączony jak dziś.
  - Ręcznie: `1abc` → błąd pod polem; duża czcionka → błąd się zawija; TalkBack czyta błąd przy polu.
- [x] A4. [frontend] `CoverPicker`: reakcja na naciśnięcie kafla — skill: animate, emil-design-eng, test-driven-development.
  - Pliki: `src/components/CoverPicker.tsx`, `src/components/__tests__/CoverPicker.test.tsx`.
  - Zmiana: `CoverTile` i `GalleryTile` (ten sam rząd) dostają `usePressScale(motion.press.card)` wzorem `SettingsRow` (`SettingsScreen.tsx:43`): handlery na `Pressable`, styl z hooka na `Animated.View` w środku. Obrys zaznaczenia/fokusu i `onLayout` bez zmian.
  - Najpierw testy (mock `usePressScale` jak `SettingsScreen.test.tsx:23-32`): `pressIn` na kaflu presetu i na „Z galerii” → `mockPressIn` z `tokens.motion.press.card`; zaznaczony kafel nadal ma `cover-tile-check` i rolę `radio` z `checked`.
  - Ręcznie: kafle lekko się wciskają; przewijanie rzędu w bok nie zostawia skali.
- [x] A6. [frontend] (P35-a) Kreator: błędy wszędzie po pierwszym „Dalej”, potem na żywo — skill: ui-design-critic, test-driven-development.
  - Pliki: `src/app/trips/new/budget.tsx`, `src/__tests__/app/trips/new/budget.test.tsx`.
  - Zmiana: błąd formatu kwoty dopiero po pierwszym „Dalej” (`submitted &&` w `errorFor`, `budget.tsx:43`); komentarz z nieistniejącym „§10.5” poprawiony.
  - Najpierw testy: `abc` przed „Dalej” → brak `validation.amountInvalid`; po „Dalej” → jest; po poprawie znika na żywo; `budget-summary` nadal ukryte przy nieprawidłowej kwocie.
- [x] A7. [frontend] (P36-a) Baner offline na zakładce Plan na dole, nad główną akcją (jak Home, Wydatki, Profil) — skill: ui-design-critic, test-driven-development.
  - Pliki: `src/features/plan/TripPlanSide.tsx` + jego test (ścieżkę potwierdza explorer przed briefem).
  - Zmiana: baner z góry (`:197`) bezpośrednio nad `AIButton` (albo na dół, gdy przycisku nie ma).
  - Najpierw testy: offline → `OfflineBanner` po treści `plan-side`, przed `AIButton`; online → brak banera.
  - Ręcznie: Plan offline z planem i bez; baner nie zasłania przycisku AI ani pigułki.
- [x] A9. [frontend] (P38-a) Ustawienia: nick i e-mail się zawijają zamiast ucinać (design §3.3) — skill: ui-design-critic, test-driven-development.
  - Pliki: `src/features/profile/SettingsScreen.tsx` (tylko `IdentityBlock` `:234-242`), `src/features/profile/__tests__/SettingsScreen.test.tsx`.
  - Zmiana: bez `numberOfLines={1}` i `ellipsizeMode` przy nicku i e-mailu, tekst wyśrodkowany.
  - Najpierw testy: nick i `settings-email` bez `numberOfLines`; długi e-mail w całości.
  - Ręcznie: e-mail 40+ znaków przy czcionce 1,3× zawija się.
- [x] A8. [frontend] (P37-a, po A9) Ustawienia: błąd wczytania profilu z ponowieniem i powód wyłączonego „Usuń konto” — skill: ui-design-critic, frontend-ui-engineering, test-driven-development.
  - Pliki: `src/features/profile/SettingsScreen.tsx`, `src/features/profile/__tests__/SettingsScreen.test.tsx`, `src/__tests__/app/settings-delete-account.test.tsx`, `src/i18n/locales/pl.json`, `src/i18n/locales/en.json`.
  - Zmiana: `IdentityBlock` przy `myProfile.isError` bez danych pokazuje „Nie udało się wczytać profilu.” / "Couldn't load your profile." i przycisk „Spróbuj ponownie” / "Try again" → `myProfile.refetch()`. Pod wyłączonym „Usuń konto” online, gdy profilu brak po błędzie (nie w trakcie ładowania): „Aby usunąć konto, najpierw wczytaj profil.” / "Load your profile first to delete your account." Offline bez zmian (powód w banerze, P3-a). Klucze np. `settings.profileLoadError`, `settings.retry`, `settings.deleteAccountNeedsProfile`. Komentarz `:211-212` („shows nothing”) zaktualizowany.
  - Najpierw testy: błąd → tekst błędu i przycisk ponowienia; tap → `refetch` raz; ładowanie → skeleton jak dziś, bez błędu i powodu; błąd online → powód pod wyłączonym „Usuń konto”; offline → bez nowego powodu; profil wczytany → żadnej nowej linii; klucze w obu locale.
  - Ręcznie: wejście bez sieci, potem sieć wraca → „Spróbuj ponownie” wczytuje profil; TalkBack czyta powód przy przycisku.
- [x] A10. [orkiestrator] Docs: `decisions.md` (P31–P38), `frontend.md` (BottomSheet: projekcja i prędkość; baner offline na dole nad główną akcją; błędy kreatora po pierwszym „Dalej”), `known-limitations.md` (usunąć wpis o progu flicka 0,5; dopisać „przeciąganie arkusza na wątku JS przez PanResponder — P33, wrócić, jeśli tester zobaczy przycinanie”). Kontrola: grep `SWIPE_TO_CLOSE|FLICK_VELOCITY` w `docs/` = 0.
- Zamknięcie ścieżki A: cve-auditor (bez nowych zależności) → tester (scenariusze ręczne A1–A9, Reduce Motion on/off) → verifier całej gałęzi z CodeRabbit.

Zamknięcie:
- [x] Z1. Docs: `frontend.md` (rozjazdy doc↔kod), `decisions.md` (nowe decyzje ruchu).
- [x] Z2. cve-auditor (pełny audyt; nowa zależność, jeśli P2 = tak) → tester na emulatorze (scenariusze ręczne: każdy krok M przy reduce motion on/off) → verifier całej gałęzi z CodeRabbit.

### Fale (task-planner, 2026-12-02)
- **Fala 1:** U1 (+ jedyny właściciel `src/i18n/*` w tej fali), U2, U3, U4 (+ `Card.tsx`, jeśli `grouped` rysuje ramkę), U5, M1 (jedyny właściciel `tokens.ts` w całym zadaniu). Jeśli P1 = nie, M1 odpada, a M4, M5, M7, M8 i M9 wchodzą do fali 1.
- **Fala 2:** U6 (po U5: `summary.tsx`), M2 (po U4: `SettingsScreen.tsx`), M4, M5, M7 (po M1), M6 (po U3: `ExpensesScreen.tsx`), M8, M9 (właściciel `i18n` w tej fali).
- **Fala 3:** M3 (po M2: `PillNav.tsx`), M10 (po P5; właściciel `i18n`).
- **Fala 4:** M11 (po P2; `expo-haptics` tylko tutaj).
- **Fala 5:** Z1 → Z2.
- **Ścieżka N (task-planner, 2026-12-03):** fala N-1: N1 ‖ N2 (różne pliki, testy w osobnych plikach, bez `tokens.ts`, `i18n`, `jest.setup.ts`), każdy z własnym verifierem, potem pełna bramka. Fala N-2: N3 (docs) ‖ Z2 tester. Fala N-3: verifier całej gałęzi z CodeRabbit. Explorer potwierdził, że innych `Stack` nie ma (layouty: root, `(auth)`, `(drawer)`, `(tabs)`, `trips/new`), a trzy ekrany `fullScreenModal` są tylko w root `_layout.tsx:179-183`. N nie dodaje zależności, więc cve-auditor przed testerem tylko potwierdza dzisiejszy wynik CLEAN.
- **Ścieżka R (task-planner, 2026-12-07):** przed briefami explorer potwierdza ścieżki testów R1–R6, testy konsumentów bez mocka `useReduceMotion` (lub z `null`), testy sprawdzające usuwane tokeny, obsługę `FadeIn.duration().easing()` w mocku Reanimated i odwołania do usuwanych kluczy w `docs/design` / `context/`. Fala R-1: R1 ‖ R2 ‖ R3 ‖ R4 ‖ R6 (R6 jedynym właścicielem `tokens.ts` i testu tokenów; R4 jedynym właścicielem `jest.setup.ts`, jeśli trzeba). Każdy z własnym verifierem, potem pełna bramka. Fala R-2: R5 (po R6). Pełna bramka. Fala R-3: R7 (docs) → Z2: tester na emulatorze (R1–R5 przy Reduce Motion on/off, próg zamykania arkusza) → verifier całej gałęzi z CodeRabbit. Agent edytuje tylko testy z briefu; czerwony test spoza listy → `Status: question`, orkiestrator przydziela go jednemu właścicielowi.
- Przed briefami fal 2–4 explorer ustala brakujące ścieżki: wiersz wydatku, lista przyjaciół i segmentów w kreatorze, ekran końca kreatora, `AISuggestionCard`, wiersze Ustawień. Sprawdza też, czy `Card grouped` ma dziś ramkę i czy U1/U5 potrzebują nowych kluczy i18n.
- Testy ruchu mockują `useReduceMotion` lokalnie. Jeśli potrzebny będzie wspólny helper w `src/test/`, dochodzi mały krok backend w fali 1.
- **Ścieżka A (task-planner, 2026-12-09):** maks. 3 agentów frontend naraz (RAM); agenci odpalają tylko swoje pliki testów (`--maxWorkers=2`), pełny suite + `typecheck` + `lint` jeden naraz po fali; verifierzy równolegle, maks. 2 z pełnym suite. Fala A-1: A4 ‖ A6 ‖ A9. Fala A-2 (sloty zwalniane na bieżąco): A8 (po A9, ten sam plik; jedyny właściciel `i18n`) ‖ A7 (explorer najpierw potwierdza ścieżkę testu) ‖ A1. Fala A-3: A2 (może wejść wcześniej w wolny slot — nie dzieli plików). Potem A10 → zamknięcie.

## Decyzje Kacpra (2026-12-02, „Akceptuję z rekomendacjami”)
- P0: najpierw merge `feature/alpine-redesign` do main, potem `feature/ui-polish-motion` z `origin/main`.
- P1: tak, nowy token `easing.easeOutStrong` `[0.23,1,0.32,1]` (M1).
- P2: tak, `expo-haptics` (M11).
- P3: zakaz fade’u ze skeletonu w treść (D3) zostaje.
- P4: SegmentedControl bez animacji wskaźnika; `frontend.md:60` do poprawy w Z1.
- P5: tak, jedna animacja radości po utworzeniu wycieczki (M10). Asset do ustalenia z Kacprem przed falą 3.
- P6: `PlaceCard` dostaje ikonę-strzałkę zamiast „Otwórz mapy”, karta nie staje się przyciskiem.
- P7 (U4, 2026-12-02): `Card grouped` się nie nadaje: dokłada padding i `gap`, a do tego wciśnięty wiersz (`surfaceSecondary`) zlewa się z tłem karty. `SettingsGroup` zostaje własnym `View` w stylu grouped: `surfaceSecondary`, bez ramki, `card.radius`, `overflow: 'hidden'` [E1]. Wciśnięty `SettingsRow` → `surfaceTertiary`. `Card.tsx` bez zmian.
- P8 (U1, 2026-12-02): pusty stan Planu bez wycieczki też naprawiamy w tym zadaniu (krok U1b), wzorem Wydatków.
- P9 (2026-12-02): Plan nie ma drogi do szuflady wycieczek (swipe tylko na Home). Przycisk menu dodajemy tylko w pustym Planie (bez wycieczki), Plan z wycieczką bez zmian.
- P10 (2026-12-02): usuwamy `EmptyScreen` i `nav.comingSoon` (martwe po U1b).
- P11 (2026-12-03, M9): `FriendCodeBox` nie ma kopiowania (tylko Udostępnij). Kacper: dodać kopiowanie — przycisk Kopiuj + `expo-clipboard` (nowa zależność, najpierw cve-auditor) + ikona → ptaszek 160 ms, powrót po `copyFeedback`.
- P12 (2026-12-03, M5): `StepIndicator` to kółka + linie, nie pasek. Przy przejściu dalej linia wypełnia się od lewej (`scaleX` nakładki, 220 ms, `easeOutStrong`), nowe aktywne kółko scale 0.9→1. `Stepper` bez zmian.
- P13 (2026-12-03, M6): karty `FriendCard` animujemy przy zmianie licznika towarzyszy (wejście/wyjście + `layout`), jak wiersze wydatków i segmenty lotu.
- Explorer (2026-12-03): kwoty w U6 już są tabularne (`numericLarge`) — U6 = tylko `ProfileScreen.tsx:240` `borderWidth: 1` → `components.card.borderWidth`. Komentarz w `summary.tsx` poprawia M2 (jedyny właściciel `summary.tsx` w fali 2).

## Decyzje Kacpra (2026-12-07, ścieżka R)
- Zakres: wszystkie siedem punktów przeglądu ruchu. Plan ścieżki R zaakceptowany 2026-12-07 („Akceptuję”).
- P23: szuflada (`react-native-drawer-layout` 4.2.12, `Drawer.native.tsx:207` ma na sztywno `reduceMotion: ReduceMotion.Never`, brak opcji w expo-router/react-navigation) — zostaje bez zmian, tylko wpis w `known-limitations.md`. Bez `pnpm patch`.
- P24: nieużywane tokeny ruchu usuwamy; `imageTransition` dostaje 220 ms i obrazy z niego korzystają.
- P25 (2026-12-07): `easing.easeOut` i `easing.emphasis` zostają — są w tabeli krzywych systemu Alpine Origin (`context/design-context.md:1477`, `docs/design/DESIGN.md:1424`). R6 usuwa tylko `aiIconRotation`, `reorderLift`, `press.heroImage`, `welcomeRevealed.itemDuration`.
- Do sprawdzenia na urządzeniu (bez zmiany liczb w ciemno): próg szybkiego ruchu zamykającego arkusz `FLICK_VELOCITY_TO_CLOSE = 0.5` dp/ms (Emil podaje ok. 0,11).
- Zębatka na Discover (2026-12-07): nakładka narzędzi Expo Go, nie kod aplikacji — bez zmian.

## Decyzje Kacpra (2026-12-09, po testerze Z2)
- Zakres: kończymy Z2 animacji; import biletów (krok 10) poza tym zadaniem.
- P26: Wstecz w trakcie zapisu wycieczki jest zablokowany (nie anuluje zapisu) → krok F4. Po zapisie bez zmian: nakładka M10 i przejście na Home.
- Drobne ustalenia testera (daty nagłówka 28–29 gru, logi `KeyboardControllerModule`) poza zakresem ruchu — nie ruszamy w tym zadaniu.
- Kolejność: F4 → agent frontendu → verifier → commit; potem Z2: tester powtarza tylko scenariusz S7 (Wstecz w trakcie spinnera, Reduce Motion on/off; cve-auditor przed testerem — lockfile bez zmian) → verifier całej gałęzi z CodeRabbit → PR. Jeden krok, więc bez fal równoległych.

## Decyzje Kacpra (2026-12-09, nowa animacja „wycieczka utworzona”, skill animate)
- P27: zamiast M10 (kółko `primary` + kropki): obwódka kółka się rysuje → wypełnia na zielono (`semantic.success`) → rysuje się ptaszek → z kółka wychodzi napis „Podróż utworzona” (krok M12). Zastępuje kolor i kropki z P17; nadal tylko Reanimated + `react-native-svg`, bez Lottie i nowych zależności.
- P28: ekran widoczny 2,4 s (`tripCreatedHold` 1000 → 2400; zastępuje „ok. 1 s” z P18).
- P29: kropki usunięte.
- P30: wibracja sukcesu w chwili rysowania ptaszka (przy reduce motion od razu).
- Po M12: docs `decisions.md` (P5/P17/P18 → P27–P30, czas 2,4 s) i tester tylko S7 (nakładka przy Reduce Motion on/off), potem verifier całej gałęzi.

## Decyzje Kacpra (2026-12-09, audyt designu, ścieżka A)
- Zakres: poprawki H i M z audytu `emil-design-eng` + `apple-design`; drobiazgi (L) poza zakresem. Gałąź: zostajemy na `feature/ui-polish-motion` (audyt był na jej kodzie).
- P31-a: arkusz — rzut pędu decyduje o zamknięciu (próg ½ wysokości), prędkość palca przechodzi do powrotu i do zamknięcia; X, tło i Wstecz dalej 180 ms → A1.
- P32-a: nieprawidłowy nick — błąd ze schematu pod polem, przycisk zostaje wyłączony (auth-onboarding D4 bez zmian) → A2.
- P33-b: Gesture Handler w arkuszu odłożony; wpis w `known-limitations.md` (A10).
- P34-a: tytuły ekranów zostają jak są (h1 w treści Edycji profilu i Odkrywaj).
- P35-a: kreator pokazuje błędy po pierwszym „Dalej”, potem na żywo → A6.
- P36-a: baner offline na dole nad główną akcją; zmienia się tylko Plan → A7.
- P37-a: teksty błędu profilu i powodu przy „Usuń konto” jak w A8.
- P38-a: nick i e-mail w Ustawieniach się zawijają → A9.

## Dziennik postępu
- 2026-12-02: audyt UI i inwentarz ruchu (explorer ×2). Plan szkicowy.
- 2026-12-02: #57 zmergowany, gałąź `feature/ui-polish-motion` z `origin/main`. `Card grouped` już nie ma ramki — U4 nie rusza `Card.tsx`. Start fali 1 (U1–U5, M1).
- 2026-12-02: M1 gotowe — `easing.easeOutStrong` `[0.23,1,0.32,1]`, `spring.gentle` `{ damping 28, stiffness 180, mass 1, overshootClamping }` (nadkrytyczne tłumienie, bez bounce). Verifier PASS.
- 2026-12-02: U2 gotowe — body i „konto usunięte” na zdjęciu Welcome w `neutral[0]` nad `imageScrims.hero`. Verifier PASS.
- 2026-12-02: U1 gotowe (skeleton przy ładowaniu, `trips.loadError` + `trips.retry` przy błędzie). Verifier PASS.
- 2026-12-02: U5 gotowe (chevron `IconButton` na kaflach podsumowania, cały kafel pressable; strzałka `ArrowUpRight` w `PlaceCard`, karta nie jest pressable). Verifier PASS. Do późniejszych kroków: kafel podsumowania nie ma feedbacku wciśnięcia (→ M2); komentarz `summary.tsx:88-89` wspomina „Zmień” (→ U6). Klucz `newTrip.summary.change` zostaje, bo używa go `CurrentTrip.tsx:727`.
- 2026-12-02: U3 — verifier FAIL (podwójny padding w `Card grouped`: 16 + 12 dp, B2). Odesłane do poprawki.
- 2026-12-02: U3 poprawione (wewnętrzny `View` bez paddingu, wcięcie = `card.padding`). Verifier PASS.
- 2026-12-02: U1b gotowe (Plan bez wycieczki = pusty stan jak w Wydatkach, `PrimaryButton` → `/trips/new`). Verifier PASS. Skutek: `EmptyScreen` i `nav.comingSoon` są martwym kodem po naszej zmianie → do usunięcia (U1c).
- 2026-12-02: U1c gotowe (menu w pustym Planie → `openDrawer()`; usunięte `EmptyScreen` + test i `nav.comingSoon`). Verifier PASS.
- 2026-12-02: U4 gotowe wg P7 (`SettingsGroup` = `surfaceSecondary`, bez ramki, `card.radius`, `overflow: hidden`; wciśnięty wiersz `surfaceTertiary`). Verifier PASS. Do testera: dzielnik w jasnym motywie słabo widoczny na nowym tle (#E6ECE7 na #EEF2ED); w ciemnym dzielnik = kolor wciśniętego wiersza.
- 2026-12-03: domknięcie fali 1 — `tabs.test.tsx` (2 testy) zaktualizowane do P8 (pusty stan zamiast „coming soon”, plus asercja braku starego zdania). Pełna bramka: jest 264/264 suite, 5502/5502 testów, typecheck i lint zielone. Verifier PASS. Fala 1 zamknięta.
- 2026-12-03: U6 gotowe (`ProfileScreen.tsx:240` → `components.card.borderWidth`, test czyta źródło, bo wartość tokenu = 1). Verifier PASS. Uwaga: globalnego testu „no-raw-number” nie ma, jest tylko `no-hex.test.ts` (kolory) — sformułowanie w sekcji Testy do poprawy w Z1.
- 2026-12-03: P14 (Kacper): nowy token `motion.enterScale = 0.9` (krok M1b) dla wejść skalą w M4 (ptaszek), M5 (kółko), M9 (ikona po skopiowaniu; agent dał 0.8 → ujednolicamy do tokenu).
- 2026-12-03: P15 (Kacper): M9 dostaje też widoczny toast wg designu (krok M9b).
- 2026-12-03: P16 (Kacper): kolejne kopiowanie przy widocznym toaście „Skopiowano kod” liczy czas od nowa (pełne `copyDuration` od ostatniego kopiowania), tak jak ptaszek — toast i ptaszek znikają razem.
- 2026-12-03: P17 (Kacper, M10): animacja „wycieczka utworzona” tylko na Reanimated — rysujący się ptaszek w kółku z lekkim „pyknięciem” + kilka kropek `primary` rozchodzących się na boki, ~600–800 ms, tokeny Alpine; bez nowego pliku Lottie i bez nowej zależności; reduce motion: samo przenikanie.
- 2026-12-03: P18 (Kacper, M10): animacja jako pełnoekranowa nakładka na ekranie podsumowania kreatora po udanym zapisie — ptaszek + kropki + napis „Podróż utworzona” / „Trip created”; po ok. 1 s kreator sam się zamyka (`dismissTo`, jak dziś, z zachowaniem parametru `coverUploadFailed`). Dziś po zapisie nie ma żadnego komunikatu sukcesu (explorer: `summary.tsx:65-69`, `98-112`).
- 2026-12-03: M8 gotowe (Snackbar na Reanimated: wjazd/wyjazd o własną wysokość + opacity, `standard` + `easeOutStrong`; reduce motion natychmiast; poprawka wyścigu `clearIfHidden`). Verifier PASS z 2 uwagami minor → M8b.
- 2026-12-03: M2 gotowe (press scale: SegmentedControl + PillNav `press.chip`, TripRow/SettingsRow/kafel podsumowania `press.card`, AISuggestionCard `press.ai`; komentarz „Zmień” w `summary.tsx` poprawiony). Pierwszy verifier FAIL (flex: 1 w kolumnie → zapaść wysokości segmentu, re-indent), po poprawce PASS. Tester: wysokość segmentów 44 dp.
- 2026-12-03: M8b gotowe (wejście startuje dopiero po `onLayout` z wysokością > 0; testy przypinają translateY = wysokość). Verifier PASS. M4 i M6: verifier FAIL, poprawki u agentów (M4: heurystyka czasu + worklet; M6: wewnętrzne `skipExiting` wyłączało wyjście wiersza).
- 2026-12-03: M4 gotowe po poprawce (zaznaczenie zawsze `duration.fast`; wciśnięcie = osobna warstwa `surfaceTertiary` na `duration.instant`; `ease` jako `worklet`; ptaszek `enterScale`→1). Verifier PASS. Tester: brak crasha UI-thread przy chipach/checkboxach, etykieta chipa nad warstwą wciśnięcia.
- 2026-12-03: M6 — 2. verifier FAIL: `look` w `rowMotion.ts` bez `worklet` (crash UI-thread na urządzeniu); podwójny ruch, gdy znika cała karta dnia (wiersz + karta) → wiersz dostaje `exiting` tylko, gdy dzień ma > 1 wiersz (karta zabiera ostatni wiersz). M9 — verifier FAIL (powtórne tapnięcie cofało ptaszek za wcześnie; ptaszek przy nieudanym zapisie) → poprawione, ponowna weryfikacja.
- 2026-12-03: M6 — poprawki 2. rundy gotowe (`look` z `worklet`; wiersz bez własnego `exiting`, gdy dzień ma 1 wiersz; nowy test na ten przypadek, widziany na czerwono) → 3. weryfikacja. M9 — 2. verifier FAIL: `.then` po `setStringAsync` bez strażnika odmontowania (ogłoszenie „Skopiowano kod” i nowy timer po wyjściu z ekranu) → poprawka `mounted` ref + test, potem ponowna weryfikacja. Tester: brak crasha przy dodaniu/usunięciu wydatku; ostatni wydatek dnia znika razem z kartą jako jedna całość.
- 2026-12-03: M5 gotowe (P12: nakładka linii `scaleX` 0→1 od lewej, kółko `enterScale`→1, `duration.standard` + `easeOutStrong`; wstecz, pierwszy render i reduce motion bez animacji). Verifier PASS. Tester: `transformOrigin` po lewej na urządzeniu, wygląd linii w obu motywach.
- 2026-12-03: M9 gotowe po 3. weryfikacji (PASS): `expo-clipboard ~58.0.4` (cve-auditor przed dodaniem), przycisk Kopiuj → ptaszek `enterScale`→1 na `duration.fast`, powrót po `copyFeedback` z ponownym uzbrojeniem timera, nic przy nieudanym zapisie i po odmontowaniu. Uwaga verifiera (minor): `mounted` nie wraca na `true` przy StrictMode (mount→cleanup→mount) — poprawka wchodzi do M9b (i tak dotyka `FriendCodeBox`), wzór z `TicketImportSheet.tsx:87`. Tester: przebudowa dev builda (moduł natywny `expo-clipboard`).
- 2026-12-03: M6 gotowe po 3. weryfikacji (PASS): `rowMotion` (wejście/wyjście opacity + `addRowOffset`, `LinearTransition`; reduce motion: tylko opacity ≤ `reducedMaxDuration`), wszystkie funkcje w workletach z `worklet`; wiersz bez własnego `exiting`, gdy dzień ma 1 wiersz; `LayoutAnimationConfig skipEntering` (bez `skipExiting`). Drobne uwagi bez blokady: wcięcie propsów wiersza w `ExpenseTimeline.tsx:101-106`; spy `LayoutAnimationConfig` w 3 testach czyszczony, ale nie przywracany; usunięcie naraz wszystkich wierszy dnia wielowierszowego nakłada ruch wierszy i karty (rzadkie). Tester: cel przewijania do błędu na locie obejmuje teraz etykietę przesiadki.
- 2026-12-03: M9b — verifier FAIL: toast nachodzi na baner offline na Profilu (kopiowanie działa offline); powtórne kopiowanie nie przedłużało toastu (→ P16); fake timers w teście bez zabezpieczenia; brak dowodu red dla testu StrictMode. Wraca do agenta.
- 2026-12-03: M7 gotowe (PASS): `BottomSheet` na Reanimated — otwarcie `sheet.open` 220 ms, zamknięcie `sheet.close` 180 ms, `easeOutStrong`; puszczenie poniżej progu → `withSpring(0, spring.gentle)` bez odbicia; scrim idzie z `progress`; reduce motion: tylko opacity ≤ `reducedMaxDuration`; `scheduleOnRN` zamiast `runOnJS`, bez obejść pod mock w kodzie. Drobne: wcięcie stylu arkusza ~127-143; brak testu opacity scrimu. Tester: odczucie przeciągania i sprężyny na urządzeniu.
- 2026-12-03: M9b gotowe po 2. weryfikacji (PASS): toast „Skopiowano kod” na `copyDuration`, `announce={false}` (ogłasza tylko `FriendCodeBox`, raz na kopiowanie), każde kopiowanie odnawia czas bez ponownego wjazdu (P16, `restartKey`), offline toast nad zmierzonym banerem; poprawka StrictMode w `FriendCodeBox`. Po PASS jeszcze jedna poprawka z uwagi verifiera: online `bottomOffset = clearance - insets.bottom` (wcześniej inset liczony 2×, toast ~34 dp za wysoko) — test widziany na czerwono (164 vs 130). `Snackbar` ma nowe opcjonalne propsy `duration`, `announce`, `restartKey` → Z1 (`frontend.md`).
- 2026-12-03: pełna bramka po fali 2: typecheck i lint zielone; jest 5551/5552 — 1 regresja M9b w `src/__tests__/app/profile.test.tsx` (test pulsu szkieletu D20 łapie 3 dodatkowe `withTiming(0)` z nowego toastu/kopiowania na Profilu). Poprawka przyczyny w kodzie (komponent w spoczynku nie startuje animacji na mount), bez osłabiania testu → potem verifier i ponowna pełna bramka.
- 2026-12-03: regresja naprawiona (PASS): `Snackbar` ukryty i bez treści (`gone`) ustawia `progress` na 0 bez `withTiming`; wyjazd z tekstem na ekranie bez zmian; test D20 niezmieniony i zielony; nowy test Snackbara widziany na czerwono.
- 2026-12-03: fala 2 zamknięta — pełna bramka zielona: jest 267/267 zestawów, 5553/5553 testów; typecheck i lint exit 0.
- 2026-12-03: fala 3 start — M3 u agenta frontend (skill `animate`); M10 po P17 — explorer sprawdza obecny koniec kreatora przed briefem. Do Z1: `frontend.md:62` nadal wymienia usunięty `EmptyScreen` (P10).
- 2026-12-03: M3 gotowe (PASS): rośnie tylko nowo aktywna zakładka — ikona z tłem i etykieta `scale` `enterScale`→1 na `duration.standard` + `easeOutStrong`; opuszczana zakładka, pierwszy render i reduce motion bez animacji. Doprecyzowanie względem opisu kroku: bez zmiany opacity etykiety (nieaktywne etykiety muszą być widoczne) i bez przesuwanego wskaźnika (tło przełącza się od razu, animuje się tylko `transform`). Drobne luki w testach: brak asercji wartości startowej i stanu reduce motion `null`. Tester: odczucie na urządzeniu, brak przycięcia etykiet przy dużej czcionce.
- 2026-12-03: M10 gotowe (PASS): `TripCreatedOverlay` w `Modal` (zasłania nagłówek, blokuje wstecz — inaczej cofnięcie w trakcie przerywało zamknięcie i groziło duplikatem wycieczki); kółko `enterScale`→1, rysowany ptaszek (`react-native-svg`, już w projekcie), 8 kropek `primary`, napis `newTrip.summary.created`; po `motion.tripCreatedHold` (1000, nowy token) `dismissTo` jak wcześniej z `coverUploadFailed`; reduce motion (true/null): samo przenikanie; ogłoszenie raz. Ruch ~580 ms (akceptuję jako „ok. 600”). Tester: blokada wstecz/swipe na urządzeniu, wyśrodkowanie kropek, brak duplikatu przy szybkim podwójnym tapnięciu. Przed PR: porównać `package.json` z `origin/main` (verifier widział różnice względem lokalnego `main`).
- 2026-12-03: fala 3 zamknięta — pełna bramka zielona: jest 268/268 zestawów, 5566/5566 testów; typecheck i lint exit 0. Fala 4 (M11): najpierw cve-auditor dla `expo-haptics`.
- 2026-12-03: M11 gotowe (PASS): `expo-haptics ~58.0.8` (cve-auditor czysty dla wszystkich wersji, bez zależności przechodnich; mock w `jest.setup.ts`); `src/hooks/haptics.ts` (`selection`/`success`/`warning`, fire-and-forget, odrzucenia połykane); haptyka: przełączenie chipa (selection), utworzenie wycieczki i dodanie nowego wydatku (success; edycja bez haptyki), potwierdzenie destrukcyjne (warning). Tester: przebudowa dev builda; fizyczny telefon (emulator nie wibruje).
- 2026-12-03: Z2 — cve-auditor pełny audyt: CLEAN dla runtime (0 EXISTS/UNKNOWN; `expo-clipboard` i `expo-haptics` bez zgłoszeń). 30 zgłoszeń tylko w narzędziach dev/build (Expo CLI, Metro, Jest: cross-spawn, ws, node-forge, terser, glob, minimatch) — NOT AFFECTED; uwaga: przy testach na urządzeniu Metro w zaufanej sieci, bez `--tunnel`.
- 2026-12-03: Z1 gotowe: `frontend.md` (PillNav przepisany wg kodu — bez przesuwanego wskaźnika, etykiety zawsze widoczne, wzrost M3; Snackbar, BottomSheet, ConfirmDialog `duration.standard`, Chip, StepIndicator, FriendCodeBox, nowy punkt o helperach ruchu/haptyce/`TripCreatedOverlay`; ekran Plan bez trip), `overview.md` (EmptyScreen usunięty, mock `expo-haptics`, nowe moduły natywne, `TripCreatedOverlay`), `flows/features/pill-navigation.md`, `commands.md` (zależności), `decisions.md` (wpis ui-polish-motion P0–P19). Poprawione sformułowanie o teście no-hex w sekcji Testy. Nie ruszane (przed tą gałęzią, poza zakresem): `frontend.md` nadal podaje nieistniejący token `motion.microinteraction.skeletonPulse` dla `SkeletonBlock`.
- 2026-12-03: Z2 — tester: jedyne urządzenie to telefon Kacpra (CPH2699, Android 16, Expo Go, Metro w sieci lokalnej); zatrzymany na logowaniu — sprawdzony tylko U2 (tekst na zdjęciu czytelny), w logcat brak crashy. Jedno stuknięcie otworzyło wybór konta Google — zamknięte wstecz, nic nie wybrano. P19 (Kacper): loguje się sam na telefonie, tester kontynuuje tam (też haptyka M11); tester może włączyć „Usuń animacje” na rundę reduce motion i potem przywrócić.
- 2026-12-03: fala 2 — gotowe do weryfikacji: M2, M4, M5, M6, M8, M9. M4: kolory przez `withTiming` zamiast `interpolateColor` (akceptowane); wciśnięcie chipa ma iść na `duration.instant` (poprawka w toku). M6: test ExpenseTimeline napisany po kodzie — agent dowodzi red na starym kodzie. M6/P13: karty przyjaciół animują się tylko, gdy licznik zmienia się przy zamontowanym ekranie przyjaciół (licznik jest na kroku lotów) — do sprawdzenia przez testera.

- 2026-12-03: Kacper: kontynuacja planu + animacje nawigacji i przejść między ekranami (skill `animate`). Przegląd ustaleń `ui-design-critic`: U1–U6 zamknięte; świadomie zostawione: karta outlined, licznik „X z 4”, h1 na Profilu, baner Go PRO, P3, P4, P7; ok. 20 plików nieprzeczytanych w audycie (bez zgody nie poszerzamy). Nowa ścieżka N1–N3 (pytania P20–P22). Z2 nadal otwarte (tester zatrzymany).
- 2026-12-03: Kacper: „Akceptuję z rekomendacjami” → P20 (a) przenikanie zakładek 160 ms, P21 (a) wspólne `slide_from_right`, P22 (a) reduce motion = sama opacity (`null` = brak reduce motion). Start fali N-1: N1 ‖ N2 u agentów frontend.
- 2026-12-03: N1 gotowe (PASS): zakładki `animation: 'fade'` + timing `transitionSpec` (`duration.fast`, `Easing.bezier(...easeOutStrong)` z `react-native`, bo przejście zakładek idzie na `Animated`); reduce motion `=== true` → `reducedMaxDuration`. Verifier potwierdził w vendorowanym bottom-tabs, że `fade` = sama opacity, a `transitionSpec` jest używany. Uwaga minor: test easingu `expect.any(Function)` → doprecyzowanie (spy `Easing.bezier`) u agenta.
- 2026-12-03: N1 domknięte: test easingu sprawdza `Easing.bezier` wywołany z `...motion.easing.easeOutStrong` (widziany na czerwono przy `easeOut`).
- 2026-12-03: N2 gotowe (PASS): root, `(auth)`, `trips/new` → `slide_from_right` (na iOS = domyślny push, gest wstecz zostaje); `avatar`, `pro-welcome`, zdjęcia → `slide_from_bottom` przy `fullScreenModal`; reduce motion → `'fade'`. Uwagi verifiera: natywny `'fade'` na iOS trwa domyślnie 500 ms (dłużej niż §7.3 ≤120 ms; P22 to przyjęło, do oceny testera); przełączenie logowanie ↔ aplikacja też wjeżdża z prawej (tester); test nie sprawdza zachowania opcji nagłówka.
- 2026-12-03: N3 gotowe: `decisions.md` (P20–P22), `frontend.md` (przejścia nawigacji), `pill-navigation.md:5` (bez przesuwanej kapsuły).
- 2026-12-03: fala N-1 zamknięta — pełna bramka zielona: jest 271/271 zestawów, 5589/5589 testów; typecheck i lint exit 0. Zostaje Z2 (tester na telefonie z rundą N1/N2, potem verifier całej gałęzi).

- 2026-12-07: ścieżki R i F zamknięte. Każdy krok: agent frontendu (test najpierw) → verifier PASS → commit: R4 `a268571`, R1 `707e806`, R6 `9886bea`, R5 `3d8b163`, F3 `108e9b3`, F2 `0c8df08`, F1 `2f3cca4`, R3 `a5e5dcd` (po FAIL: usunięty reset w Snackbarze; decyzja orkiestratora — brak mignięcia, testy M8/M8b zmieniają tylko przygotowanie, asercje bez zmian), R2 `da2b423`. R7: `frontend.md`, `decisions.md`, `known-limitations.md` (szuflada P23, przesunięcie kwot w BudgetSheet przy usunięciu osoby, próg flicka arkusza). Końcowy verifier gałęzi sprzed R/F: FAIL (BudgetSheet crash → F1); CodeRabbit objął tylko `src/features` i `src/components` (limit 150 plików).

- 2026-12-07: Z2 — cve-auditor pełny audyt: CLEAN. 33 zgłoszenia `pnpm audit` tylko w narzędziach dev/build (te same co 2026-12-03, lockfile bez zmian) — NOT AFFECTED. Edge Functions na prośbę Kacpra doczytane osobno (OSV `/v1/query` + GitHub Advisory): unpdf 2.1.0, zxing-wasm 3.1.7, supabase-js ^2.117.2 (2.120.0), zod ^4.6.6 (4.6.7) — NOT AFFECTED.

- 2026-12-07: Z2 — tester na emulatorze (Medium Phone API 37, Android 17, Expo Go, Metro 8081 przez `adb reverse`), Reduce Motion emulowane skalami animacji = 0 (potem przywrócone na 1). Wynik: FAIL (1 poważny). Bez zastrzeżeń (stan końcowy, bo zrzuty ekranu nie mierzą czasu ruchu): zakładki i naciśnięcie (S1), wydatki dodaj/edytuj/usuń (S3), arkusz budżetu (S4), kopiowanie kodu + toast (S5), chipy i stepper (S6), SegmentedControl (S10), okładka (S11). Brak crasha aplikacji w logcat. Nieprzetestowane: S2 przełączenie logowanie↔aplikacja i S9 Welcome (wymaga wylogowania, P19), S8 generowanie planu (wymaga AI), M11 haptyka (emulator), F1 (dodanie towarzysza przy otwartym arkuszu) i próg flicka arkusza — brak dowodu w raporcie. Ustalenia: (1) **poważny** — Wstecz w trakcie spinnera „Utwórz wycieczkę” cofa kreator do Budżetu, a wycieczka i tak zapisuje się w tle (nakładka M10 blokuje Wstecz dopiero po zapisie); (2) drobny — nagłówek Home/podsumowania „28–29 gru” przy wylocie 27 gru i powrocie 29 gru (poza zakresem ruchu); (3) drobny — logi Expo Go `KeyboardControllerModule`, bez crasha. Dane testowe usunięte. Z2 otwarte do decyzji Kacpra.

- 2026-12-09: F4 gotowe — `usePreventRemove(createTrip.isPending)` w `summary.tsx`; test „blokuje Wstecz w trakcie zapisu” widziany na czerwono (oczekiwano `/trips/new/summary`, było `/trips/new` — hipoteza potwierdzona), drugi test: Wstecz działa przed zapisem i po błędzie. Pełna bramka: 272 zestawy, 5684 testy, typecheck i lint zielone. Verifier PASS. Commit `10c8d5c`.

- 2026-12-09: Z2 — cve-auditor: CLEAN (lockfile bez zmian od `9d28e4b`, te same 33 zgłoszenia narzędzi dev — NOT AFFECTED; Edge Functions bez zgłoszeń OSV). Tester S7-back na emulatorze (API 37), Reduce Motion off i on: PASS — Wstecz w trakcie zapisu nie cofa, brak dialogu, nakładka, Home, dokładnie jedna wycieczka na próbę; regresje: Wstecz przed zapisem i po błędzie zapisu wraca do Budżetu. Logcat bez błędów aplikacji. Dane testowe usunięte, ustawienia emulatora przywrócone.
- 2026-12-09: audyt designu (`emil-design-eng` + `apple-design`, explorer ×2, Haiku) → planner zweryfikował 9 ustaleń → task-planner fale → Kacper: P31–P38. Ścieżka A zapisana, czeka na akceptację.
- 2026-12-09: fala A-1/A-2 — A6 PASS (`b95d8ed`); A7 PASS (`416bc04`; baner dostaje `gap` panelu = 16 dp zamiast 12 dp slotu z Home/Wydatków — do oceny przez testera); A4 FAIL → poprawka → PASS: `onLayout` przeniesiony z `Pressable` na `Animated.View` (bezpośrednie dziecko ScrollView), inaczej x zaznaczonego kafla = 0 i rząd nie przewija się do niego (ta sama klasa błędu co F2).

- 2026-12-09: M12 gotowe — 1. verifier FAIL (testy nie sprawdzały kolejności i czasów; animacja kluczowana na `reduceMotion` mogła się pominąć po zmianie null→false) → poprawki: test pełnej sekwencji z tokenów, stan startowy, reduce motion (true/null), decyzja raz przy montażu. Agent zawiesił się po poprawkach (czekał na nieistniejący proces) — zatrzymany przez orkiestratora; bramka uruchomiona przez orkiestratora: typecheck, lint, 273 zestawy / 5716 testów zielone. Ponowny verifier PASS. Kontrast ptaszka `onPrimary`: 5,31:1 (jasny), 8,26:1 (ciemny). Commit `61c9c9a`. Docs: `decisions.md`, `frontend.md`. Uwaga verifiera: ostrzeżenie Jest „worker failed to exit gracefully” przy całym `src/features/trip-create` pochodzi prawdopodobnie z `TicketImportSheet.test.tsx` (poza tą gałęzią, niepotwierdzone).

- 2026-12-09: Z2 — cve-auditor: CLEAN (bez zmian od `10c8d5c`). Tester M12 na emulatorze (API 37, nagranie ekranu 10 kl./s): PASS w jasnym i ciemnym motywie, Reduce Motion off i on. Kolejność obwódka → wypełnienie → ptaszek → napis, bez kropek; ciemny motyw: jasnozielone kółko, ciemny ptaszek; Reduce Motion: od razu stan końcowy; widoczność ok. 2,4–2,6 s (z przenikaniem); Wstecz na nakładce nic nie robi. Uwagi: (1) zmiana skal animacji działa dopiero po ponownym uruchomieniu Expo Go (Reduce Motion czytane przy starcie — poza zakresem, do decyzji); (2) litera „r” w polu tekstowym przeładowała JS w Expo Go (skrót dev, nie aplikacja). Sprzątanie niepełne: 6 testowych wycieczek „Warsaw → London” na koncie testowym — pętla usuwania zablokowana przez uprawnienia, Kacper usuwa ręcznie.

- 2026-12-09: Z2 zamknięte — verifier całej gałęzi (Sonnet 5.5) PASS: typecheck, lint, 273 zestawy / 5716 testów; F1, F4, M12 potwierdzone w kodzie; zależności tylko `expo-clipboard`, `expo-haptics`. CodeRabbit (osobno `src/app`, `src/hooks`, `src/theme` — limit 150 plików przy 193 w gałęzi): 3 pytania, wszystkie odrzucone (bez wady). Nieobjęte CodeRabbitem po R/F/F4/M12: `src/features`, `src/components`, `src/i18n`, `src/providers`, testy. Do decyzji później: Reduce Motion czytane tylko przy starcie; `=== true` w przejściach stosu, `AnimatedSplash`, `SkeletonBlock`, `PlanWizard`, `BoardingPassScanner` (celowo — nie jednorazowe wejścia).

## Ryzyka i otwarte pytania
- **P20 zmiana zakładki:** (a) przenikanie 160 ms (rekomendacja: zmiana co kilka sekund, więc ledwo widoczne; to tylko usuwa „mignięcie” treści); (b) `'shift'`, czyli przesunięcie w bok zgodnie z kolejnością w pigułce (wyraźniejsze, przy dziesiątkach zmian dziennie męczy); (c) zostawić natychmiastową zmianę.
- **P21 przejścia w stosie:** (a) wspólne `slide_from_right` na iOS i Androidzie (rekomendacja: ta sama mapa przestrzenna na obu platformach, przejście natywne na UI thread); (b) zostawić domyślne przejścia platformy (na Androidzie 16 to Materialowe zanikanie ze skalą, bez kierunku).
- **P22 reduce motion w nawigacji:** (a) sama opacity: zakładki ≤ `reducedMaxDuration`, stos `'fade'` (rekomendacja, zgodne z §7.3 i resztą M); (b) `'none'`, czyli natychmiast. Uwaga: dla natywnego `'fade'` nie da się wymusić 120 ms, bo czas ustala platforma. Dopóki system nie odpowie (`null`), traktujemy to jak brak reduce motion (`=== true`, jak większość komponentów). Stan `null` trwa tylko przy starcie aplikacji.
- Ryzyko N: przejścia natywne (`react-native-screens`) i `transitionSpec` zakładek w Jest sprawdzamy tylko jako opcje. Odczucie, gest wstecz na iOS i brak migotania przy przełączaniu grup chronionych (logowanie → aplikacja) ocenia tester na urządzeniu.
- **P0 gałąź:** reguła mówi „nowa gałąź z `origin/main`”, ale `feature/alpine-redesign` ma 87 commitów, których nie ma na main. Gałąź z main nie miałaby redesignu, który audytowałem. Opcje: (a) najpierw zmergować alpine-redesign, potem `feature/ui-polish-motion` z main (rekomendacja); (b) gałąź z `feature/alpine-redesign` jako wyjątek.
- **P1 easing:** obecny `easing.easeOut` `[0,0,0.58,1]` to słaby CSS ease-out. `animate` wymaga mocniejszego `[0.23,1,0.32,1]`. Dodać nowy token (M1) czy zostać przy obecnych? Rekomendacja: dodać.
- **P2 haptyka:** `expo-haptics` to nowa zależność (design §7.2 wspomina haptykę przy chipach). Dodać? Rekomendacja: tak; to najtańszy sposób, żeby apka „ożyła”.
- **P3 skeleton → treść:** decyzja D3 (`decisions.md:41`) zakazuje fade’u z skeletonu w treść. `animate` zaleca tu crossfade (zapobieganie skokowi). Zostawić zakaz czy zmienić decyzję? Rekomendacja: zostawić.
- **P4 SegmentedControl:** `frontend.md:60` (D7) opisuje przesuwany wskaźnik, a decyzja 2026-11-07 mówi „przełącznik Plan/Discover bez animacji”. Która wersja obowiązuje? Rekomendacja: bez animacji (nowsza decyzja), poprawić `frontend.md`.
- **P5 delight:** czy chcesz jeden moment „radości” (np. Lottie/konfetti po utworzeniu wycieczki)? Jeśli tak, potrzebny jest asset. Rekomendacja: tak, tylko tam.
- **P6 PlaceCard:** karta ma już inne akcje, więc „cała karta pressable” może kolidować. Rekomendacja: ikona-strzałka zamiast tekstowego linku, bez robienia z całej karty przycisku.
- Ryzyko: Reanimated jest zmockowany w Jest, więc testy sprawdzają konfigurację, nie odczucie. Odczucie weryfikuje tester na urządzeniu.
- Ryzyko: audyt nie przeczytał w całości ok. 20 plików (sheety, `FriendCard`, `TimelineRow`, `PillTabBar`…). Mogą wyjść dodatkowe znaleziska; dopisuję je do planu, nie poszerzam zakresu bez pytania.
