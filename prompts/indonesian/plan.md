# Zadanie: język indonezyjski
Status: w trakcie (zaakceptowany przez Kacpra 2026-12-24)
Gałąź: `feature/indonesian`

## Zrozumienie i założenia
Rodzina dziewczyny Kacpra korzysta z całej aplikacji po indonezyjsku, łącznie z planem AI i opisami miejsc. Na telefonie ustawionym na indonezyjski język włącza się sam.

- D1 (Kacper, 2026-12-24): ton formalny, „Anda”.
- D2: wybór języka jako wiersz i lista w panelu.
- D3: polityka prywatności i regulamin także po indonezyjsku, w aplikacji i na stronie.
- Poza zakresem: strona marketingowa, mail z kodem logowania i systemowe pytania o aparat i zdjęcia (dwa ostatnie są dziś tylko po angielsku).

## Podejście
Nowy słownik `id.json` obok `pl.json` i `en.json`; `en` zostaje językiem zapasowym. Jeden `LocaleSchema` zastępuje rozproszone `'pl' | 'en'`, a jeden helper zastępuje pięć powtórzeń `startsWith('pl') ? 'pl' : 'en'`, przez które indonezyjski dostawałby angielski plan.

**Kwoty:** Indonezyjczycy piszą `50.000`. Dziś przy przecinku dziesiętnym kropka też jest separatorem dziesiętnym, więc `50.000` IDR byłoby odrzucone. Dla `id` kropka przed trzema cyframi oznacza tysiące.

## Struktury danych (Zod)
```ts
// src/schemas/common.ts (przeniesione z trip-plan.ts; używa go też place.ts)
export const LocaleSchema = z.enum(['pl', 'en', 'id']);
// src/schemas/preferences.ts
export const LanguagePreferenceSchema = z.enum(['system', ...LocaleSchema.options]);
```
Bez migracji: język jest zapisany tylko na telefonie.

## Wybór języka: wygląd i ruch
Wiersz „Język” z aktualną wartością (56 dp) otwiera istniejący `BottomSheet` z czterema wierszami po 56 dp: System, Polski, English, Bahasa Indonesia. Wybrany ma znaczek 20 dp z prawej. Dotknięcie zapisuje język i zamyka panel.

| Element | Rola | Start | Czas | Ruch | Relacja |
|---|---|---|---|---|---|
| Wciśnięcie wiersza | odpowiedź na dotyk | 0 ms | 100 ms | skala 1 → 0,99 i tło | — |
| Panel, otwarcie | główny | po puszczeniu | 220 ms | wjazd z dołu o własną wysokość (ok. 340 dp + margines systemowy) | — |
| Przyciemnienie tła | dekoracja | z panelem | 220 ms | tylko przezroczystość 0 → 1 | razem |
| Wybór języka | stan | po puszczeniu | 0 ms | znaczek i teksty zmieniają się od razu, lekka wibracja | razem z zamknięciem |
| Panel, zamknięcie | główny | po wyborze | 180 ms | zjazd tą samą drogą | razem |

Krzywa: `easeOutStrong` (0.23, 1, 0.32, 1). Ograniczony ruch: samo przenikanie do 120 ms, bez przesuwania i skali. Wszystkie wartości są już w tokenach.

Celowo bez ruchu: wiersze listy (wjeżdżają razem z panelem), znaczek (panel od razu się zamyka), teksty aplikacji (animowanie całego ekranu utrudnia czytanie).

## Testy
- Schematy: `id` przechodzi, `de` nie.
- i18n: telefon `id-ID` → `id`; zapisany wybór wygrywa; te same klucze co `en` (dla liczby mnogiej wystarczy `_other`); te same zmienne `{{…}}`; brak pustych tekstów; polyfill reguł liczby mnogiej.
- Kwoty w `id`: `50.000`, `1.500.000,50`, `1500,5` przechodzą; `1.50,0` nie; pl i en bez zmian.
- AI: prompty mówią `Indonesian`; Google dostaje `languageCode: 'id'`; każdy ekran wysyła `locale: 'id'`.
- Ustawienia: wiersz otwiera listę, wybór zmienia język i zamyka panel, czytnik ekranu widzi zaznaczenie.
- Dokumenty: `id` ma tyle samo sekcji co `pl` i `en`, a tekst zgadza się z `docs/legal`.

## Pliki
`src/schemas/{common,trip-plan,place,preferences}.ts`, `src/lib/{money,place-types,plan-prompt,adjust-prompt,replan-prompt}.ts`, `supabase/functions/{generate-trip-plan,place-details,recommend-places}/`, `src/i18n/`, `src/features/{discover,plan,profile}/`, `docs/legal/*.id.md`, testy, `docs/architecture/`, `context/`, `CLAUDE.md`.

## Skille
- `test-driven-development` — kroki 1–5.
- `better-writing` — kroki 2 i 5, teksty.
- `emil-design-eng`, `animate`, `choreograph` — krok 4, wartości z tabeli wyżej.

## Kroki
- [x] 1. [backend] Schematy, kwoty, prompty i Edge Functions — najpierw testy.
- [x] 2. [frontend] `id.json` bez dokumentów prawnych (ok. 760 tekstów), wykrywanie języka, liczba mnoga — najpierw testy.
- [x] 3. [frontend] Ekrany planu i „Odkryj” wysyłają `id`; daty i godziny — najpierw testy.
- [x] 4. [frontend] Wiersz i lista języków w Ustawieniach — najpierw testy.
- [x] 5. [orkiestrator + frontend] Polityka, regulamin i usuwanie konta po indonezyjsku — najpierw testy zgodności.
- [ ] 6. [orkiestrator] ui-critic, cve-auditor, test na telefonie (długie teksty, duża czcionka, 360 dp), dokumentacja, końcowy verifier, PR.
- [x] 7. [po zgodzie Kacpra] Wdrożenie `generate-trip-plan`, `replan-day`, `adjust-plan`, `place-details`, `recommend-places` **przed** wydaniem aplikacji. Stare wersje działają dalej.

## Dziennik postępu
- Krok 1 (2026-12-24): `LocaleSchema` w `src/schemas/common.ts` z `id`, nazwa języka w promptach z jednej mapy, kwoty `id` z kropką jako separatorem tysięcy · red ✓ → green ✓ · po przeglądzie poprawione zero na początku (`0.500` KWD to pół dinara, nie 500) · pełny zestaw 329/329 plików, 7497/7497 testów, typecheck i lint zielone · verifier: PASS. Brak migracji (język jest tylko w telefonie). Do sprawdzenia na telefonie: `1500,5` w języku indonezyjskim (separator dziesiętny bierze się z `Intl` w Hermesie).
- Krok 2 (2026-12-24): `src/i18n/locales/id.json` (722 teksty, bez `legal`), stary kod Androida `in` → `id`, liczba mnoga dla `id` · kod powstał przed testami; red odtworzony przez cofnięcie plików, potem green ✓ · orkiestrator przeczytał całość i poprawił 4 teksty · 330/330 plików, 7509/7509 testów · verifier: PASS. Krok 5 musi świadomie zmienić dwa testy, które pilnują braku `legal`.
- Do przejrzenia przez osobę mówiącą po indonezyjsku (najmniej pewne): powody w „Sesuaikan” (`Bukan selera kami`, `Jadwal terlalu padat`), tempo planu (`Santai`, `Jadwal padat`), „pasuje do” (`aktivitas fisik`, `bersantai, belanja, atau fotografi`), `Landmark & arsitektur`, `Jajanan kaki lima & pasar`, `Rombongan lelah`, budżet (`Terpakai`, `Sisa`), wiadomość z kodem teman, `Edit` przy zainteresowaniach.
- Do sprawdzenia na telefonie (dłuższe niż pl/en): `Pengeluaran` w dolnym pasku, `Buat rencana dengan AI`, `Tampilkan anggaran`, `Pertahankan yang lama`, `Tambah penerbangan (n)`, `Sudah pernah ke sana`, `Siapa yang membayar`.
- Zgoda na krok 7 (Kacper, 2026-12-24, „tak mozesz”): po testach wdrożyć na produkcyjny Supabase `generate-trip-plan`, `replan-day`, `adjust-plan`, `place-details`, `recommend-places`. Potem instalacja gotowej wersji na iPhonie i Androidzie („jak wszystko skonczysz masz to zainstalowac”).
- Krok 3 (2026-12-24): jeden `toLocale` (`src/lib/app-locale.ts`) zamiast pięciu warunków pl/en; godziny transitu 24 h z dwiema cyframi · red ✓ (wysyłane `en`, `4.10`) → green ✓ · pamięć podręczna miejsc ma język w kluczu, bez zmian · kwoty w IDR pokazują kod waluty (`1.500.000 IDR`), jak w innych językach.
- Krok 4 (2026-12-24): wiersz „Język” otwiera panel z czterema opcjami · red ✓ (8 testów, brak panelu) → green ✓ · kroki 3–4: 331/331 plików, 7533/7533 testów · verifier: PASS. Do sprawdzenia na telefonie: `Bahasa Indonesia` w wierszu przy 360 dp i dużej czcionce.
- Krok 5 (2026-12-24): `legal` w `id.json` wygenerowany z `docs/legal/*.id.md` skryptem, który odtwarza pl i en bez różnic · red ✓ (17 testów, brak `legal`) → green ✓ · 331/331 plików, 7543/7543 testów · verifier: PASS (fakty, terminy, limity i nazwy firm zgodne z en i pl). Link do usuwania konta w `id` prowadzi na gettravelo.app; ta strona zadziała po scaleniu `feature/legal-on-website` i tej gałęzi.
- Audyt bezpieczeństwa (2026-12-24): czysto dla zmian z tej gałęzi; nieprzejrzane: zmiany czysto klienckie z `main` od poprzedniej instalacji. `pnpm audit --prod`: 1 krytyczna i 12 poważnych, żadna nie dotyczy funkcji (tylko `zod` i `supabase-js`) ani działającej aplikacji: `cross-spawn` (tylko Windows) i `node-forge` są w narzędziach Expo, `domutils` w parserze CSS `react-native-svg`, którego nie używamy.
- Krok 7 (2026-12-24): za zgodą Kacpra wdrożone z `9d3de486` (`--use-api`): `place-details` v13, `recommend-places` v17, `replan-day` v10, `adjust-plan` v3, `generate-trip-plan` v20; `verify_jwt` włączone, OPTIONS daje 405 z handlera, POST bez logowania 401. Prawdziwe zapytania po indonezyjsku do Google i Gemini jeszcze niesprawdzone.
- Krok 6, ui-critic (2026-12-24): FAIL → poprawione: nazwy zakładek zmniejszają się zamiast ucinać („Pengeluaran” ma 68 dp), wartość w wierszu Ustawień zajmuje najwyżej 40% i się zawija, panel języka zostaje w języku, w którym go otwarto, opcje równo z tytułem. Pierwsza wersja dostała FAIL od verifiera (Android, „Wykres budżetu” przy 1,3), druga PASS: 331 plików, 7547 testów. W symulatorze (iOS 27.3, język telefonu `id`) ekran powitalny, logowanie i polityka prywatności są po indonezyjsku, nic się nie ucina.
- Znane: Jest uruchomiony dla samego `SettingsScreen.test.tsx` nie kończy procesu bez `--forceExit` (było tak przed poprawkami z kroku 6).
- Instalacja (2026-12-24): iPhone 13 ma wersję z tą gałęzią i `fix/cover-ring` (ważna do 2026-12-31 13:54); Android: build EAS `3025dc26`, zainstalowany 2026-12-24 15:47.
- Końcowy verifier (2026-12-24): PASS, CodeRabbit 12 uwag, z tego 2 prawdziwe i drobne. Poprawione: dokumentacja kopii `id`. Do decyzji Kacpra (stara luka we wszystkich trzech językach): `delete-account.*.md` mówi, że nic więcej nie zostaje, a polityka podaje raporty Sentry do 90 dni i historię Brevo przez miesiąc.
- Kolejność scalania: najpierw `feature/legal-on-website`, potem ta gałąź (konflikty w `decisions.md` i `legal-pages.md`; test sześciu stron i `sitemap.xml` trzeba rozszerzyć o `id`).

## Ryzyka i otwarte pytania
- P1 (zaakceptowane z planem): indonezyjskie dokumenty mówią, że przy rozbieżności obowiązuje wersja polska; do sprawdzenia przez prawnika.
- Tłumaczenie robi AI. Przed rozesłaniem powinna je przejrzeć osoba mówiąca po indonezyjsku, najlepiej na działającej aplikacji.
- Bez kroku 7 plan AI i „Odkryj” zwrócą błąd użytkownikom z językiem indonezyjskim.
- Plany już wygenerowane zostają w języku, w którym powstały.
- Paywall RevenueCat ma teksty pl i en; indonezyjski trzeba dodać w panelu.
- 2026-12-24 — Scalono `origin/main` (bb4f2c24, pogoda): konflikty w `backend.md`, `decisions.md`, `shared.md`; dodane indonezyjskie teksty pogody i zmiany w polityce prywatności oraz stronie usuwania konta. Powiązane testy: 18 plików, 510 testów, typy i lint zielone, verifier PASS.
- 2026-12-24 — Po scaleniu PR #134 ponownie scalono `origin/main` (bb29d329): konflikty w `decisions.md` i `legal-pages.md`; test stron i mapa strony obejmują też `id`.
