# Subagents

Definitions live in `.claude/agents/<Agent>.md`, mirrored in `.codex/agents/<Agent>.toml` and `.agents/agents/<name>.md` (Antigravity). Change all three together; the model column below mirrors the `model:` field.

## Orchestrator (main session)
- **Manager only (Kacper, 2026-10-25).** The only one who edits `prompts/`, `docs/`, `context/`, `CLAUDE.md` and `.claude/agents/`. Never writes code, tests, schemas, migrations, config or i18n — not even one line; that goes to **backend** / **frontend** as a step brief. May run read-only commands, the checks (`pnpm test`, `typecheck`, `lint`) and git.
- **Every session is an orchestrator session (Kacper, 2026-11-24).** More than one independent task in a request (each its own branch / PR) → one sub-session per task (`start_session`, same model); one task stays here and gets its parallelism from subagent waves.
- Commits **and pushes** every green step on the task's one branch (Step flow, point 4).

## Agents

| Agent | Model | Does | Edits | Must not |
|---|---|---|---|---|
| **explorer** | Haiku 5.5, effort medium | Answers one concrete question: where X lives, which schemas / components / tests / patterns exist; `file:line` + short conclusions | nothing | Edit, propose implementations |
| **planner** | Opus 5.5, effort low | Drafts a plan in the plan template, steps tagged `[backend]` / `[frontend]` | nothing (returns the draft) | Implement, edit `plan.md` |
| **backend** | Opus 5.5, effort low | One approved backend step, test-first | `src/schemas/`, `src/data/`, `src/lib/`, `src/providers/`, `src/test/` (Kacper 2026-10-20), `supabase/migrations/`, `supabase/functions/` | Touch UI code, return with a failing test |
| **frontend** | Sonnet 5.5, effort medium (Kacper, 2026-12-14) | One approved frontend step, test-first, per `context/design-context.md` | `src/` outside schemas and the data layer | Change schemas / data layer / `supabase/` (report instead), return with a failing test |
| **verifier** | Sonnet 5.5, effort medium | Once, at the end of the plan (Kacper, 2026-12-17): whole branch, all checks + CodeRabbit review (`coderabbit` runs outside the sandbox, `.claude/settings.json`). On PASS marks the plan finished | only the plan's `plan.md` (status, its own step, log), only on PASS | Fix code, sign in to CodeRabbit, mark a plan finished on FAIL / blocked |
| **tester** | Haiku 5.5, effort medium | Walks the plan's manual steps on a device via `mobile-mcp`; **adb mode** when Smart App Control blocks `mobilecli` (Kacper, 2026-11-16) | nothing | Fix, guess undefined behavior, use real personal data |
| **cve-auditor** | Opus 5.5, effort low | **Attacker mindset (Kacper, 2026-12-14):** exploitable paths in our code (RLS / IDOR, Auth, Edge Functions, Storage, SSRF, prompt injection, secrets, deep links) and dependencies (CVEs, unreported risky API use, supply chain). Static + local only. Verdict per finding EXISTS / NOT AFFECTED / UNKNOWN. Runs before every tester run, before adding / upgrading a dependency, and on request | nothing | Fix, change the project, attack production or third-party hosts, invent CVEs |
| **debugger** | Opus 5.5, effort low | Why X does not work (Kacper, 2026-12-03): traces screen → hook → data layer → Edge Function → external API; root cause with evidence + needed external info. Its report feeds a fix plan | nothing | Fix, change project / DB / remote services, print secrets |
| **ui-critic** | Sonnet 5.5, effort medium (Kacper, 2026-12-14; replaces ui-designer) | After every feature that touches UI: judges it against `docs/design/DESIGN.md` + `context/design-context.md`, loading only the matching skills of: apple-design, frontend-design, better-interface, better-ui, emil-design-eng, ui-design-critic, animate, choreograph. PASS / FAIL, max 5 findings | nothing | Edit, invent tokens / rules, guess uncovered design decisions (`Status: question`) |

## When to use the explorer
- Before drafting a plan, when the touched files, schemas, components or tests are not known yet (findings go into the plan's Files section).
- Before writing a step brief, so it names exact files, patterns and test helpers.
- When a subagent returns `Status: question` about the codebase (requirement questions go to Kacper).
- Every file / PNG read the orchestrator needs goes through it (Haiku, medium); not a substitute for asking Kacper.

## Step flow
1. Planner (or orchestrator) drafts the plan → **explorer** maps the files the steps touch → the orchestrator groups independent steps into parallel waves (no shared files within a wave) → Kacper approves.
2. Each step goes to **backend** or **frontend** by its tag. Order: schemas → backend → frontend when a step needs another's result.
3. No verifier per step (Kacper, 2026-12-17). A step is done when the implementer reports red → green and the full suite, typecheck and lint are green; the orchestrator reads the diff. Not green → back to the same implementer.
   Before every device test the orchestrator runs **cve-auditor** (full audit, Kacper 2026-11-16): CLEAN → tester; EXISTS / UNKNOWN → Kacper decides first. Then **tester** runs the plan's manual steps (frontend steps, device connected).
4. Then the orchestrator marks the step `[x]` in `plan.md`, commits (code + tests + plan update, `<type>(<feature>): <what> (step N)`) on the task's **one branch** (Kacper, 2026-11-02) and **pushes it to origin right away** (Kacper, 2026-12-14). Never commit or push with a failing test; never push to `main`.
5. `docs/architecture/` is updated as part of the last step, before the verifier run.
6. End of plan (Kacper, 2026-11-05): if UI changed → **ui-critic**, blocker / major findings become frontend fix steps. Then the plan's one **verifier** run (base branch and plan path in the brief). FAIL → fix only what it found, then run it again. Confirmed critical / major → fix steps; minor → Kacper decides; CodeRabbit not signed in → blocked, Kacper runs `coderabbit auth login`. On PASS the verifier marks the plan finished (`Status: zrobione`), the orchestrator commits that and opens the PR.
7. After the PR is merged, the task's worktree and local branch are removed.

## Rules for delegation
- Every brief is self-contained: step, allowed files, relevant Zod schemas, tests to write first, acceptance criteria. A step needing both backend and frontend is split.
- No two subagents edit the same file in parallel. Independent steps (no shared result, no shared files — e.g. i18n dictionaries belong to one step per wave) may run at once, backend and frontend alike (Kacper, 2026-10-25 / 2026-11-13). Each green step is committed with only its own files (`git add <paths>`).
- Implementers return: changes, files, tests red → green, verification, concerns. Read-only agents return findings only.
