# Zadanie: nowy ekran znajomych i edycja osób po utworzeniu podróży
Status: w trakcie

Gałąź: `feature/friends-edit` (z `origin/main` 8fda43f8).

## Wzór wyglądu — przeczytaj przed krokami 5–7
Prototyp zaakceptowany przez Kacpra 2026-12-26: **[Travelo – New trip, ekran Friends](https://claude.ai/artifact/K7e1bxyksxvLgVutj2jeX6#artboard-Friends)** (link prywatny, klikalny). Subagenci go nie otworzą, więc kopia z tego dnia jest w `reference/`. Brief kroków 5–7 dla `frontend`, `verifier` i `ui-critic` zawsze podaje te pliki.

| Stan | Zrzut | Krok |
|---|---|---|
| Pusta karta: jedno pole i wiersz z kodem | [1-empty.png](reference/1-empty.png) | 5, 6 |
| Wpisane imię: pojawia się dodawanie zainteresowań | [2-typing.png](reference/2-typing.png) | 5, 6 |
| Panel kodu znajomego | [3-code.png](reference/3-code.png) | 5 |
| Panel zainteresowań | [4-likes.png](reference/4-likes.png) | 5 |
| Gotowe karty: ręczna i połączona kodem | [5-complete.png](reference/5-complete.png) | 5, 6, 7 |

Wymiary, ikony, teksty i ruch: [Friends.dc.html](reference/Friends.dc.html) i [flights.css](reference/flights.css). To wzór, nie kod do skopiowania: kolory, odstępy i ruch bierzemy z `src/theme/tokens.ts`, a komponenty z `src/components/`.

**Gdzie plan wygrywa z prototypem:**

| W prototypie | W aplikacji |
|---|---|
| `Edit` i `+ Edit` | `Edit name` i `+ Add more` (D4) |
| `Add interests (optional)`, `Optional ·`, `Skip` | bez „optional” i bez `Skip` (D5) |
| „First names are enough.” | tekst mówiący o imieniu i zainteresowaniach (D5) |
| wyłączony przycisk „Add 2 names to continue” | aktywny `Next` i pełny ekran z powodem (D2, Z4) |
| `Unlink` | w kreatorze bez zmian; w istniejącej podróży „Usuń z podróży” (Z1) |
| tylko ciemny motyw i angielski | jasny i ciemny motyw, pl / en / id |

Prototyp nie pokazuje pełnego ekranu błędu, ekranu osób w istniejącej podróży, stanu offline ani limitu kodów. Ich wygląd wynika z tego planu i `context/design-context.md`; ekran błędu i ekran osób Kacper ogląda na zrzutach przed commitem kroku.

## Zrozumienie i założenia
- **Problem:** na karcie znajomego są dwa pola, a pierwsze to `Friend code`. Babcia Kacpra pomyliła się na tym ekranie. Po utworzeniu podróży nie da się nikogo dodać, usunąć ani poprawić.
- **Gotowe, gdy:**
  1. Krok znajomych w kreatorze wygląda i działa jak prototyp, z różnicami z D4–D6.
  2. Organizator może w istniejącej podróży dodać osobę, usunąć ją oraz zmienić imię i zainteresowania.
  3. Bez co najmniej jednego zainteresowania nie da się dodać osoby.
  4. Gdy coś się nie uda, pełny ekran mówi co i dlaczego.
  5. Data powrotu otwiera się w miesiącu wylotu, a nie w bieżącym.

### Decyzje Kacpra (2026-12-26)
- **D1. Usuwanie osoby z wydatkami:** zablokowane, z wyjaśnieniem na pełnym ekranie („Ania ma 3 wydatki. Usuń je albo przypisz komuś innemu”). Żadna kwota nie ginie.
- **D2. Błąd na pełny ekran:** przy brakach (imię, zainteresowania) po stuknięciu `Next` oraz gdy zapis lub usunięcie się nie uda. Zły kod znajomego, limit kodów i brak internetu w panelu kodu zostają komunikatem pod polem.
- **D3. Budżet nowej osoby:** taki jak organizatora, bez dodatkowego pola. Zmiana później w „Zmień budżet”.
- **D4. Napisy na karcie:** `Edit name` przy imieniu, `+ Add more` przy zainteresowaniach.
- **D5. Zainteresowania są obowiązkowe:** znikają `(optional)`, `Skip` w panelu i zdanie „First names are enough”.
- **D6. Data powrotu:** gdy wylot jest w lutym, wybór daty powrotu też zaczyna się w lutym.

### Założenia wynikające z kodu (popraw, jeśli któreś jest złe)
- **Z1.** Osoba połączona kodem ma imię i zainteresowania ze swojego konta, więc organizator ich nie zmienia (jak dziś w kreatorze, friend-invite D3). Może ją usunąć z podróży; ta osoba traci wtedy do niej dostęp.
- **Z2.** Edycja osób wymaga internetu. Offline przyciski są wyłączone z krótkim wyjaśnieniem, a lista zostaje widoczna. Zgodne z `decisions.md` (offline działają tylko wydatki i budżety).
- **Z3.** Osoby dodane wcześniej bez zainteresowań zostają. Karta zachęca do ich dodania, ale niczego nie blokuje.
- **Z4.** `Next` jest zawsze aktywny. W prototypie był wyłączony z napisem „Add 2 names to continue”, ale wtedy pełny ekran z D2 nigdy by się nie pokazał.
- **Z5.** Istniejący plan AI nie przelicza się sam, bo to kosztuje jeden z 3 planów dziennie. Po zmianie osób lub zainteresowań pokazujemy: „Plan dnia uwzględni to, gdy wygenerujesz go ponownie”.
- **Z6.** Limit zostaje: 19 znajomych plus organizator.

### Poza zakresem
Przebudowa kroku Flights z tego samego prototypu, opuszczanie podróży przez znajomego i łączenie z kontem osoby dodanej wcześniej po imieniu (dziś: usuń i dodaj kodem).

## Podejście
- **Jedna karta w dwóch miejscach.** `FriendCard` dostaje nowy wygląd (wpisywanie / gotowa / połączona), a kreator i nowy ekran podróży używają tego samego komponentu oraz tych samych paneli.
- **Nowy ekran `/trips/[tripId]/friends`.** Wejście: `Edytuj` na karcie „Podróżnicy” na Home i wiersz w menu ⋮. Widzi je tylko organizator.
- **Każda zmiana zapisuje się od razu**, osobno dla każdej osoby, więc błąd zawsze dotyczy konkretnej akcji. Odrzucone: jeden przycisk „Zapisz” na cały ekran, bo przy błędzie nie byłoby wiadomo, co się zapisało.
- **Usuwanie** pyta o potwierdzenie (`ConfirmDialog`), bo dotyczy danych na serwerze.
- **Baza:** dwie nowe funkcje, bez nowych tabel i kolumn.
  - `add_trip_member(member jsonb)`: `security invoker`. Dodaje osobę, a kod łączy przez istniejące `private.link_trip_member` (ten sam limit 30 dziennie, te same błędy `FI001`, `FI003`, `23505`). Ponowienie z tym samym `id` nic nie dubluje. Pilnuje limitu 19 osób.
  - `remove_trip_member(trip_id uuid, member_id uuid)`: `security definer` ze sprawdzeniem właściciela. Gdy osoba ma aktywne wydatki, zwraca własny kod błędu i nic nie zmienia. Gdy ma tylko wydatki już skasowane, usuwa te ślady razem z osobą. Bez tego osoba, której wydatki usunięto zgodnie z D1, dalej byłaby nie do usunięcia przez klucz obcy `on delete restrict`.
  - Zmiana imienia i zainteresowań: zwykły `update`, bo uprawnienia do tych kolumn już są.
- **Niewysłane dane na telefonie.** Przed usunięciem osoby aplikacja wysyła oczekujące wydatki. Gdy się to nie uda, usunięcie się zatrzymuje. Z oczekującej zmiany budżetu usuwamy tę osobę, bo `set_trip_budget` odrzuca całą zmianę, gdy zawiera kogoś spoza podróży.
- **Pełny ekran błędu:** nowy `ErrorModal` (natywny `Modal`) z tytułem, powodem i przyciskiem. Wygląd bierze z istniejącego `FullScreenError`. Po zamknięciu ekran przewija do pierwszej osoby z brakiem.
- **Data powrotu (D6):** pierwszy odcinek powrotu nie dostaje dziś podpowiedzi, więc kalendarz startuje od bieżącej daty. Dostanie datę przylotu ostatniego odcinka „tam”, a gdy jej brak, datę wylotu. Data z biletu i data już wybrana mają pierwszeństwo.

## Struktury danych (Zod)
```ts
// create-trip-form.ts — zmiana; konto połączone kodem ma zainteresowania ze swojego profilu
FriendInputSchema = z.object({ displayName, interests, friendCode }) // pola bez zmian
  .refine((f) => f.friendCode !== null || f.interests.length > 0,
          { path: ['interests'], error: 'validation.interestsRequired' });

// member.ts — nowe
AddTripMemberInputSchema = z.object({
  id: z.uuid(),            // z telefonu, więc ponowienie nie dubluje osoby
  tripId: z.uuid(),
  friend: FriendInputSchema,
  dailyBudgetMinor: DailyMinorSchema,
});
UpdateTripMemberInputSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
  displayName: FriendInputSchema.shape.displayName.optional(),
  interests: z.array(InterestTagSchema).min(1, { error: 'validation.interestsRequired' }).optional(),
}).refine((c) => c.displayName !== undefined || c.interests !== undefined);
RemoveTripMemberInputSchema = z.object({ id: z.uuid(), tripId: z.uuid() });
```
- Ładunek do bazy to istniejący `CreateTripMemberPayloadSchema`.
- `TripMemberSchema` nadal pozwala na pustą listę, inaczej starsze podróże przestałyby się wczytywać (Z3).
- Jeśli import `member.ts` ↔ `create-trip-form.ts` zrobi pętlę, nowe schematy trafią do `src/schemas/trip-member-edit.ts`.

## Testy (najpierw)
- **Data powrotu:** wylot w lutym → powrót otwiera się w lutym; bez przylotu bierze datę wylotu; data z biletu i wybrana ręcznie wygrywają; bez dat „tam” działa jak dziś.
- **Schematy:** brak zainteresowań odrzucony, konto z kodem przyjęte, pusta zmiana odrzucona, stary członek z pustą listą nadal się wczytuje.
- **SQL (`supabase/tests/trip_members_edit.sql`):**
  - właściciel dodaje, zmienia i usuwa; obcy, połączony znajomy i anon nie mogą;
  - ponowione dodanie nie dubluje; własny kod, ten sam znajomy dwa razy, limit kodów, 20. znajomy odrzucone;
  - aktywny wydatek blokuje usunięcie; same skasowane wydatki nie blokują; po usunięciu połączona osoba nie widzi podróży.
- **Repozytorium:** wywołania RPC, każdy kod błędu na własną klasę, brak sieci, aktualizacja kopii na telefonie, niewysłany wydatek zatrzymuje usunięcie, usunięta osoba znika z oczekującej zmiany budżetu.
- **Karta i panele:** jedno pole na start; trzy stany karty; `Edit name`, `+ Add more`, `Unlink` z cofnięciem; panel zainteresowań nie zamknie się przyciskiem przy 0 wybranych; wszystkie stany kodu z obecnych testów zostają.
- **Kreator:** `Next` z brakami otwiera pełny ekran z imieniem osoby i powodem, a po zamknięciu przewija do niej; komplet danych przechodzi dalej.
- **Ekran podróży:** dodanie, zmiana, usunięcie z potwierdzeniem, blokada przez wydatki z ich liczbą, błąd serwera z ponowieniem, ładowanie, pusta lista, offline; znajomy nie ma wejścia do edycji.
- **Plan:** pozycja planu tylko dla usuniętej osoby nie psuje ekranu.

## Pliki
- **Nowe:** `src/components/ErrorModal.tsx`, `src/components/interest-icons.ts` (17 ikon Lucide z prototypu), `src/features/trip-create/FriendCodeSheet.tsx`, `src/features/trip-create/FriendInterestsSheet.tsx`, `src/features/trip-friends/TripFriendsScreen.tsx`, `src/app/trips/[tripId]/friends.tsx`, `src/hooks/useTripMembers.ts`, jedna migracja, `supabase/tests/trip_members_edit.sql`.
- **Zmieniane:**
  - kreator: `src/app/trips/new/index.tsx`, `src/app/trips/new/friends.tsx`, `src/features/trip-create/FriendCard.tsx`, `draft.ts`
  - Home i trasy: `src/features/home/CurrentTrip.tsx`, `TripMenuSheet.tsx`, `src/app/_layout.tsx`
  - dane: `src/schemas/member.ts`, `create-trip-form.ts`, `src/data/trip-repository.ts`, `supabase-trip-repository.ts`, `local-store.ts`, `trip-rows.ts`, `errors.ts`, `database.types.ts` (generowany)
  - wspólne: `src/features/auth/FullScreenError.tsx`, `src/components/InterestChips.tsx` (tylko opcjonalne ikony; profil bez zmian), teksty `pl.json`, `en.json`, `id.json`
- **Dokumentacja:** `docs/architecture/` (`frontend.md`, `backend.md`, `shared.md`, `decisions.md`, `known-limitations.md`), `context/app-context.md`.

## Skille
- `test-driven-development` — kroki 1–7
- `supabase`, `supabase-postgres-best-practices` — krok 3
- `emil-design-eng`, `animate`, `choreograph` — kroki 5–7 (ruch jak w prototypie, na tokenach z `tokens.ts`)
- `better-writing` — kroki 4–7 (teksty błędów)

## Kroki
- [x] 1. [frontend] Data powrotu startuje od daty wylotu (D6). Niezależny od reszty.
- [x] 2. [backend] Schematy Zod i ich testy. Reguła zainteresowań wchodzi do kreatora dopiero w kroku 6, żeby po drodze nie zablokować starego ekranu.
- [x] 3. [backend] Migracja z dwiema funkcjami, testy SQL i RLS, typy, parity. Tylko lokalnie.
- [x] 4. [backend] Repozytorium i hooki: dodaj, zmień, usuń; mapowanie błędów; niewysłane wydatki i budżet.
- [x] 5. [frontend] `ErrorModal`, panel kodu i panel zainteresowań (karta przeniesiona do kroku 6).
- [x] 6. [frontend] Kreator: nowa karta znajomego i nowy krok znajomych, obowiązkowe zainteresowania, pełny ekran przy brakach.
- [x] 7. [frontend] Ekran osób w podróży, wejścia z Home i menu ⋮, wszystkie stany.
- [x] 7a. [frontend] Trzy drobiazgi z ui-critic, wybrane przez Kacpra (2026-12-26): pytanie przy „Anuluj” na wypełnionej nowej karcie, kółko na przycisku w trakcie zapisu i usuwania, imię w dwóch liniach.
- [x] 7b. [frontend] Cztery drobne uwagi z końcowej oceny, wybrane przez Kacpra (2026-12-26): tekst zainteresowań nie jest ucinany przy dużej czcionce; dwa błędy zapisu pokazują się po kolei; to, co zaczęto w trakcie wychodzenia, nie znika bez pytania; spóźnione wklejenie kodu nie nadpisuje nowszego tekstu.
- [ ] 8. Zamknięcie: ui-critic, cve-auditor, dokumentacja, końcowy verifier z CodeRabbit, **migracja na produkcji po osobnej zgodzie Kacpra**, test na telefonie, PR.

## Weryfikacja
- Każdy krok: czerwony → zielony test, `pnpm typecheck`, `pnpm lint`, verifier, commit i push. W trakcie testy zmienionych plików i ich ekranów, pełny zestaw przed commitem kroku. Testy uruchamia tylko główna sesja, a subagent działa jeden naraz.
- Krok 3 dodatkowo: `pnpm test:db` i parity.
- **Na telefonie:** prawdziwa klawiatura w panelu kodu, mały ekran, duża czcionka, jasny i ciemny motyw, pl / en / id, ograniczony ruch. Potem babcia dostaje jedno zdanie: „dodaj dwie osoby, z którymi lecisz”.

## Dziennik postępu
- 2026-12-26: plan napisany, decyzje D1–D6 zebrane. Kod bez zmian.
- 2026-12-26: na prośbę Kacpra dodany wzór wyglądu: link do prototypu, kopia plików i 5 zrzutów w `reference/`.
- 2026-12-26: plan zaakceptowany przez Kacpra.
- Krok 1 (2026-12-26): testy napisane (red ✓: 3 testy, kalendarz startował 2026-10-04 zamiast w lutym) · `src/app/trips/new/index.tsx` podpowiada pierwszemu odcinkowi powrotu przylot, a bez niego wylot ostatniego odcinka „tam” · green ✓: 10 zestawów, 215 testów (kreator i `SegmentCard`), typecheck ✓, lint zmienionych plików ✓; pełny zestaw nieuruchamiany (zasada Kacpra) · verifier PASS · bez odstępstw. Uwaga verifiera: wersja webowa pola daty ignoruje podpowiedzi (jak wcześniej dla przesiadek), a aplikacja jest mobilna.
- Krok 2 (2026-12-26): testy napisane (red ✓: 27 z 29, potem osobno „imię i zainteresowania naraz”) · nowy `src/schemas/trip-member-edit.ts` z 4 schematami · green ✓: 3 zestawy, 118 testów, typecheck ✓, lint `src/schemas` ✓ · verifier PASS · odstępstwo: reguła zainteresowań jest w nowym `TripFriendInputSchema`, a nie w `FriendInputSchema`, żeby obecny kreator działał do kroku 6.
  - Do kroku 4: repozytorium nie zmienia osoby połączonej kodem (Z1), bo schemat tego nie pilnuje.
  - Do kroku 6: kreator przechodzi na `TripFriendInputSchema`, a test „valid until step 6” odwracamy.
- Krok 3 (2026-12-26): testy napisane (red ✓: brak funkcji; 6 testów parity) · migracja `20261226120000_trip_member_edit.sql`, typy z CLI · green ✓: `trip_members_edit`, `friend_invite`, `trips_rls`, `expenses_rls`, `account_delete`, `plan_change_requests`, `trip_unlocks`, `ai_usage`, parity, typecheck ✓, lint ✓.
  - Verifier: najpierw FAIL, dwa błędy odtworzone i naprawione: przywracany w tej chwili wydatek ginął razem z osobą; pusty kod znajomego omijał wymóg zainteresowań. Potem PASS.
  - Sprawdzone dwiema równoległymi sesjami: dwa dodania przy 18 znajomych (zostaje 19), nowy wydatek i przywracany wydatek w trakcie usuwania (osoba i kwota zostają).
  - Testy na osobnej kopii struktury bazy, bo dane demo w lokalnej bazie mają te same identyfikatory co `friend_invite.sql` i `trips_rls.sql`. Migracja nie jest nałożona ani na wspólną lokalną bazę, ani na produkcję.
  - Odstępstwo: usuwanie przyjmuje też `trip_id`, żeby ponowienie po sukcesie było bezpieczne.
  - Kody dla kroku 4: `FI004` limit 19, `FI005` wydatki (liczba w `details`), `23503` wydatek przywrócony w trakcie, `22023` brak zainteresowań.
- Krok 4 (2026-12-26): testy napisane (red ✓: 45) · `addMember`, `updateMember`, `removeMember` w repozytorium (Supabase i w pamięci), 4 nowe klasy błędów, `useTripMembers.ts` · green ✓: 10 zestawów, 601 testów, typecheck ✓, lint ✓ · verifier PASS · 4 testy poprawione po pierwszym przebiegu, bo same miały błąd (nazwa pola, odczyt przed odświeżeniem ekranu).
  - Odstępstwo: kopii podróży na telefonie nie zmieniamy ręcznie, hooki odczytują podróż ponownie.
  - Drobne uwagi verifiera, do decyzji w kroku 8: (a) gdy ponowny odczyt po usunięciu się nie uda, zapis budżetu ze starą listą osób będzie odrzucany do następnego zapisu; (b) wydatek dodany w ułamku sekundy między sprawdzeniem a usunięciem zostanie na telefonie jako niewysłany.
  - Do kroku 7: `UnsentExpensesError` pojawia się też, gdy zniknie internet, więc tekst ma obejmować oba przypadki.
- Krok 5 (2026-12-26): testy napisane (red ✓) · `ErrorModal`, `interest-icons`, `FriendInterestsSheet`, `FriendCodeSheet`; opcjonalne `icon` w `Chip`, `icons` w `InterestChips`, `footer` w `BottomSheet` · green ✓: 28 zestawów, 644 testy, typecheck ✓, lint ✓ · verifier PASS · skille: emil-design-eng, animate, better-writing.
  - Zrzuty z podglądu webowego: przycisk „Wklej” wychodził poza pole, naprawione i sprawdzone ponownie (po verifierze, tylko 2 style i test).
  - **Kacper zaakceptował wygląd ekranu błędu** (2026-12-26).
  - Odstępstwa: karta znajomego przeszła do kroku 6 razem z ekranem, który jej używa; `ErrorModal` jest osobny, a nie rozszerza `FullScreenError`.
  - Do kroku 6: ochrona przed podwójnym stuknięciem `Dodaj znajomego`; stary tekst `codeLimit` do usunięcia razem z polem kodu na karcie.
  - Na telefonie: stopka panelu przy otwartej klawiaturze i na małym ekranie, VoiceOver na ekranie błędu.
- Krok 6 (2026-12-26): testy napisane (red ✓: 87, osobno 3 dla `Snackbar`) · nowa `FriendCard` (wpisywanie / gotowa / połączona), `friends.tsx` z jednym panelem zainteresowań i jednym panelem kodu, pełny ekran braków, `Odłącz` z „Cofnij” przez 6 s (`Snackbar` dostał opcjonalny przycisk) · green ✓: kreator, karta, schematy, i18n i wszystkie zestawy używające wspólnych danych podróży, typecheck ✓, lint ✓ · verifier PASS, 4 drobne uwagi naprawione · zrzuty 7 stanów pokazane Kacprowi · skille: emil-design-eng, animate, choreograph, better-writing.
  - Reguła zainteresowań jest w `FriendInputSchema`, a `TripFriendInputSchema` to jej alias.
  - Stare testy pola kodu na karcie mają następców w `FriendCodeSheet.test.tsx` i `friends.test.tsx`; zachowania zależne od `codeText` skończyły się razem z polem.
  - `codeLimit` zostaje, bo używa go podsumowanie; ma nową treść („odłącz osobę dodaną kodem”).
  - Znane: po szybkim odłączeniu dwóch osób „Cofnij” przywraca tylko ostatnią.
  - Do kroku 7: karta zgłasza każdą literę imienia, więc ekran podróży potrzebuje sygnału „imię gotowe” (np. `onNameCommit`), żeby nie zapisywać po każdej literze.
  - Na telefonie: stuknięcie przycisku na karcie przy otwartej klawiaturze.
- Krok 7 (2026-12-26): testy napisane (red ✓: brak ekranu i 15 nowych przypadków; potem osobno 6 + 4) · trasa `/trips/[tripId]/friends`, `TripFriendsScreen`, `useMemberSaves`, `failure.ts`, wspólne `missing-friends.ts`, wejścia z karty „Podróżni” i z menu ⋮ · green ✓: 25 zestawów, 750 testów, typecheck ✓, lint ✓ · verifier: FAIL, poprawki, PASS · **Kacper zaakceptował wygląd ekranu** (2026-12-26) · skille: emil-design-eng, better-writing.
  - Naprawione przed commitem, każde z testem, który bez poprawki pada: wyjście strzałką wstecz gubiło wpisane imię lub błąd trwającego zapisu; zainteresowania wybrane w trakcie zapisu imienia przepadały; po utraconej odpowiedzi osoba była na liście dwa razy; błąd otwierał się nad innym oknem (iOS pokazuje jedno naraz); podwójne „Gotowe” zapisywało dwa razy.
  - Decyzja prowadzącego: gdy internet zniknie w trakcie edycji, zapis jest próbowany i pokazuje pełny ekran „Brak połączenia”, zamiast po cichu zgubić zmianę (Z2 dotyczy rozpoczynania akcji offline).
  - Przerwa 400 ms między oknami to `shortcut:` w kodzie, bo `ConfirmDialog` nie zgłasza końca animacji. Kolejność okien na iPhonie sprawdzić na telefonie.
  - Stara usterka poza zakresem: `home.test.tsx` nie zamyka Jest po zakończeniu, także bez tych zmian.
- Krok 8, audyty (2026-12-26): ui-critic PASS (drobiazgi → krok 7a) · cve-auditor CLEAN; dwie uwagi niskiej wagi: właściciel może przez Data API zmienić `role` swojego członka (sprzed tej gałęzi, bez skutku w uprawnieniach) i `daily_budget_minor` nowej osoby pochodzi z telefonu (celowo, żeby uwzględnić niewysłaną zmianę budżetu) · dokumentacja napisana.
- 2026-12-26: Kacper zgodził się na nałożenie migracji `20261226120000_trip_member_edit.sql` na produkcję **po końcowym PASS** verifiera.
- Krok 7a (2026-12-26): testy napisane (red ✓: 11) · pytanie przy „Anuluj”, kółko na użytym przycisku, imię w dwóch liniach (`TextButton` dostał opcjonalne `busy`) · green ✓: 55 zestawów, 1322 testy (kreator, ekran osób, Home, wydatki, profil, wspólne komponenty), typecheck ✓, lint ✓. Test wykrył błąd naprawiony od razu: „Edytuj imię” było aktywne w trakcie usuwania osoby.
- Krok 8, końcowa ocena (2026-12-26): verifier z CodeRabbit FAIL przez jeden poważny błąd (CodeRabbit: 27 uwag, żadna nie została potwierdzona jako poważna): po udanym „Spróbuj ponownie” karta nowej osoby była tylko ukryta i wracała wypełniona po usunięciu tej osoby. Test (red ✓: 2) · poprawka w `TripFriendsScreen` · green ✓: 119 testów ekranu osób i karty, typecheck ✓, lint ✓. Ponowna ocena: verifier PASS dla całej gałęzi. Drobne uwagi czekają na decyzję Kacpra.
- Migracja `20261226120000` na produkcji (2026-12-26, Supabase MCP, wersja w historii ustawiona jak w pliku): treść obu funkcji identyczna z plikiem, `anon` bez dostępu, obcy użytkownik dostaje odmowę (42501) w obu. Prawdziwe dodanie i usunięcie osoby sprawdzi test na telefonie.
- Krok 7b (2026-12-26): testy napisane (red ✓: 11) · tekst zainteresowań zawija się przy dużej czcionce, błędy zapisu czekają w kolejce, wyjście sprawdza ekran ponownie po każdym zapisie, spóźnione wklejenie kodu nie nadpisuje nowszego tekstu · green ✓: 21 zestawów, 510 testów (kreator, karta i panele, ekran osób), typecheck ✓, lint ✓; pełny zestaw nieuruchamiany · verifier PASS.
  - Pierwsza wersja zawieszała testy: pętla `for (;;)` w `flushAndLeave` czytała `busy` sprzed renderu. Teraz `leavePass` robi jedno przejście na render, uruchamiane stanem `leaveCheck`.
  - Drobne uwagi verifiera, do decyzji Kacpra: (a) potwierdzone w kodzie: strzałka wstecz w trakcie zapisu, wypełnienie nowej karty, znowu wstecz i „Zostań” → po zakończeniu zapisu to samo pytanie otwiera się drugi raz (nic nie ginie); (b) podejrzenie: zapis, który nie uda się dopiero po „Pokaż wydatki”, może pokazać błąd nad wydatkami; (c) podejrzenie: opuszczenie pola imienia w trakcie wychodzenia może wysłać to samo imię dwa razy.
  - Cve-auditor i końcowa ocena całej gałęzi były przed tym krokiem, więc w kroku 8 trzeba je powtórzyć przed testem na telefonie.
- Krok 8, audyty po 7b (2026-12-26): ui-critic PASS · cve-auditor CLEAN · verifier z CodeRabbit (25 uwag): najpierw FAIL, po poprawkach PASS (Sonnet 5.6).
  - Naprawione, każde z testem, który bez poprawki pada: „Zostań” odwołuje czekające wyjście; błąd zapisu nie otwiera się nad wydatkami, tylko czeka na powrót (poprzedni test tego nie widział, bo pomijał ukryty ekran); to samo imię nie zapisuje się dwa razy; błąd zapisu zaczętego w trakcie wychodzenia nie ginie razem z ekranem. Green ✓: 21 zestawów, 516 testów, typecheck ✓, lint ✓; pełny zestaw nieuruchamiany.
  - Dopisane do `known-limitations.md`: usunięcie osoby z utraconą odpowiedzią serwera i czekająca zmiana budżetu.
  - Drobne, niepoprawione, do decyzji Kacpra: (a) podejrzenie, iOS: wyjście w trakcie wolnego zapisu może otworzyć pytanie nad otwartym panelem; (b) podejrzenie: błąd zapisu w ciągu 0,4 s po zamknięciu okna przepada, gdy od razu nacisnąć wstecz; (c) napis „Zostań” także przy „Anuluj” na nowej karcie; (d) przewijanie do nowej karty nie respektuje ograniczonego ruchu; (e) stary błąd imienia na nowej pustej karcie; (f) nieudane „Wklej” milczy; (g) przycisk w `Snackbar` bez stanu wciśnięcia.
- Na telefonie testera jest wersja ze Sklepu Play (inny podpis), więc test idzie przez Expo Go, bez odinstalowywania.

## Ryzyka i otwarte pytania
- **Kolejność wydania:** migracja musi być na produkcji przed nową wersją aplikacji. Funkcje są nowe, więc starsze wersje działają bez zmian.
- **Drugi telefon offline:** jeśli połączony znajomy zapisał wydatek bez internetu, a organizator go w tym czasie usunął, ten wydatek nie dojdzie i zostanie u znajomego jako niewysłany. Trafi do `known-limitations.md`.
- **Starsza wersja aplikacji** nadal pozwoli utworzyć osobę bez zainteresowań. Baza tego nie blokuje, bo popsułoby to starsze wersje i dawne podróże.
- **Propozycje zmian planu** od usuniętej osoby zostają i są podpisane ogólnym „znajomy”; organizator może je odrzucić.
- **iOS i data powrotu:** kółko wpisuje pokazaną datę od razu po otwarciu. Bez zmiany będzie to chwila przylotu „tam”, więc istniejąca walidacja poprosi o późniejszą datę.
