# Skills

Project skills live in `.agents/skills/`; `.claude/skills` is a symlink to it. Update `skills-lock.json` when skills change. On Windows, enable Developer Mode and run `git config core.symlinks true`, then `git checkout -- .claude/skills`; otherwise the symlink is a plain file and Claude Code sees no skills. Before work a skill covers, load it, follow it, and say which one you use. Pruned to the skills actually used (Kacper, 2026-12-14).

## Precedence
**Kacper's current message → `CLAUDE.md` → `context/design-context.md` → skills.** A skill never overrides the TDD loop, the approval gate, Zod as the single source of truth or the design tokens; on conflict follow the project rules and tell Kacper.

## Which skill when

| Skill | Use it when | Used by |
|---|---|---|
| `grill-me` | A task or idea is vague: interview Kacper (Polish, one question at a time) **before** the plan | orchestrator |
| `domain-modeling` | Adding / changing entities, relations or business rules, before the Zod step | planner, backend |
| `incremental-implementation` | Executing a step: thin slices, one coherent diff | backend, frontend |
| `test-driven-development` | Every step with behavior (red → green → refactor); never relaxes the TDD rule | backend, frontend |
| `javascript-typescript-jest` | Writing / fixing Jest tests; the repo's tests and `jest.setup.ts` win on conflict | backend, frontend |
| `source-driven-development` | Writing against a library where current docs matter (Expo, expo-router, Supabase, TanStack Query, `@google/genai`); cite docs in the progress log | backend, frontend |
| `debugging-and-error-recovery` | A check fails for an unclear reason: root cause first; counts toward "3 attempts → blocked" | backend, frontend, debugger |
| `supabase` | Anything Supabase: Auth, Storage, Edge Functions, RLS, `supabase-js`, CLI | planner, backend |
| `supabase-postgres-best-practices` | Before any Postgres change: tables, indexes, RLS, SQL functions, migrations | backend |
| `security-and-hardening` | Untrusted input, auth, RLS, storage, external APIs, new dependencies, personal data | backend, verifier, cve-auditor |
| `doubt-driven-development` | High-stakes / irreversible work: RLS, auth, migrations, offline sync, deleting data | orchestrator, verifier |
| `code-review-and-quality` | Reviewing a finished step or PR | verifier, orchestrator |
| `code-review` (CodeRabbit) | Verifier end-of-plan mode or Kacper asks; needs the CLI signed in. Not the built-in `/code-review` | verifier, orchestrator |
| `autofix` (CodeRabbit) | Working through CodeRabbit PR threads; each fix still follows approval + TDD + project commit rules, posts / pushes only after Kacper says so | orchestrator |
| `git-workflow-and-versioning` | Committing, branching, PRs | orchestrator |
| `documentation-and-adrs` | Recording a decision → `plan.md` + `docs/architecture/decisions.md` (separate ADR only on request) | orchestrator |
| `expo-upgrade` | Expo SDK upgrade / dependency mismatches. Cache-clearing and `@expo/agent-cli feedback` only with Kacper's OK; prebuild / bare sections do not apply (CNG) | orchestrator, planner |
| `frontend-ui-engineering` | Building screens / components: a11y, states, responsive layout | frontend |
| `frontend-design` | Visual direction / hierarchy of a new screen | frontend, ui-critic |
| `ui-design-critic` | Building, restyling or auditing UI: max 5 findings with rule IDs, mapped to Alpine Origin tokens | frontend, ui-critic |
| `ui-taste` | Visual polish review of a finished screen | frontend |
| `emil-design-eng` | Interaction details: press states, sheet / popover origin, transitions (no web-only hover / clip-path) | frontend, ui-critic |
| `animate` | Adding or changing an animation; translate to Reanimated with motion tokens only | frontend, ui-critic |
| `choreograph` | Several elements animating together (enter / exit sequences, staggers) | frontend, ui-critic |
| `apple-design` | Gestures, springs, drag / swipe / sheets, interruptible transitions, materials, reduced motion; translate to Reanimated / Gesture Handler | frontend, ui-critic |
| `better-interface:better-interface`, `better-ui:better-ui` | User-level plugins (not in the repo): whole-screen review; surfaces, radii, shadows, icons | ui-critic |

## Rules
- **Design skills are subordinate to `context/design-context.md`**: no new colors, fonts, spacing or visual rules; no answer there → ask Kacper. Web-only advice is translated to React Native or dropped.
- **Skills are declared in the plan** (Skills section, each step names its skill or "none"); `grill-me` is the exception (runs before the plan; its outcome goes into the plan). A skill not in the approved plan → update the plan and get approval. Skill output is input to the plan, never a separate spec / task / ADR file.
- Subagents use only the skills listed for them; another one needed → `Status: question`.
- Do not install or add skills without asking Kacper.

## Sources
`grill-me`, `domain-modeling` — mattpocock/skills · `frontend-design` — anthropics/skills · `ui-taste` — uizze.sh · `ui-design-critic` — project-local (2026-12-02) · `animate`, `emil-design-eng`, `apple-design`, `choreograph` — emilkowalski/skills · workflow skills — addyosmani/agent-skills · `supabase*` — supabase/agent-skills · `javascript-typescript-jest` — github/awesome-copilot · `expo-upgrade` — expo/skills · `code-review`, `autofix` — coderabbitai/skills. Upstream skills are copied into `.agents/skills/` (not linked to their sources).
