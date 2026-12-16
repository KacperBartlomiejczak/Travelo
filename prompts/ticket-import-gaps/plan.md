# Zadanie: ticket-import-gaps — import biletu do istniejącej podróży, więcej typów plików, aparat, nity `extract-ticket`
Status: w trakcie (zaakceptowany 2026-12-16)
Gałąź: `feature/ticket-import-gaps` (z świeżego `origin/main`)
Issues: **#99** (całe), **#98** (tylko 2 punkty: `extract-ticket/index.ts:38` data UTC, `stage1.ts:113` rzutowanie bez powodu). Scenariusze urządzenia z #73 — tester w zamknięciu, bez zmian w #73.

## Zrozumienie i założenia
### Fakty sprawdzone (explorer, 2026-12-16)
- Import biletu jest tylko w kreatorze: `src/app/trips/new/index.tsx:59-85` → `TicketImportSheet` (`src/features/trip-create/TicketImportSheet.tsx`) → `useExtractTicket` → `draftFromTicket` / `withBoardingPass` (`src/features/trip-create/draft.ts:130-170`). Wypełnia tylko segmenty lotów szkicu.
- **Istniejąca podróż nie ma żadnej edycji lotów.** `FlightLegsSheet.tsx` tylko wyświetla; `TripRepository` (`src/data/trip-repository.ts:56-101`) zapisuje segmenty wyłącznie w `create` (`toSegments`, l.106). `TripDetailsSheet` edytuje tylko nazwę i okładkę.
- RLS `flight_segments` już pozwala właścicielowi na insert/update/delete (`20261006090351_trips.sql:126-138`); linked friend tylko czyta. Unikat `(trip_id, direction, position)` (l.59) → dopisywanie wymaga `position = max + 1` w kierunku.
- Loty są server-first, offline tylko do odczytu (`decisions.md`, zakres offline) → dopisywanie lotów działa tylko online (bez nowej decyzji offline).
- `ticket-pick.ts:32-46`: wybór pliku przyjmuje tylko `application/pdf`; zdjęcie tylko z galerii (`:49-90`), skalowane do JPEG 2000 px / 0.8. `TicketMimeTypeSchema = ['application/pdf', 'image/jpeg']` (`src/schemas/ticket.ts:13`); `sniff.ts` zna `%PDF-` i `FF D8 FF`. `.pkpass` nigdzie.
- `app.json:44-59`: `expo-camera` i `expo-image-picker` mają `cameraPermission`; `android/` jest w `.gitignore` (prebuild), w repo nie ma usunięcia CAMERA. Opis z #99 („lokalny manifest usuwa CAMERA”) dotyczył lokalnie wygenerowanego katalogu — trzeba sprawdzić, co generuje prebuild/EAS.
- `extract-ticket/index.ts:38`: `today = new Date().toISOString().slice(0, 10)` (UTC), używane do wnioskowania roku w BCBP i w `validateTicket`. `ExtractTicketRequestSchema` nie ma daty klienta. Skaner na telefonie już używa lokalnej daty.
- `extract-ticket/stage1.ts:112-113`: zwykły obiekt `{ data, width, height, colorSpace }` rzutowany `as unknown as ImageData` dla `readBarcodes` z `zxing-wasm/reader`, bez pisemnego powodu (narusza `rules.md`).

### Decyzje Kacpra (2026-12-16)
- **D1** Import w istniejącej podróży **dopisuje** loty z biletu (po podglądzie i potwierdzeniu). Bez zastępowania i bez ręcznej edycji lotów. Nowa metoda repozytorium.
- **D2** Dodatkowe typy: **PNG i HEIC**, konwertowane na telefonie do JPEG (serwer i `TicketMimeTypeSchema` bez zmian). Zdjęcie biletu można też wybrać z menedżera plików. `.pkpass` — poza zakresem.
- **D3** Aparat: **test konfiguracji** (manifest po prebuild ma CAMERA) **+ sprawdzenie na buildzie EAS preview** (scenariusz z #73).

- **D4 (P4)** Lot poza datami podróży: **zapisujemy**, daty podróży bez zmian (budżet bez zmian), w podglądzie ostrzeżenie przy takim segmencie.
- **D5 (P5)** Duplikat (ten sam numer lotu i ta sama data lokalna wylotu co lot już w podróży; bez numeru: ta sama trasa i godzina wylotu): w podglądzie oznaczony „już w podróży” i **nie zapisywany**.
- **D7 (2026-12-16)** Opcja „PDF” w przełączniku „Rodzaj pliku” arkusza importu zmienia nazwę na „Plik” / "File" (menedżer plików przyjmuje PDF i obrazy; „Zdjęcie” zostaje dla galerii). Realizuje krok 4 (właściciel i18n).
- **D8 (2026-12-16)** W imporcie do istniejącej podróży **nie ma skanu karty pokładowej** (karta nie ma godzin, więc każdy lot byłby „Brak godzin”). Tylko „Wczytaj z pliku”; skan zostaje w kreatorze.
- **D9 (2026-12-16)** Zaakceptowane dodatkowe teksty: błąd zapisu „Nie udało się dodać lotów. Spróbuj ponownie.” / "Couldn't add the flights. Try again."; etykieta a11y akcji „Importuj bilet, dodaj loty do tej podróży” / "Import ticket, add flights to this trip"; pusty stan „Brak lotów” / "No flights yet"; „Brak godzin — nie zostanie dodany” także dla lotu z przylotem nie po wylocie.
- **D10 (2026-12-16, po ui-critic)** Podgląd: gdy nie ma nic do dodania — linia „Nie ma nowych lotów do dodania.” / "No new flights to add." i drugorzędny „Zamknij” zamiast wyszarzonego „Dodaj loty”; licznik na przycisku „Dodaj loty ({{count}})” / "Add flights ({{count}})"; w pustym stanie dla organizatora druga linia „Zaimportuj bilet, aby je dodać.” / "Import a ticket to add them."; lot z nieznanym lotniskiem (brak strefy) — „Nieznane lotnisko — nie zostanie dodany” / "Unknown airport — won't be added".
- **D11 (2026-12-16, po cve-auditor)** Obraz biletu o zbyt dużych wymiarach (> ok. 50 MP) jest odrzucany **przed** dekodowaniem z istniejącym komunikatem „Ten plik jest za duży.” (`file_too_large`); poprawka teraz (krok 4b). CodeRabbit: Kacper instaluje i loguje CLI, potem przegląd przed PR zgodnie z regułą.
- **D6 (P7)** Segment bez godzin: w podglądzie oznaczony jako niepełny i **pomijany** przy zapisie. Gdy nie zostaje nic do zapisania, „Dodaj loty” jest wyłączone.

## Podejście
- **Nity #98 (serwer):** klient wysyła `clientToday` (swoja lokalna data `YYYY-MM-DD`). Serwer używa jej, jeśli różni się od daty UTC o najwyżej 1 dzień; inaczej (lub gdy brak pola — stare buildy) zostaje UTC. Pole opcjonalne → wdrożona funkcja i stare klienty dalej działają. Rzutowanie w `stage1.ts`: lokalny typ strukturalny zgodny z tym, czego `readBarcodes` używa; jeśli typ biblioteki wymaga `ImageData`, zostaje jedno rzutowanie z pisemnym powodem (Deno nie ma `ImageData`).
- **Dopisywanie lotów:** `TripRepository.addSegments(tripId, input)` — online only; czyta maksymalne `position` w kierunku, wstawia nowe segmenty jednym insertem, odświeża kopię podróży w SQLite. Mapowanie `TicketSegment` → `SegmentInput` reużywa `ticketSegment` z `draft.ts` (wydzielone do wspólnego modułu, bez zmiany zachowania kreatora).
- **UI:** `TicketImportSheet` przeniesiony do `src/features/ticket-import/` i używany w kreatorze oraz w nowym przepływie na ekranie głównym: akcja „Importuj bilet” w `FlightLegsSheet` (tylko organizator, wyłączona offline) → arkusz importu → podgląd segmentów (kierunek, trasa, godziny) → „Dodaj loty” → snackbar. Klasyfikacja segmentów podglądu to czysta funkcja `classifyTicketSegments(segments, existing, trip)` → `ready | duplicate | incomplete` + flaga `outsideTripDates` (D4–D6).
- **Typy plików:** `pickTicketPdf` → `pickTicketFile`: `type: ['application/pdf', 'image/*']`; obraz (JPEG/PNG/HEIC) idzie tą samą ścieżką skalowania do JPEG co zdjęcie z galerii.
- **Aparat:** test Jest uruchamia rozwiązanie konfiguracji Expo (`@expo/config` + pluginy, już w zależnościach Expo) i sprawdza, że wynikowy manifest Androida zawiera `android.permission.CAMERA`; jeśli tego nie da się zrobić bez nowej zależności → krok konfiguracyjny `expo prebuild -p android --no-install` w katalogu tymczasowym + grep (bez nowych zależności).
- Odrzucone: zastępowanie lotów (ryzyko utraty danych, D1); dekodowanie PNG/HEIC na serwerze (większa powierzchnia ataku, wolniej); RPC „append” w Postgres (jeden organizator, wyścig mało prawdopodobny — do ponownej oceny, jeśli P5 wymaga atomowości).

## Struktury danych (Zod)
```ts
// src/schemas/ticket.ts — zmiana (pole opcjonalne, wstecznie zgodne)
export const ExtractTicketRequestSchema = z.object({
  mimeType: TicketMimeTypeSchema,
  dataBase64: z.string().min(1).max(Math.ceil(TICKET_MAX_BYTES / 3) * 4),
  clientToday: IsoDateSchema.optional(), // the phone's local date; server accepts it within ±1 day of UTC
});

// src/schemas/flight.ts (lub create-trip-form.ts) — nowe
export const AddFlightsInputSchema = z.object({
  tripId: z.string().uuid(),
  segments: z.array(SegmentInputSchema.extend({ direction: z.enum(['outbound', 'return']) }))
    .min(1).max(MAX_TICKET_SEGMENTS),
});
export type AddFlightsInput = z.infer<typeof AddFlightsInputSchema>;
```
Bez migracji (RLS i kolumny już są) → bez regeneracji typów.

## Testy (najpierw, czerwone z właściwego powodu)
- K1 (serwer): `clientToday` w granicy ±1 dnia → używana do roku BCBP i walidacji; dalej niż ±1 dzień, zły format lub brak → UTC; schemat odrzuca `clientToday: '2026-13-01'`. Typecheck Deno `stage1.ts` bez rzutowania `as unknown` lub z komentarzem-powodem (grep w weryfikacji).
- K2 (repozytorium): `addSegments` — pozycje kontynuują istniejące w kierunku (0,1 → 2,3); pusty kierunek zaczyna od 0; segment z `arriveAt <= departAt` odrzucony przed siecią; offline → `ServerUnreachableError` (wzorzec `updateDetails`) bez wywołania sieci; zapis kopii SQLite po udanym insercie jest best effort (błąd kopii nie odrzuca — inaczej ponowienie dublowałoby loty); błąd Supabase → odrzucenie, kopia SQLite nietknięta; sukces → `current()` zwraca nowe segmenty. Fake repozytorium w `src/test` z tym samym kontraktem.
- K3 (klient, pliki): `pickTicketFile` — PDF bez zmian; PNG i HEIC → wynik `image/jpeg` po skalowaniu; > 5 MiB → błąd rozmiaru; anulowanie → `null`. `extractTicket` wysyła `clientToday` = lokalna data telefonu (test z ustawioną strefą blisko północy).
- K4 (UI): akcja „Importuj bilet” widoczna tylko dla organizatora; wyłączona offline z wyjaśnieniem; po imporcie podgląd segmentów; „Dodaj loty” woła mutację i zamyka arkusz + snackbar; błąd zapisu → komunikat i ponowienie; `classifyTicketSegments`: duplikat po numerze+dacie i po trasie+godzinie, niepełny, poza datami (tylko flaga), wszystko pominięte → przycisk wyłączony; podgląd pokazuje oznaczenia i ostrzeżenie dat; kreator dalej działa jak przed przeniesieniem arkusza (istniejące testy kreatora zielone bez zmian asercji); parity kluczy i18n pl/en.
- K5 (konfiguracja): wynikowy manifest Androida zawiera `android.permission.CAMERA`; istniejący `app-config.test.ts` zielony.
- Zawsze: `pnpm typecheck`, `pnpm lint`, `pnpm test -- --maxWorkers=2`.

## Pliki
- K1: `src/schemas/ticket.ts` (+ test), `supabase/functions/extract-ticket/{index.ts,handler.ts,stage1.ts}` + `__tests__/*`.
- K2: `src/schemas/flight.ts` (+ test), `src/data/trip-repository.ts`, `src/data/supabase-trip-repository.ts`, `src/data/app-trip-repository.ts` (jeśli deleguje), fake w `src/test/`, testy w `src/data/__tests__/`.
- K3: `src/features/trip-create/ticket-pick.ts` (→ `src/features/ticket-import/ticket-pick.ts`), `src/data/ticket-import.ts`, testy.
- K4: `src/features/ticket-import/{TicketImportSheet.tsx,segments.ts}` (przeniesione/wydzielone), `src/app/trips/new/index.tsx` (tylko import ścieżki), `src/features/trip-create/draft.ts` (użycie wspólnego mapowania), `src/features/home/{FlightLegsSheet.tsx,CurrentTrip.tsx}`, nowy hook `src/hooks/useAddFlights.ts`, `src/i18n/locales/{pl,en}.json`, testy.
- K5: `src/__tests__/app-config.test.ts` (lub skrypt w kroku konfiguracyjnym).
- Zamknięcie: `docs/architecture/flows/features/ticket-import.md`, `docs/architecture/frontend.md` (nowa akcja), `docs/architecture/known-limitations.md` (aktualizacja l.24, `.pkpass` jako niewspierany), `docs/architecture/decisions.md` (D1–D3).

## Skille
- `test-driven-development` — kroki 1–5 — każdy krok red → green.
- `supabase` — krok 1 i 2 — Edge Function i zapis do `flight_segments` z RLS.
- `ui-design-critic` — krok 4 — nowy podgląd i akcja w arkuszu lotów (oraz ui-critic po kroku).
- `code-review` — zamknięcie — CodeRabbit w końcowym przebiegu verifiera.

## Kroki
### Fala 1 (równolegle — brak wspólnych plików)
- [x] 1. [backend] (#98) `clientToday` w schemacie + użycie w `extract-ticket` z granicą ±1 dzień; rzutowanie w `stage1.ts` — skill: test-driven-development, supabase — najpierw testy K1 — weryfikacja: verifier; deploy funkcji — Kacper.
- [x] 2. [backend] (#99) `AddFlightsInputSchema` + `TripRepository.addSegments` (Supabase + fake), online only, odświeżenie kopii SQLite — skill: test-driven-development, supabase — najpierw testy K2 — weryfikacja: verifier.
- [x] 5. [frontend] (#99) Test konfiguracji: CAMERA w manifeście po prebuild — skill: test-driven-development — najpierw test K5 (jeśli zielony od razu, bo konfiguracja jest poprawna: zapisujemy to jako potwierdzenie, a punkt z #99 zamyka test na urządzeniu) — weryfikacja: verifier.
### Fala 2
- [x] 3. [frontend] (#99, po 1) `pickTicketFile` (PDF + obrazy → JPEG) i wysyłanie `clientToday`; przeniesienie `ticket-pick.ts` do `src/features/ticket-import/` — skill: test-driven-development — najpierw testy K3 — weryfikacja: verifier.
### Fala 3
- [x] 4. [frontend] (#99, po 2 i 3) Przeniesienie `TicketImportSheet`, wspólne mapowanie segmentów, akcja „Importuj bilet” w `FlightLegsSheet`, podgląd, `useAddFlights`, stany ładowania / błędu / offline, i18n pl+en — skill: test-driven-development, ui-design-critic — najpierw testy K4 — weryfikacja: verifier + ui-critic.
### Fala 4 (po cve-auditor)
- [x] 4b. [frontend] (D11) Limit wymiarów obrazu przed `shrinkToJpeg` — skill: test-driven-development — najpierw testy: obraz > limitu → `file_too_large` bez wywołania dekodera; obraz w limicie → jak dotąd; nieczytelne wymiary → zachowanie jak dotąd (dekoder decyduje) lub `unsupported_file` — weryfikacja: verifier.
- [x] 4c. [frontend] (Kacper, 2026-12-16: „popraw te dwie drobne uwagi ui-critica”) `TicketPreviewSheet`: wiersz błędu `alignItems: 'flex-start'` (ikona nie pływa przy zawijaniu); `fontVariant: ['tabular-nums']` w linii daty lotu (jak `FlightLegsSheet`) — skill: test-driven-development — weryfikacja: verifier.
### Fala 5 (uwagi CodeRabbit, Kacper 2026-12-16: „Napraw teraz”, „Tak, dopisz”)
- [x] 4d. [frontend] Zgubiona odpowiedź przy zapisie: po błędzie `useAddFlights` odświeża `TRIPS_KEY` (i czeka na odświeżenie), więc podgląd przelicza duplikaty na świeżych lotach z serwera; loty już zapisane dostają „Już w podróży” i ponowienie ich nie dopisuje; gdy nie zostało nic do dodania, nie pokazujemy komunikatu błędu (loty jednak się zapisały), tylko „Nie ma nowych lotów do dodania.” + Zamknij — skill: test-driven-development — weryfikacja: verifier.
- [x] 4e. [frontend] Etykieta dostępności wiersza lotu w `TicketPreviewSheet` zawiera datę lotu (jak na ekranie) — skill: test-driven-development — weryfikacja: verifier.
### Fala 6 (cve-auditor 2026-12-16, Kacper: „Napraw teraz”)
- [x] 4f. [backend] Bomba dekompresyjna JPEG w `extract-ticket`: serwer nie sprawdza wymiarów, więc mały JPEG deklarujący ~20000×20000 px jest dekodowany w `stage1.ts:87` (`readBarcodes`) przed limitem i ubija workera. Poprawka:
  - czysty `parseImageSize` przenieść z `src/features/ticket-import/image-size.ts` do `src/lib/ticket-parse/image-size.ts`; klient (`readImageSize`) importuje go stamtąd, bez zmiany zachowania;
  - `sniffTicketFile` dla JPEG czyta wymiary z całego pliku: powyżej limitu → `file_too_large` (413, istniejąca ścieżka `handler.ts:113`), brak czytelnego SOF → `unsupported_file` (415, odrzucamy w razie wątpliwości);
  - limit serwera = to, co faktycznie wysyła aplikacja: `TICKET_PHOTO_MAX_SIDE` (2000) przenieść do `src/schemas/ticket.ts`, limit 2000×2000 = 4 MP (nie 50 MP — 50 MP to ~200 MB RGBA, za dużo dla Edge); klient bez zmian;
  - (low, z audytu) `index.ts`: brak nagłówka `Authorization: Bearer …` → 401 przed `readJsonBody`.
  - Testy najpierw: JPEG 20000×20000 (mały, sam nagłówek) → 413 i `readBarcodes` niewywołane; JPEG 2000×2000 → jak dotąd; JPEG bez SOF → 415; PNG/PDF bez zmian; brak nagłówka auth → 401 bez czytania body; istniejące testy `image-size` dalej zielone po przeniesieniu.
  - skill: test-driven-development, supabase — weryfikacja: verifier → ponowny cve-auditor (tylko ta luka). Deploy razem z resztą po merge'u (krok 6 / handoff).
### Zamknięcie
- [ ] 6. [orchestrator] Docs architektury (pliki wyżej) → cve-auditor (zmiany w Edge Function i nowa ścieżka zapisu) → build EAS preview (Kacper) → tester: scenariusze #73 (PDF, zdjęcie, prompt injection, skan na telefonie + prośba o aparat) oraz import PNG/HEIC i dopisanie lotów do istniejącej podróży → verifier końcowy (cała gałąź + CodeRabbit) → PR.

### Proponowane teksty (do akceptacji, pl / en)
- Akcja: „Importuj bilet” / "Import ticket"
- Podgląd, tytuł: „Loty z biletu” / "Flights from the ticket"
- Przycisk: „Dodaj loty” / "Add flights"
- Snackbar: „Dodano loty: {{count}}” / "Flights added: {{count}}"
- Offline: „Połącz się z internetem, aby dodać loty.” / "Connect to the internet to add flights."
- Niepełny segment: „Brak godzin — nie zostanie dodany” / "No times — won't be added"
- Duplikat: „Już w podróży” / "Already in this trip"
- Etykieta wyboru pliku (D7): „Plik” / "File" (zamiast „PDF”)
- Poza datami: „Poza datami podróży” / "Outside the trip dates"

## Weryfikacja
Po każdym kroku: verifier (plan, CLAUDE.md, `testing.md`), pełny zestaw + `pnpm typecheck` + `pnpm lint`. Po kroku 4: ui-critic. Przed testem na urządzeniu: cve-auditor. Na końcu: verifier całej gałęzi + CodeRabbit.

## Dziennik postępu
- 2026-12-16: sesja zrestartowała się w trakcie fali 1; wykonawcy wznowieni od swoich częściowych zmian. Równoległe pełne przebiegi Jest w jednym worktree wyczerpały pamięć (timeouty 15 s) → odtąd pełny zestaw uruchamia tylko orchestrator, raz na falę.
- Krok 1: testy napisane (red ✓: schemat bez `clientToday`, `effectiveToday` nie istnieje, rok BCBP z daty UTC, zła data → 200) · `clientToday` opcjonalne w `ExtractTicketRequestSchema`; czysta `effectiveToday(utcToday, clientToday)` w `handler.ts` (±1 dzień kalendarzowy), port `today` dalej UTC, `index.ts` bez zmian; limit dzienny dalej liczony w UTC · `stage1.ts`: `readBarcodes` typowane klasą DOM `ImageData` → zostaje jedno rzutowanie z pisemnym powodem · green ✓ (76/76 testów ticket + extract-ticket; pełny zestaw 287/288 — jedyny czerwony `TripsDrawer` to niestabilny test sprzed zmian, osobno 3× zielony) · verifier PASS (Deno niedostępne lokalnie; `handler.ts`/`stage1.ts` objęte `tsc`, wykluczone są tylko `index.ts`) · skill: test-driven-development, supabase.
- Krok 2: testy napisane (red ✓: schemat niezdefiniowany, `addSegments is not a function`) · `AddFlightSegmentInputSchema` (`.and`, bo Zod 4 nie pozwala `.extend` na schemacie z refine) + `AddFlightsInputSchema` w `create-trip-form.ts`; `TripRepository.addSegments`, wspólny `toSegment` (bez duplikacji konwersji czasu), `appendSegments` / `sortSegments`; Supabase: walidacja → sesja (offline = `ServerUnreachableError`) → odczyt pozycji → jeden insert → dopisanie do kopii SQLite; fake'i repozytorium w `TripsDrawer.test.tsx` i `useTrips.test.tsx` dostały jedną linię `addSegments` (wymóg typu interfejsu, bez zmian asercji) · green ✓ · verifier PASS (457 testów w plikach kroku, typecheck, lint) · po uwagach: `toSegmentRow` i `sortSegments` tylko w `trip-rows.ts` (bez duplikacji); zapis kopii SQLite po insercie best effort (test: błąd kopii → nadal sukces, jeden insert); test repozytorium: przylot przed wylotem odrzucony przed siecią (zielony od razu — reguła już w schemacie) · skill: test-driven-development, supabase. Daty, cel podróży i budżet nie zmieniają się po dopisaniu (zgodnie z D4).
- Krok 5: test (`expo config --type introspect`, ~1,5 s, bez nowych zależności) sprawdza CAMERA w `android.permissions` i brak w `blockedPermissions` · zielony od razu, bo konfiguracja jest poprawna (CAMERA dodaje plugin `expo-camera`); dowód czerwieni: tymczasowe `blockedPermissions: [CAMERA]` w `app.json` → test czerwony, `app.json` przywrócony · wniosek: „manifest usuwa CAMERA” z #99 dotyczył nieaktualnego lokalnego `android/` (gitignored) · verifier PASS; po uwadze verifiera CLI uruchamiane przenośnie (`process.execPath` + `require.resolve('expo/bin/cli')`, działa też na Windowsie), 18/18 · skill: test-driven-development.

- Krok 3: testy (red ✓: `pickTicketFile` nie istnieje, obrazy, nieobsługiwane typy, błąd dekodera, `clientToday`) · `ticket-pick.ts` przeniesiony do `src/features/ticket-import/`, `pickTicketPdf` → `pickTicketFile` (`['application/pdf','image/*']`; JPEG/PNG/HEIC/HEIF przez wspólne `shrinkToJpeg`, to samo co zdjęcie z galerii; inne typy i błąd dekodera → `unsupported_file`); `extractTicket` wysyła `clientToday: deviceToday(now())` (istniejący helper z `src/lib/trip-sections.ts`) · verifier FAIL: test daty nie odróżniał lokalnej od UTC w strefach UTC− → poprawka: podstawiona data z lokalnymi getterami i innym `toISOString`, przypadki przed i za UTC; dowód czerwieni (implementacja UTC → oba padają: 2026-11-30 / 2026-12-02), przywrócone · ponowny verifier PASS · 98/98 w plikach kroku, typecheck ✓, lint ✓ · incydent: dwa uruchomienia Jest wykonawcy zawisły (0% CPU, 30+ min), zatrzymane przez orchestratora · skill: test-driven-development.
- Krok 4: `TicketImportSheet` przeniesiony do `src/features/ticket-import/` (`onScan` opcjonalne — D8: w istniejącej podróży bez skanu, kreator bez zmian); `segments.ts` (`ticketLegFields`, `classifyTicketSegments` z `reason: unknownAirport | missingTimes`, `buildAddFlightsInput`); `useAddFlights` (unieważnia eksportowany `TRIPS_KEY`, bez retry); `TicketPreviewSheet`, `TicketImportFlow`; `FlightLegsSheet` (akcja tylko dla organizatora, pusty stan z podpowiedzią, offline); `CurrentTrip.tsx` tylko podpięcie (+24/−2) i snackbar nad paskiem; D7 „Plik”; teksty D9, D10 · przyczyna źródłowa: ekran główny ładował `@/data/supabase` przez `useExtractTicket` → 9 zestawów tras nie startowało bez `.env` → nowy wrapper `src/data/app-ticket-import.ts` mockowany w `jest.setup.ts` (usuwa wpis z `known-limitations.md:22`) · verifier PASS (mutacje) · ui-critic FAIL (1 poważna: martwy przycisk, gdy nie ma nic do dodania; 4 drobne) → poprawki D10 → ponowny ui-critic PASS, ponowny verifier PASS (5/5 mutacji wykrytych, m.in. data lokalna przy duplikacie po numerze, osobna etykieta nieznanego lotniska) · pełny zestaw 293/293, 6186 testów, typecheck ✓, lint ✓ · odstępstwo TDD: część testów podglądu/przepływu zielona od razu (pisane przed komponentem) — ich sens potwierdzony mutacjami · skill: test-driven-development, ui-design-critic.
- Krok 6 (w toku): docs zaktualizowane — `flows/features/ticket-import.md` (dwa wejścia, typy plików, `clientToday`, sekcja Existing trip), `backend.md` (`clientToday`/`effectiveToday`, `addSegments`), `shared.md` (`clientToday`, `AddFlightsInputSchema`), `frontend.md` (akcja w arkuszu Lotów, hooki), `known-limitations.md` (usunięty wpis o `@/data/supabase`, `.pkpass`/HEIC, ograniczenia istniejącej podróży, CAMERA, niestabilne testy i zawieszenia Jest), `decisions.md` (wpis 2026-12-16).
- Krok 6: cve-auditor (opus, low) — CLEAN; 1 uwaga low (EXISTS): obraz o ogromnych wymiarach ≤ 5 MiB (np. PNG 20000×20000) dekodowany w całości przez `shrinkToJpeg` (`ticket-pick.ts:52`) może zabrać pamięć i zamknąć aplikację — tylko plik wybrany przez organizatora, bez wpływu na serwer i innych; `clientToday`, `addSegments`/RLS, sniff, prompt injection, `app-ticket-import` — NOT AFFECTED. Verifier końcowy (sonnet, medium) — PASS: 293/293 zestawy, 6186 testów, typecheck ✓, lint ✓, docs zgodne z kodem; **CodeRabbit zablokowany: CLI nie jest zainstalowane** (`command -v coderabbit` pusto) → decyzja Kacpra.
- Krok 4b: `image-size.ts` (`parseImageSize` czysty: PNG IHDR, JPEG SOF z pominięciem DHT/JPG/DAC, HEIC największe `ispe`; `readImageSize` czyta 256 KiB przez `File.open().readBytes`, zamyka uchwyt w `finally`, błąd → null); `shrinkToJpeg(uri, size)` rzuca `file_too_large` przed `ImageManipulator.manipulate` przy > `TICKET_MAX_IMAGE_PIXELS` (50 MP, `src/schemas/ticket.ts`); galeria bierze wymiary z assetu (> 0), inaczej z nagłówka · testy red ✓ (moduł nie istnieje; `unsupported_file` zamiast `file_too_large`) → green · pełny zestaw 294/294, 6205 testów, typecheck ✓, lint ✓ · verifier PASS (fuzz 200 000 wejść: 0 wyjątków, bez zapętleń; budżet odczytu faktycznie 256 KiB) · świadoma luka (D11): rozmiar poza pierwszymi 256 KiB → dekoder jak dotąd, wpis w `known-limitations.md` · skill: test-driven-development.
- Krok 4c: `TicketPreviewSheet.tsx` wiersz błędu `alignItems: 'flex-start'`, styl linii daty `fontVariant: ['tabular-nums']` (jak `FlightLegsSheet`) · 2 testy stylu red ✓ → green · pełny zestaw 294/294, 6207 testów, typecheck ✓, lint ✓ · verifier PASS · skill: test-driven-development.
- Zawieszenia Jest: proces nie kończył się sam po testach (otwarte uchwyty) → uruchomienia z `--forceExit`; do zbadania osobno.
- Krok 4d (CodeRabbit, uwaga o zgubionej odpowiedzi): `useAddFlights` `onError` czeka na odświeżenie `TRIPS_KEY` przed stanem błędu (sprawdzone w źródle `@tanstack/query-core` 5.104.1); `TicketPreviewSheet` pokazuje wiersz błędu tylko gdy jest co dodać · test „invalidates nothing” zastąpiony „refreshes the trips queries” (zmiana zachowania zatwierdzona) · 4 nowe testy red ✓ → green · verifier PASS (mutacje: brak `onError` → 4 testy padają, brak `&& input` → 1) · docs: ticket-import.md, known-limitations.md (odświeżenie też zawodzi → możliwy duplikat po powrocie sieci) · skill: test-driven-development.
- Krok 4e (CodeRabbit, a11y): etykieta wiersza lotu w `TicketPreviewSheet` = numer, data (ta sama wartość `dayLabel` co na ekranie), trasa/godziny, znaczek · 1 test red ✓ (dwa EK372 w różne dni miały tę samą etykietę) → green · pełny zestaw 294/294, 6211 testów, typecheck ✓, lint ✓ · verifier PASS (mutacja: bez daty → test pada) · skill: test-driven-development.
- Deploy `extract-ticket` (Kacper, 2026-12-16): na tym Macu nie ma Dockera, a `static_files` (wasm) wymaga budowania w Dockerze, bo bez niego CLI przełącza się na API i pomija wasm. Decyzja: deploy z drugiego komputera po merge'u PR. Zmiana jest zgodna wstecz, więc test na telefonie nie czeka na deploy. Bez deployu nie da się sprawdzić tylko daty `clientToday` w strefach dalekich od UTC. Na produkcji działa wersja 8, migracja `ticket_quota` jest zastosowana. Poprawiony nieaktualny wpis „not deployed yet” w `backend.md`.
- 2026-12-16 (nowa sesja, handoff `prompt.md`): pełny zestaw 294/294, 6211 testów, typecheck ✓, lint ✓ · verifier końcowy z CodeRabbit (CLI v0.9.9, cała gałąź vs `origin/main`) — PASS: 4d/4e bez nowych błędów; 2 uwagi minor do decyzji Kacpra: (a) ponowienie po zgubionej odpowiedzi, gdy odświeżenie też zawiodło (już w `known-limitations.md`), (b) `segments.ts:65` „Poza datami podróży” nie łapie lotów przez linię zmiany daty (porównać oba końce z obiema granicami) · cve-auditor: **EXISTS medium** — bomba dekompresyjna JPEG w `extract-ticket` (brak limitu pikseli na serwerze) + low (body czytane przed auth) → Kacper: „Napraw teraz” → krok 4f.
- Krok 4f: `parseImageSize` przeniesiony do `src/lib/ticket-parse/image-size.ts` (test przeniesiony `git mv`); `TICKET_PHOTO_MAX_SIDE` i `TICKET_SERVER_MAX_IMAGE_PIXELS` (2000²) w `src/schemas/ticket.ts`; `sniffTicketFile` dla JPEG: > limitu → `file_too_large` (413), brak SOF lub wymiar 0 → `unsupported_file` (415), przed dekodowaniem i limitem; `bearerToken` w `handler.ts`, `index.ts` → 401 bez nagłówka `Bearer` przed `readJsonBody` (tylko kształt; podpis sprawdza bramka `verify_jwt` i handler) · testy red ✓ (stała nie istnieje, JPEG 20000×20000 / bez SOF / 0×100 przyjmowane, `bearerToken` niewyeksportowany) → green; granica 2001×2000 zielona od razu (strażnik limitu); 2 sztuczne fixture'y JPEG bez SOF zastąpione nagłówkiem 2000×2000 / 2000×1500 · verifier PASS (zakres, mutacje, brak regresji klienta: `fitWithin` ≤ 2000², parser liniowy) · ponowny cve-auditor: brak obejścia limitu (wiele SOF, ukryty SOF, warianty SOF, podmieniony `mimeType`, pętle parsera) — zależy od założenia, że zxing-wasm dekoduje przez stb_image (niesprawdzone) · docs: `backend.md`, `known-limitations.md` · pełny zestaw 294/294, 6219 testów, typecheck ✓, lint ✓ · wymaga redeployu `extract-ticket` (Docker) · skill: test-driven-development, supabase.

## Ryzyka i otwarte pytania
- Niestabilny test (sprzed zmian): `TripsDrawer.test.tsx` „lists upcoming trips…” pada przy pełnym zestawie pod obciążeniem (nagłówek przed listą), osobno 3× zielony → `known-limitations.md` w kroku 6.
- Do sprawdzenia poza tym zadaniem: `src/lib/__tests__/date-time.test.ts:12-20` przełącza `process.env.TZ` w trakcie Jest, co może nie działać — test może nie sprawdzać innych stref (uwaga wykonawcy kroku 3).
- P4, P5, P7 — rozstrzygnięte 2026-12-16 (D4–D6).
- **P6 (rozstrzygnięte przez kod)** Karta Loty (`CurrentTrip.tsx:211`, `FlightsCard`) renderuje się zawsze, także bez lotów, i otwiera `FlightLegsSheet`. Akcja „Importuj bilet” jest więc w arkuszu; pusty arkusz dostaje stan pusty („Brak lotów” + ta sama akcja). Test K4 obejmuje stan pusty.
- Ryzyko: dekodowanie HEIC przez `expo-image-manipulator` na starszych Androidach — sprawdza tester; awaria = czytelny błąd „nieobsługiwany plik”, nie crash.
- Ryzyko: `CurrentTrip.tsx` ma 789 linii (#82) — krok 4 dodaje tylko podłączenie akcji; logika w nowym module `src/features/ticket-import/`.
- Deploy `extract-ticket` (krok 1) — Kacper; pole opcjonalne, więc kolejność deployu i wydania aplikacji jest dowolna.
