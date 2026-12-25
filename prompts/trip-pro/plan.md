# Zadanie: PRO dla jednej podróży (zakup jednorazowy)
Status: zaakceptowany przez Kacpra 2026-12-24 (z P1–P5). Realizacja po merge `prompts/plan-towns`.

## Decyzje Kacpra (2026-12-24)
- **D1:** jednorazowy zakup za 20 zł w Polsce i 5 € międzynarodowo.
- **D2:** odblokowuje całe PRO dla tej jednej podróży: wybrane miejscowości, „Dostosuj”, miejsca z Odkrywaj, przebudowę dnia.

## Zatwierdzone razem z planem (2026-12-24)
- **P1:** 5 € to cena bazowa; poza strefą euro sklep pokazuje lokalny odpowiednik. Aplikacja zawsze pokazuje cenę ze sklepu, nigdy wpisaną w kod.
- **P2:** limity dzienne zostają (3 plany, 5 przebudów dnia).
- **P3:** po usunięciu podróży zakup przepada; okno usuwania o tym ostrzega.
- **P4:** zwrot pieniędzy nie odbiera dostępu automatycznie w pierwszej wersji. Automat wymaga webhooka RevenueCat.
- **P5:** odznaka PRO w profilu zostaje tylko dla subskrybentów.

## Zrozumienie i założenia
Kupuje organizator, dla konkretnej podróży. Propozycje znajomych działają jak przy PRO organizatora. Cel i daty istniejącej podróży nie są edytowalne w menu podróży, więc jednego zakupu nie da się tą drogą użyć do kolejnych wyjazdów.

## Podejście
1. Produkt jednorazowy (consumable) `trip_pro`, **niepodpięty** do `travelo_pro`, bo inaczej odblokowałby wszystkie podróże.
2. Po zakupie aplikacja woła `unlock-trip` z `tripId`. Serwer czyta `non_subscriptions.trip_pro` z RevenueCat, bierze nieużytą transakcję i zapisuje ją przy podróży. Unikalność transakcji pilnuje baza, nie aplikacja.
3. Gdy aplikacja padnie między zakupem a zapisem, zakup nie ginie: przycisk najpierw szuka nieużytej transakcji, dopiero potem otwiera płatność.
4. Serwer sprawdza dostęp w jednym miejscu: subskrypcja PRO **lub** odblokowana podróż. Tak samo hook `useTripPro(tripId)` w aplikacji.
5. Zablokowana funkcja otwiera arkusz z dwiema opcjami: „PRO dla tej podróży” z ceną ze sklepu i subskrypcja (obecny paywall). W Ustawieniach zostaje sama subskrypcja.

**Odrzucone:** zapis zakupu przez aplikację bez sprawdzenia na serwerze (łatwy do podrobienia).

## Struktury danych (Zod)
```ts
// src/schemas/trip-unlock.ts
export const UnlockTripRequestSchema = z.object({ tripId: z.uuid() });
export const UnlockTripResponseSchema = z.object({ status: z.enum(['unlocked', 'already_unlocked', 'no_purchase']) });
export const TripUnlockSchema = z.object({ tripId: z.uuid(), createdAt: IsoDateTimeSchema });
```
Tabela `trip_unlocks`: `transaction_id` (klucz główny), `trip_id` (unikalny, `on delete set null`, żeby transakcji nie dało się użyć ponownie), `user_id`, `is_sandbox`, `created_at`. RLS: odczyt tylko dla właściciela podróży, zapis tylko `service_role`. Potem typy Supabase i test parytetu.

## Testy (najpierw)
- **`unlock-trip`:** obca podróż → 403; brak zakupu; zakup użyty; dwa równoległe wywołania zużywają jedną transakcję; dwa zakupy na dwie podróże; awaria RevenueCat → 503 i możliwość ponowienia; zakup testowy odrzucony na produkcji.
- **RLS:** znajomy i obcy nie czytają ani nie zapisują.
- **Dostęp:** subskrypcja, odblokowana podróż, inna podróż tego samego użytkownika, propozycja znajomego; we wszystkich trzech funkcjach planu i w `search-towns`.
- **UI:** cena ze sklepu, anulowanie bez błędu, płatność oczekująca, udany zakup z nieudanym zapisem → ponowienie bez drugiej płatności, brak produktu, offline, niepotwierdzona tożsamość RevenueCat.

## Pliki
- `src/schemas/trip-unlock.ts`, migracja `trip_unlocks`, typy Supabase
- `supabase/functions/unlock-trip/`; sprawdzanie PRO w `replan-day/ports.ts` i handlerach `replan-day`, `adjust-plan`, `generate-trip-plan`, `search-towns`
- `src/hooks/useTripPro.ts`, zakup w `src/data/purchases.ts`, arkusz w `src/features/plan/`
- `TripPlanSide.tsx`, `RecalculateBar.tsx`, `PlaceAction.tsx`, `DeleteTripSheet`
- i18n: pl, en, id; dokumentacja; regulamin i polityka prywatności w trzech językach

## Skille
- `test-driven-development` — kroki 1–5
- `supabase`, `supabase-postgres-best-practices` — kroki 1–3
- `security-and-hardening` — kroki 2, 3 i 7
- `ui-design-critic` — krok 5

## Kroki
- [ ] 1. [backend] Schematy, migracja, RLS, typy.
- [ ] 2. [backend] Edge Function `unlock-trip`.
- [ ] 3. [backend] Wspólne sprawdzanie dostępu w funkcjach planu.
- [ ] 4. [backend] Zakup i odczyt odblokowania w aplikacji.
- [ ] 5. [frontend] Arkusz zakupu, podmiana blokad, ostrzeżenie przy usuwaniu; potem ui-critic.
- [ ] 6. Produkt w Test Store RevenueCat, osobno potwierdzony przez Kacpra przed utworzeniem.
- [ ] 7. Dokumentacja, FAQ na stronie („PRO odblokowuje trzy rzeczy”, także wybór miejscowości z planu 1; Kacper, 2026-12-24) i dokumenty prawne, cve-auditor, verifier końcowy, PR, test na telefonie.

## Po stronie Kacpra
- Google Play: produkt jednorazowy `trip_pro`, 20 zł dla Polski, 5 € jako baza.
- App Store Connect: consumable z tymi samymi cenami oraz klucze podpięte w RevenueCat (2026-12-24 brak klucza App Store Connect i klucza subskrypcji).

## Weryfikacja
Po każdym kroku: testy, `pnpm typecheck`, `pnpm lint`, verifier, commit i push. Na telefonie: zakup testowy, zamknięcie aplikacji zaraz po płatności, druga podróż nadal zablokowana, reinstalacja.

## Ryzyka
- Ktoś może dostać zwrot i zachować dostęp (P4).
- Zakup przez niewłaściwe konto RevenueCat: przycisk działa dopiero po potwierdzeniu tożsamości, jak obecny paywall.
- Identyfikator transakcji w `non_subscriptions` potwierdzamy na prawdziwej odpowiedzi w kroku 2.

## Dziennik postępu
