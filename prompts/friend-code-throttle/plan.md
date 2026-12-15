# Zadanie: limit wyszukiwań kodu znajomego (#94)

Branch: `feature/friend-code-throttle` (z `origin/main` @ `de3b61f`)
Issue: #94 (cve-auditor, EXISTS / low; friend-invite R1 „zdecydować przed prawdziwymi użytkownikami”)
Status: **zaakceptowany 2026-12-15** (Kacper: „plan akceptuję” — P1–P3 zgodnie z propozycjami)

## Decyzje
- P1: limit **30 wyszukiwań / dobę (UTC) / użytkownik**, liczone wszystkie (trafione i nie).
- P2: licznik w `ai_usage`, `kind = 'friend_lookup'`.
- P3: copy — pl „Za dużo sprawdzeń kodów na dziś. Spróbuj jutro.”, en „Too many code checks today. Try again tomorrow.”

## Zrozumienie i założenia
- RPC `find_profile_by_friend_code(code)` (`supabase/migrations/20261020130000_friend_invite_code_only.sql:16-28`) jest `security definer`, dostępne dla `authenticated`, zwraca `username` + `interests`, nie ma żadnego limitu. Kodów jest 31⁶ ≈ 887 mln, więc skrypt może wyliczać nicki i zainteresowania innych użytkowników.
- Jedyny istniejący wzorzec limitu to `ai_usage` + `consume_ai_quota(p_user_id, p_limit, p_kind)` (dzienny licznik UTC, atomowy `insert … on conflict … where count < limit`, `null` = limit osiągnięty).
- Aplikacja: `findByFriendCode` (`src/data/supabase-profile-repository.ts:252-260`) zamienia każdy błąd ≠ status 0 na zwykły `Error` → status `failed` → `codeCheckFailed`. Hook `useFriendLookup` pyta tylko o pełny 6-znakowy kod, raz na kod (`retry: false`).
- Założenie (do potwierdzenia w P1/P2): liczymy **każde** wyszukiwanie (trafione i nie), limit dzienny per użytkownik.

## Podejście
1. Baza: nowy `kind = 'friend_lookup'` w `ai_usage` (check + Zod `AiQuotaKindSchema`). RPC przepisane na `plpgsql volatile`: najpierw `public.consume_ai_quota(auth.uid(), <limit>, 'friend_lookup')`, przy `null` → `raise … using errcode = 'PT429'` (PostgREST zamienia `PTxyz` na status HTTP 429). Sygnatura, zwracane kolumny, granty i warunki (zalogowany, nie anonimowy) bez zmian.
2. Data layer: status 429 → nowy `FriendLookupLimitError` (obok `ServerUnreachableError`).
3. UI: nowy status `limited` w `src/features/trip-create/friend-code.ts` → klucz `newTrip.friends.codeLimitReached` (pl + en) w `FriendCard`.
4. Dokumenty + zamknięcie issue.

## Struktury danych (Zod)
- `src/schemas/ai-usage.ts`: `AiQuotaKindSchema` += `'friend_lookup'` (parytet z check constraint w migracji).
- Brak nowych encji; wejście/wyjście RPC bez zmian (`FriendCodeInputSchema`, `FoundFriendSchema`).

## Testy (najpierw, każdy widziany jako czerwony)
- SQL `supabase/tests/friend_invite.sql`: N wyszukiwań OK, N+1 → błąd `PT429`; licznik rośnie też dla nieznanego kodu; inny użytkownik ma osobny licznik; dotychczasowe przypadki (anon, null, `%`, wielkość liter) nadal przechodzą.
- Parytet: `src/schemas/__tests__/friend-invite-db-parity.test.ts` (czyta nową migrację), test parytetu `ai_usage` kind ↔ Zod (jeśli istnieje — inaczej dopisać asercję).
- `src/data/__tests__/supabase-profile-repository.test.ts`: odpowiedź 429 → `FriendLookupLimitError`; inne błędy bez zmian.
- `src/features/trip-create/__tests__/friend-code.test.ts`: `FriendLookupLimitError` → status `limited`.
- `src/__tests__/app/trips/new/friends.test.tsx` (lub test `FriendCard`): komunikat `codeLimitReached` widoczny.

## Pliki
- nowa migracja `supabase/migrations/20261215120000_friend_lookup_quota.sql` (nie edytujemy zastosowanych migracji)
- `src/schemas/ai-usage.ts`, `src/data/database.types.ts` (regeneracja niepotrzebna — sygnatura RPC bez zmian, `ai_usage.kind` to `text`), `supabase/tests/friend_invite.sql`, `src/schemas/__tests__/friend-invite-db-parity.test.ts`
- `src/data/supabase-profile-repository.ts` (+ miejsce klas błędów obok `ServerUnreachableError`), jego test
- `src/features/trip-create/friend-code.ts`, `src/features/trip-create/FriendCard.tsx`, `src/i18n/locales/{pl,en}.json`, testy
- docs: `docs/architecture/backend.md`, `docs/architecture/known-limitations.md`, `docs/architecture/flows/features/friend-invite.md`, `context/app-context.md:65`

## Skille
- `supabase`, `supabase-postgres-best-practices` (krok 1), `test-driven-development` (wszystkie kroki), `better-writing` (copy komunikatu, krok 3)

## Kroki
Fala A (równolegle, bez wspólnych plików):
- [x] 1. [backend] Migracja `friend_lookup` + RPC z limitem + Zod kind + SQL test + parytet + regeneracja typów — kryterium: N+1-te wywołanie w dobie → 429/`PT429`, reszta zachowania bez zmian. Verifier.
- [x] 2. [backend] `FriendLookupLimitError` dla 429 w `findByFriendCode` — kryterium: test repozytorium. Verifier.
Fala B:
- [x] 3. [frontend] Status `limited` + komunikat pl/en w `FriendCard` — kryterium: testy statusu i ekranu. Verifier + ui-critic.
Na koniec:
- [x] 4. Docs (backend, known-limitations, friend-invite flow, app-context) + verifier całego brancha (CodeRabbit). PR „Closes #94”.
- [ ] 5. Kacper: `supabase db push` na zdalny projekt (migracja), potem cve-auditor → tester na telefonie (scenariusz: wpisz poprawny kod, nieznany kod, przekrocz limit na koncie testowym).

## Dziennik postępu
- 2026-12-15 plan utworzony, czeka na akceptację.
- 2026-12-15 plan zaakceptowany; fala A (kroki 1 ∥ 2) przekazana agentom backend.
- 2026-12-15 krok 2 ✓ verifier PASS — `FriendLookupLimitError` (`src/data/errors.ts`) dla HTTP 429 w `findByFriendCode`; `failure()` bez zmian.
- 2026-12-15 krok 1 ✓ verifier PASS — migracja `20261215120000_friend_lookup_quota.sql` (30/dobę, `PT429`), Zod kind, test SQL i parytet. Lokalnie testy SQL przez `docker exec … psql` (brak `psql` na hoście). Niezweryfikowane na żywo: `PT429` → HTTP 429 — sprawdzi tester.

## Ryzyka i otwarte pytania
- **P1 (pytanie do Kacpra): ile wyszukiwań na dobę?** Propozycja: **30 / dobę / użytkownik**, liczone wszystkie wyszukiwania. Przy 30/dobę wyliczenie nawet 1% kodów zajęłoby ~800 lat na konto; organizator dodaje zwykle kilku znajomych.
- **P2: tabela.** Rekomendacja: reużyć `ai_usage` z nowym `kind` (zero nowych tabel/RPC, gotowy wzorzec), mimo że nazwa mówi „AI”. Alternatywa: osobna `friend_lookup_usage` — czyściej nazewniczo, ale ~2× więcej SQL.
- **P3: copy komunikatu** (propozycja): pl „Za dużo sprawdzeń kodów na dziś. Spróbuj jutro.”, en „Too many code checks today. Try again tomorrow.”
- R1: `pnpm test:db` wymaga lokalnego Supabase (Docker) — w poprzednim planie nie był uruchomiony; krok 1 musi go uruchomić albo zgłosić blokadę.
- R2: wielu kont nie zatrzymamy limitem per użytkownik — akceptowalne przy kosztach zakładania kont (poziom ryzyka low).
- R3: funkcja zmienia się ze `stable` na `volatile` — sprawdzić, że PostgREST woła ją przez POST (supabase-js `rpc` domyślnie POST, OK).
- 2026-12-15 krok 3 ✓ verifier PASS + ui-critic PASS — status `limited`, `newTrip.friends.codeLimitReached` (pl/en) — `df22054`.
- 2026-12-15 krok 4 — docs: `backend.md`, `shared.md`, `known-limitations.md`, `flows/features/friend-invite.md`, `context/app-context.md`. Dalej: verifier całego brancha (CodeRabbit) → PR.
- 2026-12-15 verifier końca planu PASS (CodeRabbit: 0 uwag; 6063 testy, 11/11 plików SQL). Do decyzji Kacpra: zdublowana asercja kind↔Zod w `friend-invite-db-parity.test.ts` (już jest w `ai-usage-db-parity.test.ts`). Dodany komunikat `limited` w `friend-invite.md`.
