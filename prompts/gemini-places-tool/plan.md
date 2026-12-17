# Plan: narzędzie Google Places dla Gemini (natywny function calling)

Status: zrobione (zaakceptowany przez Kacpra 2026-12-17). Realizacja w osobnej sesji na gałęzi `feature/gemini-places-tool`.

## Decyzje

- **D1 (2026-12-17):** narzędzie **uzupełnia** pulę startową (kroki 1–3 zostają, pula mniejsza). Plan powstaje zawsze, nawet gdy narzędzie zawiedzie.
- **D2 (2026-12-17):** teraz tylko `generate-trip-plan`. `replan-day` dostanie narzędzie w osobnym planie.
- **D3 (2026-12-17):** Places `searchText` z limitem **8 wywołań narzędzia na plan** (najwyżej 3 rundy, 4 wywołania na rundę), wąska maska pól.
- **D5 (2026-12-17):** maska pól `search_places` = pola Pro z `PLAN_NEARBY_FIELD_MASK` plus `rating`, `priceLevel`, `currentOpeningHours.openNow` (SKU Enterprise). Wyjątek od P2 tylko dla narzędzia (zgodne z D4, koszt przy 8 wywołaniach to grosze). Nearby dla puli startowej zostaje na Pro.
- **D6 (2026-12-17):** znalezisko cve-auditora (EXISTS, średnie): celowa porażka po zużyciu quoty zwraca ją (D9 z ai-trip-plan), a Google i Gemini są już opłacone, i narzędzie podnosi koszt jednej próby. Kacper wybrał wariant A: PR bez zmian w logice, problem opisany w `docs/architecture/known-limitations.md` jako osobne zadanie (możliwe poprawki: niezwracany dzienny limit prób albo brak zwrotu po wywołaniu Google/Gemini).
- **Uwaga techniczna (2026-12-17, dokumentacja Places):** `places:searchText` przyjmuje w `locationRestriction` tylko prostokąt, więc serwer liczy prostokąt opisany na kole `SEARCH_RADIUS_METERS` wokół miasta. `includedType` przyjmuje jeden typ: pierwszy z `INTEREST_PLACE_TYPES[interest]`, bez `strictTypeFiltering`.
- **D4 (2026-12-17):** cel: większy kontekst dla Gemini i lepsze plany dopasowane do zainteresowań każdej osoby. To najważniejszy priorytet w tej części aplikacji.

## Zrozumienie

Dziś `generate-trip-plan` działa w trzech krokach bez narzędzi:
1. Places `searchNearby` szuka miast przy celu podróży (`citySearch`).
2. Krótkie wywołanie Gemini wybiera miasta (`pickCitiesWithGemini`, `CityPickSchema`).
3. Równoległe Nearby Search po typach z zainteresowań (`INTEREST_PLACE_TYPES`) dają listę kandydatów. Gemini dostaje ją jednym strzałem i zwraca `GeneratedPlanSchema`, a handler sprawdza, czy każde `placeId` jest na liście.

Plan już używa prawdziwych miejsc, ale model widzi tylko to, co pobraliśmy z góry. Nie może dopytać o „nocny klub dla Ani” ani o „tanie śniadanie przy starym mieście”, jeśli nie trafiło to do puli. Celem jest dać modelowi narzędzie `search_places`, żeby sam dobierał zapytania pod zainteresowania konkretnych osób. Zasada „model nie wymyśla miejsc” zostaje: w planie może być tylko `placeId`, które zwróciło nasze narzędzie albo pula startowa.

Dokumentacja Gemini 3 (sprawdzona 2026-12-17): structured output (`responseJsonSchema`) działa razem z `functionDeclarations`. Każde `functionResponse` musi mieć `id` i `name` z odpowiadającego mu `functionCall`. Treść modelu z `thoughtSignature` trzeba odesłać w historii bez zmian.

## Podejście (rekomendacja)

**Narzędzie uzupełnia obecny przepływ, nie zastępuje go.** Kroki 1–3 zostają jako pula startowa (mniejsza, np. połowa obecnego limitu). Ostatnie wywołanie Gemini dostaje narzędzie i pętlę:

```
contents = [user: dane podróży + pula startowa]
for round in 1..MAX_TOOL_ROUNDS (3):
  res = Gemini(contents, tools=[search_places], responseJsonSchema=GeneratedPlan)
  calls = functionCall parts z res
  if calls puste -> koniec, tekst = JSON planu
  contents += res.candidates[0].content            // bez zmian, z thoughtSignature
  dla każdego call (maks. MAX_CALLS_PER_ROUND = 4, łącznie MAX_TOOL_CALLS = 8):
    args = SearchPlacesArgsSchema.safeParse(call.args)   // zły args -> functionResponse z błędem, nie wyjątek
    wynik = Places (searchText z locationRestriction na kole wybranego miasta)
    rejestr kandydatów += wynik
  contents += user: functionResponse[] (id, name, wynik), w tej samej kolejności
po limicie: ostatnie wywołanie z toolConfig.functionCallingConfig.mode = "NONE" -> wymuszony JSON
walidacja jak dziś: GeneratedPlanSchema + każde placeId w rejestrze (pula + wyniki narzędzia)
```

Lokalizacji nie podaje model. Dostaje `cityId` z listy miast z kroku 2 (enum), a współrzędne i promień bierze serwer. Dzięki temu model nie może szukać poza celem podróży ani zużywać Places na cudze zapytania.

## Schemat narzędzia (Zod, `src/schemas/trip-plan.ts`)

```ts
export const SearchPlacesArgsSchema = z.object({
  cityId: z.string(),                       // runtime: musi być jednym z wybranych miast (enum budowany per żądanie)
  interest: InterestTagSchema.optional(),   // mapowane na includedType przez INTEREST_PLACE_TYPES
  query: z.string().trim().min(2).max(80),  // np. "craft beer bar", "vegan breakfast"
  forPersonIds: z.array(z.string()).max(20).optional(), // dla kogo szuka (tylko do logiki/raportu, nie idzie do Google)
});

export const SearchPlacesResultSchema = z.object({
  places: z.array(z.object({
    placeId: z.string(),
    name: z.string(),
    primaryType: z.string().optional(),
    rating: z.number().optional(),
    priceLevel: z.string().optional(),
    openNow: z.boolean().optional(),
  })).max(10),
  error: z.enum(['bad_args', 'places_failed', 'limit_reached']).optional(),
});
```

`functionDeclarations[0].parametersJsonSchema` = `z.toJSONSchema(SearchPlacesArgsSchema)` bez `$schema` (tak jak dziś `planJsonSchema`), z `cityId` zawężonym do `enum` wybranych miast w danym żądaniu. Opis narzędzia mówi wprost: „Use only places returned by this tool or the starting list; never name a place you did not get here”.

## Pliki

- `src/schemas/trip-plan.ts`: `SearchPlacesArgsSchema`, `SearchPlacesResultSchema`.
- `src/lib/place-types.ts`: `TEXT_SEARCH_FIELD_MASK` (tylko pola z wyniku powyżej, tańszy SKU).
- `supabase/functions/generate-trip-plan/ports.ts`: port `textSearch(body)` (Places `places:searchText`, 10 s) i `generateWithTools(contents, tools, toolConfig)` (surowe `generateContent`, zwraca `content` kandydata). `generateJsonWithGemini` zostaje bez zmian dla `replan-day`.
- `supabase/functions/generate-trip-plan/handler.ts`: pętla narzędzi, rejestr kandydatów, limity, wymuszone zakończenie, zwrot quoty przy błędzie (jak dziś).
- `supabase/functions/generate-trip-plan/__tests__/`: testy pętli na fałszywych portach.
- `src/data/fetch-timeout.ts`: tylko jeśli budżet czasu się zmieni (patrz ryzyka).
- Dokumentacja: `docs/architecture/flows/ai-day-plan.md`, `docs/architecture/backend.md`, `docs/architecture/decisions.md` (nowa decyzja), `README.md` (jedno zdanie w opisie planu AI).

Bez nowych zależności (czysty `fetch`, jak dziś), bez migracji.

## Testy najpierw

1. Model nie woła narzędzia → plan z puli startowej przechodzi jak dziś.
2. Jedno wywołanie → `functionResponse` ma to samo `id` i `name`, historia zawiera `content` modelu bez zmian (sygnatura), `placeId` z wyniku jest akceptowane w planie.
3. Wywołania równoległe → odpowiedzi w tej samej kolejności, jedna na każde wywołanie.
4. `cityId` spoza listy albo złe `query` → `error: 'bad_args'`, bez wywołania Places, pętla trwa dalej.
5. Places zwraca 5xx albo timeout → `error: 'places_failed'`, plan powstaje z tego, co jest.
6. Limit 8 wywołań / 3 rund → ostatnie wywołanie z `mode: NONE`, nadmiarowe wywołania dostają `limit_reached`.
7. Plan z `placeId`, którego nie było ani w puli, ani w wynikach narzędzia → odrzucony (422, quota zwrócona).
8. Klucze, prompty i treść żądań nie trafiają do logów (jak w obecnych testach portów).
9. Test portu `textSearch`: nagłówki `X-Goog-Api-Key` i `X-Goog-FieldMask`, `locationRestriction` z serwera, nie z argumentów modelu.

## Kroki

Każdy krok: agent `backend` (Opus 5.5 low) test-first → `verifier` → commit → push gałęzi.

- [x] 1. Schematy Zod `SearchPlacesArgsSchema`, `SearchPlacesResultSchema` + testy schematów (w tym budowa `parametersJsonSchema` z `enum` miast).
- [x] 2. Port `textSearch` i `generateWithTools` w `ports.ts` z testami (test 9 i 8). `generateJsonWithGemini` bez zmian.
- [x] 3. Pętla narzędzi w `handler.ts` z testami 1–7: rejestr kandydatów, limity D3, wymuszone zakończenie `mode: NONE`, wspólny termin pętli, mniejsza pula startowa, zwrot quoty przy błędzie.
- [x] 4. Dokumentacja: `docs/architecture/flows/ai-day-plan.md`, `backend.md`, `decisions.md`, zdanie w `README.md` (manager).
- [x] 5. Verifier końca planu z CodeRabbit, cve-auditor (prompt injection przez nazwy miejsc, koszt Places), PR. Wdrożenie `generate-trip-plan` i test na telefonie robi Kacper po merge (wdrożenie to jego decyzja).

- [x] 6. Poprawki po CodeRabbit z PR #114 (polecenie Kacpra z 2026-12-17: naprawić każdą zasadną uwagę) — backend.
  - Południk 180°: zawijanie długości geograficznej prostokąta w `buildTextSearchBody`.
  - To samo miejsce znalezione dla dwóch miast: rejestracja w każdym z nich, jeden rekord szczegółów.
  - Wyniki dalej niż promień miasta: odrzucane przed zwrotem do Gemini i przed rejestracją.
  - Pierwsze wywołanie planu: pełne 80 s; rezerwa 25 s dopiero od rundy po użyciu narzędzia.
  - `console.info` zamiast `console.log` dla `tool_loop`.
  - Testy: typowany skrypt tur Gemini, typowane szpiegi konsoli, uzasadnione rzutowania.
  - Schematy odpowiedzi Gemini i Text Search do `src/schemas/`. `GenerateWithToolsInput` zostaje interfejsem: to argument wewnętrznego portu, nie dane z zewnątrz.
  - Uwaga architektoniczna (tekst zapytania do Google): reguła w prompcie (tylko rodzaj miejsca, bez dat, godzin i osób) oraz `bad_args`, gdy zapytanie zawiera id osoby (`P1`).

## Dziennik postępu

- 2026-12-17: plan zaakceptowany, gałąź `feature/gemini-places-tool` założona z `origin/main`.
- Krok 1: testy napisane (red ✓: brak eksportów) · `src/schemas/trip-plan.ts`: `MAX_TOOL_ROUNDS`/`MAX_TOOL_CALLS_PER_ROUND`/`MAX_TOOL_CALLS`/`MAX_TOOL_RESULTS`, `SearchPlacesArgsSchema`, `SearchPlacesResultSchema`, `searchPlacesParametersJsonSchema(cityIds)` (bez `$schema`, `cityId` jako `enum`) · green ✓ (288 zestawów, 6099 testów), typecheck ✓, lint ✓ · verifier PASS · skill: test-driven-development · odstępstwo: `forPersonIds` używa istniejącego `PlanPersonIdSchema` (P1..P99) zamiast `z.string()`, bo model zna tylko te id.
- Krok 2: testy napisane (red ✓: brak eksportów i portów) · `src/lib/place-types.ts`: `TEXT_SEARCH_FIELD_MASK` (D5), `buildTextSearchBody` (prostokąt opisany na kole 20 km, `pageSize: 10`), `textSearchTypeFor`, `parseTextSearch` (priceLevel, openNow) · `ports.ts`: `textSearch` (`places:searchText`, 10 s), `generateWithTools` (zwraca `content` kandydata przez luźny schemat Zod, `thoughtSignature` zostaje) · green ✓ (6099 testów), typecheck ✓, lint ✓ · verifier PASS · odstępstwo: test 8 (brak sekretów w logach) przeniesiony do kroku 3, bo porty niczego nie logują.
- Krok 3: testy napisane (red ✓: handler wołał jeszcze `generateWithGemini`) · `handler.ts`: pętla `search_places` (rejestr kandydatów: `placesById` + `placesByCity`, miejsce z puli nie jest nadpisywane), limity D3, wspólny termin 80 s (`TOOL_LOOP_BUDGET_MS`) z rezerwą 25 s (`FINAL_CALL_RESERVE_MS`) na wymuszone wywołanie `mode: NONE`, pula startowa `dni × 4`, log `tool_loop` (tylko liczby), opcjonalny zegar `ports.now?()` do testów · `ports.ts`: port `generateWithGemini` usunięty z generate-trip-plan (`generateJsonWithGemini` zostaje dla replan-day), `PLACES_TIMEOUT_MS` przeniesione do handlera · green ✓ (288 zestawów, 6118 testów), typecheck ✓, lint ✓ · verifier: najpierw FAIL (rezerwa 25 s pilnowana tylko przed rundą), po poprawce PASS · odstępstwa: (a) `src/lib/plan-prompt.ts`: reguła „ONLY places from candidates” rozszerzona o wyniki `search_places`, bo inaczej model odrzucałby wyniki narzędzia; (b) test 7: `validateGeneratedPlan` usuwa nieznane `placeId` z planu zamiast odrzucać cały plan (tak było też przed zmianą), więc wymyślone miejsce nigdy nie trafia do zapisu, a plan złożony wyłącznie z wymyślonych miejsc daje 502 z quotą zwróconą; (c) każda nieudana runda bez wymuszenia przechodzi do wymuszonego wywołania (przy błędzie 4xx to jedna dodatkowa próba Gemini przed 502); (d) do limitu 8 liczą się wszystkie wywołania, także `bad_args`.
- Krok 4 (dokumentacja, bez red/green): `docs/architecture/flows/ai-day-plan.md` (reguła o narzędziu), `docs/architecture/backend.md` (pętla, limity, termin, maska, „jeszcze nie wdrożone”), `docs/architecture/decisions.md` (decyzja 2026-12-17), `docs/architecture/flows/features/ai-trip-plan.md` (linia serwera), jedno zdanie w `README.md` · testy 6118 ✓, typecheck ✓, lint ✓ · verifier PASS (dwie drobne uwagi do sformułowań poprawione).
- Krok 5: verifier końca planu (Sonnet, CodeRabbit CLI zalogowany) PASS, 6118 testów ✓, typecheck ✓, lint ✓. CodeRabbit: 3 uwagi, 1 odrzucona (replan-day ma własne porty), 2 drobne do decyzji Kacpra: (1) pierwsze wywołanie planu ma teraz 55 s zamiast 80 s, nawet bez narzędzia (długa podróż może przejść do wymuszonego wywołania z 25 s); (2) wyniki Text Search nie są sprawdzane pod kątem współrzędnych miasta (najgorzej: prawdziwe miejsce pod złym miastem). Obie do sprawdzenia przy teście na telefonie. cve-auditor (Opus low): jedno znalezisko EXISTS, czyli zwrot quoty przy celowej porażce, rozstrzygnięte w D6; reszta NOT AFFECTED. PR otwarty; wdrożenie i test na telefonie robi Kacper.
- Krok 6: testy napisane (red ✓: 8 testów handlera, prostokąt przy południku, schematy, reguła w prompcie) · wszystkie uwagi CodeRabbit zasadne i poprawione, poza `GenerateWithToolsInput` (zostaje interfejsem) · green ✓ (295 zestawów, 6281 testów), typecheck ✓, lint ✓ · odstępstwa: oczekiwanie 55 s dla pierwszego wywołania zmienione celowo na 80 s; przy równo 25 s rezerwy po rundzie wywołanie jest już wymuszone · dwa wcześniejsze pełne przebiegi padły na testach UI bez zmian w kodzie (uśpienie Maca oraz niestabilny `TripsDrawer.test.tsx:138`, który pada też bez tych zmian) · bez osobnego verifiera (nowa zasada Kacpra z 2026-12-17: verifier raz, na końcu planu).
- 2026-12-18: verifier końca planu (Sonnet 5.5) PASS, 6380 testów (jedyny błąd to znany niestabilny `TripsDrawer`, osobno 28/28), typecheck ✓, lint ✓; CodeRabbit (21 uwag w całej gałęzi): brak krytycznych, uwagi drobne do wglądu Kacpra.

## Weryfikacja

Pełny zestaw Jest (`--maxWorkers=2`), `pnpm typecheck`, `pnpm lint`, verifier na końcu planu. Na telefonie: plan dla grupy z rozbieżnymi zainteresowaniami, porównanie z planem bez narzędzia, logi Edge Function (liczba wywołań narzędzia, czas).

## Ryzyka

- **Czas.** Dziś budżet to 2 × Places 10 s + wybór miast 15 s + Gemini 80 s < 120 s w aplikacji. Każda runda narzędzi to kolejne wywołanie Gemini. Trzeba skrócić pulę startową i dać pętli wspólny termin (np. 75 s łącznie na Gemini + narzędzia), a po jego upływie wymusić `mode: NONE`.
- **Koszt.** `searchText` to droższy SKU niż Nearby. Limit 8 wywołań na plan i wąska maska pól. Quota dzienna bez zmian.
- **Prompt injection.** Nazwy miejsc z Google wracają do modelu. Zostają danymi w `functionResponse`, a walidacja `placeId` po stronie serwera blokuje wymyślone miejsca.
- **Puste odpowiedzi.** Niedopasowane `id`/`name` w `functionResponse` dają w GenerateContent pustą odpowiedź z `STOP` zamiast błędu. Test 2 i 3 to pilnują.

## Otwarte pytania

Brak. Odpowiedzi zapisane jako D1–D3. Każde nowe pytanie z realizacji trafia tutaj i do Kacpra, zanim krok pójdzie dalej.

## Skille

`supabase` (Edge Functions), `test-driven-development`, `security-and-hardening` (krok 5).
