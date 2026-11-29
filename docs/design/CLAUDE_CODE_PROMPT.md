# Prompt to paste into Claude Code

Paste the block below as your first message in Claude Code. Run it from the repo root after you've copied this folder to
`design/travelo-design-handoff/`.

---

Implement the Travelo mobile UI from the design handoff in `design/travelo-design-handoff/`.

Read these first, in this order: `DESIGN.md`, `apps/mobile/src/theme/tokens.ts`, `design/travelo-design-handoff/README.md`.
Then read `screens/Foundations.dc.html` and `screens/Components.dc.html`.

Rules:
- The `.dc.html` files are visual references, not code to port. Rebuild everything in React Native + Expo + TypeScript
  with our theme (`tokens.ts`), `expo-image`, `expo-linear-gradient` and `lucide-react-native`.
- Map every CSS variable and class with the tables in the handoff README. Don't hardcode hex, spacing, radius or font values.
- If you need a token that doesn't exist yet (for example `onError` or a 32 px numeric style), stop and propose adding it
  to `tokens.ts` and `DESIGN.md` before you use it.
- All copy goes through i18n keys, with `en` and `pl`.
- Light and Dark come from the same components. Every touch target is at least 48 dp.
- AI proposals and confirmed stops must never look alike (DESIGN.md §12).

Work in steps. Commit after each step and stop so I can review:
1. Theme: check that `tokens.ts` covers everything in `alpine.css` and list what's missing.
2. Shared components: Button, AIButton, IconButton, InterestChip, SegmentedControl, TextInput, Card, AIBadge,
   AISuggestionCard, Avatar + AvatarStack, FriendCodeBox, BottomSheet, BottomTabPillBar, TimelineRow.
   Cover the states shown in `Components.dc.html`.
3. Screens, one at a time: 1A → 1B → 1C → 2A → 2B → 2C → 3A (empty + list) → 4A → 4B → 5A → 5B → 5C → 5D.
   For each one, first list the components it uses and the data it needs. Then build it and compare it with
   the `.dc.html` file and the PNG in `design/screens-png/` if there is one.

Start with step 1.
