# Handoff for a new session (temporary; Kacper will delete it)

Paste the block below into a new Claude Code session after `git fetch`, `pnpm install` and copying `.env`.

```
Kontynuuj zadanie ticket-import-gaps (gałąź feature/ticket-import-gaps, plan prompts/ticket-import-gaps/plan.md, zaakceptowany). Przeczytaj plan razem z dziennikiem postępu: kroki 1–5 oraz 4b–4e są zrobione, zacommitowane i wypchnięte. Ostatni pełny zestaw: 294/294 zestawy, 6211 testów. Verifier na koniec planu z CodeRabbit dał PASS, ale poprawki 4d i 4e powstały później i CodeRabbit ich nie widział.

Do zrobienia, w tej kolejności:
1. Sprawdź gałąź: git checkout feature/ticket-import-gaps, potem pnpm typecheck, pnpm lint i pełne testy (pnpm jest --forceExit --maxWorkers=2).
2. Jeśli CodeRabbit CLI jest zainstalowane i zalogowane, puść verifiera w trybie końca planu (model sonnet, effort medium) tylko z przeglądem CodeRabbit całej gałęzi względem origin/main. Jeśli nie jest, powiedz mi, co mam zainstalować.
3. Test na telefonie: zrobię build EAS preview. Jeśli mobile-mcp działa, puść testera ze scenariuszami z planu. Jeśli nie, daj mi listę scenariuszy do ręcznego przejścia:
   - import pliku PDF, PNG i HEIC z arkusza Lotów;
   - bilet z samymi duplikatami;
   - offline;
   - zerwanie sieci przy zapisie;
   - podróż bez lotów;
   - konto znajomego;
   - import i skan w kreatorze z pytaniem o aparat;
   - obraz 20000×20000.
4. Po moim PASS z telefonu otwórz PR feature/ticket-import-gaps → main.
5. PR #109 (chore/coderabbit-config, .coderabbit.yaml) czeka na mój merge. Nie merguj go sam.
6. Po zmergowaniu PR biletów pomóż mi wdrożyć Edge Function extract-ticket z tego komputera: Docker musi być uruchomiony, `pnpm exec supabase functions deploy extract-ticket --project-ref hwsqdlxojllclbwlhuwb`, BEZ `--use-api`, bo bez Dockera wasm nie trafia do paczki. Potem sprawdź, czy wersja wzrosła z 8 na 9, i popraw wpis w docs/architecture/backend.md.
7. Po mergach usuń lokalne gałęzie i worktree tych zadań.
```
