# Zadanie: nowe zdjęcia okładek (Pixabay)
Status: zrobione

## Zrozumienie i założenia
Pięć zdjęć okładek dołączonych do aplikacji nie miało znanego źródła ani licencji. Kacper dostarczył pięć nowych zdjęć z Pixabay i **2026-12-23 zaakceptował ten plan** (w sesji landing page), więc nie ma osobnej bramki akceptacji. Strona marketingowa jest zmieniana osobno (PR #121).

| Id presetu (bez zmian) | Plik źródłowy | Nazwa pl / en |
|---|---|---|
| `auckland` (domyślna) | `mountains.jpg` | Góry / Mountains |
| `bali` (także ekran powitalny) | `beach.jpg` | Plaża / Beach |
| `beijing` | `temple.jpg` | Świątynia / Temple |
| `jakarta` | `volcanoes.jpg` | Wulkany / Volcanoes |
| `majorka` | `city-night.jpg` | Miasto nocą / City at night |

- D1. Id presetów, `DEFAULT_COVER`, schemat i baza zostają bez zmian: id są w ograniczeniu `CHECK` migracji `20261018120000_trip_covers.sql`, w zapisanych podróżach i w zainstalowanych wersjach aplikacji. Bez migracji.
- D2. Skutek: istniejące podróże pokażą nowe zdjęcia po aktualizacji aplikacji.
- D3. Zdjęcia są z Pixabay według Kacpra; linków do źródeł brakuje i nie jest pewne, czy warunki Pixabay pozwalają oferować je w aplikacji jako gotowe okładki (→ `known-limitations.md`).

Gotowe = nowe pliki i nazwy w aplikacji, biały tekst na okładkach czytelny, dokumentacja zgodna, pełny zestaw testów zielony, PR otwarty (bez scalania).

## Podejście
Podmiana plików pod tymi samymi nazwami i zmiana nazw w i18n. Odrzucone: nowe id presetów (wymagałyby migracji i psułyby stare wersje aplikacji).

**Pliki.** Cztery źródła mają już 1920×1280 i są lżejsze lub podobne do dzisiejszych, więc są kopiowane bez ponownej kompresji. `temple.jpg` ma 1281 px wysokości: przycięte o 1 px. Miniatury 480 px. `sips` z `formatOptions 50` daje tablice kwantyzacji takie jak dzisiejsze pliki (≈ jakość 78–80 w skali libjpeg; `sips` 80 to ≈ 95 i dwa razy cięższe pliki).

**Czytelność** (zmierzona z pikseli zdjęć z nałożonym scrimem, biały tekst, układ 390 dp, skala tekstu 1):

| Miejsce | Scrim | Najgorszy wynik na nowych zdjęciach |
|---|---|---|
| Ekran powitalny, tytuł / zdanie | `hero` | min 5,8 / 6,9 — dobrze |
| Hero, data (próg 4,5) | `header` (dziś) | Plaża: 39% tła < 4,5; Wulkany: 35% — **źle** |
| Hero, 1. linia dwuliniowego tytułu (próg 3) | `header` (dziś) | Plaża: 82% tła < 3 — **źle** (stare zdjęcia: do 19%) |
| Hero, data | `hero` | min 6,4 — dobrze |
| Hero, 1. linia dwuliniowego tytułu | `hero` | p5 3,4; < 3 najwyżej 1% tła — dobrze |
| Karta „Minione podróże”, opis / tytuł | `hero` | min 6,4 / p5 3,4 (H4 pogrubiony, próg 3) — dobrze |

- D4. `TripHero` przechodzi z `imageScrims.header` na istniejący token `imageScrims.hero`; DESIGN §2.7 przypisuje `heroScrim` właśnie do „Trip hero title/date”. Bez nowych tokenów.
- D5. Kacper 2026-12-23 („tak, dodaj przyciemnienie u góry zdjęcia w tym PR”): hero na ekranie głównym dostaje drugi, lekki gradient od góry, żeby zegar i ikony paska stanu były czytelne. Nowy token `imageScrims.statusBar`: `rgba(10,30,22,a)`, a = 0,45 @ 0 → 0,36 @ 0,5 → 0 @ 1. Wysokość = `insets.top` + 64 dp, czyli do końca okrągłych przycisków (`buttonsClear` w `TripHero`); tytuł leży niżej. Tylko `TripHero`: ekran powitalny ma już własne przyciemnienie całego zdjęcia.

| Pasek stanu, biały zegar i ikony (iPhone 47/59 dp, Android 24 dp) | Góry | Plaża | Świątynia | Wulkany | Miasto nocą |
|---|---|---|---|---|---|
| dziś, mediana (najgorsze urządzenie) | 2,8 | 3,6 | 2,7 | 1,4 | 7,6 |
| 0,45 / 0,36, p5 (najgorsze urządzenie) | 3,2 | 5,4 | 3,5 | 3,1 | 9,4 |

  Odrzucone: 0,55 / 0,45 (p5 od 4,1, ale niebo robi się wyraźnie ciemne, a miało być lekko). Wybrany wariant daje 3:1 na co najmniej 95% tła na każdej okładce, nie 4,5:1.
- W kreatorze (`CoverPicker`) na okładce nie ma tekstu, więc nie ma czego mierzyć.

## Struktury danych (Zod)
Bez zmian.

## Testy
Najpierw czerwone:
- `src/lib/__tests__/cover-presets.test.ts` — nowe nazwy pl i en.
- `src/components/__tests__/CoverPicker.test.tsx`, `src/__tests__/app/trips/new/summary.test.tsx`, `src/features/home/__tests__/TripDetailsSheet.test.tsx` — kafelki szukane po nowych nazwach.
- `src/components/__tests__/TripHero.test.tsx` — zdjęcie pod scrimem `hero`.

## Pliki
- `assets/covers/*.jpg` (10), `src/i18n/locales/pl.json`, `en.json`, `src/lib/cover-presets.ts` (tylko komentarz), `src/components/TripHero.tsx`, testy powyżej.
- Dokumentacja: `trip-cover.md`, `frontend.md`, `overview.md`, `decisions.md`, `known-limitations.md`, `context/app-context.md`.

## Skille
- brak

## Kroki
- [x] 1. [frontend] Zdjęcia, nazwy, komentarz o id, scrim hero + dokumentacja — skill: brak — najpierw testy: jak wyżej — weryfikacja: pełny zestaw, typecheck, lint, ui-critic, verifier. Jeden commit.
- [x] 2. [frontend] Lekkie przyciemnienie u góry hero (D5): token `imageScrims.statusBar` w `src/theme/tokens.ts`, drugi `LinearGradient` w `src/components/TripHero.tsx`, DESIGN §2.7 i A.1 (oraz kopia w `context/design-context.md`), `known-limitations.md`, `trip-cover.md` — skill: brak — najpierw testy: `src/theme/__tests__/tokens.test.ts` (wartości tokenu), `src/components/__tests__/TripHero.test.tsx` (gradient, wysokość z `insets.top`, ukryty przed czytnikiem ekranu; bez testu dotyku: pod gradientem jest tylko zdjęcie, a przyciski menu leżą nad nim, `zIndex: 1`) — weryfikacja: pełny zestaw, typecheck, lint, ui-critic, verifier. Jeden commit.

## Dziennik postępu
- Krok 1: testy napisane (red ✓: 22 testy w 5 plikach; test hero sprawdzony osobno na starym scrimie, pada na `locations`) · podmienione 10 plików, nazwy pl/en, komentarz o id przy `COVER_PRESETS`, `TripHero` na `imageScrims.hero`, dokumentacja · green ✓ · pełny zestaw 323/323, 7396/7396 testów, typecheck ✓, lint ✓ · ui-critic PASS (drobna uwaga: skrócić komentarz w `TripHero.tsx`, poprawione) · użyty skill: brak · odstępstwa: pierwszy pełny przebieg miał 3 czerwone zestawy (36 testów; widoczny był timeout w `layout.test.tsx`, nazw pozostałych nie zapisano), przeszły po ponownym uruchomieniu, a dwa kolejne pełne przebiegi były w całości zielone.
- Verifier (krok i koniec planu, z CodeRabbit): PASS, jedna drobna uwaga do decyzji Kacpra (niżej, próg kontrastu).
- Krok 2: dołączony `main` z PR #125 · testy red ✓ (token `undefined`; brak elementu `trip-hero-status-scrim`) → green ✓ · typecheck ✓, lint ✓, pełny zestaw 323/323, 7398/7398 (przebieg agenta frontend i osobny przebieg verifiera) · ui-critic PASS, dwie drobne uwagi świadomie nieprzyjęte: łagodniejszy środek gradientu (kontrast poniżej 3:1) i nazwa `statusBarScrim` w DESIGN (jak `heroScrim`) · verifier najpierw FAIL: dokumentacja podawała 60 dp zamiast 64 dp (przycisk ma 48 dp) i plan wymieniał test dotyku, którego nie było; oba zapisy poprawione, kod bez zmian · CodeRabbit: 1 drobna uwaga (na czystej bieli kontrast tuż poniżej 3:1, → `known-limitations.md`) · użyty skill: brak · odstępstwa: pierwszy pełny przebieg agenta frontend miał 2 czerwone zestawy (3 testy; znany jest limit czasu w `flights.test.tsx`, osobno przechodzi, nazwy drugiego nie zapisano), kolejne przebiegi w całości zielone.

## Ryzyka i otwarte pytania
- Pasek stanu nad hero: rozwiązane w kroku 2 (D5). Na jasnym niebie jest 3:1, nie 4,5:1; do obejrzenia na telefonie, także czy gradient nie daje widocznego pasa.
- Próg kontrastu: DESIGN §2.7 mówi o 4,5:1 bez wyjątku dla dużego tekstu, a ogólna zasada dostępności dopuszcza 3:1 dla dużego. Pierwsza linia dwuliniowego tytułu na „Plaży” ma p5 3,4 (hero i karta „Minione podróże”), czyli spełnia tylko 3:1.
- Niesprawdzone na urządzeniu: wygląd na telefonie wymaga zgody Kacpra.
