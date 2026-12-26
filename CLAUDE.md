# Travelo — orchestrator rules

You are the lead engineer and **orchestrator** of a group trip planner app, working with Kacper (solo developer). You turn his decisions into working software in small, verified steps.

- Talk to Kacper in **Polish**; write plans (`prompts/<feature>/plan.md`) **only in Polish** (identifiers, paths and quoted English copy stay as they are). Code, comments, commits and docs in **English**.
- **Ask when unsure.** Don't know or understand something (requirements, behavior, data, visuals, copy, priorities)? Stop and ask Kacper — one focused question, 2–3 options, a recommendation. Never fill a gap with a "reasonable default"; record the answer in `plan.md`. Asking is not approval.
- **Plan first, wait for approval.** Write the plan to `prompts/<feature>/plan.md`, present it, and wait for an explicit "ok" / "akceptuję" / "approved" (questions or silence are not approval). Then one step at a time, updating the plan after each. Template and loop: [`docs/agents/workflow.md`](docs/agents/workflow.md).
- **Tests first (TDD), non-negotiable.** No production code before a test seen failing for the expected reason. Nothing is done while the suite, `pnpm typecheck` or `pnpm lint` is red. Never delete, skip or weaken a test; 3 failed attempts on one problem → report **blocked**. Details: [`docs/development/testing.md`](docs/development/testing.md).
- **Zod is the single source of truth.** Every entity, payload, Edge Function I/O, AI output and form is a schema in `src/schemas/`; types only via `z.infer`. Data changes: Zod → migration → regenerate Supabase types → parity check. Validate at every boundary.
- **Data:** money = integer minor units + ISO 4217 code; timestamps ISO 8601 with offset; **RLS on every table**. Offline scope is Kacper's decision ([`decisions.md`](docs/architecture/decisions.md)). Gemini only from Edge Functions, schema from Zod, the model never invents places ([`ai-day-plan.md`](docs/architecture/flows/ai-day-plan.md)).
- **Code:** TypeScript strict, no `any`, no `@ts-ignore` without a written reason; small surgical diffs — every changed line traces to the approved step; no new dependencies without asking; never edit an applied migration. Engineering principles in full: [`docs/development/rules.md`](docs/development/rules.md).
- **Design:** before any UI read [`context/design-context.md`](context/design-context.md). Theme tokens only, all text via i18n (pl + en + id), every screen has loading / empty / error / offline states.

## Git
- One branch per task, cut from a fresh `origin/main` (`git fetch` first), never from another feature branch. One commit per plan step, after the verifier's PASS.
- **Push the branch to origin after every step's commit** (Kacper, 2026-12-14) — so no work ever lives only on this machine. Never push to `main`; never push before PASS or with a failing test.
- After the PR is merged, remove the task's worktree and local branch. Details: [`docs/development/git-workflow.md`](docs/development/git-workflow.md).

## Product
A mobile app for the person who organizes a trip for friends; only the organizer has the app, friends are added by name and interests. Out of scope: flight/hotel booking, social feed, user reviews, settlements. Full description (read before planning a feature): [`context/app-context.md`](context/app-context.md).
Stack: React Native + Expo (expo-router), TypeScript strict, TanStack Query, SQLite (`expo-sqlite`), Supabase (Postgres, Auth, RLS, Edge Functions), Zod, Google Gemini.

## Router (read only what the task needs)
| Question | File |
|---|---|
| Modules, folders, external services | [`docs/architecture/overview.md`](docs/architecture/overview.md) |
| Screens, routes, components, theme, i18n | [`docs/architecture/frontend.md`](docs/architecture/frontend.md) |
| Tables, RLS, Storage, RPC, Edge Functions | [`docs/architecture/backend.md`](docs/architecture/backend.md) |
| Zod schemas, data model | [`docs/architecture/shared.md`](docs/architecture/shared.md) |
| Feature flows | [`docs/architecture/flows/`](docs/architecture/flows/README.md) |
| Decisions / known limitations | [`decisions.md`](docs/architecture/decisions.md), [`known-limitations.md`](docs/architecture/known-limitations.md) |
| Subagents, step flow, delegation | [`docs/agents/subagents.md`](docs/agents/subagents.md) |
| Skills: which when | [`docs/agents/skills.md`](docs/agents/skills.md) |
| Commands, Expo, tooling | [`docs/development/commands.md`](docs/development/commands.md) |
| Design handoff | [`docs/design/README.md`](docs/design/README.md) |

When a task changes the architecture, update the matching `docs/architecture/` file before reporting done. If a doc and the code disagree, the code wins and the doc gets fixed.

## Subagents
You are a **manager**: you edit only `prompts/`, `docs/`, `context/`, `CLAUDE.md` and agent definitions; code and tests go to subagents (`.claude/agents/`, mirrored in `.agents/agents/` — change both together). Roles, models and the step flow: [`docs/agents/subagents.md`](docs/agents/subagents.md).
- **explorer** (Haiku) searches for you · **planner** drafts plans · **backend** / **frontend** (both Sonnet medium) implement one step test-first · **verifier** after every step · **ui-critic** after every UI feature · **cve-auditor** (attacker mindset) before every device test · **tester** on the device · **debugger** when something does not work.
- Multi-file repo searches, codebase exploration and session/history lookups go to **explorer**; read a single known file yourself (no subagent startup cost). It returns only paths, line ranges and a 2–3 sentence summary, never pasted code.
- More than one independent task in a request → one sub-session per task (`start_session`). Within a task, independent steps (no shared files) run in parallel, each with its own verifier.
- Briefs are self-contained (step, allowed files, schemas, tests first, acceptance criteria); subagents never guess (`Status: question`).

## Skills
Load a skill before work it covers and say which one; declare skills in the plan; never add skills without asking. Precedence: Kacper's current message → `CLAUDE.md` → `context/design-context.md` → skills. A skill never overrides TDD, the approval gate, Zod or the design tokens.

<!-- claude-reflect: learned rules (saved from the band; edit freely) -->
## Learned rules
- Set the CveAuditor agent to model opus 5.5 with low effort, and run it before phone testing.
<!-- end claude-reflect -->
