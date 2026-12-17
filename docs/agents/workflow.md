# Workflow

## Ask When Unsure

When anything is unclear (requirements, behavior, data, visuals, copy, or priorities), stop and ask Kacper before planning or continuing execution.

- **Ask instead of guessing** when: a requirement has multiple valid readings, `context/design-context.md` has no answer, a screen/flow behavior is undefined, a change affects data structures or architecture, two docs conflict, or a library/API behaves unexpectedly.
- **Ask about the user outcome, not just code.** Focus on what the user sees and does (for example: "What should happen when the budget is exceeded?" or "Should the Day Plan open on today or day 1?").
- **Make it quick to answer.** Ask one focused question at a time (or a short batch) in Polish, with 2-3 concrete options, trade-offs, and a recommendation. Note that Kacper can pick something else.
- **Pause the blocked part.** Unrelated work may proceed, but never fill a gap with a "reasonable default." Record every answer in `plan.md` under assumptions/decisions so it is never asked twice.
- **Subagents follow the same rule.** If a brief is unclear, they return `Status: question` with the exact question. Relay it to Kacper, then re-send the brief with the answer.
- Asking is not approval. The plan still needs an explicit go-ahead.

## 1. Plan First

Before touching any code, write the plan to `prompts/<feature-name>/plan.md` (kebab-case folder, for example `prompts/trips-empty-state/plan.md`) and present it to Kacper. Never put plans in a root `PLAN.md`.

- **Temporary workspace:** A feature's `plan.md` exists only while the task is active. Once `verifier` passes, extract any permanent architectural decisions into `docs/architecture/` and delete `prompts/<feature-name>/`.

Every plan must include:

1. **Understanding & assumptions:** What the task is in your own words, what "done" means, and every assumption.
2. **Approach:** How you will build it, why, and one line on the main alternative you rejected.
3. **Data structures (Zod):** Exact Zod schemas to add or change, shown as sketches before any implementation detail.
4. **Tests:** For each step, the tests to write _before_ production code, including failure and edge cases.
5. **Files:** Exact files to create or modify.
6. **Skills:** Which skills from `.claude/skills/` apply, at which step, and why (or "none"). Skills are approved with the plan.
7. **Steps:** A numbered checklist of small, independently verifiable steps tagged `[backend]` or `[frontend]`.
8. **Verification:** Exact checks for each step (automated suite, typecheck, lint, or manual/device steps).
9. **Risks & open questions:** Anything Kacper needs to decide before starting.

## 2. Wait for Approval

- Always stop and wait for explicit approval ("ok", "akceptuję", "approved", or similar).
- Questions, comments, or silence are not approval. Answer, update the plan, and ask again.
- Plans drafted by subagents go through the orchestrator and Kacper before any step runs.

## 3. Execute Step by Step (Red -> Green -> Refactor)

Work one step at a time in order. Schema changes always come first for tasks touching data. Independent steps with no shared files may run in parallel waves (see Delegation Rules in [`subagents.md`](subagents.md)).

For every step with behavior (code, schemas, migrations):

1. **Red:** Write the tests for this step and run them. They must fail for the expected reason (missing behavior, not a typo or broken import).
2. **Green:** Write the minimum code needed to pass.
3. **Full suite:** Run all
