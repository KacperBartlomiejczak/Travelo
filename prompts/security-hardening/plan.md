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
- [ ] 3. [frontend] #93 `android.allowBackup: false` + test.
- [ ] 4. [backend] #95 dokładne wersje w 7 `deno.json` + test pilnujący.
### Fala 2 (po merge PR #104)
- [ ] 1. [backend] #94 migracja: kind `friend_lookup`, `find_profile_by_friend_code` z limitem 30/dzień (`FI003`), `AiQuotaKindSchema`, pgTAP, parity.
### Fala 3
- [ ] 2. [frontend] (po 1) Klient: `FI003` → `limit_reached`, komunikat w UI (pl+en), bez retry.
### Zamknięcie
- [ ] 5. [orchestrator] `docs/architecture/backend.md` (funkcja + limit), `known-limitations.md` (usunięcie wpisów o enumeracji, backupie, pinach), `decisions.md` → verifier end-of-plan → cve-auditor (pełny) → tester: dodanie znajomego po kodzie działa; po 30 próbach komunikat limitu; reinstalacja aplikacji wymaga ponownego logowania (efekt `allowBackup: false`).

## Kroki tylko dla Kacpra
- Docker + `pnpm test:db` przed `supabase db push` (migracja kroku 1).
- `supabase db push` po merge; redeploy wszystkich 7 funkcji Edge (nowe piny działają dopiero po wdrożeniu).

## Decyzje Kacpra (2026-12-15)
- **#93:** tylko `android.allowBackup: false` (bez SecureStore).
- **#94:** limit **30 wyszukiwań dziennie** na użytkownika.
- **Q1 zmienione (2026-12-15):** „Dalej” zostaje zablokowane przy niesprawdzonym kodzie (D13), więc tekst limitu mówi, co zrobić: pl „Dzisiejszy limit wyszukiwania kodów znajomych został wykorzystany. Usuń kod, żeby dodać znajomego bez niego, albo spróbuj jutro.” / en „You've reached today's limit for friend code searches. Remove the code to add your friend without it, or try again tomorrow.”
- **#95:** dokładne wersje w `deno.json` (zod 4.6.7, supabase-js 2.119.0).

## Dziennik postępu
(nie rozpoczęto)

## Ryzyka i otwarte pytania
- **Q1 Tekst komunikatu limitu (#94):** propozycja pl „Dzisiejszy limit wyszukiwania kodów znajomych został wykorzystany. Spróbuj jutro.” / en „You've reached today's limit for friend code searches. Try again tomorrow.” — do akceptacji razem z planem.
- **Q2 Czy pudło liczy się do limitu:** rekomendacja **tak** (inaczej zgadywanie nic nie kosztuje) — do akceptacji razem z planem.
- Ryzyko: `allowBackup: false` → testerzy po reinstalacji logują się od nowa (dane są w Supabase, nic nie ginie poza danymi tylko-offline, które nie zdążyły się zsynchronizować).
- Ryzyko: krok 1 zależy od kolejności merge (#104 pierwszy), inaczej konflikt w constraintcie `ai_usage_kind_check`.
