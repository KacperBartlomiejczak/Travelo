# Zadanie: ciągła linia osi dnia na ekranie Plan
Status: w trakcie (zaakceptowany przez Kacpra 2026-12-23)

## Zrozumienie i założenia
- Zgłoszenie Kacpra (zrzuty z iOS): linia osi czasu urywa się między porami dnia („dlaczego jest taka linia przerywana, nie pasuje”).
- **Przyczyna:** linię rysuje każdy `TimelineRow` osobno, od swojej kropki w dół. Nagłówek pory dnia („Popołudnie”, „Wieczór”) leży między wierszami i nic nie rysuje, stąd duża przerwa. Dodatkowo nad każdą kropką jest 4 dp odstępu (`paddingTop: spacing[1]`), stąd mała szczelina.
- Zasady: `design-context.md` mówi, że plan ma się czytać jako „one coherent timeline”, a linia przerywana jest tylko dla przejazdów (§6.3).
- **Gotowe, gdy:** od pierwszej do ostatniej kropki dnia linia nie ma przerw, na ekranie Plan i w podglądzie propozycji zmian.

## Decyzje (Kacper, 2026-12-23)
- **D1:** linia biegnie przez nagłówki pór dnia i dochodzi do samej kropki.
- **D2:** nad pierwszą i pod ostatnią kropką linii nie ma.
- **D3:** nagłówek zostaje po lewej. Status prośby o zmianę pod nagłówkiem zaczyna się za linią, żeby jej nie przecinał.
- **D4:** ta sama poprawka w podglądzie propozycji (`ProposalCards`).

## Podejście
- `TimelineRow`: nowy opcjonalny prop `railAbove` (domyślnie `false`) — odcinek linii w 4 dp nad kropką. Kropka nie zmienia położenia.
- Nowy `src/features/plan/SlotHeading.tsx`, wspólny dla `PlanResult` i `ProposalCards` (dziś dwie kopie tego samego nagłówka): nazwa pory dnia, opcjonalny przycisk i status oraz linia na całej wysokości, gdy nagłówek nie jest pierwszy.
- Linia w nagłówku ma tę samą oś co w wierszu, liczoną z tokenów `components.timeline`; jest ukryta dla czytników ekranu i nie łapie dotyku.
- Duża czcionka systemowa: nazwa pory dnia może być szersza niż kolumna 68 dp. Ma wtedy tło ekranu (na arkuszu: tło arkusza) i zasłania linię, zamiast się z nią krzyżować.
- Odrzucone: jedna długa linia pod całą listą. Trzeba by mierzyć położenie pierwszej i ostatniej kropki.
- Odrzucone: przeniesienie nagłówka do kolumny wiersza. Zmienia układ, o co Kacper nie prosił.

## Struktury danych (Zod)
Bez zmian.

## Testy najpierw
1. `TimelineRow`: z `railAbove` jest odcinek nad kropką (szerokość i kolor linii, wysokość 4 dp); bez niego go nie ma; położenie kropki takie samo w obu przypadkach.
2. `SlotHeading`: pierwszy nagłówek nie ma linii; kolejny ma linię na całej wysokości, na osi kropek, ukrytą dla czytników; status zaczyna się za kolumną linii.
3. `PlanResult`, dzień z trzema porami: linia w nagłówkach 2 i 3, brak w 1; `railAbove` w każdym wierszu poza pierwszym; pod ostatnim wierszem brak linii.
4. `PlanResult`, dwa miejsca w jednej porze dnia: brak szczeliny między nimi. To samo w `PlanLayoverBlock`.
5. `ProposalCards`: to samo co w 3.
6. Istniejące testy nagłówka (przycisk „Dostosuj”, statusy) przechodzą bez zmian.

## Pliki
- `src/components/TimelineRow.tsx`, `src/features/plan/SlotHeading.tsx` (nowy)
- `src/features/plan/PlanResult.tsx`, `src/features/plan/proposalParts.tsx`, `src/features/plan/PlanLayoverBlock.tsx`
- ich testy
- dokumentacja: `docs/architecture/frontend.md`, `context/design-context.md` §6.3

## Skille
- `test-driven-development` — krok 1
- `emil-design-eng` — diagnoza i ocena w kroku 2

## Kroki
- [x] 1. [frontend] Ciągła linia: `railAbove`, `SlotHeading`, użycie w trzech miejscach — najpierw testy — weryfikacja: czerwone → zielone, cały zestaw, typecheck, lint, verifier
- [x] 2. Dokumentacja, sprawdzenie na symulatorze iOS (jasny i ciemny motyw), ui-critic, końcowy verifier, PR

## Weryfikacja
Verifier po kroku 1; ui-critic i verifier całej gałęzi przed PR. Pełny zestaw testów w jednym procesie: dwa naraz przeciążają komputer i dają fałszywe błędy.

## Ryzyka i otwarte pytania
- Rozwiązane w kroku 2: przy pierwszym pokazaniu planu nagłówek pory dnia i jego odcinek linii wchodzą razem z pierwszą kartą.
- Szary pasek przewijania po prawej na zrzutach to osobna sprawa (worktree `hide-scrollbar`).

## Dziennik postępu
- 2026-12-23: plan zaakceptowany w rozmowie.
- Krok 1 (2026-12-23): testy czerwone (brak odcinka nad kropką i linii w nagłówku) → zielone; `railAbove` w `TimelineRow`, nowy `SlotHeading`, użycie w `PlanResult`, `ProposalCards` i `PlanLayoverBlock`. Verifier PASS: 327 zestawów, 7433 testy, typecheck ✓, lint ✓. Bez odstępstw. Wygląd na urządzeniu jeszcze niesprawdzony (krok 2).
- Krok 2 (2026-12-23), symulator iPhone 17e, plan z Auckland: linia ciągła w jasnym i ciemnym motywie; przy bardzo dużej czcionce nazwa pory dnia zasłania linię. Znaleziona usterka z kroku 1: nazwa pory dnia stała wyżej niż ikona „Dostosuj” (`alignSelf` w wierszu z przyciskiem); poprawione, najpierw czerwony test. Podgląd propozycji zmian niesprawdzony na ekranie (wymaga PRO), tylko w testach.
- Końcowy verifier z CodeRabbit (2026-12-23): PASS, 327 zestawów, 7434 testy, typecheck ✓, lint ✓. Poprawione zdanie w `design-context.md`: blok przesiadki i plan dnia mają osobne linie. Uwaga CodeRabbit o rzutowaniu `as never` w teście `ProposalCards` zostaje bez zmian: tak samo robi 37 plików testów w repo.
- ui-critic (2026-12-23): PASS. Uwaga: nagłówki z linią pojawiały się ok. 0,3 s przed kartami; poprawione (czerwone testy → zielone). „Popołudnie” sprawdzone na symulatorze, ok. 11 pt odstępu od linii. Verifier PASS: 327 zestawów, 7436 testów, typecheck ✓, lint ✓. Animacja wejścia sprawdzona tylko testami.
