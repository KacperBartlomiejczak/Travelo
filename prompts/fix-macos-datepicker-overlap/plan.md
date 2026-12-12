# Zadanie: Naprawa nakładania się DatePicker na macOS/iOS oraz Web (Bug #2)
Status: w trakcie

## Zrozumienie i założenia
- **Cel:** Naprawa błędu nakładania się (overlap) pól `DateTimeField` (Departure / Arrival) w `SegmentCard` na macOS/iOS (natywny spinner picker otwierający się wewnątrz wąskiej kolumny `flex: 1`) oraz na macOS Web (`<input type="datetime-local">` wystający poza kolumnę `flex: 1`), a także zabezpieczenie `onValueChange` przed `date === undefined`.
- **Decyzje zatwierdzone przez Kacpra (2026-12-12, opcje 1A i 3A):**
  - W `SegmentCard.tsx` triggery Departure i Arrival pozostają obok siebie w jednym wierszu (`flexDirection: 'row'`, `testID="segment-times"`), oba wrappery kolumn `flex: 1` otrzymują `minWidth: 0`.
  - Otwarty natywny spinner picker na iOS/macOS renderuje się na pełną szerokość **poniżej wiersza `segment-times`** (nie wewnątrz wąskiej kolumny `flex: 1`); otwarcie jednego pola zamyka drugie. `DateTimeField` musi nadal działać samodzielnie (standalone) bez zewnętrznego slotu.
  - W `DateTimeField.tsx` dodajemy guard `if (!date) return;` w `onValueChange` przed wywołaniem `fromPickerDate(date)`.
  - W `DateTimeField.web.tsx` dodajemy `width: '100%'`, `minWidth: 0`, `maxWidth: '100%'` do `<input type="datetime-local">`.
- **Definicja „done”:** Wszystkie testy jednostkowe (w tym nowe testy napisane przed kodem), `pnpm typecheck` i `pnpm lint` przechodzą na zielono, `verifier` (krok 1a + end-of-plan z CodeRabbit) oraz `ui-designer` zwracają `PASS`, gałąź `fix/macos-datepicker-overlap` wypchnięta do `origin`.

## Podejście
- Rozszerzenie `DateTimeField.tsx` o kontrolowany/zewnętrzny tryb otwierania pickera (lub zewnętrzny slot renderowania pickera), zachowując pełną kompatybilność wsteczną przy użyciu standalone.
- W `SegmentCard.tsx` utrzymanie dwukolumnowego wiersza triggerów (`segment-times`) z `minWidth: 0` i renderowanie aktywnego pickera w pełnej szerokości poniżej tego wiersza (tylko jeden otwarty naraz).
- W `DateTimeField.web.tsx` jawne ograniczenie szerokości inputu (`width: '100%'`, `minWidth: 0`, `maxWidth: '100%'`), by nie wypychał ani nie nachodził na sąsiednią kolumnę flex.
- **Odrzucona alternatywa:** Układanie pól Departure i Arrival pionowo jedno pod drugim — odrzucone na rzecz zachowania kompaktowego układu dwukolumnowego (opcja 1A).

## Struktury danych (Zod)
- Brak zmian w schematach Zod — poprawka czysto UI / komponentowa.

## Testy
- **Krok 1a (najpierw red, potem green):**
  1. `src/components/__tests__/DateTimeField.test.tsx`: wywołanie `onValueChange` z `date === undefined` nie rzuca wyjątku i nie wywołuje `onChange`.
  2. `src/components/__tests__/DateTimeField.web.test.tsx`: `<input type="datetime-local">` ma style `width: '100%'`, `minWidth: 0` oraz `maxWidth: '100%'`.
  3. `src/features/trip-create/__tests__/SegmentCard.test.tsx`: `segment-times` zachowuje `flexDirection: 'row'`, oba wrappery kolumn mają `minWidth: 0`, a otwarcie pola renderuje natywny picker poza/poniżej wąskiej kolumny (na pełną szerokość poniżej `segment-times`), bez nakładania; otwarcie drugiego pola zamyka pierwsze.
  4. Regresja: `src/__tests__/app/trips/new/flights.test.tsx` + pełny zestaw `pnpm test`, `pnpm typecheck`, `pnpm lint`.

## Pliki
- `src/components/DateTimeField.tsx` (modyfikacja)
- `src/components/DateTimeField.web.tsx` (modyfikacja)
- `src/features/trip-create/SegmentCard.tsx` (modyfikacja)
- `src/components/__tests__/DateTimeField.test.tsx` (modyfikacja)
- `src/components/__tests__/DateTimeField.web.test.tsx` (utworzenie lub modyfikacja)
- `src/features/trip-create/__tests__/SegmentCard.test.tsx` (modyfikacja)
- `prompts/fix-macos-datepicker-overlap/plan.md` (plan)

## Skille
- `test-driven-development` — krok 1a — wymuszenie pętli red → green → refactor.
- `ui-design-critic` — krok 1a + audyt `ui-designer` — weryfikacja jakości układu, spacingu i tokenów Alpine Origin.
- `ui-taste`, `emil-design-eng`, `animate` — przegląd `ui-designer` po kroku 1a.

## Kroki
- [x] 1a. [frontend] Naprawa nakładania się DatePicker w `SegmentCard.tsx`, guard `undefined` i wsparcie pełnoszerokościowego pickera w `DateTimeField.tsx`, style szerokości w `DateTimeField.web.tsx` — skill: `test-driven-development`, `ui-design-critic` — najpierw testy: `DateTimeField.test.tsx`, `DateTimeField.web.test.tsx`, `SegmentCard.test.tsx` — weryfikacja: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `verifier` (step mode), `ui-designer`, `verifier` (end-of-plan + CodeRabbit).

## Dziennik postępu
- Utworzono gałąź `fix/macos-datepicker-overlap` z `origin/main` i zapisano zatwierdzony plan.
- Krok 1a: testy napisane (red ✓: 6 nowych przypadków w `DateTimeField.test.tsx`, `DateTimeField.web.test.tsx`, `SegmentCard.test.tsx` + przypadek degradacji bez `.Picker`) · zmienione pliki: `src/components/DateTimeField.tsx` (guard `if (!date) return;`, `DateTimeField.Picker`, propsy `open`/`onOpenChange`/`inlinePicker`), `src/components/DateTimeField.web.tsx` (`width: '100%'`, `minWidth: 0`, `maxWidth: '100%'`), `src/features/trip-create/SegmentCard.tsx` (`minWidth: 0` na kolumnach `flex: 1`, wzajemnie wykluczający się stan `openField` i pełnoszerokościowy kontener `segment-time-picker` poniżej `segment-times`) · green ✓ (`pnpm typecheck` 0 błędów, `pnpm lint` 0 błędów, `pnpm test` 275/275 suites, 5652/5652 testów) · `verifier` (step mode): PASS · użyte skille: `test-driven-development`, `ui-design-critic` · brak odstępstw od planu.
- Audyt `ui-designer` (runda 1: FAIL — 1 major + 2 minor): poprawiono przez `frontend` (red ✓ → green ✓): (1) `segment-time-picker` w `SegmentCard.tsx` jako zgrupowany panel Alpine (`surfaceSecondary`, `radii.md`, `spacing[3]`, `gap: spacing[1]`, bez obramowania) z nagłówkiem `scale.label` i `accessibilityLabel` dla aktywnego pola; (2) `themeVariant={theme.mode}` na `DateTimePicker` w `DateTimeField.tsx`; (3) `fontVariantNumeric: 'tabular-nums'` w `DateTimeField.web.tsx`. Ponowny `verifier` (step mode): PASS (`pnpm typecheck` ✓, `pnpm lint` ✓, `pnpm test` 275/275 suites, 5652/5652 testów). Ponowny `ui-designer`: PASS (0 uwag).
- Dokumentacja: zaktualizowano `docs/architecture/frontend.md` (opis `DateTimeField` i `SegmentCard`).

## Ryzyka i otwarte pytania
- Brak otwartych pytań — zakres i opcje (1A & 3A) zostały zatwierdzone przez Kacpra (2026-12-12).
- Ryzyko: inne miejsca używające `DateTimeField` w trybie standalone — minimalizowane przez zachowanie domyślnego zachowania bez przekazywania zewnętrznych propsów i uruchomienie pełnej paczki testów.
