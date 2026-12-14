# Zadanie: Naprawa błędów `undefined` / `NaN` w przepływach budżetu, dat i wydatków
Status: zrobione (czeka na PR)

## Zrozumienie i założenia
- **Cel:** Usunięcie błędów runtime (`Cannot read properties of undefined`) oraz wyświetlania `NaN` w czterech miejscach związanych z datami wyjazdu, arkuszem budżetu, arkuszem wydatku oraz kreatorem wyjazdu (`/trips/new/budget`).
- **Zatwierdzone decyzje (Kacper, 2026-12-12, opcje 2A i 3A):**
  - Opcja 2A: gdy brakuje dat lotów (`days === 0`), w `/trips/new/budget` nie pokazujemy `NaN` w podsumowaniach całkowitego kosztu wyjazdu (ukrywamy podgląd sumy całkowitej lub bezpiecznie renderujemy `0` bez dodawania nowych kluczy i18n).
  - Opcja 3A: realizacja w dwóch falach (Fala 1 równolegle: `1b`, `1c`, `1d`; Fala 2 po przejściu `1b`: `2a`).
- **Definicja ukończenia (done):**
  - Wszystkie 4 kroki zaimplementowane metodą TDD (red → green), zweryfikowane przez `verifier` (Step mode) i zacommitowane osobno.
  - Audyt `ui-designer` (PASS lub poprawki i ponowny PASS) dla zmienionych ekranów/komponentów UI (`BudgetSheet.tsx`, `ExpenseSheet.tsx`, `budget.tsx`).
  - Pełny zestaw testów, `pnpm typecheck` i `pnpm lint` na zielono.
  - Końcowy przegląd `verifier` (End-of-plan mode względem `origin/main` + CodeRabbit) z wynikiem PASS.
  - Gałąź `fix/budget-undefined` wypchnięta do `origin`.

## Podejście
- Podział na niezależne, minimalne, chirurgiczne poprawki w dwóch falach bez nakładania się plików w ramach fali:
  - **Fala 1 (równoległa):**
    - `1b [backend]`: zabezpieczenie `deriveTripDates` (puste tablice `outbound`/`return` → `''`) i `tripDayCount` (puste/nieprawidłowe daty → `0` zamiast `NaN`).
    - `1c [frontend]`: synchronizacja stanu `texts` w `BudgetSheet` przy zmianie `members`, bezpieczne indeksowanie `texts[i] ?? ''` i spójne `dailyMinor` przy zapisie.
    - `1d [frontend]`: zabezpieczenie `DateField` w `ExpenseSheet` przed `date === undefined` w `onValueChange`.
  - **Fala 2 (po PASS dla `1b`):**
    - `2a [frontend]`: zabezpieczenie `budgetCurrencyOptions(draft)` przed pustym `draft.outbound` oraz obsługa `days === 0` (i ewentualnego `dailyMinor[i] ?? 0`) w `/trips/new/budget` bez `NaN` i bez nowych kluczy i18n.
- **Odrzucona alternatywa:** Jedna zbiorcza poprawka w jednym kroku/commicie — trudniejsza do weryfikacji i uniemożliwiająca równoległą pracę subagentów.

## Struktury danych (Zod)
Brak zmian w schematach Zod (`src/schemas/`). Wszystkie poprawki dotyczą logiki obronnej w funkcjach pomocniczych i komponentach UI.

## Testy
- **Krok 1b (`src/lib/__tests__/trip-dates.test.ts`, `src/lib/__tests__/trip-days.test.ts`):**
  - `deriveTripDates` z pustym `outbound` i/lub pustym `return` nie rzuca wyjątku i zwraca `''` dla brakującej daty.
  - `tripDayCount` dla pustych lub nieprawidłowych dat (`''`, nieparsowalny string) zwraca `0` zamiast `NaN`.
- **Krok 1c (`src/features/home/__tests__/BudgetSheet.test.tsx`):**
  - Ponowne wyrenderowanie otwartego `BudgetSheet` z nowo dodanym członkiem nie rzuca `Cannot read properties of undefined (reading 'trim')` i zapisuje poprawne `dailyMinor` dla wszystkich członków.
- **Krok 1d (`src/features/expenses/__tests__/ExpenseSheet.test.tsx`):**
  - Wywołanie `onValueChange` w `DateField` z `date === undefined` nie rzuca błędu na `date.toISOString()`.
- **Krok 2a (`src/features/trip-create/__tests__/draft.test.ts`, `src/__tests__/app/trips/new/budget.test.tsx`):**
  - `budgetCurrencyOptions` z pustym `draft.outbound` nie rzuca wyjątku.
  - Otwarcie `/trips/new/budget` z pustymi lotami/datami nie rzuca błędu `undefined` ani nie renderuje `NaN`.

## Pliki
- `src/lib/trip-dates.ts`, `src/lib/trip-days.ts`
- `src/lib/__tests__/trip-dates.test.ts`, `src/lib/__tests__/trip-days.test.ts`
- `src/features/home/BudgetSheet.tsx`, `src/features/home/__tests__/BudgetSheet.test.tsx`
- `src/features/expenses/ExpenseSheet.tsx`, `src/features/expenses/__tests__/ExpenseSheet.test.tsx`
- `src/features/trip-create/draft.ts`, `src/features/trip-create/__tests__/draft.test.ts`
- `src/app/trips/new/budget.tsx`, `src/__tests__/app/trips/new/budget.test.tsx`
- `prompts/fix-budget-undefined/plan.md`

## Skille
- `test-driven-development` — kroki `1b`, `1c`, `1d`, `2a` — wymuszenie ścisłej pętli red → green → refactor.
- `ui-design-critic`, `ui-taste`, `emil-design-eng`, `animate` — audyt `ui-designer` po zakończeniu kroków UI.

## Kroki
### Fala 1 (równoległa)
- [x] 1b. [backend] Zabezpieczyć `deriveTripDates` i `tripDayCount` przed pustymi/nieprawidłowymi danymi — skill: `test-driven-development` — najpierw testy: `trip-dates.test.ts`, `trip-days.test.ts` — weryfikacja: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `verifier` (Step mode)
- [x] 1c. [frontend] Zsynchronizować `texts` z `members` i zabezpieczyć indeksowanie w `BudgetSheet.tsx` — skill: `test-driven-development` — najpierw testy: `BudgetSheet.test.tsx` — weryfikacja: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `verifier` (Step mode)
- [x] 1d. [frontend] Zabezpieczyć `DateField` w `ExpenseSheet.tsx` przed `date === undefined` — skill: `test-driven-development` — najpierw testy: `ExpenseSheet.test.tsx` — weryfikacja: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `verifier` (Step mode)

### Fala 2 (po PASS dla 1b)
- [x] 2a. [frontend] Zabezpieczyć `budgetCurrencyOptions` (puste `outbound`) i ekran `/trips/new/budget` (`days === 0`, brak `NaN`, bez nowych kluczy i18n) — skill: `test-driven-development` — najpierw testy: `draft.test.ts`, `budget.test.tsx` — weryfikacja: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `verifier` (Step mode)

### Weryfikacja końcowa
- [x] Audyt `ui-designer` dla `BudgetSheet.tsx`, `ExpenseSheet.tsx`, `budget.tsx`
- [x] Przegląd aktualności `docs/architecture/`
- [x] Końcowy `verifier` (End-of-plan mode względem `origin/main` + CodeRabbit)

## Dziennik postępu
- Setup: utworzono czystą gałąź `fix/budget-undefined` z `origin/main` i zapisano zatwierdzony plan.
- Krok 1b: testy napisane (red ✓: 5 failed w `trip-dates.test.ts` i `trip-days.test.ts`) · zabezpieczono `deriveTripDates` (opcjonalne łańcuchowanie + `''`) oraz `tripDayCount` (zwraca `0` dla pustych/nieprawidłowych dat) · green ✓ (9/9 celowane, pełna suita 275/275, 5650/5650, typecheck ✓, lint ✓) · `verifier` Step mode: PASS · użyty skill: `test-driven-development` · brak odstępstw.
- Krok 1c: testy napisane (red ✓: 5 failed w `BudgetSheet.test.tsx`) · zsynchronizowano stan `texts` po `member.id` przy zmianach `members`, zabezpieczono `errorFor(i)` i `AmountField` przez `?? ''` oraz wyrównano `dailyMinor` przy zapisie · green ✓ (21/21 celowane, pełna suita 275/275, 5657/5657, typecheck ✓, lint ✓) · `verifier` Step mode: PASS · użyty skill: `test-driven-development` · brak odstępstw.
- Krok 1d: testy napisane (red ✓: 2 failed w `ExpenseSheet.test.tsx`) · zabezpieczono `DateField.onValueChange` przez zamknięcie dialogu Android i `if (!date) return;` przed `date.toISOString()` · green ✓ (22/22 celowane, pełna suita 275/275, 5657/5657, typecheck ✓, lint ✓) · `verifier` Step mode: PASS · użyty skill: `test-driven-development` · brak odstępstw.

- 2026-12-14: gałąź zrebase'owana na `origin/main`; commit kroku 1c pominięty, bo `main` ma równoważną poprawkę `2f3cca4` (zostaje wersja z `main`).
- Krok 2a (2026-12-14): test `falls back to PLN, EUR, USD when there are no outbound segments` w `draft.test.ts` (red ✓: `TypeError … reading 'toIata'`) · `budgetCurrencyOptions` używa `draft.outbound.at(-1)?.toIata ?? ''` · green ✓ (pełna suita 286/286, 6004/6004, typecheck ✓, lint ✓) · `verifier` Step mode: PASS · skill: `test-driven-development`. Odstępstwo: `budget.tsx` i `budget.test.tsx` bez zmian — ekran przekierowuje na `/trips/new` przy pustych lotach (`FlightsStepInputSchema` wymaga `outbound`/`return` min 1, istniejący test sprawdza też brak `NaN`), `dailyMinor` i lista imion mapują po tym samym `draft.friends`, a `tripDayCount` zwraca `0` (krok 1b); nie dało się zbudować realnego testu red, więc nie dodano guardu bez testu.
- Krok 3 (2026-12-14): `docs/architecture/` bez zmian (same defensywne guardy, kontrakty bez zmian) · `ui-designer`: PASS (bez uwag blokujących) · końcowy `verifier` (End-of-plan + CodeRabbit, 0 uwag): PASS · pełna suita 286/286, 6004/6004, typecheck ✓, lint ✓. Uwagi poza zakresem dla Kacpra: `src/app/trips/new/summary.tsx:74` czyta `draft.outbound[draft.outbound.length - 1]` bez guarda; `ExpensesScreen.tsx:153` pokaże „dzień 0 z 0” dla wyjazdu z niepoprawnymi datami; `BudgetSheet` z `main` mapuje kwoty po indeksie (usunięcie + dodanie osoby przy otwartym arkuszu może przesunąć wpisany tekst).

## Ryzyka i otwarte pytania
- Brak otwartych pytań — zakres i podejście (opcje 2A i 3A) zostały zatwierdzone przez Kacpra (2026-12-12).
- Ryzyko: równoległe uruchomienie `pnpm test` przez 3 subagenty w tym samym worktree może powodować chwilowy contention na cache Jest — w razie potrzeby ponowić pojedynczo lub zweryfikować centralnie.
