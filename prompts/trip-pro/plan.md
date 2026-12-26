# Zadanie: PRO dla jednej podróży (zakup jednorazowy)
Status: w trakcie. Zaakceptowany przez Kacpra 2026-12-24 (z P1–P5). `plan-towns` zmergowany 2026-12-25 (PR 142).

## Decyzje Kacpra (2026-12-24)
- **D1:** jednorazowy zakup za 20 zł w Polsce i 5 € międzynarodowo.
- **D2:** odblokowuje całe PRO dla tej jednej podróży: wybrane miejscowości, „Dostosuj”, miejsca z Odkrywaj, przebudowę dnia.
- **D3 (2026-12-25):** płatność czekająca na zatwierdzenie (np. przez rodzica) nie blokuje przycisku; arkusz pokazuje komunikat „Płatność czeka na zatwierdzenie”. Przyjęte ryzyko: drugie kliknięcie i ponowne potwierdzenie w sklepie to druga płatność, która zostaje na kolejną podróż.
- **D4 (2026-12-25):** opcje zakupu stoją obok siebie, bez przewijania na zwykłym telefonie, a lista pokazuje wszystkie funkcje PRO. Kłódka w podróży daje trzy opcje (jednorazowo, miesięcznie, rocznie), Ustawienia dwie (miesięcznie, rocznie).
- **D5 (2026-12-25):** paywall jest własnym ekranem aplikacji w wyglądzie ze szkicu z RevenueCat, bo RevenueCat nie umie animowanej ramki ani zmiany wejścia. Wjeżdża z dołu; wokół planu rocznego kręci się ramka z zielonym gradientem marki (świadomy wyjątek od zasady „gradient tylko dla AI”, bez kolorów AI). Płatności, produkty i ceny nadal z RevenueCat. Zastępuje arkusz z kroku 5 i ekran RevenueCat w Ustawieniach. Zmiana treści wymaga nowej wersji aplikacji.
- **D6 (2026-12-25):** powitanie PRO po zakupie ma własną animację w duchu „Podróż utworzona”: samolot oblatuje koło i rysuje je za sobą, koło się wypełnia, rysuje się korona, potem wchodzi tekst i przycisk. Pokazuje się także po zakupie na jedną podróż.

## Zatwierdzone razem z planem (2026-12-24)
- **P1:** 5 € to cena bazowa; poza strefą euro sklep pokazuje lokalny odpowiednik. Aplikacja zawsze pokazuje cenę ze sklepu, nigdy wpisaną w kod.
- **P2:** limity dzienne zostają (3 plany, 5 przebudów dnia).
- **P3:** po usunięciu podróży zakup przepada; okno usuwania o tym ostrzega.
- **P4:** zwrot pieniędzy nie odbiera dostępu automatycznie w pierwszej wersji. Automat wymaga webhooka RevenueCat.
- **P5:** odznaka PRO w profilu zostaje tylko dla subskrybentów.

## Zrozumienie i założenia
Kupuje organizator, dla konkretnej podróży. Propozycje znajomych działają jak przy PRO organizatora. Cel i daty istniejącej podróży nie są edytowalne w menu podróży, więc jednego zakupu nie da się tą drogą użyć do kolejnych wyjazdów.

## Podejście
1. Produkt jednorazowy (consumable) `trip_pro`, **niepodpięty** do `travelo_pro`, bo inaczej odblokowałby wszystkie podróże.
2. Po zakupie aplikacja woła `unlock-trip` z `tripId`. Serwer czyta `non_subscriptions.trip_pro` z RevenueCat, bierze nieużytą transakcję i zapisuje ją przy podróży. Unikalność transakcji pilnuje baza, nie aplikacja.
3. Gdy aplikacja padnie między zakupem a zapisem, zakup nie ginie: przycisk najpierw szuka nieużytej transakcji, dopiero potem otwiera płatność.
4. Serwer sprawdza dostęp w jednym miejscu: subskrypcja PRO **lub** odblokowana podróż. Tak samo hook `useTripPro(tripId)` w aplikacji.
5. Zablokowana funkcja otwiera arkusz z dwiema opcjami: „PRO dla tej podróży” z ceną ze sklepu i subskrypcja (obecny paywall). W Ustawieniach zostaje sama subskrypcja.

**Odrzucone:** zapis zakupu przez aplikację bez sprawdzenia na serwerze (łatwy do podrobienia).

## Struktury danych (Zod)
```ts
// src/schemas/trip-unlock.ts
export const UnlockTripRequestSchema = z.object({ tripId: z.uuid() });
export const UnlockTripResponseSchema = z.object({ status: z.enum(['unlocked', 'already_unlocked', 'no_purchase']) });
export const TripUnlockSchema = z.object({ tripId: z.uuid(), createdAt: IsoDateTimeSchema });
```
Tabela `trip_unlocks`: `transaction_id` (klucz główny), `trip_id` (unikalny, `on delete set null`, żeby transakcji nie dało się użyć ponownie), `user_id`, `is_sandbox`, `created_at`. RLS: odczyt tylko dla właściciela podróży, zapis tylko `service_role`. Potem typy Supabase i test parytetu.

## Testy (najpierw)
- **`unlock-trip`:** obca podróż → 403; brak zakupu; zakup użyty; dwa równoległe wywołania zużywają jedną transakcję; dwa zakupy na dwie podróże; awaria RevenueCat → 503 i możliwość ponowienia; zakup testowy odrzucony na produkcji.
- **RLS:** znajomy i obcy nie czytają ani nie zapisują.
- **Dostęp:** subskrypcja, odblokowana podróż, inna podróż tego samego użytkownika, propozycja znajomego; we wszystkich trzech funkcjach planu i w `search-towns`.
- **UI:** cena ze sklepu, anulowanie bez błędu, płatność oczekująca, udany zakup z nieudanym zapisem → ponowienie bez drugiej płatności, brak produktu, offline, niepotwierdzona tożsamość RevenueCat.

## Pliki
- `src/schemas/trip-unlock.ts`, migracja `trip_unlocks`, typy Supabase
- `supabase/functions/unlock-trip/`; sprawdzanie PRO w `replan-day/ports.ts` i handlerach `replan-day`, `adjust-plan`, `generate-trip-plan`, `search-towns`
- `src/hooks/useTripPro.ts`, zakup w `src/data/purchases.ts`, arkusz w `src/features/plan/`
- `TripPlanSide.tsx`, `RecalculateBar.tsx`, `PlaceAction.tsx`, `DeleteTripSheet`
- i18n: pl, en, id; dokumentacja; regulamin i polityka prywatności w trzech językach

## Skille
- `test-driven-development` — kroki 1–5
- `supabase`, `supabase-postgres-best-practices` — kroki 1–3
- `security-and-hardening` — kroki 2, 3 i 7
- `ui-design-critic` — krok 5

## Kroki
- [x] 1. [backend] Schematy, migracja, RLS, typy.
- [x] 2. [backend] Edge Function `unlock-trip`.
- [x] 3. [backend] Wspólne sprawdzanie dostępu w funkcjach planu.
- [x] 4. [backend] Zakup i odczyt odblokowania w aplikacji.
- [x] 5. [frontend] Arkusz zakupu, podmiana blokad, ostrzeżenie przy usuwaniu; potem ui-critic.
- [x] 6. Produkt w Test Store RevenueCat, osobno potwierdzony przez Kacpra przed utworzeniem. Potem na prawdziwej odpowiedzi sprawdzić `non_subscriptions` (przeniesione z kroku 2).
- [x] 6a. [RevenueCat] Paywall z Ustawień: opcje poziomo i wszystkie korzyści, opublikowany 2026-12-25 (działa do wydania wersji z własnym ekranem). Oferta `trip` z pakietami `one_trip`, `$rc_monthly`, `$rc_annual`; jej paywall zostaje nieopublikowanym szkicem.
- [x] 6b. [frontend] Własny paywall (D4, D5): z kłódki w podróży i z Ustawień.
- [x] 6c. [frontend] Powitanie PRO (D6).
- [x] 6d. Poprawki dwóch usterek z nagrania (dziennik, kroki 6b i 6c) i ui-critic paywalla i powitania.
- [x] 6e. [frontend + backend] Poprawki po końcowym verifierze (dziennik, krok 7, część 2). Zatwierdzone przez Kacpra 2026-12-25.
- [x] 6f. [frontend] Wolniejsza animacja powitania PRO (prośba Kacpra po teście na iPhonie, 2026-12-26).
- [ ] 7. Dokumentacja, FAQ na stronie („PRO odblokowuje trzy rzeczy”, także wybór miejscowości z planu 1; Kacper, 2026-12-24) i dokumenty prawne, cve-auditor, verifier końcowy, PR, test na telefonie.

## Po stronie Kacpra
- Google Play: produkt jednorazowy `trip_pro`, 20 zł dla Polski, 5 € jako baza, $5.99 dla USA ustawione ręcznie (tę cenę pokazuje angielska strona, `prompts/website-trip-pro/plan.md` P1).
- App Store Connect: consumable z tymi samymi cenami (sprawdzić, czy App Store ma próg równo 20 zł; wcześniej z powodu progów było 21,99 zł, `prompts/landing-page/plan.md` D20) oraz klucze podpięte w RevenueCat (2026-12-24 brak klucza App Store Connect i klucza subskrypcji).

## Weryfikacja
Po każdym kroku: testy, `pnpm typecheck`, `pnpm lint`, verifier, commit i push. Na telefonie: zakup testowy, zamknięcie aplikacji zaraz po płatności, druga podróż nadal zablokowana, reinstalacja.

## Ryzyka
- Ktoś może dostać zwrot i zachować dostęp (P4).
- Zakup przez niewłaściwe konto RevenueCat: przycisk działa dopiero po potwierdzeniu tożsamości, jak obecny paywall.
- Pola `non_subscriptions` (`id`, `is_sandbox`, `purchase_date`): potwierdzone na prawdziwej odpowiedzi Test Store 2026-12-25; dla Google Play i App Store jeszcze nie.
- Recenzenci App Store kupują w trybie testowym, a funkcja domyślnie takie zakupy odrzuca. Na czas recenzji ustawić `SANDBOX_PURCHASE_STORES=app_store`, potem usunąć. `test_store` nigdy na produkcji: zakup testowy zrobi każdy, kto ma publiczny klucz (zastępuje `ALLOW_SANDBOX_PURCHASES`, po audycie z kroku 7).

## Dziennik postępu
- Krok 1 (2026-12-25): testy napisane (red ✓: brak modułu `trip-unlock`, brak tabeli `trip_unlocks`) · `src/schemas/trip-unlock.ts`, migracja `20261225120000_trip_unlocks.sql`, typy z `pnpm db:types`, `supabase/tests/trip_unlocks.sql`, rozszerzony `account_delete.sql` · green ✓ (37 zestawów, 1201 testów; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓, testy SQL obu plików ✓ na lokalnej bazie · verifier PASS · użyte skille: brak (subagent bez narzędzia Skill, wzorce z istniejących migracji).
  - Doprecyzowanie: `user_id` kasuje się razem z kontem (`on delete cascade`), bo strona o usuwaniu konta obiecuje, że nic więcej nie zostaje.
  - Poprawka w nowym teście SQL po pierwszym uruchomieniu: `service_role` dostał prawo do schematu `test_helpers`, asercje bez zmian.
  - Migracja jest tylko w lokalnej bazie. Wdrożenie na hosted Supabase wymaga osobnej zgody Kacpra.
  - Do kroku 2: `unlock-trip` musi zapisać `user_id` równe właścicielowi podróży, bo baza tego nie pilnuje; dopisać do `trip_unlocks.sql` usunięcie podróży przez zalogowanego właściciela (sprawdzone ręcznie: działa, `trip_id` staje się null).
  - Do kroku 7: opisać w dokumentach prawnych, że po usunięciu samej podróży zostaje identyfikator transakcji powiązany z kontem, aż do usunięcia konta.
  - Zauważone, poza zakresem: w bazie odtworzonej z `pg_dump` pada `account_delete.sql`, także w wersji z `main`. Klucze obce mają tam inną kolejność i usunięcie konta organizatora kończy się błędem. Baza zbudowana z migracji działa poprawnie.
- Krok 2 (2026-12-25): testy napisane (red ✓: brak modułów `handler` i `ports`, `UnlockTripErrorSchema`, `TRIP_PRO_PRODUCT_ID`) · `supabase/functions/unlock-trip/`, schemat błędu i stała produktu w `trip-unlock.ts`, `ALLOW_SANDBOX_PURCHASES` w `.env.example` · green ✓ (8 zestawów, 176 testów; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓, testy SQL ✓ · prawdziwy handler na lokalnej bazie, z podstawioną odpowiedzią RevenueCat: 14 z 14 sprawdzeń, w tym równoległe wywołania · verifier PASS · użyte skille (czytane przez subagenta): test-driven-development, security-and-hardening, supabase.
  - Doprecyzowania: (a) jako `transaction_id` zapisujemy pole `id` z RevenueCat; (b) najpierw zużywany jest najstarszy zakup; (c) gdy zakupów zabraknie, funkcja jeszcze raz sprawdza podróż, żeby równoległe wywołanie nie dostało `no_purchase` dla podróży właśnie odblokowanej; (d) zakupy testowe są odrzucane, chyba że `ALLOW_SANDBOX_PURCHASES` ma dokładnie wartość `true`.
  - Poprawka w nowym teście po pierwszym uruchomieniu: przypadek „brak body” wysyłał poprawne body przez domyślny parametr; asercje bez zmian.
  - Niewdrożona. Przed wdrożeniem potrzebna jest też migracja z kroku 1. `index.ts` nie był uruchomiony, bo na Macu nie ma Deno.
  - Do kroku 7 (cve-auditor): `unlock-trip` nie ma limitu wywołań, a każde pyta RevenueCat bez pamięci podręcznej.
- Krok 3 (2026-12-25): testy napisane (red ✓: 18 testów, brak `isTripUnlocked` i `createIsTripPro`, brak id podróży w sprawdzeniu, 403 zamiast 200 na odblokowanej podróży) · `createIsTripPro` i `isTripUnlocked` w `supabase/functions/replan-day/ports.ts`, używane przez `replan-day`, `adjust-plan`, `generate-trip-plan` i `search-towns`; `unlock-trip` korzysta z tego samego odczytu · green ✓ (10 zestawów, 583 testy; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓ · verifier PASS (tylko czytanie) · skille: ten sam subagent co w kroku 2, brief nie zlecał ponownego czytania.
  - Doprecyzowania: (a) najpierw pytamy bazę o odblokowanie, bez pamięci podręcznej, dopiero potem RevenueCat; odblokowana podróż działa więc także przy awarii RevenueCat i od razu po zakupie; (b) przy propozycji znajomego liczy się subskrypcja organizatora albo odblokowanie tej podróży; (c) błąd bazy daje 503 przed zużyciem limitu; (d) zdarzenie w logach `revenuecat_failed` nazywa się teraz `pro_check_failed`.
  - **Kolejność wdrożenia:** najpierw migracja `trip_unlocks`, potem funkcje. Bez tabeli każde sprawdzenie PRO kończy się 503, także u subskrybentów.
  - Niewdrożone i niesprawdzone na prawdziwej bazie: testy używają podstawionego klienta Supabase.
- Krok 4 (2026-12-25): testy napisane (red ✓: brak modułów i funkcji; potem osobno red dla poprawek po verifierze) · `src/data/trip-unlock.ts`, `src/data/app-trip-unlock.ts`, `fetchTripProProduct` i `buyTripPro` w `src/data/purchases.ts`, `src/hooks/useTripPro.ts` (`useTripPro`, `useTripProProduct`, `useBuyTripPro`), `useProStatus` w `src/providers/Purchases.tsx` · green ✓ (44 zestawy, 1239 testów; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓ · verifier najpierw FAIL, po poprawkach PASS (tylko czytanie) · użyte skille: test-driven-development (subagent), purchase-flow z RevenueCat (orkiestrator).
  - Po FAIL: dopóki RevenueCat nie odpowie, stan to `unknown`, a nie `free`; inaczej subskrybent widziałby przez chwilę kłódki i ofertę zakupu.
  - Doprecyzowania: (a) `useTripPro` zwraca `pro`, `free` albo `unknown`; przy `unknown` (wczytywanie, brak sieci) ekran nie pokazuje kłódek ani oferty; (b) odblokowanie nie jest zapisywane na telefonie, zakres offline bez zmian; (c) sklep otwiera się dopiero, gdy serwer odpowie, że nie ma nieużytego zakupu; (d) płatność, której serwer jeszcze nie zapisał, blokuje następną do czasu zapisu; ta blokada jest tylko w pamięci i znika po zamknięciu aplikacji.
  - Do kroku 5: wynik `unrecorded` znaczy „zapłacono, jeszcze nie odblokowano”; kolejne kliknięcie nie pobiera pieniędzy. Taką płatność może zużyć inna podróż, więc tekst nie może obiecywać, że czeka na tę konkretną. `failed` nie może zapewniać, że nic nie pobrano. Arkusz nie powinien dać się zamknąć w trakcie zakupu.
  - Do kroku 6: `trip_pro` musi być w obu sklepach i w RevenueCat produktem jednorazowym zużywalnym (consumable), inaczej drugi zakup na Androidzie się nie uda.
  - Znane, bez poprawki: zmiana konta w trakcie otwartego sklepu może zostawić blokadę u następnego użytkownika do ponownego uruchomienia aplikacji.
  - Niesprawdzone: prawdziwy zakup (produktu jeszcze nie ma), telefon.
- Krok 5 (2026-12-25): testy napisane (red ✓: 80 testów, brak arkusza, tekstów i blokad dla podróży; poprawki po ocenach też widziane czerwone) · `src/features/plan/TripProSheet.tsx`, blokady w `TripPlanSide`, `RecalculateBar` i `PlaceAction` przez `useTripPro`, ostrzeżenie w `DeleteTripSheet`, teksty `tripPro.*` i `deleteTrip.proWarning` w pl, en i id · green ✓ (51 zestawów powiązanych, 1573 testy; po ostatnich drobnych poprawkach powtórzone tylko dotknięte pliki; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓ · verifier i ui-critic najpierw FAIL, po poprawkach PASS (tylko czytanie) · użyte skille: test-driven-development, ui-design-critic.
  - Zmiana zachowania: kłódka otwiera arkusz z dwiema ofertami, a dopiero „Zobacz subskrypcję” otwiera paywall. Testy, które oczekiwały paywalla od razu, zostały do tego dostosowane.
  - Doprecyzowania: (a) przy stanie `unknown` nie ma kłódki, akcja idzie dalej, a gdy serwer odpowie `pro_required`, otwiera się arkusz; (b) po zakupie arkusz pokazuje potwierdzenie z przyciskiem „Gotowe”; (c) „Usuń podróż” czeka na odczyt odblokowania, najwyżej 20 s, żeby ostrzeżenie nie pojawiło się za późno; (d) gdy odczytu nie uda się zrobić, usuwanie działa, ale bez ostrzeżenia.
  - Uwaga ui-critic odrzucona: przypięcie przycisku zakupu na dole; subskrypcja trafiłaby wtedy nad ofertę na jedną podróż.
  - Do kroku 7, na telefonie: arkusz otwarty wewnątrz innego arkusza na iPhonie, duży tekst, tryb ciemny, TalkBack (ostrzeżenie przy usuwaniu i płatność oczekująca). Teksty indonezyjskie powinna przejrzeć osoba, dla której to język ojczysty.
  - Niesprawdzone: wygląd na telefonie ani w symulatorze, prawdziwy zakup.
- Krok 6 (2026-12-25; bez zmian w kodzie, więc bez testów i verifiera): za zgodą Kacpra utworzony w Test Store produkt `trip_pro` (`prodced4b39706`, consumable), niepodpięty do `travelo_pro`.
  - Prawdziwa odpowiedź RevenueCat po dwóch testowych zakupach losowego użytkownika (zapytanie takie jak z SDK): `non_subscriptions.trip_pro` ma osobny wpis z własnym `id` na każdy zakup, `is_sandbox: true` i `purchase_date`; `listPurchases` z `unlock-trip` czyta oba, a `travelo_pro` pozostaje nieaktywne.
  - Test Store przyjmuje ceny tylko w USD, więc 20 zł nie da się tam ustawić. Za zgodą Kacpra cena testowa to 5,99 $; zapytanie takie jak z SDK zwraca produkt z tą ceną. Ceny w Google Play i App Store Kacper ustawia osobno.
  - W danych testowych RevenueCat został jeden losowy użytkownik z dwoma zakupami.
  - Do kroku 7: zakup w aplikacji (arkusz, odblokowanie podróży) wymaga wdrożenia na hosted Supabase: najpierw migracja `trip_unlocks`, potem funkcje, z `SANDBOX_PURCHASE_STORES=test_store` na czas testów. Każde wdrożenie za osobną zgodą Kacpra.
- Krok 7, część 1 (2026-12-25): dokumentacja, regulamin i polityka prywatności (wersja z 25 grudnia 2026 r.), strona usuwania konta, FAQ na stronie (cztery funkcje PRO) · testy red ✓ (15 na starych tekstach) i green ✓, strona 238 testów ✓, typecheck ✓, lint ✓ · cve-auditor: 3 blokady przed wdrożeniem, 3 mniejsze uwagi · verifier PASS (tylko czytanie).
  - Naprawione po audycie: (a) `20261225130000_trips_update_columns.sql`: aplikacja może zmieniać w podróży tylko nazwę i okładkę (budżet przez RPC); wcześniej właściciel mógł przez API przenieść opłaconą podróż na nowy cel i daty; (b) `SANDBOX_PURCHASE_STORES` zamiast `ALLOW_SANDBOX_PURCHASES`: lista sklepów, domyślnie pusta. Test SQL widziany czerwony przed migracją; 12 z 13 plików SQL ✓ w kopii schematu, `account_delete.sql` ✓ na lokalnej bazie.
  - Trzecia blokada to kolejność wdrożenia: obie migracje, potem `unlock-trip` i cztery funkcje, na końcu aplikacja.
  - Odłożone, zapisane w `known-limitations.md`: brak limitu wywołań `unlock-trip`, zużyte zakupy po usunięciu konta, odczyt danych RevenueCat po znanym id.
  - FAQ: PR 143 zmienia te same zdania; przy jego merge będzie mały konflikt w `website/src/i18n/{pl,en}.ts`.
- Kroki 6b i 6c (2026-12-25): testy napisane (red ✓: 143 testy czekały na nowy ekran) · `src/features/pro/` (`ProPaywall`, `SpinningBorder`, `ProWelcome`, `Appear`, `ease`), `fetchProPackages`, `buyPackage` i `restorePro` w `src/data/purchases.ts`, `useProPackages` i `useSubscribe` w `src/hooks/useTripPro.ts`, `useRefetchOnReconnect` w osobnym pliku; usunięte `TripProSheet`, `ProWelcomeScreen` i trasa `/pro-welcome` · green ✓ (60 zestawów powiązanych, 2284 testy; dwa przekroczyły limit czasu na obciążonym Macu i przeszły po powtórzeniu; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓ · verifier PASS (tylko czytanie) · użyte skille: test-driven-development, animate, choreograph, emil-design-eng.
  - Nagranie z symulatora iPhone'a, z podstawionymi cenami i bez prawdziwego zakupu: wjazd z dołu, ramka i powitanie działają. Dwie usterki: (a) plakietka „Najlepsza oferta” jest ucięta do „Najlepsza of…”; (b) siódma korzyść chowa się pod kartami i trzeba przewinąć, a D4 mówi „bez przewijania na zwykłym telefonie”.
  - Drobne uwagi verifiera: wibracja powitania może zagrać po zamknięciu go przyciskiem wstecz na Androidzie; `TRIP_PRO_PRODUCT_ID` do sprawdzenia, czy nadal potrzebne; nieużywana atrapa `presentPaywall`; korzyść „wcześniejszy dostęp do nowości” nie wynika z planu, do potwierdzenia przez Kacpra.
- Krok 7, część 2 (2026-12-25, kod `02fedf91`): cve-auditor CLEAN, nic nie blokuje wdrożenia (tylko czytanie; 41 ostrzeżeń `pnpm audit` było już na main, gałąź nie dodaje zależności) · końcowy verifier **FAIL**: 1 major, 4 minor · CodeRabbit: 37 uwag, żadna major nie potwierdzona jako major.
  - **Major:** `buyPackage` zamienia `PRODUCT_ALREADY_PURCHASED_ERROR` na `purchased` także dla subskrypcji. Gdy konto Google ma już subskrypcję kupioną z innego konta Travelo, aplikacja pokaże powitanie PRO, a kłódki zostaną. Poprawka: `subscribed` tylko gdy `hasPro(customerInfo)`, w innym razie wskazać „Przywróć zakupy”.
  - Minor: (a) znacznik czekającej płatności może zostać do restartu, gdy płatność zużyła inna podróż, a odpowiedź serwera zginęła (`useTripPro.ts:78`); (b) `context/design-context.md` i `known-limitations.md` opisują jeszcze stary paywall; (c) przy dużym tekście systemowym napisy na kartach planów maleją, zamiast powiększać kartę; (d) po wylogowaniu w trakcie zakupu pierwszy zakup następnej osoby czeka na poprzedni (`running`).
  - Niewiadome audytora sprawdzone przez orkiestratora: cel i daty planu pochodzą z `trips`, loty dodają tylko zwiedzanie na przesiadce; aplikacja nie wczytuje SVG z zewnątrz.
  - Przed mergem: `docs/legal/` na main opisuje zakup na jedną podróż, więc najpierw wdrożenie. Na produkcji `SANDBOX_PURCHASE_STORES` musi być puste.
- Kroki 6d i 6e (2026-12-25): testy napisane (red ✓: 45 testów; testy zmiany użytkownika miały błąd w funkcji pomocniczej, po poprawce widziane czerwone na starym kodzie) · `buySubscription` w `src/data/purchases.ts`, `src/hooks/useTripPro.ts`, `ProPaywall`, `ProWelcome`, tekst `paywall.inactive` w pl, en i id · green ✓ (15 zestawów powiązanych, 899 testów; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓ · verifier dwa razy FAIL na znaczniku czekającej płatności, po poprawkach PASS (tylko czytanie) · użyte skille: test-driven-development, ui-design-critic.
  - Powitanie subskrypcji pokazuje się tylko, gdy RevenueCat potwierdzi `travelo_pro`; w innym razie jest wskazówka „Przywróć zakupy”.
  - Usunięta korzyść „wcześniejszy dostęp do nowości PRO”: nie wynikała z żadnej decyzji. Zostaje sześć korzyści.
  - Znacznik czekającej płatności to lista podróży, na które mogła pójść. Podróż trafia na nią dopiero po odczycie z serwera, że jest zablokowana; gdy podróż z listy okaże się odblokowana, znacznik znika.
  - Zakup trwający podczas wylogowania nie wpływa na następnego użytkownika.
  - Symulator (iPhone 17 i 13 mini, podstawione ceny): plakietka cała, sześć korzyści bez przewijania. Przy bardzo dużym tekście ekran się przewija; samych kart jedna pod drugą nie obejrzano.
  - Zostaje znane ryzyko: druga płatność po restarcie aplikacji, gdy RevenueCat się spóźnia (`known-limitations.md`). Nie przepada, odblokuje kolejną podróż.
- Krok 7, część 3 (2026-12-25, kod `ddc55cc9`): ui-critic PASS (4 drobne uwagi, odłożone: nieprzezroczystości wpisane w kod, ciasna lista przy dużym tekście, malejący napis po indonezyjsku, ramka razem z tłem karty) · drugi końcowy verifier **PASS**, CodeRabbit bez potwierdzonych uwag critical ani major (tym razem objął tylko pliki z ostatniego commita, resztę objął pierwszy przebieg) · poprawione zdania o starym paywallu w `docs/architecture/` i `README.md`.
  - Zostaje: wdrożenie, test na telefonie, merge **dopiero po wdrożeniu** (`docs/legal/` publikuje się z main).
- Krok 7, część 4 (2026-12-25): wdrożenie na hosted Supabase za zgodą Kacpra · migracje `20261225120000` i `20261225130000` przez `supabase db push`, potem `unlock-trip` (v1), `replan-day` (v11), `adjust-plan` (v4), `generate-trip-plan` (v23), `search-towns` (v2) z `--use-api` · sprawdzone: RLS i uprawnienia tabeli, `trips` z edycją tylko `name` i `cover_image_uri`, pliki pięciu funkcji identyczne z gałęzią, każda startuje i odmawia niezalogowanym (401), brak nowych ostrzeżeń Supabase · użyty skill: supabase.
  - `SANDBOX_PURCHASE_STORES` nie jest ustawione, więc zakupy testowe są odrzucane. Do testu na telefonie trzeba je włączyć, osobno za zgodą Kacpra.
  - Niesprawdzone: wywołania jako zalogowany użytkownik (PRO, zakup, generowanie planu).
- Krok 7, część 5, w toku (2026-12-25): przygotowanie testu na iPhonie 13 · cve-auditor (zmiany od `02fedf91`) CLEAN, test może iść · wersja Debug z kluczem Test Store zbudowana i podpisana; niewgrana, bo telefon był poza zasięgiem Maca · `SANDBOX_PURCHASE_STORES` nadal nieustawione.
  - Konto z największą liczbą podróży ma przyznane PRO do 2026-12-29, więc nie pokaże kłódek; do testu potrzebne konto bez PRO.
  - **Do poprawy przed premierą (istniało wcześniej, nie z tej gałęzi):** `createIsPro` w `replan-day/ports.ts` nie sprawdza sklepu, więc subskrypcja kupiona w Test Store daje prawdziwe PRO każdemu, kto ma publiczny klucz testowy. Klucza nie ma w repozytorium ani w historii; jest w wersjach testowych aplikacji.
  - Po teście: usunąć `SANDBOX_PURCHASE_STORES` i wiersze `trip_unlocks` z testu.
- Krok 7, część 6 (2026-12-26): wersja Debug z wbudowanym JS wgrana na iPhone'a 13. Wcześniejszy build wywalał się przy starcie, bo miał Hermesa w wariancie Release; podmieniony na wariant Debug w kopii aplikacji, bez zmian w repo. Za zgodą Kacpra ustawione `SANDBOX_PURCHASE_STORES=test_store`; **do usunięcia po teście**.
- Krok 6f (2026-12-26): Kacper: animacja powitania jest za szybka, prawie jej nie widać · testy red ✓ (2: stare czasy, brak `reveal` i `crownDraw`) · `motion.proWelcome` w `src/theme/tokens.ts` i `ProWelcome.tsx`: lot 700 → 1600 ms, rysowanie korony 320 → 700 ms, wejście koła, promieni i tekstu 220 → 450 ms, całość ok. 1,2 → 2,8 s; przycisk działa od pierwszej klatki, wariant z ograniczonym ruchem bez zmian · green ✓ (20 zestawów, 967 testów; pełny zestaw nieuruchamiany, zgodnie z zasadą Kacpra), typecheck ✓, lint ✓ · verifier PASS (tylko czytanie) · użyte skille: animate.
- Krok 7, część 7 (2026-12-26): zakup testowy na iPhonie 13 ✓: jeden zakup z Test Store o 13:02, serwer odblokował podróż po ok. 1 s · Kacper: wszystko działa, wolniejsza animacja jest dobra · `SANDBOX_PURCHASE_STORES` usunięte z hosted Supabase, sprawdzone.
  - Uwaga: po wgraniu wolniejszej animacji (kod z 13:05) nie ma już żadnego zakupu, więc nic nie potwierdza, że Kacper widział ją po zakupie.
  - Niepotwierdzone w danych: zamknięcie aplikacji zaraz po płatności (wymaga drugiego zakupu), druga podróż nadal zablokowana, reinstalacja.
  - Wiersz `trip_unlocks` z testu usunięty za zgodą Kacpra (2026-12-26). Testowy zakup zostaje w RevenueCat: przy ponownym włączeniu `SANDBOX_PURCHASE_STORES` odblokuje podróż bez nowej płatności.
- Krok 7, część 8 (2026-12-26): drugi zakup Kacpra (13:09) utknął na „Dokończ odblokowanie”, bo chwilę wcześniej (ok. 13:08) wyłączono `SANDBOX_PURCHASE_STORES`; to nie błąd kodu · decyzja Kacpra: bez nowej kolumny w `trips`, bez zmian w kodzie, `SANDBOX_PURCHASE_STORES=test_store` włączone ponownie **do końca jego testu**, potem do usunięcia razem z testowymi wierszami `trip_unlocks`.
  - W RevenueCat czekają dwa nieużyte zakupy testowe: dwie pierwsze podróże odblokują się bez płatności, prawdziwy kolejny zakup dopiero na trzeciej.
- Krok 7, część 9 (2026-12-26): Kacper: test skończony, działa · w danych: dwie zaległe płatności testowe odblokowały dwie osobne podróże (Jakarta 13:19:16, Auckland 13:19:33), każda jedną, bez nowej płatności. Potwierdza to odzyskanie opłaconego, a nieodblokowanego zakupu i PRO na więcej niż jedną podróż · `SANDBOX_PURCHASE_STORES` usunięte, sprawdzone.
  - Nie ma trzeciego zakupu, więc niesprawdzone zostają: nowa płatność, gdy inne podróże są już odblokowane, oraz zamknięcie aplikacji zaraz po płatności. Reinstalacji i kłódek w kolejnej podróży dane nie pokazują.
  - Do usunięcia za zgodą Kacpra: dwa testowe wiersze `trip_unlocks`.
