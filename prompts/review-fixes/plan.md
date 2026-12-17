# Plan: poprawki po przeglądzie PR #114 (review-fixes)

Gałąź: `feature/gemini-places-tool` (PR #114). Status: w trakcie (zaakceptowany przez Kacpra 2026-12-18: „akceptuje”).

## Zakres (punkty z przeglądu)
1. Odświeżenie szczegółów w tle nie gubi nazw miejsc (should fix).
2. `direction` wymagane, usunięta zapasowa reguła dla starych bloków (should fix, lean).
3. Schemat odpowiedzi Gemini z `cityId` dni jako `enum` miast planu (nice to have).
4. `parseGeneratedPlan` przez Zod zamiast ręcznego parsowania (nice to have, lean).

## Kroki
- [x] 1. [frontend] `usePlaceDetails`: wynik odświeżenia łączony z poprzednimi danymi (`{ ...stare, ...nowe }`), żeby brakujące w odpowiedzi miejsca zachowały nazwę.
  - Test najpierw: częściowa odpowiedź `place-details` po wygenerowaniu planu, a nazwa pominiętego miejsca zostaje.
- [x] 2. [backend] `StoredLayoverSchema.direction` wymagane (przesiadki nie były wdrożone, więc nie ma starych bloków).
  - Test najpierw: blok bez `direction` jest odrzucany.
- [x] 3. [frontend] `layoverGoesBefore` skrócone do `direction === 'outbound'`; usunięty test „older plans” (zastępuje go test schematu z kroku 2).
- [x] 4. [backend] Schemat odpowiedzi budowany na każde zapytanie: `days[].cityId` jako `enum` miast planu (bez `L1`/`L2`), tak jak `searchPlacesParametersJsonSchema`.
  - Testy najpierw: schemat zawiera tylko miasta planu, osobny obiekt na każde zapytanie, port wysyła go w `responseJsonSchema`.
- [x] 5. [backend] `parseGeneratedPlan` przez Zod (`layovers: z.array(z.unknown()).catch([])` plus filtr pozycji), bez rzutowań; istniejące testy bez zmian.
- [x] 6. [docs] `ai-trip-plan.md` (bez zapasowej reguły), `backend.md` (schemat na zapytanie).
- [ ] 7. Verifier raz na końcu, z CodeRabbitem, oznacza plan; potem sprzątanie planu.

## Kolejność i równoległość
- Fala 1: kroki 1 i 2 równolegle (inne pliki).
- Fala 2: kroki 3 i 4 równolegle (3 zależy od 2).
- Fala 3: krok 5 (ten sam plik co krok 2) i krok 6.
- Pełny zestaw testów raz na końcu każdej fali.

## Ryzyka i pytania
- Krok 3 usuwa test, ale zastępuje go test schematu, a zachowanie pokrywa test kierunku. Jeśli wolisz zostawić stary test, odpuszczamy krok 3.
- Kroki 3–5 są opcjonalne; same kroki 1–2 to minimum przed testem na telefonie.
- Bez nowych zależności i bez migracji.

## Dziennik postępu

- 2026-12-18: plan zaakceptowany; odtworzony z zapisu sesji po /clear.
- Krok 1: test `usePlaceDetails.merge.test.tsx` (red ✓: „Seeded B” → `undefined`) · `queryFn` łączy odświeżenie z poprzednimi danymi z cache · green ✓.
- Krok 2: test schematu (red ✓: blok bez `direction` przyjmowany) · `direction` wymagane, fixtury uzupełnione (`trip-plan.test.ts`, `PlanLayovers.test.tsx`, `replan-merge.test.ts`, `replan-day` handler, `usePlaceDetails.test.ts`) · green ✓.
- Fala 1: pełny zestaw 298/298, 6381 testów, typecheck ✓, lint ✓.
- Do kroku 3: w `layoverGoesBefore` martwy kod po `if (layover.direction)`; trzy testy w `PlanLayovers.test.tsx` pisane pod regułę zapasową („decides a one-day plan by the window date…”, „…later window as a return layover”, „keeps the position rule for a block without direction”) do usunięcia razem z nią.
- Krok 3: `layoverGoesBefore` usunięte, filtr `direction === 'outbound'`; usunięte 3 testy reguły zapasowej (pokryte testami kierunku) · refaktor, testy zielone przed i po; mutacja (odwrócony warunek) → 5/21 testów pada.
- Krok 4: `planResponseJsonSchema(cityIds)` w `src/schemas/trip-plan.ts` (z Zod, `days[].cityId` jako enum wybranych miast, bez `L1`/`L2`), `GenerateWithToolsInput.responseJsonSchema`, handler buduje schemat raz na zapytanie (red ✓: brak funkcji, statyczny schemat w porcie, brak pola) · green ✓. Pusta lista miast daje `enum: []`; to samo założenie ma już `searchPlacesParametersJsonSchema`.
- Fala 2: pełny zestaw 298/298, 6380 testów, typecheck ✓, lint ✓.
- Do kroku 6 (`backend.md`): schemat odpowiedzi na zapytanie; enum narzędzia ma `L1`/`L2`, enum odpowiedzi nie (przesiadki przez `layovers[].layoverId`); walidacja Zod bez zmian.
- Krok 5: `parseGeneratedPlan` (`src/lib/plan-validate.ts`) przez Zod (`layovers: z.array(z.unknown()).catch([])`, każdy blok i pozycja osobno), bez rzutowań · refaktor: 36/36 istniejących testów zielonych przed i po; limit 3 pozycji nadal w `validateGeneratedPlan`.
- Krok 6: `ai-trip-plan.md` (bez reguły dla bloków bez `direction`), `backend.md` (schemat odpowiedzi na zapytanie), `shared.md` (wymagane `direction`, `planResponseJsonSchema`).
- Fala 3: pełny zestaw 298/298, 6380 testów, typecheck ✓, lint ✓.
