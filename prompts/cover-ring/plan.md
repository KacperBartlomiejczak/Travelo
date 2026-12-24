# Zadanie: cała ramka wybranej okładki
Status: w trakcie (zaakceptowany przez Kacpra 2026-12-24)
Gałąź: `fix/cover-ring`

## Zrozumienie i założenia
- W „Name and photo” i w podsumowaniu kreatora zielona ramka wybranej miniatury jest ucięta z lewej (zrzuty 04 i 69).
- Przyczyna: `showSelected` w `src/components/CoverPicker.tsx` przewija rząd do `layout.x` kafelka, czyli dokładnie do jego krawędzi. Ramka wystaje poza kafelek o 4 dp (2 dp ramki + 2 dp odstępu), więc te 4 dp wypadają poza widoczny obszar.
- D1 (Kacper, 2026-12-24): poprawiamy tylko lewą ramkę; prawa strona rzędu bez zmian.
- Punkt 15 z `prompts/ui-critic-fixes/plan.md` (krok 6) opisuje ten sam błąd; po tym zadaniu jest zrobiony.

## Podejście
Przewijać do `layout.x - (focusRing.width + focusRing.offset)`, nie mniej niż 0. Bez nowych tokenów i bez zmiany układu. Odrzucone: większy padding rzędu, bo przewinięcie do krawędzi kafelka nadal ucinałoby ramkę.

## Piksele (telefon Kacpra, ok. 2,55 px na 1 dp)
| Element | Teraz | Po zmianie |
|---|---|---|
| Lewa krawędź wybranego kafelka | 0 dp od krawędzi rzędu | 4 dp (ok. 10 px) w prawo |
| Lewa krawędź ramki | −4 dp, ucięta | 0 dp, równo z dużym zdjęciem nad nią |
| Kafelek, odstęp, ramka | 112 dp, 8 dp, 2 + 2 dp | bez zmian |

## Ruch
- Przesunięcie nie jest animowane (`animated: false`): rząd od razu otwiera się we właściwym miejscu.
- Bez zmian: wciśnięcie kafelka 1 → 0,99 w 100 ms, przenikanie dużego zdjęcia 220 ms, ramka i znaczek pojawiają się od razu.

## Struktury danych (Zod)
Brak zmian.

## Testy
`src/components/__tests__/CoverPicker.test.tsx`, „row position”:
- kafelek na x = 480 → `scrollTo({ x: 476, animated: false })`. Zmienia oczekiwanie 480, które utrwalało błąd.
- pierwszy kafelek na prawdziwym x = 4 → `x: 0`; x = 0 → nadal 0, nigdy ujemne.

## Pliki
`src/components/CoverPicker.tsx`, jego test, `prompts/ui-critic-fixes/plan.md` (odznaczenie punktu 15).

## Skille
- `test-driven-development` — krok 1.

## Kroki
- [x] 1. [frontend] Poprawka przewijania — najpierw testy jak wyżej — weryfikacja: pełny zestaw, `pnpm typecheck`, `pnpm lint`, zrzuty obu ekranów na urządzeniu.

## Dziennik postępu
- Krok 1 (2026-12-24): testy najpierw (red ✓: dostał 480 zamiast 476 i 4 zamiast 0) · stała `RING_SPACE` w `CoverPicker.tsx`, przewijanie do `layout.x - RING_SPACE`, nie mniej niż 0 · green ✓ (7463 testy, typecheck, lint) · verifier PASS; w jego pełnym przebiegu `Checkbox` przekroczył limit 15 s pod obciążeniem, powtórzony osobno przeszedł 17/17 · skill: `test-driven-development` · do zrobienia: zrzuty na urządzeniu.
- Koniec planu (2026-12-24): końcowy verifier PASS, CodeRabbit 2 uwagi do planu, obie zamknięte tutaj: pełny zestaw puszczony jeszcze raz (329 plików, 7463 testy, 0 błędów); zrzuty z urządzenia jeszcze nie zrobione, wersja z poprawką jest na iPhonie Kacpra do obejrzenia.

## Ryzyka i otwarte pytania
- P1: w kreatorze trzeci kafelek jest dziś ucięty z prawej o ok. 2 dp, a po przesunięciu będzie o ok. 6 dp (15 px). Zgodnie z D1 zostaje; alternatywa to rząd dociągnięty do krawędzi karty.
