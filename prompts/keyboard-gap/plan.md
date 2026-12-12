# Zadanie: Podwójny odstęp nad klawiaturą
Status: zrobione (Kacper potwierdził na telefonie 2026-12-09)

## Zrozumienie i założenia
- Zgłoszenie (Kacper, 2026-12-09): na ekranie „New trip” klawiatura wypycha treść za wysoko (za duża przerwa nad klawiaturą), a czasem przycisk „Next” się chowa.
- Przyczyna (raport debuggera): na Androidzie (edge-to-edge) `KeyboardAvoidingView behavior="padding"` dodaje pełną wysokość klawiatury, która już zawiera pasek nawigacji. Pasek akcji nadal dodaje `insets.bottom + spacing[4]` (`src/features/trip-create/WizardScreen.tsx:122`), więc dolny safe-area liczy się dwa razy.
- Decyzja Kacpra (2026-12-09): **usunąć podwójny odstęp** — zmienia D8 („Dalej trzyma safe-area padding nad klawiaturą”).
- Na Androidzie przewijanie do aktywnego pola dziś działa tylko na iOS (`WizardScreen.tsx:47, 63`) — włączamy je też na Androidzie (część wybranej opcji).
- Zębatka na polu „From” to przycisk narzędzi Expo Go, nie nasz kod — poza zakresem.
- Bez nowych zależności (`react-native-keyboard-controller` nadal odrzucony, `decisions.md:112`).

## Podejście
- Jeden mały wspólny hook `useKeyboardVisible()` (`Keyboard.addListener('keyboardDidShow' / 'keyboardDidHide')`, na iOS `keyboardWillShow/WillHide`).
- W każdym pasku akcji nad klawiaturą: `paddingBottom = (keyboardVisible ? 0 : insets.bottom) + spacing[4]`.
- Miejsca z tym samym wzorcem: kreator (4 kroki przez `WizardScreen`), `AuthFormScreen` (Email, Code, ProfileSetup, AvatarPicker), `DiscoverScreen`, `EditProfileScreen`.
- `BottomSheet` i `ConfirmDialog` mają inną obsługę — bez zmian.

## Struktury danych (Zod)
- Brak — zmiana tylko w UI.

## Testy
- `src/hooks/__tests__/useKeyboardVisible.test.ts`: `false` na start, `true` po zdarzeniu show, `false` po hide, odpięcie listenerów przy unmount.
- `WizardScreen.test.tsx`: przy zamkniętej klawiaturze padding paska = `insets.bottom + spacing[4]`; po show = `spacing[4]`; na Androidzie aktywne pole przewija się do widoku.
- Analogiczny test paddingu dla `AuthFormScreen`, `DiscoverScreen`, `EditProfileScreen`.

## Pliki
- nowe: `src/hooks/useKeyboardVisible.ts`, `src/hooks/__tests__/useKeyboardVisible.test.ts`
- zmiana: `src/features/trip-create/WizardScreen.tsx` (+ test)
- zmiana: `src/features/auth/AuthFormScreen.tsx` (+ test)
- zmiana: `src/features/discover/DiscoverScreen.tsx`, `src/features/profile/EditProfileScreen.tsx` (+ testy)
- docs: `docs/architecture/known-limitations.md`, `docs/architecture/decisions.md`, `docs/architecture/frontend.md`

## Skille
- test-driven-development — kroki 1–4 — red/green dla każdego kroku
- ui-design-critic — kroki 2–4 — kontrola odstępów wg tokenów

## Kroki
Gałąź: `fix/keyboard-gap` od `feature/ui-polish-motion` (decyzja Kacpra 2026-12-09: wyjątek od reguły „od origin/main”, bo ui-polish-motion ma 69 niescalonych commitów w tych samych plikach), worktree `.claude/worktrees/keyboard-gap`, commit na krok.

Fala 1 (równolegle):
- [x] 1. [frontend] Hook `useKeyboardVisible` + wspólny mock zdarzeń `Keyboard` w `src/test/` (dziś go nie ma), żeby fala 2 nie pisała go trzy razy — skill: test-driven-development — najpierw testy: `useKeyboardVisible.test.ts` — weryfikacja: verifier
- [x] 1b. cve-auditor (pełny audyt) — brak nowych zależności, więc nie czeka na kod

Fala 2 (równolegle, różne pliki; `DiscoverScreen` ma własny pasek z `insets.bottom` w linii 197, a gałąź z `AuthFormScreen` pokrywa krok 3 — test kroku 4 sprawdza tylko własny pasek Discover):
- [x] 2. [frontend] `WizardScreen`: padding paska bez `insets.bottom` przy otwartej klawiaturze + przewijanie do pola na Androidzie — skill: test-driven-development, ui-design-critic — najpierw testy: `WizardScreen.test.tsx` — weryfikacja: verifier
- [x] 3. [frontend] `AuthFormScreen`: to samo dla paska akcji — skill: test-driven-development — najpierw testy: testy `AuthFormScreen`/`EmailScreen` — weryfikacja: verifier
- [x] 4. [frontend] `DiscoverScreen` i `EditProfileScreen`: to samo — skill: test-driven-development — najpierw testy: ich testy — weryfikacja: verifier

Fala 3:
- [x] 5. [docs] Zmiana D8 w `known-limitations.md`, wpis w `decisions.md`, hook w `frontend.md` (orchestrator)
- [x] 6. Tester na telefonie (po 1b i fali 2): kreator krok 1 i 3, logowanie (email), edycja profilu — „Next”/„Dalej” tuż nad klawiaturą (ok. 16 dp przerwy), nic nie schowane, pole widoczne po fokusie; to samo z zamkniętą klawiaturą — przycisk nad paskiem nawigacji
- [x] 7. verifier całej gałęzi (CodeRabbit), pełny `pnpm test --maxWorkers=2`, `pnpm typecheck`, `pnpm lint`

## Dziennik postępu
- Krok 1: testy napisane (red ✓, brak modułu) · `src/hooks/useKeyboardVisible.ts` + helper `src/test/keyboard.ts` (`mockKeyboard()` → `showKeyboard`/`hideKeyboard`, async) · green ✓ 5/5, typecheck ✓, lint ✓ · verifier PASS · użyty skill: test-driven-development · uwaga: helper w `src/test/` napisał agent frontend (zgodnie z planem)
- Krok 2: testy napisane (red ✓: 50 zamiast 16; na Androidzie brak `scrollTo`) · `WizardScreen`: pasek bez `insets.bottom` przy otwartej klawiaturze, przewijanie do aktywnego pola także na Androidzie (stary test „Android nie przewija” zastąpiony testem nowego zachowania — zmiana zatwierdzona w planie; testy iOS bez zmian) · green ✓ 356/356, typecheck ✓, lint ✓ · verifier PASS · użyty skill: test-driven-development · uwaga: jest zgłosił „worker failed to exit gracefully” — sprawdzić w kroku 7
- Krok 3: testy napisane (red ✓: 50 zamiast 16) · `AuthFormScreen` bez inseta (także `bottomInset`) przy otwartej klawiaturze · green ✓ 289/289 (src/features/auth), typecheck ✓, lint ✓ · verifier PASS · użyty skill: test-driven-development · `bottomInset` w AuthFormScreen nie jest dziś nigdzie przekazywany (Discover embedded ma własny pasek); pill nav zostaje pod klawiaturą — do potwierdzenia na telefonie
- Krok 4: testy napisane (red ✓: Discover 50 zamiast 16, brak testID w EditProfile) · `DiscoverScreen` (własny pasek) i `EditProfileScreen` bez `insets.bottom` przy otwartej klawiaturze; nowy testID `edit-profile-footer-content` · green ✓ 46/46, typecheck ✓, lint ✓ · verifier PASS · użyty skill: test-driven-development
- Krok 1b: audyt CVE — CLEAN. 33 zgłoszenia `pnpm audit` (cross-spawn, ws, node-forge, terser, glob, minimatch) wszystkie NOT AFFECTED: tylko narzędzia dev/build/test, nie trafiają do aplikacji. Brak EXISTS/UNKNOWN.
- Krok 7: verifier gałęzi (Sonnet, CodeRabbit) PASS · typecheck ✓, lint ✓, pełny zestaw 273 suity / 5695 testów ✓ · CodeRabbit: 1 potwierdzone (nieaktualne „on iOS only” w `frontend.md:41` — poprawione w e8fc5cf), 1 odrzucone (typ `act` w helperze — typecheck zielony) · ostrzeżenie „worker failed to exit” pochodzi z innego zestawu trip-create, nie z tej gałęzi
- Krok 6: pierwsza próba zablokowana (telefon bez Wi-Fi); druga przez `adb reverse` (USB) — tester potwierdził przewijanie pola „Flight no.” nad „Next” na Androidzie, potem test przerwany; Kacper sprawdził sam na telefonie: działa (2026-12-09)

## Ryzyka i otwarte pytania
- Na Androidzie `keyboardDidShow` przychodzi po animacji klawiatury — przez ułamek sekundy przycisk może być pod klawiaturą. Bez nowej biblioteki tego nie usuniemy.
- iOS: usunięcie `insets.bottom` przy otwartej klawiaturze trzeba sprawdzić na urządzeniu z home indicatorem (klawiatura iOS też go zakrywa, więc powinno być OK).
- Czy „Next” chowa się na stałe na Twoim telefonie — jeśli po poprawce dalej tak, potrzebny model/Android i nagranie.
