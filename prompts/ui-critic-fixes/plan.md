# Zadanie: poprawki po przeglądzie design systemu na Androidzie (ui-critic-fixes)
Status: zapisany, nie zaczynać bez wyraźnego „ok” Kacpra. Start dopiero po zakończeniu planu `plan-offline`.

## Od czego zacząć (dla nowej sesji)
1. Sprawdź, czy `feature/plan-offline` jest już w `main`. Jeśli nie, ten plan czeka.
2. Pokaż ten plan Kacprowi i zapytaj o zgodę. Zapisanie planu nie było akceptacją.
3. Po „ok”: `git fetch`, nowy worktree i branch `fix/ui-critic-android` z `origin/main`, potem krok 1.
4. Numery linii poniżej dotyczą commita `f0243ff`; przed zmianą znajdź miejsce od nowa.
5. Zrzuty ekranu są tylko na Macu Kacpra: `~/Downloads/travelo-ui-critic-2026-12-22/`. Pokazują prywatne dane, a repo jest publiczne, więc nie dodawaj ich do repo.

## Zrozumienie i założenia
- ui-critic przeszedł build `f0243ff` na telefonie: 4 poważne i 11 drobnych uwag. Jedna („Dostosuj dzień”) wchodzi do kroku 10c w `plan-offline`, 14 pozostałych jest tutaj.
- Gotowe, gdy wszystkie 14 uwag jest poprawionych i potwierdzonych na telefonie w obu motywach.
- Poza zakresem: nowe funkcje, backend, „Error 23” na paywallu, arkusz „Dostosuj” (sprawdzany w kroku 11 `plan-offline`).
- Osobny branch `fix/ui-critic-android` z aktualnego `origin/main`, po merge'u `feature/plan-offline`; plan trafia wtedy do `prompts/ui-critic-fixes/plan.md`.

## Podejście
- Tylko istniejące tokeny i komponenty, bez nowych zależności: `@expo/ui` jest już w projekcie i ma `elementColors` do kolorów pickera.
- Bez zmian w schematach Zod i w bazie. Teksty zawsze pl i en.

## Kroki (każdy: najpierw testy, potem verifier, commit i push)
- [ ] 1. [frontend] Wybór daty i godziny na Androidzie w naszych kolorach, czytelna wybrana godzina; data wydatku otwiera kalendarz jak w kreatorze — `DateTimeField.android.tsx`, `ExpenseSheet.tsx` — testy: kolory z tokenów w obu motywach, wybór i anulowanie, iOS bez zmian.
- [ ] 2. [frontend] Teksty: usuwanie wycieczki wymienia też plan i wydatki; budżet „Ja” i podróż solo bez słowa „grupa”; odmiana „1 podróż”, „2 podróże”, „5 podróży” i krajów — `pl.json`, `en.json`, `BudgetHero.tsx`, `TravelStatsCard.tsx` — testy: 1, 2, 5 i 22, zakres „Ja” i grupa, pl i en.
- [ ] 3. [frontend] Home: czytelny zegar na zdjęciu i pasek tła po przewinięciu (A); alpejska okładka domyślna zamiast Auckland (E) — `CurrentTrip.tsx` i wybór okładki — testy: przed i po przewinięciu, wycieczka bez okładki.
- [ ] 4. [frontend] Plan: pasek dni do krawędzi ekranu i przyklejony u góry, ramka wybranego elementu w kolorze `pine` w jasnym motywie, węższa kolumna czasu bez godziny (B), kolejność nagłówków w kreatorze, wyrównanie pozostałych przycisków tekstowych — `PlanDayPicker.tsx`, `PlanResult.tsx`, `PlanWizard.tsx`, `Chip.tsx`, `TextButton.tsx`.
- [ ] 5. [frontend] Wydatki: kosz w nagłówku arkusza, kategorie i płacący jako pojedynczy wybór dla czytnika ekranu, przycisk „+” z odstępem z tokena — `ExpenseSheet.tsx`, `ExpensesScreen.tsx`.
- [ ] 6. [frontend] Kreator wycieczki i ustawienia: wspólny przycisk wstecz, nieucięta ramka okładki (najpierw odtworzyć błąd), wyraźniejszy przełącznik motywu i języka (C), godzina zgodna z ustawieniem telefonu (D) — `trips/new/_layout.tsx`, `CoverPicker.tsx`, `Settings`.
- [ ] 7. [orkiestrator] Dokumentacja (`design-context.md`, `decisions.md`), ui-critic i tester na telefonie, verifier końcowy z CodeRabbit, PR.

Skille: frontend-ui-engineering i test-driven-development (kroki 1–6), documentation-and-adrs (krok 7).

## Weryfikacja
- Po każdym kroku testy, `pnpm typecheck`, `pnpm lint`. Na telefonie: oba motywy, pl i en, czcionka 1.3; przed każdym kliknięciem sprawdzenie, że Travelo jest na wierzchu.

## Ryzyka i otwarte pytania
- Akceptacja planu oznacza zgodę na propozycje A–E. Jeśli któraś odpada, skreśl ją w kroku. A wymaga jeszcze Twojej zgody na siłę przyciemnienia (pokażę dwa warianty), a C zmienia wcześniejszą decyzję P7.
- Krok 1 zmienia natywne okno, więc testy go nie potwierdzą w pełni: potrzebny nowy build i telefon.
- Drobiazgi poza planem, do Twojej decyzji: ikona pinezki przy długim adresie, rozmiar inicjałów w dużym awatarze, zdjęcie profilowe znikające offline.

## Uwagi ui-critica (szczegóły do kroków)
Poważne:
1. (krok 1) Pickery Androida poza paletą: `src/components/DateTimeField.android.tsx:20-45`, `src/features/expenses/ExpenseSheet.tsx:247-261` podają tylko `accentColor`. Wybrana godzina w jasnym motywie `#00530D` na `#174B38`, kontrast 1,07:1 (ma być co najmniej 3:1). Tło ciemne `#242C22` zamiast `surfaceElevated #24352D`, jasne `#E2EBDB` zamiast `#FFFFFF`; ramka fokusa `#00E637` / `#006E15` zamiast `primary`. Wrapper `@expo/ui/community/datetime-picker` nie przekazuje `elementColors`; użyć okien z `@expo/ui/jetpack-compose`. Zrzuty 25, 43, 54, 55.
2. (krok 2) Potwierdzenie usunięcia wycieczki nie wymienia planu ani wydatków: `en.json:540`, `pl.json:540`; pełna lista jest już w podpisie w menu (linia 531). Zrzuty 08, 47.
3. (krok 3) Home bez ochrony paska statusu: `src/features/home/CurrentTrip.tsx:165-177`. Biały zegar na zdjęciu ma medianę kontrastu 1,61:1, po przewinięciu treść wchodzi pod zegar. Pasek `background` o wysokości `insets.top` za zdjęciem i przyciemnienie góry. Zrzuty 01, 42a, 42b, 101.
4. (krok 2) Budżet „Ja” pokazuje „dziennie na grupę”: `src/features/expenses/BudgetHero.tsx:71`, klucz `expenses.nothingSpent`. Osobny klucz dla własnego zakresu i podróży solo. Zrzut 28.

Drobne:
5. (krok 1) `ExpenseSheet.tsx:249`: `display="spinner"` na Androidzie daje pole z klawiaturą; zostawić tylko na iOS.
6. (krok 2) Brak odmiany: `src/features/profile/TravelStatsCard.tsx:65`, `en.json` i `pl.json:645-646`. Zrzuty 29, 72f.
7. (krok 4) Przyciski tekstowe zaczynają treść ok. 36 dp zamiast 20 dp: `src/components/TextButton.tsx:69`, „Add layover”, „Generate again” (`PlanResult.tsx:166-168`). „Dostosuj dzień” poprawia krok 10c w `plan-offline`; użyć tego samego wariantu. Zrzuty 11, 103.
8. (krok 4) Pasek dni ucięty na marginesie i przewija się z treścią: `src/features/plan/PlanDayPicker.tsx:95`, `PlanResult.tsx:172`; wymagany przyklejony pasek (DESIGN.md:986, :1039). Zrzuty 11, 91, 103.
9. (krok 4) Ramka wybranej pigułki `primary` zamiast `pine #246B4D` w jasnym motywie; w ciemnym zostaje `primary` (D42): `PlanDayPicker.tsx:52`, `Chip.tsx:55`, `PlanWizard.tsx:76`. Zrzuty 42d, 64.
10. (krok 5) Kosz we własnym wierszu 48 dp pod nagłówkiem: `ExpenseSheet.tsx:148`. Zrzuty 24, 44.
11. (krok 5) Kategorie i płacący to pojedynczy wybór, a czytnik mówi „checkbox”: `ExpenseSheet.tsx:172`, `:191`; `role="radio"` w `radiogroup`. Zrzuty 27, 81.
12. (krok 5) FAB 20 dp od krawędzi zamiast `components.fab.inset` (16): `src/features/expenses/ExpensesScreen.tsx:229`. Zrzuty 80c, 92, 95.
13. (krok 4) Tytuł kreatora planu h4, a sekcje pod nim h3: `PlanWizard.tsx:159`, `:145`; zamienić. Zrzut 64.
14. (krok 6) Kroki 2+ kreatora wycieczki mają natywny przycisk wstecz (56x56, inne położenie, „Navigate up”): `src/app/trips/new/_layout.tsx:55-75`; wspólny `IconButton` z etykietą z i18n. Zrzuty 58, 61.
15. (krok 6) Ramka wybranej okładki ucięta z lewej na pierwszym kafelku: `src/components/CoverPicker.tsx:82`, `:113-120`; przyczyna niepotwierdzona, najpierw odtworzyć. Zrzut 59. **Zrobione 2026-12-24** w `prompts/cover-ring/plan.md`.

Propozycje A–E:
- A. Przyciemnienie góry zdjęcia na Home oraz pasek tła po przewinięciu.
- B. Kolumna czasu na kartach AI (ok. 104 dp) zwężona, gdy nie ma godziny; adresy łamią się dziś na 3–6 linii.
- C. Tor przełącznika motywu i języka ma kolor grupy (1,0:1); inny token toru.
- D. Kreator pokazuje „12:00 PM”, a Home i picker 24 h; format z ustawienia telefonu.
- E. Dla Bangkoku i Oslo okładką jest Auckland, a DESIGN 6.2 mówi o alpejskiej.

Nie sprawdzono: iOS, tablet, ciemny wybór godziny, jasny motyw po polsku, warunki korzystania, menu awatara, ograniczony ruch.

## Dziennik postępu
- 2026-12-22: plan zapisany na prośbę Kacpra, bez akceptacji i bez rozpoczynania prac.
