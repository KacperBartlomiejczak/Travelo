# plan-nearby-cities — diagnoza szukania miast i plan z GeoNames (2026-11-28)

> Odzyskane z gałęzi `claude/vigorous-ellis-ce9db0` (commity 9edd074, ff48d20) przed jej usunięciem, 2026-12-16. Główny plan poszedł później inną drogą (pierścień Nearby Search w kroku 13, potem Gemini wybiera pobliskie miasta w kroku 14), więc kroki 12–16 z GeoNames poniżej **nigdy nie zostały zbudowane**. Zachowane dla wyników sond 1–3 i uzasadnienia P13/P14. Tekst oryginalny, bez zmian.

### Poprawka po teście na urządzeniu (P13, P14 — 2026-11-28, czeka na akceptację)
**Przyczyna FAIL:** Text Search z `includedType: "locality"` zwraca dla Dżakarty pustą odpowiedź (sonda 1), a ranking Google nie odróżnia miasta od wsi (sondy 2–3). Szczegóły w dzienniku.

**Podejście (P14 a):**
- **Wybór miast z GeoNames.** Lista `cities15000` (miasta > 15 tys. mieszkańców; CC BY 4.0) przycięta do `name`, `countryCode`, `latitude`, `longitude`, `population`. Leży tylko w Edge Function: `supabase/functions/generate-trip-plan/world-cities.json`, generowana skryptem `scripts/build-world-cities.mjs` z pliku pobranego z `download.geonames.org`. Aplikacja jej nie dostaje.
- **Nowa czysta funkcja `pickNearbyCities`** w `src/lib/plan-cities.ts`:
  - wejście: lista miast, współrzędne celu, promień, ile miast brakuje do limitu, punkty już wybrane (cel + miasta lotniskowe);
  - wybór: malejąco po populacji, ≤ promień, odstęp ≥ 40 km od każdego już wybranego punktu (to wycina Dżakartę, Tangerang, Bekasi i Depok jako zbyt bliskie CGK).
- **Google id dla wybranego miasta.** Jedno Nearby Search `includedTypes: ["locality"]` w kole 10 km w centrum miasta z GeoNames, maska `CITY_FIELD_MASK`, pierwszy wynik.
  - Sonda 2 pokazała, że w centrum Bandungu pierwszym wynikiem jest Bandung.
  - Wynik idzie dalej jako `GoogleCity` do `planCandidateCities`, która zostaje bez zmian. Zapis: `cityPlaceId` jak dotąd, **format bez zmian**.
  - Puste wyniki albo błąd dla jednego miasta: miasto pominięte, log `city_lookup_failed` (P8 a bez zmian).
  - Koszt: ≤ 5 wywołań, liczonych do `MAX_PLACES_CALLS_PER_PLAN = 25`.
- **Usuwane:** port `citySearch`, `buildCitySearchBody`, `GoogleCitySearchResponseSchema`, fixture `city-search-jakarta.json` / `city-search-empty.json`. Wyszukanie id idzie przez istniejący port `nearbySearch(body, fieldMask)`. `parseCitySearch` zostaje: kształt odpowiedzi Nearby Search jest ten sam (`{ places: [] }`).
- **Zod:** `WorldCitySchema` w nowym `src/schemas/world-city.ts` (`name` 1–200, `countryCode` ISO 3166-1 alpha-2, `latitude` ±90, `longitude` ±180, `population` int ≥ 0). Plik walidowany przy starcie funkcji w `index.ts`. Bez migracji, `StoredPlanDaySchema` bez zmian.
- **Fixtures z prawdziwych danych:** wiersze GeoNames wokół Dżakarty (z pobranego pliku) i odpowiedź Nearby Search `locality` dla Bandungu z sondy 2, przycięta do maski.
- **Założenia (do potwierdzenia razem z planem):**
  - koło 10 km i pierwszy wynik bez porównywania nazwy z GeoNames;
  - atrybucja GeoNames w `docs/` i w nagłówku skryptu, nie w aplikacji, bo użytkownik widzi nazwy z Google;
  - aktualizacja listy ręcznie przez skrypt, bez automatu.
- **Pobranie pliku (wymaga zgody):** `cities15000.zip` z `https://download.geonames.org/export/dump/`, ok. 3 MB (z pamięci, do sprawdzenia). Wynikowy JSON szacuję na ok. 1,5–2 MB. Limit rozmiaru paczki Edge Function sprawdzę w dokumentacji Supabase w kroku 12.

**Kroki:**
- [ ] 12. [backend] Dane: `scripts/build-world-cities.mjs`, `world-cities.json`, `WorldCitySchema` — skill: test-driven-development — najpierw testy: `src/schemas/__tests__/world-city.test.ts` (poprawny wiersz; zły kraj / współrzędne / populacja → błąd; cały `world-cities.json` przechodzi; w pliku są Bandung, Karawang i Bogor z populacją > 0) — weryfikacja: verifier.
- [ ] 13. [backend] `pickNearbyCities` — skill: test-driven-development — najpierw testy w `plan-cities.test.ts` na prawdziwych wierszach: CGK, 200 km, 21 dni → wśród wybranych Bandung i Karawang, bez Dżakarty, Tangerangu, Bekasi i Depoku; kolejność po populacji; odstęp 40 km; granica promienia; limit; pusta lista → `[]` — weryfikacja: verifier. *(po 12, bo potrzebuje schematu i wierszy)*
- [ ] 14. [backend] Handler: wyszukanie Google id per miasto przez `nearbySearch`; usunięcie `citySearch` / `buildCitySearchBody` / starych fixture'ów; `index.ts` wczytuje i waliduje `world-cities.json` — skill: security-and-hardening, test-driven-development — najpierw testy w `handler.test.ts` / `ports.test.ts` / `place-types.test.ts`: CGK 21 dni → zapisane dni z `cityPlaceId` Bandungu; jedno wywołanie na wybrane miasto, razem ≤ 25; pusty wynik / błąd jednego miasta → pominięte, plan powstaje; `city_only` → zero wyszukań miast; dotychczasowe testy zielone — weryfikacja: verifier. *(po 13)*
- [ ] 15. [docs] `decisions.md` (P13, P14, cofnięcie części D1), `backend.md`, `shared.md`, `flows/features/ai-trip-plan.md`, `known-limitations.md` (R7 rozwiązane; lista z populacją > 15 tys., aktualizowana ręcznie; atrybucja GeoNames).
- [ ] 16. Synchronizacja z `origin/main`, cały suite + typecheck + lint, verifier końcowy z CodeRabbit, wdrożenie `generate-trip-plan` (za zgodą Kacpra), `cve-auditor`, tester: scenariusz 1 z kroku 11 (Bandung / Karawang dla Dżakarty), PR do `main`.
- **Akceptacja (Kacper, 2026-11-28): „Akceptuję”** — kroki 12–16, założenia i pobranie `cities15000.zip`.
- Przygotowanie (orchestrator, 2026-11-28):
  - pobrane `cities15000.zip` (3 368 969 B, Last-Modified 2026-11-27) → `cities15000.txt`, 34 248 wierszy, w scratchpadzie (poza repo);
  - symulacja reguły z kroku 13 na tych danych (CGK, 200 km, 5 dodatkowych miast): Bandung 137 km, Bandar Lampung 173 km (Sumatra, za Cieśniną Sundajską), Bogor 54 km, Serang 55 km, Karawang 76 km → **R8 nie występuje**; 62 miasta w promieniu;
  - dokumentacja Supabase (functions/limits): paczka funkcji ≤ 20 MB, CPU 2 s na żądanie, „Static files cannot be deployed using the API flag” — JSON jest importowany jako moduł (`with { type: 'json' }`, jak `airports.json`), nie jako plik statyczny; wdrożenie przez `--use-api` do potwierdzenia przy kroku 16.
- Ryzyko R8: nie wiadomo, czy Karawang (ok. 79 km od CGK) wejdzie do limitu 5 dodatkowych miast przed mniejszymi miastami. Test z kroku 13 na prawdziwych danych to pokaże; jeśli nie wejdzie → pytanie do Kacpra, bez zmiany reguły na własną rękę.

- Diagnoza FAIL scenariusza 1 (orchestrator, 2026-11-28, systematic debugging):
  - Logi `function_logs` 2026-11-18 14:40–14:46 UTC (dalej dostępne): tylko `booted` / `shutdown`, **brak `city_search_failed`** → `citySearch` zwrócił 2xx i `parseCitySearch` przeszedł. Nie było też `cities_unknown` ani błędów Places/Gemini.
  - Kod (`handler.ts`, `plan-cities.ts`): przy poprawnej odpowiedzi jedyne drogi do „same Dżakarta” to: Google zwraca `{}` / puste `places`, albo zwraca tylko miasta odrzucane przez filtr (≤ 40 km od CGK, np. sama „Jakarta” ≈ 23 km, albo > 200 km).
  - Dokumentacja Text Search (New), sekcja `includedType`: parametr „does not apply to hotel queries or geopolitical queries” (np. localities). `locality` jest w Table A, ale zapytanie o miasta to właśnie zapytanie geopolityczne. Dokumentacja nie mówi, ile wyników wtedy wraca. Hipoteza H1 (= R7): Text Search z `textQuery: 'city'` + `includedType: 'locality'` nie zwraca listy miast w prostokącie.
  - H1 nie da się potwierdzić bez prawdziwej odpowiedzi Google (klucz Places jest tylko w sekretach Supabase). Pytanie do Kacpra: jedno uruchomienie skryptu-sondy (dokładnie to body, które wysyła funkcja, plus wariant bez filtra typu).
  - **Sonda 1 (Kacper, 2026-11-28, tymczasowy klucz Places): H1 potwierdzona.** Body z `buildCitySearchBody` (CGK, 200 km) → HTTP 200, odpowiedź `{ "nextPageToken": … }` **bez `places`** → `parseCitySearch` daje `[]` → plan z samego celu. Ten sam prostokąt bez `includedType` → 20 wyników, same firmy z „City” w nazwie (centra handlowe, kawiarnie, osiedla), żadnej miejscowości. Wniosek: Text Search nie znajduje miast po typie `locality`; obecne podejście z kroku 2 nie działa i wymaga zmiany planu (decyzja Kacpra). Sonda 2: Nearby Search z `locality` / `administrative_area_level_2` i inne zapytania tekstowe.
  - **Sonda 2 (Kacper, 2026-11-28):**
    - Nearby Search `includedTypes: ["locality"]`, koło 50 km wokół CGK → 20 miejscowości, wszystkie ≤ 33 km (Tangerang, Jakarta, dzielnice Dżakarty, Kutabumi…), z duplikatami.
    - To samo wokół Bandungu → Bandung na 1. miejscu, potem Cimahi, Lembang i mniejsze miejscowości (126–146 km od CGK).
    - Nearby Search `administrative_area_level_2` wokół CGK → kota/kabupaten (Tangerang City, West Jakarta City, Bogor Regency, Depok City…), też ≤ 68 km.
    - Text Search „cities near Jakarta” bez typu → 1 wynik (Jakarta). Text Search „kota” + `locality` → 0.
    - Wniosek: miejscowości zwraca tylko Nearby Search z `locality`, ale tylko w kole ≤ 50 km. Bandung (138 km) i Karawang (79 km) da się znaleźć tylko wyszukiwaniami ze środkiem bliżej nich. Decyzja o nowym podejściu: P13.
- **P13 (2026-11-28, po sondach). Czym zastąpić Text Search do szukania miast?**
  - (a) **Rekomendacja:** Nearby Search `locality` (koło 50 km) w kilku punktach na pierścieniu wokół celu, np. 6 punktów w odległości ok. 0,6 × promienia. Z każdego koła bierzemy najpopularniejszą miejscowość, potem obecny filtr promienia i odstępu 40 km. Koszt: ok. 6 wywołań zamiast 1, liczone do limitu 25 (zostaje ok. 18 na miejsca). Przed kodem sonda 3 z dokładnym układem punktów sprawdza, czy dla Dżakarty wychodzą Bandung i Karawang.
  - (b) Własna lista miast w repo (np. GeoNames z populacją): niezawodna i bez kosztu Google, ale cofa D1 i dodaje duży plik danych.
  - (c) Miasta z listy lotnisk bez filtra `large` (BDO = Bandung): najtaniej, ale Karawang nie ma lotniska, więc warunek „zrobione” nie przejdzie.
  - **Decyzja (Kacper, 2026-11-28): (a)** — „(a) Pierścień Nearby”. Układ punktów ustala sonda 3.
  - **Sonda 3 (2026-11-28): (a) nie działa.** Nearby Search `locality`, koła 50 km na pierścieniu wokół CGK (200 km), 3 układy, 20 wywołań:
    - punkty na północy (Morze Jawajskie) → 0 wyników;
    - pozostałe → na pierwszych miejscach małe wsie (Wanaj, Cigarung, Pasirputih, Tiikadu, Pedes…), część na Sumatrze (Negeriagung, Ketapang);
    - Bandung nie pojawia się na 1. miejscu w żadnym układzie, Karawang w ogóle; najlepiej wypada Purwakarta (r50-6).
    - Ranking „popularności” dla `locality` nie odróżnia miasta od wsi. Bandung wyszedł pierwszy w sondzie 2 tylko dlatego, że środek koła był w Bandungu. Google nie daje populacji, więc bez innego źródła „ważności” miasta nie da się wybrać. Powrót do Kacpra: P14.
- **P14 (2026-11-28). Skąd brać miasta, skoro Google nie odróżnia miasta od wsi?**
  - (a) **Rekomendacja:** lista miast z populacją (GeoNames `cities15000`, CC BY 4.0, tylko w Edge Function, nie w aplikacji) wybiera największe miasta w promieniu z odstępem 40 km; potem dla każdego wybranego miasta jedno Nearby Search `locality` w małym kole w jego centrum daje Google `placeId` → zapis dalej jako `cityPlaceId` (format bez zmian, nazwa z Google przez `place-details`). Koszt: ≤ 5 wywołań. Cofa część D1 (lista miast w repo) i wymaga atrybucji GeoNames.
  - (b) Jak (a), ale bez Google: zapis nowego wariantu dnia (np. id GeoNames + nazwa). Taniej, ale zmienia format `StoredPlanDaySchema` i dotyka gałęzi `feature/pro-limits-and-cities`.
  - (c) Pierścień z `administrative_area_level_2` (kota/kabupaten) zamiast `locality`: niesprawdzone (sonda 4), a w innych krajach AAL2 to np. hrabstwa USA, więc nazwy będą nieprzydatne.
  - **Decyzja (Kacper, 2026-11-28): (a)** — „(a) GeoNames + Google id”. Kroki 12–16 niżej.
