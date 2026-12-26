# Feature flows

Feature flows live in [`features/`](features/), one file per feature that exists in the app today; this folder keeps the cross-cutting ones (server-first pattern, offline rules, AI rules). Each says where the user enters it and how data moves (hooks → repository → Supabase / SQLite). Concrete history of each feature is in `prompts/<feature-name>/plan.md`.

| Feature | File | Needs internet |
|---|---|---|
| Server-first pattern (how screens read and write) | [server-first.md](server-first.md) | reads: no (copies) |
| Sign-in, sign-out, gate | [auth-and-gate.md](features/auth-and-gate.md) | yes |
| Profile setup | [profile-setup.md](features/profile-setup.md) | yes |
| Profile screen and travel stats | [profile-screen.md](features/profile-screen.md) | no |
| Settings, edit profile, avatar, delete account | [profile-settings.md](features/profile-settings.md) | edits and delete: yes |
| Create a trip (wizard) | [trip-create.md](features/trip-create.md) | yes |
| Ticket import (file → `extract-ticket`, boarding-pass scan) | [ticket-import.md](features/ticket-import.md) | file: yes; scan: no |
| Trip cover (presets, gallery photo) | [trip-cover.md](features/trip-cover.md) | presets: no; gallery photo: yes |
| Friend invite (friend code) | [friend-invite.md](features/friend-invite.md) | yes |
| Home screen, trip list, side panel | [trip-home.md](features/trip-home.md) | no (copies) |
| Weather on Home (Google Weather, `weather`) | [trip-home.md](features/trip-home.md) | yes (shown up to 1 hour offline, memory only) |
| Edit and delete a trip | [trip-edit.md](features/trip-edit.md) | yes |
| People of an existing trip | [trip-members.md](features/trip-members.md) | no (view only) |
| Trip budget | [trip-budget.md](features/trip-budget.md) | no (offline write) |
| Trip photos | [trip-photos.md](features/trip-photos.md) | add/delete: yes |
| Pill navigation, confirm dialog | [pill-navigation.md](features/pill-navigation.md) | no |
| Startup, splash, loading screen | [startup-and-splash.md](features/startup-and-splash.md) | no |
| Expenses | [expenses.md](features/expenses.md) | no (offline write) |
| Discover places (Google Places + Gemini) | [discover-places.md](features/discover-places.md) | yes |
| PRO: subscription, Customer Center and one trip (`ProPaywall`) | [subscription.md](features/subscription.md) | purchase and manage: yes; status: no (SDK cache) |
| AI trip plan (one question form, Gemini over Places candidates) | [ai-trip-plan.md](features/ai-trip-plan.md) | generate: yes; read: no (copy) |
| Adjust the plan, places from Discover (PRO of the organizer) | [plan-adjust.md](features/plan-adjust.md) | yes |
| Rebuild the rest of today (PRO, reason sheet → preview → replace) | [day-replan.md](features/day-replan.md) | yes |
| Legal pages (privacy policy, terms of use) | [legal-pages.md](features/legal-pages.md) | no (bundled text) |
| Offline rules | [offline.md](offline.md) | — |
| AI day plan (rules, not built) | [ai-day-plan.md](ai-day-plan.md) | — |

The "Plan" tab without a current trip shows loading, an error or an empty state with "Create trip"; the "Places" tab was removed (places-legal-navbar D3). Features that are still in progress (for example plan-day-change) are documented only in `prompts/<feature-name>/plan.md` until they ship.
