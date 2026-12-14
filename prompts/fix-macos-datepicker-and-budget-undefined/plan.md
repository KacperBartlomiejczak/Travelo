# Zadanie: Naprawa nachodzących date pickerów na macOS oraz błędów `undefined` w budżecie
Status: zrobione (czeka na PR)

## Zrozumienie i założenia
Naprawiamy dwa błędy znalezione na `origin/main` (bez ruszania generowania planu AI — krok 1 Kacper wykonuje po stronie konfiguracji Supabase):

1. **Bug #2 — Nakładające się date pickery przy tworzeniu wycieczki (macOS / iOS / Web):**
   - `SegmentCard` układa pola *Wylot* (`departAt`) i *Przylot* (`arriveAt`) obok siebie w jednym wierszu (`flexDirection: 'row'`) w wrapperach `{ flex: 1 }` bez `minWidth: 0`.
   - Na Apple (iOS / Mac Catalyst / iPad-on-macOS) `DateTimeField.tsx` montuje inline koło `display="spinner"` o stałej szerokości (~300–320 pt) wewnątrz wąskiej kolumny `flex: 1`, przez co picker wylewa się na sąsiednie pole; dodatkowo `onValueChange` nie sprawdza `date === undefined`.
   - Na macOS Web `DateTimeField.web.tsx` renderuje `<input type="datetime-local">` bez `width: '100%'` i `minWidth: 0`, więc input nie zwęża się do 50% szerokości karty i nachodzi na sąsiednie pole.
2. **Bug #3 — Błędy `undefined` / `NaN` w modułach budżetu i wydatków:**
   - `BudgetSheet.tsx` inicjalizuje stan `texts` raz przy mountowaniu (`useState`), a następnie iteruje po aktualnych `members` — gdy lista `members` urośnie przy otwartym arkuszu, `texts[i]` jest `undefined`, co rzuca `Cannot read properties of undefined (reading 'trim')` i przekazuje `undefined` do `TripBudgetFormSchema.safeParse`.
   - `ExpenseSheet.tsx` w prywatnym `DateField` wywołuje `date.toISOString()` bez sprawdzenia, czy `date` nie jest `undefined`.
   - `deriveTripDates` (`src/lib/trip-dates.ts`), `tripDayCount` (`src/lib/trip-days.ts`), `budgetCurrencyOptions` (`src/features/trip-create/draft.ts`) oraz ekran `src/app/trips/new/budget.tsx` nie są odporne na puste tablice `outbound`/`return` lub puste daty (`Cannot read properties of undefined` / `NaN` w sumie całkowitej).

**Co oznacza „zrobione”:**
- Wszystkie kroki wykonane ściśle test-first (red → green → refactor), zweryfikowane przez `verifier` (krok po kroku), `ui-designer` (audyt zgodności z `docs/design/DESIGN.md`) oraz końcowego `verifier` (cała gałąź + CodeRabbit).
- `pnpm typecheck`, `pnpm lint` i pełny `pnpm test` zielone.

**Zatwierdzone decyzje (Kacper, 2026-12-12):**
1. **Bug #2 (układ `SegmentCard.tsx`) — Opcja A:** Przyciski *Wylot* i *Przylot* zostają obok siebie w jednym wierszu (`flexDirection: 'row'` z `minWidth: 0`), a otwarty natywny picker iOS/macOS renderuje się na pełną szerokość pod wierszem; na Web `<input type="datetime-local">` ma `width: '100%'` i `minWidth: 0`.
2. **Bug #3 (`trips/new/budget.tsx` bez lotów/dat) — Opcja A:** `tripDayCount` zwraca `0`, a ekran ukrywa/zeruje przeliczenie na cały wyjazd zamiast wyświetlać `NaN`.
3. **Gałęzie / PR — Opcja A:** 2 osobne zadania i 2 osobne gałęzie od świeżego `origin/main` (uruchomione równolegle jako 2 podsesje orchestratora w izolowanych workspace'ach):
   - Gałąź 1: `fix/macos-datepicker-overlap` (krok `1a` + `ui-designer` + końcowy `verifier`)
   - Gałąź 2: `fix/budget-undefined` (Fala 1: `1b`, `1c`, `1d` → Fala 2: `2a` + `ui-designer` + końcowy `verifier`)

**Założenia:**
- Brak zmian w schematach Zod, migracjach ani tłumaczeniach i18n.
- Jeśli błąd `undefined` u Kacpra pojawia się w jeszcze innym miejscu w budżecie (np. runtime na webie przez `expo-sqlite` lub wykres), dopiszemy dodatkowy krok po otrzymaniu treści komunikatu.

## Podejście
- **Bug #2 (`fix/macos-datepicker-overlap`):**
  - W `SegmentCard.tsx` przyciski *Wylot* i *Przylot* zostają obok siebie w wierszu `flexDirection: 'row'` z `minWidth: 0` na obu kolumnach. Otwarty natywny picker iOS/macOS nie renderuje się już wewnątrz wąskiej kolumny `flex: 1`, tylko na pełną szerokość pod wierszem (np. przez opcjonalny callback/slot w `DateTimeField` lub kontrolowany stan otwartego pola w `SegmentCard`), dzięki czemu oba pola nigdy na siebie nie nachodzą.
  - W `DateTimeField.tsx` dodajemy guard `if (!date) return;` w `onValueChange`.
  - W `DateTimeField.web.tsx` dodajemy `width: '100%'`, `minWidth: 0`, `maxWidth: '100%'` na `<input type="datetime-local">`.
  - *Odrzucona alternatywa:* Układ pionowy obu pól (wydłuża kartę i łamie dotychczasowy układ) lub przycinanie `overflow: 'hidden'` samego spinnera (ucina etykiety daty/godziny).
- **Bug #3 (`fix/budget-undefined`):**
  - `src/lib/trip-dates.ts` + `src/lib/trip-days.ts` (`[backend]`): bezpieczne zwracanie pustych dat przy pustym `outbound`/`return` oraz `0` dni zamiast `NaN` w `tripDayCount`.
  - `BudgetSheet.tsx` (`[frontend]`): utrzymywanie synchronizacji tablicy `texts` z `members` (uzupełnianie brakujących pozycji i `?? ''` przed `.trim()`).
  - `ExpenseSheet.tsx` (`[frontend]`): guard `if (!date) return;` w `DateField`.
  - `draft.ts` + `trips/new/budget.tsx` (`[frontend]`): bezpieczne `budgetCurrencyOptions` przy pustym `outbound` i brak wyświetlania `NaN` w podsumowaniu budżetu (gdy `days === 0`, ukrycie/wyzerowanie sumy za cały wyjazd).
  - *Odrzucona alternatywa:* Tylko łatanie `?.trim()` bez synchronizacji stanu `texts` w `BudgetSheet` — zostawiłoby `dailyMinor[i + 1] === undefined` przy zapisie formularza.

## Struktury danych (Zod)
Brak zmian w schematach Zod — używamy istniejących kontraktów:
- `TripBudgetFormSchema` (`src/schemas/trip-budget.ts`)
- `BudgetStepInputSchema`, `SegmentInputSchema` (`src/schemas/create-trip-form.ts`)
- `ExpenseFormSchema` (`src/schemas/expense.ts`)

## Testy
Każdy krok zaczyna się od testu, który najpierw pada (red), a potem przechodzi (green):
- **Krok 1a (`[frontend]` — Bug #2):**
  - `src/components/__tests__/DateTimeField.test.tsx`: `onValueChange` z `date === undefined` nie rzuca wyjątku i nie wywołuje `onChange`.
  - `src/components/__tests__/DateTimeField.web.test.tsx`: `<input type="datetime-local">` ma `width: '100%'` i `minWidth: 0`.
  - `src/features/trip-create/__tests__/SegmentCard.test.tsx`: układ pól *Wylot* / *Przylot* nie powoduje przepełnienia kolumny (spójny z wybranym wariantem układu) + brak regresji w `src/__tests__/app/trips/new/flights.test.tsx`.
- **Krok 1b (`[backend]` — Bug #3):**
  - `src/lib/__tests__/trip-dates.test.ts`: `deriveTripDates` przy pustym `outbound` lub `return` nie rzuca `Cannot read properties of undefined` i zwraca puste stringi.
  - `src/lib/__tests__/trip-days.test.ts`: `tripDayCount('', '')` oraz niepoprawne/puste daty zwracają `0` zamiast `NaN`.
- **Krok 1c (`[frontend]` — Bug #3):**
  - `src/features/home/__tests__/BudgetSheet.test.tsx`: re-render `BudgetSheet` z większą liczbą `members` po otwarciu nie rzuca `Cannot read properties of undefined (reading 'trim')`, wyświetla puste/domyślne pole dla nowego uczestnika i poprawnie zapisuje formularz.
- **Krok 1d (`[frontend]` — Bug #3):**
  - `src/features/expenses/__tests__/ExpenseSheet.test.tsx`: wywołanie `onValueChange` z `date === undefined` w `DateField` nie rzuca błędu na `date.toISOString()`.
- **Krok 2a (`[frontend]` — Bug #3):**
  - `src/features/trip-create/__tests__/draft.test.ts`: `budgetCurrencyOptions` przy pustym `outbound` nie rzuca błędu na `toIata` i zwraca bezpieczną listę walut.
  - `src/__tests__/app/trips/new/budget.test.tsx`: wejście na `/trips/new/budget` bez wypełnionych lotów/dat nie rzuca `undefined` i nie renderuje `NaN`.

## Pliki
- `src/components/DateTimeField.tsx` (modyfikacja)
- `src/components/DateTimeField.web.tsx` (modyfikacja)
- `src/features/trip-create/SegmentCard.tsx` (modyfikacja)
- `src/components/__tests__/DateTimeField.test.tsx` (modyfikacja)
- `src/components/__tests__/DateTimeField.web.test.tsx` (modyfikacja)
- `src/features/trip-create/__tests__/SegmentCard.test.tsx` (modyfikacja)
- `src/lib/trip-dates.ts` (modyfikacja)
- `src/lib/trip-days.ts` (modyfikacja)
- `src/lib/__tests__/trip-dates.test.ts` (modyfikacja)
- `src/lib/__tests__/trip-days.test.ts` (modyfikacja)
- `src/features/home/BudgetSheet.tsx` (modyfikacja)
- `src/features/home/__tests__/BudgetSheet.test.tsx` (modyfikacja)
- `src/features/expenses/ExpenseSheet.tsx` (modyfikacja)
- `src/features/expenses/__tests__/ExpenseSheet.test.tsx` (modyfikacja)
- `src/features/trip-create/draft.ts` (modyfikacja)
- `src/features/trip-create/__tests__/draft.test.ts` (modyfikacja)
- `src/app/trips/new/budget.tsx` (modyfikacja)
- `src/__tests__/app/trips/new/budget.test.tsx` (modyfikacja)

## Skille
- `test-driven-development` — kroki `1a`, `1b`, `1c`, `1d`, `2a` — pętla red → green → refactor dla każdej poprawki.
- `ui-design-critic` — krok `1a` (`frontend`) oraz końcowy audyt `ui-designer` — sprawdzenie układu `SegmentCard` i `DateTimeField` pod kątem reguł Alpine Origin (`docs/design/DESIGN.md`).
- `ui-taste`, `emil-design-eng`, `animate` — końcowy audyt `ui-designer` po zakończeniu kroków UI.
- `git-workflow-and-versioning` — `orchestrator` — atomowe commity po każdym zatwierdzonym kroku.
- `code-review` — końcowy `verifier` (end-of-plan mode) — przegląd CodeRabbit przed PR.

## Kroki

### Fala 1 (równolegle — brak wspólnych plików)
- [x] 1a. [frontend] Naprawić nachodzenie się `DateTimeField` w `SegmentCard` (macOS/iOS + Web) oraz zabezpieczyć `date === undefined` w `DateTimeField.tsx` — skill: `test-driven-development`, `ui-design-critic` — najpierw testy: `DateTimeField.test.tsx`, `DateTimeField.web.test.tsx`, `SegmentCard.test.tsx` — weryfikacja: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `verifier`
- [x] 1b. [backend] Zabezpieczyć `deriveTripDates` (`src/lib/trip-dates.ts`) i `tripDayCount` (`src/lib/trip-days.ts`) przed pustymi tablicami lotów / pustymi datami — skill: `test-driven-development` — najpierw testy: `trip-dates.test.ts`, `trip-days.test.ts` — weryfikacja: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `verifier`
- [x] 1c. [frontend] Zsynchronizować stan `texts` z `members` w `BudgetSheet.tsx` i zabezpieczyć `texts[i]` przed `undefined` — skill: `test-driven-development` — najpierw testy: `BudgetSheet.test.tsx` — weryfikacja: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `verifier`
- [x] 1d. [frontend] Dodać guard `date === undefined` w prywatnym `DateField` w `ExpenseSheet.tsx` — skill: `test-driven-development` — najpierw testy: `ExpenseSheet.test.tsx` — weryfikacja: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `verifier`

### Fala 2 (po zakończeniu 1b)
- [x] 2a. [frontend] Zabezpieczyć `budgetCurrencyOptions` (`draft.ts`) i ekran `src/app/trips/new/budget.tsx` przed pustymi lotami / brakiem dat (brak `undefined` i `NaN`) — skill: `test-driven-development` — najpierw testy: `draft.test.ts`, `budget.test.tsx` — weryfikacja: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `verifier`

### Zamknięcie
- [x] 3. [orchestrator] Zaktualizować `docs/architecture/` (jeśli coś się zmieniło) → uruchomić `ui-designer` (zgodność z `docs/design/DESIGN.md` + skille designowe) → uruchomić `verifier` w trybie end-of-plan (cała gałąź + CodeRabbit) — skill: `code-review`

## Dziennik postępu
- 2026-12-12: plan zaakceptowany (decyzje 1A, 2A, 3A).
- Krok 1a: wszedł w PR #64 (`fix/macos-datepicker-overlap`), w tym guard `if (!date) return;` w `DateTimeField.tsx` z testem `ignores undefined date from onValueChange…` — sprawdzone na `origin/main` 2026-12-14, nic do zrobienia.
- Kroki 1b, 1d: zrobione na `fix/budget-undefined` (szczegóły w `prompts/fix-budget-undefined/plan.md`), 2026-12-14 zrebase'owane na `origin/main` (konflikt importów w `ExpenseSheet.test.tsx` rozwiązany), testy celowane 115/115 ✓.
- Krok 1c: commit gałęzi pominięty przy rebase — `origin/main` ma już równoważną poprawkę (`2f3cca4` „keep budget sheet amounts aligned when a person joins while open”, puste pole dla nowej osoby przy otwartym arkuszu). Odstępstwo: zostaje wersja z `main`, bez synchronizacji po `member.id`.
- Krok 2a (2026-12-14): test `falls back to PLN, EUR, USD when there are no outbound segments` w `draft.test.ts` (red ✓: `TypeError … reading 'toIata'`) · `budgetCurrencyOptions` używa `draft.outbound.at(-1)?.toIata ?? ''` · green ✓ (pełna suita 286/286, 6004/6004, typecheck ✓, lint ✓) · `verifier` Step mode: PASS · skill: `test-driven-development`. Odstępstwo: `budget.tsx` i `budget.test.tsx` bez zmian — ekran przekierowuje na `/trips/new` przy pustych lotach (`FlightsStepInputSchema` wymaga `outbound`/`return` min 1, istniejący test sprawdza też brak `NaN`), `dailyMinor` i lista imion mapują po tym samym `draft.friends`, a `tripDayCount` zwraca `0` (krok 1b); nie dało się zbudować realnego testu red, więc nie dodano guardu bez testu.
- Krok 3 (2026-12-14): `docs/architecture/` bez zmian (same defensywne guardy, kontrakty bez zmian) · `ui-designer`: PASS (bez uwag blokujących) · końcowy `verifier` (End-of-plan + CodeRabbit, 0 uwag): PASS · pełna suita 286/286, 6004/6004, typecheck ✓, lint ✓. Uwagi poza zakresem dla Kacpra: `src/app/trips/new/summary.tsx:74` czyta `draft.outbound[draft.outbound.length - 1]` bez guarda; `ExpensesScreen.tsx:153` pokaże „dzień 0 z 0” dla wyjazdu z niepoprawnymi datami; `BudgetSheet` z `main` mapuje kwoty po indeksie (usunięcie + dodanie osoby przy otwartym arkuszu może przesunąć wpisany tekst).

## Ryzyka i otwarte pytania
- **Rozstrzygnięte (2026-12-12):** 1 → A (wiersz z `minWidth: 0` + natywny picker na pełną szerokość pod wierszem), 2 → A (`tripDayCount` = `0`, brak `NaN`), 3 → A (2 osobne gałęzie od `origin/main`: `fix/macos-datepicker-overlap` i `fix/budget-undefined`).
- **Ryzyko (Bug #3):** Jeśli błąd `undefined` u Kacpra wyskakuje w jeszcze innym miejscu (np. runtime w zakładce Wydatki na macOS/Web), dopiszemy dodatkowy krok po otrzymaniu komunikatu.
- **Stan obecnego drzewa roboczego:** Bieżąca sesja jest na `feature/day-replan` z niecommitowanymi zmianami (`ui-designer`, `Debugger`, `skills`). Każda z 2 nowych gałęzi zostanie utworzona w izolowanym workspace (`Workspace: "share"`) od świeżego `origin/main`, więc obecne niezacommitowane zmiany na `feature/day-replan` pozostaną nietknięte.
