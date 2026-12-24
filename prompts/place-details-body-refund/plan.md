# Zadanie: zwrot limitu w `place-details`, gdy zawiedzie odczyt odpowiedzi
Status: zrobione (zaakceptowany przez Kacpra 2026-12-24; wdrożenie funkcji czeka na osobną zgodę)

## Zrozumienie i założenia
- `place-details` pobiera jednostkę dziennego limitu (100 dziennie) przed zapytaniem do Google i oddaje ją tylko przy awarii Google: status ≥ 500 albo `null` (timeout / sieć).
- Luka: jako awaria liczy się tylko błąd samego `fetch`. Gdy timeout lub zerwanie połączenia trafi na odczyt treści (`await res.json()`, `supabase/functions/place-details/ports.ts:53`), błąd nie jest awarią i użytkownik traci jednostkę.
- **To zmiana wcześniejszej decyzji:** `docs/architecture/known-limitations.md:37` opisuje tę lukę jako zaakceptowaną (CodeRabbit, 2026-12-15). Akceptacja tego planu ją odwołuje, ale tylko dla timeoutu i zerwania połączenia.
- Bez zwrotu zostają: 4xx, treść, która nie jest JSON-em, i JSON w złym kształcie (P9: zmyślone `placeId` nie mogą dawać darmowych wywołań).
- Zwrot nadal następuje tylko wtedy, gdy zawiodły wszystkie miejsca z wywołania i każde z powodu awarii. `handler.ts` się nie zmienia.
- Gotowe = test widziany jako czerwony i potem zielony, powiązane testy, typecheck i eslint na zmienionych plikach zielone, PR otwarty. Wdrożenie funkcji to osobna zgoda.

## Podejście
Ten sam wzorzec co w `supabase/functions/weather/ports.ts` (gałąź `feature/home-weather`, PR 132): błąd odczytu, który nie jest `SyntaxError`, staje się `PlaceDetailsUpstreamError(null)`.

```ts
// A body that is not JSON is malformed, not an outage; an abort or drop while reading it is an outage.
const body: unknown = await res.json().catch((e: unknown) => {
  throw e instanceof SyntaxError ? e : new PlaceDetailsUpstreamError(null);
});
const place = GooglePlaceDetailsSchema.parse(body);
```

Odrzucone: objęcie `fetch` i `res.json()` jednym `try/catch`, bo wtedy zły JSON też byłby zwracany.

## Struktury danych (Zod)
Bez zmian. Bez migracji.

## Testy
`supabase/functions/place-details/__tests__/ports.test.ts`:
- odczyt treści kończy się `AbortError`, `TimeoutError` albo `TypeError('terminated')` → `PlaceDetailsUpstreamError` ze `status: null` (3 przypadki, najpierw czerwone),
- treść, która nie jest JSON-em (`SyntaxError`) → błąd, ale nie `PlaceDetailsUpstreamError` (zielony od początku; pilnuje, że poprawka nie zacznie zwracać za dużo).

Zwrot dla `status: null` i brak zwrotu dla 4xx mają już testy w `handler.test.ts`.

## Pliki
- `supabase/functions/place-details/ports.ts`
- `supabase/functions/place-details/__tests__/ports.test.ts`
- `docs/architecture/known-limitations.md` (linia 37), `docs/architecture/backend.md` (opis `place-details`)

## Skille
- `test-driven-development` — krok 1 — kolejność test → kod
- `supabase` — krok 1 — zmiana w Edge Function

## Kroki
- [x] 1. [backend] Testy, poprawka w `ports.ts` i dokumentacja — skill: `test-driven-development`, `supabase` — najpierw testy: jak wyżej — weryfikacja: oba pliki testów `place-details`, typecheck, eslint na zmienionych plikach (uruchamia tylko główna sesja, gdy żadna inna nie testuje), potem verifier czytający kod bez uruchamiania testów; commit, push, PR

## Dziennik postępu
- Krok 1: testy napisane (red ✓: 3 przypadki odczytu dawały surowy `DOMException` / `TypeError` zamiast `PlaceDetailsUpstreamError`; test na `SyntaxError` zielony od początku, zgodnie z planem) · poprawka w `ports.ts` (+5 / −1), `known-limitations.md` i `backend.md` opisują nowy zakres zwrotu · green ✓ (57 testów w obu plikach `place-details`, typecheck, eslint na katalogu funkcji) · użyte skille: `test-driven-development`, `supabase` · odstępstwa: brak. Pełny zestaw testów nie był uruchamiany (zasada Kacpra: tylko powiązane testy). Verifier: PASS (czytanie kodu, bez CodeRabbit). Dodatkowo sprawdzone na lokalnym serwerze w Node: zerwane połączenie daje `TypeError`, timeout `TimeoutError`, treść inna niż JSON `SyntaxError`; w Deno niesprawdzone (brak na tym Macu).

## Ryzyka i otwarte pytania
- **Inne funkcje oddające limit nie mają tej luki.** `generate-trip-plan`, `replan-day`, `adjust-plan` i `extract-ticket` nie rozróżniają błędu `fetch` od błędu odczytu: oba trafiają do tego samego `catch`, więc skutek jest ten sam. `recommend-places` celowo nigdy nie oddaje limitu. Nic do poprawy.
- Wdrożona wersja 12 zachowuje lukę do czasu wdrożenia; wdrożenie wymaga osobnej zgody Kacpra.
- PR 132 też zmienia `known-limitations.md` i `backend.md`, więc możliwy jest mały konflikt w dokumentacji.
