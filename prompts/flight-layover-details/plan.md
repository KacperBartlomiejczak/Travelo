# Zadanie: Szczegóły przesiadek lotu (flight-layover-details)
Status: w trakcie (iteracja 2 zaakceptowana przez Kacpra 2026-12-01) — iteracja 1 zrobiona i zmerge'owana do `feature/alpine-redesign` (f4e76e3)

## Zrozumienie i założenia
Prośba Kacpra: „jak klikne na flight to pokaza mi sie kazda przesiadka”. Na ekranie 1A (karta „Flights” w `src/features/home/CurrentTrip.tsx`) wiersz Outbound / Return pokazuje dziś tylko pierwszy wylot → ostatni przylot, łączny czas i etykiety przesiadek. Po kliknięciu wiersza ma się pokazać każdy odcinek lotu z przesiadkami.

Decyzje Kacpra (2026-12-01):
- **Baza gałęzi:** gałąź oparta o `feature/alpine-redesign` (nie o `origin/main`), merge dopiero po redesignie.
- **Interakcja:** bottom sheet (jak `TripDetailsSheet` / `BudgetSheet`), nie rozwijanie wiersza ani osobny ekran.
- **Wiersz odcinka:** numer lotu (jeśli jest), `WAW 12:00 → DXB 20:30` w czasie lokalnym lotnisk, `+N` gdy przylot jest innego dnia niż wylot tego odcinka, czas lotu odcinka. Między odcinkami istniejący `LayoverLabel` („3h 15m przesiadki w DXB”). Bez stref czasowych przy godzinie.
- **Lot bez przesiadek:** wiersz **nie** jest klikalny (klikalne tylko kierunki z ≥ 2 odcinkami).
- **Długa przesiadka:** bez ostrzeżenia (zwykły `LayoverLabel`); próg to osobna decyzja.

Założenia (z kodu, nie zgadywane):
- Odcinki są już załadowane na 1A (`useCurrentTrip` → `overview.segments`), więc **brak zmian w danych, Zod, migracjach i Supabase**.
- Offline: arkusz czyta te same dane z cache (`trip_overview_cache`), więc działa offline bez dodatkowej pracy; nie ma stanu ładowania/błędu (dane już są na ekranie).
- Kierunek `internal` nadal pomijany na karcie (jak dziś) — poza zakresem.

## Podejście
Nowy komponent `FlightLegsSheet` w nowym pliku `src/features/home/FlightLegsSheet.tsx` (na `BottomSheet`), montowany przez istniejący stan `sheet` w `CurrentTrip`. W `CurrentTrip.tsx` tylko minimalny haczyk: `DirectionRow` staje się `Pressable` (gdy ≥ 2 odcinki) i ustawia `sheet` na `'flight-outbound'` / `'flight-return'`. Główna sesja wciąż edytuje `CurrentTrip.tsx` (D48 ikona samolotu, D49 wiersz organizatora) — nasza zmiana dotyka tylko `FlightsCard`/`DirectionRow` i bloku arkuszy, żeby konflikt przy merge był mały.
Odrzucone: rozwijanie wiersza w miejscu — więcej zmian w `CurrentTrip.tsx`, który jest w trakcie edycji w redesignie.

## Struktury danych (Zod)
Bez zmian. Używamy istniejącego `FlightSegment` (`src/schemas/flight.ts`): `flightNumber?`, `fromIata`, `toIata`, `departAt`, `departTz`, `arriveAt`, `arriveTz`, `order`, `direction`.

## Testy
- `src/features/home/__tests__/FlightLegsSheet.test.tsx` (nowy): tytuł „Outbound · <dzień>”; każdy odcinek w kolejności `order` z lotniskami, godzinami lokalnymi lotniska (strefa lotniska, nie urządzenia), numerem lotu gdy jest i jego brakiem gdy nie ma, czasem lotu odcinka, `+1` gdy przylot jest następnego dnia; `LayoverLabel` między odcinkami z poprawnym czasem i lotniskiem; zamknięcie woła `onClose`.
- `src/__tests__/app/home.test.tsx` (rozszerzenie): klik w wiersz Outbound z przesiadką otwiera arkusz z każdym odcinkiem; wiersz bez przesiadek nie jest przyciskiem (brak `accessibilityRole="button"`, klik nic nie otwiera); wiersz z przesiadką ma rolę przycisku i etykietę dostępności.

## Pliki
- nowy: `src/features/home/FlightLegsSheet.tsx`, `src/features/home/__tests__/FlightLegsSheet.test.tsx`
- zmiana: `src/features/home/CurrentTrip.tsx` (tylko `FlightsCard`, `DirectionRow`, typ `Sheet`, blok arkuszy), `src/__tests__/app/home.test.tsx`
- zmiana: `src/i18n/locales/en.json`, `src/i18n/locales/pl.json` (nowe klucze, np. `home.flightLegsHint` = „Show every leg” / „Pokaż wszystkie odcinki” dla dostępności; teksty odcinków z istniejących kluczy tam, gdzie się da)
- docs (orkiestrator): `docs/architecture/frontend.md` (wiersz trasy `/`), `docs/architecture/flows/features/trip-home.md`, `docs/architecture/decisions.md`

## Skille
- `test-driven-development` — kroki 1–2 — red → green dla każdego zachowania
- `frontend-ui-engineering` — kroki 1–2 — dostępność (rola przycisku, etykiety), tokeny motywu

## Kroki
- [x] 1. [frontend] `FlightLegsSheet` — skill: test-driven-development, frontend-ui-engineering — najpierw testy: `FlightLegsSheet.test.tsx` (lista wyżej) — weryfikacja: verifier PASS, pełny suite + typecheck + lint zielone
- [x] 2. [frontend] Klikalny wiersz kierunku z przesiadką w `CurrentTrip.tsx` otwiera `FlightLegsSheet` — skill: test-driven-development, frontend-ui-engineering — najpierw testy: rozszerzenie `home.test.tsx` — weryfikacja: verifier PASS, pełny suite + typecheck + lint zielone
- [x] 3. [docs] Aktualizacja `docs/architecture/` (frontend.md, trip-home.md, decisions.md) — orkiestrator — weryfikacja: verifier końcowy całej gałęzi (z CodeRabbit), cve-auditor, potem tester na telefonie: klik w lot z przesiadką → arkusz z odcinkami; lot bez przesiadek nieklikalny; tryb ciemny; offline

Fale (task-planner):
- Fala 1: krok 1 — właściciel wszystkich nowych kluczy i18n (`en.json`, `pl.json`).
- Fala 2 (po 1): krok 2 (tylko `CurrentTrip.tsx` + `home.test.tsx`, i18n tylko odczyt) równolegle z krokiem 3 (docs, orkiestrator) — pliki się nie pokrywają.
- Fala 3: verifier całej gałęzi (CodeRabbit) → cve-auditor → tester.

## Dziennik postępu
- Krok 1: testy napisane (red ✓ — „Cannot find module '../FlightLegsSheet'”) · nowy `src/features/home/FlightLegsSheet.tsx` (odcinki w kolejności `order`, czasy lokalne lotnisk przez `isoToLocal`, `+N`, czas odcinka, `LayoverLabel` przez `savedLayoverMinutes`), 4 testy w `FlightLegsSheet.test.tsx`, klucze i18n `home.flightLegsHint`, `home.flightLegLabel` (en + pl) · green ✓ · typecheck ✓ lint ✓; pełny suite: 2 błędy w `layout.test.tsx` z bazy (naprawione na `feature/alpine-redesign` w 26473c6, rebase przed końcowym runem) · verifier PASS · użyty skill: test-driven-development, frontend-ui-engineering · odstępstwa: brak

- Krok 2: testy napisane (red ✓ — wiersz Outbound nie miał roli `button`) · `CurrentTrip.tsx`: `Sheet` + `'flight-outbound' | 'flight-return'`, `DirectionRow` z ≥ 2 odcinkami to `Pressable` (rola button, hint `home.flightLegsHint`, tło po naciśnięciu `theme.surfaceSecondary` jak w `TripMenuSheet`), lot bez przesiadek to zwykły `View`; 2 testy w `home.test.tsx` · green ✓ · pełny suite 5568 ✓ typecheck ✓ lint ✓ · verifier PASS · użyty skill: test-driven-development, frontend-ui-engineering · odstępstwa: 3 linie poza wskazanymi miejscami (import `Pressable`, import `FlightLegsSheet`, `t` w `CurrentTrip`)
- Krok 3: docs — `frontend.md` (wiersz `/` i „Key screens”), `flows/features/trip-home.md`, `decisions.md` (wpis 2026-12-01) · bez red/green (tylko docs)
- Weryfikacja końcowa: verifier gałęzi (Sonnet, CodeRabbit) PASS — suite 5568 ✓, typecheck ✓, lint ✓; CodeRabbit: 1 niepotwierdzone (czy `ScrollView` w `FlightLegsSheet` przewija się przy wielu odcinkach i dużej czcionce — do sprawdzenia na telefonie) · cve-auditor: CLEAN (25 zgłoszeń, wszystkie tylko w narzędziach dev) · tester na telefonie: jeszcze nie uruchomiony

## Ryzyka i otwarte pytania
- Konflikt merge z główną sesją w `CurrentTrip.tsx` (D48/D49) — zmiana ograniczona do karty lotów; gałąź rebase'owana na `feature/alpine-redesign` przed commitem kroku 2.
- `savedLayoverMinutes` (z chwil czasowych) vs `layoverMinutes` (z czasów lokalnych) — w arkuszu używamy `savedLayoverMinutes`, tak jak dziś na 1A.
- Ostrzeżenie o długiej przesiadce — świadomie poza zakresem (decyzja Kacpra).

---

# Iteracja 2: klikalna cała karta „Loty”

## Zrozumienie i założenia
Uwaga Kacpra po merge'u (dosłownie): „Ale w jaki sposob user bedzie wiedzial ze moze to kliknac? ma byc klikalna cala karta i pokazane wylot powrot a nie ze klikam na wylot i tylko wylot mi sie pokazuje”.

Decyzje Kacpra (2026-12-01):
- **Cel kliknięcia:** cała karta „Loty” na 1A, nie pojedyncze wiersze (zastępuje decyzję z iteracji 1 o klikalnym wierszu kierunku).
- **Sygnał klikalności:** chevron `›` po prawej w nagłówku karty (obok podsumowania „2 legs · 1 stop”).
- **Bez przesiadek:** karta jest klikalna zawsze (zastępuje „tylko z przesiadkami” z iteracji 1).
- **Arkusz:** pokazuje wylot i powrót naraz, każdy ze wszystkimi odcinkami i przesiadkami.

Założenia do akceptacji:
- Tytuł arkusza: „Loty” / „Flights” (istniejący klucz `home.flights`). W środku sekcje „Wylot · <dzień>” i „Powrót · <dzień>” (dotychczasowy tytuł przeniesiony na nagłówek sekcji), odcinki i `LayoverLabel` jak w iteracji 1. Sekcja tylko dla kierunku, który ma odcinki.
- Wiersze kierunków znów są zwykłymi `View` (koniec osobnego klikania wiersza).
- Dostępność: karta to jeden przycisk (`accessibilityRole="button"`), hint zmieniony na „Pokaż szczegóły lotów” / „Show flight details” (klucz `home.flightLegsHint`).
- Bez zmian w danych, Zod i Supabase; działa offline jak dotąd.

## Podejście
`FlightLegsSheet` dostaje wszystkie odcinki podróży (`segments`) i rysuje sekcję na kierunek. W `CurrentTrip.tsx`: `FlightsCard` owinięta w `Pressable` z chevronem w nagłówku, stan `sheet` = `'flights'` zamiast `'flight-outbound' | 'flight-return'`, `DirectionRow` wraca do zwykłego `View`.
Odrzucone: link „Szczegóły” na dole karty — Kacper wybrał chevron.

## Testy
- `FlightLegsSheet.test.tsx`: tytuł „Flights”; sekcje „Outbound · <dzień>” i „Return · <dzień>” z odcinkami w kolejności; przesiadka w każdej sekcji; tylko sekcja wylotu, gdy nie ma powrotu; czasy lokalne lotnisk, `+1`, numer lotu, czas odcinka (jak w iteracji 1); zamknięcie woła `onClose`.
- `home.test.tsx`: karta `home-flights` ma rolę przycisku, hint i chevron; klik otwiera arkusz z odcinkami wylotu **i** powrotu; karta z samymi lotami bez przesiadek też otwiera arkusz; wiersze kierunków nie są już przyciskami; zamknięcie usuwa arkusz.

## Pliki
- `src/features/home/FlightLegsSheet.tsx`, `src/features/home/__tests__/FlightLegsSheet.test.tsx`, `src/i18n/locales/en.json`, `pl.json` (krok 4)
- `src/features/home/CurrentTrip.tsx` (tylko `FlightsCard`, `DirectionRow`, typ `Sheet`, blok arkuszy), `src/__tests__/app/home.test.tsx` (krok 4)
- docs (orkiestrator): `docs/architecture/frontend.md`, `flows/features/trip-home.md`, `decisions.md` (krok 5)

## Kroki
- [x] 4. [frontend] Cała karta „Loty” klikalna z chevronem (wiersze nieklikalne) + `FlightLegsSheet` z sekcjami wylot + powrót — jeden krok, bo zmiana propsów arkusza i wywołania w `CurrentTrip.tsx` musi wejść razem, żeby suite i typecheck były zielone (task-planner) — skill: test-driven-development, frontend-ui-engineering — najpierw testy: `FlightLegsSheet.test.tsx` + `home.test.tsx` — weryfikacja: verifier PASS, suite + typecheck + lint zielone
- [x] 5. [docs] Aktualizacja `docs/architecture/` — orkiestrator — weryfikacja: verifier końcowy gałęzi (CodeRabbit), cve-auditor, tester (w tym przewijanie arkusza przy wielu odcinkach i dużej czcionce — uwaga CodeRabbit z iteracji 1)

Fale (task-planner): fala 1 = krok 4 (jeden agent frontend); fala 2 = krok 5 (docs, orkiestrator); fala 3 = verifier gałęzi → cve-auditor → tester.

## Dziennik postępu (iteracja 2)
- Krok 4: testy (red ✓ — brak nagłówka „Flights”, brak roli `button` na `home-flights`, brak `bottom-sheet-modal` dla lotów bez przesiadek) · `FlightLegsSheet`: propsy `{ segments, onClose }`, tytuł `home.flights`, sekcje „Outbound/Return · <dzień>” (`accessibilityRole="header"`), separator, testID `flight-leg-<kierunek>-<order>`, `ScrollView` z `flexShrink: 1`; `CurrentTrip.tsx`: `Sheet` = `'flights'`, `FlightsCard` jako `Pressable` (styl karty, `surfaceSecondary` po naciśnięciu, rola button, hint), `ChevronRight` w nagłówku (`iconMuted`), `DirectionRow` znów `View`; hint `home.flightLegsHint` = „Show flight details” / „Pokaż szczegóły lotów”; 2 testy z iteracji 1 w `home.test.tsx` zastąpione mocniejszymi (zachowanie odwrócone przez Kacpra) · green ✓ · suite 5575 ✓ typecheck ✓ lint ✓ · verifier PASS · skill: test-driven-development, frontend-ui-engineering · odstępstwa: `Card` nie ma `onPress`, więc karta to `Pressable` ze stylami karty (przewidziane w ryzykach)
- Krok 5: docs — `frontend.md` (wiersz `/`, „Key screens”), `trip-home.md`, `decisions.md` (wpis 2026-12-01 przepisany na iterację 2) · bez red/green
- Weryfikacja końcowa (iteracja 2): verifier gałęzi (Sonnet, CodeRabbit: 0 uwag) PASS — suite 5575 ✓, typecheck ✓, lint ✓ · cve-auditor: bez nowych zależności, audyt z 2026-12-01 CLEAN aktualny · tester na telefonie: jeszcze nie uruchomiony

## Ryzyka i otwarte pytania (iteracja 2)
- `CurrentTrip.tsx` nadal edytowany przez główną sesję — zmiana tylko w karcie lotów.
- Zagnieżdżenie: karta jako `Pressable` — jeśli `Card` nie przyjmuje `onPress`, owinąć `Card` w `Pressable` z tłem po naciśnięciu jak w `TripSpendChart`.
