# Zadanie: krok budżetu w kreatorze pokazuje NaN bez dat

Branch: `fix/budget-step-nan-days` (z `origin/main`, 2026-12-09).
Status: **K1 i K2 zrobione, zatwierdzone 2026-12-09; nic nie wypchnięte.**

## Zrozumienie i założenia

- Test na urządzeniu (2026-12-09, branch `feature/ui-polish-motion`): wejście deep linkiem na `/trips/new/budget` bez dat → karta podsumowania: „NaN PLN for the trip / 100 PLN × 1 × NaN days”. Ten sam kod jest na `main`, więc to nie regresja.
- Przyczyna: `src/app/trips/new/budget.tsx:52-53` liczy `days = tripDayCount(startDate, endDate)` z `deriveTripDates(draft)`. Pusty szkic ma `departAt: ''` / `arriveAt: ''`, więc `tripDayCount('', '')` = `NaN` (`src/lib/trip-days.ts:4-6`, brak walidacji). Podsumowanie (linie 134-162) pokazuje się, gdy tylko kwota jest poprawna.
- **Normalny przepływ nie dociera do budżetu bez dat**: krok lotów puszcza dalej tylko gdy `FlightsStepInputSchema` przechodzi, a ta wymaga `departAt`/`arriveAt` w każdym odcinku i `min(1)` odcinków w obie strony. Nie ma opcji „pomiń loty” ani ręcznych dat. Import biletu bez godzin też zostaje zablokowany na kroku lotów. Jedyna droga: bezpośredni URL / deep link (albo restart z utratą szkicu).
- `summary.tsx:38-46` ma już taki strażnik: niekompletny szkic → `<Redirect href="/trips/new" />` (test `summary.test.tsx:463`). `budget.tsx` i `friends.tsx` go nie mają.

## Podejście

**Decyzja Kacpra (2026-12-09): A — strażnik w `budget.tsx`** w tym samym stylu co `summary.tsx`: gdy loty w szkicu nie przechodzą `FlightsStepInputSchema`, `<Redirect href="/trips/new" />` (krok lotów = krok 1).

- A. Strażnik trasy (rekomendowane): ten sam wzorzec co podsumowanie, zero nowego UI, budżet nigdy nie liczy dni bez dat.
- B. Bezpieczny fallback: `tripDayCount` zwraca `0`/`null` dla złych dat, a karta ukrywa linię „za dni” — wymaga decyzji o tekście/wyglądzie i dotyka wspólnego helpera używanego w 7 miejscach poza kreatorem.

## Struktury danych (Zod)

Bez zmian. Strażnik używa istniejącego `FlightsStepInputSchema` (`src/schemas/create-trip-form.ts`).

## Testy (najpierw, mają paść)

- `src/__tests__/app/trips/new/budget.test.tsx`: nowy przypadek „szkic bez dat (np. otwarty z URL) wraca do kroku 1” — render budżetu z pustym szkicem; oczekiwanie: ekran lotów, brak `budget-summary` i brak tekstu „NaN”. Przed poprawką: test pada, bo budżet się renderuje (z NaN po wpisaniu kwoty).

## Pliki

- `src/app/trips/new/budget.tsx` (strażnik)
- `src/__tests__/app/trips/new/budget.test.tsx` (test)
- `src/__tests__/app/trips/new/friends.test.tsx` (tylko fixture: loty w szkicu)
- `docs/architecture/flows/features/trip-create.md` — dopisać, że budżet też wraca do kroku 1 przy niekompletnym szkicu.

## Skille

- `test-driven-development` (frontend agent).

## Kroki

Jedna fala, jeden krok (nie ma czego zrównoleglać).

- [x] K1 `[frontend]` Test-first strażnik w `budget.tsx` (opcja A) → verifier.
- [x] K2 (orkiestrator) Aktualizacja docs flow kreatora + dziennik.

## Dziennik postępu

- 2026-12-09: śledztwo (explorer) — przyczyna i ścieżki wejścia jak wyżej. Plan napisany, czeka na decyzję A/B i akceptację.
- 2026-12-09: Kacper wybrał opcję A (strażnik). Plan zaakceptowany („Akceptuję”).
- 2026-12-09: K1 (frontend): najpierw czerwony test w `budget.test.tsx` (`Expected: "/trips/new"  Received: "/trips/new/budget"`), potem strażnik w `budget.tsx` (wrapper + wewnętrzny `Budget`, jak `summary.tsx`). Strażnik zepsuł 4 testy w `friends.test.tsx`, bo ich stand-in kroku lotów nie ustawiał lotów. Orkiestrator zgodził się na zmianę samego fixture'a (helper `withFlights`); asercji nie ruszano. Suite 265/5504 zielony, typecheck i lint zielone. Verifier: PASS.
- 2026-12-09: K2: `trip-create.md` opisuje strażnika budżetu.

## Ryzyka i otwarte pytania

- Decyzja A/B: Kacper wybrał A (2026-12-09).
- `friends.tsx` nie ma strażnika — bez dat nie liczy dni, więc nie pokazuje NaN; poza zakresem (nie ruszam bez decyzji).
- `tripDayCount` dalej zwraca NaN dla złych dat; inne miejsca dostają daty z zapisanej podróży, więc dziś to nie objaw — poza zakresem.
