---
name: grill-me
description: >-
  Relentless structured interview to sharpen a vague plan, feature idea, or design before drafting a plan.
  Use only when explicitly invoked by the user or when the orchestrator needs to resolve ambiguous requirements before planning (do not auto-invoke on clear tasks).
---

# Grill Me

Interview the user relentlessly about every ambiguous part of a plan, feature, or design until you reach a shared, concrete understanding with no silent assumptions left.

## Precedence (Travelo)

Follow `CLAUDE.md` and `docs/agents/workflow.md`:
- Conduct the interview in **Polish** with Kacper.
- Record all resolved decisions in `prompts/<feature-name>/plan.md` (under *Zrozumienie i założenia* / *Ryzyka i otwarte pytania*).
- Asking questions is **not** plan approval — still wait for explicit approval after drafting the plan.

## Process

1. **Ground yourself in the codebase first.** Before asking a question that the repo can already answer, inspect the code with `read_file` or invoke the `explorer` subagent (`Model: "flash"`). Never ask the user about facts already in `src/schemas/`, `docs/architecture/`, or `context/design-context.md`.
2. **Walk the decision tree one branch at a time.**
   - Ask **one focused question at a time** (or a tight batch of at most 2–3 closely related choices when using `ask_question`).
   - Whenever possible, offer **2–3 concrete options** with a clear **recommendation** and the trade-off, while keeping room for another answer.
   - Resolve upstream dependencies before asking downstream details (e.g. scope and data ownership before UI layout or edge cases).
3. **Probe every fuzzy requirement:**
   - Who acts, and what triggers the flow?
   - What happens on empty, loading, error, and offline states?
   - Which data is persisted, what is the Zod schema shape, and who has RLS access?
   - What is explicitly **out of scope**?
4. **Stop when no load-bearing ambiguity remains.** Summarize every decision concisely in Polish, confirm the summary with the user, and hand off to plan drafting (`prompts/<feature-name>/plan.md`).
