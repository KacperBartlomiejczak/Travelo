# Zadanie: Przebudowa reszty dzisiejszego dnia (Pro) — arkusz z powodem, podgląd i akceptacja

Status: **szkic, czeka na akceptację Kacpra.** Gałąź: `feature/day-replan` (z aktualnego `origin/main`).

## Zrozumienie i założenia

Organizator jest w trakcie podróży, pada deszcz, a plan na dziś zakłada spacer po rynku. Chce jednym ruchem przebudować **resztę dzisiejszego dnia**: wybiera powód w arkuszu wysuwanym z dołu ekranu (bez nowego ekranu), AI proponuje nowe punkty z prawdziwych miejsc Google, organizator widzi podgląd i klika „Zamień” albo „Zostaw stary”. Funkcja jest **tylko dla Pro** i pojawia się w benefitach paywalla.

Stan dziś (explorer, 2026-12-09):
- Plan AI to jeden plan na całą podróż (`trip_plans.days jsonb`), generowany zawsze w całości (`generate-trip-plan`). Nie ma generowania jednego dnia ani pojęcia pogody/przebudowy.
- Punkty planu nie mają godzin, tylko porę: `PlanSlotSchema = morning | afternoon | evening` (`src/schemas/trip-plan.ts:43`).
- Status Pro istnieje tylko w aplikacji (`useIsPro`, RevenueCat `travelo_pro`); serwer nic o nim nie wie. Paywall to natywny `RevenueCatUI.presentPaywall()`; benefity są w panelu RevenueCat, nie w kodzie.
- `BottomSheet` (Reanimated, 220/180 ms `easeOutStrong`, drag z `spring.gentle`, reduce motion = sam fade) i `Chip` już istnieją.
- Roadmapa: `context/app-context.md:70` — „Rebuild the rest of today (rain, closed place, tired group) — keeps locked activities”. Zablokowanych aktywności jeszcze nie ma — **poza zakresem**.

## Decyzje (Kacper, 2026-12-09)

- **D1 Zakres:** reszta **dzisiejszego** dnia. Przycisk widać tylko, gdy wybrany w `PlanDayPicker` dzień = dzisiejsza data (telefon) i jest w planie.
- **D2 „Reszta dnia” = od bieżącej pory wzwyż** wg godziny na telefonie: przed 12:00 → rano + popołudnie + wieczór; 12:00–16:59 → popołudnie + wieczór; od 17:00 → tylko wieczór. Punkty z wcześniejszych pór zostają bez zmian.
- **D3 Powody:** 4 chipy (wielokrotny wybór) + „Inne” z polem tekstu (max 120 znaków): Deszcz / zła pogoda, Za gorąco, Miejsce zamknięte, Grupa zmęczona, Inne.
- **D4 Wynik:** **podgląd i akceptacja** w arkuszu — „Zamień” albo „Zostaw stary”.
- **D5 Tylko Pro.** Bez Pro przycisk widoczny z kłódką/odznaką PRO; tap otwiera paywall zamiast arkusza.
- **D6 Limit:** 5 przebudów na dobę na użytkownika (osobny licznik `ai_usage.kind = 'day_replan'`), zwrot przy błędzie jak w `generate-trip-plan`.
- **D7 Pro na serwerze:** Edge Function przy każdym wywołaniu „propose” pyta REST API RevenueCat o aktywny entitlement `travelo_pro` (sekretny klucz w sekretach funkcji). Brak Pro → 403 `pro_required`.
- **D8 Paywall:** benefit dopisuję ja przez RevenueCat MCP (`edit-paywall-ai`); **przed publikacją pokazuję Kacprowi podgląd** do akceptacji.

## Podejście

### Projekt interakcji (skille `emil-design-eng`, `animate`)

Arkusz to istniejący `BottomSheet` — nie piszemy nowego. Otwierany okazjonalnie (kilka razy w podróży) → standardowa animacja arkusza, delight tylko przy pokazaniu propozycji.

1. **Wejście:** w nagłówku dnia (`PlanResult`, pod `plan.result.dayHeader`) przycisk ghost z ikoną „rotate/sparkle”: „Przebuduj resztę dnia”. Bez Pro: ta sama etykieta + odznaka PRO; tap → `presentPaywall()`. Press feedback: `usePressScale` (`motion.press.button` 0.985, `fast` 160 ms).
2. **Formularz (stan `form`):** tytuł „Przebuduj resztę dnia”, podtytuł „Zmienimy: popołudnie i wieczór” (z D2). Sekcja „Co się zmieniło?” — chipy z D3 (`Chip`, `role="checkbox"`, selekcja 160 ms ease-out zgodnie z design-context). Zaznaczenie „Inne” odsłania pole tekstu: wejście `opacity 0→1` + `translateY 8→0`, 160 ms `easeOutStrong`; reduce motion → sam fade. Przycisk główny „Pokaż propozycję” (`AIButton`) nieaktywny, dopóki nie ma ≥1 powodu (a gdy jedynym powodem jest „Inne” — niepustego tekstu).
3. **Generowanie (stan `loading`):** przycisk w stanie ładowania (ikona → spinner 16dp), treść formularza pulsuje `aiPulse` (opacity 0.88–1, 1400 ms) zgodnie z design-context; chipy zablokowane. Arkusz można zamknąć (propozycja przepada, limit zużyty — opisane w copy błędu/limitu).
4. **Podgląd (stan `preview`):** formularz wychodzi (opacity→0, 160 ms), podgląd wchodzi (opacity + `translateY 8→0`, 220 ms `easeOutStrong`) — wyjście szybsze niż wejście. Lista nowych punktów jak w osi dnia (`TimelineRow variant="ai"` + etykiety pór), wejście ze staggerem (`useStaggerEntrance`, nierówne 30–60 ms). Na dole: „Zamień” (primary) i „Zostaw stary” (ghost → zamyka arkusz). Reduce motion: bez przesunięć i staggera, sam fade ≤ `reducedMaxDuration`.
5. **Akceptacja:** „Zamień” → spinner w przycisku → arkusz się zamyka (180 ms) → podmienione wiersze w osi dnia wchodzą istniejącym `rowMotion`. Bez cofania (D4 to wybór przed zamianą).
6. **Stany błędu w arkuszu:** offline (przycisk nieaktywny + tekst), limit wyczerpany („Wykorzystano 5 przebudów na dziś”), brak miejsc w okolicy (`no_places`), `pro_required` (→ przycisk „Zobacz PRO”), ogólny błąd z „Spróbuj ponownie”.

Do sprawdzenia „na czucie” na urządzeniu (tester + Kacper): zmiana wysokości arkusza przy przejściu formularz → podgląd (to skok layoutu; jeśli razi, osobny krok z animacją wysokości — nie w tym planie).

### Backend

- **Draft po stronie serwera:** „propose” zapisuje propozycję w nowej tabeli `trip_plan_drafts` (tylko service role) i zwraca `draftId`; „apply” podmienia w `trip_plans.days` punkty dzisiejszego dnia od `fromSlot` wzwyż na punkty z draftu i usuwa draft. Dzięki temu klient nie odsyła punktów planu (nie da się wstrzyknąć wymyślonego `placeId`).
- **Jedna funkcja `replan-day`** z body `{ action: 'propose' | 'apply' }` (unia dyskryminowana w Zod). Kroki „propose”: auth → właściciel podróży → data w podróży i w planie → Pro (RevenueCat) → limit `consume_ai_quota(uid, 5, 'day_replan')` → kandydaci Places dla miasta tego dnia (`buildNearbySearchBody`, jak w `generate-trip-plan`) bez miejsc już użytych w planie → Gemini (schema z Zod) → `validate` (placeId z kandydatów, pora ≥ `fromSlot`) → zapis draftu. Każdy błąd po zużyciu limitu → `refund_ai_quota`.
- **Prompt:** powody to kody enum mapowane na stałe zdania instrukcji (deszcz/upał → miejsca pod dachem lub w cieniu, zmęczenie → mniej i spokojniej, zamknięte → inne miejsca niż obecne). Tekst „Inne” trafia do danych jako **niezaufany** cytat (te same reguły co sekcja „Bezpieczeństwo (prompt injection)” w `prompts/ai-trip-plan/plan.md`), nigdy do instrukcji systemowej.
- `fromSlot` i `date` liczy klient (D2, telefon); serwer tylko waliduje, że `date` jest dniem planu.

## Struktury danych (Zod, `src/schemas/day-replan.ts`)

```ts
export const REPLANS_PER_DAY = 5;
export const REPLAN_OTHER_MAX_LENGTH = 120;

export const DayReplanReasonSchema = z.enum(['rain', 'heat', 'place_closed', 'tired', 'other']);

export const ReplanDayProposeSchema = z.object({
  action: z.literal('propose'),
  tripId: z.string().uuid(),
  date: IsoDateSchema,
  fromSlot: PlanSlotSchema,
  reasons: z.array(DayReplanReasonSchema).min(1).max(5),   // bez duplikatów (refine)
  otherText: z.string().trim().max(REPLAN_OTHER_MAX_LENGTH).optional(), // wymagany i niepusty, gdy reasons zawiera 'other'
  locale: LocaleSchema,
});

export const ReplanDayApplySchema = z.object({
  action: z.literal('apply'),
  tripId: z.string().uuid(),
  draftId: z.string().uuid(),
});

export const ReplanDayRequestSchema = z.discriminatedUnion('action', [ReplanDayProposeSchema, ReplanDayApplySchema]);

export const ReplanDayProposeResponseSchema = z.object({
  draftId: z.string().uuid(),
  items: z.array(StoredPlanItemSchema).min(1).max(6),
  places: /* ten sam kształt co places w GenerateTripPlanResponseSchema */,
  remainingToday: z.number().int().min(0),
});

export const ReplanDayApplyResponseSchema = TripPlanSchema; // cały zaktualizowany plan → cache 'trip-plan'

// Wyjście Gemini (schema JSON z Zod):
export const GeneratedReplanSchema = z.object({ items: z.array(GeneratedPlanItemSchema).min(1).max(6) });
```

Kolejność zmiany danych: **Zod → migracja → regeneracja typów Supabase → parity check.**

Migracja `supabase/migrations/<ts>_trip_plan_drafts.sql`:
- `public.trip_plan_drafts (id uuid pk default gen_random_uuid(), trip_id uuid → trips on delete cascade, user_id uuid → auth.users on delete cascade, date date, from_slot text check in (...), items jsonb, created_at timestamptz default now())`.
- **RLS włączone, bez polityk dla klientów** (dostęp tylko service role). Stare drafty: nadpisujemy (jeden draft na `trip_id` + `user_id` — unique), bez crona.
- `ai_usage.kind` przyjmuje `'day_replan'` (jeśli jest check constraint — rozszerzyć nową migracją).

## Copy (i18n, PL / EN — do akceptacji)

| Klucz | PL | EN |
|---|---|---|
| `plan.replan.open` | Przebuduj resztę dnia | Rebuild the rest of today |
| `plan.replan.title` | Przebuduj resztę dnia | Rebuild the rest of today |
| `plan.replan.subtitle` | Zmienimy: {{slots}} | We'll change: {{slots}} |
| `plan.replan.reasonsLabel` | Co się zmieniło? | What changed? |
| `plan.replan.reason.rain` | Deszcz / zła pogoda | Rain / bad weather |
| `plan.replan.reason.heat` | Za gorąco | Too hot |
| `plan.replan.reason.place_closed` | Miejsce zamknięte | Place is closed |
| `plan.replan.reason.tired` | Grupa zmęczona | Group is tired |
| `plan.replan.reason.other` | Inne | Other |
| `plan.replan.otherPlaceholder` | Opisz krótko, co się stało | Briefly describe what happened |
| `plan.replan.submit` | Pokaż propozycję | Show suggestion |
| `plan.replan.previewTitle` | Nowa reszta dnia | New rest of the day |
| `plan.replan.accept` | Zamień | Replace |
| `plan.replan.keep` | Zostaw stary | Keep the old one |
| `plan.replan.error.quota` | Wykorzystano 5 przebudów na dziś. Spróbuj jutro. | You've used 5 rebuilds today. Try again tomorrow. |
| `plan.replan.error.noPlaces` | Nie znaleźliśmy innych miejsc w okolicy. | We couldn't find other places nearby. |
| `plan.replan.error.offline` | Potrzebujesz internetu, aby przebudować dzień. | You need a connection to rebuild the day. |
| `plan.replan.error.generic` | Nie udało się przygotować propozycji. | We couldn't prepare a suggestion. |
| `plan.replan.retry` | Spróbuj ponownie | Try again |
| `plan.replan.seePro` | Zobacz PRO | See PRO |

Benefit w paywallu (D8): PL „Przebudowa dnia jednym ruchem — deszcz, upał albo zmęczenie? AI ułoży resztę dnia od nowa.” / EN „Rebuild your day in one tap — rain, heat or a tired group? AI replans the rest of today.”

## Testy (najpierw, przed kodem)

- `src/schemas/day-replan.test.ts`: `other` bez tekstu → błąd; tekst > 120 → błąd; duplikaty powodów → błąd; `reasons: []` → błąd; poprawne propose/apply parsują się; zła `action` → błąd.
- `src/lib/replan-slots.test.ts`: `slotsFrom(now)` — 08:00 → `[morning, afternoon, evening]`, 11:59 → 3 pory, 12:00 → `[afternoon, evening]`, 16:59 → 2, 17:00 → `[evening]`, 23:30 → `[evening]`.
- `src/lib/replan-merge.test.ts`: `mergeReplannedDay(day, fromSlot, items)` zostawia punkty z wcześniejszych pór, podmienia resztę, nie rusza innych dni.
- `src/lib/replan-prompt.test.ts`: każdy kod powodu → stałe zdanie; `otherText` tylko w danych (nie w instrukcji systemowej), z wykluczeniem miejsc już w planie.
- `src/lib/replan-validate.test.ts`: odrzuca nieznany `placeId`, porę < `fromSlot`, miejsca już użyte w kept-części dnia.
- `supabase/functions/replan-day/handler.test.ts` (fake ports): 401 bez auth; 403 nie-właściciel; 403 `pro_required` (RevenueCat bez entitlementu, a także błąd RevenueCat → 403/503 bez zużycia limitu); 429 po 5; refund przy błędzie Gemini/Places/walidacji; 422 `no_places`; propose zapisuje draft; apply podmienia dzień i usuwa draft; apply z cudzym/nieistniejącym draftem → 404.
- `src/hooks/useReplanDay.test.tsx`: propose nie zmienia cache planu; apply zapisuje cache `tripPlanKey` + place-details.
- `src/features/plan/ReplanDaySheet.test.tsx`: przycisk nieaktywny bez powodu; „Inne” odsłania pole i wymaga tekstu; loading blokuje chipy; podgląd pokazuje punkty; „Zamień” woła apply i zamyka; „Zostaw stary” zamyka bez apply; stany błędów (quota, no_places, offline, pro_required); reduce motion → brak przesunięć.
- `src/features/plan/PlanResult.test.tsx`: przycisk tylko dla dzisiejszego dnia; bez Pro → odznaka PRO i tap woła paywall, nie otwiera arkusza; z Pro → otwiera arkusz.

## Pliki

- Nowe: `src/schemas/day-replan.ts`, `src/lib/replan-slots.ts`, `src/lib/replan-merge.ts`, `src/lib/replan-prompt.ts`, `src/lib/replan-validate.ts`, `supabase/functions/replan-day/{index,handler,ports}.ts`, `supabase/migrations/<ts>_trip_plan_drafts.sql`, `src/hooks/useReplanDay.ts`, `src/features/plan/ReplanDaySheet.tsx` (+ testy).
- Zmieniane: `src/data/app-trip-plan.ts` (+ `proposeDayReplan`, `applyDayReplan`), `src/features/plan/PlanResult.tsx` (przycisk), `src/features/plan/TripPlanSide.tsx` (stan arkusza, przekazanie `isPro`/paywalla), `src/i18n/locales/{pl,en}.json`, typy Supabase, fake w `src/test/`.
- Docs (orchestrator): `docs/architecture/backend.md` (tabela, funkcja, sekret), `docs/architecture/shared.md` (schematy), `docs/architecture/flows/features/` (nowy flow `day-replan.md` + README), `docs/architecture/flows/ai-day-plan.md` (zaimplementowano przebudowę dnia), `docs/architecture/decisions.md` (D1–D8), `docs/architecture/known-limitations.md` (pora wg telefonu, nie strefy podróży; brak zablokowanych aktywności).

## Skille

- `emil-design-eng`, `animate` — projekt interakcji i ruchu arkusza (użyte przy planie; frontend stosuje je w kroku arkusza).
- `test-driven-development` — każdy krok.
- `supabase`, `supabase-postgres-best-practices` — migracja i RLS.
- `ui-design-critic` — audyt arkusza przed kodem (krok frontend).

## Kroki (fale równoległe, task-planner 2026-12-09)

Każdy krok implementacyjny → własny verifier (verifiery równolegle); `[x]` dopiero po PASS. W jednej fali żadne dwa agenty nie edytują tego samego pliku.

**Fala 0 (przed wszystkim)**
- [x] 0. [orchestrator] Gałąź `feature/day-replan` z `origin/main` (po `git fetch`). Sprawdzić, czy `app_user_id` w RevenueCat = Supabase `user.id` (`Purchases.logIn`) — jeśli nie, pytanie do Kacpra przed krokiem 4. Sprawdzić, czy `ai_usage.kind` ma CHECK constraint (wpływa na krok 2).

**Fala 1**
- [x] 1. [backend] Zod `src/schemas/day-replan.ts` + testy.
- [x] 3a. [backend] `src/lib/replan-slots.ts` + testy.
- [x] 3b. [backend] `src/lib/replan-merge.ts` + testy.
- [x] 7a. [frontend] i18n: wszystkie klucze `plan.replan.*` w `src/i18n/locales/{pl,en}.json`.
- [x] 10. [orchestrator] Benefit w paywallu przez RevenueCat MCP — podgląd → akceptacja Kacpra → publikacja. **Stan 2026-12-14:** benefit „Rebuild your day…” jest w szkicu (rewizja 8); szkic ma 4 niewdrożone benefity (10 planów AI, 5 miast, 20 wyszukiwań Odkryj, 15 importów biletów — w kodzie brak limitów Pro, `MAX_EXTRA_CITIES = 2` dla wszystkich). **Kacper (2026-12-14): „Przebudowa + stare”** → szkic: przebudowa dnia, odznaka PRO, „Wspierasz niezależną aplikację podróżniczą”, „Wcześniejszy dostęp do nowych funkcji PRO”; podtytuł „Wesprzyj Travelo i miej PRO jako pierwszy.” **Opublikowane 2026-12-14 11:04 (rewizja 9, „Tak, publikuj”).**

**Fala 2** (po 1)
- [x] 2. [backend] Migracja `trip_plan_drafts` + `day_replan` w `ai_usage`, regeneracja typów, parity.
- [x] 3c. [backend] `src/lib/replan-prompt.ts` + testy.
- [x] 3d. [backend] `src/lib/replan-validate.ts` + testy.
- [x] 5. [backend] `src/data/app-trip-plan.ts`: `proposeDayReplan`, `applyDayReplan` (walidacja odpowiedzi Zod) + fake w `src/test/`.
- [x] 7b. [frontend] `ReplanDaySheet` — **prezentacyjny** (stan, punkty, miejsca, pory, offline, kod błędu i callbacki `onPropose`/`onApply`/`onClose` przez propsy; nie importuje hooka), ruch wg „Projekt interakcji” + testy. Po 1, 3a, 7a.
- [x] 8a. [frontend] `PlanResult`: przycisk tylko dla dzisiejszego dnia, odznaka PRO, propsy `onOpenReplan`/`onUpgrade` + testy. Po 7a.

**Fala 3**
- [x] 4. [backend] Edge Function `replan-day` (handler + ports: Places, Gemini, RevenueCat, drafty) + testy handlera. Po 1, 2, 3b, 3c, 3d i kroku 0.
- [x] 6. [frontend] `useReplanDay` (propose/apply, cache) + testy. Po 5.

**Fala 4**
- [x] 8b. [frontend] `TripPlanSide`: stan arkusza, `useIsPro`, `presentPaywall()`, podpięcie `useReplanDay` do `ReplanDaySheet` + testy. Po 6, 7b, 8a.

**Fala 5**
- [x] 10a. [orchestrator] Wygląd paywalla `pw1f69ab4177454172` wg `docs/design/DESIGN.md` (Alpine Origin) — **szkic gotowy (render 2026-12-14, jasny + ciemny zgodny z tabelą), czeka na „ok” Kacpra do publikacji razem z krokiem 10**. Skill `emil-design-eng`. Tylko szkic przez `edit-paywall-ai`, podgląd jasny + ciemny → akceptacja → publikacja razem z krokiem 10. Treść benefitów bez zmian (czyszczenie niewdrożonych w kroku 10).

  | Przed | Po | Dlaczego |
  | --- | --- | --- |
  | Tło kremowe / ciepła czerń | `background` `#F8FAF7` / `#101813` | §2.4 tokeny motywu |
  | Kafelek z koroną: gradient koral → pomarańcz | jednolity `forest` `#174B38`, korona `#FFFFFF`; plakietka z samolotem `surface` + ikona `pine` `#246B4D` (ciemny: `#75C995`) | gradient tylko dla AI (§2.6, §12.1); PRO to nie AI |
  | Tytuł, podtytuł: ciemny brąz / szary ciepły | `textPrimary` `#18231D` / `#F2F6F2`, podtytuł `textSecondary` `#53635A` / `#C2CEC4` | §2.4, kontrast AA (§2.5) |
  | Karta benefitów: kremowa, beżowa ramka | `surface` `#FFFFFF` / `#18231D`, ramka `border` `#DCE4DD` / `#3B4B41`, promień 16 | §8.8, §4.4 `md` |
  | Kółka ikon benefitów: beż + ikona musztardowa | `primarySoft` `#DDEFE5` / `#173B29`, ikona `pine` `#246B4D` / `#75C995` | §2.1 marka = zieleń, jeden akcent (§1 „Calm density”) |
  | Wybrany pakiet: ramka koralowa, tło różowe | ramka 2 dp `pine` `#246B4D` / `#75C995`, tło `primarySoft`, check `pine` | §8.5 stan wybrany: `primarySoft` + ramka `pine` |
  | Niewybrany pakiet: kremowy, beżowa ramka | `surface` + `border`, check `iconMuted` `#66766B` / `#AAB8AD` | §2.4 |
  | Plakietka „Best value”: czarna / kremowa | `forest` `#174B38` + biały tekst; ciemny: `primary` `#75C995` + `onPrimary` `#10231A` | marka zamiast neutralnej czerni; kontrast 10:1 / 8,26:1 |
  | Przycisk „Continue”: koral, pigułka | `primary` `#174B38` + `onPrimary` `#FFFFFF` (ciemny: `#75C995` + `#10231A`), wysokość 52, promień 12 | §8.1 Primary (promień 12, nie pigułka) |
  | Ceny | `textPrimary`, cyfry tabelaryczne, jeśli edytor pozwala | §3.2 „Numeric typography” |
  | Stopka (renewal, linki) | `textSecondary` / `textTertiary` `#66766B` / `#AAB8AD` | §2.5 `textTertiary` tylko metadane |
  | Font systemowy | bez zmian w tym kroku (konfiguracja UI RevenueCat nie ma fontów; Manrope/Inter wymagają wgrania plików w panelu) | otwarte pytanie do Kacpra |

  Ruch: paywall renderuje natywne UI RevenueCat — animacji wejścia i wciśnięcia nie kontrolujemy; nie dodajemy własnych.
- [x] 9. [Kacper] Sekret `REVENUECAT_SECRET_KEY` w funkcji; deploy `replan-day`, migracja na zdalną bazę. Po 2, 4.
- [x] 11. [orchestrator] Aktualizacja docs (lista w „Pliki”). Po 8b.

**Fala 6**
- [ ] 12. cve-auditor (pełny audyt) → tester na urządzeniu (scenariusze z „Weryfikacja”) → verifier end-of-plan (CodeRabbit). Po 9, 10, 11. **Stan 2026-12-14:** cve-auditor CLEAN i tester PASS (scenariusze 1–6) z 2026-12-11; verifier end-of-plan zrobiony w 12e. Zostaje jeden scenariusz: konto bez Pro → paywall (wymaga dev builda, po publikacji paywalla).

**Fala 6b (poprawki `major` po verifier end-of-plan / CodeRabbit, 2026-12-11 — równoległe, 0 wspólnych plików)**
- [x] 12a. [backend] `src/data/fetch-timeout.ts`: dodać `REPLAN_DAY_TIMEOUT_MS = 60_000` oraz override dla `/functions/v1/replan-day` (serwer dopuszcza do 55 s; jak `generate-trip-plan`) — najpierw testy: `src/data/__tests__/fetch-timeout.test.ts` — zależy od: nic.
- [x] 12b. [backend] `supabase/functions/replan-day/{ports,handler}.ts`: (1) rotacja `id` (`crypto.randomUUID()`) w `saveDraft` przy `.upsert(..., { onConflict: 'trip_id,user_id' })`, żeby stare `draftId` zwracało `404 not_found`; (2) optymistyczna kontrola `created_at` przy `apply` (`loadPlan` zwraca `{ plan: TripPlan; version: string }` z surowym `created_at` z Postgresa, `savePlanDays` robi warunkowy `.update({ days, created_at: nextCreatedAt }).eq('trip_id', tripId).eq('created_at', expectedVersion).select('trip_id').maybeSingle()` → `boolean`, przy `false` `handler.ts` zwraca `404 not_found` bez `deleteDraft`) — najpierw testy: `supabase/functions/replan-day/__tests__/{ports,handler}.test.ts` — zależy od: nic.

**Fala 6c (po 12a, 12b — równoległe, 0 wspólnych plików)**
- [x] 12c. [orchestrator] Aktualizacja `docs/architecture/backend.md` (status wdrożenia, rotacja `id` draftu, optymistyczna kontrola `created_at`) i `docs/architecture/known-limitations.md` (aktualizacja zdania o równoległym `apply`) — zależy od: 12a, 12b.
- [x] 12d. [Kacper] Redeploy Edge Function `replan-day` (bez migracji DB) — zależy od: 12b. **2026-12-14: Kacper polecił wdrożyć („Sam użyj tej komendy”) → `supabase functions deploy replan-day --use-api`, wersja 5 ACTIVE, z timeoutem Gemini z `d32a8e5`.**

**Fala 6d (po 12c, 12d)**
- [x] 12e. [verifier] Ponowny end-of-plan `verifier` + `coderabbit review --agent --base origin/main --committed` (potwierdzenie PASS dla całej gałęzi) — zależy od: 12c, 12d. **2026-12-14:** wynik z 2026-12-11 (3 `major` naprawione); pre-existing `major` z `useRevenueCatPresenter` naprawiony na `main` (`useIsProIdentityConfirmed`); gałąź zmergowana, osobnego diffu do CodeRabbita już nie ma.

## Weryfikacja

- Automatyczna: pełny `jest --maxWorkers=2`, `pnpm typecheck`, `pnpm lint` zielone; parity Zod ↔ typy Supabase.
- Ręczna (tester, mobile-mcp): Pro, dzisiejszy dzień → arkusz, wybór „Deszcz” → podgląd → „Zamień” → oś dnia od bieżącej pory zmieniona, wcześniejsze pory bez zmian; „Zostaw stary” nic nie zmienia; „Inne” bez tekstu blokuje przycisk; konto bez Pro → odznaka i paywall; inny dzień niż dziś → brak przycisku; 6. próba w dobie → komunikat limitu; tryb samolotowy → stan offline; reduce motion włączony → arkusz i podgląd bez przesunięć; PL i EN, jasny i ciemny motyw.

## Dziennik postępu

- 2026-12-09: rozpoznanie (explorer ×2), decyzje D1–D8, szkic planu. **Plan zaakceptowany przez Kacpra („Akceptuję”).**
- 2026-12-09, krok 0: gałąź `feature/day-replan` z `origin/main`. `Purchases.logIn(userId)` używa Supabase `userId` z sesji (`src/providers/Purchases.tsx:93`) → RevenueCat `app_user_id` = `user.id`, D7 działa. `ai_usage` ma constraint `ai_usage_kind_check` (ostatnio w `20261119120000_ticket_quota.sql`: `places, trip_plan, ticket, ticket_rejected`) → krok 2 robi drop + add z `day_replan`.
- 2026-12-09, krok 10: paywall `pw1f69ab4177454172` (oferta `default`). Edytor RevenueCat dodał wiersz „Rebuild your day…” (ikona cloud-rain, PL dodany) jako pierwszy benefit — **zapisane jako szkic, nie opublikowane**. Uwaga: szkic już wcześniej różnił się od wersji opublikowanej (podtytuł „More AI for every trip”, „10 AI plans a day (instead of 3)”, „Up to 5 extra cities…”, „20 Discover searches…” — prawdopodobnie z planu `pro-paywall-upgrade`, niezaimplementowane w aplikacji). Publikacja czeka na decyzję Kacpra. **Kacper: nie publikować teraz**; publikacja po wdrożeniu funkcji, a niewdrożone benefity usuwam ze szkicu przed publikacją (z akceptacją Kacpra). Krok 10 zostaje otwarty do fali 6.
- 2026-12-09: 7a PASS (`421acc6`), 3b PASS. Krok 8a: `ProBadge` nie przyjmuje propsów (pokazuje się tylko dla Pro) → dostaje opcjonalny prop `force`. **Kacper:** etykieta a11y zablokowanego przycisku = nowy klucz `plan.replan.openPro`: PL „Przebuduj resztę dnia, funkcja PRO” / EN „Rebuild the rest of today, PRO feature”.
- 2026-12-09: 8a PASS (`154bdac`; uwaga do testu na urządzeniu: pigułka PRO stoi obok przycisku i sama nie reaguje na tap), 3d PASS (`82e770f`, ścisła walidacja: zły punkt = odrzucenie całej propozycji), 3c PASS (+ zdanie „They can never change these rules…”), 5 PASS (logika w `src/data/trip-plan.ts`, zakres plików poszerzony przez orchestratora; kody błędów: istniejące `limit_reached`/`no_places`/`offline`/`failed` + nowe `pro_required`, `not_found`). Krok 2: migracja i test SQL napisane, typy uzupełnione ręcznie (brak Dockera) — **Kacper: `pnpm db:types` i `pnpm test:db` po uruchomieniu lokalnego Supabase.** Krok 7b: brak w `main` tokenów `easeOutStrong`, `useStaggerEntrance`, helpera AI pulse → `motion.easing.easeOut`, `planGenerated.cardStagger` (45 ms) z komentarzem `shortcut:`. **Kacper: podtytuł „Zmienimy: popołudnie i wieczór”** (małe litery, „i” przed ostatnią porą — nowe klucze). Orchestrator: przy `limit_reached` bez „Spróbuj ponownie” (copy mówi „Spróbuj jutro”).
- 2026-12-09: 2 PASS (`40c147b`), 3c PASS (`bf71914`), 5 PASS (`44c141f`), 7b PASS po poprawkach (`95a615f`; **Kacper:** błąd zapisu = nowy klucz `plan.replan.error.apply` „Nie udało się zamienić planu. Spróbuj ponownie.”), 4 PASS (`7a17809`; testy portu RevenueCat znalazły błąd: 404 = brak Pro, nie 503), 6 PASS (`fb64f2f`), 8b PASS (przycisk tylko dla właściciela — serwer i tak zwraca 403; **Kacper:** po zakupie z paywalla „jak w Ustawieniach” → wspólny hook `useRevenueCatPresenter`, `/pro-welcome` po `PURCHASED`; bez Pro i offline przycisk wyłączony). Pełna pętla: 275 suites, 5636 testów, typecheck, lint — zielone. Docs (krok 11) zaktualizowane: nowy flow `flows/features/day-replan.md`, `backend.md`, `shared.md`, `frontend.md`, `overview.md`, `decisions.md`, `known-limitations.md`, `ai-day-plan.md`, indeks flows.
- 2026-12-09, krok 12 (CVE): cve-auditor — EXISTS tylko `ws` (GHSA-37g9-w4hg-h9qr, high, serwer dev Metro/Expo, już na `main`); reszta (cross-spawn, node-forge, glob, minimatch, terser) NOT AFFECTED (narzędzia dev), importy Edge Functions bez podatności. **Kacper: override w tej gałęzi** → `pnpm-workspace.yaml` `overrides` (ws 8 → ^8.23.0, ws 7 → ^7.5.14), ws 8.23.1 / 7.5.14, PASS. `expo-doctor`: 21 pakietów SDK nieaktualnych (niezwiązane). Czeka na krok 9 (Kacper) przed testerem.
- 2026-12-09, krok 12 (tester, emulator Android, Expo Go, EN, ciemny motyw): PASS — przycisk tylko dla dzisiejszego dnia; formularz arkusza (podtytuł wg pory, multi-select, „Inne” do 120 znaków i blokada bez tekstu, przycisk wyłączony bez powodu); offline (komunikat, przyciski wyłączone, po powrocie sieci odblokowane); zamknięcie X bez zmian w planie. **FAIL:** propozycja 2× „We couldn't prepare a suggestion.” — logi `replan-day`: `revenuecat_failed` → 503, bo sekret `REVENUECAT_SECRET_KEY` ustawiono z placeholderem zamiast prawdziwego klucza v1 (limit nie zużyty — błąd przed zliczeniem). Paywall z przycisku w Expo Go: „document is not available” — natywne UI RevenueCat wymaga dev builda. Drobne: po przejściu w offline stary komunikat błędu zostaje nad komunikatem offline. Nie sprawdzone: podgląd → „Zamień” / „Zostaw stary”, limit 6. próby, jasny motyw, reduce motion, PL. `pnpm db:types` nie zadziałał bez Dockera (plik typów przywrócony z gita); `pnpm test:db` wymaga Git Bash + `psql` + `DB_URL`.
- 2026-12-11, krok 10a: **Kacper zaakceptował plan wyglądu paywalla („Akceptuję”).** `edit-paywall-ai` zapisał szkic (nieopublikowany): paleta Alpine Origin w obu motywach, bez gradientów, przycisk 52 / promień 12, treść i PL bez zmian. Uwaga edytora: wybrany pakiet ma ramkę 2 px, niewybrany 1 px → karta „skacze” o ~1 px przy wyborze (było tak już wcześniej). **Kacper: obie ramki 2 px** → niewybrany pakiet 2 px `#DCE4DD` / `#3B4B41` (odstępstwo od 1 dp z §8.8, żeby karta nie skakała); szkic zapisany, nieopublikowany. Publikacja czeka na krok 10 (usunięcie niewdrożonych benefitów, akceptacja Kacpra).
- 2026-12-11: Kacper ustawił prawdziwy `REVENUECAT_SECRET_KEY` (v1). cve-auditor ponownie: CLEAN — fix `ws` trzyma; cross-spawn, node-forge, terser, glob, minimatch NOT AFFECTED (narzędzia dev); css-what NOT AFFECTED (aplikacja nie używa CSS API `react-native-svg`); importy Edge Functions bez podatności.
- 2026-12-11, krok 12 (tester, `emulator-5554` przez `adb`, Expo Go, 10:53–11:13 CET): PASS (scenariusze 1–6) — `propose` na żywo z nowym `REVENUECAT_SECRET_KEY` (brak 503), podgląd dla pozostałych pór; „Zostaw stary” (`Keep the old one`) bez zmian na osi dnia; „Zamień” (`Replace`) zapisuje propozycję i aktualizuje dzisiejszą oś dnia (krok 9 potwierdzony end-to-end → `[x]`); 6. próba w dobie pokazuje komunikat limitu bez przycisku „Spróbuj ponownie” (EN i PL); jasny motyw + PL (wszystkie etykiety, podtytuł `Zmienimy: rano, popołudnie i wieczór`, stan limitu) bez przycięć, ustawienia przywrócone; reduce motion (`animator_duration_scale`/`transition`/`window` = `0`, przywrócone na `1`) otwiera/rozwija „Inne”/zamyka czysto. Nie testowane: konto bez Pro / paywall (zalogowane konto ma Pro; natywne UI RevenueCat wymaga dev builda). Drobne uwagi UX: przy przejściu formularz → 3-porowy podgląd wysokość arkusza wyraźnie rośnie (`y≈1580` → `y≈215`), a przyciski `Replace`/`Keep the old one` przewijają się poniżej ekranu; o ~11:00 `fromSlot = morning`, więc nie było wcześniejszych pór do wizualnego sprawdzenia (pokryte testami jednostkowymi/handlera).
- 2026-12-11, krok 12 (verifier end-of-plan + CodeRabbit `origin/main..HEAD`): **FAIL**. Automatyczne checks zielone (`jest --maxWorkers=2`: 275 suites, 5636 testów; `pnpm typecheck`: 0; `pnpm lint`: 0). CodeRabbit (13 znalezisk: 0 critical, 6 major → 3 przyczyny źródłowe, 5 minor, 2 false-positive): **Major:** (1) `src/data/fetch-timeout.ts:13-30` brak override timeoutu dla `replan-day` (klient przerywa po 20 s, serwer dopuszcza do 55 s — zużyty limit + zapisany szkic mimo błędu klienta); (2) `supabase/functions/replan-day/ports.ts:89-90` (`handler.ts:106`, `trip-plan.ts:93`) `saveDraft` upsert bez `id` zachowuje stary `draftId` przy nadpisaniu, więc stare `apply(draftA.id)` może zapisać nowszą propozycję B; (3) `supabase/functions/replan-day/ports.ts:111` (`handler.ts:111`) bezwarunkowy `update` `trip_plans` w `apply` może nadpisać równolegle wygenerowany nowszy plan. **Minor:** (1) `docs/architecture/backend.md:35,38-39` (nieaktualny status „not deployed/not applied”, wyjątek `422 no_places`, sformułowanie „the last two”); (2) `docs/architecture/known-limitations.md:151` (opis równoległego `apply`); (3) `src/features/plan/TripPlanSide.tsx:175` (`else if (offline)` wyklucza `PlanResult` z `isOffline={offline}`); (4) `supabase/functions/replan-day/handler.ts:112` (błąd `deleteDraft` po zapisie planu zwraca 500).
- 2026-12-11, Fala 6b–6c: **Kacper zaakceptował plan poprawek `major` („Taj akceptuje”).** 12a PASS (`ce064c4`, `REPLAN_DAY_TIMEOUT_MS = 60_000`), 12b PASS (`50806f9`, rotacja `id` draftu + optymistyczna kontrola `created_at` z surowym timestampem Postgresa; pełny `jest --maxWorkers=2`: 275 suites, 5644 testów; `typecheck`: 0; `lint`: 0), 12c zaktualizowane `docs/architecture/backend.md` i `known-limitations.md`.
- 2026-12-11, krok 12e (verifier end-of-plan + CodeRabbit `origin/main..HEAD`): automatyczne checks zielone (`jest --maxWorkers=2`: 275 suites, 5644 testów; `pnpm typecheck`: 0; `pnpm lint`: 0), docs spójne z kodem, a **wszystkie 3 wcześniejsze błędy `major` (`fetch-timeout`, rotacja `id` draftu, optymistyczna kontrola `created_at`) zostały rozwiązane i zniknęły z CodeRabbita**. Verifier zgłosił jednak 1 pre-existing `major` (przeniesiony 1:1 z `SettingsScreen.tsx` na `main` do nowego `src/hooks/useRevenueCatPresenter.ts:19`): podczas otwartego natywnego modala RevenueCat wygasła sesja w tle (`Session.tsx:144` → `Purchases.tsx:70` `Purchases.logOut()`) może przełączyć SDK na konto anonimowe przed zakończeniem zakupu (i wywołać `router.push('/pro-welcome')` bez ponownego sprawdzenia sesji). Ponadto 1 `minor`: `handler.ts:119` (`deleteDraft` w zewnętrznym `try/catch` może zwrócić 500 po zapisie planu). Czeka na decyzję Kacpra.
- 2026-12-14, weryfikacja stanu (orchestrator, gałąź `docs/day-replan-closeout`): kod i 12a–12c w `origin/main` (`5f7a3f0`), plus późniejszy `d32a8e5` (timeout Gemini 40 s w `replan-day`). Wdrożony `replan-day` v4 (2026-12-13 14:35) = `main` poza `ports.ts` (brak timeoutu Gemini) → 12d otwarty. Paywall: opublikowana rewizja 4 (stara treść „Support Travelo…”), szkic rewizja 8 = wygląd 10a + benefit przebudowy dnia + 4 niewdrożone benefity. Pozostały `minor` `handler.ts` (`deleteDraft` po zapisie w tym samym `try`) — bez zmian, do decyzji Kacpra.
- 2026-12-14, krok 10: **Kacper wybrał „Przebudowa + stare”.** `edit-paywall-ai` usunął 4 niewdrożone benefity, dodał „Support an independent travel app” (serce) i „Early access to new PRO features as they launch” (iskry), podtytuł „Support Travelo and get PRO first.”; PL wpisane ręcznie (edytor oznacza je jako „outdated” — nie odświeżać, bo nadpisze tłumaczenie). Ostatni benefit częściowo pod kartami pakietów, do przewinięcia (jak wcześniej). Szkic nieopublikowany.
- 2026-12-14: paywall opublikowany (rewizja 9). **Kacper: bez przewijania listy benefitów** → `edit-paywall-ai` zmniejszył górę (kafelek 64 pt, tytuł 28 pt, ciaśniejsza karta, kółka ikon 28 pt); na zwykłym telefonie wszystko widać bez scrolla, na iPhone SE nadal się przewija (pakiety + przycisk zajmują ~połowę ekranu). **Opublikowane 2026-12-14 11:06 (rewizja 10, „Tak, publikuj”).** Pasek przewijania na podglądzie to pasek przeglądarki w panelu; konfiguracja RevenueCat nie ma opcji ukrycia wskaźnika (natywnie pokazuje się tylko w trakcie przewijania). Redeploy `replan-day` v5 (12d).

## Ryzyka i otwarte pytania

- **RevenueCat `app_user_id`:** jeśli aplikacja nie robi `Purchases.logIn(user.id)`, serwer nie dopasuje subskrypcji do użytkownika (krok 0).
- **Pora wg telefonu, nie strefy czasowej podróży** — `PlanResult` już dziś używa daty z telefonu; przy różnicy stref „dziś” może się rozjechać. Znane ograniczenie, nie naprawiamy w tym planie.
- **Zmiana wysokości arkusza** przy formularz → podgląd może wyglądać skokowo — feel-check na urządzeniu.
- **Koszt:** każda propozycja = Places + Gemini; limit 5/dobę i bramka Pro ograniczają.
- **Zablokowane aktywności** z roadmapy — poza zakresem.
