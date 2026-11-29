# Zadanie: Redesign UI na Alpine Origin
Status: czeka na akceptację

Źródło: handoff z Claude Design w `docs/design/` (`DESIGN.md`, `tokens.json`, `alpine.css`, `README.md`,
`screens/*.dc.html`, `screensImage/*.png`, `images/`), prompt `docs/design/CLAUDE_CODE_PROMPT.md` („rule” od Kacpra,
2026-11-29).

## Zrozumienie i założenia
- Wygląd całej aplikacji przechodzi z Sunline Editorial na Alpine Origin: zieleń lasu jako marka, osobny gradient
  szmaragd → turkus → fiolet tylko dla AI, fonty Manrope + Inter. Do tego dochodzą nowe funkcje z makiety (D5), ale
  jako osobne zadania (Część B).
- Pliki `.dc.html` i PNG to referencja wizualna, nie kod do przeniesienia. Budujemy w RN + Expo + TS z `tokens.ts`,
  `expo-image`, `expo-linear-gradient`, `lucide-react-native` (wszystkie są już w `package.json`).
- Ścieżki z handoffu tłumaczymy na nasze repo: `apps/mobile/src/…` → `src/…`, `design/travelo-design-handoff/` →
  `docs/design/`, `design/screens-png/` → `docs/design/screensImage/`. Słowniki: `src/i18n/locales/{en,pl}.json`.
- Plików (PNG, `.dc.html`, kod) orchestrator nie przegląda sam. Robi to explorer na Haiku 5.5 (medium), a
  orchestrator pracuje na jego raportach.
- **Część A jest gotowa, gdy:**
  - każdy ekran z indeksu handoffu (1A–5C + TabBar) jest zbudowany na nowych tokenach, w Light i Dark z tych
    samych komponentów;
  - cały tekst idzie przez i18n (`pl` + `en`), cele dotyku mają ≥ 48 dp;
  - propozycje AI nigdy nie wyglądają jak potwierdzone punkty (DESIGN.md §12);
  - `src/theme/sunline/` i `src/theme/legacy/` są usunięte;
  - suite, `pnpm typecheck` i `pnpm lint` są zielone;
  - tester daje PASS w obu motywach, a końcowy verifier + CodeRabbit dają PASS.

### Decyzje Kacpra (2026-11-29)
- **D1. Pliki context:** `docs/design/DESIGN.md` zastępuje `context/design-context.md` (dochodzi sekcja „Notatki
  projektu” z decyzjami z tego planu). `context/app-context.md` przywracamy z gita bez zmian.
- **D2. Tokeny w kształcie Alpine:** nazwy 1:1 z DESIGN.md i README (`colors[theme].surfaceSecondary`,
  `semantic.success.light`, `interestColors`, `aiGradients`, `imageScrims`, `brand`, `elevation.level1…4`).
  Obecny Sunline trafia tymczasowo do `src/theme/sunline/`, a komponenty i ekrany migrują krok po kroku. Na końcu
  kasujemy `src/theme/sunline/` **i** stary `src/theme/legacy/`.
- **D3. Kreator ma 4 kroki:** Loty → Znajomi → Budżet → Podsumowanie. Krok Znajomi nie ma makiety, więc dostaje
  wygląd z tych samych komponentów co 2A–2C.
- **D4. Review po każdej fali:** każdy krok to osobny commit z własnym verifierem. Po fali orchestrator pokazuje
  zrzuty Light/Dark i czeka na „ok”.
- **D5. Zakres to frontend + nowe funkcje.** Ekrany mają być 1:1 z makietą.
  - **Część A (ten plan):** redesign, czyli wygląd plus wszystko, co da się pokazać z danych, które już mamy.
  - **Część B:** każda nowa funkcja to osobne zadanie z własnym `plan.md`, gałęzią i sub-sesją, zbudowane na
    komponentach z Części A.
- **D6. Kolory zainteresowań:** mapowanie 1:1 bez zmian w Zod: `food`→Food, `culture`→Culture, `nature`→Nature,
  `fun`→Nightlife, `relax`→Chill, `active`→Adventure. Kolor Budget zostaje w tokenach, nieużywany.
- **D7. Paywall 5D:** własny ekran wg makiety zamiast natywnego paywalla RevenueCat (Część B10).
- **D8. Gradient tylko dla AI:** PRO (przycisk trialu, baner Go PRO, odznaka) jest w zieleni marki, nie w gradiencie
  AI (DESIGN.md §12.1). Sunline'owy wyjątek „gradient PRO” znika.
- **D9. i18n:** każdą falę otwiera krok „N.0 i18n”. Jeden frontend-agent dodaje wtedy wszystkie klucze fali w `pl` i
  `en`, z testem obecności kluczy. Pozostałe kroki fali słowników nie edytują. Brak klucza w trakcie kroku oznacza
  `Status: question`, a klucz dopisuje właściciel i18n.
- **D10. Licznik kreatora:** „Krok X z 4”, gdy organizator jedzie z towarzyszami, i „X z 3”, gdy jedzie sam (jak dziś).
- **D11. Mail z kodem logowania** przechodzi na kolory Alpine (krok backend 24b).

### Decyzje orchestratora (techniczne, do akceptacji razem z planem)
- **O1.** `usePillClearance` zachowuje dzisiejszą semantykę (offset + wysokość pigułki). Odstęp +24 z README każdy
  ekran ustawia u siebie, więc krok 8 nie rusza 7 wywołań.
- **O2.** Krok 2 dostarcza alpejski `DarkThemeScope`, żeby 23c nie musiał edytować `src/theme/`.
- **O3.** Jeden test „brak hexów”, utworzony w kroku 2. Skanuje każdy plik `src/`, który już nie importuje
  `@/theme/sunline` ani `@/theme/legacy`, więc obejmuje kolejne pliki sam, w miarę migracji. Krok 24 rozszerza go na
  cały `src/`.
- **O4.** `src/theme/**` należy tylko do kroków 2 i 24. Gdy krok ekranu potrzebuje brakującego tokena, wraca
  `Status: question`, a token dodaje osobny krok między falami (po decyzji Kacpra, rule „stop and propose”).
- **O5.** `src/app/_layout.tsx` edytują tylko kroki 2 (fonty), 8 (wszystkie nagłówki Stack) i 24 (usunięcie starych
  fontów).
- **O6.** Wspólny test wyglądu kreatora (`src/__tests__/app/trips/new/look.test.tsx`) krok 12 dzieli na
  `look-friends`, `look-budget` i `look-summary`, bez zmiany asercji. Ich właścicielami są kroki 13, 14 i 15.

## Podejście
1. **Najpierw dokumenty, potem audyt tokenów bez kodu, stop.** Rule każe zaproponować brakujący token do `tokens.ts`
   i DESIGN.md, zanim zostanie użyty. Dlatego krok 1 to raport braków, a fundament powstaje dopiero po decyzji Kacpra.
2. **Fundament w jednym kroku:**
   - przeniesienie Sunline (tylko przepisanie importów, ok. 150 plików);
   - nowy Alpine `tokens.ts` i `useTheme`;
   - fonty Manrope + Inter.

   Po tym kroku aplikacja wygląda jak dziś.
3. **Komponenty współdzielone równolegle, potem ekrany równolegle** (fale niżej). Na końcu sprzątanie, audyt CVE,
   tester i dokumentacja.
4. **Istniejące komponenty przerabiamy w miejscu**, z tą samą nazwą i API, dokładając warianty. Nowe tworzymy tylko
   tam, gdzie odpowiednika nie ma (DESIGN.md §14.5).

| Handoff | U nas | Akcja | Krok |
|---|---|---|---|
| `Button variant` (primary 52 / secondary, ghost, destructive 48) | `PrimaryButton`, `TextButton` | przerobić, dołożyć warianty | 3 |
| `AIButton` | — | nowy (etykieta na rdzeniu `evergreen`, §2.6) | 3 |
| `IconButton plain / floating` | `IconButton`, `HeroIconButton` | przerobić | 3 |
| `TextInput label state` | `Field`, `TextField`, `AmountField`, `AirportField`, `DateTimeField*` | przerobić | 4a |
| `InterestChip` md/sm, `.chip.on` | `Chip`, `InterestChips` | przerobić (kolory wg D6) | 4b |
| `SegmentedControl` | `SegmentedControl` | przerobić | 4b |
| `Card outlined / grouped` | `Card` | przerobić | 5 |
| `BottomSheet` | `BottomSheet` | przerobić | 5 |
| `Avatar`, `AvatarStack` | — | nowe | 6 |
| `FriendCodeBox` | `features/profile/FriendCode.tsx` | przenieść do `src/components/` i przerobić | 6 |
| `AIBadge`, `AISuggestionCard` | — | nowe | 7 |
| `TimelineRow confirmed / next / ai / transit` | — (+ `LayoverLabel`) | nowy | 7 |
| `BottomTabPillBar` | `PillNav` | przerobić | 8 |

Odrzucona alternatywa: przepisanie wszystkiego naraz na nowe nazwy komponentów (`Button` zamiast `PrimaryButton`).
Taki krok dotyka każdego ekranu jednocześnie i nie da się go zweryfikować małymi diffami.

**Agenci:**
- cały kod w Części A robią agenci `frontend` (Sonnet), kilka instancji równolegle na rozłącznych plikach;
- jedyny krok `backend` to 24b (mail);
- każdy krok sprawdza osobny `verifier` (Haiku);
- inwentaryzacje tekstów i porównania z PNG robi `explorer` (Haiku 5.5, medium).

## Struktury danych (Zod)
**Część A nie zmienia schematów.**
- Elementy makiety, które potrzebują nowych danych, w Części A nie są renderowane: bez atrap i bez danych wpisanych
  na sztywno. Wchodzą razem ze swoją funkcją z Części B.
- Dane, które już mamy, a dziś ich nie pokazujemy, zaczynamy pokazywać (raport explorera z 2026-11-29):
  - podróż: `trip.travellerCount`, `trip.dailyBudget` i suma budżetu (`expense-budget.ts`), przeniesienie z dnia
    poprzedniego (`TodayBudgetSchema`);
  - loty: `segment.flightNumber`, czas lotu (`formatDuration`);
  - podróżni: `member.interests` i pasek wspólnych zainteresowań (liczony z `interests`);
  - plan: `planItem.forPeople`, dni planu jako zakładki;
  - wydatki: kategoria jako tekst, „Dziś” w nagłówku dnia, „dzień N z M”;
  - profil: daty minionych podróży, sekcja zainteresowań.

## Część B — nowe funkcje z makiety (osobne zadania, każde z własnym planem)
Każda wymaga decyzji o zachowaniu i zwykle przechodzi drogę Zod → migracja → backend → frontend. Kolejność ustala
Kacper. Startują po scaleniu Części A do `main`, bo potrzebują nowych komponentów.

| # | Funkcja | Ekran | Co brakuje dziś |
|---|---|---|---|
| B1 | Dodawanie, edycja i usuwanie znajomego z ekranu podróży | 1A | brak hooków add/update/remove member |
| B2 | Zdjęcie z aparatu („or take one now”) | 1A | tylko galeria |
| B3 | Podział wydatku na osoby (awatary „Split between…”) | 3A | `ExpenseSchema` ma jedno `memberId` |
| B4 | Plan AI: godziny, dojazdy, loty w osi czasu, „Add to itinerary” / „Adjust”, stan potwierdzony | 4A, 4B | `slot` bez godzin, brak transit i flagi potwierdzenia |
| B5 | Filtry zainteresowań w Odkrywaj i pager jednej karty | 4B | request bez filtra |
| B6 | Miasto lub lotnisko domowe („Organizer · Warsaw”) | 5A, 5B | brak pola w profilu |
| B7 | Edycja profilu: nazwa wyświetlana, presety awatarów, zdjęcie w edycji, sprawdzanie nicku na żywo, waluta domyślna, pomijalne zainteresowania | 5B | brak pól; `interests` min 1 |
| B8 | Kod znajomego (makieta: 8 cyfr, `FriendCodeSchema`: 6 znaków A–Z/2–9) i przycisk kopiuj | 5A | konflikt formatu |
| B9 | Mapy offline i rozmiar cache w Ustawieniach | 5C | brak funkcji; zakres offline to decyzja Kacpra |
| B10 | Własny paywall PRO: oferty RevenueCat, Yearly/Monthly, trial, przywracanie, tabela Free vs PRO | 5D | czytamy tylko `useIsPro` |
| B11 | Kreator: dwa numery lotu na odcinek („QR 260 · QR 956”); makieta ma budżet tylko „na osobę”, my mamy Wspólny/Indywidualny | 2A, 2B | jeden `flightNumber`; tryb budżetu |
| B12 | Organizator jako podróżny z zainteresowaniami („Anna · You”) | 1A | wiersz właściciela wykluczony z członków |

## Testy
Zasady dla każdego kroku z kodem (Jest + RNTL, `--maxWorkers=2`):
- **Tokeny (krok 2):**
  - parytet `tokens.ts` z `docs/design/tokens.json`: każdy kolor Light i Dark, interest, semantic, gradient, scrim,
    elevation;
  - kontrast AA dla par tekst/tło z DESIGN.md §2.5;
  - test „brak hexów” (O3);
  - `useTheme` zwraca oba motywy.
- **Komponenty:** każdy stan z `Components.dc.html` i `Components.png` (default, pressed, disabled, loading, error,
  selected). Asercje sprawdzają:
  - `accessibilityState`, `accessibilityRole`;
  - etykiety z i18n;
  - wymiary ≥ 48 dp;
  - kolory z `colors[theme]` w wymuszonym Light i Dark.
- **Kontrakt AI (DESIGN.md §12):** `TimelineRow kind="ai"` i `AISuggestionCard` renderują `AIBadge` i gradient, a
  `kind="confirmed"` nie ma ani jednego, ani drugiego. Test pada, gdy oba wyglądają tak samo.
- **Ekrany:**
  - istniejące testy zachowania zostają; wolno zmieniać tylko selektory i teksty opisujące wygląd, nigdy osłabiać
    asercji;
  - nowe testy na sekcje z makiety, na nowo pokazane dane i na stany loading / empty / error / offline, w `pl` i `en`.
- **i18n (N.0):** test, że każdy nowy klucz fali istnieje w `pl` i `en`.
- **Sprzątanie:**
  - nic nie importuje `@/theme/sunline` ani `@/theme/legacy`;
  - fonty Fraunces i DM Sans nie są ładowane;
  - test maila z kodem sprawdza kolory Alpine.

## Pliki
- **Dokumenty:** `context/design-context.md` (z `docs/design/DESIGN.md`), `context/app-context.md` (przywrócony),
  `CLAUDE.md` (link do handoffu), `docs/architecture/{frontend,decisions,known-limitations}.md`,
  `docs/development/commands.md`.
- **Theme:** `src/theme/**`, `package.json` i lockfile, `src/app/_layout.tsx`, `src/hooks/usePreferences.ts`.
- **Komponenty:** `src/components/*` według tabeli w „Podejściu”, plus nowe `AIButton`, `Avatar`, `AvatarStack`,
  `FriendCodeBox`, `AIBadge`, `AISuggestionCard`, `TimelineRow`.
- **Ekrany:** `src/features/{home,drawer,trip-create,trip-photos,expenses,plan,discover,profile,nav,auth,legal}/*`,
  `src/app/**`, `src/__tests__/app/**`, `src/i18n/locales/{en,pl}.json`.
- **Mail (24b):** `src/schemas/__tests__/code-email-template.test.ts` i szablon maila w `supabase/`.

## Skille
- `frontend-design` — kroki 3–23 — struktura i jakość UI; podporządkowany DESIGN.md (makieta wygrywa).
- `frontend-ui-engineering` — kroki 3–23 — dostępność, stany, Dynamic Type.
- `test-driven-development` + `incremental-implementation` — każdy krok z kodem.
- `ui-taste` — verifier przy krokach z ekranami — dopracowanie wizualne względem PNG.
- `source-driven-development` — krok 2 — `expo-font` / `@expo-google-fonts/*`, `expo-linear-gradient`.
- `code-review-and-quality` — krok 27 (verifier + CodeRabbit).

## Kroki
**Każdy krok ekranu (9a–23d) ma tę samą kolejność:**
1. Inwentaryzacja (explorer, Haiku): lista użytych komponentów i potrzebnych danych, wpisana do dziennika. Brak
   danych oznacza `Status: question`.
2. Testy (red).
3. Budowa.
4. Porównanie z `.dc.html` i PNG z `docs/design/screensImage/`.

- [ ] 0. [orchestrator] Przygotowanie gałęzi i dokumentów:
  - gałąź `feature/alpine-redesign` z aktualnego `origin/main`;
  - commit handoffu (`docs/design/`, razem z `screensImage/`);
  - D1, czyli design-context = DESIGN.md + „Notatki projektu” (D1–D11, O1–O6, tłumaczenie ścieżek, mapowanie D6) i
    przywrócenie app-context;
  - linki w `CLAUDE.md`.

  Weryfikacja: grep bez martwych odwołań, verifier.
- [ ] 1. [orchestrator + explorer] **Audyt tokenów:** `alpine.css` + `tokens.json` + DESIGN.md kontra to, co musi
  mieć nowy `tokens.ts`. Do tego lista tokenów aplikacji z Sunline bez odpowiednika w Alpine (`partnerBrand`,
  `drawer`, `coverPicker`, `splash`, `emptyState`, `offlineBanner`, `screenMetrics` …).
  - Znane braki: `onError`, `numericDisplay` (32/38 Inter 700 tabular), `scrimInk`.
  - Wynik idzie do planu, potem **stop i decyzja Kacpra**.

  Weryfikacja: raport obejmuje każdą zmienną z `alpine.css`.
- [ ] 2.0. [cve-auditor] `@expo-google-fonts/manrope` i `@expo-google-fonts/inter` (tryb pakietu). EXISTS albo
  UNKNOWN oznacza pytanie do Kacpra.
- [ ] 2. [frontend] **Fundament:**
  - `tokens.ts` → `src/theme/sunline/tokens.ts` (tylko importy, ok. 150 plików);
  - nowy Alpine `tokens.ts` z decyzjami z kroku 1;
  - `useTheme` udostępnia Alpine obok Sunline, plus alpejski `DarkThemeScope` (O2);
  - fonty Manrope + Inter;
  - test „brak hexów” (O3).

  Weryfikacja: suite zielony, aplikacja startuje bez zmian wizualnych.
- [ ] 3. [frontend] Przyciski: `PrimaryButton` (+ secondary/ghost/destructive), `TextButton`, `IconButton`,
  `HeroIconButton` (floating), `Fab` (56 dp), `usePressScale`, nowy `AIButton`.
- [ ] 4a. [frontend] Pola: `Field`, `TextField`, `AmountField` (`numericDisplay`), `AirportField`,
  `DateTimeField{,.android,.web}`, `DateTimeFieldBase`.
- [ ] 4b. [frontend] Wybór: `Chip`, `InterestChips` (md 36 / sm 28, hit 48, `.on`, D6), `SegmentedControl`,
  `StepIndicator` (styl „trasy” z 2A), `Stepper`, `CoverPicker`, `CoverImage`.
- [ ] 5. [frontend] Powierzchnie: `Card` (outlined/grouped), `BottomSheet` (scrim, radius 24), `ConfirmDialog`,
  `Snackbar`, `OfflineBanner`, `SkeletonBlock`, `SyncIndicator`.
- [ ] 6. [frontend] Ludzie: nowe `Avatar`, `AvatarStack` i `FriendCodeBox` (z `features/profile/FriendCode.tsx`,
  stary plik usunięty, jeden import w `ProfileScreen`).
- [ ] 7. [frontend] AI i oś czasu: nowe `AIBadge`, `AISuggestionCard`, `TimelineRow` (confirmed / next / ai / transit),
  przerobiony `LayoverLabel`, test kontraktu AI.
- [ ] 8. [frontend] Nawigacja: `PillNav` w wyglądzie `BottomTabPillBar` (64 wys., 16 odstępu, `surfaceElevated`,
  border 1, elevation 2), `features/nav/{usePillClearance,tabs}.ts` (O1), `(tabs)/_layout.tsx`, nagłówki Stack w
  `src/app/_layout.tsx` (O5).
- [ ] 9a. [frontend] 1A, powłoka:
  - `CurrentTrip` z kartami metryk, Lotami (numery, czasy), Podróżnymi (awatary, zainteresowania, pasek wspólnych)
    i Budżetem (dziennie, suma);
  - `HomeSkeleton`, `HeroMenuButton`, `TripMenuButton`;
  - `TripHero` 16:7 z `headerScrim`, `TripHeroSkeleton`, `TripsEmptyIllustration`;
  - `(tabs)/index.tsx`.
- [ ] 9b. [frontend] 1A, dodatki: `PhotoStrip` / `PhotoTile` (dropzone z przerywaną ramką), `TripSpendChart`.
- [ ] 10. [frontend] 1B Szuflada: `TripsDrawer` (liczba osób, przycisk zamknięcia), `(drawer)/_layout.tsx`.
- [ ] 11. [frontend] 1C Menu podróży: `TripMenuSheet` (nagłówek z okładką, podpisy wierszy), `BudgetSheet`,
  `TripDetailsSheet`, `DeleteTripSheet`.
- [ ] 12. [frontend] 2A Kreator, Loty, razem ze wspólną powłoką: `WizardScreen`, `SegmentCard`, `steps.ts` (D10),
  `trips/new/{_layout,index}.tsx`, podział `look.test` (O6).
- [ ] 13. [frontend] Kreator, Znajomi (D3): `friends.tsx`, `FriendCard`.
- [ ] 14. [frontend] 2B Kreator, Budżet (rozpisanie „100 PLN × 2 × 27 dni”).
- [ ] 15. [frontend] 2C Kreator, Podsumowanie.
- [ ] 16. [frontend] 3A Wydatki, pusty i lista: `src/features/expenses/**`, `(tabs)/expenses.tsx`.
- [ ] 17. [frontend] 4A Plan AI: `PlanScreen` (nagłówek „Plan”), `PlanResult` (dni jako zakładki, `forPeople` jako
  chipy, karty propozycji AI), `TripPlanSide`, `EmptyScreen`.
- [ ] 18. [frontend] 4B Odkrywaj: `src/features/discover/**`, `src/app/discover.tsx`.
- [ ] 19. [frontend] 5A Profil: `ProfileScreen` (sekcja zainteresowań), `TravelStatsCard`, `PastTrips` (daty, liczba
  dni), `ProBadge` w zieleni marki (D8).
- [ ] 20. [frontend] 5B Edycja profilu (tylko istniejące pola: nick i zainteresowania).
- [ ] 21. [frontend] 5C Ustawienia: baner Go PRO w zieleni marki (D8), motyw i język jako przełączniki w wierszu (z
  opcją „Systemowy”), opis przy usuwaniu konta, `DeleteAccountDialog`.
- [ ] 23a. [frontend] Bez makiety, logowanie: `WelcomeScreen`, `SignInSheet`, `EmailScreen`, `CodeScreen`,
  `AuthFormScreen`, przyciski partnerów, `(auth)/*`, `auth/callback.tsx`.
- [ ] 23b. [frontend] Bez makiety, onboarding: `ProfileSetupScreen`, `AvatarPicker`, `onboarding.tsx`.
- [ ] 23c. [frontend] Bez makiety, media: `PhotoViewer`, `DeletePhotoSheet`, `AvatarViewer`, `AvatarSheet`,
  `avatar.tsx`, `trips/[tripId]/photos.tsx`.
- [ ] 23d. [frontend] Bez makiety, powłoka i plan: `AppLoading`, `FullScreenError`, `AnimatedSplash`, `LegalScreen`,
  `legal/[doc].tsx`, `PlanWizard`, `PlanGenerating`.
- [ ] 24. [frontend] Sprzątanie:
  - usunięcie `src/theme/sunline/` i `src/theme/legacy/` (z testami);
  - usunięcie fontów Fraunces i DM Sans;
  - test „brak hexów” obejmuje cały `src/`;
  - usunięcie nieużywanych kluczy i18n.
- [ ] 24b. [backend] Mail z kodem logowania w kolorach Alpine (D11): szablon w `supabase/` i
  `code-email-template.test.ts`.
- [ ] 25. [cve-auditor] Pełny audyt (opus 5.5, low). EXISTS albo UNKNOWN oznacza pytanie do Kacpra.
- [ ] 26. [tester] Scenariusze ręczne (niżej) na emulatorze, w Light i Dark.
- [ ] 27. [orchestrator] Dokumentacja (`docs/architecture/frontend.md`, `decisions.md`, `known-limitations.md`,
  „Notatki projektu”), potem verifier końcowy całej gałęzi + CodeRabbit.

## Fale
Każdą falę z krokami frontend otwiera **N.0 i18n** (D9). Po każdej fali jest stop na review Kacpra (D4).

| Fala | Kroki (równolegle) | Zależy od |
|---|---|---|
| 0 | 0 → 1 (stop: decyzja o tokenach) | — |
| 1 | 2.0 → 2 (sam w fali, ok. 150 plików importów) | 1 |
| 2 | 2.N i18n → **3, 4a, 4b, 5, 8** | 2 |
| 3 | 3.N i18n → **6, 7, 9b, 10, 11** | 3, 4a, 4b, 5 |
| 4 | 4.N i18n → **9a, 12, 16, 17, 18** | 6, 7, 11 |
| 5 | 5.N i18n → **13, 14, 15, 19, 20** | 12, 6 |
| 6 | 6.N i18n → **21, 23a, 23b, 23c, 23d** | 8, 9a, 17 |
| 7 | **24, 24b** | wszystkie powyżej |
| 8 | 25 → 26 → 27 | 24, 24b |

W każdej fali najwyżej 5 równoległych agentów frontend, każdy z własnym verifierem.

## Weryfikacja
- **Każdy krok:** red → green, pełny suite + `pnpm typecheck` + `pnpm lint` zielone, verifier PASS, commit.
- **Każda fala:** zrzuty Light/Dark z emulatora i porównanie z PNG przez explorera (Haiku). Metro i emulator zamykane
  po sobie, `--maxWorkers=2`. Potem stop i „ok” Kacpra.
- **Scenariusze testera (krok 26):**
  - start i 1A (z podróżą i bez), szuflada, menu podróży;
  - kreator w wersji 4-krokowej i 3-krokowej (sam);
  - wydatki, pusty i lista, FAB;
  - Plan AI (potwierdzone kontra propozycje AI, zakładki dni), Odkrywaj;
  - Profil → Edycja → Ustawienia;
  - logowanie i onboarding, przeglądarka zdjęć, podgląd awatara;
  - przełączenie Light ↔ Dark i PL ↔ EN;
  - offline (baner, zablokowane akcje), Dynamic Type 1.3×.

## Dziennik postępu
- 2026-11-29: szkic planu. Explorer (Haiku) zmapował ekrany na kod i wypisał braki danych (→ Część B). Task-planner
  ułożył fale. Odpowiedzi Kacpra to D1–D11.

## Ryzyka i otwarte pytania
- **R1. README kontra DESIGN.md:** zakładki Trip | Expenses | Plan | Profile i pływający tab bar są już w aplikacji,
  więc zostają. Gradient PRO rozstrzyga D8, a „Save 37%” policzy B10 z cen sklepu.
- **R2. Ekrany bez makiety (23a–d):** dostają tokeny Alpine przez wspólne komponenty, bez nowego układu.
- **R3. Obecne funkcje, których makieta nie pokazuje, zostają w nowym stylu:**
  - wykres wydatków (1A), pasek zdjęć, wydatki na osobę (3A);
  - regeneracja planu i limit, kreator i generowanie planu;
  - Wspólny/Indywidualny, „Dodaj przesiadkę”, liczba towarzyszy w 2A;
  - „Styl wykresu” i Subskrypcja w Ustawieniach;
  - wszystkie stany loading / error / offline.
- **R4. PNG** leżą w `docs/design/screensImage/` (22 pliki). Porównuje z nimi explorer, verifier i tester.
- **R5. Zdjęcia w `docs/design/images/` są zastępcze.** Zostają obecne okładki aplikacji, a licencjonowane zdjęcia
  to osobne zadanie.
- **R6. Nowe zależności:** `@expo-google-fonts/manrope`, `@expo-google-fonts/inter` (krok 2, po 2.0).
- **R7. Duża gałąź:** ok. 35 commitów, a w trakcie wygląd jest mieszany. Gałąź nie wchodzi do `main` przed krokiem
  27. Największe ryzyko to krok 2 (ok. 150 plików w jednym diffie), który musi przejść w całości przed falą 2.
