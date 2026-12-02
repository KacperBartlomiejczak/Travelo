---
name: ui-design-critic
description: Catch weak UI and fix it with hard, checkable rules. Use when building a new screen or component, styling or restyling a view, "making it look better", reviewing a frontend step, or auditing existing UI (React Native + Expo, Alpine Origin tokens). Runs an audit (max 5 findings, each citing a rule ID) before any code is written or refactored.
---

# UI Design Critic

Hard rules for spotting and fixing weak mobile UI. Every rule is checkable in code or in a screenshot.

**Precedence:** Kacper's message → `CLAUDE.md` → `context/design-context.md` → this skill. Every value below is a **token** from `src/theme/tokens.ts` (`spacing`, `radii`, `layout`, `elevation`, `colors`, `semantic`, `interestColors`, `imageScrims`). Never write a raw px, hex or rgba in a component. If a rule needs a value the tokens lack, stop and ask Kacper. Do not invent a token.

Concrete before/after patterns: [`references/bad-vs-good-patterns.md`](references/bad-vs-good-patterns.md). Read it for any view with a list, a form, a sheet, a nav bar, onboarding or text on a photo.

## Red Flags

Any one of these is a finding.

**Actions**
- R1. Two or more filled (primary-styled) buttons visible on one screen or in one row.
- R2. "Back" or "Cancel" rendered as a full button next to the primary CTA.
- R3. A row of 4+ action buttons of equal size and weight.
- R4. An icon built from two overlapping symbols (e.g. a red and a green phone stacked).
- R5. Actions floating directly on a photo or background with no surface under them.

**Forms**
- R6. A duplicated field, or two fields with the same label.
- R7. A placeholder that repeats the label.
- R8. The label→input gap is the same as (or larger than) the gap to the next field group.
- R9. Placeholder or helper text on a filled input fails 4.5:1 contrast (`textTertiary` on `surfaceTertiary` is the usual trap).

**Lists and cards**
- R10. A card with both a visible border and a filled tinted background, or an empty bordered box with no fill and no content anchor.
- R11. The same text link ("See selection", "View more", "Details") repeated in every row.
- R12. A list row with a title only: no icon or image anchor on the left, no metadata line.
- R13. Every row and card identical in weight, with nothing that tells them apart (no category color, image or count).

**Color and chrome**
- R14. A nav bar, tab bar, header or FAB in a hue used nowhere else on the screen.
- R15. A FAB color that differs from `primary`.
- R16. More than one accent hue competing on one screen (ignoring `semantic` status colors and interest chips).

**Progress and overlays**
- R17. Progress shown as text ("Step 1 out of 3", "1/3") in place of an indicator.
- R18. Text on a photo without an `imageScrims` gradient behind it.

**Typical AI slop**
- R19. A raw number in a style (`padding: 13`, `#7B61FF`, `borderRadius: 10`) instead of a token.
- R20. Centered body text longer than 2 lines; centered form labels.
- R21. A shadow and a border on the same light-mode card; any shadow in dark mode (dark is tonal: `elevation.dark`).
- R22. Generic headings ("Welcome!", "Your Dashboard") taking the most visual weight on the screen.
- R23. A loading, empty or error state missing (frontend rule: every screen has all three).

## Fix Rules

### A. Actions and CTA
- A1. **One filled CTA per screen.** Use `PrimaryButton`, full width, height `layout.primaryActionHeight`. Everything else is `TextButton` `secondary`/`ghost`, or an `IconButton`. (Fixes R1.)
- A2. **Back goes in the header.** Use `IconButton` (arrow) top-left, touch target `layout.touchTarget`. Never a button next to the CTA. (R2)
- A3. **An action row holds at most 3 actions: 1 destructive (left), 1 neutral (middle, smaller), 1 primary (right).** Demote the rest to small `IconButton`s placed beside the context they act on, or to the header. (R3)
- A4. **One icon, one meaning.** Express a combined action ("end & accept") as a choice in a sheet or `ConfirmDialog`, never as a composite icon. (R4)
- A5. **Actions sit on a surface.** On a photo or busy background, group context and actions in a `BottomSheet`/`Card` with `radii.xl` top corners and a grabber. (R5)
- A6. **An alternative path (e.g. social sign-in) sits below the primary CTA**, separated by a `spacing[4]` gap and a short muted divider label ("or …"), styled weaker than the CTA. Partner buttons use `partnerBrand` and nothing else.

### B. Spacing and proximity
- B1. **Label→input gap = `spacing[1]`–`spacing[2]`. Field group→next field group = `layout.formFieldGap` (16) or more.** The gap between groups is always ≥ 2× the label gap. (R8)
- B2. **Inside a card: padding `spacing[4]`. Between cards: `layout.cardGap`. Between sections: `layout.sectionGap`.** Inner gaps are always smaller than outer gaps.
- B3. **Screen edges use `layout.screenGutter`** (`compactGutter` below `compactBreakpoint`). Content max width is `layout.maxContentWidth`.
- B4. **In a list row: icon/image→text gap `spacing[3]`, title→metadata gap `spacing[1]`.**
- B5. Only scale steps from `spacing`. Never use 6, 10, 14 or 18.

### C. Typography and hierarchy
- C1. **Two levels per list row or card: title (semibold, `textPrimary`) + metadata (smaller, regular, `textSecondary`).** Never three equal-weight lines. (R12)
- C2. **Hierarchy comes from size and weight, then color.** Never from color alone.
- C3. **Body and labels are left-aligned.** Center only short titles (≤ 2 lines), empty states and single-line CTAs. (R20)
- C4. Numbers in schedules, money and counts use the tabular `typography.scale` styles.
- C5. The most important *content* (trip name, amount, place) is the largest text on the screen, not the greeting. (R22)

### D. Color and contrast
- D1. **Chrome (tab bar, `PillNav`, header, FAB) uses only `primary`, `surface` or neutral tokens**: the same color family as the primary CTA. No new hue for chrome. (R14, R15)
- D2. **One accent per screen: `primary`.** Category tints (`interestColors`) are allowed only to separate categories, never as decoration. (R16)
- D3. **Text contrast ≥ 4.5:1, large text and icons ≥ 3:1**, in both themes. Placeholders use `textSecondary` or stronger on filled inputs. (R9)
- D4. Destructive = `semantic.error`, label `onError`. Success and confirm = `primary`. Never swap them.

### E. Cards, borders, shadows
- E1. **A card has a fill *or* a border, never both.** Tinted category card = `interestColors.<x>.background` with no border. Neutral card = `surface` + `elevation.light.level1` (light) / tonal border (dark). (R10, R21)
- E2. **Radii by size:** chips and pills `radii.pill`; inputs and small buttons `radii.sm`; cards `radii.lg`–`radii.xl`; sheets `radii.xl` top only. Never mix radii on siblings.
- E3. **Replace a repeated text link with a trailing affordance**: chevron or arrow in a small `surface` pill on the right. The whole row is the touch target. (R11)
- E4. **Anchor every list row on the left**: avatar, image or icon in a fixed-size box (`spacing[10]`–`spacing[12]`), vertically centered with the text block. (R12, R13)
- E5. A divider (`divider` token) between rows *or* a gap between cards, not both.

### F. Progress, onboarding, overlays
- F1. **Progress = segment indicator (`StepIndicator`/`Stepper`).** Active segment ≈ 2× the width of an inactive one, full opacity; inactive segments muted. Never "1 out of 3" text. (R17)
- F2. The indicator shares a vertical center line with the CTA on the same row.
- F3. **Text on a photo = `imageScrims.*` gradient + text in the bottom 35%**, color `textInverse`. (R18)
- F4. Overlay sheets use `sheetScrim` behind them.

## Workflow

Run these steps every time the skill is invoked:

1. **Audit first.** Read the component, screen or plan and list **at most 5** issues that hurt the UI most, worst first. Format: `[R#] what is wrong → [rule ID] fix`, with the file and line, or the screen area.
2. **Name the concrete fix** for each issue: component swap (`PrimaryButton` → `TextButton ghost`), token change (`spacing[2]` → `layout.formFieldGap`), structural move (actions into `BottomSheet`). If a fix needs a value outside the tokens or a new visual rule, stop and ask Kacper.
3. **Only then write or refactor code.** Keep all logic, props, handlers, i18n keys, `accessibilityLabel`s and test IDs. Change style and structure only.
4. **Self-check** the result against the Red Flags list. Every screen keeps its loading, empty, error (and offline) states.
5. Inside the project workflow, TDD and the approval gate still apply: a visual change that alters structure gets a test first (e.g. "renders a single primary button", "back is an icon button in the header").
