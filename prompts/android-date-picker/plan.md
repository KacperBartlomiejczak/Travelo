# Zadanie: data z kalendarza na Androidzie zapisuje się o dzień za wcześnie
Status: zrobione, czeka na test na telefonie i merge Kacpra

## Zrozumienie i założenia
Na telefonie z Androidem (Europe/Warsaw) pole daty w kreatorze wyjazdu otwarte na dacie zimowej zapisało 10 czerwca zamiast wybranego 11 czerwca 2027.

**Przyczyna (potwierdzona testem na prawdziwym kodzie biblioteki):** `@expo/ui` 58.0.27 na Androidzie traktuje `value` i wynik jako daty **lokalne** i zachowuje godzinę z `value`. My podajemy północ UTC i czytamy wynik w UTC. 5 stycznia 00:00 UTC to w Warszawie 01:00; biblioteka oddaje 11 czerwca 01:00 czasu letniego, czyli 10 czerwca 23:00 UTC, i tak powstaje 10 czerwca.

Symulacja wszystkich dni 2026–2027 jako wybranych, z ok. 190 dat startowych:

| Strefa | Dziś: źle zapisane | Dziś: okno otwiera zły dzień | Po poprawce |
|---|---|---|---|
| Europe/Warsaw | 23% (start zimą → wybór latem: dzień za wcześnie) | nie | 0 |
| America/New_York | 82% (dzień za późno; poprawnie tylko zima → lato) | zawsze (dzień wcześniej) | 0 |
| Asia/Tokyo | 0 | nie | 0 |

**Gdzie to jest:**
- `src/lib/date-time.ts` (`androidDateValue`, `androidResultToLocal`), używane tylko przez `src/components/DateTimeField.android.tsx`, czyli daty lotów w kreatorze.
- `DateField` w `src/features/expenses/ExpenseSheet.tsx`: ten sam błąd w dacie wydatku. Plik obsługuje iOS i Androida razem.
- Innych użyć pickera w `src/` nie ma.

**Co działa dobrze i zostaje bez zmian:**
- iOS: `timeZoneName="UTC"` trafia do natywnego pickera, więc podanie i odczyt w UTC są zgodne. Android ignoruje ten parametr.
- Okno godziny na Androidzie (`androidTimeValue`): natywny kod czyta i ustawia godzinę lokalnie, a my robimy to samo.

**Luka w obecnych testach:** `process.env.TZ = ...` wewnątrz Jesta nie zmienia strefy, więc `inDeviceTimeZone` w `date-time.test.ts` nic nie przełącza i testy zawsze biegły w strefie komputera. Sprawdzony sposób, który działa: ustawić `TZ` na prawdziwym `process` przez `node:vm` (`runInThisContext('process')`).

**Gotowe, gdy:** wybrany dzień = zapisany dzień w każdej strefie, w kreatorze i w wydatku; iOS bez zmian; wszystkie testy, typecheck i lint zielone; PR otwarty.

## Podejście
Na Androidzie po obu stronach data lokalna: podajemy **lokalne południe** wybranego dnia, a z wyniku czytamy lokalny rok, miesiąc i dzień. Poprawka w pomocnikach w `date-time.ts`, z których skorzysta też `ExpenseSheet`.

- Południe zamiast północy: w symulacji oba warianty dają 0 błędów, ale północ w niektórych strefach nie istnieje w dniu zmiany czasu, a południe istnieje zawsze.
- Odrzucone: osobny plik `.android.tsx` dla pola daty wydatku. Wystarczą dwa warunki na `Platform.OS`, który ten plik już sprawdza.

## Struktury danych (Zod)
Bez zmian. Format zapisu (`YYYY-MM-DD`, `YYYY-MM-DDTHH:mm`), baza i migracje zostają takie same.

## Testy
Nowe testy uruchamiają prawdziwy `DateTimePicker.android.tsx` z `@expo/ui`; zastąpione są tylko natywne okna Compose (podają wybrany dzień jako północ UTC, tak jak Material 3).

Przypadki dla kreatora i wydatku, w prawdziwie przełączonej strefie:
- Warszawa zima → lato (5 sty → 11 cze 2027): **czerwony przed poprawką**, zapisuje 10 cze.
- Nowy Jork lato → lato: **czerwony**, zapisuje dzień za późno. Nowy Jork: okno otwiera się na dacie z pola: **czerwony**, otwiera dzień wcześniej.
- Warszawa lato → zima i Tokio: zielone już dziś, pilnują, żeby poprawka ich nie zepsuła.
- Dni zmiany czasu jako start i jako wybór: 28 mar i 31 paź 2027 (Warszawa), 14 mar i 7 lis 2027 (Nowy Jork).
- iOS w wydatku, strefa Nowy Jork: wartość i odczyt nadal w UTC.

Zmiany w istniejących testach (tylko tam, gdzie kodowały błędne założenie):
- `date-time.test.ts`, „passes the day as UTC midnight and reads the date dialog result in UTC”: opisuje kontrakt, którego biblioteka nie ma. Zastąpiony testem kontraktu lokalnego.
- `date-time.test.ts`, `inDeviceTimeZone`: zacznie naprawdę zmieniać strefę. Oczekiwania pozostałych testów bez zmian.
- `DateTimeField.android.test.tsx`: atrapa okna daty oddaje dziś północ UTC; będzie oddawać datę lokalną, jak biblioteka. Asercje bez zmian.

## Pliki
- `src/lib/date-time.ts`
- `src/features/expenses/ExpenseSheet.tsx`
- `src/test/device-time-zone.ts` (nowy, wspólne przełączanie strefy w testach)
- `src/lib/__tests__/date-time.test.ts`, `src/components/__tests__/DateTimeField.android.test.tsx`
- `src/components/__tests__/DateTimeField.android-dates.test.tsx`, `src/features/expenses/__tests__/ExpenseSheet.android-dates.test.tsx` (nowe)
- `docs/architecture/frontend.md`, `docs/architecture/decisions.md`
- `docs/architecture/known-limitations.md`, `docs/development/testing.md` (dopisane w kroku 3: ich zdania o strefach w Jeście przestały być prawdziwe)

## Skille
- `test-driven-development`, `javascript-typescript-jest` — kroki 1 i 2 — najpierw czerwone testy na prawdziwym kodzie biblioteki.

## Kroki
- [x] 1. [backend] Daty lotów: lokalne południe i odczyt lokalny w `date-time.ts`; komponent `DateTimeField.android.tsx` bez zmian — skill: jak wyżej — najpierw testy: kreator, wszystkie strefy — weryfikacja: czerwone → zielone, cały zestaw, typecheck, lint, verifier
- [x] 2. [frontend] Data wydatku: na Androidzie te same pomocniki, na iOS bez zmian — skill: jak wyżej — najpierw testy: wydatek, wszystkie strefy, iOS — weryfikacja: jak w kroku 1
- [x] 3. Dokumentacja, końcowy verifier całego brancha z CodeRabbit, cve-auditor (przed testem na telefonie), PR — skill: brak — weryfikacja: dokumentacja zgodna z kodem, zestaw zielony

Po każdym kroku: commit po PASS i push brancha. `ui-critic` pomijam, bo wygląd się nie zmienia. PR łączysz Ty.

### Test ręczny na telefonie (Android, gdy powiesz, że jest wolny)
1. Nowy wyjazd → krok z lotami → puste pole wylotu (otwiera się na dzisiejszej dacie) → 11 czerwca 2027, dowolna godzina → pole pokazuje 11 cze 2027.
2. Otwórz to samo pole ponownie → kalendarz stoi na 11 czerwca → wybierz 11 grudnia 2027 → pole pokazuje 11 gru 2027.
3. Wydatki → nowy wydatek → Data → 11 czerwca 2027 → pole pokazuje 11 cze 2027, a po zapisie wydatek jest pod tym dniem. Według kodu biblioteki to okno otwiera się z wpisywaniem daty, nie z siatką kalendarza.

## Dziennik postępu
- 2026-12-22: plan zaakceptowany przez Kacpra.
- Krok 1: testy napisane (red ✓: 10 z 15 nowych, Warszawa zima → lato oddaje 2027-06-10, w Nowym Jorku okno otwiera dzień wcześniej) · `androidDateValue` = lokalne południe, nowe `androidPickedDay`, wspólne `inDeviceTimeZone` w `src/test/device-time-zone.ts` · green ✓ (324 zestawy, 7413 testów; pliki dat też w strefach Nowy Jork i Tokio), typecheck i lint ✓ · verifier PASS; osobno potwierdził, że stary kod w Nowym Jorku zapisywał 12 zamiast 11 czerwca · użyte skille: jak w planie · bez odstępstw
- Krok 2: testy napisane (red ✓: 6 z 11, Warszawa zima → lato pokazuje 10 zamiast 11 czerwca, w Nowym Jorku okno otwiera dzień wcześniej) · na Androidzie `androidDateValue` / `androidPickedDay`, iOS i web bez zmian · green ✓ (325 zestawów, 7424 testy; oba pliki wydatku też w strefach Nowy Jork i Tokio), typecheck i lint ✓ · verifier PASS; potwierdził, że stary kod w Nowym Jorku zapisywał `spentOn` 12 zamiast 11 czerwca · użyte skille: jak w planie · bez odstępstw
- Krok 3: dokumentacja (`frontend.md`, `decisions.md`, `known-limitations.md`, `testing.md`) · końcowy verifier: najpierw FAIL (nieaktualne zdanie w `known-limitations.md`), po poprawce PASS (325 zestawów, 7424 testy, typecheck, lint) · CodeRabbit lokalnie: 1 drobna uwaga (dwa rzutowania bez uzasadnienia), dopisane komentarze · cve-auditor: czysto · odstępstwo: dwa pliki dokumentacji ponad pierwotną listę
- Nie sprawdzone: telefon (test ręczny wyżej).

## Ryzyka i otwarte pytania
- **Wyjazdy i wydatki już zapisane ze złą datą** (decyzja Kacpra, 2026-12-22): nic w aplikacji, tylko zdanie w opisie PR: „sprawdź daty wyjazdów i wydatków wpisanych na Androidzie”. Nie da się ich odróżnić od poprawnych, więc bez automatycznej naprawy.
- Testy sięgają do pliku źródłowego w `node_modules/@expo/ui/src/...`. Aktualizacja biblioteki może go przenieść i wtedy test padnie. To celowe: ma ostrzec, gdy biblioteka zmieni zasady dat.
- `PlanLayovers.test.tsx` i `BoardingPassScanner.test.tsx` mają to samo nieskuteczne przełączanie strefy. Poza zakresem, osobna sesja (uruchomiona przez Kacpra 2026-12-22).
