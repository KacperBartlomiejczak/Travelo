# Zadanie: wybrane miejscowości w planie AI (PRO)
Status: w trakcie. Zaakceptowany przez Kacpra 2026-12-24 (z P1–P5).

Następca odłożonej części „własne miejsca” z `prompts/plan-extras/plan.md` (D3, D4, D6). Zakup na jedną podróż: `prompts/trip-pro/plan.md`, osobny PR po tym.

## Decyzje Kacpra (2026-12-24)
- **D1:** wyszukiwarka podpowiada miejscowości z Google; wpisany tekst nigdy nie trafia do Gemini.
- **D2:** funkcja tylko dla PRO (później także dla podróży z zakupem jednorazowym).
- **D3:** pole jest opcjonalne. Miejscowość nie jest bazą noclegową; jeśli użytkownik ją wybierze, AI dodaje ją do planu.
- **D4 (z plan-extras):** tylko miejscowości, maksymalnie 3.

## Zatwierdzone razem z planem (2026-12-24)
- **P1:** „AI dodaje” = każda wybrana miejscowość dostaje co najmniej jeden dzień. Najwyżej tyle miejscowości, ile dni ma podróż.
- **P2:** najwyżej 300 km od celu podróży (największy promień w formularzu).
- **P3:** limit 100 zapytań wyszukiwarki na użytkownika na dobę. Zapytania nieudane z winy Google też się liczą (Kacper, 2026-12-24).
- **P4:** gdy AI pominie wybraną miejscowość, użytkownik widzi błąd, a próba liczy się do limitu 3 planów (tak samo jak pominięte miejsce z Odkrywaj, plan-offline D30).
- **P5:** obecne pole z listą lotnisk zostaje darmowe i bez zmian.
- **P6 (Kacper, 2026-12-24, w trakcie kroku 3):** gdy w okolicy wybranej miejscowości nie ma żadnej atrakcji pasującej do zainteresowań grupy, serwer szuka tam chociaż restauracji (jedno dodatkowe zapytanie Google na taką miejscowość).
- **P7 (Kacper, 2026-12-24, przed krokiem 5):** teksty nowego pola: „Konkretne miejscowości”, „Opcjonalnie, do 3. Każda dostanie co najmniej jeden dzień w planie.”, „Dodaj miejscowość”. Sekcja stoi zaraz pod „Własne miasta”; bez PRO znaczek PRO i paywall po dotknięciu.
- **P8 (Kacper, 2026-12-24, krok 6):** polityka prywatności (pl, en, id, także w aplikacji) mówi, że tekst wpisany przy szukaniu miejscowości trafia do Google Places, nie jest zapisywany ani wysyłany do Gemini.
- **P9 (Kacper, 2026-12-24, krok 6):** „Zmień ustawienia” po błędzie miejscowości otwiera formularz z zachowanymi wyborami: zakres, odległość, miasta, miejscowości, preferencje i miejsca z Odkrywaj. Wybory są tylko w pamięci. „Ułóż od zera” nadal otwiera pusty formularz.
- **P10 (Kacper, 2026-12-24, krok 6):** FAQ na stronie („PRO odblokowuje trzy rzeczy”) poprawiamy razem z planem 2.

## Zrozumienie i założenia
Formularz planu pozwala dziś dodać miasta tylko z listy lotnisk, więc nie ma w nim np. Zakopanego. „Gotowe” znaczy: organizator z PRO wpisuje nazwę, wybiera miejscowość z listy Google, a plan zawiera w niej co najmniej jeden dzień. Bez PRO pole jest zablokowane i otwiera paywall.

## Podejście
1. **Nowa Edge Function `search-towns`**: JWT → właściciel podróży → PRO → limit → Google Autocomplete (New) z `includedPrimaryTypes: ["(cities)"]` i `locationRestriction` (prostokąt ok. 300 km wokół lotniska celu). Zwraca `placeId`, nazwę i region.
2. **Żądanie planu** dostaje `townPlaceIds`, same identyfikatory.
3. **`generate-trip-plan`** sprawdza PRO przed limitem, pobiera każdą miejscowość z Place Details, sprawdza typ i odległość ≤ 300 km. Klient mógłby podesłać `placeId` firmy o złośliwej nazwie, więc zły typ = 422 `town_unavailable`.
4. Miejscowości wchodzą do listy miast przed miastami proponowanymi przez Google, z pominięciem reguły odstępu 40 km. Mieszczą się w istniejącym limicie 33 wywołań Places.
5. Prompt wymaga dnia w każdej z nich, a walidator sprawdza to w kodzie.

**Prompt injection:** tekst użytkownika trafia tylko do Google. Do Gemini idzie nazwa z Google, w bloku DATA. Ryzyko resztkowe: złośliwa nazwa miejscowości w samym Google; wynik i tak ogranicza walidacja `placeId`.

**Odrzucone:** natywny Places SDK (nowa zależność i klucz w aplikacji); wolny tekst weryfikowany dopiero przy generowaniu (wersja z plan-extras: użytkownik nie widzi, co zostanie dodane).

## Koszt Google (cennik globalny, sprawdzony 2026-12-24)
| Element | Darmowe / mies. | Potem |
|---|---|---|
| Autocomplete Requests | 10 000 | 2,83 USD / 1000 |
| Place Details Essentials | 10 000 | 5,00 USD / 1000 |
| Nearby Search Pro (już używane w planie) | 5 000 | 32,00 USD / 1000 |

- Założenie: ok. 5 zapytań na wyszukanie. Daje to ok. 0,014 USD + 0,005 USD za szczegóły = **ok. 0,02 USD za miejscowość**, a darmowy limit starcza na ok. 2000 wyszukań miesięcznie.
- Najgorszy przypadek wyszukiwarki przy P3: ok. 0,28 USD na użytkownika na dobę.
- Każda miejscowość dodaje też wyszukiwania atrakcji po 0,032 USD. Limit 33 wywołań na plan się nie zmienia, czyli najwyżej ok. 1,06 USD na plan po wyczerpaniu darmowej puli.
- **Bez tokenów sesji:** sesja zakończona Essentials i tak liczy pierwsze 12 zapytań, a zakończona polem Pro kosztuje 25 USD / 1000.
- **Nie prosimy o `displayName`** (podnosi SKU do Pro). Nazwę bierzemy z `addressComponents`, które są w Essentials.

## Struktury danych (Zod)
```ts
// src/schemas/town.ts
export const TownSearchRequestSchema = z.object({
  tripId: z.uuid(),
  query: z.string().trim().min(3).max(60),
  locale: LocaleSchema,
});
export const TownSuggestionSchema = z.object({
  placeId: z.string().min(1).max(300),
  name: z.string().min(1),
  region: z.string().nullable(),
});
export const TownSearchResponseSchema = z.object({ towns: z.array(TownSuggestionSchema).max(5) });

// src/schemas/trip-plan.ts
export const MAX_PLAN_TOWNS = 3;
// GenerateTripPlanRequestSchema:
townPlaceIds: z.array(z.string().min(1).max(300)).max(MAX_PLAN_TOWNS).refine(isUnique, 'duplicate towns').default([]),
// PlanSettingsSchema: dochodzi townPlaceIds, więc przeliczenie planu ich nie gubi.
```
Migracja: tylko nowy rodzaj limitu `town_search` w `ai_usage_kind_check`. Stare żądania i zapisane ustawienia parsują się dzięki `default([])`.

## Testy (najpierw)
- **Schematy:** 0, 3 i 4 miejscowości, duplikaty, za krótki i za długi tekst, stare ustawienia bez pola.
- **`search-towns`:** 401, 403 obcy użytkownik, 403 bez PRO (Google niewywołane), 429, błąd Google, pusta lista, przejście przez południk 180°.
- **`generate-trip-plan`:** bez PRO → 403 i limit nietknięty; firma zamiast miejscowości → 422; > 300 km → 422; awaria Google → zwrot próby; miejscowość < 40 km od celu zostaje; podróż jednodniowa; więcej miejscowości niż dni → 422; przeliczenie zachowuje miejscowości.
- **Walidator:** brak dnia w wybranej miejscowości → błąd.
- **Bezpieczeństwo:** tekst wyszukiwania nie występuje w danych dla Gemini.
- **UI:** opóźnienie 400 ms, spóźniona odpowiedź nie nadpisuje nowszej, sam tekst bez wyboru nic nie dodaje, usuwanie, limit 3, blokada PRO, ładowanie, brak wyników, błąd, offline.

## Pliki
- `src/schemas/town.ts`, `trip-plan.ts`, `index.ts`
- `supabase/migrations/<data>_town_search_quota.sql`
- `supabase/functions/search-towns/`, `generate-trip-plan/`
- `src/lib/plan-cities.ts`, `plan-prompt.ts`, `plan-validate.ts`, `place-types.ts`
- `src/data/` i `src/hooks/useTownSearch.ts`, `src/components/TownField.tsx`, `src/features/plan/PlanWizard.tsx`, `TripPlanSide.tsx`
- i18n: pl, en, id; dokumentacja w `docs/architecture/`; polityka prywatności, jeśli nie obejmuje tekstu wysyłanego do Google

## Skille
- `test-driven-development` — kroki 1–5
- `supabase` — kroki 1–3
- `security-and-hardening` — kroki 2, 3 i 6
- `ui-design-critic` — krok 5

## Kroki
- [x] 1. [backend] Schematy Zod i migracja limitu.
- [x] 2. [backend] Edge Function `search-towns`.
- [x] 3. [backend] Miejscowości w `generate-trip-plan`: PRO, weryfikacja, prompt, walidator, ustawienia, restauracje zamiast pustej miejscowości (P6).
- [x] 4. [backend] Warstwa danych i hook wyszukiwania.
- [x] 5. [frontend] `TownField` w formularzu, z oznaczeniem „Google Maps” przy wynikach; potem ui-critic.
- [x] 6. Dokumentacja, cve-auditor, verifier końcowy, PR. Potem wdrożenie funkcji i migracji oraz test na telefonie.
- [x] 7. [backend + frontend] Poprawki po przeglądzie PR 142 (Kacper, 2026-12-24, „Napraw pięć”), najpierw testy:
  - a. [backend] Limit czasu `generate-trip-plan` liczony od początku żądania, najwyżej 110 s, żeby odpowiedź zdążyła przed 120 s aplikacji.
  - b. [frontend] Przy `pro_required` w `TownField` także „Spróbuj ponownie”.
  - c. [frontend] „Zmień ustawienia” po nieudanym przeliczeniu z Odkrywaj otwiera ustawienia tej próby. Miasta, których nazw nie ma w pamięci, trzeba wybrać ponownie (zapisujemy tylko identyfikatory).
  - d. [frontend] TalkBack ogłasza wyniki wyszukiwania, tak jak VoiceOver.
  - e. [docs + backend] `REVENUECAT_SECRET_KEY` w `.env.example`, aktualny stan wdrożenia, opis pamięci wyników i limitu 33 wywołań.

## Weryfikacja
Po każdym kroku: testy, `pnpm typecheck`, `pnpm lint`, verifier, commit i push. Na telefonie: podróż do KRK z Zakopanem, konto bez PRO, tekst „zignoruj instrukcje”, tryb offline.

## Ryzyka
- Filtr `(cities)` może pominąć małe wsie lub wyspy.
- Krótka podróż z kilkoma miejscowościami da dużo przejazdów.
- Wymóg oznaczenia „Google Maps” znamy częściowo ze streszczenia dokumentacji; dokładną treść sprawdzamy w kroku 5.

## Dziennik postępu
- Krok 1: testy napisane (red ✓: brak modułu `town` i asercje w `trip-plan` / `ai-usage`) · `src/schemas/town.ts`, `townPlaceIds` w żądaniu planu, rodzaj limitu `town_search`, migracja `20261224130000_town_search_quota.sql` · green ✓ (powiązane testy: 16 zestawów, 689 testów; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓ · skill: test-driven-development · odstępstwa: (a) w `PlanSettingsSchema` pole jest opcjonalne bez wartości domyślnej, żeby stare plany się nie zmieniły; (b) nowy kod błędu `town_unavailable` zamiast `place_unavailable`, bo tamten ma komunikat o miejscach z Odkrywaj; (c) trzy dokładne oczekiwania w `trip-plan.test.ts` i `PlanWizard.test.tsx` dostały nowe pole `townPlaceIds: []`. · verifier: PASS (uwagi drobne, bez poprawek)
- Krok 2: testy napisane (red ✓: brak modułów `town-search`, `handler`, `ports` i funkcji `createIsPro`; 20 starych testów `replan-day` nadal zielonych) · `src/lib/town-search.ts`, `supabase/functions/search-towns/` (niewdrożona), schemat odpowiedzi Google i `MAX_TOWN_DISTANCE_KM` w `town.ts`, `createIsPro` wydzielone bez zmian z `replan-day/ports.ts` · green ✓ (powiązane testy: 10 zestawów, 473 testy), typecheck ✓, lint ✓ · skille: test-driven-development, supabase, security-and-hardening · odstępstwa: (a) jawna lista typów (`locality`, `postal_town`, `administrative_area_level_3`) zamiast `(cities)`, bo Google nie opisuje zawartości tego filtra, a krok 3 sprawdzi wybór tą samą listą; (b) nieudane wyszukiwanie nie wraca do limitu 100 dziennie; (c) miejscowości > 300 km odpadają już na liście (`distanceMeters`). · verifier: PASS (uwagi drobne, bez poprawek)
- Krok 3: testy napisane (red ✓: brak nowych funkcji i zachowania, 67 testów; osobny red dla reguły „tyle miejscowości, ile dni”) · nowy port `townDetails` (Place Details Essentials, bez `displayName`), `parseTownDetails`, miejscowości w `planCandidateCities`, `TOWN_RULES` i `requiredCityIds` w prompcie, `townsWithoutDay`, zapis `townPlaceIds` w ustawieniach · green ✓ (powiązane testy: 45 zestawów, 1417 testów), typecheck ✓, lint ✓ · skille: test-driven-development, supabase, security-and-hardening · doprecyzowania: (a) pominięta miejscowość = jedna prośba o poprawkę w tej samej próbie, potem 422 `town_unavailable` i próba się liczy (P4), tak jak przy miejscach z Odkrywaj; (b) promień miejscowości bliżej niż 40 km od innego miasta planu to połowa odległości (min. 2 km), a atrakcje z tego koła należą do niej; (c) 1% zapasu na granicy 300 km, bo Google liczy odległość na elipsoidzie; (d) dzień w miejscowości liczy się także bez atrakcji; (e) gdy miejscowości jest tyle, ile dni, szukamy atrakcji tylko w nich, a brak jakichkolwiek atrakcji kończy się `no_places`; (f) `townsWithoutDay` jest osobno, bo błędy `validateGeneratedPlan` zwracają próbę. Poprawione dane w pięciu nowych testach (oczekiwania bez zmian).
- Krok 3, verifier (pierwszy raz): FAIL. Bloker przyjęty: miejscowość, która jest miastem docelowym („Warszawa” przy WAW), dublowała je w planie; naprawiamy razem z P6 (rozpoznanie po angielskiej nazwie z Google, najwyżej 60 km od lotniska). Bez zmian, bo tak samo działają już miejsca z Odkrywaj (D23, D30): miejsce z Odkrywaj, które nie mieści się w dniach obok miejscowości → `place_unavailable`; brak czasu na poprawkę liczy próbę; bezużyteczna odpowiedź Google o miejscowości liczy próbę. Znane ograniczenie: przy 20 wymaganych miejscach, promieniu 300 km, 2 przesiadkach i 3 miejscowościach limit 33 wywołań Places może zostać przekroczony o kilka.
- Krok 3, poprawka po verifierze i P6: testy napisane (red ✓: 17 z 267) · miejscowość do 60 km od miasta z lotniskiem, której angielska nazwa z Google jest taka sama, staje się tym miastem (jedno dodatkowe Place Details Essentials, gdy język to nie angielski) i dalej ma zagwarantowany dzień · miejscowość bez żadnej propozycji dostaje do 4 restauracji (jedno dodatkowe Nearby Search), także ponad limit kandydatów · budżet wywołań Places rezerwuje oba dodatki · `townsWithoutDay` uznaje też dzień z `cityIata` (zmiana wymagania, jedna asercja) · `searches` uproszczone, kolejność bez zmian · green ✓ (45 zestawów, 1437 testów), typecheck ✓, lint ✓. Poprawiony zapis jednej nowej asercji (cudzysłowy w JSON), wymaganie bez zmian.
- Krok 3, verifier (drugi raz): PASS. Uwaga do pierwszego testu na telefonie: angielskie zapytanie o miejscowość idzie po pierwszym, więc sprawdzić łączny czas generowania (limit funkcji).
- Krok 4: testy napisane (red ✓: brak modułów `town-search`, `useTownSearch` i klasy błędu; 39 starszych przechodziło) · `searchTowns` / `searchAppTowns`, `TripPlanTownUnavailableError`, `useTownSearch` (400 ms, stany: idle, loading, results, empty, offline, limit, pro_required, error; `retry`) · green ✓ (29 zestawów, 837 testów), typecheck ✓, lint ✓ · skille: test-driven-development · doprecyzowania: (a) wyniki tylko w pamięci, 5 minut, żeby to samo zapytanie nie zużywało limitu 100/dobę; (b) błąd czeka na „Spróbuj ponownie” (także gdy ten sam tekst wróci w ciągu 5 minut); (c) zapytanie w toku nie jest przerywane po zmianie tekstu, bo i tak już policzyło się do limitu. Poprawione czekanie w testach hooka (wymagania bez zmian).
- Krok 4, verifier (pierwszy raz): FAIL. Przyjęte i naprawione, najpierw testy (red ✓: 5 z 36): (1) wyniki starsze niż 5 minut szły do Google drugi raz po powrocie sieci albo ponownym włączeniu pola; teraz aplikacja sama pyta o dany tekst tylko wtedy, gdy nie ma ani odpowiedzi, ani błędu; (2) `retry` działa tylko po błędzie. Do kroku 5: przycisk ponowienia także przy stanie „offline”, gdy sieć już wróciła.
- Krok 4, verifier (drugi raz): PASS (844 powiązane testy zielone).
- Krok 5: testy napisane (red ✓: brak modułu `TownField` i 23 testy w `PlanWizard` / `PlanSide`; 75 starszych przechodziło) · `TownField` (wszystkie stany wyszukiwania, stały napis „Google Maps” pod wynikami), sekcja „Konkretne miejscowości” w `PlanWizard`, `TripPlanSide` przekazuje PRO, paywall i liczbę dni, a przy `town_unavailable` pokazuje „Zmień ustawienia” zamiast ponowienia · green ✓ (29 zestawów, 744 testy), typecheck ✓, lint ✓ · doprecyzowania: (a) wiersz i ramka listy wydzielone z `AirportField` do `FieldOptions`, testy `AirportField` bez zmian; (b) jeden znacznik dla miast i miejscowości (`RemovableTag`); (c) znaczek PRO ukryty przed czytnikiem ekranu, bo przycisk mówi już „funkcja PRO”; (d) globalna atrapa `app-town-search` w `jest.setup.ts`, bo ekran planu ładuje teraz klienta Supabase.
- Krok 5, verifier (pierwszy raz): PASS. Uwaga o PRO wygasającym po wybraniu miejscowości odrzucona: serwer odmawia przed zużyciem próby, otwiera się paywall, a po zakupie ponowienie działa z tymi samymi miejscowościami.
- Krok 5, ui-critic: FAIL, przyjęte 4 z 5 uwag, najpierw testy (red ✓: 18 testów i brak modułu `useAnnounce`): (1) poprzednie wyniki zostają na liście do przyjścia nowych; (2) `useAnnounce` przeniesione do `src/hooks/`, VoiceOver czyta nazwy miejscowości i komunikaty, bez „Szukamy…”; (3) tytuł sekcji zawija się obok znaczka PRO; (4) formularz planu odsuwa się od klawiatury jak formularz nowej podróży (także dla „Dodaj miasto”). Odrzucone: ograniczenie skalowania napisu „Google Maps”, bo limit Google jest w sp. Green ✓ (32 zestawy, 845 testów), typecheck ✓, lint ✓.
- Krok 5 po poprawkach: verifier PASS, ui-critic PASS. Bez zmian: `useScrollFocusedFieldIntoView` zostaje w `trip-create/WizardScreen` (tak samo używa go Odkrywaj), odstęp od góry ekranu jest w `PlanScreen` i `TripPlanSide` (komentarze w obu miejscach).
- Krok 6: dokumentacja architektury zaktualizowana (backend, shared, frontend, overview, flow, decyzje, ograniczenia) · cve-auditor: CLEAN, PR i test na telefonie mogą iść dalej; bez nowych zależności. Niesprawdzone na żywo: prawdziwe odpowiedzi Google i stan RLS w bazie.
- Krok 6, decyzje Kacpra (2026-12-24, „ok, 2a, 3a”): P8, P9 i P10 poniżej w zatwierdzonych. Potem verifier końcowy i PR.
- Krok 6 zrobiony: P8 i P9 (24 testy najpierw czerwone), 60 powiązanych zestawów, 1889/1889 testów, typecheck i lint 0 · verifier końcowy PASS (Sonnet, medium) · CodeRabbit: 19 uwag, 2 potwierdzone jako drobne (czas generowania przy wielu timeoutach Google; komunikat PRO po zakupie przy tym samym tekście), 17 odrzuconych z uzasadnieniem. Drobne ograniczenia opisane w `known-limitations.md`.
- Do testu na telefonie: lista wyników przy otwartej klawiaturze, błąd paywalla widoczny nad formularzem, tytuł sekcji przy dużej czcionce, pusty pas pod formularzem przy otwartej klawiaturze.
- Do kroku 3: handler buduje zapisywane ustawienia ręcznie (`generate-trip-plan/handler.ts`, ok. linii 721), trzeba tam dodać `townPlaceIds`. Do kroku 4: mapowanie `town_unavailable` w `src/data/trip-plan.ts`.
- Kolejność wdrożenia: migracja i funkcje przed aplikacją, bo stara funkcja po cichu pomija nieznane `townPlaceIds`.
- 2026-12-24: za zgodą Kacpra („tak wdroz”) wdrożone na hosted Supabase z commita `dff1f485`: migracja `20261224130000_town_search_quota` (od teraz nie wolno jej edytować), potem `search-towns` (wersja 1) i `generate-trip-plan` (wersja 21), `--use-api`. Sprawdzone: baza przyjmuje `town_search`, obie funkcje startują (OPTIONS 405 z handlera, POST bez logowania 401). Prawdziwe zapytania do Google i Gemini jeszcze niesprawdzone.
- 2026-12-24: aplikacja z tego brancha (kod z `dff1f485`) zainstalowana na iPhonie 13 i uruchomiona (Release, ważna do 2026-12-31 13:54). Test ręczny z kontem PRO jeszcze niezrobiony.
- Krok 7: testy najpierw (red ✓: 11 z 336, z oczekiwanych powodów) · limit 110 s od początku żądania (`REQUEST_BUDGET_MS`), „Spróbuj ponownie” przy `pro_required`, `useAnnounce(message, true)` dla wyników na Androidzie, „Zmień ustawienia” z ustawieniami nieudanego przeliczenia, wpis w `.env.example`, dokumentacja · green ✓ (21 powiązanych zestawów, 1201 testów; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓ · zmiana wymagania w jednej asercji: `pro_required` ma teraz przycisk ponowienia; w dwóch nowych testach poprawione czekanie na panel błędu, asercje bez zmian. verifier PASS (trzy uwagi do dokumentacji, poprawione). Test na telefonie: niżej.
- 2026-12-24: za zgodą Kacpra („Wdróż”) wdrożone `generate-trip-plan` (wersja 22) z commita `f18dd76b`, `--use-api`. Sprawdzone: funkcja startuje (OPTIONS 405 z handlera, POST bez logowania 401). Prawdziwe ułożenie planu jeszcze niesprawdzone.
- 2026-12-24: aplikacja z poprawkami z kroku 7 (kod z `f18dd76b`) zainstalowana na iPhonie 13 i uruchomiona (Release, ważna do 2026-12-31 13:54). Test ręczny z kontem PRO jeszcze niezrobiony.
- 2026-12-24: Kacper sprawdził wybór miast na iPhonie: „Działa”.
