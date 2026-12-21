# Zadanie: plan wycieczki offline i „Dostosuj” (plan-offline)
Status: w trakcie

## Zrozumienie i założenia
- Gotowe, gdy zapisany plan otwarty raz online da się obejrzeć bez internetu, także po restarcie aplikacji. Dotyczy organizatora i połączonych znajomych.
- Generowanie, „Wygeneruj ponownie” i przebudowa dnia nadal wymagają internetu.
- D1 (Kacper, 2026-12-22): nazw, adresów i linków z Google nie zapisujemy, bo zabraniają tego warunki Google. Trwale trzymamy `placeId`, a współrzędne maks. 30 dni.
- Korekta do rozmowy: zapisany plan nie zawiera kategorii miejsca, więc nie pokażemy jej zamiast nazwy.

- D2 (Kacper, 2026-12-22, P1 = b): po restarcie offline karta ma tytuł z numerem („Miejsce 1”) i dopisek, że nazwy wrócą online.
- D3 (Kacper, 2026-12-22, P2 = tak): połączeni znajomi też mają plan offline.

## Podejście
- Dopóki aplikacja żyje, offline pokazujemy pełny plan z nazwami z pamięci. Dziś ekran go zasłania komunikatem.
- Po restarcie offline plan jest czytany z SQLite: dni, pory dnia, uzasadnienia AI, osoby i przesiadki. Tytuł karty to numer, np. „Miejsce 1”, z dopiskiem, że nazwy wrócą online (D2).
- „Otwórz w mapach” offline prowadzi do Google Maps ze współrzędnymi i `placeId`. Bez współrzędnych (brak lub starsze niż 30 dni) przycisk znika.
- Odrzucone: nazwy w SQLite (warunki Google), OpenStreetMap (nowe źródło miejsc, za duża zmiana).

## Struktury danych (Zod)
- `PlaceLocationSchema = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })`
- `PlaceDetailsSchema` + `location: PlaceLocationSchema.nullable().default(null)`: stara wersja funkcji na serwerze nadal działa.
- `GooglePlaceDetailsSchema` + `location` opcjonalne; błędna wartość usuwa tylko to pole.
- SQLite, nowa migracja: `trip_plan_cache (trip_id, plan_json, cached_at)` i `place_location_cache (place_id, latitude, longitude, cached_at)`. Bez zmian w Supabase Postgres.

## Kroki
- [x] 1. [backend] Schematy i `place-details`: pole `location` w masce Google i w odpowiedzi — skill: test-driven-development — testy: poprawne, brakujące i błędne współrzędne; odpowiedź bez pola przechodzi — weryfikacja: verifier.
- [x] 2. [backend] Migracja SQLite i metody w `local-store.ts` — skill: test-driven-development, security-and-hardening — testy: zapis i odczyt; uszkodzona kopia daje null; współrzędne po 30 dniach są kasowane przy starcie i nigdy zwracane; wylogowanie i usunięcie wycieczki czyszczą kopie; nazwa ani adres nie trafiają do bazy — weryfikacja: verifier.
- [ ] 3. [backend] Odczyt planu: online z serwera i zapis kopii, offline z kopii; kopia odświeżana też po generowaniu i przebudowie dnia — skill: test-driven-development — testy: start offline; brak kopii; „brak planu” z serwera kasuje kopię; odmowa dostępu nie pokazuje kopii; spóźniony zapis po wylogowaniu odrzucony — weryfikacja: verifier.
- [ ] 4. [frontend] Ekran planu: plan offline z banerem, tytuł zastępczy, link do map, teksty pl i en — skill: frontend-ui-engineering, test-driven-development — testy: nazwy z pamięci; restart bez nazw; brak kopii daje obecny komunikat; akcje AI wyłączone; po powrocie sieci wracają nazwy — weryfikacja: verifier, potem ui-critic.

## Pliki
- `src/schemas/{place,trip-plan}.ts`, `supabase/functions/place-details/ports.ts`, `src/data/{local-db,local-store,app-trip-plan}.ts`, `src/hooks/{useTripPlan,usePlaceDetails,useGenerateTripPlan,useReplanDay}.ts`
- `src/features/plan/{TripPlanSide,PlanResult,PlanLayoverBlock}.tsx`, `src/i18n/locales/{pl,en}.json` oraz testy tych plików. Bez nowych zależności.

## Weryfikacja
- Po każdym kroku: testy, `pnpm typecheck`, `pnpm lint`.
- Na telefonie: otwórz plan online → tryb samolotowy → plan z nazwami → zamknij i otwórz aplikację → plan bez nazw → mapa → włącz sieć → nazwy wracają.
- Praca na branchu `feature/plan-offline` z aktualnego `origin/main`; po akceptacji ten plan trafia do `prompts/plan-offline/plan.md`.

## Ryzyka i otwarte pytania
- P1 i P2 rozstrzygnięte: D2 i D3.
- Funkcję `place-details` trzeba wdrożyć na Supabase; zrobisz to Ty albo dasz mi na to osobną zgodę. Bez wdrożenia plan offline działa, ale bez map.
- Mapa offline zadziała tylko z pobranym obszarem w Google Maps. Otwieranie punktu bez sieci trzeba potwierdzić na telefonie w kroku 11.
- Pierwsze otwarcie planu musi być online, bo starszych planów nie ma jeszcze w telefonie.

## Część 2: „Dostosuj” punkt planu (PRO)
- D4 (Kacper, 2026-12-22): robimy to w tym samym planie i na tym samym branchu co offline, a nie osobno.
- D5 (P1 = a): gdy organizator nie ma PRO, przycisk działa i pokazuje „Organizator potrzebuje PRO”.
- D6 (P2 = tak): organizator z PRO też może „Dostosować” punkt; jego zmiana wchodzi bez osobnej akceptacji.
- D7 (P3 = 3): 3 propozycje AI dziennie na osobę.
- D8 (P4): na start bez powiadomień push.
- D9 (Kacper, 2026-12-22): po skończeniu prac instalujemy nową wersję na jego iPhonie.
- D5–D8 to rekomendacje przyjęte razem z akceptacją planu.

### Zrozumienie
- Połączony znajomy, któremu nie pasuje punkt planu, klika „Dostosuj”, wybiera powód i dostaje propozycję zamiennika. Plan zmienia się dopiero po akceptacji organizatora.
- Liczy się PRO organizatora, nie znajomego. Sprawdza je serwer przy zgłoszeniu i przy akceptacji.
- Znajomy musi mieć konto połączone z wycieczką. Osoby dodane tylko z imienia nie mają aplikacji.
- Poza zakresem: powiadomienia push, głosowanie, czat, własny tekst do AI, zmiana punktów w przesiadkach. Akcje wymagają internetu.

### Podejście
- Znajomy: „Dostosuj” na karcie → powód (nie dla mnie, byłem tam, za drogo, za daleko) → AI proponuje jeden zamiennik z Google Places w pobliżu → „Wyślij do organizatora” → na karcie „Czeka na organizatora”.
- Organizator: nad planem „Propozycje zmian (2)” → arkusz: kto, powód, stare → nowe miejsce → „Akceptuj” albo „Odrzuć”. Znajomy widzi wynik po odświeżeniu planu.
- Zamiennik zajmuje tę samą porę dnia i te same osoby, reszta planu się nie zmienia. Szukamy wokół odrzuconego miejsca, więc zadziała też w pobliskich miastach.
- Korzystamy z gotowych części `replan-day`: sprawdzanie PRO, limity, walidacja AI, zapis z kontrolą wersji.
- Odrzucone: znajomy sam zmienia plan (łamie zasadę, że decyduje organizator); zgłoszenie bez zamiennika (organizator musiałby szukać sam).

### Struktury danych (Zod)
- `PlanAdjustReasonSchema = z.enum(['not_for_me', 'been_there', 'too_expensive', 'too_far'])`
- `PlanChangeRequestSchema`: `id`, `tripId`, `requestedBy`, `date`, `slot`, `placeId`, `reason`, `replacement: StoredPlanItemSchema`, `status: 'draft' | 'pending' | 'accepted' | 'rejected' | 'expired'`, `createdAt`
- `AdjustPlanRequestSchema`: unia po `action`: `propose`, `send`, `accept`, `reject`
- Tabela `plan_change_requests` z RLS: organizator czyta zgłoszenia wysłane w swojej wycieczce, znajomy tylko własne. Zapis wyłącznie przez Edge Function. Najwyżej jedno oczekujące zgłoszenie na punkt.

### Kroki
- [ ] 5. [backend] Schematy Zod — skill: test-driven-development — testy: poprawne i błędne akcje, powody, statusy.
- [ ] 6. [backend] Migracja: tabela, RLS, nowy limit dzienny, typy Supabase — skill: supabase-postgres-best-practices, security-and-hardening — testy SQL: obcy nic nie widzi, znajomy nie widzi cudzych, nikt nie pisze bezpośrednio.
- [ ] 7. [backend] Edge Function `adjust-plan` — skill: test-driven-development, security-and-hardening — testy: organizator bez PRO; limit; brak miejsc; zwrot limitu po awarii; akceptacja przez znajomego odrzucona; podwójna akceptacja; punkt już zmieniony daje `expired`.
- [ ] 8. [backend] Warstwa danych i hooki — skill: test-driven-development — testy: błędy, odświeżenie planu po akceptacji.
- [ ] 9. [frontend] Znajomy: „Dostosuj”, arkusz, stany karty — skill: frontend-ui-engineering — testy: ładowanie, błąd, offline, brak PRO, limit, pl i en.
- [ ] 10. [frontend] Organizator: licznik i arkusz propozycji — skill: frontend-ui-engineering — testy: pusto, akceptacja, odrzucenie, wygasłe, offline, paywall.
- [ ] 11. Dokumentacja obu części (`decisions.md`, `backend.md`, `offline.md`, `ai-trip-plan.md`, `known-limitations.md`, `context/app-context.md`), ui-critic, cve-auditor, tester na telefonie (tryb samolotowy oraz dwa konta), verifier końcowy z CodeRabbit — skill: documentation-and-adrs.

- [ ] 12. [orkiestrator] Instalacja nowej wersji na iPhonie Kacpra (D9): lokalny build iOS Release z tego brancha po PASS kroku 11, instalacja przez `devicectl`, sprawdzenie, że aplikacja się uruchamia — skill: brak — weryfikacja: aplikacja otwarta na iPhonie, plan widoczny w trybie samolotowym.
### Pliki
- Nowe: `src/schemas/plan-adjust.ts`, migracja, `supabase/functions/adjust-plan/`, `src/data/plan-adjust.ts`, `src/hooks/usePlanAdjust.ts`, `src/features/plan/{AdjustItemSheet,ChangeRequestsSheet}.tsx`
- Zmieniane: `AISuggestionCard.tsx`, `PlanResult.tsx`, `TripPlanSide.tsx`, `pl.json`, `en.json`. Bez nowych zależności.

### Weryfikacja
- Po każdym kroku verifier, testy, `pnpm typecheck`, `pnpm lint`. Na końcu ręcznie: zgłoszenie z konta znajomego, akceptacja z konta organizatora z PRO, to samo bez PRO.

### Ryzyka
- Migrację i funkcję `adjust-plan` wdraża Kacper albo orkiestrator za jego osobną zgodą.
- PR będzie większy, bo obie części idą razem (D4).

## Dziennik postępu
- 2026-12-22: plan zaakceptowany przez Kacpra, branch `feature/plan-offline` z `origin/main`.
- 2026-12-22: Kacper zaakceptował „Dostosuj” i kazał dołączyć je do tego planu (D4); kroki 5–10 dodane, krok końcowy ma teraz numer 11.
- 2026-12-22: Kacper kazał uruchamiać kroki backendowe na Sonnet 5.6, effort medium.
- Krok 1: testy napisane (red ✓: 18 testów, brak `location`) · istniejący prywatny `LocationSchema` wyeksportowany jako `PlaceLocationSchema`, `location` w `GooglePlaceDetailsSchema`, `PlaceDetailsSchema` i `place-details`; `generate-trip-plan` i `replan-day` przekazują współrzędne, które już miały · green ✓ (301 plików, 6461 testów; typecheck i lint czyste) · verifier PASS · użyty skill: test-driven-development · do wdrożenia są teraz trzy funkcje: `place-details`, `generate-trip-plan`, `replan-day`; współrzędne z każdej z nich podlegają limitowi 30 dni (krok 2 i 3).
- Krok 2: testy napisane (red ✓: 26 testów, brak metod i tabel) · migracja SQLite v7 (`trip_plan_cache`, `place_location_cache`), metody planu i współrzędnych w `local-store.ts`, kasowanie współrzędnych po 30 dniach przy starcie · green ✓ (302 pliki, 6483 testy; typecheck i lint czyste) · verifier FAIL (4 osłabione asercje) → poprawione → PASS · skille: test-driven-development, security-and-hardening · odstępstwo: `purgeExpiredPlaceLocations` nie sprawdza epoki użytkownika, bo tylko kasuje stare wiersze.
- 2026-12-22: agenty backend i frontend przestawione na stałe na Sonnet 5.6, effort medium (decyzja Kacpra).
