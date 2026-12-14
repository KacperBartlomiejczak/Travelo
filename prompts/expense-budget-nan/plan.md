# Zadanie: Brak NaN w budżecie na ekranie wydatków przy błędnych datach wyjazdu (issue #86)
Status: zrobione, PR otwarty

Issue: https://github.com/KacperBartlomiejczak/Travelo/issues/86
Gałąź: `fix/expense-budget-nan`, cięta ze świeżego `origin/main` **po zmergowaniu PR #101** (`fix/budget-undefined`).

## Zrozumienie i założenia
- Na ekranie wydatków przy nieparsowalnym `startDate`/`endDate` kwoty pokazują `NaN` („Zostało NaN PLN”, „Wydano 100 PLN z NaN PLN”, „Dziś NaN PLN ponad plan”).
- **Przyczyna (sprawdzona w kodzie):** `computeExpenseBudget` (`src/lib/expense-budget.ts:38–42`) liczy pulę jako `dailyMinor * tripDayCount(startDate, endDate)`. Na `main` `tripDayCount` zwraca `NaN` dla nieparsowalnej daty, więc `NaN` przechodzi do `pool`, `leftMinor` i sum grupy. W `personToday` warunek `k < 1 || k > days` przy `days = NaN` nie odrzuca dnia, więc funkcja dzieli przez `NaN` (stąd „Dziś NaN”).
- **PR #101 usuwa źródło:** `tripDayCount` zwraca `0` dla pustych i nieparsowalnych dat (krok 1b planu `fix-macos-datepicker-and-budget-undefined`). Po nim `pool = 0` i `today = undefined`, więc nie ma `NaN`. Brakuje tylko testu, który pilnuje tego w `computeExpenseBudget`.
- **Granica danych (sprawdzona):** każda ścieżka ładująca wyjazd parsuje go Zodem (`local-store.ts:117,128`, `trip-repository.ts:135,239`, `supabase-trip-repository.ts:211,217`, `trip-rows.ts:134,150`), a `IsoDateSchema` (`z.iso.date()`) odrzuca nieparsowalne daty. Nie znalazłem rzutowania `as Trip`/`as TripOverview` poza testami. Taki wyjazd w praktyce nie powinien więc dotrzeć do ekranu; guard jest obroną w głąb.
- Przypadek pokrewny: daty odwrócone (koniec przed początkiem) dają ujemne `days`, więc pule wychodzą ujemne („Zostało -X”). To nie jest `NaN`, a `TripSchema` też go odrzuca (`trip.ts:41,89`).

„Zrobione” = test regresyjny dla `computeExpenseBudget` z błędnymi datami (bez `NaN` w żadnym polu `group`/`people`); pełny `pnpm test`, `pnpm typecheck` i `pnpm lint` zielone; PR z „Closes #86”.

## Podejście
- Jeden krok `[backend]`: testy w `src/lib/__tests__/expense-budget.test.ts` dla nieparsowalnego `startDate`, nieparsowalnego `endDate` i pustych dat. Asercja: każda liczba w wyniku jest skończona (`Number.isFinite`), a `today` jest `undefined`.
- Uwaga TDD: po #101 te testy prawdopodobnie przejdą od razu, bo poprawka jest już w `tripDayCount`. Red potwierdzimy na `main` sprzed #101 (tymczasowy worktree) i zapiszemy to w dzienniku. Jeśli coś zostanie czerwone, poprawka trafi do `expense-budget.ts`.
- Zależnie od decyzji P1: `days` w `computeExpenseBudget` liczone jako `Math.max(0, tripDayCount(...))`, żeby odwrócone daty nie dawały ujemnej puli.
- Odrzucona alternatywa: osobny guard `Number.isFinite` w `BudgetHero` / `formatMoney`. Ukrywa objaw w UI, zamiast pilnować obliczeń.

## Struktury danych (Zod)
Bez zmian.

## Testy
- `src/lib/__tests__/expense-budget.test.ts`, nowy `describe('invalid trip dates (#86)')`:
  - nieparsowalny `startDate` → wszystkie kwoty skończone, `group.today` i `people[*].today` to `undefined`;
  - nieparsowalny `endDate` → j.w.;
  - puste `startDate`/`endDate` → j.w.;
  - (jeśli P1 = a) odwrócone daty → pule `0`, `leftMinor = -spentMinor`.

## Pliki
- `src/lib/__tests__/expense-budget.test.ts` (modyfikacja)
- `src/lib/expense-budget.ts` (modyfikacja tylko przy P1 = a albo gdy test będzie czerwony)

## Skille
- `test-driven-development`, krok 1.

## Kroki
- [x] 1. [backend] Testy regresyjne `computeExpenseBudget` dla błędnych dat (+ ewentualnie `Math.max(0, days)`) — skill: test-driven-development — najpierw testy: `expense-budget.test.ts` — weryfikacja: `pnpm typecheck`, `pnpm lint`, `pnpm test --maxWorkers=2`, verifier
- [x] 2. [orchestrator] verifier end-of-plan → PR „Closes #86”

## Dziennik postępu
- 2026-12-14: plan napisany; przyczyna `NaN` potwierdzona w kodzie (`tripDayCount` na `main`), poprawka źródła jest w PR #101.
- 2026-12-15: plan zaakceptowany, P1 = a (`Math.max(0, …)` w `computeExpenseBudget`). Start po merge #101.
- Krok 1 (2026-12-15): gałąź `fix/expense-budget-nan` z `origin/main` po merge #101 · testy `invalid trip dates (#86)` w `expense-budget.test.ts`: red ✓ dla odwróconych dat (`Expected -120, Received -420`), 3 testy `NaN` zielone od razu (poprawka `tripDayCount` z #101, zgodnie z planem są testami regresyjnymi) · `computeExpenseBudget`: `Math.max(0, tripDayCount(...))` · green ✓ · verifier (Step mode): PASS, pełna suita 286/286, 6012/6012, typecheck ✓, lint ✓ · skill: test-driven-development.
- Krok 2 (2026-12-15): gałąź ma jeden krok, więc przegląd całej gałęzi pokrył verifier z kroku 1; CodeRabbit nie uruchomiony (CLI nie jest zainstalowane) · docs bez zmian (kontrakt bez zmian) · PR „Closes #86”.

## Ryzyka i otwarte pytania
- **P1 → a (Kacper, 2026-12-15):** czy przy okazji obcinać ujemną liczbę dni (odwrócone daty) do `0`?
  - a) (rekomendacja) tak, `Math.max(0, …)`: jedna linia, ten sam test, pula nigdy nie jest ujemna;
  - b) nie, tylko testy na `NaN` (zakres ściśle jak w #86);
  - c) dodatkowo ukryć kwoty budżetu na ekranie przy błędnych datach (zmiana UI, potrzebny tekst i18n).
- Ryzyko: plan zależy od PR #101. Jeśli #101 nie wejdzie, krok 1 przejmuje poprawkę `tripDayCount`.
