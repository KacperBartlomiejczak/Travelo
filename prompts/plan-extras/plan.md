# Plan: rozszerzenia planu podróży (linki, przesiadki, własne miejsca)

Status: częściowo zrobione (bez własnych miejsc, D6). Zaakceptowany przez Kacpra 2026-12-17.

## Decyzje

- **D1 (2026-12-17):** blok przesiadki od **8 h** (`LAYOVER_MIN_HOURS = 8`), okno zwiedzania = przesiadka − 3 h.
- **D2 (2026-12-17):** `websiteUri` w `place-details` mimo droższego SKU (Enterprise).
- **D3 (2026-12-17):** własne miejsca tylko jako **miejscowości** (`locality`, zapas `administrative_area_level_3`), bez pojedynczych atrakcji.
- **D4 (2026-12-17):** limit **3** własnych miejsc na plan.
- **D5 (2026-12-17):** Google Search grounding (linki do rezerwacji z wyszukiwarki) w osobnym planie później.
- **D6 (2026-12-17):** Kacper zlecił przesiadki i linki na gałęzi `feature/gemini-places-tool` (PR #114), bez czekania na merge. Własne miejsca (D3, D4, krok 3 i ich część kroków 1 i 5) **nie** są częścią tego zlecenia i zostają na później.

- **D7 (2026-12-17):** blok przesiadki zapisuje kierunek (`direction`: `outbound` | `return`, opcjonalny dla starych planów), żeby plan jednodniowy pokazywał go przed albo po dniu (wariant A).
- **D8 (2026-12-17):** po ocenie UI poprawiamy teraz: odstęp bloku przesiadki (major), zawijanie przycisków w karcie AI, uwagę o wizie pod oknem czasu i animację wejścia kart przesiadki. Cyfry stałej szerokości w oknie czasu idą jako notatka do PR. Przycisk „Strona miejsca” zostaje zielony (`primary`), kontrast w trybie ciemnym do sprawdzenia na telefonie.

Pierwotna zależność (zastąpiona przez D6): realizacja startuje **po merge** `feature/gemini-places-tool` (narzędzie `search_places`, decyzje D1–D5 w `prompts/gemini-places-tool/plan.md`). Gałąź robocza zostanie wtedy odświeżona z `origin/main`.

## Zrozumienie i założenia

Kacper chce trzech rzeczy w planie generowanym przez Gemini:

1. **Linki przy miejscach**, np. oficjalna strona albo rezerwacja wejścia (przykład: plac Tiananmen w Pekinie).
2. **Zwiedzanie w czasie przesiadki**, np. Warszawa → Pekin → Dżakarta z długą przesiadką w Pekinie.
3. **Własne miejsca wpisane tekstem** w formularzu planu. Serwer sprawdza je w Google Places: istniejąca miejscowość trafia do planu, a śmieci („przepis na naleśniki”) są pomijane i plan generuje się dalej.

„Gotowe” znaczy: wszystkie trzy działają w `generate-trip-plan` i na ekranie planu, z testami, w pl i en, ze stanami ładowania, pustym, błędu i offline.

Założenia z obecnego kodu:
- Zapisany plan trzyma tylko `placeId` (warunki Google). Szczegóły miejsca (nazwa, adres, link Maps) aplikacja pobiera przez `place-details`. Link do strony miejsca musi iść tą samą drogą i **nie jest zapisywany** w `trip_plans`.
- Dodatkowe miasta w żądaniu to dziś tylko kody IATA (`extraCities`), żeby wolny tekst nie trafiał do promptu (obrona przed prompt injection). Tę obronę zachowujemy.
- Przesiadki są liczone w `src/lib/layovers.ts` (`getLayovers`, `layoverMinutes`) z segmentów lotów i ich stref czasowych.

## Podejście (rekomendacje)

### 1. Linki: tylko z Google Places
- Gemini **nie podaje adresów URL**, bo model potrafi wymyślić wiarygodny, ale nieistniejący link. To ta sama zasada co „model nie wymyśla miejsc”.
- `place-details` dostaje w masce pól `websiteUri`, a `PlaceDetailsSchema` pole `websiteUri: z.url().nullable()`. Karta miejsca w planie pokazuje przycisk „Strona miejsca” obok „Google Maps”, gdy link istnieje.
- Wiadomo z góry, że dla Tiananmen rezerwacja idzie przez mini‑aplikację WeChat, więc Google może nie mieć takiego linku. Wtedy pokazujemy tylko Maps.
- Odrzucona alternatywa: Google Search grounding w Gemini 3 (linki z wyników wyszukiwania). Jest w preview, droższe i trudniejsze do walidacji. Może wejść w osobnym planie.

### 2. Przesiadki: osobny blok w planie
- Serwer wylicza przesiadki z `flight_segments` (ta sama logika co `getLayovers`, przeniesiona do kodu współdzielonego z Deno, jeśli trzeba).
- Przesiadka kwalifikuje się, gdy trwa **co najmniej `LAYOVER_MIN_HOURS` (rekomendacja: 8 h)**. Czas na zwiedzanie = przesiadka − 3 h zapasu (dojazd, odprawa, kontrola).
- Dla każdej kwalifikującej się przesiadki (maks. 2 na plan) Gemini dostaje okno czasu i `cityId` miasta przesiadki. Narzędzie `search_places` szuka tam miejsc. Blok ma maks. 3 pozycje i bez podziału rano/popołudnie/wieczór, tylko kolejność.
- Na ekranie planu blok przesiadki stoi przed dniem przylotu, z oknem czasu w lokalnym czasie lotniska i stałą uwagą: „Sprawdź wizę i zasady tranzytu”. Aplikacja nie sprawdza wiz.

### 3. Własne miejsca: weryfikuje serwer, nie Gemini
- Formularz planu dostaje pole „Dodaj miejsce” (maks. **3** wpisy, 2–60 znaków każdy), obok wyboru miast po kodzie lotniska.
- Edge Function dla każdego wpisu robi Places Text Search z `includedType` ograniczonym do miejscowości (`locality`, a jako zapas `administrative_area_level_3`), `pageSize: 1`, z `locationBias` na cel podróży.
  - Trafienie → miasto wchodzi do listy miast planu jak `extraCities` (do promptu idzie **nazwa i `placeId` z Google**, nigdy tekst użytkownika).
  - Brak trafienia → wpis jest pomijany, plan generuje się dalej, a odpowiedź zawiera `skippedPlaces` z oryginalnym tekstem. Aplikacja pokazuje: „Pominięto: przepis na naleśniki”.
- Wpisy nie trafiają do Gemini, więc nie ma ryzyka prompt injection. Ograniczenie typu chroni przed dopasowaniem np. naleśnikarni.

## Schematy Zod (szkic)

```ts
// src/schemas/trip-plan.ts
export const MAX_CUSTOM_PLACES = 3;
export const CustomPlaceInputSchema = z.string().trim().min(2).max(60);

export const GenerateTripPlanRequestSchema = z.object({
  // ...bez zmian
  customPlaces: z.array(CustomPlaceInputSchema).max(MAX_CUSTOM_PLACES).refine(isUnique, 'duplicate places').default([]),
});

export const PlaceDetailsSchema = z.object({
  // ...bez zmian
  websiteUri: z.url().nullable(),
});

// Dzień planu: opcjonalny blok przesiadki (stare wiersze bez niego nadal się parsują).
export const LayoverWindowSchema = z.object({
  airportIata: IataCodeSchema,
  start: IsoDateTimeSchema,   // z offsetem, czas lokalny lotniska
  end: IsoDateTimeSchema,
});
// StoredPlanDay: + layover: LayoverWindowSchema.optional(), items .max(6) bez zmian (blok przesiadki: max 3, sprawdzane w handlerze)

export const GenerateTripPlanResponseSchema = z.object({
  // ...bez zmian
  skippedPlaces: z.array(CustomPlaceInputSchema).default([]),
});
```

Bez migracji: `trip_plans.days` to JSONB, a nowe pole `layover` jest opcjonalne. Parytet typów Supabase bez zmian.

### Doprecyzowanie w trakcie realizacji (2026-12-17)

- **Źródło przesiadek:** zapisane `flight_segments` (kolejne odcinki tego samego kierunku `outbound` / `return`), czas z zapisanych chwil (`savedLayoverMinutes`). Para odcinków z różnymi lotniskami (przylot LHR, wylot LGW) nie dostaje bloku.
- **Okno:** start = przylot + 1 h, koniec = wylot − 2 h (razem 3 h zapasu z D1).
- **Zapis:** `layovers` (maks. 2) na dniu planu zamiast pojedynczego `layover`, bo dwie przesiadki tego samego kierunku trafiają na ten sam dzień. Przesiadki `outbound` idą na pierwszy dzień, `return` na ostatni. Element: `airportIata`, `start`, `end`, `items` (1–3: `placeId`, `reason`, `forPeople`, bez `slot`).
- **Wyjście Gemini:** `layovers: [{ layoverId: 'L1', items }]` obok `days`. `L1`/`L2` to też `cityId` dla narzędzia `search_places`, więc nie zderzają się z miastami planu.
- **Promień:** 40 km od lotniska przesiadki. Współrzędne to lotnisko, a np. Zakazane Miasto jest ok. 25 km od PEK. Pula startowa: jedno Nearby Search na przesiadkę (Pro, w limicie 33 wywołań); błąd tego wyszukiwania nie psuje planu.
- **Linki:** `websiteUri` to oficjalna strona miejsca z Google, nie zawsze strona rezerwacji (D5). Tylko `http(s)`, zły URL → `null`, brak pola (starsza wersja funkcji) → `null`. Odpowiedź generatora nie ma linków (pula jest na SKU Pro), więc aplikacja po wygenerowaniu planu odświeża w tle `place-details`.

## Testy najpierw

- Schematy: `customPlaces` (pusty, 3, 4 → błąd, duplikaty, białe znaki), `websiteUri` null i zły URL, stary wiersz planu bez `layover` się parsuje.
- Własne miejsca (handler): trafienie → miasto w liście miast i `placeId` w prompcie; brak → `skippedPlaces`, plan dalej; Places 5xx → wpis pominięty, bez błędu planu; tekst użytkownika nigdy nie pojawia się w danych dla Gemini; limit wywołań Places liczy się do budżetu planu.
- Przesiadki: 7 h 59 min → brak bloku, 8 h → blok; przesiadka przez północ i zmianę czasu; okno = przesiadka − 3 h; maks. 2 przesiadki; `placeId` w bloku musi pochodzić z puli lub z narzędzia.
- `place-details`: maska z `websiteUri`, brak pola → `null`.
- UI: przycisk „Strona miejsca” tylko z linkiem; blok przesiadki z oknem w czasie lokalnym lotniska i uwagą o wizie; komunikat o pominiętych wpisach; pole „Dodaj miejsce” z limitem 3, wyłączone offline; pl i en.

## Pliki

- `src/schemas/trip-plan.ts`
- `supabase/functions/generate-trip-plan/handler.ts`, `ports.ts` i testy
- `supabase/functions/place-details/` (maska pól) i testy
- `src/lib/place-types.ts` (maska `websiteUri`), `src/lib/layovers.ts` (jeśli logika idzie do kodu współdzielonego), `src/lib/plan-prompt.ts` (opis bloku przesiadki)
- `src/features/plan/PlanWizard.tsx`, `PlanResult.tsx` i testy; `src/hooks/useGenerateTripPlan.ts`, jeśli trzeba
- `src/i18n/` (pl, en)
- Dokumentacja: `docs/architecture/flows/ai-day-plan.md`, `backend.md`, `decisions.md`, `README.md`

## Skille

`supabase` (Edge Functions), `test-driven-development`, `ui-design-critic` (kroki UI), `security-and-hardening` (krok końcowy: wolny tekst na wejściu).

## Kroki

Każdy krok: agent `backend` (Opus 5.5 low) albo `frontend` (Sonnet 5.5 medium), test najpierw → pełny zestaw, typecheck i lint zielone → commit → push. Verifier raz, na końcu planu (Kacper, 2026-12-17).

- [ ] 1. Schematy Zod (backend).
- [x] 2. `websiteUri` w `place-details` (backend). Równolegle z 3, inne pliki.
- [ ] 3. Własne miejsca w `generate-trip-plan`: weryfikacja w Places, `skippedPlaces` (backend).
- [x] 4. Przesiadki w `generate-trip-plan`: wyliczenie okien, blok w prompcie i walidacja (backend, po 3, ten sam handler).
- [ ] 5. UI: pole „Dodaj miejsce”, komunikat o pominiętych, przycisk „Strona miejsca”, blok przesiadki (frontend), potem ui-critic.
- [x] 6. Dokumentacja (manager).
- [x] 7. Verifier końca planu z CodeRabbit, cve-auditor, PR. Wdrożenie Edge Functions i test na telefonie robi Kacper.

## Weryfikacja

Pełny zestaw Jest (`--maxWorkers=2`), `pnpm typecheck`, `pnpm lint`, verifier na końcu planu. Na telefonie: podróż WAW → PEK → CGK z przesiadką ≥ 8 h, wpis „przepis na naleśniki” i jedno prawdziwe miasto, miejsce z oficjalną stroną i bez niej.

## Ryzyka

- **Czas.** Weryfikacja własnych miejsc (do 3 wywołań Places, równolegle) i bloki przesiadek wydłużają generowanie. Wszystko musi się zmieścić w 120 s aplikacji razem z pętlą narzędzia. Własne miejsca sprawdzamy równolegle z wyszukiwaniem miast, z tym samym limitem 10 s.
- **Koszt.** `websiteUri` podnosi `place-details` do droższego SKU (Enterprise). Do potwierdzenia przez Kacpra.
- **Wizy.** Aplikacja nie wie nic o tranzycie bezwizowym. Pokazujemy tylko ogólną uwagę.
- **Wyniki z Google.** Text Search z ograniczeniem do miejscowości może pominąć np. wyspę albo park narodowy wpisany jako „miejsce”. Na start akceptujemy, decyzja do potwierdzenia.

## Otwarte pytania

Brak. Odpowiedzi zapisane jako D1–D5.

## Dziennik postępu

- 2026-12-17: plan zaakceptowany. Realizacja startuje po merge `feature/gemini-places-tool` (zmienione przez D6).
- Krok 2 (z częścią kroku 1 dla `websiteUri`): testy napisane (red ✓: 19) · `WebsiteUriSchema` (tylko http/https) w `src/schemas/place.ts`, `PlaceDetailsSchema.websiteUri` (null domyślnie), maska i mapowanie w `place-details`, `generate-trip-plan` i `replan-day` zwracają `null` · green ✓ (295 zestawów, 6302 testy), typecheck ✓, lint ✓ · do kroku 5: odświeżenie `place-details` w tle także po zmianie dnia (`useReplanDay`).
- Krok 4 (z resztą kroku 1 dla przesiadek): testy napisane (red ✓: 25 i brak modułu) · nowy `src/lib/plan-layovers.ts` (wykrywanie, okno), schematy `layovers`, blok w prompcie (tylko gdy jest przesiadka), osobna pula 40 km i `L1`/`L2` w `search_places`, walidacja, szczegóły miejsc w odpowiedzi · green ✓ (296 zestawów, 6344 testy), typecheck ✓, lint ✓ · decyzje: przy tym samym miejscu wygrywa dzień podróży; wadliwe pozycje przesiadki są odrzucane pojedynczo; przy 3 przesiadkach liczą się dwie pierwsze · Deno nie jest zainstalowane lokalnie, więc funkcji nie uruchomiono w Deno.
- Krok 5 (bez własnych miejsc): testy napisane (red ✓) · `AISuggestionCard` z przyciskiem strony, nowy `PlanLayoverBlock`, `planPlaceIds` z przesiadkami, odświeżenie szczegółów w tle po wygenerowaniu, `TripPlanSide` woli istniejące dane niż błąd odświeżenia, i18n pl/en · green ✓ (297 zestawów, 6368 testów; jedyny błąd to znany niestabilny `TripsDrawer`, powtórzony osobno przeszedł), typecheck ✓, lint ✓ · otwarte: kierunek przesiadki w planie jednodniowym (dziś wg daty okna), pytanie do Kacpra.
- Krok 6: dokumentacja (`backend.md`, `shared.md`, `decisions.md`, `ai-day-plan.md`, `ai-trip-plan.md`, README).
- Krok 5b (D7, D8): `direction` w zapisanym bloku przesiadki (backend, red ✓ → green ✓) · ekran: kierunek z danych, odstęp 24 dp, zawijanie przycisków, uwaga o wizie pod oknem, wspólny `PlanResultItem` z animacją dla kart przesiadki · green ✓ (297 zestawów, 6380 testów; jedyny błąd to znany niestabilny `TripsDrawer`, osobno 28/28), typecheck ✓, lint ✓.
- Krok 4b: `replan-day` nie wybiera miejsc użytych już w bloku przesiadki (uwaga agenta z kroku 4).
- 2026-12-18: verifier końca planu (Sonnet 5.5, zakres: linki i przesiadki, D6) PASS, 6380 testów (znany niestabilny `TripsDrawer`, osobno 28/28), typecheck ✓, lint ✓; CodeRabbit: 21 uwag w gałęzi, brak krytycznych. Własne miejsca (krok 3 i ich części kroków 1 i 5) nadal do zrobienia.
