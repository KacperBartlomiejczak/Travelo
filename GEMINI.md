# Google Antigravity Rules (Travelo)

Project rules, architecture router, TDD loop, approval gate, and Zod single-source-of-truth rules live in [`CLAUDE.md`](CLAUDE.md). Read [`CLAUDE.md`](CLAUDE.md) and [`docs/development/commands.md`](docs/development/commands.md) first.

This file maps the project's multi-agent harness (`CLAUDE.md`, `docs/agents/subagents.md`, `docs/agents/skills.md`) to **Google Antigravity** native primitives so every Antigravity session follows the exact same workflow without editing `CLAUDE.md`.

## Subagents (`.agents/agents/`)

Custom subagents for Antigravity live in `.agents/agents/<name>.md` (mirroring `.claude/agents/*.md` and `.codex/agents/*.toml`). Invoke them via `invoke_subagent` (never start a `swarm` unless Kacper explicitly invokes `/swarm`).

| Subagent | Target model & effort | Antigravity `Model` (`invoke_subagent` / frontmatter) | Notes |
|---|---|---|---|
| `explorer` | Hydrogen 4 | `flash` | Read-only scout. For broad codebase searches, you may also invoke the built-in `research` subagent with `Model: "flash"` and the Explorer brief. |
| `planner` | Gemini 4 Neon | `pro` | Read-only; drafts plans in Polish matching `docs/agents/workflow.md`. |
| `backend` | Gemini 4 Neon (effort: `high`) | `pro` | Executes one approved backend step test-first (`src/schemas/`, `src/data/`, `src/lib/`, `src/providers/`, `src/test/`, `supabase/`). |
| `frontend` | Gemini 4 Neon (effort: `medium`) | `pro` | Executes one approved frontend step test-first (`src/` outside schemas/data layer). |
| `verifier` | Hydrogen 4 | `flash` | Fresh-context PASS/FAIL review, once at the end of a plan; edits only that plan's `plan.md`, on PASS, to mark it finished. |
| `tester` | Hydrogen 4 | `flash` | Walks manual test steps on device/emulator via `mobile-mcp` (`.agents/mcp_config.json`) or `adb` fallback on Windows. |
| `cve-auditor` | Gemini 4 Neon (effort: `low`) | `pro` | Read-only offensive audit (attacker mindset): own-code attack paths + dependency CVEs / supply chain; static and local only. Before phone testing or dependency changes. |
| `debugger` | Gemini 4 Neon (effort: `low`) | `pro` | Read-only root-cause investigation; never fixes. |
| `ui-critic` | Gemini 4 Neon (effort: `medium`) | `pro` | Read-only UI critic after every UI feature, against `docs/design/DESIGN.md`; loads only the matching design skills. |

> **Antigravity model/effort note:** `invoke_subagent` and `.agents/agents/*.md` frontmatter currently accept only model tiers (`inherit`, `flash_lite`, `flash`, `pro`) and do not expose a per-subagent `effort` parameter yet (`flash` maps to Hydrogen 4; `pro` maps to Gemini 4 Neon). Keep the target `effort` (`high` / `medium` / `low`) recorded above for sessions/surfaces that support explicit effort selection (e.g. UI model picker or `/swarm`).

### File exploration rule (always Hydrogen 4 first)
- **Every file review / codebase lookup must start with Gemini 4 Hydrogen** (`explorer` or built-in `research` subagent invoked with `Model: "flash"`) so Gemini 4 Neon does not waste tokens reading and scanning files directly.
- Pass the Hydrogen 4 Explorer's report (exact `path:line` findings, schemas, patterns) to Neon (`planner`, `backend`, `frontend`) — only read a specific file directly on Neon when editing it or verifying a single known excerpt.

### Parallel tasks and independent branches
- **One task, parallel steps:** run independent `backend` / `frontend` subagents (no overlapping files) via `invoke_subagent` with `Workspace: "inherit"` (same task branch), or `Workspace: "share"` if isolated working trees are needed.
- **More than one independent task** (each ending in its own branch/PR): spawn one orchestrator subagent per task via `invoke_subagent` with `TypeName: "self"`, `Model: "inherit"`, and `Workspace: "share"` (Antigravity equivalent of `start_session`).

## Native tool mapping

When project docs or plans refer to Claude/Codex tool names, use Antigravity's equivalents:

| Docs / Claude term | Antigravity tool |
|---|---|
| `Read` | `read_file` |
| `Edit` | `edit_file` |
| `Write` | `write_file` |
| `Bash` | `run_command` (+ `manage_task` for background processes) |
| `Glob` / `Grep` | `run_command` (read-only search) or built-in `research` subagent |
| `WebSearch` / `WebFetch` | `search_web` |
| `AskUserQuestion` | `ask_question` (for structured choices) or direct Polish question in chat |
| `Agent` | `invoke_subagent` |

## Skills (`.agents/skills/`)

- Antigravity discovers project skills from `.agents/skills/<name>/SKILL.md`.
- Before work covered by a skill, read its `.agents/skills/<name>/SKILL.md` via `read_file`, follow it, and state which skill you are using.
- Precedence remains: **Kacper's current message → `CLAUDE.md` → `context/design-context.md` → skills.**
- Follow `docs/agents/skills.md` for which skill is allowed for which role and when.

## Sandbox & external CLI notes (Windows)

- Run normal checks (`pnpm test`, `pnpm typecheck`, `pnpm lint`, `git status/diff/log`) inside the sandbox first.
- Run `pnpm install` / `pnpm add` / `pnpm remove` / `pnpm update` / `pnpm dlx` with `BypassSandbox: true` (Windows sandbox rule), and only after Kacper approves any dependency change.
- Run `coderabbit auth status --agent` and `coderabbit review --agent ...` with `BypassSandbox: true` (the CodeRabbit CLI needs host auth state and network access, mirroring `sandbox.excludedCommands` in `.claude/settings.json`).
- Run `adb` device commands (Tester's Windows fallback when Smart App Control blocks `mobilecli`) with `BypassSandbox: true` if the sandbox blocks access to the local adb daemon.
