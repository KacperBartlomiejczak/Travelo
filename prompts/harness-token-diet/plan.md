# Plan: harness-token-diet + porządek w folderach

Status: **zaakceptowany (Kacper, 2026-12-14), w realizacji.**

## Zrozumienie
Kacper chce: mniej tokenów na sesję (CLAUDE.md, skille, subagenci), nowego subagenta `ui-critic`, usunięcia `task-planner`, `cve-auditor` w trybie atakującego, oraz jednego folderu Travelo zgodnego z GitHubem (bez Travelo-expo58 / -sunline / -ticket-import i dziesiątek worktree).

Uwaga: task-planner nie był użyty do podziału tego planu, bo jest usuwany w tym samym planie.

## Stan (2026-12-14, po `git fetch --prune`)
- **Otwarte PR-y: brak.** Ostatnie zmergowane: #64, #63, #62, #61, #59.
- **Branche zdalne** (6): wszystkie w całości w `main` (ahead=0) → do skasowania na GitHubie.
- **Lokalny `main`** jest 44 commity za `origin/main`.
- **Bieżący folder `Travelo`** stoi na `fix/scroll-layout-and-nav-motion` z niezacommitowaną pracą (19 plików + `prompts/scroll-layout-fix/`) i jest 40 commitów za `main`. **Nie ruszam tego.**
- **Worktree: 75** (59 w `.claude/worktrees`, 3 foldery-siostry w `Developer/`, 8 Antigravity w `~/.gemini`, 3 w `C:/t*`).
  - 43: czyste i w całości w `main` → do usunięcia bez straty.
  - ~16: mają tylko niezacommitowane śmieci, nic unikalnego → backup `git diff` do `Developer/travelo-backup/`, potem usuwam.
  - Branche z **unikalnymi commitami, nigdy niewysłane jako PR** (to jest realna praca):
    | branch | unikalne commity | uwagi |
    |---|---|---|
    | feature/pro-limits-and-cities | 18 | 296 za main |
    | feature/home-spend-summary | 16 | |
    | feature/ticket-import-gemini | 11 | folder `Travelo-ticket-import`; prawdopodobnie zastąpiony przez #48 |
    | feature/flight-date-range | 8 | plan „hold” |
    | fix/dev-cves | 5 | |
    | feature/member-order | 4 | |
    | feature/user-plans-design | 4 | + 17 niezacommitowanych plików |
    | fix/budget-undefined | 3 | 2026-12-12, worktree Antigravity, 4 brudne pliki |
    | fix/discover-error-a11y (+ kopia claude/…-finish) | 3 | |
    | feature/plan-day-change | 3 | „on hold” |
    | 6 branchy tylko z commitami docs/plan | 1–3 | flight-arrival-picker, flight-layover-details, vigorous-ellis, places-photo-carousel, fix-zod-cve, ticket-validation |
  - `Travelo-expo58`: branch zmergowany (#34), ale ma **niezacommitowaną poprawkę** `src/app/trips/new/_layout.tsx` + test (107 linii).
  - `Travelo-sunline`: branch zmergowany (#29), tylko 1 linia w CLAUDE.md → do wyrzucenia.

## Decyzje (rekomendacja w nawiasie — „ok” = akceptuję rekomendacje)
- D1. Branche z unikalną pracą: **push każdego na GitHub jako backup**, potem usunięcie lokalnego worktree (rek.) / skasować / zostawić.
- D2. Poprawka z `Travelo-expo58` (`_layout.tsx`): **zapisać jako patch w backupie** (rek.) / nowy branch + PR / wyrzucić.
- D3. `ui-critic` vs istniejący `ui-designer`: **ui-critic zastępuje ui-designer** (rek., jeden recenzent UI) / oba.
- D4. Skille z pluginów (`better-interface`, `better-ui`): **ui-critic korzysta z pluginów użytkownika** (rek., zero kopii) / skopiować do `.claude/skills`.
- D5. Skille do usunięcia „na pytanie”: `interview-me` (dubluje grill-me), `migrate-to-strict-api` (jednorazowa migracja), `expo-upgrade` (rek.: **usunąć pierwsze dwa, expo-upgrade zostawić** na następny SDK).
- D6. Wyłączyć dla tego projektu pluginy `superpowers` i `mattpocock-skills` (dublują projektowe skille; superpowers wstrzykuje ~1,5k tokenów hookiem w każdej sesji) (rek.: **tak**).

## Kroki
### A. Harness (branch `chore/harness-token-diet` z `origin/main`, tymczasowy worktree usuwany na końcu)
- [x] A1. Skille — usunąć z `.claude/skills` **i** `.agents/skills`: api-and-interface-design, ci-cd-and-automation, code-simplification, context-engineering, deprecation-and-migration, idea-refine, performance-optimization, planning-and-task-breakdown, spec-driven-development, mobile-native (+ D5). Skopiować `choreograph` do `.claude/skills` (jest tylko w `.agents`). Zostają: wszystkie designowe (animate, apple-design, choreograph, emil-design-eng, frontend-design, ui-design-critic, ui-taste), grill-me, oraz używane: test-driven-development, javascript-typescript-jest, supabase, supabase-postgres-best-practices, source-driven-development, frontend-ui-engineering, code-review, code-review-and-quality, autofix, git-workflow-and-versioning, security-and-hardening, debugging-and-error-recovery, documentation-and-adrs, domain-modeling, doubt-driven-development, incremental-implementation, expo-upgrade. Zaktualizować `docs/agents/skills.md`.
- [x] A2. Usunąć task-planner: `.claude/agents/TaskPlanner.md`, `.codex/agents/TaskPlanner.toml`, `.agents/agents/task-planner.md`, odwołania w CLAUDE.md, GEMINI.md, `docs/agents/subagents.md`.
- [x] A3. Modele: `frontend` → `claude-sonnet-5-5`, effort medium; `backend` zostaje `claude-opus-5-5` low; `planner` `opus` → `claude-opus-5-5` low; `tester` haiku high → medium. Zmiana we wszystkich 3 lustrach + tabela w `docs/agents/subagents.md`.
- [x] A4. Nowy `ui-critic` (sonnet 5.5, medium, read-only, 3 lustra + docs). Skille: apple-design, frontend-design, better-interface, better-ui, emil-design-eng, ui-design-critic, animate, choreograph. **Ładuje tylko te, które pasują do zmiany** (ruch → animate/choreograph/apple-design; wygląd → ui-design-critic/better-ui/frontend-design; cały ekran → better-interface; detale interakcji → emil-design-eng) — inaczej 8 skilli to ~50k tokenów na każde uruchomienie. Wynik: PASS/FAIL, max 5 uwag z ID reguły.
- [x] A5. `cve-auditor` → tryb atakującego: model zagrożeń aplikacji, ścieżki ataku na RLS/Auth/Edge Functions/Storage, prompt injection do Gemini, SSRF w proxy Places, sekrety w bundlu, deep linki, supply chain (postinstall, typosquatting, dryf lockfile), szukanie niezgłoszonych błędów („0-day”) we własnym kodzie i w sposobie użycia zależności, plus znane CVE. Zostaje read-only, tylko analiza statyczna i lokalny Supabase — **nigdy atak na produkcję ani obce hosty**. Każde znalezisko: ścieżka ataku, dowód, wpływ, EXISTS / NOT AFFECTED / UNKNOWN. Model zostaje opus 5.5 low (learned rule).
- [x] A6. Odchudzić definicje agentów (~5 KB → ≤2,5 KB; bez powtarzania CLAUDE.md, które i tak dostają).
- [x] A7. CLAUDE.md 14,6 KB → ~5 KB: wywalić „Engineering principles” (są w `docs/development/rules.md`), tabela agentów → 1 linia z linkiem, router skrócony, learned rules bez duplikatów. Twarde reguły (TDD, approval gate, Zod, polski, money/RLS) zostają. **Nowa reguła (Kacper, 2026-12-14):** po każdym kroku (verifier PASS → commit) `git push` brancha do origin — branch zadania, nigdy `main`. Ta sama reguła w `docs/development/git-workflow.md`, `GEMINI.md`/`AGENTS.md` i definicjach backend/frontend, jeśli same commitują.
- [x] A8. (jeśli D6) `.claude/settings.json`: `enabledPlugins` false dla superpowers i mattpocock-skills.
- [x] A9. Pamięć: zaktualizować `impl-agents-opus-low` (frontend = Sonnet medium), usunąć wzmianki o task-plannerze.
- [ ] A10. Verifier (Haiku) → commit → PR.

### B. Jeden folder Travelo (bez kodu)
- [x] B1. Backup: `git diff` każdego brudnego worktree + patch z expo58 → `C:\Users\Baxton\Developer\travelo-backup\`.
- [x] B2. (D1) push branchy z unikalną pracą na GitHub.
- [x] B3. `git worktree remove` dla wszystkich worktree poza `Travelo` (w tym 3 foldery-siostry, Antigravity, `C:/t*`), `git worktree prune`, skasować lokalne branche już zmergowane.
- [x] B4. Skasować 6 zmergowanych branchy zdalnych na GitHubie.
- [x] B5. Fast-forward lokalnego `main` do `origin/main`. Bieżący branch scroll-fix zostaje nietknięty (po swoim zakończeniu musi wciągnąć `main`).

## Weryfikacja
- `git worktree list` → 1 wpis (+ tymczasowy z A do czasu PR). `ls Developer` → tylko `Travelo` (+ backup).
- Każdy usunięty branch z unikalną pracą istnieje na GitHubie (D1) lub w backupie.
- Nowa sesja: `/context` pokazuje mniejszy narzut (CLAUDE.md, skille).
- `pnpm typecheck`, `pnpm lint`, testy — bez zmian w `src/`, więc tylko potwierdzenie.

## Ryzyka
- Usunięcie worktree z niezacommitowaną pracą jest nieodwracalne → dlatego B1 przed B3.
- Sonnet na frontendzie może częściej oblewać verifier → jeśli tak, wracamy do Opus low dla trudnych kroków.
- Wyłączenie superpowers zmienia zachowanie sesji (brak brainstorming/TDD skilli z pluginu; projektowe zostają).

## Dziennik postępu
- 2026-12-14 — A1–A9 zrobione w `chore/harness-token-diet` (tymczasowy worktree). Lustra `.codex/agents` i `.agents/agents` wygenerowane z `.claude/agents`. Agenci ~43 KB → ~27 KB, CLAUDE.md 14,6 KB → 6,3 KB, skills.md 12 KB → 5,4 KB, subagents.md 15,6 KB → 6,6 KB. Dodana reguła: po PR-ze usuwamy worktree i lokalny branch (do potwierdzenia przez Kacpra). Verifier (Haiku): **PASS**. Uwagi do decyzji Kacpra: w `skills-lock.json` 7 starszych wpisów bez folderu (było tak już na `main`), `ui-design-critic` bez wpisu; pluginy `better-ui` / `better-interface` są w sesji, ale nie w `installed_plugins.json` — dostępność do sprawdzenia.
- 2026-12-14 — B1 backup → `C:\Users\Baxton\Developer\travelo-backup\` (patch + status + nieśledzone pliki każdego brudnego worktree). B2: 17 branchy z unikalną pracą wypchniętych na GitHub.
- 2026-12-14 — B3: wszystkie worktree poza `Travelo` usunięte (Windows wymagał kasowania z prefiksem `\\?\` przez długie ścieżki w `node_modules`); 107 zmergowanych lokalnych branchy skasowanych. B4: 5 zmergowanych branchy zdalnych skasowanych (było 5, nie 6). B5: lokalny `main` = `origin/main` (519ec4d). PR #65 otwarty. Końcowy verifier (Sonnet 5.5, medium) + CodeRabbit (82 pliki, 12 uwag): **PASS**, brak potwierdzonych critical/major. Poprawione 2 regresje z odchudzania: tester znów może kasować dane, gdy brief na to pozwala; w cve-auditor „dev-only” tylko bez ekspozycji (skrypty instalacyjne się liczą). Pozostałe (choreograph/apple-design są webowe, zewnętrzne skille) — bez zmian.
