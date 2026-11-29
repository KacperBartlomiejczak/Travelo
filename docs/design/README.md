# Travelo — Alpine Origin UI handoff

Source: Claude Design canvas "Travelo — Alpine Origin mobile UI"
(https://claude.ai/artifact/FZ8YXFGEzTGh4Vxr17bC77), exported 29 Nov 2026, including the edits made on the canvas.

Put this folder in the repo (for example `design/travelo-design-handoff/`) next to `DESIGN.md` and
`apps/mobile/src/theme/tokens.ts`. Those two files stay the source of truth. This folder shows what to build.

## What's in here

| Path | What it is |
|---|---|
| `screens/*.dc.html` | One file per screen or board. Use them as visual and structural references. Don't port them 1:1. |
| `alpine.css` | The canvas stylesheet. CSS variables match `tokens.ts`, `.t-*` classes are the text styles and the other classes are component styles. |
| `tokens.json` | Token export from the Alpine Origin design system. Same values as `tokens.ts`, plus `on-error`. |
| `images/` | Generated stand-in landscapes. **Not for production.** Replace them with licensed, self-hosted photos and a bundled alpine fallback. |
| `canvas.json` | Canvas layout. You can ignore it. |

How to read a `.dc.html` file: `<x-dc>`, `<helmet>`, `<sc-for>`, `{{…}}` and the `<script type="text/x-dc">` block are canvas
template syntax. `class="tv tv-{{theme}}"` switches Light and Dark. `<dc-import name="TabBar" …>` means "use the TabBar
component here". Inline `style` holds layout values (padding, gaps, positions). The colors are always `var(--token)`.

## Screen index

| ID | File | Screen | Notes |
|---|---|---|---|
| 1A | `Main.dc.html` | Trip overview (Trip tab) | 16:7 header with headerScrim and a sheet with a 24 px radius. Metrics strip, photo dropzone, Flights, Travellers (with interest overlap bar) and Budget. |
| 1B | `Drawer.dc.html` | "Your trips" drawer | Shown over 1A with the sheet scrim. Upcoming and Past trips, with "New trip" pinned at the bottom. |
| 1C | `TripMenu.dc.html` | Trip menu bottom sheet | Name and photo, Change budget, then Delete trip set apart. |
| 2A | `NewTrip1.dc.html` | New trip · Step 1 · Flights | Route-style progress, ticket upload disabled ("Coming soon"), Outbound/Return segments. |
| 2B | `NewTrip2.dc.html` | New trip · Step 2 · Budget | Large amount input, currency pills and the live trip total. |
| 2C | `NewTrip3.dc.html` | New trip · Step 3 · Summary | Trip name, cover preview with 4 thumbnails, summary rows with "Change". |
| 3A | `ExpensesEmpty.dc.html` | Expenses · empty | Trip switcher, Group/Me segments, balance hero, empty state. |
| 3A | `ExpensesList.dc.html` | Expenses · populated | Rows grouped by day, split avatars, 56 px FAB. |
| 4A | `PlanAI.dc.html` | AI trip plan | Day pills, timeline mixing confirmed stops (solid) and AI proposals (gradient), dashed transit segments. |
| 4B | `Discover.dc.html` | AI place discovery | City field, interest filters, 4:3 AI card, searches left, sticky AI button. |
| 5A | `Profile.dc.html` | Profile | Identity, interests, friend code, travel stats, past trips strip. |
| 5B | `EditProfile.dc.html` | Edit profile | Avatar picker with presets, form, interest multi-select, sticky Save. |
| 5C | `Settings.dc.html` | Settings | Go PRO banner, Preferences, Legal and app info, Sign out, Delete account. |
| 5D | `Paywall.dc.html` | Travelo PRO | Free vs PRO table, Yearly and Monthly plans, trial CTA, billing footnote. |
| — | `TabBar.dc.html` | BottomTabPillBar | The shared tab bar component. |
| — | `Components.dc.html` | Component states | Default, pressed, disabled, loading, error and other states. |
| — | `Foundations.dc.html` | Variables and text styles | Both themes side by side. |

Dark mode has no separate screens. Every screen reads the same variables under `.tv-dark`.

## Mapping to code

### Colors (`alpine.css` → `tokens.ts`)

| CSS variable | tokens.ts |
|---|---|
| `--background`, `--surface`, `--surface-secondary`, … `--on-primary` | `colors[theme].*` (kebab → camel: `surface-secondary` → `surfaceSecondary`) |
| `--success`, `--warning`, `--error`, `--info` | `semantic.<name>.light / .dark` |
| `--success-container` etc. | `semantic.<name>.lightContainer / .darkContainer` |
| `--interest-<cat>-bg / -fg / -border` | `interestColors.<cat>[theme].background / foreground / border` |
| `--forest`, `--pine`, `--emerald`, `--mint`, `--mint-strong`, `--evergreen` | `brand.*` |
| `--ai-signature` | `aiGradients.signature` (also `aiGradients.button`) |
| `--ai-surface` | `aiGradients.surface[theme]` |
| `--hero-scrim`, `--header-scrim`, `--ai-photo-scrim`, `--empty-photo-scrim` | `imageScrims.hero / header / aiPhoto / emptyPhoto` |
| `--elevation-1…4` | `elevation.level1…4` |
| `--sheet-scrim` | black at `components.bottomSheet.lightScrimOpacity / darkScrimOpacity` |
| `--scrim-ink` `rgba(10,30,22,.88)` | the last heroScrim stop. Used for dark insets on photos (the "1/3" counter and the "Upcoming" pill). |
| `--on-error` | **Missing from tokens.ts.** The design system added it: white in light, `#10231A` in dark. Add it. |

### Text styles

`.t-display` → `typography.scale.display`, `.t-h1…h4` → `h1…h4`, `.t-body-l` → `bodyLarge`, `.t-body` → `body`,
`.t-body-m` → `bodyMedium`, `.t-label` → `label`, `.t-caption` → `caption`, `.t-button` → `button`,
`.t-time` → `scheduleTime`, `.t-stitle` → `scheduleTitle`, `.t-num` → `numericLarge`, `.num` → `fontVariant: ['tabular-nums']`.

One exception: the large amounts ("100" in 2B, "5,400 PLN left" in 3A) use 32/38 Inter 700 with tabular figures.
That's the display size in Inter, and there's no token for it yet. Either add `numericDisplay` or use `numericLarge`.

### Components (class → suggested RN component)

| Canvas | Component |
|---|---|
| `.btn.btn-primary / -secondary / -ghost / -destructive` | `<Button variant>` (52 primary, 48 others, radius 12) |
| `.btn-ai` + inner `<span>` | `<AIButton>`: gradient body with the label on an `evergreen` core. White on the `#36B6A1` stop is 2.5:1, which fails AA (DESIGN.md §2.6). |
| `.icon-btn`, `.icon-btn-float` | `<IconButton variant="plain" | "floating">` (48 hit area) |
| `.chip` + `food/culture/…` | `<InterestChip category selected size="md" | "sm">` (36 or 28 visual, 48 hit area) |
| `.chip.on` | selected filter or currency pill (`primarySoft`, `primary`, 1 px `pine`) |
| `.seg` | `<SegmentedControl>` |
| `.field` + `.input` (`.focus`, `.error`) | `<TextInput label state>` |
| `.card`, `.group` | `<Card variant="outlined" | "grouped">` |
| `.ai-card`, `.ai-badge` | `<AISuggestionCard>`, `<AIBadge>` (aiSurface + 1 px aiSignature border) |
| `.av`, `.av-24`, `.av-stack` | `<Avatar size>`, `<AvatarStack>` |
| `.handle` + the sheet in `TripMenu` | `<BottomSheet>` |
| `TabBar.dc.html` | `<BottomTabPillBar active>` |
| timeline rows in `PlanAI` | `<TimelineRow kind="confirmed" | "next" | "ai" | "transit">` |

Lucide icons used: Menu, Ellipsis, CalendarDays, Clock, Users, Wallet, ImagePlus, ChevronLeft/Right/Down, Plane,
PlaneTakeoff, PlaneLanding, Plus, Check, X, Utensils, Landmark, Trees, MoonStar, Coffee, Mountain, Receipt, Route,
CircleUserRound, Luggage, Ticket, Smartphone, Bed, Car, Footprints, Sparkles, MapPin, ExternalLink, Info, Star, Crown,
Copy, Share2, Pencil, Camera, Settings, SunMoon, Globe, Map, CircleCheck, CircleAlert, Shield, FileText, LogOut, Trash2,
Upload, Flag, LoaderCircle.

## Decisions that differ from DESIGN.md (update the doc if you keep them)

1. **Tabs:** `Trip | Expenses | Plan | Profile` (from the brief) instead of the tabs in §8.11.
2. **Tab bar shape:** a floating pill (64 high, 16 inset, `surfaceElevated`, 1 px border, elevation 2) instead of a flat bar.
3. **PRO uses the AI gradient:** aiButton on "Start 7-day free trial", aiSurface on the Go PRO banner, and a gradient ring on the
   "Travelo PRO" badge. This stretches §12.1 ("gradient = AI provenance") to cover PRO.
4. **Yearly plan:** "Save 37%" (149.99 vs 12 × 19.99 = 239.88 PLN). Free-tier limits say "Limited" until the real numbers exist.
5. **Demo content:** Anna and Marek, Jul 14 – Aug 9 2027 (27 days → 100 × 2 × 27 = 5,400 PLN). QR flight numbers and
   times are examples, not a real schedule.

## Canvas quirks to ignore

- `color: var(--on-primary, #ffffff)` on some buttons in Discover, EditProfile and PlanAI is a manual fix for an old stylesheet bug.
  It's no longer needed.
- In `PlanAI.dc.html` the action row of the **first** AI card has a fixed `width:125px; height:53px` from a canvas edit. The intended
  layout is a full-width row (`Add to itinerary` flex 1 + `Adjust`), like the second card.
- Screens taller than 844 px are scroll content. In the mock the header and tab bar are absolutely positioned. In RN use a ScrollView
  with an absolute tab bar, and set content bottom padding to tab bar + safe area + 24.
- Inputs are static (`value` with no handlers). Copy is English only, so Polish strings are still needed in `pl.json`.
