# Zadanie: ukrycie paska przewijania
Status: w trakcie

## Zrozumienie i założenia
- **Problem:** na Androidzie przy przewijaniu ekranu z prawej strony pojawia się systemowy pasek. Ma zniknąć; samo przewijanie działa bez zmian.
- **Przyczyna:** React Native domyślnie pokazuje pasek w `ScrollView`. Listy poziome mają go już wyłączony (`showsHorizontalScrollIndicator={false}`), a żaden z 23 widoków pionowych nie.
- **Gotowe, gdy:** żaden ekran, arkusz ani dialog nie pokazuje paska, a nowy `ScrollView` bez wyłączonego paska nie przejdzie `pnpm lint`.
- **Decyzja (P1, Kacper, 2026-12-22):** ukrywamy pasek na Androidzie i na iOS.

## Podejście
- Dopisać `showsVerticalScrollIndicator={false}` w 23 miejscach, tak jak robią to już listy poziome.
- Dodać do `eslint.config.js` wbudowaną regułę `no-restricted-syntax`: `ScrollView`, `Animated.ScrollView`, `FlatList` i `SectionList` w `src/**/*.tsx` (bez `__tests__`) muszą mieć pasek ustawiony na `{false}`. Bez nowych zależności.
- **Odrzucone:** wspólny komponent `AppScrollView` (nowa warstwa i podmiana importów dla jednego propsa); globalne nadpisanie domyślnych propsów `ScrollView` (ukryty efekt, kruchy przy aktualizacji RN).

## Struktury danych (Zod)
Brak zmian.

## Testy
- **Red:** po dodaniu samej reguły `pnpm lint` zgłasza dokładnie 23 błędy, w plikach z listy poniżej. Sprawdzone na sucho na `origin/main` (`7650ed3`): 23 trafienia, żadne na listach poziomych.
- **Green:** po dopisaniu propsów `pnpm lint` ma 0 błędów.
- Strażnikiem jest reguła lintera zamiast 23 testów Jest: sprawdza także ekrany, które dopiero powstaną. Istniejące testy zostają bez zmian i muszą przejść.

## Pliki
- `eslint.config.js`
- `src/components/ConfirmDialog.tsx`
- `src/features/auth/`: `AuthFormScreen.tsx`, `WelcomeScreen.tsx`
- `src/features/discover/DiscoverScreen.tsx`
- `src/features/drawer/TripsDrawer.tsx`
- `src/features/expenses/`: `ExpenseSheet.tsx`, `ExpensesScreen.tsx` (2 miejsca)
- `src/features/home/`: `BudgetSheet.tsx`, `CurrentTrip.tsx`, `FlightLegsSheet.tsx`, `TripDetailsSheet.tsx`
- `src/features/legal/LegalScreen.tsx`
- `src/features/plan/`: `PlanResult.tsx`, `PlanScreen.tsx`, `PlanWizard.tsx`, `ReplanDaySheet.tsx`
- `src/features/profile/`: `EditProfileScreen.tsx`, `ProWelcomeScreen.tsx`, `ProfileScreen.tsx`, `SettingsScreen.tsx`
- `src/features/ticket-import/TicketPreviewSheet.tsx`
- `src/features/trip-create/WizardScreen.tsx`
- `docs/architecture/frontend.md`: jedno zdanie o zasadzie i regule lintera

## Skille
- `test-driven-development` — krok 1 — najpierw czerwony lint, potem poprawka

## Kroki
- [x] 1. [frontend] Reguła w `eslint.config.js`, potem `showsVerticalScrollIndicator={false}` w 23 miejscach; orkiestrator dopisuje zdanie w `docs/architecture/frontend.md` — skill: `test-driven-development` — najpierw testy: lint z 23 błędami — weryfikacja: `pnpm lint`, `pnpm typecheck`, pełny zestaw testów, verifier, ui-critic; potem commit i push gałęzi
- [ ] 2. [tester] Sprawdzenie na Androidzie, wcześniej `cve-auditor` (wymóg przed testem na urządzeniu) — skill: brak — najpierw testy: nie dotyczy (bez zmian w kodzie) — weryfikacja: przewinąć ekran główny, Plan, Wydatki, Profil, Ustawienia, regulamin, krok kreatora i arkusz wydatku; pasek nie pojawia się w trakcie przewijania, a treść dojeżdża do końca

## Dziennik postępu
- 2026-12-22: plan zaakceptowany przez Kacpra („Ok, oba systemy”).
- Gałąź `fix/hide-scrollbar` z `origin/main` (`7650ed3`), worktree `.claude/worktrees/hide-scrollbar`.
- Krok 1: red ✓ (reguła na kodzie z `HEAD`: 23 błędy) · `showsVerticalScrollIndicator={false}` w 23 miejscach w 22 plikach, zdanie w `docs/architecture/frontend.md` · green ✓ (`pnpm lint` i `pnpm typecheck` bez błędów; pełny zestaw w 4 częściach `--shard`: 301 zestawów, 6455 testów) · użyty skill: brak potwierdzenia, że agent go wczytał.
  - Odstępstwa: na prośbę Kacpra krok dokończył Sonnet 5.6 medium zamiast 5.5. Dwa wcześniejsze pełne przebiegi były czerwone (103 i 157 błędów, głównie limit czasu): Mac był obciążony testami z innego worktree i usypiał. Bez zmian w kodzie te same testy przeszły.
- 2026-12-23: Kacper poprosił o dokończenie („szary pasek do przewijania usuń wszędzie”). Niezapisane w commicie zmiany z 22 grudnia przeniesione na aktualny `origin/main`; konflikt tylko w `docs/architecture/frontend.md`. Od tego czasu doszły nowe widoki bez wyłączonego paska: `AdjustPlanSheet.tsx`, `ChangeRequestsSheet.tsx`, `RecalculateBar.tsx` (wszystkie w `src/features/plan/`). Dochodzą do kroku 1, bo cel planu to żaden ekran i żaden arkusz.
- Krok 1, ciąg dalszy (2026-12-23): red ✓ (reguła zgłosiła dokładnie 3 nowe arkusze) → green ✓ (lint i typecheck bez błędów, 466 testów Planu) · użyty skill: `test-driven-development`. Pełny zestaw i verifier przed commitem.
- Verifier z CodeRabbit (2026-12-23): PASS, 325 zestawów, 7424 testy, typecheck ✓, lint ✓. Dwie drobne luki w regule lintera, bez wpływu na obecny kod: przepuszcza listę pionową z samym propsem poziomym oraz listę, w której props ma dopiero lista zagnieżdżona. Do domknięcia w osobnym commicie.
- Reguła lintera domknięta (2026-12-23): liczą się tylko własne propsy listy, osobno dla pionowych i poziomych; `horizontal={zmienna}` wymaga obu. Verifier PASS (34 próby, lint ✓, typecheck ✓).

## Ryzyka i otwarte pytania
- **Mniej wskazówek:** bez paska nie widać, że treść ma ciąg dalszy. Najbardziej dotyczy to długiego regulaminu i arkuszy; sprawdzamy to w kroku 2.
- **Możliwe konflikty przy scalaniu:** `feature/plan-offline` zmienia `PlanResult.tsx`, a `feature/landing-page` zmienia `eslint.config.js`. Zmiany są małe, więc konflikt byłby łatwy do rozwiązania.
