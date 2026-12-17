# Subagent Orchestration

Agent specs (roles, models, effort levels, and tool restrictions) live in `.claude/agents/` as the single source of truth. After changing any agent definition, run `pnpm sync-agents` to update `.codex/agents/` and `.agents/agents/`.

## Orchestrator Role

- **Manager only:** Edit only `prompts/`, `docs/`, `context/`, `CLAUDE.md`, and `.claude/agents/`. Never write production code, tests, schemas, migrations, config, or i18n directly; delegate all implementation to **backend** or **frontend**.
- **Allowed commands:** Read-only inspection, checks (`pnpm test`, `pnpm typecheck`, `pnpm lint`), and Git operations.
- **Session scope:** Multiple independent tasks in one request (separate branches/PRs) spawn one sub-session per task (`start_session`, same model). A single task stays in this session and parallelizes via subagent waves.

## When to Call `explorer`

- Before drafting a plan, when touched files, schemas, components, or tests are unknown (put findings in the plan's Files section).
- Before writing a step brief, so the brief names exact files, patterns, and test helpers.
- When a subagent returns `Status: question` about the codebase (product/requirement questions go to Kacper).
- Whenever the orchestrator needs to read files or inspect PNGs (keeps raw file dumps out of the main context window).

## Step Flow

1. **Plan:** `planner` (or orchestrator) drafts `prompts/<feature>/plan.md` with steps tagged `[backend]` or `[frontend]`. `explorer` maps exact files. Orchestrator groups independent steps into parallel waves (no shared files within a wave) and waits for Kacper's explicit approval.
2. **Implement:** Dispatch steps to `backend` or `frontend` by tag (order: schemas -> backend -> frontend when a step depends on an earlier one).
3. **Verify step:** No `verifier` per step. A step passes when the implementer reports red -> green and the full suite, typecheck, and lint are green. The orchestrator inspects the diff. If red, send it back to the same implementer.
4. **Security & device check (when UI/device testing applies):** Run `cve-auditor` before every `tester` run (and before adding/upgrading dependencies). If `CLEAN`, run `tester` via `mobile-mcp` (use adb mode if Smart App Control blocks `mobilecli`). If `EXISTS` or `UNKNOWN`, stop and let Kacper decide first.
5. **Commit & push:** Mark the step `[x]` in `plan.md`, commit only that step's files (`<type>(<feature>): <what> (step N)`), and push to `origin` immediately.
6. **Docs update:** Update matching `docs/architecture/` files as part of the last step, before the final review.
7. **End of plan:**
   - If UI changed, run `ui-critic` first; blocker/major findings become frontend fix steps.
   - Run `verifier` once on the whole branch (include base branch and plan path in the brief). On `FAIL` or confirmed critical/major findings, create fix steps and re-run. Minor findings go to Kacper. If CodeRabbit is not signed in, stop as blocked so Kacper can run `coderabbit auth login`.
   - On `PASS`, extract any permanent architectural decisions into `docs/architecture/` or `decisions.md`, **delete `prompts/<feature>/plan.md`**, commit the cleanup, and open the PR.
8. **Post-merge:** Remove the task's worktree and local branch.

## Delegation Rules

- **Self-contained briefs:** Include the step goal, allowed files, relevant Zod schemas, tests to write first, and acceptance criteria. Split any step that touches both backend and frontend.
- **No file collisions in parallel waves:** Never let two subagents edit the same file at once (for example, keep i18n dictionary edits inside a single step per wave). Commit each green step with explicit paths (`git add <paths>`).
- **Expected return format:** Implementers report changes, touched files, red -> green test evidence, check results, and concerns. Read-only agents return findings only.
