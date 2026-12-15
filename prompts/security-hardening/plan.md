# Zadanie: security-hardening — #93, #94, #95 przed zamkniętymi testami
Status: zaakceptowany 2026-12-15 (Q1, Q2 wg rekomendacji) — w realizacji
Gałąź: `feature/security-hardening` (ze świeżego `origin/main`)
Issues: #93, #94, #95 (znaleziska cve-auditora z 2026-12-14, potwierdzone ponownie 2026-12-15)

## Zrozumienie i założenia
- **#94** `public.find_profile_by_friend_code(code)` (`supabase/migrations/20261020130000_friend_invite_code_only.sql`) to `language sql stable security definer`, wykonywalna przez `authenticated`, bez limitu. Kod ma 6 znaków z alfabetu 31 znaków; skrypt może zgadywać i przy trafieniu dostaje nick i zainteresowania obcej osoby. Klient: `src/data/supabase-profile-repository.ts` (+ test), schemat w `src/schemas/profile.ts`, hook `useFriendLookup`, pgTAP `supabase/tests/friend_invite.sql`.
- Licznik dzienny już istnieje: tabela `ai_usage` + `consume_ai_quota(p_user_id, p_limit, p_kind)` (tylko `service_role`, RLS bez polityk). Funkcja `security definer` (właściciel `postgres`) może go wywołać.
- **Zależność od PR #104:** #104 dodaje kind `place_details` i `AiQuotaKindSchema` (`src/schemas/ai-usage.ts`). Krok 1 rozszerza ten sam constraint, więc **rusza dopiero po merge #104** (gałąź z `origin/main`, nie z gałęzi #104). Kroki 2 i 3 są niezależne.
- **#93** `app.json` nie ma `android.allowBackup`, więc Android domyślnie robi kopię zapasową (sesja i `travelo.db` w SQLite jawnym tekstem).
- **#95** 7 funkcji Edge ma w `deno.json` `npm:zod@^4.6.6` i `npm:@supabase/supabase-js@^2.117.2`. `extract-ticket/deno.lock` przypina zod 4.6.7 i supabase-js 2.119.0.

## Podejście
- #94: nowa migracja tworzy funkcję od nowa jako `plpgsql volatile security definer`: najpierw (dla prawdziwego, nieanonimowego konta) `consume_ai_quota(auth.uid(), 30, 'friend_lookup')`; `null` → `raise exception using errcode = 'FI003'`; potem ten sam select co dziś. **Każde wywołanie się liczy** (trafienie i pudło), inaczej zgadywanie nic by nie kosztowało. Kind `friend_lookup` dochodzi do constraintu `ai_usage_kind_check` i do `AiQuotaKindSchema`.
- Klient: repozytorium mapuje `FI003` na błąd `limit_reached` (wg istniejącego mapowania `FI001`/`FI002`), UI pola kodu znajomego pokazuje komunikat (pl+en), bez ponawiania.
- #93: `android.allowBackup: false` w `app.json` + asercja w `src/__tests__/app-config.test.ts`.
- #95: dokładne wersje `npm:zod@4.6.7` i `npm:@supabase/supabase-js@2.119.0` we wszystkich `supabase/functions/*/deno.json` + test Jest, który pilnuje, że żaden import w `deno.json` nie zaczyna wersji od `^` ani `~`.
- Odrzucone: sesja w SecureStore (decyzja Kacpra — za duże ryzyko tuż przed testami); osobna tabela na licznik (dubluje `ai_usage`); `deno.lock` per funkcja (wymaga lokalnego Deno).

## Struktury danych (Zod)
- `AiQuotaKindSchema` (`src/schemas/ai-usage.ts`) += `'friend_lookup'`.
- Błąd wyszukiwania znajomego: istniejący schemat/typ błędu w `src/schemas/profile.ts` (lub tam, gdzie dziś są `FI001`/`FI002`) += `limit_reached` — wykonawca dopasowuje do istniejącego wzorca.

## Testy (najpierw, czerwone z właściwego powodu)
- K1 (pgTAP `supabase/tests/friend_invite.sql`): 30 wywołań przechodzi, 31. rzuca `FI003`; pudło też zużywa limit; licznik `friend_lookup` nie rusza innych kindów; anon nadal odrzucony; sesja anonimowa nie zużywa limitu i nic nie dostaje. Parity: constraint = `AiQuotaKindSchema.options`; parity funkcji w `friend-invite-db-parity.test.ts`, jeśli sprawdza sygnaturę.
- K2 (Jest, klient): repozytorium mapuje `FI003` → `limit_reached`; hook bez retry; komponent pola kodu pokazuje komunikat limitu (pl/en), parity i18n.
- K3: `app-config.test.ts` — `android.allowBackup === false`.
- K4: test Jest dla wszystkich `supabase/functions/*/deno.json`: brak `^`/`~` w specyfikatorach `npm:`; zod i supabase-js w tych samych wersjach wszędzie.
- Zawsze: `pnpm typecheck`, `pnpm lint`, `pnpm test --maxWorkers=2`; `pnpm test:db` dla K1 (**wymaga Dockera — bez niego krok nie jest zweryfikowany**).

## Pliki
- K1: nowa migracja `supabase/migrations/<nowy>_friend_lookup_quota.sql`, `src/schemas/ai-usage.ts`, testy parity, `supabase/tests/friend_invite.sql`, `src/data/database.types.ts` (jeśli się zmieni).
- K2: `src/data/supabase-profile-repository.ts`, `src/schemas/profile.ts` (jeśli tam jest typ błędu), `src/hooks/useFriendLookup.ts`, komponent pola kodu znajomego, `src/i18n/locales/{pl,en}.json`, testy.
- K3: `app.json`, `src/__tests__/app-config.test.ts`.
- K4: `supabase/functions/*/deno.json` (7 plików), nowy test w `src/__tests__/` (np. `edge-deps-pinned.test.ts`).

## Skille
- `test-driven-development` — wszystkie kroki.
- `supabase-postgres-best-practices` — krok 1 (funkcja security definer, licznik).
- `ui-design-critic` — krok 2 (stan limitu).

## Kroki
### Fala 1 (równolegle — brak wspólnych plików)
- [x] 3. [frontend] #93 `android.allowBackup: false` + test.
- [x] 4. [backend] #95 dokładne wersje w 7 `deno.json` + test pilnujący.
### Fala 2 (po merge PR #104)
- [x] 1. [backend] #94 migracja: kind `friend_lookup`, `find_profile_by_friend_code` z limitem 30/dzień (`FI003`), `AiQuotaKindSchema`, pgTAP, parity.
### Fala 3
- [x] 2. [frontend] (po 1) Klient: `FI003` → `limit_reached`, komunikat w UI (pl+en), bez retry.
### Fala 4 (Q3/Q4 — wyrocznia kodów w `create_trip`)
- [x] 6. [backend] Nowa migracja: każdy kod znajomego nowo łączony przez `create_trip` / `private.link_trip_member` zużywa 1 z puli `friend_lookup` (30/dzień); po limicie `FI003` (podróż się nie zapisuje); nieznany kod → znajomy bez konta, bez błędu (koniec `FI002` z tej ścieżki); `FI001` bez zmian; ponowny zapis tej samej podróży nie zużywa limitu; typ zwrotny `create_trip` bez zmian. Testy SQL najpierw.
- [x] 7. [frontend] (po 6) Obsługa `FI003` przy zapisie podróży (komunikat pl+en, zachowanie przy synchronizacji offline) + sprzątnięcie martwego mapowania `FI002`, jeśli już nie występuje.
### Fala 5 (po cve-auditorze, Q7)
- [x] 8. [backend] `private.link_trip_member`: ta sama blokada sesji anonimowej co w `find_profile_by_friend_code` — anonimowa sesja nie łączy kodu i nie zużywa limitu (znajomy zapisany bez konta, bez błędu) + test SQL + parity.
### Fala 6 (po CodeRabbit, Q8)
- [x] 9. [backend] `create_trip`: przed jakimkolwiek łączeniem odrzuca własny kod (`FI001`) i zdublowany tekst kodu wśród nowych członków (`23505`), żeby żaden błąd cofający limit nie zależał od istnienia kandydata + test SQL `[kandydat, kandydat, własny]` (identyczny wynik dla istniejącego i nieistniejącego kodu).
### Zamknięcie
- [ ] 5. [orchestrator] `docs/architecture/backend.md` (funkcja + limit), `known-limitations.md` (usunięcie wpisów o enumeracji, backupie, pinach), `decisions.md` → verifier end-of-plan → cve-auditor (pełny) → tester: dodanie znajomego po kodzie działa; po 30 próbach komunikat limitu; reinstalacja aplikacji wymaga ponownego logowania (efekt `allowBackup: false`).

## Kroki tylko dla Kacpra
- Docker + `pnpm test:db` przed `supabase db push` (migracja kroku 1).
- `supabase db push` po merge; redeploy wszystkich 7 funkcji Edge (nowe piny działają dopiero po wdrożeniu).

## Decyzje Kacpra (2026-12-15)
- **#93:** tylko `android.allowBackup: false` (bez SecureStore).
- **#94:** limit **30 wyszukiwań dziennie** na użytkownika.
- **Q1 zmienione (2026-12-15):** „Dalej” zostaje zablokowane przy niesprawdzonym kodzie (D13), więc tekst limitu mówi, co zrobić: pl „Dzisiejszy limit wyszukiwania kodów znajomych został wykorzystany. Usuń kod, żeby dodać znajomego bez niego, albo spróbuj jutro.” / en „You've reached today's limit for friend code searches. Remove the code to add your friend without it, or try again tomorrow.”
- **Q3 (2026-12-15, po cve-auditorze):** `create_trip` → `private.link_trip_member` było nielimitowaną wyrocznią kodów (FI002 vs sukces). Decyzja: każdy kod znajomego zapisywany w podróży zużywa 1 z tej samej puli 30/dzień (`friend_lookup`); po limicie `FI003` i podróż się nie zapisuje. Krok 6 (backend: migracja + testy SQL), krok 7 (frontend: obsługa `FI003` przy zapisie).
- **Q4 (2026-12-15):** w Postgresie błąd w `create_trip` cofa też zużycie limitu, więc nieznany kod nie może rzucać FI002. Decyzja: „cicho nie łączyć” — każdy kod zużywa 1 jednostkę; nieznany kod → znajomy zapisany bez konta, bez błędu; FI001 zostaje; ponowny zapis tej samej podróży nie zużywa limitu; typ zwrotny `create_trip` bez zmian.
- **#95:** dokładne wersje w `deno.json` (zod 4.6.7, supabase-js 2.119.0).
- **Q5 (2026-12-15):** znajomy dodany po kodzie kosztuje 2 jednostki (sprawdzenie w formularzu + zapis) — zostaje tak (~15 znajomych po kodzie dziennie).
- **Q6 (2026-12-15, poprawione):** tworzenie podróży jest tylko online (offline: budżet i wydatki), więc nie ma synchronizacji podróży. `FI003` przy zapisie w kreatorze → komunikat limitu (tekst Q1, `newTrip.friends.codeLimit`), szkic zostaje; usunąć martwą obsługę `FI002` (`UnknownFriendCodeError`). Offline tworzenie podróży — poza zakresem.
- **Q7 (2026-12-15, cve-auditor):** limit jest na konto, więc wiele kont go mnoży → Kacper sam sprawdza w panelu Supabase potwierdzanie e-maila / captchę (bez zmian w kodzie). `link_trip_member` dostaje blokadę sesji anonimowej (krok 8). Sprawdzone przez Kacpra 2026-12-15 (zrzut panelu): „Confirm email” włączone, „Allow anonymous sign-ins” wyłączone; captcha pominięta na zamknięte testy.
- **Q8 (2026-12-15, CodeRabbit / verifier końca planu):** wyrocznia przez rollback — `[kandydat, kandydat, własny kod]` daje `23505` gdy kandydat istnieje, `FI001` gdy nie, a błąd zwraca zużyty limit. Decyzja: krok 9 — sprawdzenia bez wyszukiwania innych kont (własny kod, duplikat kodu) przed łączeniem.

## Dziennik postępu
- Kroki 3, 4, 1, 2 i część 5 (docs) zacommitowane przez poprzednią sesję: `c3738a8` (#93), `1789f3b` (#95), `669da67` (#94 DB), `53d7808` (#94 UI), `f1c2fbd` (docs). Wyniki verifiera nie zostały zapisane — zweryfikuje je verifier końca planu.
- 2026-12-15 plan przejęty przez sesję z worktree `.claude/worktrees/security-hardening` (lokalna gałąź `sh-takeover` → `origin/feature/security-hardening`), decyzja Kacpra; PR #105 (dublujący #94) zamknięty. Niezacommitowane zmiany `backend.md`, `shared.md` i tego planu przeniesione z głównego checkoutu. Dopisane kroki 6 i 7 (Q3/Q4).
- 2026-12-15 verifier wcześniejszych commitów: `c3738a8` ✓, `1789f3b` ✓ (funkcji z `deno.json` jest 6, nie 7 — wszystkie przypięte), `53d7808` ✓, `f1c2fbd` ✓ (do poprawy po kroku 6: zdanie, że `link_trip_member` nie ma limitu); `669da67` ✗ tylko dlatego, że testy SQL nie były uruchomione (Docker) — przeglądem kodu bez błędów; testy SQL uruchamia krok 6 i verifier końca planu.

- 2026-12-15 krok 6 ✓ verifier PASS — migracja `20261215130000_create_trip_code_quota.sql`; 11/11 plików SQL (w tym blok kroku 1 — teraz zweryfikowany), 6075 testów Jest. Bez obejścia przez API (`private` nie jest wystawione). Drobne: zdublowane id członka w jednym payloadzie liczy się 2× (klient tego nie wysyła); kod nieznany przy zapisie nie połączy się później (Q4).
- 2026-12-15 krok 7 ✓ verifier PASS + ui-critic PASS — `FI003` z `create_trip` → `FriendCodeLimitError` → `newTrip.friends.codeLimit` w podsumowaniu; usunięte `UnknownFriendCodeError`/`FI002`; fake repo jak serwer (Q4). Uwagi ui-critic na później: brak skrótu do kroku znajomych przy błędzie; długi tekst na 320dp przy dużej czcionce.
- 2026-12-15 krok 5 (docs) — `backend.md`, `shared.md`, `trip-create.md`, `friend-invite.md`, `known-limitations.md`, `decisions.md` zaktualizowane o kroki 6–7. Dalej: verifier końca planu (CodeRabbit) → cve-auditor → PR.
- 2026-12-15 cve-auditor (pełny, przed testem na urządzeniu): zmiany brancha czyste; UNKNOWN → Q7 (panel sprawdzony, krok 8). Do zrobienia później (bez decyzji teraz): `deno.lock` dla 5 pozostałych funkcji Edge; `pnpm audit` — tylko narzędzia buildu (node-forge, cross-spawn) i css-what bez ścieżki w aplikacji.
- 2026-12-15 krok 8 ✓ verifier PASS (z testem mutacyjnym: bez blokady test SQL pada) — migracja `20261215140000_link_trip_member_anon_guard.sql`; 11/11 plików SQL, 6076 testów Jest.
- 2026-12-15 verifier końca planu ✗ — CodeRabbit (potwierdzone): wyrocznia przez rollback (Q8) → krok 9. Reszta zielona.
- 2026-12-15 krok 9 zaimplementowany (agent backend: 11/11 SQL, 6077 testów Jest, typecheck/lint ✓), **bez PASS verifiera — wstrzymane na prośbę Kacpra**.
- 2026-12-15 (wznowienie) krok 9 ✓ verifier PASS — `20261215150000_create_trip_precheck_codes.sql`; 11/11 SQL, 6077 testów; szukanie wyroczni kodów: brak. Drobne, sprzed planu: `create_trip` zdradza istnienie UUID członka z cudzej podróży (42501 vs sukces) — wpisane do `known-limitations.md`.

## Stan na przerwę (2026-12-15)
- Worktree: `C:\Users\Baxton\Developer\Travelo\.claude\worktrees\security-hardening`, lokalna gałąź `sh-takeover` → push przez `git push origin HEAD:feature/security-hardening` (główny checkout trzyma `feature/security-hardening`). Ostatni wypchnięty commit kroku: `0dbb069` (krok 8).
- **Niezacommitowane w worktree (krok 9, czeka na verifiera):** `supabase/migrations/20261215150000_create_trip_precheck_codes.sql`, `supabase/tests/friend_invite.sql`, `src/schemas/__tests__/friend-invite-db-parity.test.ts`, `docs/architecture/backend.md` (zdanie o sprawdzeniach przed łączeniem). Nie pushować przed PASS.
- Wznowienie: (1) verifier kroku 9 z szukaniem innych wyroczni (lokalna baza: `pnpm supabase db reset` z tego worktree; brak `psql` na hoście → `docker exec -i supabase_db_Travelo psql -v ON_ERROR_STOP=1 -U postgres < plik`; `trip_covers.sql` ma względne `\ir`), (2) commit + push, (3) verifier końca planu z CodeRabbit, (4) PR „Closes #93, #94, #95” z uwagami ui-critic na później, (5) po merge: `supabase db push` (CLI podlinkowany; pójdą `20261214120000` z #104 + `20261215120000`, `…130000`, `…140000`, `…150000`) i redeploy 6 funkcji Edge, (6) cve-auditor → tester na urządzeniu.
- Logowanie OAuth na telefonach (poza planem): iPhone używa Expo Go (`exp://192.168.5.179…` — Supabase odrzuca IP z LAN). Otwarte pytania do Kacpra: co jest otwarte na telefonie z Androidem (Expo Go / stara `com.baxton.traveling` / nowy APK `com.baxton.travelo`) i czy jest konto Apple Developer na dev build iOS. Nowy APK: build EAS `9671a57c-b13c-4506-9be6-19740b068aac`.
- Do posprzątania: zamknięty PR #105 i zdalna gałąź `feature/friend-code-throttle` (zastąpione tym planem) + worktree `bridge-cse_01DnzPwxAbTsFGh7V1tHeQc1`.

## Ryzyka i otwarte pytania
- **Q1 Tekst komunikatu limitu (#94):** propozycja pl „Dzisiejszy limit wyszukiwania kodów znajomych został wykorzystany. Spróbuj jutro.” / en „You've reached today's limit for friend code searches. Try again tomorrow.” — do akceptacji razem z planem.
- **Q2 Czy pudło liczy się do limitu:** rekomendacja **tak** (inaczej zgadywanie nic nie kosztuje) — do akceptacji razem z planem.
- Ryzyko: `allowBackup: false` → testerzy po reinstalacji logują się od nowa (dane są w Supabase, nic nie ginie poza danymi tylko-offline, które nie zdążyły się zsynchronizować).
- Ryzyko: krok 1 zależy od kolejności merge (#104 pierwszy), inaczej konflikt w constraintcie `ai_usage_kind_check`.
