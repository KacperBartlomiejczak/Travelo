# Zadanie: ui-design-audit-fixes — kompleksowe poprawki UI, ruchu i design-engineering po audycie
Status: zakończony 2026-12-14 (P3-c odłożone decyzją Kacpra; gałęzie: `feature/ui-polish-motion` — PR #61, domknięcie `docs/ui-design-audit-fixes-close`; decyzje: Q1=a, Q2=a, Q3=a, Q4=a)

## Zrozumienie i założenia
- **Cel zadania:** Domknięcie wszystkich znalezisk z pełnego audytu aplikacji Travelo przeprowadzonego w trzech perspektywach:
  1. ruch, przejścia i mikrointerakcje (`.claude/skills/animate`, `context/design-context.md` §7),
  2. krytyka wizualna i UX (`.claude/skills/ui-design-critic`, `context/design-context.md` „Alpine Origin”),
  3. rzemiosło interakcji, dostępność i odporność layoutu (`.claude/skills/emil-design-eng/SKILL.md` — to jest zainstalowany w `.claude/skills/` skill `# Design Engineering`; dodatkowo `.claude/skills/frontend-ui-engineering/SKILL.md`).
- **Zakres:** Wyłącznie warstwa frontend (`src/`). Zero zmian w schematach Zod, backendzie, migracjach ani zależnościach (`react-native-reanimated@4.7.1`, `react-native-gesture-handler@~3.3.0`, `expo-haptics@~58.0.8` są już zainstalowane).
- **Definicja „done”:**
  - Wszystkie zaakceptowane kroki zrealizowane w cyklu TDD (red → green → refactor), każdy zweryfikowany przez `verifier`.
  - Pełna bramka zielona: `pnpm test -- --maxWorkers=2`, `pnpm typecheck`, `pnpm lint` (w tym `no-hex.test.ts` i testy kontrastu).
  - Scenariusze ręczne sprawdzone na urządzeniu/emulatorze (normalny tryb, Reduce Motion ON, Dynamic Type 1.3x+, wąski ekran `<360dp`).
  - Zaktualizowana dokumentacja w `docs/architecture/` oraz końcowy przegląd całej gałęzi przez `verifier` z CodeRabbit.
- **Pierwszeństwo reguł:** Wiadomość Kacpra → `CLAUDE.md` → `context/design-context.md` → skille.
- **Świadome wyjątki (wygrywa `design-context.md` lub wcześniejsze decyzje — nie zmieniamy):**
  - Licznik kroków w `StepIndicator` (D3/D10), gradient AI w `ProBanner` (D43), pływający 64dp `PillNav` (D13), przyciski logowania `partnerBrand`, zakaz fade’u ze skeletonu w treść (P3/D3).
  - Brak animacji wskaźnika w `SegmentedControl` (wcześniejsza decyzja Kacpra **P4** z `prompts/ui-polish-motion/plan.md`) — zgłoszone jako pytanie otwarte **Q2**, nie zmieniane bez ponownej decyzji.

---

## Podsumowanie audytu (zdeduplikowane P0–P3)

### P0 — Krytyczne (9 zdeduplikowanych problemów)
1. **9 z 12 wywołań `BottomSheet` odmontowuje się natychmiast po zamknięciu (zabija animację wyjścia 180 ms)** (`animate` §6, `design-context.md` §7.2)
   - `src/components/BottomSheet.tsx:49-63` ma poprawny slide-out, ale 9 wrapperów wymusza `<BottomSheet visible>` i jest warunkowo odmontowywanych przez rodzica: `src/features/auth/WelcomeScreen.tsx:156` (`SignInSheet.tsx:56`), `src/features/expenses/ExpensesScreen.tsx:223` (`ExpenseSheet.tsx:120`), `src/features/home/CurrentTrip.tsx:216-230` (`TripMenuSheet.tsx:41`, `TripDetailsSheet.tsx:47`, `BudgetSheet.tsx:84`, `DeleteTripSheet.tsx:34`, `FlightLegsSheet.tsx:31`), `src/features/profile/AvatarViewer.tsx:172` (`AvatarSheet.tsx:18`), `src/features/trip-photos/PhotoViewer.tsx:253` (`DeletePhotoSheet.tsx:33`).
2. **Legacy RN `Animated` na wątku JS (`useNativeDriver: false`) + symetryczne czasy/brak skali + wolny stagger i blank flash** (`animate` Hard Rule #3/§3, `emil-design-eng`, `design-context.md` §7.1/§0)
   - `src/components/ConfirmDialog.tsx:3,53,68` (JS thread, domyślny easing, symetryczne 220/220 ms, brak `scale(0.95→1)`), `src/components/Snackbar.tsx:63` (symetryczne 220/220 ms → wyjście 160 ms), `src/features/auth/WelcomeScreen.tsx:6,26,37-42,52-59` i `src/features/profile/ProWelcomeScreen.tsx:5,14,21-26,35-41` (JS thread, zahardkodowany `ENTRANCE_STAGGER_MS = 150` / 500 ms, start na `opacity: 0` przy `reduceMotion === null`).
3. **`BoardingPassScanner` ignoruje Reduce Motion** (`animate` Hard Rule #4/§7, `design-context.md` §7.3)
   - `src/features/trip-create/BoardingPassScanner.tsx:114` — bezwarunkowe `animationType="slide"` zamiast `useReduceMotion() === true ? 'fade' : 'slide'`.
4. **`BottomSheet` — brak `accessibilityViewIsModal`, niepełna fizyka przeciągania i podróż po `windowHeight`** (`animate` §4, `emil-design-eng`, `frontend-ui-engineering`)
   - `src/components/BottomSheet.tsx:32,66,88-106,125-144` — brak `accessibilityViewIsModal` dla iOS VoiceOver, brak zamykania flickiem (`gesture.vy > 0.5`), twarda ściana `dy < 0 => 0` zamiast tłumienia rubber-band, brak blokady multi-touch (`numberActiveTouches > 1`), animacja po `windowHeight` zamiast zmierzonej wysokości arkusza (`onLayout`).
5. **Kontenery tekstu o stałej wysokości (`height`) przycinają treść przy dużym Dynamic Type (1.3x+)** (`frontend-ui-engineering`, `design-context.md` §3.2)
   - `src/components/PillNav.tsx:46` (`height: pillHeight` → `minHeight`), `src/components/SegmentedControl.tsx:70` (`height: segmented.height` → `minHeight` + `minimumFontScale={0.85}`), `src/components/ConfirmDialog.tsx:120,129-136` (brak `maxHeight`/`ScrollView`, gdy brak `children`).
6. **Nieprzewijalne puste stany bez wycieczki mogą kolidować z pływającym `PillNav`** (`frontend-ui-engineering`, `design-context.md` §4.2)
   - `src/features/plan/PlanScreen.tsx:51,73-80` (brak `ScrollView` i `paddingBottom: clearance + layout.scrollBottomExtra`), `src/features/expenses/ExpensesScreen.tsx:72-79` (brak `ScrollView`).
7. **Ustawienia (`SettingsScreen`): awaria kontrastu WCAG AA + niewidoczna pigułka strzałki** (`ui-design-critic` R9/D3, E3, `design-context.md` §2.5)
   - `src/features/profile/SettingsScreen.tsx:58` (`textTertiary` na `surfaceSecondary` = 4.25:1 < 4.5:1 → `theme.textSecondary` 5.56:1), `src/features/profile/SettingsScreen.tsx:65` vs `:168` (`settings-row-arrow` używa `surfaceSecondary` na tle `surfaceSecondary` → `theme.surface`).
8. **Wypełniony przycisk destrukcyjny bezpośrednio obok Primary CTA w `ExpenseSheet`** (`ui-design-critic` R1/A1, `design-context.md` §4.3)
   - `src/features/expenses/ExpenseSheet.tsx:162,172` — w edycji czerwony `<TextButton variant="destructive">` stoi tuż nad `<PrimaryButton>` „Save”.
9. **Brak stanów ładowania i błędu dla danych profilu w `ProfileScreen`** (`ui-design-critic` R23)
   - `src/features/profile/ProfileScreen.tsx:123,140,151` — przy `myProfile.isPending`/`isError` sekcje awatara, zainteresowań i `FriendCodeBox` renderują `null`.

### P1 — Wysokie (11 zdeduplikowanych problemów)
10. **`usePressScale` re-renderuje Reacta przy każdym dotyku i używa słabego `easeOut`** (`animate` §3/§5, `emil-design-eng`)
    - `src/components/usePressScale.ts:9,17-29` → `useSharedValue` + `easing.easeOutStrong`.
11. **Brakujący lub nieanimowany press-scale na kontrolkach + brak stanu `loading` w `IconButton`** (`animate` §2, `emil-design-eng`, `design-context.md` §7.2/§8.2)
    - `src/components/Chip.tsx:90` (statyczny skok `scale` zamiast Reanimated `withTiming`), `src/components/IconButton.tsx:23-64` (brak `usePressScale` i `loading`), `src/components/HeroIconButton.tsx:9-10`, `src/features/plan/PlanDayPicker.tsx:33-76`, `src/features/profile/SettingsScreen.tsx:101-133` (`ProBanner`).
12. **Niespójna obsługa `useReduceMotion() === null` (animacje startują przed odpowiedzią OS)** (`animate` §7, `design-context.md` §7.3)
    - `src/features/plan/PlanGenerating.tsx:34`, `src/features/plan/PlanResult.tsx:47` (oraz rozjazd `=== true` w `usePressScale.ts:18`, `BottomSheet.tsx:46`, `Checkbox.tsx:31`, `Chip.tsx:38`, `rowMotion.ts:41` vs `!== false` w `PillNav.tsx:73`, `ButtonSpinner.tsx:18`, `TripCreatedOverlay.tsx:30`, `SkeletonBlock.tsx:31`).
13. **`PlanResult` używa nieprzerywalnego `Keyframe`, słabego `easeOut` i pełnego staggera przy każdej zmianie dnia** (`animate` §1/§5/§6, `emil-design-eng`)
    - `src/features/plan/PlanResult.tsx:60-68,105,111`.
14. **Kontrakt wizualny AI w tworzeniu planu + pusty stan `TripPlanSide`** (`ui-design-critic` R13, `design-context.md` §2.6/§7.2)
    - `src/features/plan/TripPlanSide.tsx:148-170`, `src/features/plan/PlanWizard.tsx:217`, `src/features/plan/PlanGenerating.tsx:63,97` (zwykły `PrimaryButton` / `theme.primary` zamiast `AIButton` / `AICardFrame` / `aiGradients.signature` + `aiPulse`; brak `strokeWidth` i `aria-hidden` na `Sparkles`; pusty stan bez opisu i ikony).
15. **„Cancel” pod CTA w `PlanWizard` bez przycisku wstecz/zamknij w nagłówku** (`ui-design-critic` R2/A2)
    - `src/features/plan/PlanWizard.tsx:216-219`, `src/features/plan/PlanScreen.tsx:87`.
16. **Niespójny nagłówek stosów i kolor tytułu (`theme.icon` zamiast `theme.textPrimary`)** (`ui-design-critic` D1/A2, `design-context.md` §2.4)
    - `src/app/_layout.tsx:125-214`, `src/app/(auth)/_layout.tsx:20-27`, `src/app/trips/new/_layout.tsx:56-74`.
17. **Zduplikowany nagłówek `DiscoverScreen` wewnątrz zakładki Plan** (`ui-design-critic` C5/R22)
    - `src/features/plan/PlanScreen.tsx:94-96,133`, `src/features/discover/DiscoverScreen.tsx:125-128`.
18. **Powtarzany link tekstowy „Otwórz w Mapach Google” na każdej karcie `AISuggestionCard`** (`ui-design-critic` R11/E3)
    - `src/components/AISuggestionCard.tsx:54-77` (ujednolicić z `PlaceCard.tsx:60-67` → `IconButton(ArrowUpRight)`).
19. **`TimelineRow`: kontrast godziny, limit Dynamic Type i `aria-hidden` na dekoracyjnej osi** (`frontend-ui-engineering`, `design-context.md` §2.5/§3.2/§6.3)
    - `src/components/TimelineRow.tsx:71,77-82`.
20. **Wolny spinner AI (`aiPulse` 1400 ms) + kolizja ID gradientu SVG w `AIButton`** (`emil-design-eng`)
    - `src/components/AIButton.tsx:25,111`.

### P2 — Średnie (11 zdeduplikowanych problemów)
21. **Słabe / domyślne krzywe easingu + `setTimeout` zamiast `scheduleOnRN`** (`animate` §5, `emil-design-eng`)
    - `src/features/profile/ProfileScreen.tsx:330`, `src/components/AnimatedSplash.tsx:46`, `src/components/SkeletonBlock.tsx:32`.
22. **Niezgodna geometria `PlaceCardSkeleton`** (`ui-design-critic`, `design-context.md` §0 pkt 4)
    - `src/features/discover/PlaceCard.tsx:73-95` (`:92` pasek `50%` zamiast prawego `48×48` `IconButton` z `:60-67`, brak szkieletu `AIBadge`).
23. **Odstęp między polami `< 16dp` (`layout.formFieldGap`) w kartach kreatora** (`ui-design-critic` R8/B1, `design-context.md` §4.2)
    - `src/features/trip-create/SegmentCard.tsx:40`, `src/features/trip-create/FriendCard.tsx:76`.
24. **Brak odstępu `spacing[1]` między tytułem a metadanymi w wierszach** (`ui-design-critic` B4)
    - `src/features/expenses/ExpenseTimeline.tsx:84-89`, `src/features/home/TripMenuSheet.tsx:114-117`.
25. **Brak wskaźnika `ChevronRight` na interaktywnych wierszach** (`ui-design-critic` E3)
    - `src/features/expenses/SpendByPersonChart.tsx:40-53`, `src/app/trips/new/index.tsx:194-220`.
26. **Brak `tabular-nums` na kwotach + za duże ikony legendy (20dp → 14dp)** (`ui-design-critic` C4, `design-context.md` §0/§3.2/§6.1)
    - `src/features/expenses/SpendByPersonChart.tsx:56,81,89,94`, `src/app/trips/new/budget.tsx:161`, `src/app/trips/new/summary.tsx:203`.
27. **Stany błędów bez ikony (`CircleAlert`/`CircleX`) i niespójne wyrównanie** (`ui-design-critic` R23, `design-context.md` §2.3)
    - `src/features/plan/PlanScreen.tsx:62-66`, `src/features/profile/ProfileScreen.tsx:152-156`, `src/features/profile/PastTrips.tsx:106-107`.
28. **Brak `accessible` + `accessibilityState={{ busy: true }}` na szkieletach Planu** (`frontend-ui-engineering`)
    - `src/features/plan/PlanScreen.tsx:68`, `src/features/plan/TripPlanSide.tsx:74`.
29. **Dolny padding `ScrollView` (`spacing[4]`) i przewijanie pod klawiaturą iOS w formularzach** (`frontend-ui-engineering`)
    - `src/features/auth/AuthFormScreen.tsx:59-62` (brak `paddingBottom` i `useScrollFocusedFieldIntoView`), `src/features/trip-create/WizardScreen.tsx:100-104` (brak `paddingBottom`).
30. **Ustawienia (`SettingsScreen`): focus ringi, pełny kontrast strzałki w disabled, zduplikowany `SettingsAvatar`** (`frontend-ui-engineering`, `emil-design-eng`)
    - `src/features/profile/SettingsScreen.tsx:67,76,105,178-205` (zastąpić `SettingsAvatar` przez `src/components/Avatar.tsx`).
31. **`Snackbar` ignoruje `compactGutter` poniżej `360dp`** (`frontend-ui-engineering`)
    - `src/components/Snackbar.tsx:95-96`.

### P3 — Opcjonalny polish i refaktoring (do decyzji Kacpra — Q1/Q2)
32. **Surowe literały `2` (gap):** `src/components/FriendCodeBox.tsx:82`, `src/features/home/CurrentTrip.tsx:77` (`SHARED_BAR_GAP = 2`) → tokeny w `src/theme/tokens.ts`.
33. **Brak spinnera ładowania w `DeleteTripSheet`:** `src/features/home/DeleteTripSheet.tsx:52-55` (`loading={pending}`).
34. **Zwielokrotnione banery offline w `SettingsScreen`:** `src/features/profile/SettingsScreen.tsx:320-324,364-368,379-389` → jeden `OfflineBanner`.
35. **Płaska hierarchia wierszy towarzyszy w `summary.tsx`:** `src/app/trips/new/summary.tsx:188-197,222-230` (`bodyMedium` + `caption`, `gap: spacing[1]`).
36. **3-liniowy tekst bez odstępu na zdjęciu `PastTripCard`:** `src/features/profile/PastTrips.tsx:72-78` (`gap: spacing[1]`, połączenie `friends` + `meta` w 1 linię).
37. **Puls `AIButton` (`aiPulseMinOpacity` 0.88):** `src/components/AIButton.tsx:110-116`, `src/theme/tokens.ts:389-390`.
38. **Płynny scroll `PlanDayPicker` + unifikacja `TripHero` na Reanimated:** `src/features/plan/PlanDayPicker.tsx:25` (`animated: !reduceMotion`), `src/components/TripHero.tsx:19,39-42` + `src/features/home/CurrentTrip.tsx:134-138`.
39. **Haptyka `haptics.selection()`:** `src/components/Checkbox.tsx:46`, `src/components/SegmentedControl.tsx:41`, `src/components/FriendCodeBox.tsx:53`.
40. **Przesuwany wskaźnik w `SegmentedControl` (konflikt z P4 — patrz Q2):** `src/components/SegmentedControl.tsx:35-45,74-75`.
41. **Podział dużych plików (>200 linii):** `src/features/home/CurrentTrip.tsx` (758), `src/features/profile/SettingsScreen.tsx` (423), `src/features/profile/ProfileScreen.tsx` (340) → sub-moduły kolokowane.

---

## Podejście
Rozbijamy poprawki na **3 równoległe fale dla rdzenia P0–P2** (+ opcjonalna **Fala 4 dla P3** po decyzji Kacpra) oraz **Falę zamykającą (docs + weryfikacja)**.
- Najpierw w Fali 1 poprawiamy fundamenty współdzielone (`tokens.ts`, `usePressScale`, nowy `useStaggerEntrance`, `BottomSheet`, `ConfirmDialog`, `Snackbar`, `PillNav`/`SegmentedControl`/`TimelineRow`, nagłówki stosów i niezależne karty/formularze).
- W Fali 2 konsumenci używają już gotowego `usePressScale`, `useStaggerEntrance` i `BottomSheet` (przyciski, onboarding, `SettingsScreen`, `ProfileScreen`, `ExpensesScreen` + `ExpenseSheet`, oraz 7 pozostałych arkuszy na `CurrentTrip`/`AvatarViewer`/`PhotoViewer`).
- W Fali 3 domykamy cały moduł `Plan` + `Discover` (który korzysta z poprawionych `AIButton`/`IconButton` z Fali 2) oraz ujednoliconą obsługę `useReduceMotion()`.
- **Odrzucona alternatywa:** Naprawa ekran po ekranie bez kolejności fal wymusiłaby wielokrotne edycje tych samych plików (`BottomSheet.tsx`, `usePressScale.ts`, `tokens.ts`) i uniemożliwiła równoległą pracę agentów.

## Struktury danych (Zod)
Brak zmian. Wszystkie poprawki dotyczą warstwy UI, ruchu i dostępności.

## Skille
- `ui-design-critic` — kroki 1e, 1f, 2c, 2d, 2e, 3a, P3-a — reguły kontrastu, hierarchii, odstępów, stanów pustych/błędów, eliminacji powtarzanych linków.
- `animate` — kroki 1a, 1b, 1c, 1d, 1g, 2a, 2b, 2e, 2f, 3b, 3c, P3-b — migracja na Reanimated, krzywe `easeOutStrong`, asymetryczne czasy, symetryczne wyjścia arkuszy, Reduce Motion.
- `emil-design-eng` — kroki 1a, 1b, 1c, 2a, 2b, 2c, 3b, P3-b — `usePressScale` na UI thread, fizyka przeciągania (flick, tłumienie, multi-touch), szybszy spinner AI, krótkie staggery 45–60 ms, `scale(0.95→1)` w dialogach.
- `frontend-ui-engineering` — kroki 1b, 1c, 1d, 1g, 2c, 2e, 3a, P3-c — `accessibilityViewIsModal`, `minHeight` pod Dynamic Type, `ScrollView` z `clearance`, focus ringi, `accessible`/`busy` na szkieletach, modularność ekranów.
- `test-driven-development` — wszystkie kroki z kodem — obowiązkowy cykl red → green → refactor.

## Testy (TDD — test-first przed kodem dla każdego kroku)
- **1a:** `tokens.ts` eksportuje `motion.welcomeRevealed` (stagger 45–60 ms) i `motion.spinnerRotation`; `usePressScale` nie wywołuje re-renderu Reacta przy `onPressIn`/`onPressOut` i używa `easeOutStrong`; `useStaggerEntrance` nie blokuje `opacity: 0` przy `reduceMotion === null` i respektuje `reduceMotion === true`.
- **1b:** `BottomSheet` ustawia `accessibilityViewIsModal`; zamyka się przy flicku `vy > 0.5` nawet przy małym `dy`; tłumi `dy < 0` zamiast ścinać do `0`; ignoruje gest przy `numberActiveTouches > 1`; używa zmierzonej wysokości z `onLayout` zamiast `windowHeight`.
- **1c:** `ConfirmDialog` używa Reanimated (bez `Animated.timing` z `react-native`), ma enter 220 ms / exit 160 ms z `easeOutStrong` i `scale(0.95→1)` (tylko opacity przy `reduceMotion === true`) oraz `ScrollView` ograniczony `maxHeight` nawet bez `children`; `Snackbar` zamyka się w 160 ms i używa `compactGutter` przy szerokości `<360dp`.
- **1d:** `PillNav` i `SegmentedControl` używają `minHeight` zamiast stałego `height` (`SegmentedControl` ustawia `minimumFontScale={0.85}`); `TimelineRow` renderuje godzinę w `theme.textPrimary` z `maxFontSizeMultiplier={1.4}` i ma `aria-hidden` na kolumnie osi; `BoardingPassScanner` ustawia `animationType="fade"` przy `reduceMotion === true` i `"slide"` przy `false`.
- **1e:** Opcje nagłówków stosów w `_layout.tsx`, `(auth)/_layout.tsx`, `trips/new/_layout.tsx` używają `IconButton(ArrowLeft)` i `headerTitleStyle.color === theme.textPrimary`.
- **1f:** `AISuggestionCard` renderuje `IconButton(ArrowUpRight)` z zachowanym `accessibilityLabel` bez powtarzanego linku tekstowego; `PlaceCardSkeleton` zawiera szkielet `AIBadge` i prawy blok `iconButton.size`; `SegmentCard`/`FriendCard` mają `gap: layout.formFieldGap`; `ExpenseTimeline` ma `gap: spacing[1]`; `SpendByPersonChart` i `trips/new/index.tsx` renderują `ChevronRight`; kwoty w `SpendByPersonChart`, `budget.tsx`, `summary.tsx` mają `fontVariant: ['tabular-nums']`, a ikony legendy rozmiar `iconography.size.xxs`.
- **1g:** `AuthFormScreen` i `WizardScreen` mają `paddingBottom: spacing[4]` w `contentContainerStyle`; `AuthFormScreen` podpina `useScrollFocusedFieldIntoView`; `AnimatedSplash` używa `easeOutStrong`, a `SkeletonBlock` tokenu `motion.easing.easeInOut`.
- **2a:** `Chip` animuje `scale` przez Reanimated (bez statycznego `transform` w stylu); `IconButton` wspiera `loading` i `usePressScale` (razem z `HeroIconButton`); `AIButton` używa `motion.spinnerRotation` i unikalnego ID gradientu z `useId()` (dwa przyciski na ekranie mają różne ID).
- **2b:** `WelcomeScreen` i `ProWelcomeScreen` nie importują legacy `Animated` z `react-native`, używają `useStaggerEntrance`; `SignInSheet` pozostaje zamontowany i przełącza `visible={true/false}` zamiast znikać z drzewa.
- **2c:** `SettingsRow` renderuje `caption` w `theme.textSecondary`, `settings-row-arrow` ma tło `theme.surface`, w stanie disabled strzałka ma `theme.textTertiary`; `SettingsRow`/`ProBanner` mają styl fokusu i `usePressScale` na `ProBanner`; `SettingsScreen` renderuje współdzielony `Avatar`.
- **2d:** `ProfileScreen` pokazuje szkielet przy `myProfile.isPending` oraz blok błędu z ikoną i przyciskiem retry przy `myProfile.isError && !profile`; fade szkieletu używa `easeOutStrong` i `scheduleOnRN` (bez `setTimeout`); `PastTrips` renderuje ikonę błędu przy błędzie.
- **2e:** Pusty stan `ExpensesScreen` jest w `ScrollView` z `paddingBottom: clearance + layout.scrollBottomExtra`; `ExpenseSheet` pozostaje zamontowany (`visible={...}` z cache’owanym payloadem do `onDismissed`), a akcja usuwania nie sąsiaduje bezpośrednio z `PrimaryButton`.
- **2f:** Wszystkie 7 arkuszy (`TripMenuSheet`, `TripDetailsSheet`, `BudgetSheet`, `DeleteTripSheet`, `FlightLegsSheet`, `AvatarSheet`, `DeletePhotoSheet`) pozostają zamontowane w rodzicach i przełączają `visible` (z zachowaniem danych do `onDismissed`); `TripMenuSheet` ma `gap: spacing[1]` w kolumnie tekstu.
- **3a:** `TripPlanSide` i `PlanWizard` używają `AIButton`; `PlanGenerating` używa stylu AI (`AICardFrame`/`aiGradients.signature`), `reduceMotion !== false` oraz `strokeWidth` + `aria-hidden` na `Sparkles`; `PlanWizard` ma górny nagłówek z `IconButton` wstecz bez dolnego „Cancel”; `DiscoverScreen` w `PlanScreen` nie duplikuje nagłówka; `PlanScreen` ma przewijalny pusty stan z `clearance`, wyśrodkowany błąd z ikoną oraz `accessible` + `accessibilityState={{ busy: true }}` na szkieletach (w tym w `TripPlanSide`).
- **3b:** `PlanResult` nie używa `Keyframe`, korzysta z `easeOutStrong` i `reduceMotion !== false`, a przełączenie dnia nie uruchamia staggera; `PlanDayPicker` stosuje `usePressScale`.
- **3c:** `useReduceMotion()` zwraca spójny wynik bez wyścigu `null` przy montowaniu ekranów po starcie aplikacji.

## Pliki
- **Rdzeń (P0–P2):**
  - Tokeny i hooki: `src/theme/tokens.ts`, `src/hooks/useReduceMotion.ts`, `src/providers/AppProviders.tsx`
  - Komponenty: `src/components/{usePressScale,useStaggerEntrance,BottomSheet,ConfirmDialog,Snackbar,PillNav,SegmentedControl,TimelineRow,AISuggestionCard,AnimatedSplash,SkeletonBlock,Chip,IconButton,HeroIconButton,AIButton}.tsx`
  - Layouty nawigacji: `src/app/_layout.tsx`, `src/app/(auth)/_layout.tsx`, `src/app/trips/new/_layout.tsx`
  - Ekrany i funkcje: `src/features/auth/{AuthFormScreen,WelcomeScreen,SignInSheet}.tsx`, `src/features/trip-create/{BoardingPassScanner,SegmentCard,FriendCard,WizardScreen}.tsx`, `src/app/trips/new/{index,budget,summary}.tsx`, `src/features/discover/{PlaceCard,DiscoverScreen}.tsx`, `src/features/expenses/{ExpenseTimeline,SpendByPersonChart,ExpensesScreen,ExpenseSheet}.tsx`, `src/features/home/{CurrentTrip,TripMenuSheet,TripDetailsSheet,BudgetSheet,DeleteTripSheet,FlightLegsSheet}.tsx`, `src/features/profile/{ProWelcomeScreen,SettingsScreen,ProfileScreen,PastTrips,AvatarViewer,AvatarSheet}.tsx`, `src/features/trip-photos/{PhotoViewer,DeletePhotoSheet}.tsx`, `src/features/plan/{PlanScreen,TripPlanSide,PlanWizard,PlanGenerating,PlanResult,PlanDayPicker}.tsx`
  - Słowniki: `src/i18n/pl.ts`, `src/i18n/en.ts`
- **Opcjonalne P3:** dodatkowo `src/components/{FriendCodeBox,Checkbox,TripHero}.tsx` oraz nowe kolokowane sub-moduły w `src/features/home/` i `src/features/profile/`.
- **Dokumentacja:** `docs/architecture/frontend.md`, `docs/architecture/decisions.md`.

---

## Kroki i fale równoległe (Waves)

### Rdzeń: P0–P2

#### Fala 1 (równoległa — zero nakładających się plików)
- [x] **1a. [frontend]** Tokeny ruchu (`welcomeRevealed`, `spinnerRotation`) + `usePressScale` na `useSharedValue` i `easeOutStrong` + nowy hook `useStaggerEntrance` — pliki: `src/theme/tokens.ts`, `src/components/usePressScale.ts`, `src/components/useStaggerEntrance.ts` — skill: `animate`, `emil-design-eng`, `test-driven-development` — zależy od: nic. *(Verifier PASS #26)*
- [x] **1b. [frontend]** `BottomSheet`: `accessibilityViewIsModal`, flick `vy > 0.5`, tłumienie rubber-band `dy < 0`, blokada multi-touch, pomiar wysokości przez `onLayout` — pliki: `src/components/BottomSheet.tsx` — skill: `animate`, `emil-design-eng`, `frontend-ui-engineering`, `test-driven-development` — zależy od: nic. *(Verifier PASS #21)*
- [x] **1c. [frontend]** `ConfirmDialog` (Reanimated, 220/160 ms, `scale(0.95→1)`, `ScrollView` z `maxHeight`) + `Snackbar` (wyjście 160 ms, `compactGutter` `<360dp`) — pliki: `src/components/ConfirmDialog.tsx`, `src/components/Snackbar.tsx` — skill: `animate`, `emil-design-eng`, `frontend-ui-engineering`, `test-driven-development` — zależy od: nic. *(Verifier PASS #23)*
- [x] **1d. [frontend]** Dynamic Type (`minHeight`) w `PillNav` i `SegmentedControl` + `TimelineRow` (kontrast `textPrimary`, cap 1.4x, `aria-hidden`) + `BoardingPassScanner` (Reduce Motion) — pliki: `src/components/PillNav.tsx`, `src/components/SegmentedControl.tsx`, `src/components/TimelineRow.tsx`, `src/features/trip-create/BoardingPassScanner.tsx` — skill: `animate`, `frontend-ui-engineering`, `test-driven-development` — zależy od: nic. *(Verifier PASS #18)*
- [x] **1e. [frontend]** Spójne nagłówki stosów (`IconButton(ArrowLeft)`, `headerTitleStyle.color = theme.textPrimary`) — pliki: `src/app/_layout.tsx`, `src/app/(auth)/_layout.tsx`, `src/app/trips/new/_layout.tsx` — skill: `ui-design-critic`, `test-driven-development` — zależy od: nic. *(Verifier PASS #30)*
- [x] **1f. [frontend]** Karty, wiersze i `tabular-nums`: `AISuggestionCard`, `PlaceCardSkeleton`, `SegmentCard`, `FriendCard`, `ExpenseTimeline`, `SpendByPersonChart`, `trips/new/{index,budget,summary}.tsx` — pliki: `src/components/AISuggestionCard.tsx`, `src/features/discover/PlaceCard.tsx`, `src/features/trip-create/SegmentCard.tsx`, `src/features/trip-create/FriendCard.tsx`, `src/features/expenses/ExpenseTimeline.tsx`, `src/features/expenses/SpendByPersonChart.tsx`, `src/app/trips/new/index.tsx`, `src/app/trips/new/budget.tsx`, `src/app/trips/new/summary.tsx` — skill: `ui-design-critic`, `test-driven-development` — zależy od: nic. *(Verifier PASS #36)*
- [x] **1g. [frontend]** Formularze i poprawki easingu: `AuthFormScreen` (`paddingBottom` + `useScrollFocusedFieldIntoView`), `WizardScreen` (`paddingBottom`), `AnimatedSplash` (`easeOutStrong`), `SkeletonBlock` (`motion.easing.easeInOut`) — pliki: `src/features/auth/AuthFormScreen.tsx`, `src/features/trip-create/WizardScreen.tsx`, `src/components/AnimatedSplash.tsx`, `src/components/SkeletonBlock.tsx` — skill: `animate`, `frontend-ui-engineering`, `test-driven-development` — zależy od: nic. *(Verifier PASS #32)*

#### Fala 2 (równoległa, po fali 1 — zero nakładających się plików)
- [x] **2a. [frontend]** Press-scale na UI thread i przyciski: `Chip` (animowany `scale`), `IconButton` (`usePressScale` + stan `loading`), `HeroIconButton`, `AIButton` (`spinnerRotation` + `useId()` dla gradientu SVG) — pliki: `src/components/Chip.tsx`, `src/components/IconButton.tsx`, `src/components/HeroIconButton.tsx`, `src/components/AIButton.tsx` — skill: `animate`, `emil-design-eng`, `test-driven-development` — zależy od: 1a. *(Verifier PASS #37)*
- [x] **2b. [frontend]** `WelcomeScreen` i `ProWelcomeScreen` (migracja z legacy `Animated` na `useStaggerEntrance`) + utrzymanie zamontowanego `SignInSheet` (`visible={...}`) — pliki: `src/features/auth/WelcomeScreen.tsx`, `src/features/auth/SignInSheet.tsx`, `src/features/profile/ProWelcomeScreen.tsx` — skill: `animate`, `emil-design-eng`, `test-driven-development` — zależy od: 1a, 1b. *(Verifier PASS #47)*
- [x] **2c. [frontend]** `SettingsScreen`: kontrast caption (`textSecondary`), pigułka strzałki (`surface`), `usePressScale` na `ProBanner`, focus ringi, kolor strzałki w disabled (`textTertiary`), zastąpienie `SettingsAvatar` przez `Avatar` — pliki: `src/features/profile/SettingsScreen.tsx` — skill: `ui-design-critic`, `emil-design-eng`, `frontend-ui-engineering`, `test-driven-development` — zależy od: 1a. *(Verifier PASS #42)*
- [x] **2d. [frontend]** `ProfileScreen` i `PastTrips`: stany loading/error profilu (R23), ikony błędu (`CircleAlert`), `easeOutStrong` + `scheduleOnRN` na fade szkieletu — pliki: `src/features/profile/ProfileScreen.tsx`, `src/features/profile/PastTrips.tsx` — skill: `ui-design-critic`, `animate`, `test-driven-development` — zależy od: nic. *(Verifier PASS #50)*
- [x] **2e. [frontend]** `ExpensesScreen` i `ExpenseSheet`: przewijalny pusty stan z `clearance`, utrzymanie zamontowanego `ExpenseSheet` (`visible={...}`), odsunięcie destrukcyjnego usuwania od Primary CTA (wg Q3) — pliki: `src/features/expenses/ExpensesScreen.tsx`, `src/features/expenses/ExpenseSheet.tsx` — skill: `ui-design-critic`, `animate`, `frontend-ui-engineering`, `test-driven-development` — zależy od: 1b. *(Verifier PASS #44)*
- [x] **2f. [frontend]** Utrzymanie zamontowanych 7 pozostałych arkuszy (`visible={...}` + cache payloadu do `onDismissed`) + `gap: spacing[1]` w `TripMenuSheet` — pliki: `src/features/home/CurrentTrip.tsx`, `src/features/home/TripMenuSheet.tsx`, `src/features/home/TripDetailsSheet.tsx`, `src/features/home/BudgetSheet.tsx`, `src/features/home/DeleteTripSheet.tsx`, `src/features/home/FlightLegsSheet.tsx`, `src/features/profile/AvatarViewer.tsx`, `src/features/profile/AvatarSheet.tsx`, `src/features/trip-photos/PhotoViewer.tsx`, `src/features/trip-photos/DeletePhotoSheet.tsx` — skill: `animate`, `ui-design-critic`, `test-driven-development` — zależy od: 1b.

#### Fala 3 (równoległa, po fali 2 — zero nakładających się plików)
- [x] **3a. [frontend]** Moduł Plan + Discover: kontrakt AI (`AIButton` w `TripPlanSide`/`PlanWizard`, `AICardFrame`/`aiGradients` + `Sparkles` a11y + `reduceMotion !== false` w `PlanGenerating`), nagłówek `PlanWizard` z `IconButton` wstecz zamiast „Cancel”, opis + ikona w pustym stanie `TripPlanSide`, usunięcie duplikatu nagłówka `DiscoverScreen`, przewijalny pusty stan + wyśrodkowany błąd z ikoną + `accessible`/`busy` na szkieletach w `PlanScreen`/`TripPlanSide` — pliki: `src/features/plan/PlanScreen.tsx`, `src/features/plan/TripPlanSide.tsx`, `src/features/plan/PlanWizard.tsx`, `src/features/plan/PlanGenerating.tsx`, `src/features/discover/DiscoverScreen.tsx`, `src/i18n/locales/{pl,en}.json` — skill: `ui-design-critic`, `animate`, `frontend-ui-engineering`, `test-driven-development` — zależy od: 2a.
- [x] **3b. [frontend]** `PlanResult` (zamiana `Keyframe` na `easeOutStrong` tylko przy pierwszym ujawnieniu, 160 ms crossfade na zmianie dnia, `reduceMotion !== false`) + `PlanDayPicker` (`usePressScale`) — pliki: `src/features/plan/PlanResult.tsx`, `src/features/plan/PlanDayPicker.tsx` — skill: `animate`, `emil-design-eng`, `test-driven-development` — zależy od: 1a. *(Verifier PASS #54)*
- [x] **3c. [frontend]** Spójne buforowanie `useReduceMotion()` przy starcie aplikacji (eliminacja wyścigu `null` przy montowaniu ekranów) — pliki: `src/hooks/useReduceMotion.ts`, `src/providers/AppProviders.tsx` — skill: `animate`, `test-driven-development` — zależy od: nic. *(Verifier PASS #59)*

### Opcjonalne: P3 (po decyzji Kacpra w Q1/Q2)

#### Fala 4 (opcjonalna, po fali 3)
- [x] **P3-a. [frontend]** Tokeny dla `gap: 2` (`FriendCodeBox`, `CurrentTrip`), spinner w `DeleteTripSheet`, konsolidacja offline bannerów w `SettingsScreen`, hierarchia towarzyszy w `summary.tsx`, 2-liniowy overlay w `PastTrips` — pliki: `src/theme/tokens.ts`, `src/components/FriendCodeBox.tsx`, `src/features/home/CurrentTrip.tsx`, `src/features/home/DeleteTripSheet.tsx`, `src/features/profile/SettingsScreen.tsx`, `src/app/trips/new/summary.tsx`, `src/features/profile/PastTrips.tsx` — skill: `ui-design-critic`, `test-driven-development` — zależy od: 1a, 1f, 2c, 2d, 2f.
- [x] **P3-b. [frontend]** Mikro-polish ruchu i haptyki: puls `AIButton` (`aiPulseMinOpacity`), płynny scroll `PlanDayPicker`, `haptics.selection()` w `Checkbox`/`SegmentedControl` (+ `FriendCodeBox` po P3-a), unifikacja `TripHero` na Reanimated (jeśli Q2 = b, tutaj także wskaźnik `SegmentedControl`) — pliki: `src/components/AIButton.tsx`, `src/features/plan/PlanDayPicker.tsx`, `src/components/Checkbox.tsx`, `src/components/SegmentedControl.tsx`, `src/components/TripHero.tsx` — skill: `animate`, `emil-design-eng`, `test-driven-development` — zależy od: 1d, 2a, 3b.
- [ ] **P3-c. [frontend]** *(Odłożone decyzją Kacpra 2026-12-14 — osobne zadanie poza tym planem)* Podział dużych ekranów (>200 linii): `CurrentTrip.tsx`, `SettingsScreen.tsx`, `ProfileScreen.tsx` na kolokowane sub-moduły — skill: `frontend-ui-engineering`, `test-driven-development` — zależy od: P3-a.

### Zamknięcie (Fala 5 — zawsze)
- [x] **Z1. [docs]** Aktualizacja `docs/architecture/frontend.md` i `docs/architecture/decisions.md` o stan po zmianach (nowa fizyka `BottomSheet`, `ConfirmDialog`/`Snackbar` na Reanimated, `usePressScale`/`useStaggerEntrance`, kontrakt AI w Planie, ujednolicone nagłówki, decyzje Q1–Q4).
- [x] **Z2. [weryfikacja]** Pełna bramka automatyczna → `tester` na urządzeniu/emulatorze → końcowy `verifier` całej gałęzi z CodeRabbit.

### Pliki wspólne (właścicielstwo w falach)
- `src/theme/tokens.ts` → Fala 1: tylko `1a`; Fala 4 (opcjonalna): tylko `P3-a`.
- `src/i18n/pl.ts`, `src/i18n/en.ts` → Fala 3: tylko `3a`.
- `src/components/BottomSheet.tsx` → Fala 1: tylko `1b`.
- `src/components/usePressScale.ts` → Fala 1: tylko `1a`.

### Osobne zadania (podsesje)
- **P3-c (podział `CurrentTrip.tsx`, `SettingsScreen.tsx`, `ProfileScreen.tsx`)** — rekomendowane jako osobna gałąź/PR po zmergowaniu poprawek P0–P2, aby nie mieszać czystego refaktoringu strukturalnego z poprawkami UI/motion.

---

## Weryfikacja
- **Automatyczna po każdym kroku i każdej fali:**
  - `pnpm test -- --maxWorkers=2` (w tym `no-hex.test.ts` i testy kontrastu)
  - `pnpm typecheck`
  - `pnpm lint`
  - Świeży `verifier` (PASS/FAIL) po każdym kroku; na końcu gałęzi `verifier` z `coderabbit review --agent --base main --committed`.
- **Scenariusze ręczne na urządzeniu/emulatorze (`tester`):**
  1. **Arkusze (`BottomSheet`):** otwarcie i zamknięcie wszystkich 9 naprawionych arkuszy (płynny slide-out 180 ms bez 1-klatkowego zniknięcia), szybki flick w dół (`vy > 0.5`), przeciągnięcie w górę (tłumienie bez twardej ściany), dotyk dwoma palcami (brak skoku).
  2. **Dialogi i onboarding:** `ConfirmDialog` (wejście ze skalą 0.95→1, szybsze wyjście 160 ms, brak ucięcia przycisków przy dużej czcionce), `WelcomeScreen` i `ProWelcomeScreen` (płynny, krótki stagger bez białego mignięcia).
  3. **Plan i AI:** pusty stan Planu bez wycieczki (przewijanie nad `PillNav`), tworzenie planu (`AIButton`, nagłówek wstecz w `PlanWizard` bez „Cancel”, animacja `PlanGenerating` w palecie AI), przełączanie dni w `PlanResult` (krótki crossfade bez powtarzania staggera), brak podwójnego nagłówka na Discover w zakładce Plan.
  4. **Ustawienia, Profil, Wydatki:** czytelność podpisów i widoczność strzałki w `SettingsScreen` (jasny i ciemny motyw), szkielet/błąd profilu, usuwanie wydatku w `ExpenseSheet` odseparowane od „Zapisz”, przewijanie pustych Wydatków.
  5. **Dostępność i skrajne rozmiary:** runda z **Reduce Motion ON** (w tym `BoardingPassScanner` → fade, `ConfirmDialog`/`PlanGenerating`/`PlanResult` bez translacji/skali), runda z **Dynamic Type 1.3x+** (`PillNav`, `SegmentedControl`, `TimelineRow`, `ConfirmDialog`) oraz wąski ekran **`<360dp`** (`Snackbar` z `compactGutter`).

---

## Dziennik postępu
- **2026-12-03 — przejęcie po poprzedniej sesji.** Cała praca kroków 1a–3c leżała niezacommitowana (114 plików). Kacper wybrał: najpierw domknąć audyt, potem nowy plan animacji na świeżej gałęzi.
- **2026-12-03 — bramka na working tree:** `pnpm typecheck` ✅, `pnpm lint` ✅, `jest --maxWorkers=2` ❌ 27 testów w 16 plikach. Przyczyny: (1) 2f w połowie, (2) czerwone testy P3-b już napisane, (3) regresje kroków 1a/1b/1d/1e/2a w pełnym zestawie (`PrimaryButton`, `TextButton`, `Fab`, `BrandButtons`, `HeroMenuButtons`, `accentContrast`, `TicketImportSheet`) — wcześniejsi weryfikatorzy sprawdzali tylko testy swojego kroku.
- **2026-12-03 — 3a:** verifier (statycznie) PASS; ścieżka i18n to `src/i18n/locales/{pl,en}.json`, nie `src/i18n/{pl,en}.ts`. Drobna uwaga: przycisk wstecz w `PlanWizard` ma etykietę a11y „Anuluj” (`plan.wizard.cancel`). `[x]` po zielonej bramce.
- **2026-12-03 — 2f:** verifier PARTIAL — `AvatarSheet` i `DeletePhotoSheet` gotowe; 5 arkuszy w `CurrentTrip.tsx:229-245` nadal warunkowo odmontowywanych, brak testów montowania dla TripMenu/Details/Budget/DeleteTrip/FlightLegs.
- **2026-12-03 — P3-b:** verifier PASS (54 testy w 4 plikach, typecheck ✓). Zrobione: puls `AIButton` przy `loading`, `PlanDayPicker` `animated: !reduceMotion`, `selection()` w `Checkbox`/`SegmentedControl`. **Odłożone:** `TripHero` na Reanimated (wymaga przejścia `CurrentTrip` na Reanimated scroll handler — poza plikami kroku), haptyka `FriendCodeBox` (po P3-a). Do Z1: `design-context.md` mówi, że spinner `AIButton` używa `aiPulse`, kod używa `spinnerRotation` (800 ms).
- **2026-12-03 — regresje:** verifier PASS. `IconButton`/`HeroIconButton` przyjmują `style` (pozycja `HeroMenuButton`/`TripMenuButton` wraca na rodzica warstwy ruchu). Testy dostosowane do zaakceptowanych zmian (decyzja orkiestratora, bez osłabiania): pressed-motion w `PrimaryButton`/`TextButton`/`Fab`/`BrandButtons` sprawdzają wywołania `withTiming` (1a: brak re-renderu), `includeHiddenElements` w `accentContrast` (1d: `aria-hidden` oś) i `TicketImportSheet` (1b: `accessibilityViewIsModal`).
- **2026-12-03 — 2f:** verifier PASS (627/627). 5 arkuszy `CurrentTrip` zawsze zamontowanych (`visible={sheetOpen && sheet === 'x'}`); `DeleteTripSheet` montowany per `deleteTarget` z `key={id}`; **naprawiony błąd:** po usunięciu podróży arkusz nie zamykał się, a stan przechodził na kolejną podróż — teraz `onDeleted` woła `closeSheet()`. 8 nowych testów „sheets stay mounted while they slide out”.
- **2026-12-03 — pełna bramka zielona:** typecheck ✅, lint ✅ (0 błędów, 1 stare ostrzeżenie `exhaustive-deps` w `PlanDayPicker.tsx:90`), jest 272/272 plików, 5664/5664 testów.
- **2026-12-03 — commity:** 17 commitów per krok (`e0f9b9a`…HEAD). Pliki dzielone między krokami trafiły do późniejszego kroku (`SegmentedControl`, `AIButton`, `PlanDayPicker` → P3-b; `IconButton` + poprawka regresji → 2a). Nie commitowane (nie z tego zadania): `CLAUDE.md`, `docs/agents/subagents.md`, `.claude/agents/Debugger.md`, `.codex/agents/Debugger.toml`, `.agents/skills/*`.
- **2026-12-03 — Z1:** `frontend.md` (BottomSheet 1b + trzymanie arkuszy, ConfirmDialog/Snackbar, `usePressScale`, `useStaggerEntrance`, `AIButton`, haptyka, `ReduceMotionProvider`, `SkeletonBlock` shimmer, `layout.tightGap`) i `decisions.md` (Q1–Q4) — commit `60424dd` + poprawki po P3-a.
- **2026-12-03 — P3-a:** verifier PASS, pełna bramka 272/272, 5668 testów. Nowy token `layout.tightGap: 2`; spinner w `DeleteTripSheet`; jeden `OfflineBanner` w ustawieniach (4 powody w liniach — do oceny Kacpra na urządzeniu); hierarchia wierszy w `summary.tsx` (nowy klucz `newTrip.summary.noInterests`, usunięte `friendInterests`/`friendNoInterests`); `PastTrips` jedna linia znajomi · meta (separator „·” na sztywno); haptyka `FriendCodeBox`. Commit `ec891ed`.
- **2026-12-03 — Z2 CVE:** czysto — 30 advisory tylko w narzędziach dev/build (Expo CLI, Metro, jest), nic w aplikacji. `expo-haptics`/`expo-clipboard` zaakceptowane wcześniej (ui-polish-motion P2, P11).
- **2026-12-03 — Z2 tester (telefon Kacpra, Expo Go):** PASS — arkusze z menu ⋮ (budżet, nazwa i zdjęcie, usuń → Anuluj), loty, usuwanie zdjęcia → Anuluj, arkusz awatara, jeden baner offline (4 linie, zrzut do oceny Kacpra), brak podwójnego nagłówka Discover, ustawienia w ciemnym motywie, przejścia stosu/arkuszy. **FAIL** — Plan: „Couldn't load the plan.”. **Drobny** — na Discover pływający przycisk ⚙ zasłania koniec podtytułu. UNKNOWN — podsumowanie kreatora, minione podróże (brak na koncie), haptyka, Reduce Motion / Dynamic Type / <360dp, dwa usunięcia pod rząd (celowo pominięte).
- **2026-12-03 — przyczyna FAIL Planu (nie regresja tej gałęzi):** Supabase zwraca 200, ale wiersz `trip_plans` dla podróży ma 8 dni z `cityPlaceId` zamiast `cityIata` — zapisany przez wdrożoną Edge Function z niezmergowanej gałęzi `fix/plan-nearby-cities` (PR #59). `StoredPlanDaySchema` na `main` i tutaj wymaga `cityIata`, więc parsowanie Zod pada → stan błędu. Rozwiązanie: zmergować PR #59 (osobne zadanie). Dodatkowo: `error.message` z `trip-plan.ts` nie jest nigdzie logowany.
- **2026-12-07 — zębatka na Discover: bez zmian w kodzie.** Zrzut z testu pokazuje szary, półprzezroczysty przycisk ⚙ — to pływająca nakładka narzędzi deweloperskich Expo Go, nie element aplikacji (explorer: w `src/` jedyna zębatka to `IconButton` na Profilu, `ProfileScreen.tsx:119`; trasa Discover ma tylko `headerLeft`). W buildzie produkcyjnym jej nie ma.
- **2026-12-14 — wznowienie (gałąź `docs/ui-design-audit-fixes-close` z `origin/main` `83fbb3d`):** `feature/ui-polish-motion` zmergowana (PR #61, 2026-12-13), końcowy verifier gałęzi z CodeRabbit PASS 2026-12-09 (zob. `prompts/ui-polish-motion/plan.md`). PR #59 (`fix/plan-nearby-cities`, przyczyna FAIL Planu) zmergowany 2026-12-13. Kacper: **P3-c odłożone** do osobnego zadania; Z2 — powtórzyć na emulatorze tylko scenariusz Planu (cve-auditor przed testerem).
- **2026-12-14 — Z2 zamknięte.** Bramka na `origin/main` `83fbb3d`: `pnpm typecheck` ✅, `pnpm lint` ✅, `pnpm test --maxWorkers=2` ✅ 286/286 zestawów, 5996/5996 testów. cve-auditor CLEAN (34 advisories, wszystkie w narzędziach dev/build; `css-what` przez `react-native-svg` w runtime, ale nieosiągalny — brak `SvgCss*` w kodzie). Tester (emulator-5556, Expo Go SDK 58, tryb adb — mobile-mcp nie łączy się; Metro z tej gałęzi na 8082, bo Metro na 8081 z głównego checkoutu nie odpowiadało): **PASS** — Plan podróży „Test replan 2” pokazuje dni i pozycje, bez „Couldn't load the plan.”, 0 błędów `ReactNativeJS` w logcat. Końcowy verifier całej gałęzi z CodeRabbit: PASS 2026-12-09 (CodeRabbit częściowo — limit 150 plików) (`prompts/ui-polish-motion/plan.md`); ta gałąź zmienia tylko plan.

---

## Ryzyka i otwarte pytania do Kacpra
- **Q1 — Zakres P3 (polish i podział dużych plików):**
  - (a) *(Rekomendacja)* Realizujemy rdzeń **P0–P2** + opcjonalnie mały polish **P3-a/P3-b**, a podział dużych plików (**P3-c**: `CurrentTrip`, `SettingsScreen`, `ProfileScreen`) wydzielamy do osobnego zadania/PR.
  - (b) Tylko rdzeń **P0–P2** (bez P3).
  - (c) Wszystko razem (**P0–P3**, łącznie z P3-c).
- **Q2 — Przesuwany wskaźnik w `SegmentedControl` (konflikt z wcześniejszą decyzją P4):**
  - Audyt ruchu proponuje przesuwany wskaźnik `translateX` (160 ms), ale Twoja decyzja **P4** wyłączyła animację wskaźnika.
  - (a) *(Rekomendacja)* Zostawić bez animacji wskaźnika (utrzymać P4).
  - (b) Zmienić P4 i dodać szybkie przesuwanie `translateX` (160 ms, `easeOutStrong`, natychmiast przy Reduce Motion).
- **Q3 — Położenie przycisku usuwania w `ExpenseSheet` (P0 #8):**
  - (a) *(Rekomendacja)* Przenieść usuwanie do `IconButton(Trash2)` w prawym górnym rogu nagłówka arkusza (czysta strefa kciuka pod „Zapisz”).
  - (b) Zostawić na dole jako odseparowany wiersz ghost/secondary z dividerem nad przypiętym footerem z Primary CTA.
- **Q4 — Silnik przeciągania w `BottomSheet` (P0 #4):**
  - (a) *(Rekomendacja)* Ulepszyć obecny `PanResponder` o flick `vy > 0.5`, tłumienie `dy < 0`, blokadę multi-touch i pomiar `onLayout` (mniejsze ryzyko regresji w testach).
  - (b) Przepisać drag w całości na `Gesture.Pan()` z `react-native-gesture-handler` (pełny UI thread, wymaga aktualizacji mocków/testów gestu).
- **Ryzyko:** Reanimated i gesty są zmockowane w Jest — testy potwierdzają konfigurację, tokeny i kontrakty a11y, natomiast odczucie fizyki dragu, płynność 60/120 fps i brak przycięć Dynamic Type weryfikuje `tester` na urządzeniu.
