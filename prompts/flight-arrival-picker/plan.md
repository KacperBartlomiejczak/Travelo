# Zadanie: flight-arrival-picker — „Przylot" zapisuje się w „Wylot" na Androidzie
Status: wstrzymane — niepotwierdzone na urządzeniu; od tego czasu aktualizacja do Expo SDK 58 (sprawdzić, czy nadal występuje). Odzyskane z gałęzi `fix/flight-arrival-picker` 2026-12-16.

## Zrozumienie i założenia
- Zgłoszenie (tester na emulatorze Android, Expo Go, język EN, gałąź `feature/daily-budget`): kreator → krok 1 (loty) → Skąd WAW, Dokąd FRA → tap „Arrival" → data → OK → godzina → OK. Wynik: wartość pojawia się w „Departure", „Arrival" zostaje puste. 5/5 powtórzeń, niezależnie od kolejności.
- `feature/daily-budget` nie zmienia kroku lotów: `git diff main` nie dotyka `src/app/trips/new/index.tsx`, `SegmentCard.tsx` ani `DateTimeField*.tsx` → kod jest identyczny jak na `main`, więc błąd (jeśli jest) jest też na `main`.
- Ustalenia z analizy kodu (2026-11-04):
  - `SegmentCard` podpina pola poprawnie: „Departure" → `set({ departAt })`, „Arrival" → `set({ arriveAt })`.
  - `DateTimeField.android.tsx` trzyma stan per pole (`stage`, `pickedDate`), a `onChange` woła z aktualnego propa.
  - Test-sonda w Jest (cała `SegmentCard` + androidowy `DateTimeField`, tap „Arrival" → data → godzina) **przechodzi**: zapisuje się `arriveAt`, `departAt` zostaje puste. Sonda usunięta, niczego nie commitowano.
  - Wniosek: logika JS jest poprawna. Błąd siedzi poza tym, co widzi Jest: natywny dialog `@expo/ui` 57.0.21 (Compose `DatePickerDialogView`/`TimePickerDialogView` w `<Host>`), sposób, w jaki tester trafiał w przycisk (współrzędne/etykiety), albo coś w samym urządzeniu.
- Nie da się dziś odtworzyć na urządzeniu: `mobile-mcp` nie widzi żadnego emulatora.

## Podejście
1. Najpierw odtworzyć na emulatorze, sam (bez zmian w kodzie): tap w pole „Arrival" po `ref` z drzewa elementów, potem po współrzędnych; zapisać zrzuty i logcat.
2. Jeśli się odtworzy — tymczasowe logi (niecommitowane) w `onValueChange` obu pól, żeby zobaczyć, który callback JS dostaje zdarzenie z natywnego dialogu. To wskaże przyczynę: natywne przekierowanie zdarzenia vs. trafienie w złe pole.
3. Dopiero wtedy test, który odtwarza dokładny mechanizm (red), poprawka (green) przez agenta frontend, verifier, sprawdzenie na emulatorze przez testera.
4. Jeśli się NIE odtworzy — raportuję to Kacprowi i zamykam bez zmian w kodzie (ewentualnie z poprawką instrukcji testera).

## Struktury danych (Zod)
Bez zmian.

## Testy
Do ustalenia po kroku 1 — nie da się napisać czerwonego testu, dopóki nie znamy mechanizmu (sonda JS jest zielona).

## Pliki
Prawdopodobnie `src/components/DateTimeField.android.tsx` i jego test; ostateczny zakres po diagnozie (zaktualizuję plan i poproszę o ponowną akceptację).

## Skille
- debugging-and-error-recovery — krok 1–2 — systematyczne szukanie przyczyny
- test-driven-development — krok 3 — test odtwarzający przed poprawką

## Kroki
- [ ] 1. [diagnoza] Odtworzenie na emulatorze + logcat — skill: debugging-and-error-recovery — weryfikacja: zrzuty przed/po
- [ ] 2. [diagnoza] Tymczasowe logi, ustalenie mechanizmu — weryfikacja: log pokazuje, który handler dostał wartość
- [ ] 3. [frontend] Test red → poprawka → green (zakres do akceptacji po kroku 2) — weryfikacja: verifier + tester na emulatorze; `pnpm test`, `pnpm typecheck`, `pnpm lint` zielone

## Dziennik postępu
- 2026-11-04: analiza kodu i sonda Jest — logika JS poprawna, błąd nieodtworzony w testach; brak emulatora.

## Ryzyka i otwarte pytania
- **Pytanie do Kacpra:** czy możesz uruchomić emulator Androida z Expo Go (i `pnpm start`), żebym mógł odtworzyć błąd? Bez urządzenia nie da się ustalić przyczyny ani napisać uczciwego czerwonego testu.
- Jeśli to błąd w `@expo/ui`, poprawka może wymagać obejścia albo aktualizacji zależności — to Twoja decyzja.
- Osobno (nie w tym zadaniu): tester zauważył, że po zapisaniu budżetu ekran główny czasem przełącza bieżącą podróż na inną (seedowane podróże miały identyczne daty). Niepotwierdzone.
