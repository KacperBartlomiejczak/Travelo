# Zadanie: Zabezpieczenie pustych lotów, błędnych dat i BudgetSheet (issue #74)
Status: w trakcie (zaakceptowany przez Kacpra 2026-12-14)

Issue: https://github.com/KacperBartlomiejczak/Travelo/issues/74
Gałąź: `fix/guard-flights-dates-budget-sheet` (z aktualnego `origin/main`)

## Zrozumienie i założenia
Trzy niezależne błędy znalezione przy planie `fix-macos-datepicker-and-budget-undefined` (poza jego zakresem):
1. `src/app/trips/new/summary.tsx:74` czyta ostatni lot z `draft.outbound` bez sprawdzenia, czy lista nie jest pusta → `TypeError` (`toIata` z `undefined`), gdy podsumowanie kreatora otworzy się bez lotów. Linia 169 (`draft.outbound[0].fromIata`) ma ten sam problem.
2. `src/features/expenses/ExpensesScreen.tsx:153` — `tripDayCount` dla błędnych dat (np. koniec przed początkiem albo nieparsowalna data) daje `0` / `NaN`, więc podpis pokazuje „dzień 0 z 0”.
3. `src/features/home/BudgetSheet.tsx` trzyma wpisane kwoty w tablicy po pozycji (`storedTexts[i]`). Gdy przy otwartym arkuszu ktoś zostanie usunięty, a ktoś inny dodany, wpisana kwota trafia do innej osoby.

„Zrobione” = każdy z trzech przypadków ma test, który najpierw nie przechodzi, a potem przechodzi; pełny `pnpm test`, `pnpm typecheck`, `pnpm lint` zielone; PR zamyka #74.

Założenia:
- Brak zmian w schematach Zod, migracjach i danych.
- Uwaga: zdalna gałąź `fix/budget-undefined` ma 4 commity niewmergowane do `main` (m.in. `fix(trip-create): guard empty outbound in budgetCurrencyOptions`). Trafią do `main` osobnym PR (decyzja P4).

## Podejście
Trzy małe, niezależne poprawki frontendowe, każda test-first, w jednej gałęzi i jednym PR (jedno issue = jeden PR).
- Krok 1: przy pustym `draft.outbound` podsumowanie przekierowuje do kroku z lotami (P1).
- Krok 2: przy błędnych datach (`days` < 1 lub `NaN`) podpis z dniem jest ukryty (P2).
- Krok 3: kwoty w `BudgetSheet` trzymane w mapie `memberId → tekst` (organizator pod stałym kluczem) zamiast tablicy po pozycji (P3: nowa osoba ma puste pole).
Odrzucona alternatywa: blokowanie dodawania/usuwania osób przy otwartym arkuszu — zmienia zachowanie innych ekranów.

## Struktury danych (Zod)
Brak zmian. Mapa kwot w `BudgetSheet` to lokalny stan UI (`Record<string, string>`), nie dane.

## Testy
- Krok 1: `src/__tests__/app/trips/new/summary.test.tsx` — render z `draft.outbound = []` nie rzuca błędu i przekierowuje do kroku z lotami.
- Krok 2: test `ExpensesScreen` — podróż z `endDate < startDate` (i nieparsowalną datą) nie pokazuje „0 z 0” ani `NaN`; podpis z dniem nie jest renderowany.
- Krok 3: test `BudgetSheet` — wpisz kwotę dla osoby B, usuń osobę A i dodaj C (rerender z nową listą `members`) → kwota zostaje przy B, C ma puste pole; zapis wysyła kwoty z właściwymi `memberId`.

## Pliki
- `src/app/trips/new/summary.tsx` + jego test
- `src/features/expenses/ExpensesScreen.tsx` + jego test
- `src/features/home/BudgetSheet.tsx` + jego test
- `docs/architecture/` — tylko jeśli coś architektonicznego się zmieni (spodziewam się: nic)

## Skille
- `test-driven-development` — kroki 1–3 — pętla red → green.
- `code-review` — zamknięcie — przegląd CodeRabbit przez verifier przed PR.

## Kroki
- [x] 1. [frontend] `summary.tsx`: obsługa pustego `draft.outbound` — skill: test-driven-development — najpierw testy: `summary.test.tsx` — weryfikacja: suite + typecheck + lint, verifier
- [x] 2. [frontend] `ExpensesScreen.tsx` + `BudgetHero.tsx` + i18n: podpis przy błędnych datach (P5=b) — skill: test-driven-development — najpierw testy: test ExpensesScreen — weryfikacja: j.w.
- [x] 3. [frontend] `BudgetSheet.tsx`: kwoty po `memberId` — skill: test-driven-development — najpierw testy: test BudgetSheet — weryfikacja: j.w.
- [ ] 4. [orchestrator] docs (jeśli trzeba) → verifier end-of-plan (cała gałąź + CodeRabbit) → PR „Closes #74”

Fala równoległa (różne pliki): kroki 1, 2, 3 jednocześnie, każdy z własnym verifierem. Krok 4 po nich.

## Dziennik postępu
- 2026-12-14: plan zaakceptowany; gałąź `fix/guard-flights-dates-budget-sheet` z `origin/main` (a3467d6); kroki 1–3 uruchomione równolegle (3× frontend).

- Krok 2: testy napisane (red ✓: stary kod renderował „dzień … z NaN/0” i kwotę dzienną Infinity/NaN) · `BudgetHero.tsx`: `validDays`, przy błędnych dniach `expenses.spentOfTotal` albo brak linii; nowy klucz i18n pl/en; `ExpensesScreen.tsx` bez zmian (tylko przekazuje `day`/`days`) · testy: 6× `BudgetHero` (days 0/-3/NaN × wydano/nie), 2× `ExpensesScreen` (koniec przed początkiem, nieparsowalna data) · green ✓ (typecheck, lint, `src/features/expenses` 112/112) · verifier PASS (uwaga stylistyczna: zagnieżdżony ternary w `captionText`, nie blokuje) · skill: test-driven-development · odstępstwo: zakres rozszerzony o `BudgetHero` + i18n (P5=b).
- Krok 1: test napisany (red ✓: `TypeError` przy `toIata`, summary.tsx:74, sprawdzone przez stash) · `SummaryStep`: wczesny `<Redirect href={stepRoute('flights')} />` przy pustym `draft.outbound`, niezależnie od `isComplete` · test: ukończony szkic z `outbound: []` → `/trips/new`, bez `summary-trip` · green ✓ (tsc, eslint, pełny jest 6006/6006) · verifier PASS · skill: test-driven-development · uwaga: `pnpm` uruchamiał reinstalację zależności, więc agenci używali `node_modules/.bin/*` bezpośrednio.
- Krok 3: test napisany · red ✓ potwierdzony przez orchestratora w tymczasowym worktree na starym kodzie (`['3000','3000','2000']` zamiast `['3000','2000','']` — Ola dostała kwotę Kasi) · `BudgetSheet.tsx`: `storedTexts` jako `Record<string,string>` (`'organizer'` + `member.id`), helpery `keysOf`/`byPerson`; nowa osoba → puste pole, usunięta → kwota pominięta · green ✓ (tsc, eslint, `BudgetSheet` 19/19; pełny jest: 8 testów timeout przy przeciążonej maszynie, po ponownym uruchomieniu 6 zestawów 192/192) · verifier PASS · uwaga drobna: `AmountField` nadal ma `key={i}` (wynik poprawny, bo wartość z mapy) — do decyzji Kacpra · skill: test-driven-development.

## Ryzyka i otwarte pytania
Decyzje Kacpra (2026-12-14):
- P1 → a: podsumowanie bez lotów przekierowuje do kroku z lotami (bez renderu trasy).
- P2 → a: przy błędnych datach podpis z dniem jest ukryty (bez nowego tekstu i18n).
- P3 → a: osoba dodana przy otwartym `BudgetSheet` dostaje puste pole (jak dziś); kwoty trzymane po `memberId`.
- P4 → a: 4 commity z `origin/fix/budget-undefined` trafią do `main` osobnym PR (osobne zadanie, nie w tej gałęzi).
- P5 (otwarte, krok 2): podpis z dniem to jedna linia w `BudgetHero.tsx` (poza dozwolonymi plikami kroku 2), łącząca kwoty i dzień (`expenses.progress`: „Wydano X z Y · dzień D z N”); wariant `expenses.nothingSpent` dzieli budżet przez `days` (Infinity/NaN przy błędnych datach). Samego „dnia” nie da się ukryć bez nowego tekstu i18n. → Kacper (2026-12-14): **b** — przy błędnych datach linia pokazuje samo „Wydano X z Y” (nowy klucz `expenses.spentOfTotal`, pl: „Wydano {{spent}} z {{total}}”, en: „{{spent}} of {{total}} spent”); gdy nic nie wydano — linia ukryta. Krok 2 obejmuje też `BudgetHero.tsx`, jego test i `src/i18n/locales/{pl,en}.json`.
- Krok 2 (uwaga): przy nieparsowalnej dacie kwoty budżetu na ekranie wydatków pokazują NaN (`computeExpenseBudget`) — poza zakresem; `TripSchema` odrzuca takie daty. Zapisane jako issue #86 (Kacper, 2026-12-14).
- Zamknięcie: ui-critic PASS (bez blocker/major; minor: przy błędnych datach i braku wydatków znika linia podpisu → przesunięcie układu w skrajnym przypadku, ui-critic zaleca zostawić). Czeka na verifier end-of-plan.
- Krok 4: docs zaktualizowane (`flows/features/trip-create.md`, `expenses.md`, `trip-budget.md`) · verifier end-of-plan (Sonnet, medium): kod i testy PASS; poprawka docs (`trip-create.md`: „Flights step”) wprowadzona; `AmountField key={i}` — kosmetyka (tylko obramowanie fokusu), bez zmian; tsc ✓, eslint ✓; pełny jest nie zakończył się w jednym przebiegu (timeouty 15 s przy obciążeniu, niezwiązane zestawy przechodzą osobno) · **CodeRabbit zablokowany: CLI `coderabbit` nie jest zainstalowane** — czeka na Kacpra.
