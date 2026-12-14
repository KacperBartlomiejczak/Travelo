# Zadanie: play-release-blockers — blokery kodowe przed zamkniętymi testami Google Play
Status: zrealizowany w kodzie 2026-12-15 — czeka na PR, wdrożenie (kroki Kacpra) i test na urządzeniu
Gałąź: `feature/play-release-blockers` (z świeżego `origin/main`)
Issues: #91, #92, #90, #88, #89, #74/#86 przez osobny plan

Źródło: przegląd całego codebase z 2026-12-14 (code-review standards + spec, cve-auditor, debugger, dashboard RevenueCat).

## Zrozumienie i założenia
- **#91** `supabase/functions/place-details/handler.ts` po walidacji (l.43–53) od razu woła Google Places i nie ma żadnego limitu na użytkownika. Wzorzec już istnieje: RPC `consume_ai_quota(p_user_id, p_limit, p_kind)` / `refund_ai_quota(p_user_id, p_kind)` (migracja `20261113120000_trip_plans.sql`), ostatnio rozszerzany constraint `kind` w `20261209120000_trip_plan_drafts.sql` (`places, trip_plan, ticket, ticket_rejected, day_replan`). Kod błędu `limit_reached` już jest w `TripPlanErrorSchema` (`src/schemas/trip-plan.ts:134`). Handlery testujemy w Jest z fałszywymi portami.
- **#92** `supabase/config.toml:164`: `additional_redirect_urls = ["https://127.0.0.1:3000", "traveling://**", "exp://**"]`. Dev client używa `traveling://`; `exp://` potrzebne tylko w Expo Go. `config.toml` dotyczy lokalnego stacku — produkcję ustawia dashboard.
- **#90** `delete-account` ma wzorzec ports/handler. RevenueCat jako best effort **po** `deleteUser`, błąd ignorowany. `docs/legal/` (Jekyll) ma `privacy-policy.{pl,en}.md` i `terms.{pl,en}.md` — nowa strona w tym samym stylu.
- **#88** `eas.json` ma `cli.appVersionSource: "remote"`, brak profili `preview` i `production`.
- **#74 / #86** pokrywa istniejący plan `prompts/fix-macos-datepicker-and-budget-undefined/plan.md` (kroki 1b–2a, gałąź `fix/budget-undefined`). Tu tylko odwołanie, bez duplikatu. Verifier tamtego planu potwierdza, że oba issues są zamknięte.
- **#89** `android.package = "com.baxton.traveling"` (`app.json:14`) musi być ostateczny przed pierwszym uploadem AAB — blokuje profil `production` w kroku 5.

## Podejście
- Kwota place-details w tym samym RPC co inne funkcje; nowy kind `place_details` w nowej migracji (podmiana constraintu). Port `consumeQuota` / `refundQuota` jak w `replan-day/ports.ts`. Refund, gdy wszystkie lookupy padną (502).
- Klient: `fetchPlaceDetails` (`src/data/trip-plan.ts`) mapuje 429 na `limit_reached`; hook bez retry przy 429; `TripPlanSide` pokazuje stan limitu (i18n pl+en, istniejący klucz limitu jeśli jest).
- RevenueCat: port `deleteSubscriber(userId)` → `DELETE https://api.revenuecat.com/v1/subscribers/{id}` z `REVENUECAT_SECRET_KEY`; 404 = sukces; try/catch w handlerze.
- Odrzucone: osobna tabela na limit place-details (dubluje `ai_usage`); cache szczegółów po stronie serwera (ToS Google pozwala trzymać tylko `placeId`).

## Struktury danych (Zod)
```ts
// src/schemas/ai-usage.ts (new)
export const AiQuotaKindSchema = z.enum(['places', 'trip_plan', 'ticket', 'ticket_rejected', 'day_replan', 'place_details']);
export type AiQuotaKind = z.infer<typeof AiQuotaKindSchema>;
```
`TripPlanErrorSchema` bez zmian. `DeleteAccountResult` bez zmian.

## Testy (najpierw, czerwone z właściwego powodu)
- K1: parity — kindy w constraintcie migracji = `AiQuotaKindSchema.options`; `supabase/tests/ai_usage.sql`: `'place_details'` liczy się osobno, `'bogus'` dalej rzuca.
- K2 (place-details): limit wyczerpany → 429 `limit_reached` i **brak** wywołania `placeDetails`; błąd RPC → 500 bez Google; wszystkie lookupy padły → 502 + `refundQuota` raz; częściowy sukces → 200 bez refundu; 401/400 nie zużywają kwoty; `ports.test.ts`: argumenty `rpc('consume_ai_quota', …)`.
- K3 (frontend): 429 → błąd `limit_reached`; `TripPlanSide` renderuje komunikat limitu pl/en; parity kluczy i18n.
- K4 (delete-account): `deleteSubscriber` po `deleteUser`; jego błąd → nadal 200 `{deleted:true}`; nie wołany przy `username_mismatch`, `storage_failed`, błędzie `deleteUser`; przy `gone` wołany (P6); `ports.test.ts`: URL, `DELETE`, `Authorization: Bearer`, `encodeURIComponent(id)`, 404 = sukces; sekret nie trafia do logów.
- K5 (konfiguracja, `no tests — setup only`): `pnpm dlx eas-cli config --profile production --platform android` przechodzi; grep `exp://` zgodnie z P2; linki strony usuwania konta działają.
- Zawsze: `pnpm typecheck`, `pnpm lint`, `pnpm test -- --maxWorkers=2`, `pnpm test:db` (K1).

## Pliki
- K1: `supabase/migrations/<nowy>_place_details_quota.sql`, `src/schemas/ai-usage.ts` (+ test parity), `supabase/tests/ai_usage.sql`, `src/data/database.types.ts` (regeneracja).
- K2: `supabase/functions/place-details/{handler.ts,ports.ts,index.ts}` + `__tests__/*`.
- K3: `src/data/trip-plan.ts`, hook szczegółów miejsc, `src/features/plan/TripPlanSide.tsx`, i18n pl/en, testy.
- K4: `supabase/functions/delete-account/{handler.ts,ports.ts,index.ts}` + `__tests__/*`.
- K5: `docs/legal/delete-account.{pl,en}.md`, `docs/legal/README.md`, `supabase/config.toml`, `eas.json`, `docs/development/commands.md` (sekcja release).

## Skille
- `test-driven-development` — kroki 1–4.
- `ui-design-critic` — krok 3 (stan limitu).
- `code-review` — zamknięcie (verifier).

## Kroki
### Fala 1 (równolegle — brak wspólnych plików)
- [x] 1. [backend] `AiQuotaKindSchema` + nowa migracja `place_details` + regeneracja typów + parity — TDD — kryterium: zastosowane migracje nietknięte, parity zielone.
- [x] 4. [backend] RevenueCat `deleteSubscriber` best effort w `delete-account` — TDD — kryterium: błąd RevenueCat nigdy nie zmienia wyniku usunięcia.
- [x] 5. [frontend] Strona `docs/legal/delete-account.{pl,en}.md` (kroki w aplikacji, kontakt z P3, co usuwamy), `exp://**` wg P2, profile `preview` (APK, internal) i `production` (`app-bundle`, `autoIncrement`, `environment: production`) w `eas.json` — **profil production czeka na P4 (#89)**.
### Fala 2
- [x] 7. [frontend] (#89) Zmiana tożsamości aplikacji: `app.json` `name`/`slug`/`scheme` → `travelo`, `android.package` (i iOS `bundleIdentifier`, jeśli jest) → `com.baxton.travelo`; wszystkie użycia `traveling://` w `src/` (redirect OAuth/magic link, deep linki) i w testach; `supabase/config.toml` redirect `travelo://**`. Najpierw test: istniejące testy redirectu/deep linków aktualizowane na `travelo://` muszą paść przed zmianą. Kryterium: grep `traveling` w `src/`, `app.json`, `config.toml` = 0 (poza historią w `docs/`). **Wspólny plik `config.toml` z krokiem 5 → krok 5 robi tylko usunięcie `exp://**`, krok 7 rusza się po 5 (fala 2).** Uwaga: slug EAS zmienia projekt w EAS — wykonawca sprawdza `extra.eas.projectId` i nie zmienia go bez pytania.
- [x] 2. [backend] (po 1) Kwota w `place-details` (consume przed Google, refund gdy wszystko padło) — TDD.
### Fala 3
- [x] 3. [frontend] (po 2) Obsługa 429 `limit_reached` w kliencie + i18n pl/en — TDD, ui-critic.
### Zamknięcie
- [ ] 6. [orchestrator] `docs/architecture/backend.md` (kind `place_details`, RevenueCat w delete-account) → verifier end-of-plan → **cve-auditor** (pełny audyt) → build `preview` z R8 (#72) → **tester**: (a) release build startuje bez crasha; (b) logowanie Google i magic link przez `travelo://`; (c) szczegóły miejsc się ładują, po przekroczeniu limitu widać komunikat pl/en; (d) usunięcie konta → subskrybent znika w RevenueCat, ponowne logowanie tworzy czysty profil; (e) strona usuwania konta działa na GitHub Pages.
- #74/#86: kontynuacja `prompts/fix-macos-datepicker-and-budget-undefined/plan.md` w osobnej podsesji, równolegle.

## Kroki tylko dla Kacpra
- **Play Console:** decyzja #89 przed uploadem; aplikacja; pierwszy AAB; subskrypcje `monthly`/`yearly`; ścieżka zamkniętych testów + testerzy licencyjni; Data safety (URL usuwania konta z kroku 5, polityka prywatności).
- **Google Cloud:** ekran zgody OAuth (testerzy albo publikacja); klient OAuth Android z SHA-1 klucza **Play App Signing**; limit dzienny na kluczu Places; płatny tier Gemini; konto serwisowe dla RevenueCat + Pub/Sub RTDN.
- **RevenueCat:** aplikacja Play Store, import produktów do `travelo_pro` / `default`, klucz `goog_` (#87), sekretny klucz v1.
- **Supabase dashboard:** allow-list przekierowań tylko `travelo://**` (po kroku 7); własny SMTP; `REVENUECAT_SECRET_KEY` dla `delete-account`; `supabase db push`; deploy `place-details` i `delete-account`.
- **EAS:** `eas env:create` (preview + production): `EXPO_PUBLIC_SUPABASE_URL`, klucz publishable Supabase, `EXPO_PUBLIC_REVENUECAT_API_KEY=goog_…`; pierwszy `eas build --profile production`.

## Decyzje Kacpra (2026-12-14)
- **P1:** limit place-details = **20 wywołań dziennie** na użytkownika; **P1b** do potwierdzenia przy akceptacji (rekomendacja A: wywołanie = 1).
- **P2:** `exp://**` usunąć **wszędzie** (Expo Go nieużywane).
- **P3:** kontakt na stronie usuwania konta = **adres z polityki prywatności**.
- **P4 (#89):** pakiet **`com.baxton.travelo`**, nazwa i scheme `travelo` → dochodzi krok 7.
- P5, P6: rekomendacje z sekcji pytań, zatwierdzane razem z planem.
- **P1 zmienione (2026-12-15):** limit place-details podniesiony do **100 wywołań dziennie**. Powód: cache szczegółów jest tylko w pamięci, więc każde zimne uruchomienie z planem zużywa wywołanie.
- **P9 (cve-auditor, 2026-12-15):** zwrot limitu place-details **tylko przy awarii Google** (5xx / timeout / błąd sieci), nigdy przy 4xx czy nieznanym `placeId` — zamyka nadużycie „zmyślone id → zwrot → nieskończone wywołania”. Dotyczy gałęzi „wszystkie lookupy padły”; nieoczekiwany wyjątek i błędny response nadal zwracają jednostkę.
- **P8 (krok 3):** po limicie zamiast planu jest komunikat (bez szczegółów plan nie ma nazw miejsc, więc nie da się go wyrenderować). Tekst: pl „Dzisiejszy limit wczytywania miejsc został wykorzystany. Plan jest zapisany, wróć jutro.” / en „Place details are paused for today. Your plan is saved. Try again tomorrow.”, ogłaszany czytnikowi ekranu.
- **P7 zmienione (2026-12-15):** slug EAS **zostaje `traveling`** — expo.dev pozwala zmienić tylko Display name (ustawione „Travelo”), slug istniejącego projektu jest niezmienny. Pakiet i scheme: `travelo`.
- ~~**P7 (krok 7):** slug EAS ma być **`travelo`**. Projekt na expo.dev jest zarejestrowany jako `traveling`, więc najpierw Kacper zmienia slug projektu na expo.dev, potem `app.json` `slug: "travelo"` + asercja w `src/__tests__/app-config.test.ts`; `eas config` musi przejść.~~

## Dziennik postępu
- 2026-12-14 krok 5 ✓ verifier PASS — `03e22cd` (strona usuwania konta, profile EAS, bez `exp://**`).
- 2026-12-14 krok 4 ✓ verifier PASS — `f95f3d3` (RevenueCat DELETE best effort, timeout 5 s).
- 2026-12-14 krok 1 ✓ verifier PASS — `37b9e5d` (kind `place_details`). **pgTAP (`pnpm test:db`) nieuruchomiony — Docker wyłączony; do zrobienia przed `db push`.**
- 2026-12-14 krok 2 ✓ verifier PASS — `51656d6` (+ zwrot limitu jak w replan-day); 2026-12-15 limit 100 — `81801bd`.
- 2026-12-15 krok 3 ✓ verifier PASS (po P8), ui-critic PASS — `0134808`.
- 2026-12-15 krok 7 ✓ verifier PASS — scheme `travelo`, pakiet `com.baxton.travelo`, slug EAS zostaje `traveling` (P7). Lokalny `android/` (gitignored) jest nieaktualny — przed lokalnym dev buildem `expo prebuild --clean`.

## Ryzyka i otwarte pytania
- **P1 Limit dzienny place-details:** A) 50; B) 100; C) 20. Rekomendacja: **B**.
- **P1b Liczenie:** A) jedno wywołanie = 1 (max 40 id już w schemacie); B) liczba `placeIds`. Rekomendacja: **A**.
- **P2 `exp://**`:** A) usunąć też z `config.toml`; B) zostawić lokalnie, usunąć tylko w dashboardzie. Rekomendacja: **A**, jeśli nie używasz Expo Go.
- **P3 Kontakt na stronie usuwania konta:** A) adres z polityki prywatności; B) nowy alias privacy@; C) formularz GitHub. Rekomendacja: **A**.
- **P4 (#89) Nazwa pakietu:** A) zostaje `com.baxton.traveling`; B) `com.baxton.travelo` (+ nazwa i scheme `travelo`); C) inna. Rekomendacja: **B**, jeśli marka to Travelo — po pierwszym uploadzie zmiana niemożliwa.
- **P5 Enum kindów w Zod:** rekomendacja: dodać `AiQuotaKindSchema` minimalnie, bez refaktoru starych funkcji.
- **P6 RevenueCat przy `gone`:** rekomendacja: wołać (idempotentne, 404 = sukces).
- Ryzyko: R8 może wyciąć klasy RevenueCat/SQLite (#72) — krok 6(a) łapie to przed Play.
- Ryzyko: zmiana scheme (P4 B) wymaga aktualizacji przekierowań Supabase i klienta OAuth.
