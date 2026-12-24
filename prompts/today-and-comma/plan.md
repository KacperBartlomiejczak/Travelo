# Zadanie: „dziś” po północy i przecinek w kwocie po angielsku
Status: zrobione

Gałąź: `fix/today-and-comma` (z `origin/main` 72a30f6e, potem wciągnięty `main` z PR 132). Dwa błędy z audytu z 2026-12-24, dwa osobne commity.

## Zrozumienie i założenia

**Błąd 1: „dziś” zostaje wczorajsze, gdy aplikacja przeżyje północ w pamięci.** React Compiler zapamiętuje datę odczytaną w czasie renderu, więc rano:
- Plan (`PlanResult.tsx:81`) otwiera się na wczoraj, a „Przebuduj resztę dnia” stoi przy wczorajszym dniu, choć przebudowuje prawdziwe dziś;
- panel podróży (`TripsDrawer.tsx:61`) i Profil (`ProfileScreen.tsx:95,97`) trzymają zakończoną wczoraj podróż w „Nadchodzących” i poza statystykami;
- Budżet (`ExpensesScreen.tsx:147`) pokazuje wczorajsze „zostało na dziś”, dopóki coś nie odświeży ekranu.

Karta budżetu na ekranie głównym (`CurrentTrip.tsx:699-706`) robi to już dobrze.

**Błąd 2: w angielskiej wersji „12,50” jest odrzucane.** Aplikacja jest po angielsku dla każdego języka poza polskim, a klawiatura iOS pokazuje separator regionu telefonu. Niemiec ma na niej tylko „,”, więc nie wpisze centów w wydatkach, w arkuszu budżetu ani w kroku budżetu w kreatorze.

**Gotowe, gdy:** oba błędy mają test, który najpierw był czerwony; powiązane testy, typecheck i lint są zielone; plan i dokumentacja zaktualizowane.

Założenia:
- Zegary bez zmian: strefa celu podróży na ekranie głównym i w Budżecie, data telefonu w Planie, panelu i Profilu.
- Data odświeża się przy powrocie na ekran, przy powrocie aplikacji na wierzch i przy każdym renderze. Bez budzika na północ: ekran otwarty i nietykany o północy zmieni się dopiero przy następnym z tych zdarzeń.

## Podejście

**Błąd 1:** jeden hook `src/hooks/useToday.ts`, `useToday(timeZone?)`: ze strefą używa istniejącego `todayIn`, bez niej `deviceToday`.
- W środku `useSyncExternalStore` z nasłuchem `AppState` plus `useIsFocused()`. React odczytuje wtedy datę ponownie przy każdym renderze, czego kompilator nie zapamięta.
- Odrzucone: przeniesienie 1:1 obecnego `useState` + `useFocusEffect`. W Budżecie byłoby krokiem wstecz (dziś data odświeża się tam przy każdym renderze), a panelu by nie naprawiło.
- Potrzebny jest też odczyt dla wersji webowej (`output: static`), bo panel renderuje się na serwerze.

**Panel nie jest ekranem.** Sprawdzone w kodzie expo-router: jego fokus to fokus całego ekranu z szufladą, więc otwarcie panelu go nie zmienia. Dlatego hook wołamy w `Panel` w `src/app/(drawer)/_layout.tsx`, który już renderuje się przy otwarciu (`useDrawerStatus`), a `TripsDrawer` dostaje `today` jako prop.

**Plan:** hook w `TripPlanSide`, a `PlanResult` dostaje `today` jako wymagany prop. Własne `localToday()` w `PlanResult` znika (kopia `deviceToday`).

**Błąd 2:** w `parseAmountToMinor`, tylko dla locale z kropką: pojedynczy przecinek i po nim jedna lub dwie cyfry na końcu to przecinek dziesiętny.

| Wpis (en) | Dziś | Po zmianie |
|---|---|---|
| `12,50` / `12,5` | odrzucone | 12.50 |
| `1,234` | 1234 | 1234 |
| `1,234.5` | 1234.50 | 1234.50 |
| `1,2,3` | odrzucone | odrzucone |
| `1,5` w JPY | odrzucone | odrzucone (jen nie ma groszy) |

Odrzucone: czytanie separatora z regionu telefonu. Większa zmiana, a przecinek z innej klawiatury dalej by nie działał.

## Struktury danych (Zod)
Bez zmian.

## Testy

**Zmiana istniejącego testu (wymaga zgody Kacpra):** `src/lib/__tests__/money.test.ts:67` oczekuje dziś, że `12,50` USD w `en` będzie odrzucone. To opis starej reguły. Wiersz przechodzi z listy „odrzuca” na listę „czyta jako 1250”.

Krok 1 (najpierw czerwone):
- `TripPlanSide`: po północy i powrocie aplikacji na wierzch `PlanResult` pokazuje nowy dzień, a „Przebuduj resztę dnia” jest przy nim.
- `ProfileScreen`: podróż zakończona wczoraj przechodzi do minionych i do statystyk.
- `ExpensesScreen`: numer dnia i „zostało na dziś” przechodzą na nowy dzień; strefa celu dalej używana.
- `TripsDrawer`: sekcje liczone z propa `today`, nie z zegara.
- Panel w prawdziwym układzie (`drawer.test.tsx`): północ mija przy zamkniętym panelu, po otwarciu podróż jest w „Minionych”. **To test ochronny:** Jest nie uruchamia React Compilera, więc przed poprawką może być zielony. Odnotuję to w dzienniku.
- Istniejące testy ekranu głównego (powrót na wierzch, powrót na zakładkę) mają przejść bez zmian.
- W testach Profilu i Budżetu atrapa `expo-router` dostaje `useIsFocused`; asercje bez zmian.

Krok 2 (najpierw czerwone): `12,50` i `12,5` USD oraz `0,99` EUR w `en`. Do tego ochronne: `1,234` → 123400, `1,5` JPY odrzucone, `12,` odrzucone.

## Pliki
- Krok 1: nowy `src/hooks/useToday.ts`; `src/features/home/CurrentTrip.tsx` (tylko `BudgetCard` i import), `src/features/plan/{PlanResult,TripPlanSide}.tsx`, `src/app/(drawer)/_layout.tsx`, `src/features/drawer/TripsDrawer.tsx`, `src/features/profile/ProfileScreen.tsx`, `src/features/expenses/ExpensesScreen.tsx`; ich testy; `docs/architecture/frontend.md`.
- Krok 2: `src/lib/money.ts`, `src/lib/__tests__/money.test.ts`; `docs/architecture/decisions.md`.

## Skille
- test-driven-development — kroki 1 i 2 — czerwony test przed kodem

## Kroki
- [x] 0. `pnpm install --frozen-lockfile` w tym worktree (nie ma w nim `node_modules`; bez nowych zależności)
- [x] 1. [frontend] Hook `useToday` i jego użycie w pięciu miejscach — skill: test-driven-development — najpierw testy: jak wyżej — commit
- [x] 2. [backend] Przecinek dziesiętny w `en` — skill: test-driven-development — najpierw testy: jak wyżej — commit
- [x] 3. Końcowy verifier całej gałęzi z przeglądem CodeRabbit, potem PR

## Weryfikacja
- Testy, typecheck i lint uruchamia tylko główna sesja, jedno naraz na całym Macu, po sprawdzeniu, że nie działa cudzy jest / tsc / eslint. Tylko testy powiązane: `pnpm exec jest --maxWorkers=2 --runTestsByPath ...`.
- Najwyżej jeden subagent naraz i nigdy w czasie testów. Verifier po każdym kroku czyta kod i dostaje wyniki testów; sam ich nie uruchamia.
- Push po każdym commicie, po PASS verifiera.
- `git merge-tree` z `origin/feature/home-weather`, żeby sprawdzić, czy nie ma konfliktu z PR 132.
- Bez testu na telefonie: wymagałby przestawiania zegara. Mogę go dodać, jeśli Kacper chce.

## Ryzyka i otwarte pytania
- **P1 (zgoda Kacpra, 2026-12-24):** zmiana testu `12,50` USD w `en` opisana w „Testy”.
- **P2 (decyzja Kacpra, 2026-12-24: poprawiamy w kroku 1):** ten sam błąd jest w `TripPlanSide.tsx:359`: baner offline po północy dalej mówi „Zapisano dziś, 14:30”. `formatSavedAt` dostaje datę z hooka; test: po północy baner pokazuje datę zamiast „dziś”.
- Waluty z trzema miejscami po przecinku (np. KWD) w `en`: `1,500` dalej znaczy 1500, więc trzech cyfr po przecinku nie da się tam wpisać przecinkiem. Tak działa to i dziś.
- PR 132 też zmienia `CurrentTrip.tsx`, ale nie `BudgetCard`. Ma własny odczyt zegara w `useWeather`; nie ruszamy go.

## Dziennik postępu
- 2026-12-24: plan napisany, czeka na akceptację.
- 2026-12-24: Kacper zaakceptował plan, z banerem (P2).
- Krok 1 (2026-12-24): testy napisane (red ✓: dzień w Planie z przyciskiem przebudowy, baner, Profil, Budżet, panel; ochronny test otwarcia panelu był zielony już przed poprawką, jak zakładał plan). Test banera najpierw był zielony przed poprawką, bo offline ekran odświeża coś innego; przeniesiony do ustawienia „serwer nieosiągalny”, tam czerwony. Nowy `src/hooks/useToday.ts`, użyty w pięciu miejscach i dla banera. Green ✓: 29 zestawów, 999 testów (3 błędy po drodze z `mockRestore` w nowym teście Budżetu, usunięte; ten plik powtórzony 36/36), typecheck ✓, lint ✓. Wynik React Compilera obejrzany: data nie jest zapamiętywana. Verifier: PASS. Skill: test-driven-development.
  - Odstępstwo: atrapa `useIsFocused` doszła też w `ExpenseSheet.test.tsx` (renderuje `ExpensesScreen`).
  - PR 132: scalenie na próbę daje konflikt w jednej linii, imporcie Reacta w `CurrentTrip.tsx` (tu znika `useEffect`, tam dochodzi `ComponentRef`).
  - Poza zakresem, od verifiera: `fallbackSuggestion()` w `DateTimeFieldBase.tsx:22` też czyta datę w renderze. Puste pole daty otwarte po północy może zacząć kalendarz od wczoraj; zapisanej wartości to nie zmienia.
- Krok 2 (2026-12-24): testy napisane (red ✓: dokładnie cztery wiersze, `12,50` i `12,5` USD oraz `0,99` i `1234,56` EUR w `en`); wiersz `12,50` przeniesiony z „odrzuca” do „czyta” (P1). Jedna nowa gałąź w `parseAmountToMinor`. Green ✓: 15 zestawów, 524 testy, typecheck ✓, lint ✓. Reguła zapisana w `decisions.md`. Verifier: PASS; każdy wpis, który teraz jest kwotą, był wcześniej odrzucany, więc żadna kwota nie zmieniła znaczenia. Skill: test-driven-development.
- Scalenie z `main` (2026-12-24): PR 132 wszedł do `main`, konflikt w jednej linii importu w `CurrentTrip.tsx` rozwiązany (`ComponentRef` zostaje, `useEffect` znika). Pierwszy bieg po scaleniu miał 135 błędów, bo ruszył równolegle z testami innej sesji (mój błąd); powtórzony samotnie: 52 zestawy, 1925/1925 ✓. Typecheck ✓, lint ✓.
- Końcowy verifier (2026-12-24): lista kontrolna gałęzi PASS; CodeRabbit za pierwszym razem odmówił z powodu limitu, powtórka po scaleniu.
- CodeRabbit (2026-12-24, cała gałąź po scaleniu): dwie drobne uwagi, obie odrzucone. (1) „Uruchom pełny zestaw testów”: Kacper kazał puszczać tylko powiązane. (2) Rzutowanie `as never` w atrapach `AppState`: ten sam wzór jest już w `home.test.tsx`.
