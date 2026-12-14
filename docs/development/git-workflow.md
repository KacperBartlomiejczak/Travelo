# Git workflow

## Rules
- One git branch per task (`feature/<name>`), cut from a fresh `origin/main`; one commit per plan step; do not spread a task across multiple branches.
- **Push the task branch to origin after every step's commit** (Kacper, 2026-12-14), so no work lives only in a local worktree. Never push to `main`.
- After the PR is merged, remove the task's worktree (`git worktree remove`) and its local branch.
- Commit messages, branch names and PR text are in English.
- Details for contributors: [`CONTRIBUTING.md`](../../CONTRIBUTING.md).

## Code rules
- TypeScript strict, no `any`, no `@ts-ignore` without a written reason.
- Small, focused changes. One plan step = one coherent diff.
- Do not add dependencies without asking.
- Never edit a migration that has already been applied — write a new one.
