# Zadanie: pogoda na Home (home-weather)
Status: zaakceptowany (Kacper, 2026-12-24: „Akceptuję plan”), w trakcie

Projekt: https://claude.ai/artifact/D4YmjtxLr3KjyukCbt6SM7 (układ zaakceptowany przez Kacpra 2026-12-24: „Tak, zrób plan”).

## Decyzje
D1–D5 (Kacper, 2026-12-24): P1 = a, P2 = a, P3 = a, P4 = a, P5 = a.
D6 (Kacper, 2026-12-24): zostajemy przy Google. WeatherAPI.com sprawdzone i odrzucone: 100 000 darmowych zapytań i zapis do 24 godzin, ale tylko 3 dni prognozy za darmo i obowiązkowe zastrzeżenie w aplikacji.

- **P1. Źródło pogody.**
  - **a) Google Weather API (rekomendacja).** Ten sam projekt Google co miejsca. 10 000 zapytań miesięcznie za darmo, potem 0,15 USD za 1000. Prognoza godzinowa na 10 dni (Japonia i Korea Południowa: 3 dni). Brak danych dla Wietnamu, Chin, Kuby, Iranu, Korei Północnej i Syrii. Prognozę godzinową wolno trzymać najwyżej godzinę.
  - b) Open-Meteo. Dopuszcza zapisywanie danych, więc prognoza mogłaby działać offline. Użycie komercyjne wymaga płatnego planu, ok. 29 USD miesięcznie (cena z ich wpisu, niepotwierdzona w cenniku). Wymaga podania źródła. Zmienia kroki 2–4 i dokłada zapis prognozy na telefonie.
  - Odrzucone: Apple WeatherKit. Jest w cenie konta Apple Developer, ale wymaga znaku Apple Weather także na Androidzie.
- **P2. Podróż przez kilka miast.**
  - **a) Zawsze miasto docelowe (rekomendacja).** Nie wymaga planu podróży ani dodatkowych płatnych zapytań o miejsca.
  - b) Miasto z planu na dany dzień. Home musiałby czytać plan i pobierać z Google nazwę i położenie miasta. Można dodać później.
- **P3. Które godziny pokazujemy w trakcie podróży.**
  - **a) Od teraz, co 3 godziny, sześć punktów (rekomendacja).** Jedno zapytanie. W projekcie były stałe godziny 07–22, a minione były wyszarzone.
  - b) Stałe 07–22 z minionymi godzinami. Prognoza zaczyna się od bieżącej godziny, więc potrzebne jest drugie zapytanie o historię, a dla Japonii i Korei Południowej historii nie ma.
- **P4. Podpis „Google Maps” na zwiniętej karcie.** Google wymaga, żeby podpis był zawsze widoczny przy danych.
  - **a) Mały szary napis „Google Maps” pod słowem „Pogoda” (rekomendacja).** To jedyny dodatek do samej temperatury.
  - b) Podpis dopiero po rozwinięciu. Zwinięta karta zostaje czysta, ale to ryzyko niezgodności z zasadami Google.
- **P5. Dla kogo.** a) **Dla wszystkich, za darmo (rekomendacja)**, także dla połączonych znajomych; b) tylko PRO.

## Zrozumienie i założenia
- Na Home, między kartą podróżnych a budżetem, jest zwinięta karta pogody z samą temperaturą. Po stuknięciu rozwija się w miejscu i pokazuje pogodę w ciągu dnia w miejscu podróży.
- Gotowe, gdy karta działa w obu motywach, po polsku i angielsku, we wszystkich stanach z tabeli, a tester potwierdzi to na telefonie.
- Miejsce to lotnisko docelowe podróży: `airports.json` ma już współrzędne, strefę czasową i kraj. Godziny są lokalne dla miejsca podróży.
- Temperatura w °C. Przełącznik °F jest poza zakresem.
- Przed podróżą (od 9 dni przed startem, Japonia i Korea Południowa od 2 dni): prognoza na pierwszy dzień podróży, godziny 07, 10, 13, 16, 19, 22. Zwinięta karta pokazuje temperaturę z 13:00.
- W trakcie podróży: temperatura dla bieżącej godziny, a maks. i min. z najbliższych 24 godzin.
- Po zakończeniu podróży oraz dla krajów bez danych karty nie ma i nie wysyłamy zapytania.
- Szansa na deszcz pod godziną od 30%. Zdanie „Deszcz ok. 15:00–20:00” dotyczy pierwszego ciągu godzin z szansą od 50%.
- Poza zakresem: ostrzeżenia pogodowe, prognoza na kolejne dni, powiadomienia, wpływ pogody na plan AI.

| Stan | Zwinięta karta | Po rozwinięciu |
|---|---|---|
| Ładowanie | szkielet w miejscu temperatury | szkielet paska godzin |
| Dane | temperatura | opis, odczuwalna, maks./min., 6 godzin, deszcz |
| Offline, dane sprzed najwyżej godziny | temperatura | to samo i „Zapisano 08:10” |
| Offline bez świeżych danych | „Brak danych” | „Pogoda wymaga internetu.” |
| Telefon zgłasza internet, ale go nie ma | „Brak danych” | „Pogoda wymaga internetu.” i „Spróbuj ponownie” |
| Błąd albo limit | „Brak danych” | „Nie udało się pobrać pogody. Reszta podróży działa normalnie.” i „Spróbuj ponownie” |
| Za wcześnie | „Wkrótce” | „Prognozy jeszcze nie ma. Pojawi się tutaj bliżej wyjazdu.” |

## Podejście
- Nowa Edge Function `weather` w tym samym układzie co `place-details`. Aplikacja wysyła kod lotniska i datę, a serwer sam bierze współrzędne z `airports.json`, więc funkcja nie służy do pytania o dowolny punkt na świecie.
- Klucz Google zostaje na serwerze: używamy istniejącego sekretu `GOOGLE_PLACES_API_KEY`. Limit: 50 zapytań na osobę dziennie.
- Google oddaje najwyżej 24 godziny na stronę. W trakcie podróży to jedno zapytanie, a 9 dni przed startem do 10 zapytań po kolei.
- W aplikacji prognoza jest tylko w pamięci (TanStack Query): odświeżana po 30 minutach, po godzinie usuwana. Bez SQLite, więc zakres offline się nie zmienia.
- Opisy pogody i ikony są nasze (i18n i lucide). Typy z Google mapujemy na 7 grup po słowach w nazwie (np. `SNOW`, `THUNDER`, `RAIN`), bo Japonia i Korea Południowa mają własne typy; nierozpoznany daje „Pochmurno”.
- Ruch: Reanimated i istniejące tokeny. Wysokość, treść i strzałka razem, 220 ms na otwarcie i 180 ms na zamknięcie, bez kaskady. Przy ograniczonym ruchu tylko przezroczystość do 120 ms.
- Odrzucone: wywołanie Google wprost z aplikacji, bo ujawnia klucz. Bez nowych zależności.

## Struktury danych (Zod)
Nowy plik `src/schemas/weather.ts`:
```ts
WeatherConditionSchema = z.enum(['clear', 'partly_cloudy', 'cloudy', 'wind', 'rain', 'thunderstorm', 'snow'])
WeatherRequestSchema = z.object({
  airport: IataCodeSchema,
  date: IsoDateSchema.nullable(), // null = najbliższe 24 godziny
})
WeatherHourSchema = z.object({
  time: IsoDateTimeSchema, // czas lokalny miejsca z offsetem
  temperatureC: z.number().min(-90).max(60),
  feelsLikeC: z.number().min(-120).max(90),
  condition: WeatherConditionSchema,
  isDaytime: z.boolean(),
  rainChance: z.int().min(0).max(100),
})
WeatherResponseSchema = z.object({ hours: z.array(WeatherHourSchema).min(1).max(24), fetchedAt: IsoDateTimeSchema })
WeatherErrorSchema = z.object({ error: z.enum(['invalid_input', 'unauthorized', 'limit_reached', 'upstream_failed']) })
GoogleForecastHoursSchema // tylko pola, których używamy
```
- `AiQuotaKindSchema` + `'weather'` i nowa migracja, która zmienia `ai_usage_kind_check`. Bez nowych tabel, więc bez nowych reguł RLS.

## Kroki
Jeden subagent naraz. Po każdym kroku verifier, commit i push.

- [x] 1. [backend] Schematy `weather.ts`, rodzaj limitu `weather` i migracja — skill: test-driven-development, supabase — najpierw testy: poprawne i błędne dane każdego schematu; zgodność rodzajów limitu z bazą — weryfikacja: verifier.
- [x] 2. [backend] Edge Function `weather` — skill: test-driven-development, security-and-hardening — najpierw testy: 405, 401, 400, 429; nieznane lotnisko; data poza zasięgiem; kilka stron; błąd na drugiej stronie; zwrot limitu tylko przy awarii Google; błędna odpowiedź Google; mapowanie wszystkich typów i typu nieznanego; klucz nie trafia do logów — weryfikacja: verifier.
- [x] 3. [backend] `src/lib/weather.ts` i `src/data/weather.ts`: okres (za wcześnie, przed, w trakcie, po, kraj bez danych), wybór sześciu godzin, maks./min., okno deszczu, pobranie danych — skill: test-driven-development — najpierw testy: 10 i 9 dni przed; Japonia 3 i 2 dni przed; ostatni dzień i dzień po; strefa inna niż telefonu; przejście przez północ i zmiana czasu; deszcz na początku, na końcu i brak — weryfikacja: verifier.
- [x] 4. [frontend] `useWeather` i `WeatherCard` ze wszystkimi stanami, wstawiona w `CurrentTrip`, teksty pl i en — skill: frontend-ui-engineering, test-driven-development — najpierw testy: każdy stan z tabeli; dane starsze niż godzina znikają offline; odświeżenie po powrocie sieci i aplikacji; zmiana podróży; podpis Google; przycisk z informacją rozwinięte/zwinięte — weryfikacja: verifier.
- [x] 5. [frontend] Rozwijanie, wybór godziny i dosuwanie ekranu, żeby karta nie chowała się pod paskiem — skill: emil-design-eng, choreograph — najpierw testy: wybór godziny zmienia odczyt; zamknięcie wraca do „teraz”; szybkie stuknięcia; ograniczony ruch; pełna etykieta godziny dla czytnika — weryfikacja: verifier, potem ui-critic.
- [x] 6. [orkiestrator] Dokumentacja (`backend.md`, `frontend.md`, `shared.md`, `overview.md`, `decisions.md`, `known-limitations.md`), polityka prywatności pl i en (Google dostaje położenie lotniska docelowego), cve-auditor, wdrożenie, tester na telefonie, verifier końcowy z CodeRabbit, PR — skill: documentation-and-adrs.

## Pliki
- Nowe: `src/schemas/weather.ts`, `supabase/migrations/<data>_weather_quota.sql`, `supabase/functions/weather/{index,handler,ports}.ts` i `deno.json`, `src/lib/weather.ts`, `src/data/{weather,app-weather}.ts`, `src/hooks/useWeather.ts`, `src/features/home/WeatherCard.tsx` oraz ich testy.
- Zmieniane: `src/schemas/{index,ai-usage}.ts`, `src/features/home/CurrentTrip.tsx`, `src/i18n/locales/{pl,en}.json`, `src/__tests__/app/home.test.tsx`, `docs/architecture/*`, `docs/legal/privacy-policy.{pl,en}.md`.

## Weryfikacja
- Po każdym kroku: pełne testy, `pnpm typecheck`, `pnpm lint`. Po kroku 1 także zgodność schematów z bazą.
- Na telefonie: podróż w trakcie, podróż za kilka dni, podróż za miesiąc, podróż zakończona, podróż do Wietnamu; tryb samolotowy przed otwarciem i po nim; oba motywy; pl i en; czcionka 1.3; ograniczony ruch; płynność rozwijania.

## Co musisz zrobić Ty (Kacper)
1. ~~Zaakceptuj plan albo zmień P1–P5.~~ Zrobione 2026-12-24.
2. **Przed testem na telefonie, w Google Cloud Console** (projekt z kluczem do miejsc):
   - włącz **Weather API**;
   - jeśli klucz ma ograniczenie do wybranych API, dopisz do niego Weather API;
   - ustaw dzienny limit zapytań dla Weather API: 330 mieści się w darmowych 10 000 miesięcznie; 1000 to najwyżej ok. 3 USD miesięcznie (po audycie; wcześniej proponowane 1000).
3. **Po kroku 5:** wdróż migrację i funkcję `weather` na Supabase albo daj mi na to osobną zgodę. Kolejność: najpierw migracja, potem funkcja, na końcu aplikacja.
4. **Test:** podłącz telefon i oceń, czy rozwijanie jest płynne.
5. **Na końcu:** przeczytaj zmianę w polityce prywatności i scal PR.

## Dziennik postępu
- 2026-12-24: plan zapisany i zaakceptowany z rekomendacjami P1–P5.
- 2026-12-24, krok 1: gotowy. 26 nowych testów (czerwone, potem zielone), kod zgodny z planem według verifiera. Dwa pełne przebiegi padły na limicie 15 s w niezwiązanych testach (`SettingsScreen`, `friends`) przy obciążonym Macu; te zestawy osobno przechodzą, a trzeci pełny przebieg jest zielony (330 zestawów, 7488 testów). Migracja niesprawdzona na bazie, tylko testem zgodności.
- 2026-12-24, krok 2: gotowy. Funkcja `weather`: 50 zapytań na dobę, 10 s na stronę i 15 s na całość. Testy `handler` nie były najpierw czerwone; zamiast tego celowo zepsuto kod na 9 sposobów i testy wykryły wszystkie. Pierwszy verifier dał FAIL: limit nie wracał, gdy czas minął w trakcie czytania odpowiedzi, i brakowało testów przypadków brzegowych. Po poprawce PASS: 333 zestawy, 7600 testów. Uwaga: nie uruchamiać `jest weather`, bo ścieżka worktree zawiera „weather” i wzorzec łapie wszystkie zestawy.
- 2026-12-24, krok 3: gotowy. Okres, godziny, maks./min., okno deszczu i pobieranie danych. Verifier PASS: 334 zestawy, 7638 testów; potem doszły testy strefy telefonu, zmiany czasu w trakcie deszczu i dwóch błędów serwera. Przed podróżą maks./min. i deszcz liczymy z całej doby, nie tylko z godzin 07–22.
- 2026-12-24, krok 4: gotowy. `useWeather` i `WeatherCard` na Home. Przegląd kodu wykrył pętlę płatnych zapytań (870 w 29 minut przy opóźnieniu sieci 2 s), niewidoczną w testach z natychmiastową odpowiedzią; naprawiona, a testy mają teraz opóźnienie. Pierwszy verifier dał FAIL: spóźniony zegar po „Spróbuj ponownie” i puste testy podpisu Google. Po poprawkach PASS: 336 zestawów, 7699 testów. Testy samej karty powstały po kodzie; sprawdzono je mutacjami. Podpis „Google Maps” jest szary (#5E5E5E) w jasnym motywie i biały w ciemnym, bo Google dopuszcza tylko te kolory i #1F1F1F.
- 2026-12-24, krok 5: gotowy. Rozwijanie, wybór godziny i dosuwanie ekranu. Pierwszy verifier dał FAIL: karta otwarta w trakcie ładowania nie dosuwała ekranu po nadejściu danych, zostawał odstęp 12 dp bez karty, a test czytnika ekranu nic nie wykrywał. Po poprawkach PASS. Pełny zestaw: jeden przebieg miał 118 błędów, gdy równolegle działały testy innej sesji; drugi, na tym samym kodzie, jest zielony (336 zestawów, 7740 testów).
- 2026-12-24, ui-critic po kroku 5: zgodność z projektem, trzy poprawki (kropla i temperatury przy dużej czcionce, etykieta nagłówka dla czytnika). Nieprzyjęte: szara część wykresu (w projekcie oznaczała minione godziny, z których zrezygnowaliśmy) i mniejszy margines karty (zostaje jak w `Card`).
- 2026-12-24, krok 6 w toku: dokumentacja i polityka prywatności (pl, en, w dokumentach i w aplikacji) gotowe. Verifier PASS: 336 zestawów, 7760 testów. Zostały: audyt bezpieczeństwa, wdrożenie, test na telefonie, verifier końcowy, PR.
- 2026-12-24, audyt bezpieczeństwa: czysto, można wdrażać i testować na telefonie. Jedno średnie ryzyko: jedno zapytanie o odległy dzień to do 10 płatnych stron Google, więc jedno konto może wywołać 500 na dobę. Twardą granicą kosztów jest dzienny limit w Google Cloud.
- 2026-12-24, wdrożenie (zgoda Kacpra: „Wdrażaj”): migracja `20261224120000` i funkcja `weather` są na Supabase Travelo. Funkcja startuje na serwerze i odrzuca niezalogowanych (401 z naszego kodu). Prawdziwa odpowiedź Google wymaga zalogowanej aplikacji, więc sprawdzi ją test na telefonie.
- 2026-12-24, symulator iPhone 17e (Expo Go, konto Kacpra, trwająca podróż do Auckland): prawdziwa prognoza z Google działa, godziny są w strefie celu, wybór godziny, zamykanie, dosuwanie ekranu, jasny i ciemny motyw oraz największa zwykła czcionka działają; po angielsku. Kilka otwarć karty to 1 zapytanie w bazie. Niesprawdzone: podróż przed wyjazdem, za miesiąc i do kraju bez danych (na koncie jest jedna podróż), offline, Android, płynność na prawdziwym telefonie.
- 2026-12-24, trzy podróże testowe za zgodą Kacpra (dodane do jego konta i usunięte, została tylko Auckland): Delhi za 4 dni pokazuje prognozę na dzień 1 (pełne godziny na karcie nie dowodzą poprawnej strefy, bo kod zawsze wpisuje „:00”), Rzym za miesiąc pokazuje „Soon”, Hanoi nie ma karty. Razem 3 zapytania. Znaleziony błąd: bez podpisu Google tytuł karty nie jest wyśrodkowany; poprawka w tym samym kroku.
- 2026-12-24, koniec kroku 6: test w symulatorze zamiast na telefonie (Kacper: „odpal na symulatorze”). CodeRabbit na całej gałęzi: 9 uwag, żadnej poważnej; wzmocnione trzy słabe testy. Pełny zestaw: 336 zestawów, 7764 testy. Po ostatnich drobnych zmianach, zgodnie z decyzją Kacpra, tylko testy związane z pogodą: 571, zielone. Niezależny przegląd kodu: PASS.

## Ryzyka i otwarte pytania
- P1–P5 rozstrzygnięte: D1–D5.
- Animacja wysokości może przycinać na słabszych Androidach. Jeśli tak będzie na telefonie, karta otworzy się bez animacji wysokości, z samym pojawieniem się treści.
- Lotnisko bywa daleko od centrum, a w górach pogoda może się różnić od tej w mieście.
- Japonia i Korea Południowa wymagają dodatkowego podpisu Weathernews po japońsku lub koreańsku; dodamy go w rozwiniętej karcie.
- Nie sprawdzono na żywo odpowiedzi Google, bo Weather API nie jest potwierdzone jako włączone. Testy użyją przykładów z dokumentacji, a pierwsze prawdziwe zapytanie będzie po wdrożeniu.
- Strefy z półgodzinnym przesunięciem (Indie, Nepal): zakładamy, że Google podaje pełne godziny lokalne. Nadal niesprawdzone: karta Delhi tego nie pokaże, trzeba zobaczyć `minutes` w surowej odpowiedzi Google; jeśli zwraca np. 13:30, trzeba dodać minuty do schematu.
- W dobie 25-godzinnej wypada godzina 23:00. Karta kończy się na 22:00, więc tego nie widać.
- Sprawdzone po wdrożeniu: `AbortSignal.any` i import `airports.json` działają na serwerze (prawdziwe odpowiedzi dla AKL i DEL, 2026-12-24).
- Do oceny na telefonie: dosuwanie ekranu używa systemowego przewijania, więc może trwać inaczej niż 220 ms karty; sprawdzić też otwarcie na samym końcu listy.
- Po ręcznym przestawieniu zegara telefonu pogoda może zostać na ekranie do 30 minut za długo.
- Po wyczerpaniu dziennego limitu w Google Cloud pogoda nie działa nikomu do końca doby, a jedno złośliwe konto może go zużyć. Jeśli to się zdarzy: liczyć limit użytkownika od każdej strony Google. Klucz jest wspólny z miejscami.
- Osobne zadanie: `place-details` też nie zwraca limitu, gdy czas minie w trakcie czytania odpowiedzi.
- Rozstrzygnięte (Kacper, 2026-12-24, „Popraw tekst”): polityka mówiła, że liczniki użyć trzymamy „przez dobę, której dotyczą, i krótko potem”, a tabela `ai_usage` kasuje je dopiero razem z kontem. Zdanie brzmi teraz „do usunięcia konta” (md, teksty w aplikacji, test). Kasowania starych liczników nie dodajemy.
- Do decyzji: regulamin (punkt 6.4) wymienia od Google tylko dane o miejscach. Dopisanie pogody wymaga zapowiedzi w aplikacji 14 dni wcześniej, więc regulamin zostaje bez zmian.

Źródła (sprawdzone 2026-12-24): [prognoza godzinowa](https://developers.google.com/maps/documentation/weather/reference/rest/v1/forecast.hours/lookup), [kraje](https://developers.google.com/maps/documentation/weather/coverage), [cennik](https://developers.google.com/maps/billing-and-pricing/pricing), [podpis](https://developers.google.com/maps/documentation/weather/policies), [warunki EOG, pkt 23](https://cloud.google.com/terms/maps-platform/eea/maps-service-terms), [Open-Meteo](https://open-meteo.com/en/pricing), [WeatherKit](https://developer.apple.com/weatherkit/).
