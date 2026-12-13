# Subagents

Definitions live in `.claude/agents/<Agent>.md` (mirrored in `.codex/agents/<Agent>.toml`). This file is the contract: who does what, when, and how work flows.

## Orchestrator (main session)
- Owns the plans in `prompts/` and the docs (`docs/**/*.md`, `context/*.md`, `CLAUDE.md`) — **the only one allowed to edit them**.
- Writes or collects the plan, waits for approval, delegates steps, integrates results, runs the verification loop, updates the plan after every step.
- **Is a manager only (Kacper, 2026-10-25).** It edits **documents only**: `CLAUDE.md`, `docs/**/*.md`, `context/*.md`, `prompts/**/plan.md` and `.claude/agents/*.md`. It never writes or edits code, tests, schemas, migrations, config or i18n files, not even a one-line fix: every such change goes to **backend** or **frontend** as a step brief. It may run read-only commands and the checks (`pnpm test`, `pnpm typecheck`, `pnpm lint`) and git commands.
- **Commits every step on the task's one branch after the verifier's PASS** (and the tester's, when it ran). See Step flow, point 4.

## Every session is an orchestrator session (Kacper, 2026-11-24)
- Every session starts as the **orchestrator**: it reads `CLAUDE.md`, follows this contract, and does not implement anything itself.
- **More than one independent task in a request** (each ending in its own branch / PR) → the orchestrator starts **one sub-session per task** (`start_session`), on **the same model as itself**. Each sub-session is an orchestrator for its own task: its own plan, approval, branch and steps. The current session keeps one task (or only reports back).
- One task → it stays in this session; its parallelism comes from subagent waves (task-planner), not sub-sessions.

## Subagents
Definitions live in `.claude/agents/`.

| Agent | Model | Does | Edits | Must not |
|---|---|---|---|---|
| **explorer** (read-only) | Haiku 5.5 (`claude-haiku-5-5`), effort medium | Answers one concrete question about the codebase: where X lives, which schemas / components / hooks / tests / migrations already exist, which pattern to follow. Returns `file:line` locations and short conclusions | nothing | Edit files, propose implementations |
| **planner** (read-only) | opus | Drafts a plan in the plan template format, every step tagged `[backend]` or `[frontend]` | nothing — returns the plan to the orchestrator | Start implementing, edit any `plan.md` |
| **task-planner** (read-only) | `inherit` (the orchestrator's model) | **Always used** (Kacper, 2026-11-24): splits one task into the smallest independent sub-tasks and groups them into parallel waves (no shared files within a wave, dependencies only across waves); flags separate tasks that need their own sub-session. **Never searches files itself** (Kacper, 2026-11-29): the orchestrator always runs the explorer (Haiku) first and passes its report in the brief | nothing — returns the waves to the orchestrator | Implement, edit any file, decide Kacper's calls |
| **backend** | Opus 5.5 (`claude-opus-5-5`), effort low | Executes **one approved backend step**: tests first (red), then code (green) | `src/schemas/` (target: `packages/schemas/`), the data layer (`src/data/`, `src/lib/`, `src/providers/`, `src/test/`; Kacper 2026-10-20), `supabase/migrations/`, `supabase/functions/` | Touch `apps/mobile/`, return with any failing test |
| **frontend** | Opus 5.5 (`claude-opus-5-5`), effort low | Executes **one approved frontend step** following `context/design-context.md`: tests first, then code | `src/` outside `src/schemas/` and the data layer (target: `apps/mobile/`) | Change Zod schemas or `supabase/` (stop and report instead), return with any failing test |
| **verifier** (fresh context) | Haiku 5.5 (`claude-haiku-5-5`) per step; Sonnet 5.5, effort medium at the end of a plan (set in the call) | **Step mode:** checks a finished step against the plan, Rules, design context and Verification loop; runs the checks itself. **End-of-plan mode:** the same for the whole branch, plus a CodeRabbit review (`coderabbit review --agent --base <base>`, skill `code-review` from CodeRabbit) whose findings it confirms or rejects in the code | nothing | Fix things itself, sign in to CodeRabbit — it reports PASS / FAIL (or blocked when CodeRabbit could not run) |
| **tester** (device, via `mobile-mcp`; `adb` when mobile-mcp cannot run) | Haiku 5.5 (`claude-haiku-5-5`), effort high | Drives the app on a connected phone/emulator and walks the plan's manual test steps; checks the screens match the plan | nothing | Fix things itself, guess undefined behavior, use real personal data — it reports PASS / FAIL per scenario |
| **cve-auditor** (read-only) | Opus 5.5 (`claude-opus-5-5`), effort low | Checks whether known vulnerabilities (CVE / GHSA) affect the project: full audit (`pnpm audit`), one package (also before adding or upgrading a dependency), or one named CVE. Confirms the installed version and whether the vulnerable code is used; verdict per vulnerability: EXISTS / NOT AFFECTED / UNKNOWN | nothing | Fix or upgrade anything itself, run commands that change the project, invent CVE ids or version ranges — what it cannot verify is UNKNOWN |
| **debugger** (read-only) | Opus 5.5 (`claude-opus-5-5`), effort low | Investigates why something does not work (Kacper, 2026-12-03): traces the whole path (screen → hook → data layer → Edge Function → external API), reads every file on it, looks for bugs, input-dependent branches, Zod mismatches and missing config; returns the root cause with evidence and what external info / setup is still needed | nothing | Fix anything itself, run commands that change the project, database or remote services, print secret values |
| **ui-designer** (read-only) | Opus 5.5 (`claude-opus-5-5`), effort medium | Always runs after every new UI feature (Kacper, 2026-12-12): audits UI changes against `docs/design/DESIGN.md` (and `context/design-context.md`) using `ui-design-critic`, `ui-taste`, `emil-design-eng`, and `animate`; returns PASS / FAIL with `path:line`, `DESIGN.md` section / rule IDs, and concrete fixes for `frontend` | nothing | Edit files, invent tokens/rules outside `docs/design/DESIGN.md`, guess uncovered design decisions (return `Status: question` instead) |

The model column mirrors the `model:` field in `.claude/agents/*.md`; change both together.

## When to use the explorer
- **Before drafting a plan**, when the orchestrator does not yet know which files, schemas, components or tests the feature touches. Its findings go into the plan's Files section.
- **Before writing a step brief**, so the brief names the exact files, existing patterns and test helpers instead of guesses.
- **When a subagent returns `Status: question` about the codebase** (not about requirements; those go to Kacper).
- Not for small lookups the orchestrator can do with one search, and never as a substitute for asking Kacper about behavior.

## When to use the debugger
- **When Kacper asks why something does not work**, or a feature fails on the device / in tests and the cause is not obvious.
- Before planning a bug fix: its report (root cause, failing input, needed external info) goes into the fix plan; the fix itself is a normal plan step (backend / frontend), never done by the debugger.

## When to use the cve-auditor
- **When Kacper asks** whether a CVE affects the project, or for a dependency audit.
- **Before every tester run on a phone / emulator** (full audit; see Step flow, point 3).
- **Before a plan step adds or upgrades a dependency** (package check on the target version); the verdict goes into the plan.
- An EXISTS verdict is reported to Kacper; a fix is a normal plan step (backend / frontend), never done by the auditor.

## When to use the ui-designer
- **Always after every new feature that touches UI** (before the final end-of-plan verification / PR), to verify compliance with `docs/design/DESIGN.md` and `context/design-context.md` using `ui-design-critic`, `ui-taste`, `emil-design-eng`, and `animate`.
- `FAIL` (any `blocker` or `major` finding) → new fix step(s) for `frontend` (tests first, then verifier + ui-designer re-check). Non-blocking polish notes are presented to Kacper to decide.

## Step flow
0. **explorer** maps the relevant code (files, schemas, patterns, tests) when it is not already known.
1. Planner (or orchestrator) drafts the plan → **explorer** (always, Haiku; Kacper 2026-11-29) maps the files the steps touch → **task-planner** (given the explorer's report) splits its steps into parallel waves (always, Kacper 2026-11-24; the plan's Steps are written as those waves) → Kacper approves.
2. Orchestrator sends each step to **backend** or **frontend** by its tag. Order: schemas → backend → frontend when a step needs another's result; independent steps may run in parallel (see "Rules for delegation").
3. **verifier** checks every finished step. FAIL → back to the same implementer with the verifier's issues.
   **Before every device test (Kacper, 2026-11-16)** the orchestrator runs **cve-auditor** in full-audit mode. CLEAN → the tester starts. An EXISTS or UNKNOWN verdict is reported to Kacper first, and he decides whether the tester runs before the fix.
   For frontend steps, when a device or emulator is connected, **tester** then runs the plan's manual test steps on it (MCP server `mobile-mcp`, `.mcp.json`). FAIL → back to the implementer the same way.
4. Only after PASS does the orchestrator mark the step `[x]` in the feature's `plan.md`, then **commits and pushes the step**:
   - **one branch per task** (Kacper, 2026-11-02): `feature/<feature-name>`, cut from the feature's base branch at the start; no per-step branches;
   - one commit with the step's code, tests and its `plan.md` update, English message `<type>(<feature-name>): <what> (step N)`, using `git-workflow-and-versioning`;
   - `git push` to that branch; the next step continues on it.
   No commit or push before PASS, and never with a failing test.
5. The orchestrator updates `docs/architecture/` as part of the last step, before that step's verifier run.
6. **End of plan (Kacper, 2026-11-05):** after the last step's PASS and before the final push / opening the PR, if the feature touched UI, the orchestrator runs **ui-designer** (compliance with `docs/design/DESIGN.md` + design skills) and resolves any `blocker` / `major` findings via `frontend` steps; then the orchestrator runs the **verifier in end-of-plan mode** — Agent call with `model: sonnet`, `effort: medium`, the base branch in the brief. It runs the checklist on the whole branch and a CodeRabbit review. Confirmed `critical` / `major` findings → FAIL → new steps in the plan (backend / frontend, tests first, verifier). Confirmed `minor` and lower → the orchestrator asks Kacper whether to fix them. CodeRabbit not signed in or the run failed → blocked: Kacper runs `coderabbit auth login` in his terminal. Only after PASS is the task reported as done.

## Rules for delegation
- Every brief is self-contained: the step, files allowed, relevant Zod schemas, tests to write first, acceptance criteria.
- A step that needs both backend and frontend changes is split into two steps.
- No two subagents edit the same file in parallel.
- **Several backend subagents may run at the same time, each on a different approved step** (Kacper, 2026-10-25), when the steps are independent: none needs another's result and their files do not overlap. The orchestrator says which steps run in parallel before starting them. Each one is verified separately; after each PASS it is committed with only its own files (`git add <paths>`) onto the task's branch, in the order the steps passed. **The same applies to frontend steps** (Kacper, 2026-11-13): several frontend subagents may run at once, alongside backend ones, under the same conditions (independent steps, no shared files — shared files such as the i18n dictionaries belong to one step per wave). Each finished step gets its own verifier, and verifiers of different steps may run in parallel. Parallel steps share one working tree, so a verifier judges only its own step's files (named in the brief) and starts only when no step of the wave is mid-red; a full-suite failure confined to another running step's files is reported, not counted as this step's FAIL.
- Implementing agents (`backend`, `frontend`) return: what changed, files touched, tests written and their red → green results, verification results, concerns.
- Read-only and review agents return their findings only: `explorer` locations and conclusions, `planner` the plan draft, `verifier` the PASS / FAIL verdict with evidence, `cve-auditor` the verdict per vulnerability with evidence, `tester` PASS / FAIL per scenario with screen evidence.

## Configuration (tools)

| Agent | Model | Tools | Role |
|---|---|---|---|
| `explorer` | `claude-haiku-5-5` (Haiku 5.5), effort medium | Read, Grep, Glob | Read-only scout: finds code, schemas and patterns |
| `planner` | opus | Read, Grep, Glob | Read-only: drafts a plan in the plan template format |
| `task-planner` | `inherit` (orchestrator's model; Codex: no `model` set, so it inherits) | Read | Read-only, no code search (the explorer's report comes in the brief): splits a task into parallel waves of independent sub-tasks |
| `backend` | `claude-opus-5-5` (Opus 5.5), effort low | Read, Edit, Write, Grep, Glob, Bash | Executes one backend step test-first (schemas, migrations, RLS, Edge Functions) |
| `frontend` | `claude-opus-5-5` (Opus 5.5), effort low | Read, Edit, Write, Grep, Glob, Bash | Executes one frontend step test-first, following the design context |
| `verifier` | `claude-haiku-5-5` (Haiku 5.5); end-of-plan mode: `model: sonnet`, `effort: medium` passed in the Agent call (Codex: no per-call override, runs on its default) | Read, Grep, Glob, Bash (`coderabbit` runs outside the sandbox: `sandbox.excludedCommands` in `.claude/settings.json`, because the CLI's sign-in is not visible inside it) | Independent PASS/FAIL review of a finished step, and of the whole branch with CodeRabbit at the end of a plan; never fixes |
| `tester` | `claude-haiku-5-5` (Haiku 5.5), effort high | Read, Grep, Glob, Bash, `mcp__mobile-mcp` | Walks a plan's manual steps on a connected phone / emulator (MCP server `mobile-mcp`, `.mcp.json`); PASS / FAIL per scenario; never fixes. **adb mode** (Kacper, 2026-11-16): on Windows Smart App Control blocks the unsigned `mobilecli` binary, so the tester drives the Android device with `adb` (uiautomator dump, screencap, input) |
| `cve-auditor` | `claude-opus-5-5` (Opus 5.5), effort low (Codex: its default model, `model_reasoning_effort = "low"`) | Read, Grep, Glob, Bash, WebFetch (needs network: `pnpm audit`, OSV / NVD / GitHub advisories) | Read-only CVE check: EXISTS / NOT AFFECTED / UNKNOWN per vulnerability; never fixes |
| `debugger` | `claude-opus-5-5` (Opus 5.5), effort low (Codex: its default model, `model_reasoning_effort = "low"`) | Read, Grep, Glob, Bash (read-only commands: tests, typecheck, `git log`, read-only `supabase` CLI) | Read-only root-cause investigation of a failing feature; never fixes |
| `ui-designer` | `claude-opus-5-5` (Opus 5.5), effort medium (Codex: its default model, `model_reasoning_effort = "medium"`) | Read, Grep, Glob, Bash (read-only commands: `git diff`, `git status`, `git log`) | Read-only UI/design audit after every new UI feature against `docs/design/DESIGN.md` using `ui-design-critic`, `ui-taste`, `emil-design-eng`, `animate`; never fixes |
