# Google Antigravity Rules (Travelo)

Project rules, architecture router, TDD loop, approval gate, and Zod single-source-of-truth rules live in [`CLAUDE.md`](CLAUDE.md). Read [`CLAUDE.md`](CLAUDE.md) and [`docs/development/commands.md`](docs/development/commands.md) first.

This file maps the project's multi-agent harness (`CLAUDE.md`, `docs/agents/subagents.md`, `docs/agents/skills.md`) to **Google Antigravity** native primitives and enforces a **Flash-first quota strategy** so `pro` tokens are reserved for high-leverage reasoning.

## Quota & Session Rules (Anti-Burn)

- **Main orchestrator runs on `flash` (Hydrogen 4):** The orchestrator only plans delegation, reads short summaries, and runs checks/git. Do not run the main manager session on `pro`.
- **Reset the session at phase boundaries:** Never drag one long chat across an entire feature (input tokens compound on every tool call). Start a fresh session and point it to `prompts/<feature>/plan.md`:
  1. Right after Kacper approves `plan.md` (before Step 1).
  2. After every 2-3 completed steps, and before the final review pass.
- **No raw file dumps in main context:** Always route file discovery through `explorer` (`flash`) and pass only exact `path:line` excerpts and relevant Zod schemas to implementers.
- **Keep command logs short:** Only inspect failing test, lint, or typecheck output; do not re-read full passing logs into context.

## Subagents (`.agents/agents/`)

Custom subagents live in `.agents/agents/<name>.md` (synced from `.claude/agents/` via `pnpm sync-agents`). Invoke them via `invoke_subagent`. Never start a `swarm` unless Kacper explicitly invokes `/swarm`.

Roles, boundaries, and step flow live in `.agents/agents/` and `docs/agents/subagents.md`. Use this **Flash-first** mapping in Antigravity (`flash` = Hydrogen 4, `pro` = Gemini 4 Neon):

| Subagent      | Default `Model` | Escalate to `pro` when...                                                                                                                           | Antigravity-specific notes                                                                                                      |
| ------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `explorer`    | `flash`         | Never                                                                                                                                               | For broad codebase searches, you may also invoke the built-in `research` subagent with `Model: "flash"` and the Explorer brief. |
| `tester`      | `flash`         | Never                                                                                                                                               | Uses `mobile-mcp` (`.agents/mcp_config.json`) or `adb` fallback on Windows.                                                     |
| `frontend`    | `flash`         | Step is tagged `[pro]` in plan (complex gestures/state) or fails twice on `flash`.                                                                  | Protected by TDD, TypeScript strict, and `ui-critic`.                                                                           |
| `backend`     | `flash`         | Step is tagged `[pro]` in plan (RLS policies, complex SQL migrations, Edge Functions/Gemini orchestration, offline sync) or fails twice on `flash`. | Protected by TDD, Zod, and typecheck.                                                                                           |
| `ui-critic`   | `flash`         | Never (rules are explicit in `DESIGN.md`).                                                                                                          | Pass only changed UI files and relevant design tokens.                                                                          |
| `verifier`    | `flash`         | CodeRabbit flags a subtle architectural or security issue needing deep analysis.                                                                    | Runs once at the end of the plan (checks + CodeRabbit CLI). On PASS, triggers plan cleanup per `CLAUDE.md`.                     |
| `planner`     | `pro`           | Always `pro`                                                                                                                                        | Runs once per feature. Tags high-risk steps `[pro]` and routine steps `[flash]`.                                                |
| `cve-auditor` | `pro`           | Always `pro`                                                                                                                                        | Runs before device testing and dependency changes (no compiler catches logic/IDOR flaws).                                       |
| `debugger`    | `pro`           | Always `pro`                                                                                                                                        | Root-cause analysis when tests or flows fail in non-obvious ways.                                                               |

### Escalation rule (2-strike cap)

- Default implementation steps (`backend`, `frontend`) run on `Model: "flash"`.
- If `flash` fails to turn a step green after **2 attempts**, stop retrying on `flash` and re-dispatch that single step with `Model: "pro"` using the failure summary (not the raw retry transcript).

### Parallel tasks and independent branches

- **One task, parallel steps:** Run independent `backend` / `frontend` subagents (no overlapping files) via `invoke_subagent` with `Workspace: "inherit"` (same task branch), or `Workspace: "share"` if isolated working trees are needed.
- **More than one independent task** (separate branches/PRs): Spawn one orchestrator subagent per task via `invoke_subagent` with `TypeName: "self"`, `Model: "flash"`, and `Workspace: "share"` (Antigravity equivalent of `start_session`).

## Native Tool Mapping

When project docs or plans refer to Claude/Codex tool names, use Antigravity equivalents:

| Docs / Claude term       | Antigravity tool                                                          |
| ------------------------ | ------------------------------------------------------------------------- |
| `Read`                   | `read_file`                                                               |
| `Edit`                   | `edit_file`                                                               |
| `Write`                  | `write_file`                                                              |
| `Bash`                   | `run_command` (+ `manage_task` for background processes)                  |
| `Glob` / `Grep`          | `run_command` (read-only search) or built-in `research` subagent          |
| `WebSearch` / `WebFetch` | `search_web`                                                              |
| `AskUserQuestion`        | `ask_question` (for structured choices) or direct Polish question in chat |
| `Agent`                  | `invoke_subagent`                                                         |

## Skills (`.agents/skills/`)

- Antigravity reads project skills from `.agents/skills/<name>/SKILL.md`.
- Before work covered by a skill, load its `SKILL.md` via `read_file`, follow it, and state which skill is active.

## Sandbox & External CLI Notes (Windows)

- Run normal checks (`pnpm test`, `pnpm typecheck`, `pnpm lint`, `git status/diff/log`) inside the sandbox first.
- Run `pnpm install` / `pnpm add` / `pnpm remove` / `pnpm update` / `pnpm dlx` with `BypassSandbox: true` (only after Kacper approves any dependency change).
- Run `coderabbit auth status --agent` and `coderabbit review --agent ...` with `BypassSandbox: true` (CodeRabbit CLI needs host auth state and network access).
- Run `adb` commands (Tester's Windows fallback when Smart App Control blocks `mobilecli`) with `BypassSandbox: true` if the sandbox blocks the local adb daemon.
