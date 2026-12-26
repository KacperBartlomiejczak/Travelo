# APP CONTEXT — TRAVELO

What the app is, what it does and what it contains. Read this before planning or building any feature.

- **Product rules, process and engineering rules:** `CLAUDE.md`.
- **Visual system (Alpine Origin):** `context/design-context.md`.
- **How the code is built right now:** `docs/architecture/` (overview, frontend, backend, shared, flows, decisions, known limitations).
- **Domain terms:** `GLOSSARY.md`.
- **Plans and progress of each feature:** `prompts/<feature-name>/plan.md`. Plans of older finished features were removed from `main` (2026-12); a `prompts/` path below that no longer exists is in the git history.

If this file and the code disagree, the code wins and this file gets updated. If this file and `docs/architecture/` disagree about the current state, check the code and fix whichever is wrong.

---

## 1. What the app is

Travelo is a mobile app for **the one person who organizes a trip for a group of friends** (the *organizer*). Only the organizer needs the app.

- **Friends** are added to a trip by name and interests. They have no account.
- A friend who does have an account can optionally be added by their **friend code** as a **linked member**, to follow the trip read-only (except their own expenses, which they add and edit — `prompts/expenses/plan.md` D15).
- The app helps the organizer set up the trip, plan the days from real places, and keep the money under control during the trip.

Platforms: iOS and Android (Expo / React Native). Languages: Polish (`pl`), English (`en`) and Indonesian (`id`), following the choice in Settings, by default the device language (English as fallback). Light and dark mode, by default following the phone.

### Out of scope — do not build
- Flight / hotel booking, a social feed, user reviews.
- Settlements ("who owes whom") — not in the MVP.

---

## 2. Roadmap

### Done (works in the app today)
1. **Trip setup (create-trip wizard)** — flights, friends, a daily budget per person („Razem” one amount for all / „Osobno” per person), name and cover photo.
2. **Members** — friends with interests (17 interest tags in 6 groups).
3. **Flights and layovers** — manual entry of flight segments in the wizard, or a ticket import (item 21); layovers are derived from consecutive segments.
4. **Trips in Supabase** — Postgres with RLS, trip list and the current trip.
5. **Side panel with all trips** — "Nadchodzące" / "Minione", choose the current trip, start a new trip.
6. **Trip menu** — rename, change the cover, change the budget, delete the trip.
7. **Trip photos** — photo strip under the hero, full-screen viewer, upload to private Supabase Storage.
8. **Offline budget** — the daily budgets can be changed without internet and syncs later.
9. **Offline reading** — the trip list and every trip opened on the phone are kept in SQLite.
10. **Pill navigation** — a floating bottom pill with four screens; „Miejsca” removed (places-legal-navbar D3).
11. **Confirm dialog** — in-app dialog used when leaving the wizard with entered data.
12. **Trip covers** (`prompts/trip-covers/`) — every trip has a cover: one of five bundled photos (mountains by default, beach, temple, volcanoes, city at night) or a photo from the gallery, uploaded to Storage.
13. **Profile tab** (`prompts/profile-tab/`) — the last pill item is "Profil" (route `/profile`, `CircleUserRound` icon); since profile-screen it is the profile screen (title "Profil").
14. **Sign-in and profile** (`prompts/auth-onboarding/`) — a required account: Google, Discord or e-mail with a 6-digit code; on first sign-in a profile with a unique nick, interests and an optional photo; a server-generated friend code, shown on the Profile tab with copy and share actions (`prompts/profile-upgrade/`). The profile setup is prefilled with the name and photo from Google / Discord. The device run (step 9) is partly done.
15. **Friend invite** (`prompts/friend-invite/`) — in the wizard's friends step a friend can be added by their 6-character friend code: the card fills with their nick and interests and the account is linked to the trip at once, read-only except their own expenses, which they add and edit (`prompts/expenses/plan.md` D15). The linked friend sees the rest of the trip without edit controls, but can propose plan changes when the organizer has PRO (item 24). Code lookups are limited to 30 per user per day. Layover labels line up with the flight lines on the home screen and the summary. On the hosted Supabase; device check passed.
16. **Profile screen and sign-out** (`prompts/profile-screen/`) — "Profil" shows the photo, the nick and five numbers of the past trips (trips, countries, days travelled, flights, km flown), also offline; the gear opens Settings with "Wyloguj się" (a confirmation, disabled offline). The device run is done except the stats of a past trip (scenario 7).
17. **Avatar and settings** (`prompts/profile-settings/`) — a full-screen avatar preview with change and remove, theme and language, profile editing, and account deletion. Done: the `delete-account` function is deployed and the device run partly passed on Android (iOS and a few deletion cases are not checked yet, see the plan).
18. **Expenses** (`prompts/expenses/`, done 2026-11-02). The "Wydatki" screen has a trip bar (opens the side panel), budget left for the group or "Ja" with today's amount and carryover from earlier days, a bar per person split by category, a timeline by day, and adding by the button in the empty state, then a floating button. One person per expense, the trip's base currency only, offline. The organizer edits anyone's expenses; a linked friend adds and edits only their own.
19. **Discover places** (`prompts/places-legal-navbar/`, stream C, 2026-11-07) — from the home screen's empty state, "Odkryj miejsca" opens `/discover`, and with a trip the Plan tab's „Odkryj” switch shows it inside the tab (`prompts/plan-discover-switch/`): pick a city (airport search; in the Plan tab it starts on the trip's destination airport and loads by itself, `prompts/trip-recommendations/`), interests come from the profile, get up to 10 real places from Google Places with a short AI reason why they fit its Google rating, and up to 3 swipeable photos with the author's credit (`prompts/places-photo-carousel/`), open each in Google Maps. 5 searches per user per day; needs internet.
20. **PRO** (`prompts/revenuecat/`, 2026-11-11; `prompts/trip-pro/`, 2026-12-25) — RevenueCat: monthly or yearly PRO (`travelo_pro`) bought from the Settings banner through our own paywall, managed in Customer Center; the PRO badge shows the real status, also offline. After a purchase an animated welcome shows inside the paywall. PRO unlocks "Przebuduj resztę dnia" (item 23), "Dostosuj" and adding places from Discover to the plan (item 24), and specific towns in the AI plan (item 22), all checked server-side. The organizer can also buy PRO for **one trip** with a one-time purchase (20 zł in Poland): every locked feature opens the paywall with one-time, monthly and yearly side by side; deleting the trip loses the purchase (server deployed 2026-12-25; the app version with it is not released or checked on a device yet). RevenueCat has Test Store, Play Store and App Store (`com.baxton.travelo`, no keys or products yet) apps. The terms describe PRO in general terms (`prompts/legal-launch/` D2). Purchase, Customer Center and offline checked on the Android emulator (2026-11-11); account switching and the identity fixes (D6, D7) not checked on a device yet.
21. **Ticket import** (`prompts/ticket-import-ai/`, `prompts/ticket-import-gaps/`) — flights are filled from a ticket file (PDF, JPEG, PNG, HEIC; needs internet and a consent every time) or, in the wizard only, from a scanned boarding pass (works offline, nothing leaves the phone). The server reads the barcode and the text first; Gemini fills only what is missing (5 AI imports per user per day). On an existing trip the organizer opens it from the flights sheet: new legs are added, nothing is replaced and the trip dates never change.
22. **AI trip plan** (`prompts/ai-trip-plan/`) — in the Plan tab the organizer fills in one question form (only this city or nearby within 50–300 km, own cities from the airport list, preference chips), then a day-by-day plan from real Google places is generated for everyone's interests, saved per trip (one plan, replaced after a confirmation) and readable by linked friends. 3 plans per user per day, trips of up to 30 days. The result is shown as a one-day timeline with a day picker and friends' avatars (`prompts/plan-timeline/`). Up to two long layovers (≥ 8 h) get their own sightseeing block, and places link to their official website (`prompts/plan-extras/`). PRO accounts can also pick up to 3 specific towns from Google's suggestions, each with at least one day in the plan (`prompts/plan-towns/`, 2026-12-24; deployed and checked by Kacper on an iPhone).
23. **Rebuild the rest of today** (`prompts/day-replan/`, PRO) — „Przebuduj resztę dnia” on today's plan: the organizer picks reasons (rain, heat, closed place, tired group, other), sees a preview for the remaining parts of the day and replaces them or keeps the old ones. 5 per user per day. Not available for a day in a nearby city yet.
24. **Plan offline, "Dostosuj" and places from Discover** (`prompts/plan-offline/`, 2026-12-22) — a plan opened before is readable without internet (place names only until the app restarts, then numbered cards). Each AI card says why it fits, e.g. „3 z 4 osób lubi jedzenie”. On a trip whose organizer has PRO, the organizer and linked friends can change a place, a part of the day or a day („Dostosuj”, 3 per user per day), and add places from Discover; friends propose, the organizer accepts, then „Przelicz plan” builds the plan again with the chosen places. „Ułóż od zera” starts over and drops added places. Not checked on a device with a PRO account yet.
25. **Weather on Home** (`prompts/home-weather/`, 2026-12-24) — a card with the forecast at the destination airport from Google: the next 24 hours during the trip, the first day before it. Needs internet; kept in memory for one hour at most. 50 requests per user per day.
26. **Legal documents** (`prompts/legal-launch/`, `prompts/legal-on-website/`) — the privacy policy and the terms in the app and, with the account deletion page, on gettravelo.app.
27. **Indonesian** (`prompts/indonesian/`, 2026-12-24) — the app, the AI output and the legal documents; AI-translated, not reviewed by a native speaker yet.
28. **Error reporting** (`prompts/sentry/`) — Sentry in preview and production builds, with no user identity attached.

### Not started (MVP)
- **AI day plans, later parts** — cost ranges, group splits, locked activities, custom places.
- **Expenses, later parts** — other currencies with FX rates, split a bill equally between people, receipt photo, quick-add from every screen.
- **Plan vs reality** — plan ↔ expense link and the end-of-trip summary shareable as an image.

### Ideas recorded, not planned yet
- A QR code for the friend code (profile-upgrade O3).
- Leaving a trip as a linked friend (friend-invite D10).

### Next (after the MVP)
- Receipt photo / one-sentence expense entry parsed by AI.

---

## 3. Screens and flows

### 3.1 Navigation shape
```
Root Stack (a gate decides which group exists)
├── (auth)                 Signed out only
│   ├── /welcome           Welcome + sign-in sheet (Google, Discord, e-mail)
│   ├── /email             E-mail address
│   └── /code              6-digit code from the e-mail
├── /onboarding            Signed in without a profile: profile setup
├── /settings              Settings (signed in, above the drawer, no pill)
├── /edit-profile          Nick and interests
├── /avatar                Full-screen avatar preview, always dark
├── /legal/[doc]           Privacy policy and terms
├── /discover              Discover places (from the home screen without a trip)
├── /auth/callback         OAuth redirect landing (redirects by state)
├── (drawer)               Signed in with a profile. Side panel with all trips (swipe from the left edge only on "Podróż")
│   └── (tabs)             Floating pill with four screens
│       ├── /              Podróż    — the current trip (home screen)
│       ├── /expenses      Wydatki   — budget, who spent what, timeline, add expense
│       ├── /plan          Plan      — empty state without a trip; with a trip a „Plan” (AI trip plan) / „Odkryj” (Discover) switch
│       └── /profile       Profil    — photo, nick, travel stats; gear → /settings
├── /trips/new/*           Create-trip wizard (nested Stack, 4 steps)
├── /trips/[tripId]/friends People of the trip (organizer only)
└── /trips/[tripId]/photos Full-screen photo viewer
```
The pill is not shown in the wizard or in the photo viewer. Without a trip the screen "Plan" shows loading, an error or an empty state with „Utwórz podróż”; when there is a current trip, the title is replaced by a „Plan” / „Odkryj” switch: „Plan” shows the AI trip plan (`prompts/ai-trip-plan/`), „Odkryj” shows Discover places inside the tab (`prompts/plan-discover-switch/`).

### 3.2 Home screen — "Podróż" (`/`)
Shows the **current trip**: the one chosen in the side panel (remembered on the phone), else the **default trip** (the soonest upcoming or ongoing one, else the most recently ended). Follows the light / dark theme.

States: loading (skeleton hero), error (retry), empty (no trips, "Utwórz podróż"), trip, and offline (banner at the bottom).

The trip view, top to bottom:
- **Hero** — the cover photo, darkened towards the text, with the trip name, dates and number of days. Over it: a round menu button (☰, top-left, opens the side panel) and a round ⋮ button (top-right, opens the trip menu).
- **Metrics** — the length of the trip, the number of travellers and the daily budget.
- **Photo strip** — a "+" tile, then the trip's photos ordered by date taken.
- **"Loty"** — the outbound and return routes in airport-local time; tapping the card opens a sheet with every leg and layover (also offline), where the organizer can import a ticket („Importuj bilet”).
- **"Podróżni · N"** — "Ty" plus the friends' names; the organizer's "Edytuj" opens the people of the trip (add, rename, interests, remove; someone with expenses cannot be removed). A linked friend sees "<organizer's nick> (organizator)" (or "Organizator" without a nick), "Ty", then the others.
- **A linked friend's view** is read-only (their own expenses excepted, D15 in `prompts/expenses/plan.md`): no ⋮, no "Zmień" on the budget, no "+" photo tile, no delete in the photo viewer, and no photo strip on a trip without photos.
- **"Pogoda"** — the temperature at the destination; tapping opens the hours, high / low and rain. Hidden after the trip and in countries without data.
- **"Budżet"** — the daily budget and the total for the trip, then the signed-in user's own spending as a chart (style chosen in Settings; tapping opens "Wydatki"); "Zmień" opens the budget sheet; a sync indicator shows while a change has not been sent.

### 3.3 Side panel
"Twoje podróże", with sections "Nadchodzące" (not ended yet, soonest first) and "Minione" (most recently ended first). A row has a thumbnail, the name (2 lines) and the dates; the open trip is marked. Tapping another trip makes it the current trip and closes the panel. Footer: "Nowa podróż" (starts the wizard). Loading, error, empty and offline states exist.

### 3.4 Trip menu (⋮)
A bottom sheet with: **"Nazwa i zdjęcie"** (rename up to 60 characters, change the cover — a cover is always required), **"Osoby w podróży"** (add, rename, interests, remove), **"Zmień budżet"** and **"Usuń podróż"** (a confirmation sheet; afterwards the home screen shows the default trip or the empty state and a "Podróż usunięta." snackbar). Rename, cover change and delete go straight to Supabase and are **disabled offline**.

### 3.5 Create-trip wizard (`/trips/new`)
Four steps. Each step validates its slice with a Zod schema on "Dalej". Leaving with entered data asks through the in-app confirm dialog ("Odrzucić wpisane dane?").

1. **Flights** — "Wczytaj bilet" (ticket import), a "Lot tam" / "Powrót" switch shows one direction at a time. Segment cards with airport search (a bundled list of ~3,150 airports), date/time pickers in the airport's local time, an optional flight number, "Dodaj przesiadkę" for layovers, layover labels between segments, and a stepper for the number of companions (0–19). The return is suggested as the outbound reversed, and its date picker opens at the outbound arrival.
2. **Friends** — a card per friend with one field, the name, and at least one interest chosen in a sheet. Skipped when travelling alone.
   - A friend with an account is added through "Ma Travelo? Użyj kodu": a sheet with one field, checked after the 6th character, and "Wklej". The card then shows their nick and interests, read-only; "Odłącz" empties it, with "Cofnij".
   - Code messages stay under the field: "To Twój kod.", "Nie ma użytkownika z tym kodem.", "Ten znajomy jest już dodany.", "Połącz się z internetem, żeby sprawdzić kod.", "Nie udało się sprawdzić kodu. Spróbuj ponownie.", and one for the daily limit.
   - "Dalej" with a missing name or interests opens a full-screen message saying who lacks what and why it matters.
3. **Budget** — a daily amount per person (without flights) and a currency (destination currency, PLN, EUR, USD); with friends a „Razem / Osobno” switch (one amount for everyone / an amount per person); shows each person's total and the group total for the trip.
4. **Summary** — the trip name (default "<from city> → <destination city>", max 60), the cover, and cards with "Zmień" back to each step. "Utwórz podróż" saves (needs internet) and returns home; the new trip becomes the current trip.

### 3.6 Budget sheet
Changes the daily budgets with the same „Razem / Osobno” switch as the wizard (currency fixed to the trip's base currency). Works **with or without internet**; the indicator shows "Czeka na wysłanie" (pending) or "Nie udało się wysłać" (failed, with retry).

### 3.7 Photos
- Add up to 20 photos at a time from the gallery. Each is downscaled (longer side ≤ 2048 px), re-encoded as JPEG **without EXIF (so without GPS)**, and uploaded with a 480 px thumbnail, one at a time. It appears at once with its sending or failed state.
- Tapping a photo opens a full-screen viewer (swipe, counter, delete with a confirmation).
- Adding and deleting need internet. Photos already seen show offline (the list is copied to SQLite; the images stay in the image cache).
- Photos not yet sent are lost if the app closes.

### 3.8 Sign-in and profile setup
- **Welcome** (always dark, a full-screen cover photo): "Witaj w Travelo", one sentence, "Zaloguj się".
- **Sign-in sheet:** "Kontynuuj z Google", "Kontynuuj z Discordem", "Kontynuuj z e-mailem".
  - Google and Discord open the system browser and come back to the app.
  - A cancel does nothing; a failure shows fixed copy for that provider.
  - The buttons use Google's and Discord's own brand colours (a written exception to the design context).
- **E-mail:** the address, then "Wyślij kod" → a 6-digit code from the e-mail.
  - The code is checked as soon as the 6th digit is typed.
  - "Wyślij kod ponownie" becomes available after 60 s.
  - A wrong code keeps the digits and shows an error.
- **Profile setup**, on the first sign-in only, and it cannot be skipped (name and photo suggested from Google / Discord):
  - an optional photo (gallery, square crop);
  - a nick: 3–20 characters `a–z 0–9 _ .`, starts with a letter, lowercased as you type, unique ("Ten nick jest zajęty.");
  - at least one of the 17 interests;
  - then "Zapisz i zaczynamy" → "Podróż". A failed save scrolls to the first error.
- **Offline:** the banner shows and the sign-in and save buttons are disabled. A signed-in user with a profile opens the app offline normally.
- **Signing out:** everything of the previous user is erased from the phone (including cached images and files; theme and language stay), then the welcome screen shows. It happens when the server ends the session, or when the account was deleted (checked once at startup in the background), and when the user signs out in Settings (see 3.9).

### 3.9 Profile and Settings (`/profile`, `/settings`)
- **Profil:** the title "Profil" with a gear (→ Settings), the round photo and the nick with a "PRO" badge (solid brand green; only with an active PRO subscription), "Twoje zainteresowania" with "Edytuj" (→ Edytuj profil), a card "Twój kod znajomego" with the code, a copy button and a share button (system share sheet with "Dodaj mnie do podróży w Travelo. Mój kod znajomego: …"), then the card "Twoje podróże" with Podróże, Kraje, Dni w podróży, Loty, Przelecone km.
  - The numbers count trips that already ended (end date before today on the phone); an ongoing trip does not count yet. A trip's country is its destination airport's country; days are inclusive; every flight segment is one flight; km is the great-circle distance between the airports, summed.
  - "Minione podróże" below the stats: a row of cards scrolled sideways, one per ended trip (same set as the stats, newest first, also trips the user joined as a linked friend): cover darkened towards the bottom, the destination city in a pill top-right, the name and "N znajomych" / "Podróż solo" with the date and number of days bottom-left. "Zobacz wszystkie" opens the side panel. Tapping makes it the current trip and opens "Podróż". Loading: two pulsing cards; none: "Tu pojawią się Twoje zakończone podróże."; no list and no copy: "Nie udało się wczytać podróży." (no retry). Works offline from the copy.
  - They come from the trip list, so they show offline too. Loading: pulsing blocks; no list and no copy: "–"; no past trips: "0".
  - The photo: a pulsing circle until it is shown (also offline), a person placeholder without a photo; after an offline start it loads when the phone is back online.
  - Tapping the photo opens a full-screen dark preview (close, three dots → "Zmień zdjęcie" / "Usuń zdjęcie"). Without a photo it opens the gallery directly. After a change the preview stays with the new photo; a removal needs no confirmation and closes it. Offline the preview works, but the dots are disabled with the reason; without a photo the circle is disabled.
- **Ustawienia** (`prompts/settings-redesign/`): a round back button and a centred title; then the small round photo (not tappable), the nick and the account e-mail (hidden when it cannot be read); a "Przejdź na PRO" banner without PRO (opens our paywall: monthly or yearly); two cards of rows: "Subskrypcja" for PRO users (opens the RevenueCat Customer Center), "Edytuj profil", "Motyw" (Systemowy / Jasny / Ciemny, chosen in the row), "Język" and "Wykres budżetu" (these two open a bottom sheet); all three apply at once and are kept on the phone; "Mapy offline i zapisane podróże" (disabled, "Wkrótce"), and "Polityka prywatności", "Regulamin" (open `/legal/privacy` and `/legal/terms`), version; then the two buttons at the bottom.
- **Edytuj profil:** nick and interests as in the profile setup; save is disabled without a change, offline and with an invalid nick; no limit on nick changes.
- **Usuń konto:** disabled offline with "Połącz się z internetem, żeby usunąć konto.". A dialog warns what disappears and enables the button only after the user types their own nick. It erases the account, profile, photo and every trip the user organizes with its plans, expenses and photos, also for linked friends. In other people's trips the user's nick and expenses stay as a friend without an account. Afterwards the welcome screen says "Konto usunięte.". A failure says photos may already be gone and allows a retry; a nick changed on another phone asks for the current one and erases nothing.
- **Wyloguj się:** at the bottom. It asks "Wylogować się?" first; the message warns when budget changes were not sent yet (they are lost). Disabled offline with "Połącz się z internetem, żeby się wylogować.". Signing out ends the session on this phone only.

---

## 4. Domain model

Canonical definitions are Zod schemas in `src/schemas/` (the planned monorepo layout in `docs/architecture/overview.md` is the target; the app currently sits at the repo root). Constants are `XSchema`, types are `X = z.infer<typeof XSchema>`.

```
Money          { amountMinor: int, currency: ISO4217 }
CostEstimate   { minMinor: int, maxMinor: int, currency: ISO4217, perPerson: boolean }

Trip           { id, ownerId, name (1–60), destination: IATA,       // destination = outbound's final airport
                 coverImageUri,                                     // required: 'preset:<id>' | 'photo:<uuid>'
                 startDate, endDate,                                // dates derived from flights
                 baseCurrency, dailyBudget: Money,                  // organizer's per day, without flights; friends' on TripMember.dailyBudgetMinor
                 budgetUpdatedAt, createdAt }                       // last write wins on sync

TripMember     { id, tripId, userId: string | null,                 // null = friend without an account
                 displayName, role: 'owner' | 'viewer',
                 interests: InterestTag[], budgetLevel?, pace?, dietaryNotes? }

Airport        { iata, name, city, countryCode, timezone: IANA, currency, large, latitude, longitude }   // bundled list, not a server table
FlightSegment  { id, tripId, direction: 'outbound' | 'return' | 'internal', order,
                 flightNumber?, fromIata, toIata, departAt, departTz, arriveAt, arriveTz }
               // A layover is the gap between consecutive segments of one direction. Derived, never stored.

TripPhoto      { id (client UUID), tripId, takenAt?, createdAt? }   // takenAt = camera clock, no time zone
TripBudgetChange / LocalTripBudgetChange   // a budget change made on the device; its own outbox row

Profile        { id (= auth user id), username (unique, 3–20, a–z 0–9 _ .),
                 friendCode (6 chars, server-generated, no 0 O 1 I L),
                 interests: InterestTag[] (≥ 1), avatarId: uuid | null,     // photo in the private `avatars` bucket
                 createdAt, updatedAt }
```

Also in code, described in `docs/architecture/shared.md`: `Expense` / `LocalExpense` (`expense.ts`), the trip plan (`trip-plan.ts`), day replan and plan changes (`day-replan.ts`, `plan-adjust.ts`), places (`place.ts`), tickets (`ticket.ts`) and weather (`weather.ts`). `OutboxEntry` is not used: local rows carry their own sync state.

Key facts:
- The **organizer is not a `TripMember` row**; traveller count = members + 1.
- Members are shown sorted by name (no stored order).
- Budget is **a daily amount per person, without flights** (the organizer's on the trip, each friend's on the member). Totals for the trip = daily × trip days; unspent money carries over to the next day.
- Trip dates come from the flights. Times are stored as airport-local wall clock + IANA zone, never converted through the device time zone. A local time that does not exist (DST gap) is rejected, not shifted.
- Money is **integer minor units + ISO 4217 code**, with digits from a static table. No floats for money.

---

## 5. Data and offline behavior

| What | Where it lives | Works offline? |
|---|---|---|
| Create a trip | Supabase (`create_trip` RPC) | **No** — needs internet |
| Rename, cover, delete trip | Supabase | **No** — disabled offline |
| Add, change, remove people of a trip | Supabase (`add_trip_member`, `remove_trip_member`, column update) | **No** — the list is visible, actions are disabled |
| Trip photos (add, delete) | Supabase Storage + `trip_photos` | **No** |
| **Daily budgets** | SQLite first, synced to Supabase | **Yes** — last write wins by `budgetUpdatedAt` |
| Read the trip list and any trip opened before | SQLite copies of Supabase data | **Yes** — read-only |
| Chosen (current) trip | SQLite only, never sent to Supabase | **Yes** |
| Photo list | SQLite copy | Yes (read-only; signed URLs expire after 1 h, images stay in the image cache) |
| Own profile | Supabase `profiles`, SQLite copy | Read: **yes** (read-only copy). Creating it needs internet |
| AI trip plan | Supabase, SQLite copy (no place names; coordinates ≤ 30 days) | Read: **yes** (read-only copy). Generating and changing: no |
| Ticket import | Edge Function; the boarding-pass scan runs on the phone | File: **no**. Scan (wizard only): **yes** |
| Discover places | Edge Function, results in memory | **No** |
| Weather | Edge Function, in memory for one hour at most | **No** — a forecast already on screen stays for up to one hour |
| Sign-in | Supabase Auth | **No** — a signed-in user stays signed in offline |
| Sign-out | Supabase Auth, then the phone's data is erased | **No** — the button is disabled offline |
| Profile stats | Computed on the phone from the trip list copy | **Yes** |
| **Expenses** | SQLite, the local row is its own outbox entry, synced to Supabase | **Yes** (decided; see below) |

**Offline scope (MVP decision):** expenses and changes to a trip's daily budgets work offline. Everything else is server-first. Read-only copies cover the trip list (with each trip's destination and flight routes, for the profile stats — profile-screen D11), every trip opened on the phone, the user's own profile (auth-onboarding D9), and the AI trip plan (plan-offline). Extending offline to other entities is a new decision for Kacper.

**Budget sync:** `setBudget` writes a `pending` row to `trip_budget_changes` in SQLite with no network. A sync worker sends it with `rpc('set_trip_budget')` (organizer + friends in one call, last write wins by `budget_updated_at`). Unreachable → stays `pending` and retries with backoff (1 s × 2ⁿ, max 5 min); refused → `failed` and visible. It runs on start, on reconnect, on app foreground, after each save and on a timer.

**Reading when unreachable:** a request that gets no answer within 20 s counts as "unreachable" and falls back to the SQLite copy. A trip never opened on the phone has no copy, so choosing it offline shows the error state.

**Sync status** of a change made on the phone: `synced | pending | failed`.

**Auth:** a real account is required (Google, Discord or an e-mail code); there are no anonymous sessions. Signing in again after a reinstall restores access to the trips. Whenever the phone is signed out, all local user data is erased first.

---

## 6. Backend

- **Supabase:** Postgres, Auth (Google and Discord OAuth with PKCE, e-mail OTP code; anonymous sign-ins off), Row Level Security, Storage. Edge Functions: `delete-account` (the only way to erase an account), `recommend-places`, `generate-trip-plan`, `place-details`, `replan-day`, `adjust-plan`, `extract-ticket`, `weather`, `search-towns`, `unlock-trip` (not deployed yet).
- **Tables:** `trips`, `trip_members`, `flight_segments`, `trip_photos`, `expenses`, `trip_plans`, `trip_plan_drafts`, `plan_change_requests`, `ai_usage` (daily limits), `profiles`. RLS on all of them. In general the owner reads and writes and a linked member (`trip_members.user_id`) only reads; the exceptions (own expenses, plan proposals, server-only tables) are in `docs/architecture/backend.md`.
- **`profiles`:** one row per user. The user reads, creates and updates only their own row, and never deletes it. The friend code is set by a server trigger and cannot be changed by the app.
- **Storage:**
  - A private bucket `trip-photos`, JPEG only, 10 MiB per file. Objects are `<tripId>/<photoId>.jpg` and `<tripId>/<photoId>_thumb.jpg`, shown through signed URLs valid for 1 hour. Deleting a trip removes its files first.
  - A private bucket `avatars`, JPEG only, 2 MiB. Objects are `<userId>/<avatarId>.jpg`, and only the owner can access them.
- **RPC:** `create_trip(trip, members, segments)` — one transaction, idempotent per id; a member with a friend code is linked to that account by the server (the app never sends an account id).
- **RPC (people of a trip):** `add_trip_member(member)` and `remove_trip_member(trip_id, member_id)`, organizer only (friends-edit).
- **Friend invite:** `find_profile_by_friend_code` (nick + interests only), `trip_organizer_username` (the organizer's nick, only for the trip's people). Only the server sets `trip_members.user_id`, and only from a friend code.
- **Migrations** mirror the Zod schemas. Order for any data change: Zod → migration → regenerate types (`pnpm db:types`) → parity check. Applied migrations are never edited. Kacper pushes migrations to the project.
- **Tests:** plain-SQL RLS tests in `supabase/tests/` (`pnpm test:db`, needs `DB_URL` and, for Storage, a local Supabase in Docker).

### External services
| Service | For | Called from |
|---|---|---|
| Google Places API | Real places (attractions, food); only `placeId` is stored long-term, coordinates up to 30 days | Edge Function |
| Google Gemini (Gemini API, AI Studio key) | Trip plans, day replans, plan changes, Discover reasons, tickets; JSON-schema structured output generated from Zod | Edge Function only |
| Google Weather API | Weather on Home | Edge Function |
| RevenueCat | PRO subscription and one-trip purchase | App (SDK) and Edge Functions (PRO check, trip unlock, account deletion) |
| Brevo (SMTP) | Sign-in code e-mails from `no-reply@gettravelo.app` | Supabase Auth |
| Sentry | Errors and performance in preview / production builds | App |
| Google Routes API (planned) | Travel times | Edge Function |
| An FX rates API (planned) | Multi-currency expenses | Edge Function |

The Gemini model comes from two secrets, never hardcoded: `GEMINI_MODEL` (Discover places, tickets; `gemini-3.8-flash`, places-legal-navbar D20) and `GEMINI_PLAN_MODEL` (trip plan, day replan, plan changes). Free tier only in development, paid before release (D17).

### AI rules
- The model **never invents places**: Places candidates → the model selects and orders them by `placeId` → output parsed with Zod → any `placeId` outside the candidate set is rejected.
- Prices (not in the plan yet) are **estimates shown as ranges** with a `~` prefix, never exact amounts.
- Keys never ship in the app. AI calls are rate-limited per user per day.

---

## 7. Frontend

- **Stack:** Expo SDK 58, React Native 0.88, React 19.3 (New Architecture, React Compiler, typed routes), expo-router, TypeScript strict, TanStack Query, Zod, `expo-sqlite`, `@supabase/supabase-js`, i18next, lucide icons.
- **Fonts:** Inter (body) and Manrope (headings).
- **Folders** (`src/`): `app/` (routes only), `components/` (shared UI), `features/` (`auth`, `discover`, `drawer`, `expenses`, `home`, `legal`, `nav`, `plan`, `profile`, `ticket-import`, `trip-create`, `trip-photos`), `hooks/` (TanStack Query hooks), `data/` (repositories, Supabase client, SQLite store, sync), `lib/` (pure logic: time zones, layovers, money, airport search, travel stats), `schemas/`, `providers/`, `i18n/` (pl / en / id dictionaries), `theme/` (tokens and light/dark themes), `test/` (helpers), `__tests__/app/` (route tests).
- **Data access:** screens use hooks → a `TripRepository` or a `ProfileRepository` interface, and the session comes from a `SessionProvider`. The app's implementations are Supabase + SQLite; tests use in-memory ones.
- **Design rules:** all colors, spacing, radii and type come from theme tokens (no hardcoded values); all text goes through i18n keys; touch targets ≥ 44 pt; money is always shown with its currency; every screen has loading, empty, error and (where relevant) offline states. See `context/design-context.md`.
- **Reusable pieces:** `PillNav`, `ConfirmDialog`, `BottomSheet` (swipe down to close), `Snackbar`, `OfflineBanner`, `SyncIndicator`, `PrimaryButton`, `TextButton`, `IconButton`, `HeroIconButton`, form fields (`TextField`, `AirportField`, `DateTimeField`, `AmountField`), `Chip`, `InterestChips`, `Stepper`, `SegmentedControl`, `Card`, `CoverPicker`, `TripHero`, `SkeletonBlock` (pulsing placeholder); for forms without a wizard, `AuthFormScreen` (`src/features/auth/`), `Fab`.

---

## 8. Principles that shape every feature

- **Built for one hand, on the move.** Primary actions sit in the thumb zone.
- **Adding an expense takes under 5 seconds** from the Expenses screen (quick-add, category chips; the trip's base currency is fixed for now).
- **Local first for the offline scope.** Saving never waits for the network; the UI reads from SQLite.
- **Zod is the single source of truth.** Validate at every boundary: forms, server responses, SQLite rows, external APIs, AI output.
- **Privacy:** GPS is never read or stored from photos; no secret keys in the repo.

---

## 9. Known gaps (short list)

The full list is in `docs/architecture/known-limitations.md`. The ones that matter for product decisions:
- The Plan tab shows an empty state without a current trip.
- Photos not yet sent are lost if the app closes.
- Sign-in:
  - Sign in with Apple is needed before an iOS release;
  - Google's consent screen is still in testing mode;
  - in Expo Go, sign-in only comes back to the app through `127.0.0.1` (not a LAN IP).
- Retrying "Utwórz podróż" after a lost response can create a second trip.
- Several device checks (iOS, dark mode, large fonts, TalkBack/VoiceOver) are still pending for the pill navigation.
- The planned monorepo layout (`apps/mobile`, `packages/schemas`, see `docs/architecture/overview.md`) is not applied yet; the app is a single package at the repo root.
