# Zadanie: plan wycieczki offline i „Dostosuj” (plan-offline)
Status: zakończony (Kacper, 2026-12-22: „działa wszystko, zamknijmy plan”); zostaje scalenie PR #122

## Zrozumienie i założenia
- Gotowe, gdy zapisany plan otwarty raz online da się obejrzeć bez internetu, także po restarcie aplikacji. Dotyczy organizatora i połączonych znajomych.
- Generowanie, „Wygeneruj ponownie” i przebudowa dnia nadal wymagają internetu.
- D1 (Kacper, 2026-12-22): nazw, adresów i linków z Google nie zapisujemy, bo zabraniają tego warunki Google. Trwale trzymamy `placeId`, a współrzędne maks. 30 dni.
- Korekta do rozmowy: zapisany plan nie zawiera kategorii miejsca, więc nie pokażemy jej zamiast nazwy.

- D2 (Kacper, 2026-12-22, P1 = b): po restarcie offline karta ma tytuł z numerem („Miejsce 1”) i dopisek, że nazwy wrócą online.
- D3 (Kacper, 2026-12-22, P2 = tak): połączeni znajomi też mają plan offline.
- D17 (Kacper, 2026-12-22): baner planu offline pokazuje, kiedy plan został zapisany, np. „Zapisano 22 gru, 14:30”. Z dzisiaj: „Zapisano dziś, 14:30” (potwierdzone).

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
- [x] 3. [backend] Odczyt planu: online z serwera i zapis kopii, offline z kopii; kopia odświeżana też po generowaniu i przebudowie dnia — skill: test-driven-development — testy: start offline; brak kopii; „brak planu” z serwera kasuje kopię; odmowa dostępu nie pokazuje kopii; spóźniony zapis po wylogowaniu odrzucony — weryfikacja: verifier.
- [x] 4. [frontend] Ekran planu: plan offline z banerem, tytuł zastępczy, link do map, teksty pl i en — skill: frontend-ui-engineering, test-driven-development — testy: nazwy z pamięci; restart bez nazw; brak kopii daje obecny komunikat; akcje AI wyłączone; po powrocie sieci wracają nazwy — weryfikacja: verifier, potem ui-critic.
- [x] 4d. [backend] Odczyt planu z kopii zwraca czas zapisu (`cached_at`) — skill: test-driven-development — testy: czas z kopii; czas planu z pamięci; stary zapis — weryfikacja: verifier. Robione zaraz po kroku 4.
- [x] 4e. [frontend] Czas zapisu w banerze planu (D17), w strefie telefonu, teksty pl i en — skill: frontend-ui-engineering, test-driven-development — testy: dziś, wcześniej, inny rok, pl i en — weryfikacja: verifier.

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

## Część 1a: „Dlaczego to miejsce”
- D10 (Kacper, 2026-12-22, P5 = a): na karcie pełne zdanie, np. „3 z 4 osób lubi jedzenie”.
- D11 (Kacper, 2026-12-22, P6 = tak): AI nie wpisuje nazw miejsc w uzasadnieniach; pilnuje tego też serwer.
- D18 (Kacper, 2026-12-22): awatary pod kartą AI mają podpis „Wybrane dla” / „Picked for”.
- D19 (Kacper, 2026-12-22): w podróży solo linijka nazywa zainteresowanie, np. „Lubisz jedzenie” / „You like food”; zastępuje „Pasuje do Twoich zainteresowań”.

### Zrozumienie
- Na karcie każdego miejsca pojawia się powód wyboru oparty na zainteresowaniach grupy, np. „3 z 4 osób lubi jedzenie”. Pod nim zostaje zdanie od AI.
- Liczy to serwer z prawdziwych danych, nie AI, więc liczba nigdy nie jest zmyślona. Design context tego wymaga („Explain the match, using actual data only”).
- Liczymy wszystkich uczestników razem z organizatorem. Osoba bez zainteresowań liczy się do całości, ale nie do pasujących.
- Gdy miejsce nie pasuje do nikogo, linijki nie ma. Przy samotnej podróży tekst brzmi „Pasuje do Twoich zainteresowań”.

### Podejście
- Przy generowaniu planu, przebudowie dnia i „Dostosuj” serwer porównuje typ miejsca z grupami zainteresowań (zabawa, natura, kultura, jedzenie, aktywnie, relaks) i wybiera tę, która pasuje największej liczbie osób.
- Wynik zapisuje się razem z planem, więc działa offline i nie zmienia się, gdy ktoś później zmieni zainteresowania.
- Karta `AISuggestionCard` ma już gotowe, nieużywane miejsce na taką linijkę (`matches`), więc nie powstaje nowy komponent.
- Odrzucone: liczenie przez Gemini (może się pomylić); liczenie w aplikacji (nie zna typu miejsca).

### Struktury danych (Zod)
- `PlanMatchSchema = z.object({ group: InterestGroupSchema, count: z.int().min(1), total: z.int().min(1) })`, gdzie `count <= total`
- `StoredPlanItemSchema` + `match: PlanMatchSchema.optional()`: starsze plany nadal się otwierają. Bez migracji bazy, bo plan jest zapisany jako JSON.

### Kroki
- [x] 4a. [backend] Schemat, funkcja licząca w `src/lib/plan-match.ts`, podpięcie w `generate-trip-plan` i `replan-day` — skill: test-driven-development — testy: 3 z 4; remis; nikt nie pasuje; osoba bez zainteresowań; jedna osoba; miejsce pasujące do dwóch grup; przesiadki; stary plan bez pola — weryfikacja: verifier.
- [x] 4b. [backend] Uzasadnienia AI bez nazw miejsc (P6): instrukcje dla Gemini i sprawdzenie na serwerze — skill: test-driven-development, security-and-hardening — testy: nazwa w uzasadnieniu daje puste uzasadnienie; wielkość liter i polskie znaki; zwykłe uzasadnienie bez zmian — weryfikacja: verifier.
- [x] 4c. [frontend] Linijka na karcie planu, przesiadki i podglądu przebudowy, teksty pl i en z odmianą — skill: frontend-ui-engineering — testy: grupa, jedna osoba, brak dopasowania, stary plan, czytnik ekranu — weryfikacja: verifier, potem ui-critic.

### Pliki
- `src/schemas/trip-plan.ts`, `src/lib/{plan-match,plan-prompt,replan-prompt,plan-validate,replan-validate}.ts`, `supabase/functions/{generate-trip-plan,replan-day}/handler.ts`
- `src/features/plan/{PlanResult,PlanLayoverBlock,ReplanDaySheet}.tsx`, `src/i18n/locales/{pl,en}.json` i testy.

### Ryzyka i otwarte pytania
- P5 i P6 rozstrzygnięte: D10 i D11.
- Istniejące plany dostaną linijkę dopiero po ponownym wygenerowaniu.
- Obie funkcje trzeba wdrożyć na Supabase; i tak czekają na wdrożenie po kroku 1.

## Część 2: „Dostosuj” miejsce, część dnia lub cały dzień (PRO)
- D12 (Kacper, 2026-12-22): zmienić można nie tylko jedno miejsce, ale też część dnia (rano, popołudnie, wieczór) albo cały dzień. Propozycję znajomego akceptuje organizator, który musi mieć PRO.
- D20 (Kacper, 2026-12-22): zmiana całego dnia to przycisk z tekstem „Dostosuj dzień” / „Adjust day” pod nagłówkiem dnia, obok „Przebuduj resztę dnia”; przy porach dnia zostaje ikona.
- D21 (Kacper, 2026-12-22): pora dnia i dzień z jednym miejscem też mają własne „Dostosuj”.
- D22 (Kacper, 2026-12-22): organizator bez PRO widzi w arkuszu propozycji oznaczenie PRO przy „Zamień” / „Usuń z planu”, a kliknięcie od razu otwiera zakup; odrzucić można bez PRO.
- D4 (Kacper, 2026-12-22): robimy to w tym samym planie i na tym samym branchu co offline, a nie osobno.
- D5 (P1 = a): gdy organizator nie ma PRO, przycisk działa i pokazuje „Organizator potrzebuje PRO”.
- D6 (P2 = tak): organizator z PRO też może „Dostosować” punkt; jego zmiana wchodzi bez osobnej akceptacji.
- D7 (P3 = 3): 3 propozycje AI dziennie na osobę.
- D8 (P4): na start bez powiadomień push.
- D9 (Kacper, 2026-12-22): po skończeniu prac instalujemy nową wersję na jego iPhonie.
- D5–D8 to rekomendacje przyjęte razem z akceptacją planu.

### Zrozumienie
- Połączony znajomy, któremu nie pasuje miejsce, część dnia albo cały dzień, klika „Dostosuj”, wybiera powód i dostaje propozycję AI. Plan zmienia się dopiero po akceptacji organizatora.
- Liczy się PRO organizatora, nie znajomego. Sprawdza je serwer przy zgłoszeniu i przy akceptacji.
- Znajomy musi mieć konto połączone z wycieczką. Osoby dodane tylko z imienia nie mają aplikacji.
- Poza zakresem: powiadomienia push, głosowanie, czat, własny tekst do AI, zmiana punktów w przesiadkach. Akcje wymagają internetu.

### Podejście
- Znajomy: „Dostosuj” na karcie miejsca, przy nagłówku pory dnia albo przy nagłówku dnia → powód (nie dla nas, byliśmy tam, za drogo, za daleko, za dużo naraz) → AI proponuje zamiennik → „Wyślij do organizatora” → „Czeka na organizatora”.
- Organizator: nad planem „Propozycje zmian (2)” → arkusz: kto, powód, stare → nowe miejsce → „Akceptuj” albo „Odrzuć”. Znajomy widzi wynik po odświeżeniu planu.
- Zmienia się tylko wybrany zakres, reszta planu zostaje. Szukamy wokół dotychczasowych miejsc z tego zakresu, więc zadziała też w pobliskich miastach. Odrzucone miejsca nie wracają.
- Korzystamy z gotowych części `replan-day`: sprawdzanie PRO, limity, walidacja AI, zapis z kontrolą wersji.
- Odrzucone: znajomy sam zmienia plan (łamie zasadę, że decyduje organizator); zgłoszenie bez zamiennika (organizator musiałby szukać sam).

### Struktury danych (Zod)
- `PlanAdjustReasonSchema = z.enum(['not_for_me', 'been_there', 'too_expensive', 'too_far', 'too_packed'])`
- `PlanChangeTargetSchema`: unia po `kind`: `item` (`date`, `slot`, `placeId`), `slot` (`date`, `slot`), `day` (`date`), `place` (`placeId` z Odkryj, część 3)
- `PlanChangeRequestSchema`: `id`, `tripId`, `requestedBy`, `target`, `reason`, `replacement: z.array(StoredPlanItemSchema).max(6)`, `status: 'draft' | 'pending' | 'accepted' | 'rejected' | 'expired'`, `createdAt`
- `AdjustPlanRequestSchema`: unia po `action`: `propose`, `send`, `accept`, `reject`
- Tabela `plan_change_requests` z RLS: organizator czyta zgłoszenia wysłane w swojej wycieczce, znajomy tylko własne. Zapis wyłącznie przez Edge Function. Najwyżej jedno oczekujące zgłoszenie na ten sam zakres; gdy zakres w planie się zmieni, zgłoszenie wygasa.

### Kroki
- [x] 5. [backend] Schematy Zod dla części 2 i 3 — skill: test-driven-development — testy: każdy zakres zmiany, błędne akcje, powody, statusy; stary plan bez nowych pól.
- [x] 6. [backend] Jedna migracja dla części 2 i 3: tabela zgłoszeń, RLS, nowy limit dzienny, ustawienia planu w `trip_plans`, typy Supabase — skill: supabase-postgres-best-practices, security-and-hardening — testy SQL: obcy nic nie widzi, znajomy nie widzi cudzych, nikt nie pisze bezpośrednio.
- [x] 7. [backend] Edge Function `adjust-plan` dla miejsca, części dnia i dnia — skill: test-driven-development, security-and-hardening — testy: każdy zakres; organizator bez PRO; limit; brak miejsc; zwrot limitu po awarii; akceptacja przez znajomego odrzucona; podwójna akceptacja; zakres już zmieniony daje `expired`.
- [x] 8. [backend] Warstwa danych i hooki — skill: test-driven-development — testy: błędy, odświeżenie planu po akceptacji.
- [x] 9. [frontend] „Dostosuj” na karcie, porze dnia i dniu, arkusz, stany — skill: frontend-ui-engineering — testy: każdy zakres, ładowanie, błąd, offline, brak PRO, limit, pl i en.
- [x] 10. [frontend] Organizator: licznik i arkusz propozycji — skill: frontend-ui-engineering — testy: pusto, akceptacja, odrzucenie, wygasłe, offline, paywall.
- [x] 11. (po krokach 10a–10c) Dokumentacja wszystkich części (`decisions.md`, `backend.md`, `offline.md`, `ai-trip-plan.md`, `known-limitations.md`, `context/app-context.md`), ui-critic, cve-auditor, tester na telefonie (tryb samolotowy oraz dwa konta), verifier końcowy z CodeRabbit — skill: documentation-and-adrs.

- [x] 12. [orkiestrator] Instalacja nowej wersji na iPhonie Kacpra (D9): lokalny build iOS Release z tego brancha po PASS kroku 11, instalacja przez `devicectl`, sprawdzenie, że aplikacja się uruchamia — skill: brak — weryfikacja: aplikacja otwarta na iPhonie, plan widoczny w trybie samolotowym.
### Pliki
- Nowe: `src/schemas/plan-adjust.ts`, migracja, `supabase/functions/adjust-plan/`, `src/data/plan-adjust.ts`, `src/hooks/usePlanAdjust.ts`, `src/features/plan/{AdjustPlanSheet,ChangeRequestsSheet}.tsx`
- Zmieniane: `AISuggestionCard.tsx`, `PlanResult.tsx`, `TripPlanSide.tsx`, `pl.json`, `en.json`. Bez nowych zależności.

### Weryfikacja
- Po każdym kroku verifier, testy, `pnpm typecheck`, `pnpm lint`. Na końcu ręcznie: zgłoszenie z konta znajomego, akceptacja z konta organizatora z PRO, to samo bez PRO.

### Ryzyka
- Migrację i funkcję `adjust-plan` wdraża Kacper albo orkiestrator za jego osobną zgodą.
- PR będzie większy, bo obie części idą razem (D4).

## Część 3: miejsca z Odkryj i przeliczenie planu (PRO)
- D13 (Kacper, 2026-12-22, P7): dodawanie z Odkryj tylko w PRO, liczy się PRO organizatora.
- D14 (Kacper, 2026-12-22): po dodaniu miejsc AI przelicza plan jeszcze raz, z wybranymi miejscami i wcześniejszymi ustawieniami.

- D15 (Kacper, 2026-12-22, P8 = a): gdy wycieczka nie ma planu, wybrane miejsca przechodzą do kreatora i wchodzą do pierwszego planu.
- D16 (Kacper, 2026-12-22, P9 = a): przed przeliczeniem jest ostrzeżenie, jak przy „Wygeneruj ponownie”; bez podglądu nowego planu.
- D23 (Kacper, 2026-12-22): próba, która dotarła do Google i skończyła się brakiem pasujących miejsc, liczy się do dziennego limitu (generowanie planu, przebudowa dnia, „Dostosuj”); przy awarii Google, AI albo bazy próba wraca. Tak samo liczy się wybrane miejsce, którego nie da się potwierdzić w Google.
- D24 (Kacper, 2026-12-22): na Discover „Szukaj miejsc” jest pod polem miasta i przewija się z listą; na dole przypięty jest tylko pasek „Przelicz plan”.
- D25 (Kacper, 2026-12-22): usunięcie z listy zaakceptowanego miejsca znajomego wymaga potwierdzenia.
- D26 (Kacper, 2026-12-22): miejsce dodane przez osobę, która opuściła wycieczkę, ma podpis „Dodane przez: Znajomy”, a nie organizatora.
- D27 (Kacper, 2026-12-22): „Ułóż ponownie” zmienia nazwę na „Ułóż od zera” / „Start over”.
- D28 (Kacper, 2026-12-22): polityka prywatności (pl, en, strona i aplikacja) opisuje „Dostosuj”, propozycje znajomych i kopię planu w telefonie; wersja z 22 grudnia 2026.
- D29 (Kacper, 2026-12-22): przyjęte miejsce znajomego, które wypadło z planu („Ułóż od zera”, przebudowa dnia), wraca na listę oczekujących; bez zmian w kodzie.
- D30 (Kacper, 2026-12-22, zawęża D23): gdy AI pominie wybrane miejsce także po poprawce, próba liczy się do limitu; tak samo, gdy Google odda nietypową odpowiedź o wybranym miejscu. Kacper zgodził się na wdrożenie `generate-trip-plan` na hosted Supabase po PASS verifiera.
- D31 (Kacper, 2026-12-22, po teście na iPhonie): „Dodaj do planu” nie może milczeć, gdy ekran zakupu się nie otwiera; „Dostosuj dzień” i „Przebuduj resztę dnia” wyglądały źle. Układ wybrany przeze mnie: dwa równe wiersze na całą szerokość w jednej grupie, odznaka PRO po prawej; teksty bez zmian (zmienia wygląd z D20).
- D32 (Kacper, 2026-12-22): przy starcie bez sieci aplikacja czeka na odczyt sesji najwyżej ok. 1 s, potem pokazuje kopię z telefonu (stan „zalogowany, użytkownik nieznany”, jak dziś po 25 s); profil bez sieci od razu z kopii. Przed instalacją verifier i cve-auditor.
- D33 (Kacper, 2026-12-22): po testach produkcyjny AAB z `feature/plan-offline` w EAS, do ręcznego wgrania przez Kacpra na ścieżkę testów w Google Play (potrzebny do utworzenia subskrypcji). Kacper ma konto dewelopera Google Play.

### Zrozumienie
- Na karcie w Odkryj jest „Dodaj do planu”. Można wybrać kilka miejsc, a potem jeden raz kliknąć „Przelicz plan (3)”.
- AI układa cały plan od nowa: wybrane miejsca muszą się w nim znaleźć, a dzień i porę dobiera AI. Zostają ustawienia z kreatora (zasięg, dodatkowe miasta, tempo, preferencje).
- Miejsca dodane i zmiany zaakceptowane wcześniej też zostają w planie, a odrzucone miejsca nie wracają.
- Znajomy wysyła miejsca jako propozycję. Organizator akceptuje te, które chce, i dopiero wtedy przelicza plan.
- Dodane miejsce ma podpis „Dodane przez: Kacper” i nie wygląda jak sugestia AI, tak jak wymaga design context.

### Podejście
- Rozszerzamy `generate-trip-plan` o listę obowiązkowych miejsc, zamiast pisać drugi generator. Serwer sam sprawdza każde `placeId` w Google i po odpowiedzi AI pilnuje, że żadnego nie brakuje.
- Dziś ustawienia z kreatora nigdzie się nie zapisują, więc zaczynamy je trzymać razem z planem.
- Gdy AI mimo ponowienia pominie wybrane miejsce, stary plan zostaje, a limit wraca.
- Odrzucone: przeliczanie po każdym dodanym miejscu (3 miejsca zużyłyby cały dzienny limit).

### Struktury danych (Zod)
- `PlanSettingsSchema`: `scope`, `extraCities`, `preferences` z `GenerateTripPlanRequestSchema`; nowa kolumna `trip_plans.settings`, pusta w starych planach.
- `GenerateTripPlanRequestSchema` + `requiredPlaceIds: z.array(z.string().min(1).max(300)).max(10).default([])`
- `StoredPlanItemSchema` + `addedBy: PlanPersonRefSchema.optional()`; brak pola oznacza wybór AI.

### Kroki
- [x] 10a. [backend] Ustawienia i obowiązkowe miejsca w `generate-trip-plan` — skill: test-driven-development, security-and-hardening — testy: wszystkie wybrane miejsca w planie; pominięte daje ponowienie; zmyślone `placeId`; bez PRO; zapis i odczyt ustawień; stary plan bez ustawień; zaakceptowane zmiany zostają; awaria nie psuje starego planu — weryfikacja: verifier.
- [x] 10b. [backend] Propozycje miejsc od znajomych w `adjust-plan`, warstwa danych i hooki — skill: test-driven-development — testy: znajomy tylko proponuje; duplikat; obcy odrzucony — weryfikacja: verifier.
- [x] 10c. [frontend] „Dodaj do planu”, pasek „Przelicz plan (3)”, potwierdzenie, postęp, podpis „Dodane przez”, teksty pl i en — skill: frontend-ui-engineering — testy: wybór i cofnięcie, wycieczka bez planu (D15), ostrzeżenie (D16), ładowanie, błąd, offline, brak PRO, limit, znajomy — weryfikacja: verifier, potem ui-critic.

### Pliki
- `src/schemas/{trip-plan,plan-adjust}.ts`, `src/lib/{plan-prompt,plan-validate}.ts`, `supabase/functions/{generate-trip-plan,adjust-plan}/`, `src/data/{trip-plan,plan-adjust}.ts`, `src/hooks/{useGenerateTripPlan,usePlanAdjust}.ts`
- `src/features/discover/{DiscoverScreen,PlaceCard}.tsx`, `src/features/plan/{PlanScreen,TripPlanSide,PlanResult,ChangeRequestsSheet}.tsx`, `pl.json`, `en.json`. Bez nowych zależności.

### Ryzyka i otwarte pytania
- P7, P8 i P9 rozstrzygnięte: D13, D15 i D16.
- Przeliczenie zużywa istniejący limit 3 planów dziennie i trwa do 2 minut.
- Stary plan nie ma zapisanych ustawień, więc przy pierwszym przeliczeniu otworzy się kreator.
- Zakres mocno urósł: jeden PR z trzema częściami będzie duży i trudniejszy do sprawdzenia.

## Dziennik postępu
- 2026-12-22: plan zaakceptowany przez Kacpra, branch `feature/plan-offline` z `origin/main`.
- 2026-12-22: Kacper zaakceptował „Dostosuj” i kazał dołączyć je do tego planu (D4); kroki 5–10 dodane, krok końcowy ma teraz numer 11.
- 2026-12-22: Kacper kazał uruchamiać kroki backendowe na Sonnet 5.6, effort medium.
- Krok 1: testy napisane (red ✓: 18 testów, brak `location`) · istniejący prywatny `LocationSchema` wyeksportowany jako `PlaceLocationSchema`, `location` w `GooglePlaceDetailsSchema`, `PlaceDetailsSchema` i `place-details`; `generate-trip-plan` i `replan-day` przekazują współrzędne, które już miały · green ✓ (301 plików, 6461 testów; typecheck i lint czyste) · verifier PASS · użyty skill: test-driven-development · do wdrożenia są teraz trzy funkcje: `place-details`, `generate-trip-plan`, `replan-day`; współrzędne z każdej z nich podlegają limitowi 30 dni (krok 2 i 3).
- Krok 2: testy napisane (red ✓: 26 testów, brak metod i tabel) · migracja SQLite v7 (`trip_plan_cache`, `place_location_cache`), metody planu i współrzędnych w `local-store.ts`, kasowanie współrzędnych po 30 dniach przy starcie · green ✓ (302 pliki, 6483 testy; typecheck i lint czyste) · verifier FAIL (4 osłabione asercje) → poprawione → PASS · skille: test-driven-development, security-and-hardening · odstępstwo: `purgeExpiredPlaceLocations` nie sprawdza epoki użytkownika, bo tylko kasuje stare wiersze.
- 2026-12-22: agenty backend i frontend przestawione na stałe na Sonnet 5.6, effort medium (decyzja Kacpra).
- 2026-12-22: Kacper poprosił o wytłumaczenie wyboru miejsca i zaakceptował część 1a (D10, D11); kroki 4a–4c.
- 2026-12-22: Kacper rozszerzył „Dostosuj” o część dnia i cały dzień (D12) oraz ustalił Odkryj w PRO z przeliczeniem planu (D13, D14); zmienione części 2 i 3 czekają na akceptację.
- 2026-12-22: Kacper zaakceptował zmienione części 2 i 3 (P8 = a, P9 = a).
- Krok 3: testy napisane (red ✓: 14 testów na pustych zaślepkach; 10 to strażnicy, którzy nie byli czerwoni) · `src/data/trip-plan-offline.ts` (odczyt planu z kopią), `usePlaceLocations`, zapis kopii i współrzędnych po odczycie, generowaniu i przebudowie dnia, odświeżenie po powrocie sieci · green ✓ (304 pliki, 6509 testów; typecheck i lint czyste) · verifier PASS · użyty skill: test-driven-development · uwagi verifiera do kroku 4: brak testów, że zepsuta baza nie psuje `useReplanDay` i `usePlaceDetails` oraz że `fromCopy` nie trafia do kopii.
- Krok 4: ui-critic (Opus, effort high, decyzja Kacpra) FAIL: 3 major, 2 minor (tekst banera, brak ponowienia bez serwera, błąd zastępujący widoczny plan, słaby dopisek, aktywna przebudowa dnia); poprawki w toku. Z jego pytania wynika D17 i kroki 4d, 4e.
- Krok 4: plan offline na ekranie, numery miejsc, dopisek, mapa ze współrzędnych, teksty banera, ponowienie bez serwera, błąd nad planem zamiast w jego miejscu · testy najpierw (red ✓: 9, po ui-criticu 15) · green ✓ (306 plików, 6538 testów; typecheck i lint czyste) · verifier PASS po poprawkach ui-critica · zmieniony jeden istniejący test (`PlanSide.test.tsx`, offline z planem), bo sprawdzał stare zachowanie · do 4e: krótki błysk „Nie udało się połączyć” po powrocie sieci · niestabilny test spoza kroku: `TripsDrawer.test.tsx` (nagłówki sekcji), raz nie przeszedł w pełnym przebiegu, osobno i w powtórce przechodzi.
- Krok 4d: `useTripPlan().data.savedAt` (ISO z offsetem) z kopii, serwera, generowania i przebudowy dnia · testy najpierw (red ✓; testy nieczytelnego czasu i czystego JSON-a to strażnicy, nie były czerwone z właściwego powodu) · green ✓ (306 plików, 6547 testów; typecheck i lint czyste) · verifier PASS · znany brzeg: gdy zapis kopii się nie uda, czas dotyczy planu w pamięci.
- Krok 4e: czas zapisu w banerze planu, bez mignięcia „Nie udało się połączyć” po powrocie sieci · testy najpierw (red ✓) · green ✓ (307 plików, 6559 testów; typecheck i lint czyste) · verifier: FAIL (funkcja w `src/lib/`, poza zakresem frontendu; błąd briefu), po przeniesieniu do `src/features/plan/saved-at.ts` PASS · znany brzeg: „dziś” może zostać po północy na otwartym ekranie offline · osobny commit: test `TripsDrawer` czeka na listę.
- Krok 4a, doprecyzowanie liczenia: osoba pasuje do grupy, gdy ma w niej choć jedno zainteresowanie; o grupach decyduje pierwszy rozpoznany typ miejsca z Google (najdokładniejszy), a ogólna „atrakcja turystyczna” liczy się tylko, gdy nie ma innego; grupa wchodzi w grę, gdy ktoś ma zainteresowanie wprost pasujące do tego typu; remis rozstrzyga kolejność grup w `INTEREST_GROUPS`.
- Krok 4a: `PlanMatchSchema`, `src/lib/plan-match.ts`, `match` w dniach planu, przesiadkach i przebudowie dnia; bez migracji (kolumny `jsonb` bez kontroli treści) · testy najpierw (red ✓: 16) · green ✓ (308 plików, 6585 testów; typecheck i lint czyste) · verifier PASS · pierwsze przebiegi miały przekroczenia czasu w testach ekranów przez obciążony i usypiający komputer, powtórka na wolnym komputerze zielona.
- Krok 4b: instrukcje dla Gemini zabraniają nazw miejsc w uzasadnieniach (dni, przesiadki, przebudowa dnia); serwer czyści uzasadnienie z nazwą dowolnego miejsca, które model widział · testy najpierw (red ✓: 20) · green ✓ (308 plików, 6615 testów; typecheck i lint czyste) · verifier PASS · znane granice: odmiana po polsku, skrócone nazwy, apostrof („Joes” zamiast „Joe's”), plany zapisane wcześniej.
- Krok 4c, teksty (pokazane Kacprowi 2026-12-22, pl i en): „{{count}} z {{total}} osób lubi …” / „{{count}} of {{total}} people like(s) …”: rozrywkę / going out and having fun; naturę / nature; kulturę / culture; jedzenie / food; aktywny wypoczynek / being active; relaks, zakupy lub zdjęcia / relaxing, shopping or taking photos. Solo: „Pasuje do Twoich zainteresowań” / „Matches your interests”. Zdanie stoi nad uzasadnieniem AI.
- Krok 4c: ui-critic (Opus, effort high) PASS z 4 drobnymi uwagami, poprawiane przed commitem: etykieta awatarów dla czytnika ekranu, „entertainment” zamiast „going out and having fun”, „relaks, zakupy albo fotografię”, cyfry o równej szerokości. Z jego pytań wynikają D18 i D19.
- Krok 4c: linijka „3 z 4 osób lubi jedzenie” na kartach dnia, przesiadki i podglądu przebudowy, podpis „Wybrane dla” przy awatarach, tekst solo z nazwą zainteresowania, pl i en · testy najpierw (red ✓: 19, po ui-criticu 8 i 14) · green ✓ (309 plików, 6650 testów; typecheck i lint czyste) · ui-critic PASS, verifier PASS · zmienione istniejące sprawdzenia: usunięty wiersz starego tekstu `plan.match`, „Uczestnicy:” na „Wybrane dla:” w 4 plikach.
- Krok 5: `src/schemas/plan-adjust.ts`, `requiredPlaceIds`, `PlanSettingsSchema`, `addedBy`, `settings` · testy najpierw (red ✓) · green ✓ (310 plików, 6738 testów; typecheck i lint czyste) · verifier PASS · doprecyzowanie: pusty zamiennik (samo usunięcie miejsca) tylko przy powodzie „za dużo naraz” (pokazane Kacprowi) · do kroków 7, 8 i 10a: odczyt kolumny `settings` w `src/data/trip-plan.ts` i `supabase/functions/replan-day/ports.ts`; aplikacja z tym odczytem wymaga wcześniej wdrożonej migracji.
- Krok 6: migracja `20261222120000_plan_change_requests.sql` (tabela, RLS, indeksy, `trip_plans.settings`, limit `plan_adjust`, funkcja `accept_plan_change` zapisująca plan i zgłoszenie razem), typy Supabase · testy SQL najpierw (red ✓), 12 z 12 plików zielonych na lokalnej bazie · green ✓ (311 plików, 6744 testy; typecheck i lint czyste) · verifier PASS z własnymi próbami obejścia RLS · dwie jednoczesne akceptacje sprawdzone ręcznie · NIE wdrożona na hosted, czeka na zgodę Kacpra.
- Krok 7, doprecyzowania przed kodem: zgłoszenie pamięta zastępowane miejsca (`replacedPlaceIds`, nowa kolumna w jeszcze niewdrożonej migracji), bo bez tego nie da się wykryć, że część dnia lub dzień się zmieniły; „za dużo naraz” dla jednego miejsca to samo usunięcie, bez AI i bez limitu, a dla części dnia lub dnia AI wybiera, które z obecnych miejsc zostawić; po akceptacji inne zgłoszenia, których zakres zniknął, wygasają.
- Krok 7: Edge Function `adjust-plan` (propose, send, accept, reject dla miejsca, części dnia i dnia), `src/lib/adjust-{scope,prompt}.ts`, kolumna `replaced_place_ids` · testy najpierw (red ✓: 108 na zaślepce, potem 11) · testy SQL 12 z 12 · green ✓ (313 plików, 6872 testy; typecheck i lint czyste) · verifier PASS · najgorszy czas 53 s przy limicie 60 s w aplikacji · nieuruchomiona w Deno, niewdrożona.
- Do kroku 10b (ta sama funkcja), z uwag verifiera: akceptacja, która opróżniłaby cały plan, ma oznaczyć zgłoszenie jako wygasłe zamiast zostawiać je oczekujące; usunąć nieużywany typ `GeneratedKeep`; bezpośrednie testy `adjust-scope.ts`.
- Krok 8: `src/data/plan-adjust.ts`, `usePlanAdjust`, `usePlanChangeRequests`, limit czasu 60 s, `keepChangedTripPlan` (akceptacja i przebudowa dnia nie gubią ustawień planu) · testy najpierw (red ✓: 30 na zaślepkach; testy hooków nie miały czystego przebiegu red, więc verifier sprawdził je mutacjami: 7 z 11 wykrytych) · green ✓ (316 plików, 6933 testy; typecheck i lint czyste) · verifier PASS.
- Do kroku 10b, luki w testach z kroku 8: zmiana użytkownika w trakcie akceptacji po ponownym otwarciu epoki, przerwanie trwającego odczytu przy akceptacji i przebudowie dnia, bezpośrednie testy `keepChangedTripPlan`, nowe generowanie nie dziedziczy ustawień.
- Od 2026-12-22 verifier działa na Sonnet 5.6, effort low (decyzja Kacpra).
- Krok 9: ui-critic (Opus, effort high) FAIL: 4 major, 1 minor (status ściskający nagłówek dnia, błędy i wynik niesłyszalne dla czytnika ekranu, niewyjaśnione czekanie, za dużo oznaczeń PRO, usuwanie wyglądające jak zamiana); poprawki w toku. Z jego pytań wynikają D20 i D21.
- Krok 9: `AdjustPlanSheet`, `AdjustEntry`, `proposalParts` (wspólne z przebudową dnia), wejścia na karcie, porze dnia i dniu · testy najpierw (red ✓: 44, potem 18 i 6 po uwagach) · poprawki po ui-criticu i decyzje D20, D21 wprowadzone, bez ponownego przebiegu ui-critica (jest jeszcze jeden w kroku 11) · green ✓ (317 plików, 7006 testów; typecheck i lint czyste) · verifier (Sonnet 5.6, low) PASS.
- Do kroku 10, z uwag verifiera: test „wygrywa najnowsze zgłoszenie” ma dostać listę od najnowszych, tak jak zwraca ją serwer.
- Na telefon (krok 11): łamanie obu przycisków dnia przy 360 dp i dużej czcionce, odczyt błędów i wyniku w TalkBack i VoiceOver.
- Krok 10: ui-critic (Opus, effort high) FAIL: 4 major, 1 minor (gubienie miejsca na liście, nieczytelny nagłówek propozycji bez dnia i pory, snackbar zasłaniający przyciski, nieaktualna propozycja bez wyjaśnienia, znikające wejście po nieudanym odświeżeniu); poprawki w toku. Potwierdził, że poprawki z kroku 9 działają (z kodu).
- Do kroku 10b, z uwag ui-critica: odrzucenie nieaktualnej propozycji zapisuje się jako `expired`, nie `rejected`, żeby znajomy nie przeczytał „Organizator zostawił to bez zmian” i żeby miejsca z niej nie były blokowane w kolejnych propozycjach.
- 2026-12-22: na prośbę Kacpra zlecony w EAS build Android (preview, APK) z commita `f0243ff` (kroki 1–9), do instalacji na telefonie; Supabase jeszcze bez migracji i nowych funkcji, więc „Dostosuj” pokaże w nim błąd.
- Kacper, 2026-12-22: po instalacji nowego builda na Androidzie ui-critic (Opus, effort high) przechodzi całą aplikację na telefonie, ekran po ekranie, i ocenia zgodność z design systemem i tokenami (jasny i ciemny motyw). Bez zmieniania danych i bez zakupów; poprawki po decyzji Kacpra.
- Krok 10: `ChangeRequestsSheet`, wspólny podgląd `ChangePreview`, wejście „Propozycje znajomych (n)”, odświeżanie po powrocie do aplikacji i na zakładkę Plan, D22, opis dla czytnika w `PrimaryButton` · testy najpierw (red ✓: 33, potem 32 po uwagach, 4 i 4 dla PRO) · green ✓ (318 plików, 7070 testów; typecheck i lint czyste) · verifier (Sonnet 5.6, low) PASS, wszystkie 7 mutacji wykryte.
- Na telefon (krok 11): przewijanie do otwartej propozycji, fokus czytnika po decyzji, oznaczenie PRO przy dużej czcionce, zakup przy otwartym arkuszu.
- cve-auditor (Opus, effort low) na krokach 1–10: instalacja APK bez przeciwwskazań; w bazie, uprawnieniach i sekretach bez problemów. Do kroków 10a i 10b, przed wdrożeniem: zwrot limitu po płatnych wyszukiwaniach Google, gdy nic nie znaleziono (medium; ten sam wzorzec już w `replan-day` i `generate-trip-plan`), tańsza maska pól w `adjust-plan` i `replan-day`, pamięć odpowiedzi RevenueCat na ok. 60 s, pusty powód, gdy tekst AI zawiera link.
- 2026-12-22: build Android `f0243ff` zainstalowany na telefonie Kacpra (świeża instalacja, podpis zgodny z poprzednim), aplikacja się uruchamia; ui-critic (Opus, high) przechodzi ją na urządzeniu.
- Krok 10a: verifier FAIL: 2 major (brak limitu miejsc na miasto, więc niemożliwy zestaw płacił za Google i wracał do puli; awaria Google usuwała po cichu miejsca dodane wcześniej), 4 minor (awaria wyboru miast, nadpisanie planu zmienionego w trakcie, wzorzec „www.”, ciasny czas); poprawki w toku.
- Krok 10a: obowiązkowe miejsca, ustawienia planu, `addedBy`, D23 w `generate-trip-plan`, puste powody z linkiem · testy najpierw (red ✓: 25, potem 3, 2 i 12 po uwagach) · green ✓ (318 plików, 7131 testów; typecheck i lint czyste) · verifier (Sonnet 5.6, low) FAIL, po poprawkach PASS w drugiej rundzie, wszystkie mutacje wykryte · najgorszy czas 110 s ze 120 s (bez zapytań do bazy) · nieuruchomiona w Deno, niewdrożona.
- Do kroku 10b, z uwag verifiera: przy dwóch bliskich miastach wybór miasta dla miejsc zależy od kolejności i może po cichu usunąć miejsce dodane wcześniej (`src/lib/plan-required.ts`).
- Wdrożenie: migracja `20261222120000` przed funkcjami i przed każdym buildem aplikacji, który czyta `trip_plans.settings`; `generate-trip-plan` wymaga teraz `REVENUECAT_SECRET_KEY`.
- ui-critic na telefonie (build `f0243ff`, 106 zrzutów poza repo): FAIL, 0 blockerów, 4 major, 11 minor; wszystkie poza jednym starsze niż ten branch. Do kroku 10c: przycisk „Dostosuj dzień” wyrównany do marginesu 20 dp (`TextButton`, wariant bez lewego wcięcia). Pozostałe 14 uwag i propozycje A–E: osobny plan, czeka na zgodę Kacpra. Arkusz „Dostosuj” niesprawdzony na urządzeniu (konto bez PRO, paywall „Error 23”).
- Zasada na każdy test na telefonie: przed każdym kliknięciem sprawdzić, czy Travelo jest na wierzchu; żadnych klikanych w ciemno sekwencji (2026-12-22 kliknięcia ui-critica mogły trafić do innej aplikacji, gdy Kacper użył telefonu).
- Krok 10b: verifier FAIL: 2 major (zmiana planu albo usunięcie wycieczki w trakcie generowania zwracało płatną próbę; test epoki użytkownika niczego nie pilnował), 1 minor (wybór miast zależny od kolejności miejsc); poprawki w toku. Migracja sprawdzona także jako aktualizacja istniejącej bazy z danymi: bez strat.
- Do kroku 10c, z uwag verifiera: organizator może odznaczyć zaakceptowane miejsce przed przeliczeniem, wybór ograniczony do 10; miejsce bez wczytanej nazwy nie trafia do przeliczenia.
- Krok 10b: propozycje miejsc od znajomych (`add_place_proposal`, `accept_place_proposal`, `waitingPlaces`, `addedBy` znajomego), D23 we wszystkich trzech funkcjach, konflikt albo usunięta wycieczka liczy się do limitu, pamięć statusu PRO, tańsza maska Google, wygaszanie nieaktualnych zgłoszeń · testy najpierw (red ✓: 49, potem kolejne po uwagach) · testy SQL 12 z 12 · green ✓ (321 plików, 7215 testów; typecheck i lint czyste) · verifier (Sonnet 5.6, low) FAIL, w drugiej rundzie PASS (12 z 15 mutacji wykrytych; 3 luki w testach `plan-required.ts` do domknięcia w 10c albo 11).
- Na serwerze 2026-12-22 działa `generate-trip-plan` w wersji 15 z 2026-12-15, bez `gemini-places-tool`, zwiedzania w przesiadkach i linków do stron, choć są w `main`; wdrożenie z tego brancha wgra je razem. Do kroku 11: poprawić numery wersji w `backend.md`.
- 2026-12-22: za zgodą Kacpra wdrożone na hosted Supabase z commita `7123e3f`: migracja `20261222120000_plan_change_requests` (od teraz nie wolno jej edytować), potem `place-details`, `adjust-plan` (nowa), `replan-day`, `generate-trip-plan` (`supabase functions deploy --use-api`). Każda funkcja się uruchamia (OPTIONS daje 405 z handlera). Prawdziwe zapytania do Google i Gemini jeszcze niesprawdzone.
- Krok 10c: ui-critic (Opus, effort high, tylko z kodu) FAIL: 4 major, 1 minor (dwa przypięte przyciski na dole Discover, brak informacji, że plan jeszcze się nie zmienił, ścieżka bez planu i bez zapisanych ustawień, przeładowany arkusz, teksty propozycji miejsc); poprawki w toku. Cztery pytania do Kacpra: miejsce „Szukaj miejsc”, potwierdzenie usunięcia miejsca znajomego, podpis osoby, która opuściła wycieczkę, nazwa „Ułóż ponownie”.
- Do kroku 11 (D26): `generate-trip-plan` wpisuje `'owner'`, gdy autor propozycji opuścił wycieczkę jeszcze przed przeliczeniem, więc wtedy podpis nadal wskaże organizatora; poprawić na serwerze przy następnym wdrożeniu albo zapisać w `known-limitations.md`.
- 2026-12-22: Kacper nie chce testowego PRO na swoim koncie. W kroku 11 tester sprawdza na telefonie tylko ścieżki bez PRO (paywall, odznaka, plan offline); „Dostosuj”, dodawanie miejsc i przeliczanie zostają sprawdzone testami automatycznymi i trzeba to napisać w PR jako niesprawdzone na urządzeniu.
- Krok 10c: poprawki po ui-criticu i decyzje D24–D27 wprowadzone (agent: 322 pliki / 7274 testy); verifier w toku. Osobny ekran `/discover` (wejście z pustego Home) nadal ma przycisk przypięty na dole, bo pasek „Przelicz plan” nigdy się tam nie pojawia.
- Krok 10c: verifier (Sonnet 5.6 low) FAIL przy zielonych bramkach (322 pliki / 7274 testy): błędny komunikat przy pełnej liście 10 miejsc, 4 z 12 mutacji przeżyły (PRO przy przeliczaniu, zapisane ustawienia, wybór między wycieczkami, podwójne kliknięcie), automatyczne odznaczenia zostawały po udanym przeliczeniu, 2 drobne; poprawki w toku.
- Krok 10c: poprawki po verifierze gotowe (agent: 322 pliki / 7286 testów), dodatkowo „Dalej” nieaktywne przy nieznanym lotnisku i darmowy pierwszy plan nadal dostępny bez PRO, gdy czekają miejsca znajomych; druga runda verifiera w toku.
- Krok 10c zamknięty: verifier runda 2 PASS (322 pliki / 7286 testów, typecheck i lint czyste, wszystkie wcześniejsze mutacje złapane). Do przejrzenia w kroku 11: dwa przyciski naraz przy wycieczce bez planu, organizatorze bez PRO i czekających miejscach; „Dalej” nieaktywne, gdy nie wczytała się żadna nazwa; teoretycznie ponad 10 id w `RecalculateBar.tsx`, gdy zaznaczone miejsce zniknie i wróci; ostrzeżenie Jesta „worker process has failed to exit gracefully”.
- Krok 11 w toku (2026-12-22): `origin/main` dołączony bez konfliktów (typecheck i lint czyste, 322 pliki / 7297 testów); dokumentacja napisana (nowy `flows/features/plan-adjust.md`, wersje funkcji, D1–D27, znane ograniczenia). Polityka prywatności nie opisuje „Dostosuj”, propozycji znajomych ani kopii planu w telefonie: dopisanie czeka na zgodę Kacpra. Zostało: luki w testach `plan-required.ts`, ui-critic, cve-auditor, build Android i tester, verifier końcowy z CodeRabbit, PR.
- Krok 11: luki w testach `plan-required.ts` zamknięte (4 przypadki, każdy potwierdzony mutacją, kod bez zmian); polityka prywatności dopisana w `docs/legal` (D28), tekst w aplikacji i limit 10 miejsc w `RecalculateBar.tsx` w toku.
- Krok 11: tekst polityki w aplikacji zgodny słowo w słowo z `docs/legal` (sprawdzone skryptem, pl i en); limit 10 miejsc przy powracającym miejscu był prawdziwym błędem i jest naprawiony (test red → green). Pełny zestaw testów puści verifier końcowy. W toku: ui-critic (tylko poprawki z 10c) i cve-auditor (10a–10c).
- Krok 11: ui-critic runda 2 (z kodu) FAIL: pięć wcześniejszych uwag naprawionych; nowe: 1 major (bez PRO pasek prowadził przez cały arkusz do niezapowiedzianego paywalla; zgodnie z D22 ma być spokojniejszy przycisk z odznaką PRO, który od razu otwiera zakup), 4 minor; poprawki w toku.
- Krok 11: cve-auditor (Opus low, 10a–10c i cały branch): test na telefonie TAK, PR TAK; brak krytycznych i wysokich. Medium: (1) `generate-trip-plan` oddaje próbę, gdy AI pominie wybrane miejsce, więc drogie przeliczenie można powtarzać (decyzja Kacpra, zawęża D23); (2) `place-details` liczy zapytania, nie miejsca: do 4000 płatnych sprawdzeń dziennie na konto, starsze niż ten branch, zalecany twardy limit w Google Cloud; (3) prywatne zrzuty w `docs/screenshots` nieśledzone przez gita, nie dodawać. Low: nieścisłości w polityce prywatności (poprawione w `docs/legal`, aplikacja w toku), nietypowa odpowiedź Place Details oddaje próbę.
- Krok 11: poprawki po drugiej rundzie ui-critica i trzy zdania polityki prywatności w aplikacji gotowe (typecheck i lint czyste, testy obszarów 629). Bez ponownego przebiegu ui-critica: wygląd bez PRO i przy dużej czcionce sprawdza tester na telefonie. Verifier końcowy z CodeRabbit w toku.
- Krok 11: verifier końcowy (Sonnet 5.6, medium) FAIL: 1 z 7312 testów oczekiwał starej daty polityki prywatności (`legal.test.ts`); kod po 10c bez uwag, 8/8 mutacji złapanych; nieścisłości w dokumentacji poprawione. CodeRabbit NIE wykonał przeglądu (cały branch: 152 pliki przy limicie 150; części: „WebSocket closed” i timeout usługi); ponowić przed PR. Zachowanie do potwierdzenia przez Kacpra: przyjęte miejsce znajomego wraca na listę oczekujących, gdy „Ułóż od zera” albo przebudowa dnia usunie je z planu.
- Krok 11: D30 zrobione (agent: 322 pliki / 7318 testów, red → green) · verifier (Sonnet 5.6, low) PASS dla D30 i dla całego brancha, 5/5 mutacji złapanych · commit `184395c` wypchnięty · za zgodą Kacpra wdrożone `generate-trip-plan` w wersji 17 z tego commita (uruchamia się, niezalogowani 401; prawdziwe zapytanie do Google i Gemini niesprawdzone) · build Android (preview, APK) `c60be789-7c31-4888-9e43-b9f426842c14` zlecony z `184395c`. Zostało: CodeRabbit, tester na telefonie, PR.
- 2026-12-22: PR #122 otwarty. CodeRabbit na PR odmówił przeglądu (153 pliki, limit 100); lokalny przegląd zatwierdzonego kodu przeszedł w dwóch częściach: `supabase` (10 uwag) i `src` (30 uwag).
  - Prawdziwe, do poprawy: błędny klucz Google (HTTP 400) liczony jak nieznane miejsce; przeliczenie bez planu na starcie mogło nadpisać nowszy plan; nowa propozycja mogła wygasnąć przez porównanie ze starszym planem; kolejność miejsca zaproponowanego dwa razy; „Przelicz plan” aktywne podczas usuwania miejsca; drobne w testach i tokenach.
  - Odrzucone po sprawdzeniu w kodzie: `settings` null (schemat to przyjmuje), arkusz propozycji bez planu (filtrowane w `TripPlanSide`), późny zapis starej kopii planu (licznik zapisów), błąd SQLite (nie psuje odpowiedzi), 31 miejsc (limit 20), ponad 6 miejsc w dniu (limit 6), `plan_adjust` w bazie (jest w migracji), skrypt wycofania migracji, sprawdzanie argumentów w SQL (tylko `service_role`).
- 2026-12-22: poprawki po CodeRabbit gotowe, verifier PASS (322 zestawy / 7341 testów, typecheck i lint czyste, 7/7 mutacji poprawek wykrytych). Błąd HTTP 400 od Google oddaje próbę tylko przy powodzie `API_KEY_*`; inne 400 liczą się jak nieznane miejsce (D23). Format błędu Google wzięty z dokumentacji (AIP-193), niesprawdzony na żywo. Zgoda Kacpra na wdrożenie `generate-trip-plan` i `adjust-plan` po PASS.
- 2026-12-22: za zgodą Kacpra wdrożone z commita `14c30ee`: `generate-trip-plan` (wersja 18) i `adjust-plan` (wersja 2); obie startują (OPTIONS 405, bez logowania 401). Prawdziwe przeliczenie z Google i Gemini nadal niesprawdzone. Build Androida z `184395c` gotowy (bez poprawek po CodeRabbit), czeka na podłączenie telefonu.
- 2026-12-22: krok 12: wersja z `10f7800` zainstalowana na iPhonie Kacpra (profil ważny do 25 grudnia, 13:48), zakupy wyłączone (brak klucza `appl_`), więc PRO na iPhonie nie da się sprawdzić. Uwagi Kacpra z telefonu: D31, poprawki w toku.
- 2026-12-22: D31 zrobione: komunikat przy każdym naciśnięciu, gdy ekran zakupu się nie otwiera (także w otwartych arkuszach), przyciski dnia w jednej grupie (`DayActions.tsx`, wzór z karty Ustawień). ui-critic (Opus high): układ dobry, 1 major (brak strzałki w wierszu bez odznaki) i 3 minor, wszystkie poprawione. Verifier PASS (323 zestawy / 7359 testów, 7 z 10 mutacji wykrytych); trzy brakujące testy do dopisania. Wygląd na telefonie jeszcze nieoceniony.
- 2026-12-22: `abbee00` zainstalowane i uruchomione na iPhonie Kacpra; czeka na ocenę wyglądu przycisków. Dopisane testy trzech zachowań, verifier PASS (10/10 mutacji wykrytych).
- 2026-12-22: za zgodą Kacpra konto Kacpra (to samo co na iPhonie) dostało w RevenueCat promocyjne PRO do 29 grudnia 2026, 20:13, do testów „Dostosuj”, dodawania miejsc i przeliczania planu na Androidzie. Na iPhonie bez zmian (brak klucza iOS). Android był ostatnio zalogowany na inne konto, bez PRO.
- 2026-12-22: tester na Androidzie (build `184395c`, konto bez PRO): start po aktualizacji, oznaczenia PRO, Discover, plan offline z numerami, powrót nazw po włączeniu sieci, czcionka 1.3, polityka i ciemny motyw PASS; 0 awarii.
  - Do poprawy teraz: po zimnym starcie w trybie samolotowym plan pojawia się dopiero po ok. 20 s (najpierw próba serwera).
  - Bez zmian w kodzie: „Error 23” na ekranie zakupu to konfiguracja RevenueCat / Google Play (uprawnienie PRO ma tylko produkty jednej aplikacji sklepu), nie D31; brak linijki dopasowania na karcie, której rodzaj nie pasuje do niczyich zainteresowań, jest zgodny z D10.
  - Drobne, starsze: przy czcionce 2.0 kafelki na ekranie podróży łamią słowa, a „Expenses” na dolnym pasku jest ucięte.
  - Niesprawdzone: „Przebuduj resztę dnia” (żaden dzień planu nie jest dziś), karta Discover przy dużej czcionce, wszystko z PRO.
- 2026-12-22: wolny start offline. Przyczyna (zmierzona na prawdziwym kliencie, bez telefonu): bez sieci auth-js ponawia odświeżanie tokenu przez ok. 25 s, a PostgREST każdy odczyt przez 7 s; plan kończył się po 7 s (token ważny) albo 32 s (wygasły). Poprawka: gdy telefon wie, że nie ma sieci, plan, lista podróży, bieżąca podróż i zdjęcia idą od razu do kopii (`src/data/network.ts`); verifier w toku.
  - Zostaje do decyzji Kacpra: bramka logowania przy starcie offline nadal czeka ok. 7 s (odczyt profilu) albo ok. 25 s (wygasły token). Propozycja: profil od razu z kopii, a na odczyt sesji bez sieci najwyżej ok. 1 s, potem ten sam stan „zalogowany, użytkownik nieznany”, który dziś pojawia się po 25 s.
  - Starsze, bez zmian: lista zdjęć pokazana z kopii nie odświeża się sama po powrocie sieci.
- 2026-12-22: „Error 23” na Androidzie: w RevenueCat aplikacja Play nie ma produktów ani klucza konta usługi, a oferta `default` ma tylko produkty Test Store. Kroki w Google Play są po stronie Kacpra; produkty w RevenueCat doda orkiestrator po ich utworzeniu. Aplikacja „Travelo iOS” już istnieje w RevenueCat, więc następny build na iPhone'a może użyć jej klucza `appl_`.
- 2026-12-22: odczyty bez sieci prosto z telefonu + D32 gotowe. Pomiar (prawdziwy klient, bez telefonu), profil gotowy: token ważny 7 → 0 s, wygasły 25 → 2 s. Verifier: runda 1 FAIL (2 nieaktualne testy), runda 2 PASS (323 zestawy / 7389 testów, 10/10 mutacji wykrytych). cve-auditor: instalacja TAK, nic nowego poważnego; starszy błąd średni: po starcie offline „Wyloguj” może po cichu nie zadziałać (poprawka w toku). Kopia do buildu iOS używa publicznego klucza `appl_` (nie w repozytorium).
- 2026-12-22: „Wyloguj” pokazuje błąd, gdy sesja została na telefonie; verifier PASS (323 zestawy / 7394 testy), commit `85c9a80`; dwie drobne uwagi w toku. Buildy EAS z `85c9a80`: preview APK (telefon) i produkcyjny AAB, versionCode 2 (D33). Klucz konta usługi Google w RevenueCat działa dla katalogu produktów; brakuje pierwszego buildu w Play Console.
- 2026-12-22: Kacper potwierdza działanie na iPhonie (`a7cc5f8`, PRO włączone). Dane na serwerze: przeliczenie z dodanym miejscem zapisane po prawdziwym przebiegu Google + Gemini, jedno „Dostosuj” dla miejsca przyjęte. Plan zamknięty.
  - Niesprawdzone na urządzeniu przy zamknięciu (mają testy automatyczne): propozycja znajomego na dwóch kontach; „Przebuduj resztę dnia” na Androidzie; przyjęta zmiana części dnia i całego dnia (na serwerze widać tylko zmianę miejsca).
  - Poza planem, osobno: subskrypcja w Google Play i produkty w RevenueCat („Error 23”), instalacja i tester nowej wersji na Androidzie, limit dzienny Places w Google Cloud.
- 2026-12-22: komunikaty w Ustawieniach pokazują się po kolei; verifier PASS (323 zestawy / 7396 testów, typecheck i lint czyste).
