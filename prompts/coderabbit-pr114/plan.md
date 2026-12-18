# Zadanie: poprawki po CodeRabbit — PR #114
Status: w trakcie (zaakceptowany 2026-12-18)

## Zrozumienie i założenia
- PR #114 (`feature/gemini-places-tool`) ma 18 nierozwiązanych wątków CodeRabbita. 6 „outdated” jest już naprawionych w kodzie — tylko odpowiedź + resolve.
- Zostaje 12 uwag + pozostawiony `console.log('city_search_result')` w `handler.ts`.
- Decyzja (`handler.ts:491`, filtr treści `query`): opcja 1 z planu (rekomendacja) — nie implementujemy, odpowiadamy w wątku. Kacper zaakceptował plan z tą rekomendacją.
- `ReplanDaySheet.tsx:115` ma ten sam cichy `.catch(() => {})` co `PlanResult`/`PlanLayoverBlock` — wchodzi w krok 4 (ta sama przyczyna).

## Podejście
Poprawki punktowe, test-first, w worktree gałęzi PR. Kroki 2–4 mają rozłączne pliki → równolegle, verifier po każdym.

## Struktury danych (Zod)
- Krok 3: `PlanLayoverSchema` w `src/schemas/trip-plan.ts` (`layoverId: LayoverIdSchema`, `direction: 'outbound' | 'return'`, `airport: AirportSchema`, `start`/`end`: istniejący schemat ISO timestamp); `PlanLayover = z.infer<...>`.
- Krok 2: schemat koperty odpowiedzi Gemini (sukces + błąd) w `ports.ts` / `src/schemas/`.

## Kroki
- [x] 1. [docs] Docs procesu (`CLAUDE.md`, `GEMINI.md`, `docs/agents/{workflow,subagents,skills}.md`, `context/design-context.md`, definicje Verifiera w `.claude`/`.agents`/`.codex`) przywrócone z `origin/main` (cofa 79ca202, 831316f, cf1a9e5 — decyzja Kacpra 2026-12-18); `backend.md`: `direction` wymagane — PASS verifiera (2026-12-18)
- [x] 2. [backend] `generate-trip-plan`: licznik wyszukiwań tylko przy starcie Places (test 5+4 → 8), walidacja koperty Gemini z zachowaniem `res.status`, `console.log` → `console.info`, casty w `handler.test.ts:286` i `ports.test.ts:254,283,300`
- [x] 3. [backend] `PlanLayover` z Zod — PASS verifiera (2026-12-18)
- [x] 4. [frontend] odrzucony `Linking.openURL` → zlokalizowany komunikat (PlanResult, PlanLayoverBlock, ReplanDaySheet); dokończenie przerwanej animacji w `PlanResultItem`; progi 48dp w `AISuggestionCard.test.tsx`
- [ ] 5. Odpowiedzi w wątkach CodeRabbita + resolve; verifier całej gałęzi + CodeRabbit

## Skille
- test-driven-development — kroki 2–4
- code-review (CodeRabbit) — krok 5

## Dziennik postępu
- Decyzja (2026-12-18): docs procesu na tej gałęzi cofnięte do `main`; zmiany procesu, jeśli potrzebne, osobnym PR-em.
- Krok 3: `PlanLayoverSchema` w `src/schemas/trip-plan.ts`, typ re-eksportowany z `plan-layovers.ts`; testy w `src/lib/__tests__/plan-layovers.test.ts` (red: brak schematu → green). typecheck ✓.

- Krok 1: PASS verifiera po drugim podejściu (pierwsze: `CLAUDE.md` nieprzywrócony + notatka `calls` w `backend.md` należąca do kroku 2 — zostaje niezacommitowana do kroku 2).
- Krok 2: PASS verifiera (2026-12-18) — jest 113/113 w `generate-trip-plan`, typecheck ✓, lint ✓; licznik liczy tylko rozpoczęte wyszukiwania (5+4 → 8), koperta Gemini parsowana Zod z zachowaniem statusu. Uwaga verifiera: `GeminiEnvelopeSchema` lokalnie w `ports.ts` (wzorzec jak `SegmentRowsSchema`).
- Krok 3: PASS verifiera (2026-12-18) — typecheck ✓, lint ✓, jest `src/lib` + `src/schemas` + importerzy schematów planu ✓.
- Krok 4: PASS verifiera (2026-12-18) — jest `src/features/plan` + `AISuggestionCard` + `src/hooks` + `src/i18n` ✓ (parzystość pl/en), typecheck ✓, lint ✓. Wspólny hook `useOpenUrl`, komunikat `plan.result.openFailed` (Snackbar / tekst inline).

## Ryzyka i otwarte pytania
- Drobne (verifier, krok 3, nieblokujące): `z.enum(['outbound','return'])` powtórzone w `PlanLayoverSchema` i `StoredLayoverSchema` — kandydat na wspólny `PlanDirectionSchema`; komentarz o Deno w `src/schemas/trip-plan.ts:3-4` stoi nad nowym importem.
- Drobne (verifier, krok 4, nieblokujące): brak testu odrzuconego linku strony na karcie dnia w `PlanResult` (fixture'y mają `websiteUri: null`); nazwa testu „finishes the reveal” w `PlanResultItem.test.tsx` obiecuje więcej, niż sprawdza (restart `withTiming`); animacja i Reduce Motion niesprawdzone na urządzeniu.
