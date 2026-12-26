# Subagents

Definitions live in `.claude/agents/<Agent>.md`, mirrored in `.agents/agents/<name>.md` (Antigravity). Change both together; the model column below mirrors the `model:` field.

## Orchestrator (main session)
- **Manager only (Kacper, 2026-10-25).** The only one who edits `prompts/`, `docs/`, `context/`, `CLAUDE.md` and `.claude/agents/`. Never writes code, tests, schemas, migrations, config or i18n — not even one line; that goes to **backend** / **frontend** as a step brief. May run read-only commands, the checks (`pnpm test`, `typecheck`, `lint`) and git.
- **Every session is an orchestrator session (Kacper, 2026-11-24).** More than one independent task in a request (each its own branch / PR) → one sub-session per task (`start_session`, same model); one task stays here and gets its parallelism from subagent waves.
- Commits **and pushes** every step on the task's one branch after PASS (Step flow, point 4).

## Agents

| Agent | Model | Does | Edits | Must not |
|---|---|---|---|---|
| **explorer** | Haiku 5.5, effort medium | Answers one concrete question: where X lives, which schemas / components / tests / patterns exist; returns only paths, line ranges and a 2–3 sentence summary, no pasted code | nothing | Edit, propose implementations |
| **planner** | Opus 5.5, effort low | Drafts a plan in the plan template, steps tagged `[backend]` / `[frontend]` | nothing (returns the draft) | Implement, edit `plan.md` |
| **backend** | Sonnet 5.6, effort medium (Kacper, 2026-12-22) | One approved backend step, test-first | `src/schemas/`, `src/data/`, `src/lib/`, `src/providers/`, `src/test/` (Kacper 2026-10-20), `supabase/migrations/`, `supabase/functions/` | Touch UI code, return with a failing test |
| **frontend** | Sonnet 5.6, effort medium (Kacper, 2026-12-22) | One approved frontend step, test-first, per `context/design-context.md` | `src/` outside schemas and the data layer | Change schemas / data layer / `supabase/` (report instead), return with a failing test |
| **verifier** | Sonnet 5.6, effort low per step (Kacper, 2026-12-22); effort medium at end of plan (set in the Agent call) | Step mode: checklist + runs the checks. End-of-plan: whole branch + CodeRabbit review (`coderabbit` runs outside the sandbox, `.claude/settings.json`) | nothing | Fix, sign in to CodeRabbit |
| **tester** | Haiku 5.5, effort medium | Walks the plan's manual steps on a device via `mobile-mcp`; **adb mode** when Smart App Control blocks `mobilecli` (Kacper, 2026-11-16) | nothing | Fix, guess undefined behavior, use real personal data |
| **cve-auditor** | Opus 5.5, effort low | **Attacker mindset (Kacper, 2026-12-14):** exploitable paths in our code (RLS / IDOR, Auth, Edge Functions, Storage, SSRF, prompt injection, secrets, deep links) and dependencies (CVEs, unreported risky API use, supply chain). Static + local only. Verdict per finding EXISTS / NOT AFFECTED / UNKNOWN. Runs before every tester run, before adding / upgrading a dependency, and on request | nothing | Fix, change the project, attack production or third-party hosts, invent CVEs |
| **debugger** | Opus 5.5, effort low | Why X does not work (Kacper, 2026-12-03): traces screen → hook → data layer → Edge Function → external API; root cause with evidence + needed external info. Its report feeds a fix plan | nothing | Fix, change project / DB / remote services, print secrets |
| **ui-critic** | Sonnet 5.5, effort medium (Kacper, 2026-12-14; replaces ui-designer) | After every feature that touches UI: judges it against `docs/design/DESIGN.md` + `context/design-context.md`, loading only the matching skills of: apple-design, frontend-design, better-interface, better-ui, emil-design-eng, ui-design-critic, animate, choreograph. PASS / FAIL, max 5 findings | nothing | Edit, invent tokens / rules, guess uncovered design decisions (`Status: question`) |

## When to use the explorer
- Before drafting a plan, when the touched files, schemas, components or tests are not known yet (findings go into the plan's Files section).
- Before writing a step brief, so it names exact files, patterns and test helpers.
- When a subagent returns `Status: question` about the codebase (requirement questions go to Kacper).
- Multi-file repo searches, codebase exploration and session/history lookups go through it; a single known file is read in the main session, to avoid subagent startup overhead. Not a substitute for asking Kacper.

## Step flow
1. Planner (or orchestrator) drafts the plan → **explorer** maps the files the steps touch → the orchestrator groups independent steps into parallel waves (no shared files within a wave) → Kacper approves.
2. Each step goes to **backend** or **frontend** by its tag. Order: schemas → backend → frontend when a step needs another's result.
3. **verifier** checks every finished step; FAIL → back to the same implementer.
   Before every device test the orchestrator runs **cve-auditor** (full audit, Kacper 2026-11-16): CLEAN → tester; EXISTS / UNKNOWN → Kacper decides first. Then **tester** runs the plan's manual steps (frontend steps, device connected).
4. After PASS the orchestrator marks the step `[x]` in `plan.md`, commits (code + tests + plan update, `<type>(<feature>): <what> (step N)`) on the task's **one branch** (Kacper, 2026-11-02) and **pushes it to origin right away** (Kacper, 2026-12-14). Never commit or push before PASS or with a failing test; never push to `main`.
5. `docs/architecture/` is updated as part of the last step, before its verifier run.
6. End of plan (Kacper, 2026-11-05): if UI changed → **ui-critic**, blocker / major findings become frontend fix steps. Then **verifier in end-of-plan mode** (`model: sonnet`, `effort: medium`, base branch in the brief). Confirmed critical / major → new steps; minor → Kacper decides; CodeRabbit not signed in → blocked, Kacper runs `coderabbit auth login`. Only after PASS: PR.
7. After the PR is merged, the task's worktree and local branch are removed.

## Rules for delegation
- Every brief is self-contained: step, allowed files, relevant Zod schemas, tests to write first, acceptance criteria. A step needing both backend and frontend is split.
- No two subagents edit the same file in parallel. Independent steps (no shared result, no shared files — e.g. i18n dictionaries belong to one step per wave) may run at once, backend and frontend alike (Kacper, 2026-10-25 / 2026-11-13). Each gets its own verifier (verifiers may run in parallel and judge only their step's files); each PASS is committed with only its own files (`git add <paths>`) in the order steps passed.
- Implementers return: changes, files, tests red → green, verification, concerns. Read-only agents return findings only.
