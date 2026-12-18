# Zadanie: repo-cleanup
Status: w trakcie (zaakceptowany 2026-12-18)

## Zrozumienie i założenia
Usuwamy z drzewa roboczego zduplikowane configi AI, nieużywane assety Expo i surowe pliki logo. Zero zmian w kodzie produkcyjnym i testach. Gotowe = pliki usunięte/zsymlinkowane, `pnpm test`, `pnpm typecheck`, `pnpm lint` zielone, docs zgodne ze stanem.

Fakty zebrane na `origin/main` (4c4e1c8):
- Całe repo: 1211 plików, 35.3 MB. Największy balast to `docs/design` (~14 MB) i `docs/screenshots` (5.7 MB): **poza zakresem tego zadania**.
- `.agents/agents` vs `.claude/agents`: treść identyczna, różni się tylko frontmatter (Antigravity: `model: pro`, `tools: [read_file…]`; Claude: `tools`, `model`, `effort`). Symlink zepsułby subagentów Claude.
- `.agents/skills` vs `.claude/skills`: te same 25 skilli, 6 plików się różni; we wszystkich 6 wersja `.agents/` jest nowsza (commit 2026-12-02/14 vs 2026-10/11) i pełniejsza.
- `design/` zawiera tylko `design/logo/`; testy (`src/__tests__/app-config.test.ts`) czytają wyłącznie `design/logo/kit/alpine/`. `docs/architecture/overview.md:52` błędnie podaje `kit/expo/` (kod wygrywa).
- `assets/covers/` jest używany (CoverImage, CoverPicker, testy). `assets/template-images/` jest tylko źródłem `scripts/build-covers.ps1`.
- Boilerplate Expo w `assets/images/` bez żadnej referencji: `expo-badge.png`, `expo-badge-white.png`, `expo-logo.png`, `logo-glow.png`, `react-logo{,@2x,@3x}.png`, `tutorial-web.png`, `tabIcons/` (6 plików).

Decyzje Kacpra (2026-12-18):
- `.claude/agents` zostaje osobno (źródło prawdy dla Claude); symlink tylko dla skilli.
- `.codex/` usunąć.
- `design/`: usunąć teraz wszystko poza `design/logo/kit/alpine/` (historia git zostaje, więc pliki są odzyskiwalne).
- Usunąć `assets/template-images/` i `scripts/build-covers.ps1`; bez konwersji do webp.

## Podejście
`git rm` + jeden symlink katalogu `.claude/skills -> ../.agents/skills`, potem poprawki docs. Odrzucone: skrypt sync (więcej kodu do utrzymania bez zysku przy jednym symlinku).
Kroki nie zmieniają kodu ani testów, więc wykonuje je orkiestrator (tylko `git rm`, symlink, docs); suite pilnuje, że nic się nie zepsuło. Bez przepisywania historii i force-pusha.

## Struktury danych (Zod)
Brak zmian.

## Testy
Brak nowych testów (brak nowego zachowania). Istniejący `app-config.test.ts` i testy okładek potwierdzają, że referencjonowane pliki zostały.

## Pliki
- Usunięte: `.claude/skills/**` (zastąpione symlinkiem), `.codex/**`, `design/**` poza `design/logo/kit/alpine/`, 14 plików boilerplate w `assets/images/`, `assets/template-images/**`, `scripts/build-covers.ps1`.
- Zmienione: `CLAUDE.md` (l. 40), `GEMINI.md` (l. 9), `docs/agents/subagents.md` (l. 3), `docs/architecture/overview.md` (l. 47, 52, 72), `docs/architecture/known-limitations.md` (l. 119).

## Skille
Brak.

## Kroki
- [x] 1. **Configi AI** — `.claude/skills` -> symlink do `../.agents/skills`; `git rm -r .codex`; docs: usunąć wzmianki o `.codex/`, dopisać, że skille żyją w `.agents/skills`. Commit `chore(repo-cleanup): single source for skills, drop .codex (step 1)`. (−109 plików, ~0.5 MB)
  Rozwiązane diffy (wygrywa `.agents/`):
  - `apple-design`: nowszy tekst startowy („start on the request”), +4 linie stopki.
  - `autofix`: Step 0 czyta `AGENTS.md`/`GEMINI.md`/`CLAUDE.md` + reguły Travelo (approval gate, TDD).
  - `documentation-and-adrs`: lista rules files rozszerzona o `AGENTS.md`/`GEMINI.md`.
  - `doubt-driven-development`: odwołania do `docs/agents/subagents.md` zamiast nieistniejących `references/`; przykład dla Antigravity zamiast Claude Code.
  - `grill-me`: pełna treść 31 linii zamiast 7-liniowego stuba; traci `disable-model-invocation: true` (opis mówi „only when explicitly invoked”).
  - `ui-taste`: opis dopisuje Google Antigravity.
- [x] 2. **design/** — `git rm` wszystkiego poza `design/logo/kit/alpine/`; `overview.md:52` -> `kit/alpine/`. Commit `chore(repo-cleanup): drop unreferenced logo sources (step 2)`. (−109 plików, ~2.4 MB)
- [x] 3. **assets/** — `git rm` 14 plików boilerplate, `assets/template-images/`, `scripts/build-covers.ps1`; usunąć `overview.md:72` i wpis `known-limitations.md:119`. Commit `chore(repo-cleanup): drop Expo boilerplate and cover sources (step 3)`. (−24 pliki, ~3.1 MB)

Po każdym kroku: `pnpm test`, `pnpm typecheck`, `pnpm lint` zielone -> commit -> push. Na końcu verifier, potem usunięcie tego planu.

Szacowany efekt: −242 pliki, ~6.0 MB z drzewa roboczego. Rozmiar `.git` się nie zmniejszy (bez przepisywania historii).

## Weryfikacja
- Każdy krok: pełny suite + typecheck + lint; `git grep` na usunięte ścieżki (poza historią) zwraca 0 trafień w kodzie i docs.
- Krok 1: `ls .claude/skills/` pokazuje 25 skilli przez symlink.
- Koniec: verifier (cały branch + CodeRabbit).

## Ryzyka i otwarte pytania
- Symlinki na Windows: Kacper pracuje też na Windows i włączy symlinki (decyzja 2026-12-18); wymaganie i krok naprawczy opisane w `docs/agents/skills.md` i `decisions.md`.
- `grill-me` traci `disable-model-invocation`: Claude może go sam proponować.
- Lokalnie nieśledzony `.claude/worktrees/` (1.1 GB) nie jest w gicie i zostaje nietknięty.

## Dziennik postępu
- Krok 1: symlink `.claude/skills -> ../.agents/skills` (25 skilli), `.codex/` usunięty; poprawione `CLAUDE.md`, `GEMINI.md`, `docs/agents/subagents.md`, `docs/agents/skills.md` (nie było w planie: też mówił o kopiach), `docs/architecture/overview.md`. typecheck 0, lint 0, testy 294/294 suites, 6221/6221.
- Krok 2: usunięte 109 plików z `design/logo/` (zostaje 20 plików `kit/alpine/`), `overview.md:52` -> `kit/alpine/`. typecheck 0, lint 0, testy 294/294, 6221/6221.
- Krok 3: usunięte 14 plików boilerplate z `assets/images/`, `assets/template-images/` (9), `scripts/build-covers.ps1`; `overview.md` (l. 52 i 72), `known-limitations.md:119`. typecheck 0, lint 0, testy 294/294, 6221/6221.
- Verifier #1: FAIL (symlink na Windows bez udokumentowanej decyzji). Poprawka: decyzja Kacpra zapisana, `docs/agents/skills.md` (wymaganie Windows, zdanie „no symlinks” przeredagowane), wpis w `decisions.md`.
