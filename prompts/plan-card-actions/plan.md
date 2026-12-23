# Zadanie: przyciski karty miejsca w jednym rzędzie
Status: w trakcie

## Zrozumienie i założenia
- **Problem (Kacper, 2026-12-23):** na karcie miejsca w planie „Dostosuj” i „Strona miejsca” stoją w jednym rzędzie, a strzałka spada sama do drugiego. Mają stać razem.
- **Przyczyna:** brakuje szerokości. Na iPhonie 17e (390 pt) karta ma w środku ok. 230 pt, a rząd potrzebuje ok. 275 pt: „Adjust” 45 + „Official website” 107 + odstępy boczne przycisków 4 × 16 + strzałka 48 + przerwy 2 × 4. Wartości zmierzone na zrzucie ekranu.
- **Same mniejsze odstępy nie wystarczą:** na telefonie 360 pt karta ma ok. 200 pt, a same napisy ze strzałką zajmują 199 pt, po polsku więcej.
- **Gotowe, gdy:** przy zwykłej czcionce trzy akcje stoją w jednym rzędzie po polsku i po angielsku, na szerokości 360 pt i 390 pt. Przy dużej czcionce systemowej rząd nadal się zawija, nic nie jest ucięte.

## Podejście
- **D1 (Kacper, 2026-12-23):** krótszy napis „Strona” / „Website”. Czytnik ekranu nadal mówi pełne „Strona miejsca, <nazwa>”.
- **D2 (Kacper, 2026-12-23):** boczne odstępy przycisków tekstowych w tym rzędzie 8 zamiast 16. Wysokość pola dotyku zostaje 48.
- **D3 (Kacper, 2026-12-23, wersja A):** ostatni przycisk ma ikonę mapy zamiast strzałki. Otwiera Mapy Google, a obok napisu „Strona” strzałka ↗ wyglądałaby, jakby należała do strony. Odrzucone: B, strzałka zostaje. Zmienia to regułę R11 tylko na kartach planu; Odkrywaj i arkusz próśb zostają ze strzałką.
- **D4 (ze skilli `better-ui` i `emil-design-eng`, o które poprosił Kacper 2026-12-23; do oceny na zrzucie):** ikona mapy dosunięta w prawo o swój niewidoczny margines (14 = (48 − 20) / 2), żeby stała równo z prawą krawędzią treści karty. Pole dotyku zostaje 48 i mieści się w karcie (margines karty 16). Rząd zyskuje 14 pt.
  - Bez zmian: grubość ikony 2 (zasada projektu; skill proponuje 2,5 przy pogrubionym tekście), animacja naciśnięcia (już jest), brak nowych animacji.
- Szacowana szerokość rzędu: ok. 186 pt po angielsku i ok. 197 pt po polsku (napisy polskie oszacowane, nie zmierzone). Na 360 pt zapas jest mały, więc sprawdzamy to na ekranie.
- To samo na karcie miejsca dodanego przez osobę (`AddedStopCard`), bo ma identyczny rząd. Ekran Odkrywaj zostaje bez zmian.
- **Odrzucone:** same ikony bez napisów (nie wiadomo, co robią); mniejsza czcionka (gorsza czytelność).

## Struktury danych (Zod)
Brak zmian.

## Testy (najpierw)
- `AISuggestionCard`, `AddedStopCard`: krótki napis pl i en, pełna nazwa dla czytnika, odstęp boczny 8, pole dotyku co najmniej 48, rząd nadal się zawija.
- `TextButton`: węższy wariant zmienia tylko odstępy boczne; domyślny wygląd bez zmian.
- Istniejące testy szukają widocznego tekstu „Strona miejsca”; zmieniamy je tylko tam, gdzie wynika to z D1.

## Pliki
- `src/components/TextButton.tsx`, `src/components/AISuggestionCard.tsx`
- `src/features/plan/AddedStopCard.tsx` i przycisk „Dostosuj” na karcie (`AdjustEntry`)
- `src/i18n/locales/pl.json`, `src/i18n/locales/en.json`
- testy tych plików, `docs/architecture/frontend.md`

## Skille
- `test-driven-development`, `emil-design-eng`, `better-ui` (krok 1)

## Kroki
- [x] 1. [frontend] Rząd akcji według D1–D3, najpierw testy; potem verifier, commit i push.
- [ ] 2. Symulator: 390 pt i 360 pt, pl i en, jasny i ciemny motyw, duża czcionka; ui-critic, końcowy verifier, PR.

## Dziennik postępu
- 2026-12-23: plan zaakceptowany przez Kacpra, D3 w wersji A.
- Krok 1 (2026-12-23): czerwone (8 testów: odstęp 16 zamiast 8, strzałka zamiast mapy, brak krótkiego napisu; osobno D4) → zielone; 1241 testów w `src/components`, `src/features/plan` i `src/i18n`, typecheck ✓, lint ✓. Pełny zestaw i verifier przed commitem.
- Podgląd na symulatorze iPhone 17e (2026-12-23): trzy akcje w jednym rzędzie, jasny i ciemny motyw. Zmierzona szerokość rzędu: ok. 175 pt po angielsku, ok. 179 pt po polsku (polskie napisy podstawione tymczasowo), więc na 360 pt (ok. 200 pt w karcie) też się mieści.
- Verifier z CodeRabbit (2026-12-23): PASS, 327 zestawów, 7435 testów, typecheck ✓, lint ✓. Ikona mapy jest też na kartach propozycji w arkuszach (ten sam komponent); w arkuszu próśb pojedyncza karta miejsca zachowuje strzałkę.

## Ryzyka i otwarte pytania
- `feature/plan-rail` i `fix/hide-scrollbar` zmieniają inne pliki, poza `docs/architecture/frontend.md`; możliwy mały konflikt w dokumentacji.
