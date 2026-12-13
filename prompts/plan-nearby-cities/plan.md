# Zadanie: poprawka miast w pobliżu i pustych dni w planie AI (plan-nearby-cities)
Status: w trakcie (zaakceptowany przez Kacpra 2026-11-17, P1–P12 według rekomendacji: wszystkie (a); P10 zmienione 2026-11-18 na (b) — fixture napisany ręcznie)

## Zrozumienie i założenia
- **Zgłoszenie (Kacper, 2026-11-17).** Plan na 3 tygodnie do Dżakarty, zakres „w pobliżu, 200 km”:
  1. wiele dni pokazuje „Brak miejsc na ten dzień.”;
  2. w planie jest tylko Dżakarta, chociaż Bandung i Karawang leżą w promieniu 200 km.
- **Przyczyny (sprawdzone w kodzie):**
  - **Przyczyna 1.** `planCandidateCities` (`src/lib/plan-cities.ts:50-55`) w zakresie `nearby` dodaje tylko lotniska z `large: true` w promieniu, bez powtórek miasta i najwyżej `MAX_PLAN_CITIES = 3`.
    - W `src/data/airports.json` BDO (Bandung) ma `large:false`.
    - Karawang nie ma lotniska.
    - CGK i HLP to oba „Jakarta”, więc dedup przez `cityKey` zostawia jedną.
    - Wynik: zostaje tylko Dżakarta.
  - **Przyczyna 2.** Jest jedno Nearby Search na miasto (`buildNearbySearchBody`, `maxResultCount: 20`, promień 20 km).
    - Prompt zabrania powtarzać miejsca, a `validateGeneratedPlan` odrzuca powtórki (`seen`).
    - Przy 3–5 miejscach na dzień 20 kandydatów wystarcza na ok. 4–6 dni. Reszta dni zostaje pusta: `PlanResult` pokazuje wtedy `plan.result.emptyDay`.
- **D1 (Kacper, 2026-11-17).** Miasta w pobliżu pochodzą z **Google Places**: prawdziwe miasta w wybranym promieniu, niezależnie od listy lotnisk. Kacper akceptuje, że identyfikator miasta w planie przestaje być tylko kodem IATA (zmiana schematu).
- **D2 (Kacper, 2026-11-17).** Przy długich podróżach pobieramy **więcej miejsc i więcej miast**:
  - więcej wyszukiwań, im dłuższa podróż (osobne wyszukiwania np. dla jedzenia / muzeów / natury / życia nocnego);
  - więcej niż 3 miasta;
  - dzień, dla którego mimo to nie ma miejsc, pokazuje się jako wyraźny „dzień wolny”, a nie goły komunikat o braku.
- **„Zrobione” znaczy:**
  - przy zakresie `nearby` serwer znajduje miasta przez Google Places (bez filtra `large`);
  - liczba miast i wyszukiwań rośnie z liczbą dni, ale stoi za twardym limitem wywołań Places na plan;
  - zapisane plany z `cityIata` nadal się wczytują;
  - dzień bez miejsc pokazuje „dzień wolny” (PL/EN);
  - Gemini dalej wybiera tylko z kandydatów i tylko z listy miast;
  - cały suite, `pnpm typecheck` i `pnpm lint` są zielone.
- **Założenia (do potwierdzenia razem z planem):**
  - **Bez migracji.** `trip_plans.days` to `jsonb` bez checka na kształt (`20261113120000_trip_plans.sql`), więc nie ma zmiany kolumn, regeneracji typów ani zmiany testu zgodności.
  - **Zgodność wstecz w Zod.** `StoredPlanDaySchema` przyjmuje albo `cityIata` (miasto z listy lotnisk, jak dziś), albo nowe `cityPlaceId` (miasto znalezione w Google). Stare wiersze są poprawne bez przepisywania.
  - **Nazw miast z Google nie zapisujemy** (D14, ToS: trwale tylko `placeId`). Nazwa miasta `cityPlaceId` jest pobierana przy oglądaniu przez istniejące `place-details`, tak jak nazwy miejsc.
  - **Cel podróży, przylot, wylot i ręcznie dodane miasta zostają lotniskowe (IATA).** Google dokłada tylko miasta „w pobliżu”.
  - **Zakres `city_only` też korzysta z D2** (osobne wyszukiwania kategorii), ale bez szukania miast.
  - **Tylko przez Edge Function.** Places i Gemini działają wyłącznie w `generate-trip-plan`. Aplikacja nie dostaje nowego endpointu.

## Podejście
- **Miasta (D1).** Nowy port `citySearch` w `generate-trip-plan/ports.ts`: jedno wywołanie Google Places (New) **Text Search** z filtrem typu „miasto” i prostokątem obejmującym wybrany promień. Serwer odfiltrowuje wynik do koła (haversine).
  - **Do weryfikacji z aktualną dokumentacją Google w kroku 2; podane z pamięci, to nie fakt:**
    - endpoint `POST https://places.googleapis.com/v1/places:searchText`;
    - body: `textQuery` (np. „city”), `includedType: "locality"`, `strictTypeFiltering: true`, `locationRestriction.rectangle` (low/high), `pageSize: 20`, `languageCode`;
    - field mask: `places.id,places.displayName,places.location,places.types,places.formattedAddress,places.googleMapsUri`.
  - **Do sprawdzenia w kroku 2:**
    - czy `locality` jest dozwolone w `includedType` dla Text Search;
    - czy `locationRestriction` przyjmuje tylko prostokąt;
    - jaki SKU daje ta maska;
    - czy jest paginacja (`nextPageToken`).
  - **Dlaczego Text Search, a nie Nearby Search:** Nearby Search przyjmuje koło o promieniu najwyżej 50 km (z pamięci, do weryfikacji). 200/300 km wymagałoby siatki wielu wywołań.
  - **Wybór miast** (kolejność według P3):
    - odstęp ≥ 40 km (2 × `SEARCH_RADIUS_METERS`) od każdego już wybranego miasta. Usuwa to „Jakartę” z Google i miasta, których koła wyszukiwania by się pokrywały;
    - limit miast zależny od liczby dni (P1).
  - `distanceKm` w `plan-cities.ts` liczy z `{latitude, longitude}` zamiast z `Airport`, więc obsługuje miasta z Google.
- **Więcej miejsc (D2).** Typy z `placeTypesFor(interests)` dzielimy na grupy przez istniejące `placeCategory([type])`: `food`, `museum`, `outdoor`, `nightlife`, `other`.
  - Długa podróż: jedno Nearby Search na (miasto, grupa).
  - Krótka podróż: jedno wspólne wyszukiwanie na miasto, jak dziś.
  - `buildNearbySearchBody` dostaje opcjonalne `types`, więc `recommend-places` się nie zmienia.
  - Twardy limit wywołań i limit kandydatów dla Gemini (P1, P2): przycinanie po równo z każdej listy (miasto, grupa).
- **Identyfikator miasta.**
  - `PlanCity` dostaje `kind: 'airport' | 'place'`, a `cityId` to IATA albo Google place id.
  - `GeneratedPlanDaySchema.cityId` to dowolny niepusty string, sprawdzany względem listy miast jak dziś.
  - `validateGeneratedPlan` dostaje `cities` zamiast `allowedCities` i zapisuje `cityIata` albo `cityPlaceId`.
  - Odpowiedź `places` zawiera też szczegóły miast z Google (nazwa, adres, link), więc cache aplikacji ma nazwę od razu.
- **Aplikacja.**
  - `planPlaceIds` dokłada `cityPlaceId`.
  - `PlanResult` bierze nazwę miasta z lotniska (`cityIata`) albo z `places` (`cityPlaceId`).
  - Pusty dzień pokazuje „dzień wolny”.
- **Odrzucone:**
  - Siatka Nearby Search z typem `locality` dla dużego promienia: wiele wywołań na samo znalezienie miast.
  - Własna lista miast (np. GeoNames w repo): sprzeczne z D1 i to nowy duży plik danych.
  - Migracja przepisująca `cityIata` w starych planach: niepotrzebna, bo `cityIata` zostaje poprawnym wariantem.
  - Krótkie id miast `C1…Cn` w prompcie: dodatkowe mapowanie bez potrzeby, skoro `placeId` miejsc już i tak idą do Gemini.

## Struktury danych (Zod)
W `src/schemas/trip-plan.ts`:
```ts
// D2 limits (numbers = P1/P2 recommendation, final after Kacper's answer)
export const MAX_PLAN_CITIES = 6;                 // was 3; per-trip cap is maxPlanCities(dayCount) in src/lib/plan-cities.ts
export const MAX_PLACES_CALLS_PER_PLAN = 25;      // 1 city search + ≤ 24 Nearby Searches
export const MAX_PLAN_CANDIDATES = 200;           // hard cap sent to Gemini; per trip min(200, dayCount * 8)
export const MAX_EXTRA_CITIES = 2;                // unchanged (P5); comment "Destination + 2 = MAX_PLAN_CITIES" removed

export const PlanCityKindSchema = z.enum(['airport', 'place']);

export const PlanCitySchema = z.object({
  cityId: z.string().min(1).max(300),  // IATA (kind 'airport') or Google place id (kind 'place')
  kind: PlanCityKindSchema,
  name: z.string(),
  distanceKm: z.number(),
  latitude: z.number(),
  longitude: z.number(),
}).refine((c) => c.kind !== 'airport' || IATA_CODE_PATTERN.test(c.cityId), 'airport city needs an IATA code');

export const GeneratedPlanDaySchema = z.object({
  date: IsoDateSchema,
  cityId: z.string().min(1).max(300),  // checked against the cities list in validateGeneratedPlan
  items: z.array(GeneratedPlanItemSchema).max(6),
});

// Backward compatible: rows saved before this fix have cityIata only.
const StoredPlanDayBase = z.object({ date: IsoDateSchema, items: z.array(StoredPlanItemSchema).max(6) });
export const StoredPlanDaySchema = z.union([
  StoredPlanDayBase.extend({ cityIata: IataCodeSchema }).strict(),
  StoredPlanDayBase.extend({ cityPlaceId: z.string().min(1).max(300) }).strict(),
]);
```
- `.strict()` wyklucza dzień z oboma polami. Do potwierdzenia w kroku 1, że `.strict()` nie psuje odczytu dodatkowych kluczy; dziś nadmiarowe klucze są wycinane. Alternatywa: `refine`, które odrzuca dzień z oboma polami.
- `z.toJSONSchema(GeneratedPlanSchema)` (schemat odpowiedzi Gemini) się zmienia: `cityId` przestaje mieć wzorzec IATA.

W `src/schemas/place.ts` (krok 2, kształt po weryfikacji z dokumentacją):
```ts
// Raw Text Search (New) city result; unknown keys stripped. Google returns {} when nothing matches.
export const GoogleCitySchema = z.object({
  id: z.string().min(1),
  displayName: LocalizedTextSchema,
  location: LocationSchema,
  types: z.array(z.string()).default([]),
  formattedAddress: z.string().optional(),
  googleMapsUri: z.url(),
});
export const GoogleCitySearchResponseSchema = z.object({ places: z.array(GoogleCitySchema).default([]) });
```
- Bez zmian: `TripPlanSchema` (zmienia się tylko typ elementu `days`), `GenerateTripPlanRequestSchema`, `PlaceDetailsSchema`, kształt odpowiedzi `GenerateTripPlanResponseSchema`.
- Bez migracji i bez `pnpm db:types`: kolumna `days jsonb` się nie zmienia.

## Testy
- **`src/schemas/__tests__/trip-plan.test.ts` (krok 1):**
  - stary dzień `{date, cityIata:'CGK', items}` przechodzi (regresja starych planów);
  - nowy `{date, cityPlaceId:'ChIJ…', items}` przechodzi;
  - oba pola naraz, żadne pole, `cityIata:'cgk'`, puste `cityPlaceId` → błąd;
  - `TripPlanSchema` z mieszanymi dniami przechodzi;
  - `GeneratedPlanDaySchema`: `cityId` jako IATA i jako place id przechodzi, pusty → błąd;
  - `PlanCitySchema`: `kind:'airport'` z `cityId:'ChIJ…'` → błąd, `kind:'place'` → ok;
  - stałe: `MAX_PLAN_CITIES`, `MAX_PLACES_CALLS_PER_PLAN`, `MAX_PLAN_CANDIDATES`.
- **`src/lib/__tests__/place-types.test.ts` (kroki 2–3):**
  - `buildCitySearchBody({latitude, longitude, radiusKm, locale})`: prostokąt obejmuje koło, także przy dużej szerokości geograficznej (delta długości rośnie z `1/cos(lat)`); szerokość przycięta do ±90; typ `locality`; `languageCode`;
  - `parseCitySearch`: poprawny nagrany fixture Dżakarty → lista; `{}` → `[]`; zły rekord → wyjątek; duplikat id → jeden;
  - `planSearchGroups(interests, dayCount)`: ≤ 3 dni → jedna grupa ze wszystkimi typami; dłużej → grupy wg `placeCategory`, bez pustych, w stałej kolejności `food, museum, outdoor, nightlife, other`; zainteresowania bez typów → `[]`;
  - `buildNearbySearchBody` z `types` używa ich, a bez `types` daje wynik jak dziś (regresja `recommend-places`).
- **`src/lib/__tests__/plan-cities.test.ts` (krok 4):**
  - przypadek z raportu: cel CGK, z Google przychodzą „Jakarta” (≈ 20 km od CGK), Karawang (≈ 60 km), Bandung (≈ 120 km), Bekasi (≈ 40 km), Cirebon (> 200 km). Promień 200 km, 21 dni. Wynik zawiera Bandung i Karawang, nie zawiera Jakarty-duplikatu ani Cirebon;
  - odstęp ≥ 40 km między wybranymi miastami;
  - miasto dokładnie na promieniu jest w środku, promień + 1 km na zewnątrz;
  - limit `maxPlanCities(dayCount)` (7 → 3, 14 → 4, 21 → 6, 1 dzień → tylko cel);
  - przylot / wylot / ręczne miasta mają pierwszeństwo przed miastami z Google i liczą się do limitu;
  - `city_only` ignoruje miasta z Google;
  - małe lotniska nie są już filtrem; stare testy „large” przepisane na nowe źródło (log w planie);
  - nieznany cel → `[]`;
  - `kind` i `cityId` poprawne dla obu rodzajów.
- **`src/lib/__tests__/plan-validate.test.ts` (krok 5):**
  - dzień w mieście lotniskowym → `cityIata`; w mieście z Google → `cityPlaceId`;
  - nieznane `cityId` → `unknown_city`;
  - pozostałe dotychczasowe asercje bez zmian (powtórki, obce `placeId`, `dates_mismatch`, `empty_plan`);
  - dzień z pustymi `items` zostaje (to jest „dzień wolny”).
- **`supabase/functions/generate-trip-plan/__tests__/handler.test.ts` (krok 6, fałszywe porty, nagrane JSON-y Google i Gemini, bez sieci):**
  - `nearby`, 21 dni → `citySearch` wywołane raz, potem Nearby Search na (miasto, grupa);
  - suma wywołań Places ≤ `MAX_PLACES_CALLS_PER_PLAN` także przy 6 miastach × 5 grupach; przy przycięciu cel dostaje wszystkie grupy;
  - `city_only` → brak `citySearch`, grupy tylko dla celu;
  - ≤ 3 dni → jedno wyszukiwanie na miasto (koszt jak dziś);
  - kandydaci w DATA ≤ `min(200, dni × 8)`, przycięci po równo z każdej listy;
  - błąd `citySearch` → zachowanie według P8;
  - `citySearch` zwraca 0 miast → plan z samych miast lotniskowych (bez błędu);
  - zapisany plan ma `cityPlaceId` dla miast z Google i `cityIata` dla celu;
  - `places` w odpowiedzi zawiera też szczegóły miast z Google;
  - nazwy miast z Google trafiają tylko do DATA, nigdy do `systemInstruction`;
  - logi bez nazw, id i promptów;
  - dotychczasowe testy (405/401/400/403/429/422/502, zwrot limitu) dalej zielone.
- **`supabase/functions/generate-trip-plan/__tests__/ports.test.ts` (krok 6):** `citySearch` woła `places:searchText` z kluczem w nagłówku i maską miast; timeout; `!res.ok` → wyjątek; nowe wartości limitów czasu według P6.
- **`src/data/__tests__/fetch-timeout.test.ts` (krok 7, tylko gdy P6 zmienia czas klienta):** `generate-trip-plan` dostaje nowy czas, inne funkcje bez zmian.
- **`src/hooks/__tests__/usePlaceDetails.test.ts` (nowy, krok 8):** `planPlaceIds` zawiera `cityPlaceId` dni (bez duplikatów), a stary plan z samym `cityIata` daje to samo co dziś.
- **`src/features/plan/__tests__/PlanResult.test.tsx` (krok 8):** nagłówek miasta z `cityIata` (lotnisko) i z `cityPlaceId` (z `places`); brak szczegółów miasta → tekst zastępczy według P9; pusty dzień → tekst „dzień wolny” PL/EN zamiast `emptyDay`; dzień z miejscami bez zmian.
- **`src/features/plan/__tests__/TripPlanSide.test.tsx` (krok 8):** plan z `cityPlaceId` pokazuje nazwę miasta z `place-details`; stary plan z `cityIata` dalej działa.
- **`src/features/plan/__tests__/PlanWizard.test.tsx` (krok 9, tylko jeśli P4/P5 zmieniają kreator).**

## Pliki
- `src/schemas/trip-plan.ts`, `src/schemas/place.ts` (+ testy).
- `src/lib/place-types.ts` (+ `place-types.test.ts`): `buildCitySearchBody`, `parseCitySearch`, `CITY_FIELD_MASK`, `planSearchGroups`, opcjonalne `types` w `buildNearbySearchBody`.
- `src/lib/plan-cities.ts` (+ `plan-cities.test.ts`): `maxPlanCities`, wejście `nearbyCities`, `distanceKm` po współrzędnych.
- `src/lib/plan-validate.ts` (+ `plan-validate.test.ts`).
- `src/lib/plan-prompt.ts`: tylko typ `PlanCity`. Tekst promptu bez zmian, chyba że P7 zdecyduje inaczej.
- `supabase/functions/generate-trip-plan/{handler.ts,ports.ts}` (+ testy), `index.ts` tylko jeśli dochodzi konfiguracja.
- `src/data/fetch-timeout.ts` (+ test). Warunkowo, P6.
- `src/hooks/usePlaceDetails.ts` (+ nowy test).
- `src/features/plan/PlanResult.tsx`, `src/features/plan/TripPlanSide.tsx` (+ testy); warunkowo `PlanWizard.tsx`.
- `src/i18n/locales/{pl,en}.json`: `plan.result.freeDay` (+ ewentualnie `plan.result.cityUnknown`).
- Fixture: ręcznie napisana odpowiedź Text Search dla Dżakarty / 200 km (P10 (b)): `src/lib/__tests__/fixtures/city-search-jakarta.json`.
- Docs (orchestrator, krok 10): `docs/architecture/backend.md` (opis `generate-trip-plan`, `trip_plans.days`; tekst „not deployed yet” wygląda na nieaktualny), `docs/architecture/shared.md`, `docs/architecture/flows/features/ai-trip-plan.md`, `docs/architecture/frontend.md`, `docs/architecture/decisions.md` (D1, D2, odpowiedzi P*), `docs/architecture/known-limitations.md`.
- `prompts/plan-day-change/plan.md`: korekta po tej poprawce (sekcja niżej).

## Skille
- `api-and-interface-design` — kroki 1 i 6 — tożsamość miasta w planie (lotnisko vs miejsce Google), zgodność wstecz, kontrakt portu `citySearch`.
- `source-driven-development` — krok 2 — weryfikacja Text Search (New), typu `locality`, prostokąta, maski i SKU z aktualną dokumentacją Google; cytaty w dzienniku.
- `test-driven-development` — kroki 1–9 — red → green.
- `security-and-hardening` — krok 6 — nazwy miast z Google jako niezaufane dane (tylko w DATA), twardy limit kosztów, brak danych w logach.
- `frontend-ui-engineering` — krok 8 (i 9) — stan „dzień wolny”, a11y, tokeny, i18n.
- Uwaga: planner wskazał też skille `domain-modeling` i `supabase`, których nie ma na liście skilli projektu — nie są używane; dodanie ich wymaga zgody Kacpra.

## Kroki
Gałąź: `fix/plan-nearby-cities` (bazę wybiera Kacper w P11). Każdy krok przechodzi przez verifier.
- [x] 1. [backend] Zod: `PlanCitySchema` (+`kind`), `GeneratedPlanDaySchema.cityId`, `StoredPlanDaySchema` jako unia `cityIata | cityPlaceId`, stałe D2 — skill: api-and-interface-design, test-driven-development — najpierw testy: `trip-plan.test.ts` (stary wiersz z `cityIata` przechodzi; nowe i złe przypadki) — weryfikacja: verifier + typecheck. Uwaga: zmiana typów zepsuje kompilację `plan-cities` / `plan-validate` / handlera. Jeśli tak, w tym kroku tylko minimalne dostosowanie typów (`kind:'airport'` w `toCity`, `cityIata` w validate) bez zmiany zachowania, żeby cały suite był zielony.
- [x] 2. [backend] Wyszukiwanie miast: **najpierw weryfikacja API z aktualną dokumentacją Google** (endpoint, `includedType: locality`, `strictTypeFiltering`, `locationRestriction.rectangle`, `pageSize`/paginacja, field mask, SKU i cena). Jeśli coś się nie zgadza z tym planem → stop i korekta planu. Potem `GoogleCitySearchResponseSchema`, `buildCitySearchBody`, `parseCitySearch`, `CITY_FIELD_MASK` — skill: source-driven-development, test-driven-development — najpierw testy: `place-types.test.ts` (prostokąt, parsowanie nagranego fixture'u) — weryfikacja: verifier. *(po 1; równolegle z 5)*
- [x] 3. [backend] `planSearchGroups(interests, dayCount)` (grupy przez `placeCategory`) i opcjonalne `types` w `buildNearbySearchBody` — skill: test-driven-development — najpierw testy: `place-types.test.ts` (grupy, regresja `recommend-places`) — weryfikacja: verifier. *(po 2 — ten sam plik co krok 2, więc nie naraz)*
- [x] 4. [backend] `planCandidateCities`: miasta z Google zamiast `large` lotnisk, `maxPlanCities(dayCount)`, odstęp ≥ 40 km, `distanceKm` po współrzędnych — skill: test-driven-development — najpierw testy: `plan-cities.test.ts` (przypadek Dżakarty, limity, kolejność) — weryfikacja: verifier. *(po 1 i 2)*
- [x] 5. [backend] `validateGeneratedPlan` z `cities` → `cityIata` / `cityPlaceId` — skill: test-driven-development — najpierw testy: `plan-validate.test.ts` — weryfikacja: verifier. *(po 1)*
- [x] 6. [backend] Handler i porty `generate-trip-plan`: port `citySearch`; wyszukiwania (miasto × grupa) z twardym limitem; limit kandydatów dla Gemini; szczegóły miast w `places`; limity czasu według P6 — skill: security-and-hardening, test-driven-development — najpierw testy: `handler.test.ts`, `ports.test.ts` — weryfikacja: verifier. Wdrożenie funkcji na Supabase tylko za zgodą Kacpra. *(po 2–5)*
- [x] 7. [backend] `fetch-timeout.ts`: nowy czas oczekiwania klienta na `generate-trip-plan` (tylko jeśli P6 to zmienia) — skill: test-driven-development — najpierw testy: `fetch-timeout.test.ts` — weryfikacja: verifier. *(po 1; równolegle z 6)*
- [x] 8. [frontend] `planPlaceIds` z `cityPlaceId`; nazwa miasta w `PlanResult` (lotnisko albo `places`) przez `TripPlanSide`; „dzień wolny” zamiast `emptyDay`; klucze i18n PL/EN — skill: frontend-ui-engineering, test-driven-development — najpierw testy: `usePlaceDetails.test.ts`, `PlanResult.test.tsx`, `TripPlanSide.test.tsx` — weryfikacja: verifier. *(po 1; równolegle z 2–7)*
- [x] 9. [frontend] *(niepotrzebny: P4 = a, P5 = a, kreator bez zmian)* Kreator, **tylko jeśli** P4/P5 wymagają zmian — skill: frontend-ui-engineering, test-driven-development — najpierw testy: `PlanWizard.test.tsx` — weryfikacja: verifier. Bez zmian, jeśli P4 = a i P5 = a.
- [x] 10. [docs] Pliki z listy „Pliki”: stan faktyczny; D1, D2 i odpowiedzi P* w `decisions.md`; w `known-limitations.md`: odległości liczone od lotniska celu, nie od centrum; nazwy miast z Google tylko online; limit wywołań może zostawić dni wolne; korekta `prompts/plan-day-change/plan.md`. Weryfikacja: grep nieaktualnych opisów (`large`, `≤ 3`, `MAX_PLAN_CITIES = 3`, „one Nearby Search per city”), linki, verifier razem z kodem.
- [x] 11. Weryfikacja końcowa gałęzi (verifier Sonnet + CodeRabbit). Potem wdrożenie `generate-trip-plan` za zgodą Kacpra, `cve-auditor` (pełny audyt) i tester na emulatorze:
  - Dżakarta, 21 dni, `nearby` 200 km: są Bandung i Karawang, dni bez miejsc pokazują „dzień wolny”, czas generowania < limitu;
  - `city_only`, 21 dni;
  - stary zapisany plan (z `cityIata`) się otwiera;
  - widok znajomego;
  - PL/EN, jasny/ciemny, font 1.3.
- [x] 12. [backend] Diagnoza FAIL scenariusza 1 (Kacper 2026-11-28: „Diagnoza logiem”). W `generate-trip-plan/handler.ts` przy trybie `nearby` jeden wpis `console.log('city_search_result', { returned, candidates, used })` — same liczby, bez nazw i współrzędnych:
  - `returned` — miasta z Google po `parseCitySearch`;
  - `candidates` — miasta Google w `cities` po `planCandidateCities` (promień, odstęp 40 km, limit);
  - `used` — różne `cityPlaceId` w dniach po `validateGeneratedPlan`.
  - Wpis zostaje na stałe (obserwowalność, bez danych osobowych). Skill: test-driven-development. Najpierw testy w `handler.test.ts`: wpis z poprawnymi liczbami dla `nearby`, brak wpisu dla `city_only` i przy `city_search_failed`. Weryfikacja: verifier, `deno check`.
  - Potem, za zgodą Kacpra: deploy `generate-trip-plan` (v7), Kacper generuje 1 plan (Dżakarta, `nearby` 200 km, 21 dni), orkiestrator czyta `function_logs`. Wynik rozstrzyga przyczynę: `returned = 0` → Google/R7; `candidates = 0` przy `returned > 0` → filtr; `used = 0` przy `candidates > 0` → Gemini. Poprawka przyczyny to osobny krok, z pytaniem do Kacpra.

- [x] 13. [backend] Poprawka wyszukiwania miast (Kacper 2026-11-28: „Nearby Search pierścień”). Text Search zastąpiony przez Nearby Search (New) z `includedTypes: ['locality']`:
  - **Dlaczego (dokumentacja, 2026-11-28):** Text Search: `includedType` „does not apply to hotel queries or geopolitical queries” (np. „localities”), `locationRestriction` jest „for categorical queries only” (https://developers.google.com/maps/documentation/places/web-service/text-search). Nearby Search: `includedTypes` z Table A, `locality` jest w Table A, koło 0–50 000 m, `maxResultCount` 1–20, `rankPreference` `POPULARITY` (domyślnie) / `DISTANCE` (https://developers.google.com/maps/documentation/places/web-service/nearby-search, …/place-types).
  - `buildCitySearchBodies({latitude, longitude, radiusKm, locale})` w `src/lib/place-types.ts` (zastępuje `buildCitySearchBody`): koło w celu o promieniu `min(50, R)` km; przy R > 50 dodatkowo pierścień `k = min(8, ceil(2π · 0,6R / 90))` kół po 50 km w odległości 0,6R (R = 100 → 1 + 5, 200 → 1 + 8, 300 → 1 + 8). Każde body: `includedTypes: ['locality']`, `maxResultCount: 20`, `rankPreference: 'POPULARITY'`, `languageCode`, `locationRestriction.circle`.
  - `parseCitySearches(raws)`: każda odpowiedź przez `GoogleCitySearchResponseSchema`, scalenie round-robin (1. wynik każdego koła, potem 2. …), dedupe po id. Kolejność wejścia dla `planCandidateCities` (P3 a) bez zmian.
  - Port `citySearch` woła `places:searchNearby` z `CITY_FIELD_MASK`; handler woła go równolegle dla każdego body; błąd któregokolwiek → `city_search_failed` i miasta lotniskowe (P8 a bez zmian).
  - `MAX_PLACES_CALLS_PER_PLAN` 25 → 33 (≤ 9 wyszukiwań miast + 24 Nearby Search miejsc); limit miejsc liczy rzeczywistą liczbę wywołań miast.
  - Znane ograniczenie: luki przy samym środku (50–0,6R−50 km) i krawędzi promienia (np. 170–200 km dla 200 km) → `known-limitations.md`.
  - Skill: source-driven-development, test-driven-development. Najpierw testy: `place-types.test.ts` (liczba i środki kół dla 50/100/200/300 km, środki w odległości 0,6R ± 1 km, body z `locality`/`POPULARITY`; round-robin, dedupe, `{}` → `[]`, zły rekord → wyjątek), `handler.test.ts` (nearby 200 km → 9 wywołań `citySearch`, suma wywołań ≤ 33; jedno nieudane → `city_search_failed`), `ports.test.ts` (URL `places:searchNearby`), `trip-plan.test.ts` (stała 33). Weryfikacja: verifier, `deno check`. Potem deploy za zgodą Kacpra, 1 generowanie (Dżakarta, `nearby` 200 km), odczyt `city_search_result`.
- [x] 14. [backend] Gemini wybiera miasta z listy Google (Kacper 2026-11-28: „Gemini wybiera miasta”, po teście: 106 miejscowości z Google, ale do planu wchodzą wsie — Muaratjilamaja zamiast Karawangu, Batujajar zamiast Bandungu):
  - Zod (`src/schemas/trip-plan.ts`): `CityPickSchema = z.object({ cityIds: z.array(z.string().min(1).max(300)).max(MAX_PICKED_CITIES) })`, `MAX_PICKED_CITIES = 10`; schemat odpowiedzi Gemini z `z.toJSONSchema`.
  - Lista dla Gemini: miasta Google po `parseCitySearches`, tylko w promieniu (haversine) i ≥ 40 km od miast lotniskowych planu, **bez** odstępu między sobą (inaczej wieś wypycha Bandung); najwyżej 60 pozycji: krótkie id `C1…Cn` → `{ id, name, distanceKm, address }` tylko w DATA; `systemInstruction` bez nazw: „wybierz z listy najważniejsze turystycznie miasta (większe miasta przed wsiami), od najważniejszego, tylko id z listy”.
  - `pickNearbyCities` (czysta funkcja w `src/lib/plan-cities.ts`): z odpowiedzi tylko znane id, bez powtórek, w kolejności Gemini → wejście `nearbyCities` dla `planCandidateCities` (który dalej stosuje odstęp 40 km i `maxPlanCities`).
  - Port `pickCitiesWithGemini({ systemInstruction, data })` z `responseJsonSchema` = `CityPickSchema`, `thinkingLevel: 'low'`, limit 15 s. Błąd, zły JSON albo pusta lista → `city_pick_failed` (tylko nazwa zdarzenia) i kolejność Google jak dziś (jak P8 a). Bez dodatkowego wywołania, gdy z Google nie ma miast.
  - Czas: miasta 10 s + wybór 15 s + miejsca 10 s + plan 80 s = 115 s < 120 s aplikacji i 150 s Supabase.
  - Log `city_search_result` dostaje `picked` (liczba poprawnych id od Gemini po `pickNearbyCities`).
  - Skill: test-driven-development, security-and-hardening. Najpierw testy: `trip-plan.test.ts` (`CityPickSchema`), `plan-cities.test.ts` (`pickNearbyCities`: kolejność Gemini, nieznane/powtórzone id odrzucone, pusty wynik), `handler.test.ts` (Gemini wybiera „Bandung” spośród wsi → Bandung w `cities`; nazwy miast tylko w DATA; błąd/zły JSON → `city_pick_failed` i kolejność Google; brak miast Google → brak wywołania; `city_only` → brak wywołania), `ports.test.ts` (schemat, limit czasu). Weryfikacja: verifier, `deno check`. Potem deploy za zgodą Kacpra, 1 generowanie, odczyt logu.

## Co musi się zmienić w `prompts/plan-day-change/plan.md` (wykonywany po tej poprawce)
- **Założenie „Miasto dnia = `day.cityIata`”** jest nieaktualne. Dzień ma `cityIata` albo `cityPlaceId`.
  - Dla `cityIata`: jak w planie (`planCandidateCities({kind:'city_only'})`).
  - Dla `cityPlaceId`: `planCandidateCities` nie zna miasta, bo działa po IATA. Potrzebne są współrzędne z Google: port Place Details z polem `location` (rozszerzenie maski w `place-details`/nowy port). Współrzędnych z Google nie zapisujemy trwale (ToS; dokładny czas, przez jaki wolno je trzymać, do weryfikacji). Dochodzi test w handlerze `replan-trip-day` dla obu wariantów.
- **Kandydaci (P9):** zamiast jednego Nearby Search na miasto trzeba użyć `planSearchGroups` z tej poprawki. To łagodzi R1 (częste `no_places`) i tanio daje P9 (c): przy „złej pogodzie” tylko grupy `museum`, `food`, `other`.
- **Sygnatura `validateGeneratedPlan` się zmienia** (`cities` zamiast `allowedCities`). Kroki 2b i 3 muszą to uwzględnić.
- **Krok 2 (D4)** rusza `trip-plan.ts` i `plan-prompt.ts`, zmienione tutaj, więc trzeba zrobić rebase. Dłuższe `reason` (350 znaków) zwiększa wyjście Gemini przy 21 dniach. Limit czasu z P6 trzeba sprawdzić razem z D4.
- Fixtures z `cityIata` w testach `plan-day-change` zostają poprawne. Trzeba dodać przypadki z `cityPlaceId`.

## Dziennik postępu
- Krok 1 (2026-11-17): stałe D2, `PlanCityKindSchema`, `PlanCitySchema.kind`, wolne `cityId` w `GeneratedPlanDaySchema`, `StoredPlanDaySchema` jako unia `cityIata | cityPlaceId` (bez `.strict()` — odrzucałoby stare wiersze z dodatkowymi kluczami; zamiast tego `z.undefined().optional()` na drugim polu) · red: 8 failed (nowe stałe undefined; dni z oboma polami / bez pola / 'cgk' przechodziły) → green · suite 224/4447 ✓, typecheck ✓, lint ✓ · verifier PASS · dostosowania typów bez zmiany zachowania: `plan-cities.ts` (`kind: 'airport'`, lokalne `MAX_CITIES_FOR_NOW = 3` do usunięcia w kroku 4), fixtures w 2 testach, `PlanResult.tsx` (`day.cityIata ?? ''` — do zastąpienia w kroku 8) · zmienione 2 istniejące asercje, bo zmienił się kontrakt (`'bcn'` → pusty `cityId`; fixture z `kind`).
- Weryfikacja API Google (orchestrator, 2026-11-17, dokumentacja developers.google.com/maps/documentation/places/web-service: text-search, nearby-search, place-types, place-autocomplete):
  - Text Search (New): `POST places:searchText`; `locationRestriction` tylko prostokąt; `pageSize` 1–20, razem do 60 wyników przez `nextPageToken`; `displayName`, `formattedAddress`, `location`, `types`, `googleMapsUri` = SKU Pro.
  - `locality` jest w Table A (dozwolone w `includedType`), ale dokumentacja mówi, że `includedType` „does not apply to hotel queries or geopolitical queries” — **niepewne, czy zapytanie o miasta zadziała**; rozstrzygnie nagrany fixture (P10). Zapas: siatka Nearby Search z `includedTypes: ["locality"]` (promień ≤ 50 km, 20 wyników, bez paginacji) albo korekta planu.
  - Nearby Search (New): promień 0–50000 m, `maxResultCount` 1–20, bez paginacji; Enterprise wywołują tylko `rating` i `userRatingCount` (`photos` jest w Pro) → P2 (a) potwierdzone: maska bez ocen = Pro.
  - Niesprawdzone: ceny za 1000 wywołań, limit czasu Edge Function, `maxOutputTokens` Gemini.
- Krok 3 (2026-11-17): `planSearchGroups` zwraca `{category, types}[]` (≤ 3 dni: jedna grupa z etykietą `other`, etykieta bez znaczenia — handler ma patrzeć na `dayCount`), opcjonalne `types` w `buildNearbySearchBody` · red: 4 failed (`planSearchGroups` is not a function; `types` ignorowane) → green 17/17 · verifier PASS.
- Krok 5 (2026-11-17): `validateGeneratedPlan` przyjmuje `cities` i zapisuje `cityIata` albo `cityPlaceId`; w handlerze tylko miejsce wywołania · red: 14 z 21 failed (`Cannot read properties of undefined (reading 'includes')`) → green 21/21 · verifier PASS.
- Krok 8 (2026-11-17): `planPlaceIds` z `cityPlaceId`, nagłówek miasta z `places` albo „Miasto niedostępne”, „Dzień wolny” zamiast `emptyDay` (klucz usunięty) · red: brak id miast, stary tekst, pusty nagłówek → green · verifier PASS · odstępstwo: testy `TripPlanSide` są w istniejącym `PlanSide.test.tsx` (pliku `TripPlanSide.test.tsx` nie ma); uwagi niebl.: gęsty one-liner w `planPlaceIds`, asercja `/Lizbona|Lisbon/` przyjmuje oba języki.
- Kroki 3, 5, 8 razem (orchestrator, połączone drzewo): suite 225/4463 ✓, typecheck ✓, lint ✓. Verifiery uruchamiały tylko testy swoich plików i typecheck.
- Krok 7 (2026-11-17): `GENERATE_TRIP_PLAN_TIMEOUT_MS` 60 s → 120 s · warunek P6 (a) sprawdzony w dokumentacji Supabase (supabase.com/docs/guides/functions/limits): „Request idle timeout: 150s”, czas pracy workera 150 s (free) / 400 s (paid) → 20 s Places + 80 s Gemini mieści się · red: `Expected: 120000, Received: 60000` → green · suite 225/4463 ✓, typecheck ✓, lint ✓ · verifier PASS · do zrobienia w kroku 6: nieaktualny komentarz „60 s” w `src/data/trip-plan.ts:62`.
- **Blokada (2026-11-17):** kroki 2, 4, 6 czekają na fixture `src/lib/__tests__/fixtures/city-search-jakarta.json` (P10 — Kacper nagrywa `curl`-em; polecenie podane w czacie).
- **Odblokowanie (2026-11-18):** P10 zmienione na (b) (cytat w P10). <!-- fixture city-search-jakarta.json jest napisany ręcznie, nie nagrany -->
- Krok 2 (2026-11-18): `GoogleCitySchema`, `GoogleCitySearchResponseSchema`, `CITY_FIELD_MASK`, `buildCitySearchBody`, `parseCitySearch` (dedupe po id) · API: weryfikacja z 2026-11-17 (wyżej) + ponowne sprawdzenie kształtu odpowiedzi w dokumentacji text-search 2026-11-18 (`places[]`, `displayName {text, languageCode}`, `nextPageToken` obok `places`, pusty wynik nieopisany → `{}` jak w Nearby Search) · fixtures ręczne: `city-search-jakarta.json` (12 miejscowości, odległości od CGK: Tangerang 6, Jakarta 23, Depok 34, Bekasi 38, Bogor 55, Serang 56, Karawang 79, Sukabumi 94, Purwakarta 99, Subang 132, Bandung 138, Tasikmalaya 218 km) i `city-search-empty.json` (`{}`) · red: `buildCitySearchBody is not a function`, brak schematów → green · suite 225/4477 ✓, typecheck ✓, lint ✓ · verifier PASS · uwagi niebl.: nazwa testu „recorded Jakarta response” przy ręcznym fixture; długość geograficzna przycinana do ±180 zamiast zawijania (antypołudnik) → `known-limitations.md` w kroku 10; prostokąt daje miasta do ok. 1,4 × promienia, krok 4 filtruje haversine.
- Krok 4 (2026-11-18): `planCandidateCities` z wejściem `nearbyCities` (kolejność Google, ≤ promień, odstęp ≥ 40 km od każdego wybranego miasta), `maxPlanCities` (1→3 … 21→6), bez filtra `large` i `MAX_CITIES_FOR_NOW`; w handlerze tymczasowo `nearbyCities: []` (podłączenie w kroku 6) · przypadek z raportu na ręcznym fixture: CGK, 200 km, 21 dni → Jakarta(CGK), Bandung, Bogor, Karawang, Serang, Subang · odstępstwo: Tasikmalaya (≈218 km) zamiast „Cirebon” jako miasto poza promieniem · TDD: implementer napisał kod przed testami; czerwień potwierdzona po fakcie: nowe testy na kodzie z HEAD 13/23 failed (`maxPlanCities is not a function`), mutacje: sortowanie po odległości → 2 failed, bez odstępu 40 km → 3 failed · przepisane stare testy „large”/„cap 3” na nowe źródło · suite 225/4492 ✓, typecheck ✓, lint ✓ · verifier FAIL (brak testu kolejności, brak czerwieni) → poprawka → PASS · uwaga: odstęp 40 km dotyczy tylko miast z Google, ręczne miasta lotniskowe go nie mają (zgodne z P5 (a)) · `deno check` nie uruchomiony (brak Deno).
- Krok 6 (2026-11-18): port `citySearch` (`places:searchText`, klucz w nagłówku, `CITY_FIELD_MASK`, 10 s, `!ok` → wyjątek); `nearby` → jedno wyszukiwanie miast z współrzędnych lotniska celu (pomijane dla podróży 1-dniowej, bo wtedy i tak zostaje sam cel); błąd → `city_search_failed` (tylko nazwa zdarzenia) i plan z miast lotniskowych (P8 a); Nearby Search na (miasto, grupa) przy > 3 dniach, inaczej 1 na miasto; twardy limit 25 wywołań razem z wyszukiwaniem miast; cel dostaje wszystkie grupy, dalsze miasta grupami po kolei (wszystkie jedzenie, potem muzea…; 6 miast × 5 grup → 5 + 5/5/5/4/0); `PLAN_NEARBY_FIELD_MASK` bez zdjęć i ocen (P2 a, port dostaje maskę); kandydaci ≤ min(200, dni × 8) round-robin, dedupe po id; Gemini 40 → 80 s (P6 a); `places` zawiera szczegóły miast Google użytych jako `cityPlaceId`; nazwy miast tylko w DATA; komentarz 60 → 120 s w `src/data/trip-plan.ts`; test „recorded Jakarta response” → „hand-written Jakarta fixture” · red (przed kodem): 12 failed / 72 passed (np. `ports.citySearch is not a function`, `Expected: 25, Received: 1`, `Expected length: 168, Received length: 20`) → green · suite 225/4508 ✓, typecheck ✓, lint ✓ · verifier PASS · uwagi niebl.: gęsta pętla round-robin w handlerze; timeout `citySearch` sprawdzany tylko jako `AbortSignal`; `deno check` nie uruchomiony (brak Deno) — przed wdrożeniem · stan wdrożenia (2026-11-18, odczyt listy funkcji): `generate-trip-plan` v4 i `place-details` v4 są wdrożone (R5 potwierdzone — doc nieaktualny); ta zmiana jeszcze nie jest wdrożona.
- Krok 9 (2026-11-18): niepotrzebny (P4 = a, P5 = a).
- Krok 10 (2026-11-18): `backend.md` (`generate-trip-plan`: wyszukiwanie miast, grupy, limity, maski, 80 s, `cityIata`/`cityPlaceId`; obie funkcje oznaczone jako wdrożone v4, zmiany tej gałęzi jeszcze nie), `shared.md` (`GoogleCity*`, `PlanCitySchema.kind`, unia dnia, nowe stałe), `flows/features/ai-trip-plan.md` (120 s, miasta z Google, „Dzień wolny”, „Miasto niedostępne”), `decisions.md` (wpis 2026-11-17…18: D1, D2, P*), `known-limitations.md` (R1, R2, R3, R4, R7, antypołudnik, odstęp tylko dla miast Google, brak `deno check`). `frontend.md` bez zmian (nie opisuje treści `PlanResult`). Grep nieaktualnych opisów (`large`, `MAX_PLAN_CITIES = 3`, „one Nearby Search per city”, 60 s / 40 s): czysto. **`prompts/plan-day-change/plan.md` nie ma na tej gałęzi** (jest na `feature/plan-day-change`); korekta zgodnie z sekcją „Co musi się zmienić…” przechodzi do sesji `plan-day-change` przy rebase na tę gałąź.
- Krok 11 — weryfikacja końcowa (2026-11-18): verifier Sonnet 5.5 na `d9d5178..HEAD` (33 pliki) + CodeRabbit (baza `feature/plan-timeline`) → **PASS** · suite 225/4508 ✓, typecheck ✓, lint ✓ · CodeRabbit 5 uwag: 2 odrzucone (odczyt dnia z `cityPlaceId` — działa; `fieldMask` — jedyne wywołanie go podaje), 2 = znane ryzyko R7 (`locality` w Text Search niesprawdzone na prawdziwym API, bezpieczny fallback), 1 drobna (antypołudnik, zapisane w `known-limitations.md`) · otwarte: wdrożenie `generate-trip-plan`, `cve-auditor`, tester na emulatorze, push/PR — czekają na zgodę Kacpra.
- Wdrożenie (2026-11-18, Kacper: „Tak, wdrażaj”): `generate-trip-plan` przez `supabase functions deploy --use-api --yes` → v5 ACTIVE; bez sesji 401. `deno check` dalej nie uruchomiony.
- Audyt CVE (2026-11-18): agenta `cve-auditor` nie ma w tej gałęzi; Kacper (przez sesję-koordynatora): „Użyć definicji z gałęzi” → instrukcje z `chore/cve-auditor:.claude/agents/CveAuditor.md` (commit 1daba65) jako brief dla agenta `general-purpose`, Opus 5.5, effort low; pliku nie kopiujemy. Wynik: **VULNERABLE** — `pnpm audit` 25 uwag; **EXISTS: GHSA-mrhx-c7xc-m3w5, zod 4.6.5 (high, brak pamięci przy bardzo dużej tablicy bez `.max()`), poprawka 4.6.6** — zależność aplikacji i Edge Functions (`npm:zod@^4.6.5`, bez `deno.lock`, więc wersja we wdrożonych funkcjach niepotwierdzona). NOT AFFECTED (tylko narzędzia dev/CLI): picomatch, node-forge (19 uwag przez `@expo/cli`), glob, minimatch. Niesprawdzone: `npm:@supabase/supabase-js` w OSV. Tester wstrzymany do decyzji Kacpra.
- zod (2026-11-18, Kacper: „Najpierw podbij zod”): `package.json` `^4.6.6` (zainstalowane 4.6.7, jedna wersja w drzewie), `pnpm-lock.yaml` (tylko wpisy zod), `npm:zod@^4.6.6` w `deno.json` czterech funkcji (`recommend-places`, `generate-trip-plan`, `place-details`, `delete-account`), nowy test `src/schemas/__tests__/zod-version.test.ts` (wersja ≥ 4.6.6) · red: 4.6.5 → green 4.6.7 · suite 226/4509 ✓, typecheck ✓, lint ✓ · `pnpm audit`: GHSA-mrhx-c7xc-m3w5 zniknęło, zostaje 24 uwag tylko w narzędziach dev/CLI (node-forge itd.) · verifier PASS · wdrożone funkcje mają jeszcze stare `deno.json` — ponowne wdrożenie czterech funkcji za zgodą Kacpra.
- Ponowne wdrożenie (2026-11-18, Kacper: „Tak, wszystkie 4”): `recommend-places` v10, `generate-trip-plan` v6, `place-details` v5, `delete-account` v8, wszystkie ACTIVE, bez sesji 401.
- Audyt CVE po podbiciu zod (2026-11-18, pełny, brief z `1daba65:.claude/agents/CveAuditor.md`): **CLEAN** — `pnpm audit` 24 uwagi, wszystkie NOT AFFECTED (tylko narzędzia dev/CLI: node-forge przez `@expo/cli`, picomatch, glob, minimatch); Edge Functions: `npm:zod@^4.6.6` i `npm:@supabase/supabase-js@^2.117.2` bez uwag w OSV (sprawdzone najniższe wersje zakresów; bez `deno.lock` faktyczna wersja przy wdrożeniu niesprawdzona); niesprawdzone: CLI `supabase`, zależności natywne.
- Decyzje Kacpra (2026-11-18): tester — „Gotowe, zgoda na 2” (emulator, konto, drugie konto członka, 2 generowania z limitu 3); `deno check` — „Zainstaluj Deno”; gałąź PR — „fix/plan-nearby-cities”; korekta `prompts/plan-day-change/plan.md` — „Zostaw dla tamtej sesji” (robi ją sesja `plan-day-change` przy rebase).
- `deno check` (2026-11-18): Deno 2.9.8 zainstalowane przez winget; `deno check --config deno.json index.ts` dla `generate-trip-plan`, `recommend-places`, `place-details`, `delete-account` → wszystkie exit 0 (rozwiązane: zod 4.6.7, supabase-js 2.119.0). Wygenerowane przy tym `deno.lock` usunięte (poza zakresem). Wpis o braku `deno check` usunięty z `known-limitations.md`.
- Tester — przygotowanie (2026-11-18): mobile-mcp nie działa („mobilecli is not available”); Kacper: „Tester przez adb” (odstępstwo od `Tester.md`). Metro przełączone z głównego checkoutu na ten worktree (Kacper: „Tak, przełącz”); `.env` skopiowany do worktree (gitignored); aplikacja w buildzie deweloperskim `com.anonymous.traveling` (Expo Go nie ma `ExpoSQLite`).
- Tester (2026-11-18, Pixel_10a `emulator-5556`, adb; `emulator-5554` zajęty przez sesję `home-spend-summary`; Kacper: „Drugi emulator”, „Tester tworzy trip”). Konto testowe bez podróży → tester założył „Warsaw → Jakarta” 15.07–4.08.2027 (21 dni), bez współpodróżnych (odstępstwo od briefu). Generowania: 2 z 2.
  - **Scenariusz 1 (`nearby` 200 km, 21 dni): FAIL** — wszystkie 21 dni „Jakarta”, brak Bandungu/Karawangu i innych miast. Dzień 21 pusty → „Free day — rest or explore on your own.”; bez „Brak miejsc”, bez „Miasto niedostępne”, bez timeoutu (~30 s). Logi Supabase 14:40–14:46 UTC: 2 × `POST generate-trip-plan` 200, **brak `city_search_failed`** → Text Search nie rzucił błędu, ale nie dał żadnego miasta do wyboru (puste `places` albo nic w promieniu/odstępie). Najpewniej R7 („`includedType` does not apply to geopolitical queries”) — niepotwierdzone bez prawdziwej odpowiedzi Google.
  - Scenariusz 2 (`city_only`, 21 dni): PASS — same „Jakarta”, dzień 21 „Free day”.
  - Scenariusz 3 (stary plan z `cityIata`): nietestowalny (konto bez starych planów).
  - Scenariusz 4 (widok znajomego): wymaga drugiego konta — niezrobiony.
  - Scenariusz 5 (PL/EN, jasny/ciemny, font 1.3): PASS (PL jasny dzień 1 przy 1.3 bez zrzutu). Ustawienia przywrócone.
  - Uwagi dev-only: toast „configured linking in multiple places”, LogBox „multiple navigation containers…” po zmianie języka; raz data lotu wpisana 07/15 dała 14 lip (niepowtórzone).
- Tester (2026-11-18, wcześniej): **nie uruchomiony** — brak urządzenia (mobile-mcp: „mobilecli is not available”, `adb devices` puste; AVD `Medium_Phone_API_37.0` i `Pixel_10a` nie są uruchomione) i brak zalogowanego konta testowego. Scenariusze 1–5 czekają na Kacpra (emulator + konto zalogowane na urządzeniu; drugie konto członka dla widoku znajomego; zgoda na 2 generowania z dziennego limitu 3).

## Ryzyka i otwarte pytania
- **P1. Ile miast i ile wyszukiwań w zależności od liczby dni?**
  - (a) **Rekomendacja:**
    - miasta razem z celem: `min(6, max(3, ceil(dni / 4)))`, czyli 7 dni → 3, 14 → 4, 21 → 6;
    - wyszukiwania na miasto: ≤ 3 dni → 1 wspólne (jak dziś), dłużej → 1 na grupę z zainteresowań (≤ 5: jedzenie, muzea, natura, życie nocne, inne);
    - twardy limit `MAX_PLACES_CALLS_PER_PLAN = 25` (1 wyszukiwanie miast + ≤ 24 Nearby Search);
    - po przekroczeniu cel dostaje wszystkie grupy, a dalsze miasta grupy w kolejności jedzenie → muzea → natura → życie nocne → inne;
    - Dżakarta, 21 dni, 4 grupy: 1 + 6×4 = 25 wywołań.
  - (b) Taniej: maks. 4 miasta i limit 15 wywołań.
  - (c) Hojniej: maks. 8 miast i limit 40 wywołań.
  - Koszt: obecna maska (`rating`, `userRatingCount`, `photos`) robi z każdego Nearby Search SKU **Enterprise** (D7 z 2026-11-07). Cenę na 1000 wywołań trzeba sprawdzić w cenniku Google w kroku 2. Przy 25 wywołaniach i 3 planach dziennie na użytkownika to realny koszt.
- **P2. Tańsza maska dla planu?** Plan nie używa zdjęć ani ocen.
  - (a) **Rekomendacja:** osobna `PLAN_NEARBY_FIELD_MASK` bez `photos`/`rating`/`userRatingCount`. Prawdopodobnie SKU Pro zamiast Enterprise (do weryfikacji w kroku 2). Dochodzi parametr maski w porcie `nearbySearch`.
  - (b) Zostawić wspólną maskę.
  - Limit kandydatów dla Gemini: rekomendacja `min(200, dni × 8)`, przycinane po równo z każdej listy (miasto, grupa).
- **P3. Które miasta z Google wybrać, gdy jest ich więcej niż limit?** Najbliższe mogą wypełnić limit przedmieściami (Bekasi, Depok, Tangerang) zamiast Bandungu.
  - (a) **Rekomendacja:** kolejność Google (trafność) z odstępem ≥ 40 km. Do sprawdzenia na nagranym wyniku dla Dżakarty w kroku 2. Jeśli Bandung nie wejdzie — powrót z pytaniem.
  - (b) Najbliższe najpierw, z odstępem ≥ 40 km.
  - (c) Rozłożone po odległości (np. co najmniej jedno miasto w drugiej połowie promienia).
- **P4. Czy organizator widzi i wybiera znalezione miasta w kreatorze przed generowaniem?**
  - (a) **Rekomendacja:** nie. Serwer wybiera sam, a miasta widać w planie (minimalny zakres, bez nowego endpointu i bez dodatkowego wywołania Places).
  - (b) Nowy krok kreatora z listą miast do odznaczenia: osobny endpoint/Edge Function, więcej kosztu i UI.
  - (c) Jak (a) + podpowiedź pod promieniem „Miasta w pobliżu znajdziemy sami”.
- **P5. Co z ręcznym wyborem „własnych miast” (lotniska, ≤ 2)?**
  - (a) **Rekomendacja:** zostaje bez zmian. Wybrane miasta mają pierwszeństwo i liczą się do limitu miast.
  - (b) Usunąć krok przy `nearby` (zostaje przy `city_only`).
  - (c) Zamienić na wyszukiwarkę miast Google (nowy endpoint autouzupełniania, koszt).
- **P6. Limity czasu.** Dziś: aplikacja 60 s, Places 10 s, Gemini 40 s. Po zmianie Places to dwa etapy po kolei (miasta, potem równoległe wyszukiwania): do 20 s. Przy 21+ dniach Gemini musi zwrócić ok. 105 pozycji; po D4 z `plan-day-change` (opisy 350 znaków) to ok. 10k+ tokenów wyjścia, co może nie zmieścić się w 40 s.
  - (a) **Rekomendacja:** Places 2 × 10 s, Gemini 40 → 80 s, aplikacja 60 → 120 s. Pod warunkiem, że limit czasu Edge Function na Supabase na to pozwala (z pamięci 150 s na darmowym planie, do weryfikacji w kroku 6). Komunikaty `PlanGenerating` bez zmian.
  - (b) Zostawić 60 s i ograniczyć wyjście (krótsze `reason` przy > 14 dniach, mniej kandydatów).
  - (c) Dzielić Gemini na równoległe kawałki (np. po tygodniu): najpewniejsze czasowo, ale dużo więcej kodu. Odłożone do osobnego planu, jeśli (a) nie wystarczy w pomiarze.
  - Do ustalenia też limit tokenów wyjścia Gemini (`maxOutputTokens`, domyślny do sprawdzenia w dokumentacji).
- **P7. „Dzień wolny”: tekst PL/EN i zachowanie AI.**
  - (a) **Rekomendacja:** jeden tekst w miejscu listy: „Dzień wolny — odpocznij albo odkrywaj na własną rękę.” / „Free day — rest or explore on your own.”. Prompt bez zmian (już pozwala zostawić dzień pusty).
  - (b) Nagłówek „Dzień wolny” / „Free day” + podpis „Nie znaleźliśmy więcej miejsc na ten dzień.” / „We couldn't find more places for this day.”.
  - (c) Jak (a) + zasada w prompcie, że przy braku kandydatów AI ma celowo zostawiać całe dni wolne zamiast rozsmarowywać po 1 miejscu.
  - Ikona/ilustracja: rekomendacja bez (design-context nie ma tego wzoru).
- **P8. Błąd wyszukiwania miast (Google nie odpowiada).**
  - (a) **Rekomendacja:** plan powstaje z samych miast lotniskowych (jak dziś przy `city_only` + przylot/wylot), bez błędu.
  - (b) Błąd `upstream_failed` ze zwrotem limitu (jak przy błędzie Nearby Search).
- **P9. Nazwa miasta, gdy `place-details` nie zwróci miasta z Google** (pojedynczy błąd).
  - (a) **Rekomendacja:** nagłówek „Miasto niedostępne” / „City unavailable” (jak „Miejsce niedostępne”).
  - (b) Ukryć nagłówek miasta.
- **P10. Nagranie fixture'u Text Search dla Dżakarty** (testy działają bez sieci; potrzebna prawdziwa odpowiedź raz, z kluczem Places).
  - (a) **Rekomendacja:** Kacper nagrywa sam (curl z kluczem) i podaje plik.
  - (b) Fixture ręcznie napisany według dokumentacji. Przy nim P3 (a) zostaje niesprawdzone na prawdziwych danych.
  - **Decyzja (Kacper, 2026-11-18): zmiana z (a) na (b).** Dwa nagrania `curl` się nie udały (403 bez klucza, potem 400). Kacper: „Nie dziala narazie wpisz dane recznie”. Fixture pisze orchestrator według dokumentacji Text Search (New), tylko pola z maski `CITY_FIELD_MASK`, prawdziwe współrzędne miejscowości. Ryzyko: R7.
- **P11. Baza gałęzi `fix/plan-nearby-cities`.**
  - (a) **Rekomendacja:** od `feature/plan-timeline` (obecny `PlanResult`). Potem `feature/plan-day-change` rebase na tę gałąź. Mały konflikt w `trip-plan.ts` z jej krokiem 1.
  - (b) Od `feature/plan-day-change` (z jej krokiem 1 w historii).
  - (c) Od `main`, jeśli `plan-timeline` jest już zmergowany.
- **P12. Stare plany:**
  - (a) **Rekomendacja:** zostawić. `cityIata` to dalej poprawny wariant, bez migracji. Puste dni starych planów od razu pokażą „dzień wolny”.
  - (b) Pokazać w starych planach zachętę „Ułóż ponownie, aby dostać więcej miast”.
- **R1.** Miasta z Google nie mają populacji ani „ważności”. Jakość wyboru zależy od rankingu Text Search (P3). Wynik trzeba obejrzeć na nagranym fixture'ze.
- **R2.** Odległości są liczone od współrzędnych lotniska celu (CGK leży ok. 20 km od centrum Dżakarty). Miasta przy granicy promienia mogą wypaść lub wejść niezgodnie z intuicją. Zapis w `known-limitations.md`.
- **R3.** Prostokąt dla 300 km na dużych szerokościach geograficznych jest szeroki. Filtr haversine to naprawia, ale przy limicie 20 wyników (lub 60 z paginacją, do weryfikacji) część miast w kole może się nie zmieścić.
- **R4.** Nawet przy limicie 25 wywołań mała miejscowość może dać mało miejsc, więc „dni wolne” mogą zostać. D2 to akceptuje.
- **R5.** `docs/architecture/backend.md` mówi, że `generate-trip-plan` i `place-details` są „not deployed yet”, a Kacper testował plan na telefonie. Doc jest prawdopodobnie nieaktualny; do poprawy w kroku 10 po sprawdzeniu.
- **R7.** Fixture jest napisany ręcznie (P10 (b)). Czy `includedType: "locality"` ze `strictTypeFiltering: true` naprawdę zwraca Bandung i Karawang dla prostokąta wokół Dżakarty (i czy nie zablokuje tego uwaga „does not apply to geopolitical queries”), da się sprawdzić tylko na prawdziwych danych: test na emulatorze po wdrożeniu albo późniejsze nagranie. Do tego czasu P3 (a) i R1 są niesprawdzone.
- **R6.** Szczegóły API Google w tym planie (endpoint, `includedType: locality`, prostokąt, maska, SKU, limit 50 km w Nearby Search, ceny, przechowywanie współrzędnych, limit czasu Edge Function) są **z pamięci**. Weryfikacja w krokach 2 i 6 przed kodem.
- Wznowienie (2026-11-28, sesja z planu `pro-limits-and-cities`, P6: najpierw ta gałąź): logi `function_logs` z 18.11 14:00–15:30 UTC — `generate-trip-plan` v6 uruchomione 2 razy (14:40, 14:45), tylko wpisy boot/shutdown, **bez `city_search_failed`** (ani `warn`, ani `error`). Google odpowiedział więc poprawnym JSON-em, ale plan nie użył żadnego miasta z okolicy; przyczyny nie widać → krok 12. Przy okazji: `main` ma w `src/lib/__tests__/fixtures/city-search-jakarta.json` stronę błędu Google 400 (HTML, przypadkiem w d688750); przy merge zostaje wersja z tej gałęzi. Merge z `main` ma konflikty w docs, `pnpm-lock.yaml` i tym pliku.
- Krok 12 — kod (2026-11-28): testy w `handler.test.ts` (red ✓: nearby — oczekiwany 1 wpis `city_search_result`, otrzymane `[]`; testy `city_only` i nieudanego wyszukiwania sprawdzają brak wpisu, więc zielone także przed zmianą) · `handler.ts`: flaga `citySearchOk` po udanym `parseCitySearch`, po `validateGeneratedPlan` jeden `console.log('city_search_result', { returned, candidates, used })`; `candidates` = miasta `kind: 'place'` (enum `['airport','place']`), `used` = różne `cityPlaceId` · green ✓ (226/4512, typecheck, lint, `deno check`) · verifier PASS (Haiku; mutacje: `cities.length` → 6 zamiast 5, `days.length` → 21 zamiast 1, obie czerwone; plik przywrócony co do bajtu) · skill: test-driven-development · uwagi kosmetyczne: komentarz w handlerze mówi o diagnozie, choć wpis zostaje na stałe; brak spacji w `=() =>` w teście · `deno.lock` wygenerowany przez `deno check` nie jest commitowany. **Czeka:** deploy v7 za zgodą Kacpra i 1 generowanie.
- Krok 12 — deploy (2026-11-28, Kacper: „Odpaliłem Ci telefon, chciałbym żebyś to przetestował”, w odpowiedzi na prośbę o zgodę na deploy): `generate-trip-plan` v7 ACTIVE (`supabase functions deploy --use-api`). W tle: cve-auditor (pełny), verifier Sonnet 5.5 high + CodeRabbit dla tej gałęzi i dla `feature/pro-limits-and-cities` (prośba Kacpra). Tester po audycie. Uwaga z listy funkcji: `extract-ticket` (z `main`, PR #48) nie jest wdrożona na produkcji.
- Przegląd całej gałęzi (2026-11-28, prośba Kacpra; verifier Sonnet 5.5 high + CodeRabbit, 40 plików, 3 uwagi: 1 potwierdzona — antypołudnik, już w `known-limitations.md`; 2 odrzucone): **FAIL** wyłącznie przez scenariusz 1 (miasta w pobliżu na prawdziwym Google) · 4512 testów, typecheck, lint ✓ · CVE: CLEAN. Hipotezy (od najbardziej prawdopodobnej): (1) `strictTypeFiltering` według dokumentacji Google nie działa dla zapytań geopolitycznych (`locality`) → `{}` albo przypadkowe miejsca; (2) 20 wyników bez paginacji wypełniają przedmieścia Dżakarty < 40 km od CGK, a Bandung/Karawang mogą mieć typ `administrative_area_level_2`; (3) Gemini ignoruje miasta — mało prawdopodobne. Drobne: `backend.md` mówi o v4; `parseCitySearch` nie sprawdza `'locality'` w `types`; długie `ChIJ…` w `cityId` bez listy dozwolonych w schemacie Gemini. Merge z `main`: `pnpm-lock.yaml` odtworzyć `pnpm install`, fixture wziąć z tej gałęzi.
- Tester (2026-11-28, `emulator-5554`, mobile-mcp działa; Metro z tego worktree; konto „baxton”; podróż „Warsaw → Jakarta” 15.07–10.08.2027, 27 dni, 2 osoby): build PASS (bundle 200, bez błędów) · **scenariusz `nearby` 200 km: FAIL** — wszystkie 27 dni „Jakarta”, generowanie ok. 35 s (start 10:41:48Z) · stary zapisany plan otwierał się (format nieznany; zastąpiony nowym) · przejście po aplikacji PASS (PL/EN, font 1.3, brak surowych kluczy i crashy) · offline PASS · poza zakresem: motyw „Ciemny” nie stosuje się po starcie / zmianie konfiguracji (major), licznik „Pozostałe wyszukiwania” w Odkryj spadał bez kliknięcia, etykieta dostępności `discover-error` = „Finding places”.
- **Diagnoza (krok 12), `function_logs` v7 10:42:21Z: `city_search_result { returned: 0, candidates: 0, used: 0 }`** → Google Text Search (`textQuery: 'city'`, `includedType: 'locality'`, `strictTypeFiltering: true`, prostokąt) nie zwraca żadnego miasta. Filtr i Gemini nie są przyczyną. Krok 12 [x]. Poprawka zapytania = nowy krok, decyzja Kacpra.
- Krok 13 — wybór (2026-11-28): dokumentacja Google sprawdzona (cytaty w kroku 13); warianty: pierścień Nearby Search (rek.), Gemini podaje + Google sprawdza, Text Search bez filtra. Kacper: „Nearby Search pierścień”.
- Krok 13 — kod (2026-11-28): `buildCitySearchBodies` (1/6/9/9 kół dla 50/100/200/300 km), `parseCitySearches` (round-robin, dedupe), port `places:searchNearby`, handler `Promise.all`, `MAX_PLACES_CALLS_PER_PLAN` 33 · TDD: implementer napisał kod przed testami; czerwień potwierdzona po fakcie: nowe testy na kodzie z HEAD 14 failed / 118 (`buildCitySearchBodies is not a function`, `parseCitySearches is not a function`); mutacje verifiera: pierścień 0,5R → 6 failed, bez round-robin → 1 failed · suite 226/4515 ✓, typecheck ✓, lint ✓, `deno check` ✓ · verifier: kod zgodny ze specyfikacją, FAIL tylko proceduralny (kolejność TDD) · uwagi niebl.: 9 wyszukiwań miast także przy 2–3 dniach; test antypołudnika słaby; luki pierścienia do `known-limitations.md`.
- Krok 13 — decyzje (2026-11-28): Kacper: „Powtórz test-first” → kod i testy cofnięte, krok wykonywany od nowa (najpierw testy); deploy v8 po zielonym kroku: „Tak, wdrażaj”.
- Krok 13 — powtórka test-first (2026-11-28): red przed kodem produkcyjnym (`git diff --stat` tylko testy): `buildCitySearchBodies is not a function` (5), `parseCitySearches is not a function` (4), handler `Expected length: 9 / Received length: 1`, limit `33` vs `25`, port `places:searchNearby` vs `places:searchText` → green · suite 226/4515 ✓ (`--maxWorkers=2`), typecheck ✓, lint ✓, `deno check` ✓ · verifier PASS (red odtworzony: 15 failed; mutacja antypołudnika → czerwony) · uwagi niebl.: nieaktualne komentarze `src/schemas/place.ts:15` („Text Search”) i `handler.ts:49`; 9 wyszukiwań miast także przy podróżach 2–3-dniowych (koszt); docs do aktualizacji przed PR.
- Krok 13 — deploy (2026-11-28, Kacper: „Tak, wdrażaj”): `generate-trip-plan` v8 (`--project-ref`, `--use-api`) „Deployed Functions.”. Generowanie: Kacper wybrał „Tester na emulatorze” → razem ze scenariuszami kroku 11 po merge (różnice `main` w plikach funkcji: tylko `deno.json` zod ^4.6.6 i `.max()` w `RecommendPlacesRequestSchema` — bez wpływu na wdrożone zachowanie).
- Merge z `origin/main` (2026-11-28): konflikty w `backend.md`, `decisions.md`, `flows/features/ai-trip-plan.md`, `shared.md` (połączone: treść `main` + zmiany tej gałęzi, od razu opis pierścienia Nearby Search, limit 33, v8), `pnpm-lock.yaml` (z `main`, potem `pnpm install`), fixture `city-search-jakarta.json` z tej gałęzi; `known-limitations.md`: wpis R7/prostokąt zastąpiony lukami pierścienia i kosztem 9 wyszukiwań · suite 246/4861 ✓ (`--maxWorkers=2`), typecheck ✓, lint ✓ · CVE (pełny, `cve-auditor`): CLEAN — 23 uwagi tylko w narzędziach dev (node-forge przez `@expo/cli`, glob, minimatch); Edge Functions bez uwag w OSV.
- Tester (2026-11-28, `emulator-5554` Medium_Phone_API_37.0, dev build, Metro z tego worktree; konto „baxton”, „Warsaw → Jakarta” 27 dni, 2 osoby; generowania 2 z 2):
  - Scenariusz 1 (`nearby` 200 km): **miasta z Google są** — 6 nagłówków: Jakarta (dni 1–6, 27), Muaratjilamaja (7–10, miejsca w Karawangu), Batujajar (11–15, miejsca w Bandungu), Cigarung (16–19, Sukabumi), Muarabinuangeun (20–23, Lebak/Pandeglang), Bojong Kidul (24–26, Serang); ok. 40 s; brak pustych dni i „Miasto niedostępne”. `function_logs` 15:56:34Z: **`city_search_result { returned: 106, candidates: 5, used: 5 }`**. **Ale** nagłówki to małe wsie/dzielnice, nie Bandung/Karawang/Bogor (POPULARITY w kole 50 km nie oznacza największej miejscowości; pierwszy wynik każdego koła wygrywa przez odstęp 40 km).
  - Scenariusz 2 (`city_only`): PASS (27 × Jakarta, < 60 s).
  - Scenariusz 3 (PL/EN, jasny, font 1.3): nagłówek Jakarta PASS; „Dzień wolny” niewidoczny (brak pustego dnia) — nietestowalny.
  - Scenariusz 4 (stary plan „TEST Lizbona”): otwiera się, PASS (rodzaj dnia w bazie niesprawdzony).
  - Scenariusz 5 (widok znajomego): nietestowalny (brak drugiego konta).
  - Poza zakresem: LogBox „Cannot find native module 'ExpoCamera'” w dev buildzie (`BoardingPassScanner` z `main`; dev client do przebudowania).
  - Metro i emulator zamknięte po teście.
- Krok 14 — akceptacja (2026-11-28): Kacper: „Akceptuję” (z deployem v9, testerem z 1 generowaniem i PR).
- Krok 14 — kod (2026-11-28): `CityPickSchema`, `MAX_PICKED_CITIES` = 10; `cityPickList` (promień, ≥ 40 km od miast lotniskowych, bez wzajemnego odstępu, ≤ 60, id `C1…Cn`, bez id Google), `pickNearbyCities`; `buildCityPickInstruction` (bez nazw) / `buildCityPickData`; port `pickCitiesWithGemini` (15 s, `thinkingLevel: low`, schemat z Zod; wspólny helper `gemini()` z `generateWithGemini`); handler: fallback `city_pick_failed` → kolejność Google; `picked` w logu · red przed kodem: 16 failed / 115 → green · suite 246/4887 ✓ (`--maxWorkers=2`), typecheck ✓, lint ✓, `deno check` ✓ · verifier PASS (red odtworzony 16 failed; mutacja „kolejność Google zamiast Gemini” → 3 failed) · uwagi niebl.: długie linie w testach.
- Krok 14 — deploy i tester (2026-11-28): `generate-trip-plan` v9 wdrożona; CVE ponownie CLEAN (bez zmian zależności); tester 16:42:56Z: **zablokowany limitem** „You've used today's plan limit (3)” — dzienny limit konta testowego zużyty (10:41, 15:56, 15:59 UTC). Metro i emulator zamknięte.
- Merge z `origin/main` (2026-12-01): bez konfliktów (12 plików z `main`: ekran PRO welcome, `SettingsScreen`, i18n; `pnpm-lock.yaml` bez zmian) · nieaktualny wygenerowany `.expo/types/router.d.ts` (gitignored) dawał błąd typów `/pro-welcome` — skopiowany z głównego checkoutu (ten sam zestaw tras) · suite 247/4902 ✓ (`--maxWorkers=2`), typecheck ✓, lint ✓, `deno check` ✓. Logi v9 z 2026-12-01 20:33 i 20:35 UTC: `city_search_result { returned: 108, picked: 10, candidates: 5, used: 5 }`, plan Dżakarty (27 dni) zapisany z dniami `cityPlaceId`.
- CVE (2026-12-01, pełny, `cve-auditor`): CLEAN dla aplikacji i Edge Functions (OSV `{}`). 30 uwag `pnpm audit`, wszystkie w narzędziach dev/build; 7 nowych od 28.11: cross-spawn 7.0.6 (critical, przez `@expo/spawn-async`), ws 7.5.13/8.22.0 (high, dev server), terser, glob, minimatch, node-forge. Do decyzji Kacpra poza tym zadaniem: bump Expo albo `pnpm` overrides.
- Tester (2026-12-01, `emulator-5554`, dev build; Metro z worktree na **8082**, bo 8081 zajmował Metro z głównego checkoutu `feature/alpine-redesign`): **scenariusz 1 FAIL** — plan „Warsaw → Jakarta” (zapisany przez v9 20:38 UTC) pokazuje „Nie udało się wczytać planu.”, generowanie nie wykonane (0/1; w stanie błędu brak „Ułóż ponownie”) · stary plan „TEST Lizbona” PASS · PL/EN, jasny, font 1.3 PASS (na Lizbonie, ustawienia przywrócone) · widok znajomego: tylko stan „Organizator nie ułożył jeszcze planu.”. **Diagnoza orchestratora:** wiersz `trip_plans` w bazie jest poprawny dla schematu tej gałęzi (dni 1–7 i 27 `cityIata: CGK`, dni 8–26 `cityPlaceId`, `reason` ≤ 73 znaki, osoby `owner`/uuid); tymczasowy test `TripPlanSchema.safeParse` na tym kształcie (z `createdAt` w formacie PostgREST) przechodzi (plik usunięty). Najprawdopodobniej aplikacja wykonywała bundle ze starym schematem (Metro `feature/alpine-redesign` na 8081), a nie z tego worktree — test do powtórzenia z pewnym bundlem.
- Merge z `origin/main` (2026-12-03, 111 commitów z `main`): jeden konflikt w `src/features/plan/PlanResult.tsx` — zostaje układ `main` (Alpine, nagłówek „Dzień N · data · Miasto” w jednym h3) z logiką tej gałęzi (nazwa z `places[cityPlaceId]` albo `cityUnknown`, `freeDay`); 2 asercje nagłówka (`PlanResult.test.tsx`, `PlanSide.test.tsx`) zmienione na `/· Miasto$/` (zmiana tekstu nagłówka w `main`), `travellerCount` usunięty z jednego testu (usunięty z Props w `main`) · suite 267/5607 ✓ (`--maxWorkers=2`), typecheck ✓, lint ✓, `deno check` ✓ · pliki funkcji `generate-trip-plan` bez zmian po merge → bez ponownego wdrożenia (produkcja zostaje na v9).
- Krok 11 — weryfikacja końcowa (2026-12-03): verifier Sonnet 5.5 medium + CodeRabbit (35 plików, 4 uwagi) → **PASS**. Potwierdzone drobne: luka między kołem 50 km a pierścieniem 0,6R (już w `known-limitations.md`); przy round-robin miejsce zwrócone przez dwie listy trafia do miasta, którego lista dojdzie pierwsza. Odrzucone: sumowanie limitów czasu (budżet 115 s, realnie ~40–60 s); pytanie o plan Dżakarty (rozstrzygnął tester).
- CVE (2026-12-03, pełny, `cve-auditor`): CLEAN — zależności identyczne z `main`; 30 uwag `pnpm audit` tylko w narzędziach dev/build (bez zmian od 01.12); Edge Functions bez uwag w OSV.
- Tester (2026-12-03, `emulator-5554`): stary dev build nie miał natywnego `expo-linear-gradient` (dodany w `main`, 42f9f44) → czerwony ekran; Kacper: „Odinstaluj i zaloguję się” → nowy debug build `com.baxton.traveling` z tego worktree (`expo run:android`), Metro z worktree na 8082 (`debug_http_host`); to potwierdza przyczynę z 01.12 (bundle z innego checkoutu). Wyniki: oba plany „Warsaw → Jakarta” (13 i 27 dni, dni `cityIata` + `cityPlaceId`) otwierają się, nagłówki z miastami (Bogor, Serang, Karawang, Cilegon…), bez „Miasto niedostępne” — **PASS**; nowe generowanie `nearby` 200 km (1 z 3) ~60 s, plan z Cilegonem — **PASS**; stary plan „TEST Lizbona” — **PASS**; PL/EN — **PASS**. Niesprawdzone na urządzeniu: tekst „Dzień wolny” (brak pustego dnia; pokryty testami). Poza zakresem: podróż 15.07–10.08.2027 jest w szufladzie w sekcji „Past”.
- Poprawki CodeRabbit PR #59 (2026-12-13, Kacper: warianty 1A + 2A):
  - `supabase/functions/replan-day/ports.ts`: wyeksportowano `REPLAN_GEMINI_TIMEOUT_MS = 40_000` (i `REVENUECAT_TIMEOUT_MS = 5_000`) i jawnie przekazano `timeoutMs: REPLAN_GEMINI_TIMEOUT_MS` do `generateJsonWithGemini(...)`, żeby `replan-day` nie dziedziczył `80 s` z `generate-trip-plan`.
  - `src/features/plan/PlanResult.tsx` + `src/i18n/locales/{en,pl}.json`: przycisk zmiany planu dnia (`onOpenReplan`) wyświetlany tylko dla dni z `cityIata`; dla dzisiejszego dnia z `cityPlaceId` pokazywany jest dyskretny komunikat `plan.replan.unavailableNearbyCity` (ograniczenie dopisane do `docs/architecture/known-limitations.md`).
  - Uwaga #1 (limit 120 s / późny zapis planu): obsłużona osobnym commitem `664c107` od `coderabbitai[bot]` (`recoverSavedPlan` z 30-sekundowym pollingiem w `useGenerateTripPlan.ts` i `TripPlanTimeoutError` w `src/data/trip-plan.ts`, bez redeployu `generate-trip-plan` v9).
