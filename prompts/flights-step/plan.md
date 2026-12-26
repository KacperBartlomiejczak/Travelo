# Zadanie: nowy krok „Loty” w kreatorze, według prototypu
Status: czeka na akceptację Kacpra

Gałąź: `feature/flights-step` (z `origin/main` 676950dc). Praca nad kodem rusza po zmergowaniu `feature/friends-edit`, bo korzysta z jej `ErrorModal`, stopki w `BottomSheet` i przycisku w `Snackbar`. Wtedy dociągamy main.

## Wzór wyglądu
Prototyp Kacpra z 2026-12-26: **[Travelo – New trip: Flights step](https://claude.ai/artifact/K7e1bxyksxvLgVutj2jeX6)**, górny rząd, 4 ekrany (link prywatny). Kopia dla subagentów: [Flights.dc.html](reference/Flights.dc.html) i [flights.css](reference/flights.css). Zrzuty 4 ekranów dokładamy do `reference/` na początku kroku 2. To wzór, nie kod do skopiowania: kolory, odstępy i ruch z `src/theme/tokens.ts`, komponenty z `src/components/`.

| Element prototypu | Krok |
|---|---|
| Duża karta „Import ticket” i przycisk „Add flight manually” zamiast długiego formularza | 3 |
| Panel lotu: From, To, Departure, Arrival, Flight no., „Add layover”, przypięty „Save flight” z podpowiedzią, czego brakuje | 2 |
| Karty lotów jedna pod drugą, bez zakładek Outbound / Return, z „Edit” i koszem | 2, 3 |
| „Add return flight” z zamienionymi lotniskami i datą po przylocie | 3 |
| „Travelers: 1 · Just me” zamiast „Ile osób leci z Tobą? 0” | 3 |
| „Skip”, widoczny tylko przy 0 lotów | 4 |
| Przypięta góra i „Next”, przewijany środek, cofnięcie usunięcia lotu | 3 |

**Gdzie plan wygrywa z prototypem:**

| W prototypie | W aplikacji | Dlaczego |
|---|---|---|
| „PDF, screenshot, or booking email” | „PDF lub zdjęcie biletu” | import nie czyta e-maili |
| symulowany odczyt biletu na karcie | istniejący panel importu ze zgodą i skanem karty pokładowej | zgoda jest wymagana za każdym razem, skan musi zostać |
| Arrival może być puste | Arrival wymagane | baza wymaga godziny przylotu |
| przesiadka = lotnisko + czas trwania | przesiadka = lotnisko + godzina lądowania i odlotu, czas liczy się sam (Z1) | bez godzin musielibyśmy zmyślić dane lotu |
| jedna przesiadka na lot | tyle, ile dziś | bilety miewają dwie i więcej |
| 3 kroki na pasku | bez zmian: krok „Znajomi” pojawia się, gdy lecą co najmniej 2 osoby | tak działa kreator |
| tylko ciemny motyw i angielski | jasny i ciemny, pl / en / id | zasady projektu |

## Zrozumienie i założenia
- **Problem:** babcia, ciocia i mama Kacpra gubią się na tym kroku. Zakładka „Powrót” ukrywa brakujący lot, formularz ma 6 pól na raz, „0” osób jest niejasne, a bez biletu nie da się iść dalej.
- **Dlaczego osobny plan:** `friends-edit` objął z tego prototypu tylko znajomych i datę powrotu. Kacper chce cały kreator (2026-12-26).
- **Gotowe, gdy:**
  1. Krok wygląda i działa jak prototyp, z różnicami z tabeli wyżej.
  2. Import biletu, skan karty pokładowej i wiele przesiadek działają jak dziś.
  3. Podróż da się utworzyć bez lotów, tylko z lotem tam albo tylko z powrotem.
  4. Lot można dopisać ręcznie także później, w istniejącej podróży.
  5. Testerzy dostają jedną wersję z całym nowym kreatorem.

### Do potwierdzenia przez Kacpra razem z planem
- **D1. Bez lotów albo z jednym lotem kreator pyta o daty** (wariant polecany, 2026-12-26 bez sprzeciwu, ale też bez wyraźnego wyboru). „Skip” otwiera panel „Dokąd i kiedy?”: cel, początek i koniec. Przy samym locie tam panel pyta tylko o koniec podróży.
- **D2. Dopisanie lotu później:** „Dodaj lot ręcznie” w panelu lotów istniejącej podróży. Bez tego „Skip” kończyłby się tylko importem biletu.

### Założenia wynikające z kodu (popraw, jeśli któreś jest złe)
- **Z1.** Przesiadka wymaga dwóch godzin (lądowanie i odlot), bo każdy odcinek jest zapisany z własnymi godzinami. Panel pokazuje wyliczony czas, np. „2 godz. 30 min w Dosze”.
- **Z2.** Celem jest lotnisko z listy, także bez lotów. Z niego biorą się waluta, pogoda, strefa czasowa i plan AI.
- **Z3.** Daty z lotów mają pierwszeństwo. Panel pyta tylko o to, czego loty nie mówią.
- **Z4.** Dopisanie lotu później nie zmienia dat podróży, tak jak dziś import biletu.
- **Z5.** „Next” przy 0 lotów jest wyłączony z napisem „Dodaj lot, aby przejść dalej”, bo obok jest „Skip”. Lot z biletu bez godzin zostaje na karcie z napisem „Uzupełnij godziny”, a „Next” otwiera jego panel.
- **Z6.** „Podróżni: 1” znaczy sam organizator. W danych nadal zapisujemy liczbę znajomych (0–19), więc maksimum to 20 osób.
- **Z7.** Nazwa podróży bez lotu tam to nazwa miasta docelowego, do zmiany w podsumowaniu.

### Poza zakresem — tego ta wersja NIE będzie miała
- Zmiany i usuwania lotów w istniejącej podróży (dziś też tego nie ma; dopisywanie będzie).
- Zmiany dat istniejącej podróży.
- Wyszukiwania lotu po numerze (`Find` zniknął z prototypu decyzją Kacpra).
- Nowego wyglądu kroków „Budżet” i „Podsumowanie”: w prototypie ich nie ma. Zmieniamy w nich tylko to, czego wymaga podróż bez lotu.

## Podejście
- **Bez migracji.** Tabela `trips` trzyma cel i daty osobno, a `create_trip` przyjmuje pustą listę lotów. Ekran główny, panel lotów i plan AI radzą sobie z brakiem odcinków; potwierdzamy to testami.
- **Dane w szkicu:** listy lotów mogą być puste, a brakujące daty i cel trafiają do nowego pola `stay`. Jedna funkcja liczy z tego cel i daty dla budżetu, podsumowania i zapisu.
- **Panel lotu edytuje kopię** i zapisuje ją dopiero przy „Zapisz lot”, więc zamknięcie nic nie psuje. Używamy `BottomSheet` ze stopką, `AirportField`, `DateTimeField`.
- **Ten sam panel** służy w kreatorze i w istniejącej podróży; zapis idzie przez istniejące `addSegments`.
- **Okna po kolei:** iOS pokazuje jedno naraz, więc import, skaner, panel lotu i panel dat czekają na zamknięcie poprzedniego.
- **Odrzucone:** wymyślanie godzin z czasu przesiadki; osobny krok kreatora na daty (dodatkowy ekran dla wszystkich, a potrzebny nielicznym).

## Struktury danych (Zod)
```ts
// create-trip-form.ts — zmiana
TripStayInputSchema = z.object({          // tylko to, czego nie mówią loty
  destination: airportCode.nullable(),
  startDate: isoDate.nullable(),          // nie wcześniej niż dziś
  endDate: isoDate.nullable(),
});
FlightsStepInputSchema = z.object({
  outbound: z.array(SegmentInputSchema),  // było: min(1)
  return: z.array(SegmentInputSchema),    // było: min(1)
  stay: TripStayInputSchema,
  companionCount,                          // bez zmian
}) // + reguły: cel, początek i koniec znane z lotów albo ze `stay`; koniec nie przed początkiem;
   //   obecne reguły lotów działają, gdy dany lot istnieje
```
`deriveTripDates` dostaje `stay` i zwraca też cel. `TripSchema`, tabele i Edge Functions bez zmian.

## Testy (najpierw)
- **Schemat i daty:** oba loty jak dziś; tylko lot tam z datą końca; tylko powrót; bez lotów; brak celu lub daty odrzucony; koniec przed początkiem i początek w przeszłości odrzucone; data z lotu wygrywa ze `stay`.
- **Zapis:** podróż bez lotów i z jednym lotem przez repozytorium; test SQL `create_trip` z pustą listą.
- **Panel lotu:** podpowiedź wymienia braki; te same lotniska, przylot przed wylotem, powrót przed przylotem; przesiadka rozwija się i znika; dwie przesiadki z biletu; zamknięcie bez zapisu nic nie zmienia.
- **Krok:** pusty stan; dodanie ręczne; import pełny i bez godzin; skan; oba loty widoczne naraz; „Dodaj powrót” z zamienionymi lotniskami; usunięcie i cofnięcie; „Skip” znika po pierwszym locie i wraca po usunięciu ostatniego; „Just me” i liczba osób.
- **Panel dat:** „Skip” pyta o trzy rzeczy, sam lot tam o jedną; po dodaniu lotu pytanie znika.
- **Dalsze kroki:** budżet liczy dni, podsumowanie i nazwa działają bez lotów, waluta bierze się z celu.
- **Istniejąca podróż:** pusty stan lotów, ręczne dopisanie, offline i zaproszony znajomy bez przycisku, data podróży bez zmian; plan AI i statystyki profilu bez odcinków.

## Pliki
- **Nowe:** `src/features/trip-create/FlightSheet.tsx`, `FlightCard.tsx`, `TripDatesSheet.tsx`, `TravelersRow.tsx` (wszystkie z testami).
- **Zmieniane:** `src/app/trips/new/index.tsx`, `budget.tsx`, `summary.tsx`; `src/features/trip-create/draft.ts`, `WizardScreen.tsx` (miejsce na „Skip”, wyłączony „Next”), `src/schemas/create-trip-form.ts`, `src/lib/trip-dates.ts`, `trip-name.ts`, `src/data/trip-repository.ts`, `src/features/home/FlightLegsSheet.tsx`, `CurrentTrip.tsx`, teksty `pl.json`, `en.json`, `id.json`.
- **Do usunięcia, gdy nikt ich nie użyje:** `SegmentCard.tsx` (jego pola przechodzą do panelu).
- **Dokumentacja:** `docs/architecture/flows/features/trip-create.md`, `trip-home.md`, `ticket-import.md`, `frontend.md`, `shared.md`, `decisions.md`, `context/app-context.md`.

## Skille
- `test-driven-development` — kroki 1–5
- `emil-design-eng`, `animate`, `choreograph` — kroki 2–4 (ruch z prototypu, na tokenach)
- `better-writing` — kroki 2–5

## Kroki
- [ ] 0. Zmergowanie `feature/friends-edit` (po teście na telefonie, za zgodą Kacpra) i dociągnięcie main.
- [ ] 1. [backend] Loty opcjonalne w schemacie i szkicu, `stay`, daty i cel, zapis bez lotów. Stary ekran działa bez zmian.
- [ ] 2. [frontend] Panel lotu i karta lotu. Zrzuty dla Kacpra.
- [ ] 3. [frontend] Nowy krok „Loty”: pusty stan, karty, powrót, podróżni, cofanie, import i skan. Zrzuty 4 ekranów obok prototypu, przed commitem.
- [ ] 4. [frontend] „Skip” i panel dat; budżet, podsumowanie i nazwa bez lotów.
- [ ] 5. [frontend] „Dodaj lot ręcznie” w istniejącej podróży.
- [ ] 6. Zamknięcie: ui-critic, cve-auditor, dokumentacja, końcowy verifier z CodeRabbit, test na telefonie z Androidem, PR, plik AAB dla testerów na biurku (lokalny build, bo limit EAS wraca 1 stycznia).

## Weryfikacja
- Każdy krok: czerwony → zielony test, `pnpm typecheck`, `pnpm lint`, verifier, commit i push. Testy uruchamia tylko główna sesja, jeden przebieg naraz; subagent jeden naraz.
- **Na telefonie:** prawdziwa klawiatura w panelu lotu, podpowiedzi lotnisk nad klawiaturą, mały ekran, duża czcionka, oba motywy, trzy języki, ograniczony ruch, import prawdziwego biletu z plikiem Kacpra. Potem babcia: „dodaj lot do Rzymu i powrót”.

## Ryzyka
- **Starsza wersja aplikacji** odczyta podróż bez lotów, ale jej ekran lotów pokaże tylko pusty stan z importem.
- **Statystyki profilu** (loty, kilometry) nie policzą podróży bez lotów; kraj i dni tak.
- **Najtrudniejszy element:** klawiatura, lista lotnisk i przypięty przycisk w jednym panelu na małym Androidzie. Dlatego panel powstaje jako pierwszy ekran.
- **Bilet bez godzin** i skan karty pokładowej dają niepełny lot; karta musi to jasno pokazać.

## Dziennik postępu
- 2026-12-26: plan napisany po pytaniu Kacpra, czemu brakuje kroku lotów. Kod bez zmian.
