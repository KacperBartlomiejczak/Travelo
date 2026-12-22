# Zadanie: dokumenty prawne na premierę (regulamin, polityka prywatności, sklepy)
Status: zablokowane — czeka na adres do korespondencji (kroki 1–5 zrobione, PR nie otwarty)

## Zrozumienie i założenia
- Cel: regulamin, polityka prywatności i strona usuwania konta mają opisywać aplikację taką, jaka wychodzi na premierę: Android **i iOS**, płatna subskrypcja PRO, Sentry, RevenueCat, Google Places, Gemini (Discover, import biletu, **AI plan podróży**).
- Decyzje Kacpra (2026-12-21):
  - D1 — usługodawca: **działalność nierejestrowana** (osoba fizyczna) + adres do korespondencji (art. 5 u.ś.u.d.e.).
  - D2 — PRO w regulaminie: **ogólna sekcja**: darmowa wersja podstawowa + opcjonalna, automatycznie odnawiana subskrypcja miesięczna/roczna przez Google Play / App Store; cena widoczna w sklepie; bez listy funkcji i cen w regulaminie.
  - D3 — Google Routes, WeatherAPI, Foursquare Places API: **dopisywane razem z każdą funkcją**; teraz tylko gotowe szkice klauzul i reguła w `docs/legal/README.md`.
  - D4 — premiera: **Android i iOS**.
- Znalezione luki w obecnych tekstach (`origin/main` 171586f):
  - regulamin mówi „darmowa” (sekcje 1.4 i 9.1), nie ma PRO, App Store ani klauzul wymaganych przez Apple dla własnej EULA;
  - polityka nie opisuje AI planu podróży (`generate-trip-plan`, `replan-day`: zainteresowania podróżnych jako `P1…Pn` bez imion, miasta, daty, narzędzie `search_places`) ani `place-details`; sekcja 2.10 i strona usuwania konta znają tylko Google Play;
  - brak adresu usługodawcy;
  - paywall nie ma linków do regulaminu i polityki (Apple wymaga ich przy subskrypcjach, wytyczna 3.1.2).
- Tekst w aplikacji pochodzi z i18n (`legal.*` w `src/i18n/locales/{pl,en}.json`), więc zmiana dokumentów = Markdown w `docs/legal/` + i18n.
- Te teksty pisze AI — to nie jest porada prawna; przed publikacją przegląd prawnika (zostaje w README).

## Podejście
Najpierw Markdown (źródło do przeglądu przez Kacpra i prawnika), potem ta sama treść w i18n, na końcu konfiguracja sklepów i paywalla jako lista kontrolna. Bez nowych zależności, bez zmian w schemacie danych.

## Struktury danych (Zod)
Bez zmian. `LegalDocumentSchema` (`src/schemas/legal.ts`) wystarcza: sekcje z akapitami.

## Testy
- Krok 3 (red najpierw): w `src/__tests__/app/legal.test.tsx` test, że regulamin pl/en ma sekcję o subskrypcji PRO i nie zawiera zdania o darmowej aplikacji, a polityka ma sekcję o AI planie podróży; oba języki mają tyle samo sekcji.
- Istniejące testy `legal.test.tsx` i `src/schemas/__tests__/legal.test.ts` zostają zielone.

## Pliki
- `docs/legal/terms.{pl,en}.md`, `docs/legal/privacy-policy.{pl,en}.md`, `docs/legal/delete-account.{pl,en}.md`, `docs/legal/README.md`
- `src/i18n/locales/{pl,en}.json` (tylko `legal.*`), `src/__tests__/app/legal.test.tsx`
- `docs/architecture/flows/features/legal-pages.md`, `docs/architecture/decisions.md`

## Skille
- better-writing — kroki 1–2 — jasny, prosty język tekstów dla użytkownika
- test-driven-development — krok 3 — test przed zmianą i18n
- documentation-and-adrs — krok 5 — wpis decyzji

## Kroki
- [x] 1. [docs, ja] Regulamin pl/en: usługodawca wg D1 (adres jako `[ADRES DO KORESPONDENCJI]` do czasu, aż go podasz); nowa sekcja „Travelo PRO” wg D2 (zakup i zwroty na zasadach sklepu, odnawianie, anulowanie w ustawieniach sklepu, prawa konsumenta zachowane); sekcja 6 rozszerzona o AI plan podróży i zmianę planu dnia; sekcja „App Store” z klauzulami minimalnymi Apple (Apple nie jest stroną, wsparcie, gwarancja, roszczenia, Apple jako beneficjent); poprawka sekcji o odpowiedzialności (już nie „bezpłatnie”); nowa data wersji. — skill: better-writing — weryfikacja: verifier (zgodność z kodem i D1–D4).
- [x] 2. [docs, ja] Polityka pl/en + strona usuwania konta: adres w sekcji 1; nowa sekcja o AI planie podróży (co idzie do Gemini i Google Places, przechowujemy tylko identyfikatory miejsc); App Store/Apple jako osobny administrator przy PRO; RevenueCat także na iOS; anulowanie subskrypcji w App Store przed usunięciem konta; nowa data wersji. — skill: better-writing — weryfikacja: verifier.
- [x] 3. [frontend] i18n `legal.*` pl/en = treść z kroków 1–2. — skill: test-driven-development — najpierw testy: patrz „Testy” — weryfikacja: verifier, `pnpm test`, `pnpm typecheck`, `pnpm lint`.
- [x] 4. [docs, ja] Lista kontrolna sklepów w `docs/legal/README.md`: linki do regulaminu i polityki w paywallu RevenueCat (ustawienia paywalla w dashboardzie, bez kodu), App Store Connect (URL polityki, EULA = nasz regulamin, App Privacy), Google Play (URL polityki, Data safety, URL usuwania konta); szkice klauzul i reguła „funkcja z nowym API aktualizuje dokumenty” dla Google Routes, WeatherAPI i Foursquare (D3, z wymaganiami atrybucji do sprawdzenia przy każdej funkcji). — weryfikacja: verifier.
- [x] 5. [docs, ja] `legal-pages.md` i wpis w `decisions.md` (D1–D4). Także `context/app-context.md`: PRO odblokowuje „Przebuduj resztę dnia”. — skill: documentation-and-adrs — weryfikacja: verifier na końcu planu (z CodeRabbit), potem cve-auditor i tester: ekran regulaminu i polityki na urządzeniu w pl i en.
- Po każdym kroku: commit, push gałęzi `docs/legal-launch`.

## Dziennik postępu
- Krok 1: regulamin pl/en przepisany (usługodawca D1, pkt 7 PRO D2, pkt 12 App Store D4, pkt 6 z „Plan” i „Przebuduj resztę dnia”, limity AI bez liczb — aplikacja pokazuje licznik tylko w Odkrywaj, inne funkcje mówią o wyczerpaniu) · verifier PASS (1 drobna uwaga: pl 11.3 bez „w Polsce / instytucji w Twoim kraju” — poprawione) · użyty skill: better-writing · odstępstwa: brak. Znalezione: `replan-day` wymaga PRO, a `context/app-context.md` mówi „PRO unlocks nothing yet” — poprawka w kroku 5.
- Krok 2: polityka pl/en (administrator D1, pkt 2.6 o „Plan” i „Przebuduj resztę dnia” — do Gemini idą zainteresowania jako P1…Pn, tekst „Inne” trafia do Gemini i nie jest zapisywany; App Store/Apple w pkt 2.10, 4, 5, 6, 8) i strona usuwania konta (anulowanie na iPhonie) · verifier FAIL (zdanie o zapisanym planie za wąskie, „zdjęcia” w planie, „Przebuduj” wysyła miejsca z planu tylko jako id) → poprawione → verifier PASS · użyty skill: better-writing · odstępstwa: brak. Do kroku 3: tekst w aplikacji (i18n) nadal stary.
- Krok 3: testy napisane (red ✓: 4 testy w `legal.test.tsx` — brak sekcji 7 PRO, „bezpłatne”, wersja 20 lis, brak „Przebuduj resztę dnia” i App Store) · `legal.terms` i `legal.privacy` w `pl.json`/`en.json` wygenerowane z Markdowna · green ✓ (pełny zestaw: 301 zestawów, 6450 testów; typecheck, lint ✓) · weryfikacja: **bez verifiera na polecenie Kacpra (2026-12-21)**, zamiast tego własne sprawdzenie: zgodność i18n z Markdownem 1:1 (83/106 linii, 0 braków) · odstępstwa: zakres rozszerzony o `src/schemas/__tests__/legal.test.ts` (oczekiwana data regulaminu 20 lis → 21 gru, test nadal sprawdza dokładną datę) · uwaga: `TripsDrawer.test.tsx` raz nie przeszedł pod obciążeniem, w kolejnym przebiegu zielony (prawdopodobnie niestabilny).
- Krok 4: README — lista kontrolna sklepów i paywalla, reguła nowych API (D3) ze szkicami klauzul dla Google Routes, WeatherAPI, Foursquare, notatki dla Kacpra (adres = znacznik, D1, D2 zrobione) · verifier PASS · po uwagach verifiera: region Supabase bez nieistniejącego znacznika, wymagania sklepów oznaczone „sprawdź aktualny tekst” · odstępstwa: brak.
- Krok 5: `decisions.md` (wpis D1–D4), `legal-pages.md` (zasady konwersji, znacznik adresu, testy), `app-context.md` (PRO odblokowuje „Przebuduj resztę dnia”) · końcowy verifier z CodeRabbit: FAIL — (1) znacznik adresu trafiłby na GitHub Pages po merge'u do `main` (workflow `legal-pages.yml`), (2) `TripsDrawer.test.tsx` niestabilny pod `--maxWorkers=2` · ponowny pełny przebieg: 301/301 zestawów, 6450/6450 testów ✓; typecheck, lint ✓ · treść kroku 5 potwierdzona w kodzie · użyty skill: documentation-and-adrs · **blokada: nie otwierać PR ani nie mergować, dopóki Kacper nie poda adresu** (wtedy podmiana w `docs/legal/terms.*`, `privacy-policy.*`, `legal.*` w i18n, ponowny verifier, cve-auditor, tester na urządzeniu).

## Ryzyka i otwarte pytania
- **Adres do korespondencji** — potrzebny przed publikacją (krok 1–2 zostawia znacznik).
- Działalność nierejestrowana: limit przychodu i rozliczenie podatku sprawdź z księgowym; sklepy rozliczają VAT jako pośrednik, ale to też do potwierdzenia.
- iOS: RevenueCat ma dziś tylko aplikację Play Store — brakuje aplikacji App Store i produktów (osobne zadanie).
- iOS, wytyczna Apple 4.8: logowanie przez Google/Discord może wymagać „Sign in with Apple” lub równoważnej opcji — ryzyko odrzucenia, osobne zadanie.
- Gemini musi być na płatnym planie przed publikacją (D17) — polityka już to obiecuje.
- Nadal otwarte z README: umowy powierzenia (DPA) z Supabase, Sentry i RevenueCat; wiek 16+; terminy 14/30 dni; przegląd prawnika.
