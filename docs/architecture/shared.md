# Shared contract (Zod)

Zod schemas in `src/schemas/` are the single source of truth for every data shape, shared by the app, SQLite, Supabase and (later) Edge Functions.

## Zod is the single source of truth
- Every entity, API payload, Edge Function input/output, AI output, and form lives as a Zod schema in `src/schemas/` (planned move to `packages/schemas`, not adopted yet).
- TypeScript types come **only** from `z.infer`. Never hand-write a type that duplicates a schema.
- The JSON Schema sent to the LLM is **generated from Zod** (`z.toJSONSchema`), never hand-written.
- SQL migrations mirror the schemas. Any data change goes in this order: **Zod → migration → regenerate Supabase types → parity check passes.**
- Validate at every boundary: incoming requests, AI responses, external API responses, form input.

## Conceptual model

Conceptual model. **Canonical definitions live in `src/schemas/`** (planned move to `packages/schemas`, see [overview](overview.md)) — if this section and the schemas disagree, the schemas win and this section gets updated. Schema constants are named `XSchema`, types `X = z.infer<typeof XSchema>`.

```
Money          { amountMinor: int, currency: ISO4217 }
CostEstimate   { minMinor: int, maxMinor: int, currency: ISO4217, perPerson: boolean }

Trip           { id, ownerId, name, destination: IATA,     // destination = outbound's final airport
                                                           // name: organizer's, default "<from city> → <destination city>", ≤ 60 chars
                 coverImageUri,                            // required cover: 'preset:<id>' (bundled) | 'photo:<uuid>' (Storage)
                 startDate, endDate,                       // derived from flights
                 baseCurrency, dailyBudget: Money,         // organizer's budget per day, without flights; friends' on TripMember.dailyBudgetMinor
                 budgetUpdatedAt,                          // last budget change; last write wins on sync
                 createdAt }

Profile        { id,                                      // = auth user id; one per account
                 username,                                 // unique nick, 3–20 chars a–z 0–9 _ ., starts with a letter
                 friendCode,                               // 6 chars, server-generated, no 0 O 1 I L; shown on the Profile tab (profile-upgrade)
                 interests: InterestTag[],                 // at least 1
                 avatarId: string | null,                  // photo in the private `avatars` bucket
                 createdAt, updatedAt }

TripMember     { id, tripId, userId: string | null,      // null = friend without an account
                 displayName, role: 'owner' | 'viewer',
                 interests: InterestTag[], budgetLevel?: 'low' | 'mid' | 'high',
                 pace?: 'relaxed' | 'normal' | 'intense', dietaryNotes?: string }
                 // budgetLevel / pace optional until member editing exists

Airport        { iata, name, city, countryCode, timezone: IANA, currency: ISO4217, large: boolean,
                 latitude, longitude }                    // coordinates for the km stat (profile-screen D12)
               // bundled static list (src/data/airports.json), not a server table

FlightSegment  { id, tripId, direction: 'outbound' | 'return' | 'internal', order: int,
                 flightNumber?, fromIata, toIata,
                 departAt, departTz, arriveAt, arriveTz }
               // Layover = gap between consecutive segments. Derived, not stored.

Day            { id, tripId, date, area?, notes? }

Activity       { id, dayId, startTime, endTime,
                 kind: 'sight' | 'food' | 'transport' | 'free' | 'layover',
                 title, placeId?, memberIds: string[],   // subset of members = group split
                 estimatedCost?: CostEstimate,
                 source: 'ai' | 'user', locked: boolean } // locked survives regeneration

Expense        { id, tripId,                              // id is a client-generated UUID
                 memberId: string | null,                  // who spent it; null = the organizer (not a TripMember)
                 name, amount: Money,                      // always the trip's baseCurrency (for now)
                 category: 'food' | 'transport' | 'stay' | 'activities' | 'other',
                 spentOn: date,                            // local calendar date
                 createdAt, updatedAt, deletedAt: string | null }
               // later: dayId / activityId (plan ↔ reality), split between several people

LocalExpense   // device only (SQLite), the row is its own outbox entry
               Expense & { syncStatus: 'synced' | 'pending' | 'failed', syncError?, attempts: int, lastAttemptAt? }

TripBudgetChange // a budget change made on the device, possibly offline
               { tripId, organizerDailyBudget: Money, members: { memberId, dailyBudgetMinor }[], updatedAt }
LocalTripBudgetChange // device only (SQLite), the change is its own outbox row
               TripBudgetChange & { syncStatus, syncError?, attempts: int, lastAttemptAt? }

OutboxEntry    // device only (SQLite) — not used: expenses and budget changes keep sync state on their own row
               { id, entity: 'expense', entityId, op: 'upsert' | 'delete',
                 payload: Expense, attempts: int, createdAt, lastAttemptAt? }

DayPlanDraft   // AI output, validated before anything is saved
               { dayId, activities: Array<{ placeId, kind, startTime, endTime,
                 memberIds, estimatedCost, reason }> }
```

## Implemented schemas and tables
Zod schemas in `src/schemas/` (constants `XSchema`, types `X = z.infer<typeof XSchema>`):
- `common.ts` — `LocaleSchema` (`pl | en | id`, the app and AI output languages; `LOCALE_LANGUAGE_NAMES` gives the names used in prompts), `CurrencyCodeSchema`, `IataCodeSchema`, `IanaTimezoneSchema`, `IsoDateTimeSchema` (with offset), `IsoDateSchema`, `LocalDateTimeSchema` (airport-local wall clock from forms; must be a real calendar date — `isLocalDateTime`), `MoneySchema` (integer minor units + ISO 4217).
- `ai-usage.ts` (play-release-blockers) — `AiQuotaKindSchema` (`places`, `trip_plan`, `ticket`, `ticket_rejected`, `day_replan`, `place_details`, `friend_lookup` (security-hardening), `plan_adjust`, `weather`, `town_search` (plan-towns)), kept equal to the `ai_usage_kind_check` constraint by `ai-usage-db-parity.test.ts`.
- `interests.ts` — `InterestTagSchema` (17 tags), `InterestGroupSchema` (6 groups), `INTEREST_GROUPS`.
- `airport.ts` — `AirportSchema` (iata, name, city, countryCode, IANA timezone, currency, large, `latitude` −90…90, `longitude` −180…180; profile-screen D12).
- `flight.ts` — `FlightSegmentSchema` (arrival after departure as instants), `FlightRouteSchema` (`{ fromIata, toIata }` — a segment's route on the trip list, profile-screen D11).
- `member.ts` — `TripMemberSchema` (friends: role `viewer`; `userId` null for a friend without an account, the friend's account id once linked by code; `budgetLevel`/`pace` optional); `CreateTripMemberPayloadSchema` (friend-invite 2b: the snake_case member `create_trip` receives, with `friend_code` nullish and no `user_id`).
- `cover.ts` — `COVER_PRESET_IDS` (auckland, bali, beijing, jakarta, majorka), `CoverSchema` (`preset:<id>` | `photo:<lowercase uuid>`, a `z.templateLiteral`), `DEFAULT_COVER` (`preset:auckland`), `CoverChoiceSchema` (a cover, or `file://<path>` = a gallery photo picked but not sent; no whitespace-only or line breaks), `CoverUrlsSchema` (`{ url, thumbnailUrl }`, http(s) only via `HttpUrlSchema` in `common.ts`).
- `trip.ts` — `TripSchema` (`name` 1–60 chars, required `coverImageUri: Cover`, `dailyBudget` (organizer's daily amount > 0), `budgetUpdatedAt`, end ≥ start, budget in base currency), `TripSummarySchema` (+ `travellerCount`, optional `coverUrls` — only on a `photo:` cover), `TripOverviewSchema` (`{ trip: TripSummary, members, segments, organizerUsername? }` — the organizer's nick, only for a linked member, friend-invite D4), `TripListItemSchema` (`id`, `name`, `destination`, `flights: FlightRoute[]` in any order, `coverImageUri`, optional `coverUrls` as above, `startDate`, `endDate`, optional `travellerCount` (organizer + members, from `trip_members(id)`; a copy kept from before lacks it, profile-upgrade A1) — one row of the side panel, also the input of the profile stats and past-trip cards), `TripListSchema` (array; also the device copy), `SelectedTripSchema` (`{ tripId }` — device only, the chosen trip).
- `sync.ts` — `SyncStatusSchema` (`synced | pending | failed`).
- `trip-budget.ts` — `TripBudgetChangeSchema` (`tripId`, `organizerDailyBudget`, `members[{ memberId, dailyBudgetMinor }]`, `updatedAt`), `LocalTripBudgetChangeSchema` (+ `syncStatus`, `syncError?`, `attempts`, `lastAttemptAt?`), `TripBudgetFormSchema` (`{ mode: 'shared' | 'individual', organizerDailyMinor, members[{ memberId, dailyMinor }] }`; shared mode = all equal, `addSharedModeIssues` from `create-trip-form.ts`, shared with the wizard's `BudgetStepInputSchema` `{ mode, currency, organizerDailyMinor, friendDailyMinor[] }`), `CurrentTripSchema` (`{ overview, budgetSyncStatus, fromCache }` — what the home screen shows).
- `supabase-config.ts` — `SupabaseConfigSchema`:
  - `url`: an https URL. http is accepted only for the hosts `127.0.0.1`, `localhost` and `10.0.2.2`, so a local Supabase can be reached from the machine or the Android emulator (trip-photos D36).
  - `key`: must start with `sb_publishable_`, so a secret key cannot ship in the app.
- `trip-photo.ts`:
  - `TripPhotoSchema`: `id` (a client UUID), `tripId`, optional `takenAt` and `createdAt`. `takenAt` is the camera's clock as `LocalDateTimeSchema`, a written exception to "timestamps with offset" (D12).
  - `ShownTripPhotoSchema`: adds the signed `url` and `thumbnailUrl` (http(s) only).
  - `TripPhotoListSchema`: the photos in display order; also the copy on the phone.
  - `PickedPhotoSchema`: `uri` and an optional `takenAt`. The gallery result is a boundary, so it is parsed.
  - GPS is never read or stored.
- `profile.ts` (auth-onboarding P1, D4):
  - `UsernameSchema`: 3–20 characters `a–z 0–9 _ .`, starts with a letter, no `..`, no trailing `.`; one error key `validation.usernameFormat`.
  - `FRIEND_CODE_ALPHABET` (31 characters, without `0 O 1 I L`), `FRIEND_CODE_LENGTH` 6, `FriendCodeSchema`; `FriendCodeInputSchema` (typed code: trimmed, uppercased, then `FriendCodeSchema`).
  - `FoundFriendSchema` (friend-invite): `{ username, interests }` — what the lookup by friend code returns, never the account id.
  - `ProfileSchema`: `id` = the auth user id, `username`, `friendCode`, `interests` (≥ 1), `avatarId` (uuid or null), `createdAt`, `updatedAt`.
  - `ShownProfileSchema`: adds an optional signed `avatarUrl`.
  - `ProfileEditInputSchema` (profile-settings): `username` and `interests` picked from `ProfileSetupInputSchema`, for the edit screen.
  - `ProfileSetupInputSchema`: the form. The nick is trimmed and lowercased; an empty one gives `validation.usernameRequired`. Interests ≥ 1 (`validation.interestsRequired`). `avatarUri` is a `file://` path or null.
- `provider-profile.ts` — `ProviderMetadataSchema` (the `user_metadata` fields read after a Google / Discord sign-in, parsed leniently: a wrong type counts as absent), `ProviderProfileSchema` (`suggestedUsername` nullable, `avatarUrl` nullable, https only on the provider's own avatar host), `providerProfile()` (never throws) — pre-fills the profile setup.
- `account.ts` (profile-settings) — `delete-account` contract: `DeleteAccountInputSchema` (`confirmUsername`, 1–64 chars), `DeleteAccountResultSchema` (`{ deleted: true }`), `DeleteAccountErrorSchema` (`invalid_input | unauthorized | username_mismatch | storage_failed | auth_failed`). The Edge Function imports this file by path.
- `legal.ts` (places-legal-navbar B2) — `LegalDocSchema` (`privacy` | `terms`, the `/legal/[doc]` route param) and `LegalDocumentSchema` (`title`, `updated`, `sections[{heading, paragraphs[]}]`), the shape of the i18n objects `legal.privacy` / `legal.terms`. Not stored anywhere: no table or migration.
- `place.ts` (places-legal-navbar C1, C3) — Google input `GooglePlaceSchema` / `GoogleNearbySearchResponseSchema` (Nearby Search (New) fields), app shapes `PlaceSchema` (`placeId`, `name`, `address?`, `types`, `location`, `googleMapsUri`), `PlaceRecommendationSchema` (+ `reason` ≤ 200 or null, `rating?` 1–5 and `ratingCount?` int ≥ 0 from Google `rating` / `userRatingCount` — a bad value drops only the field, places-photo-carousel D7, + `photos` ≤ `MAX_PLACE_PHOTOS` = 3, without the internal `photoRefs`). Photos (places-photo-carousel): Google `GooglePlacePhotoSchema` (`name` only `places/<id>/photos/<ref>` of `[A-Za-z0-9_-]`, `widthPx`, `heightPx`, `authorAttributions`; a bad photo is dropped with `photo_invalid {count}`, never the place), `GooglePhotoMediaSchema` (`photoUri`), app `PlacePhotoSchema` (`uri`, `width`, `height`, `authors[{name, uri?}]`); `PlaceSchema.photoRefs` stays inside the Edge Function. Also `RecommendPlacesRequestSchema` (`city`, `latitude`, `longitude`, `interests` 1–17 — capped at the number of interest tags, zod-cve-fix, `locale` `pl` | `en`), `RecommendPlacesResponseSchema` (≤ 10 places + `remainingToday`), `RecommendPlacesErrorSchema`, Nearby Search (New) `locality` city input `GoogleCitySchema` / `GoogleCitySearchResponseSchema` (id, displayName, location, types, formattedAddress?, googleMapsUri; `{}` → no cities; plan-nearby-cities step 2), the Gemini output `GeminiPlacePicksSchema` (its JSON schema is sent to Gemini as `responseJsonSchema`) and `PLACE_REQUESTS_PER_DAY` = 5. Shared with the `recommend-places` Edge Function by relative import.
- `ticket.ts` (ticket-import-ai step 1) — `TICKET_MAX_BYTES` 5 MB, `TICKET_IMPORTS_PER_DAY` 5 (Gemini calls), `TICKET_REJECTS_PER_DAY` 10, `MAX_TICKET_SEGMENTS` 8, `FLIGHT_NUMBER_PATTERN`; request `ExtractTicketRequestSchema` (`TicketMimeTypeSchema` PDF | JPEG, base64 capped at the decoded limit, optional `clientToday` `IsoDateSchema`), `TicketSegmentSchema` (direction, `fromIata` / `toIata`, nullable `flightNumber`, `flightDate`, airport-local `departAt` / `arriveAt` — null means missing, Z8), `ParsedTicketSchema` (optional `truncated: true` when the parser cut flights to 8; such a result is never complete), Gemini output `GeminiTicketSchema` (no free-text strings: enums, IATA and time patterns; its JSON schema is the `responseJsonSchema`), `ExtractTicketResponseSchema` (`source`, `complete`, `remainingToday`), `ExtractTicketErrorSchema`, camera scan `BoardingPassLegSchema` / `BoardingPassSchema` (1–4 legs, never a passenger name or booking reference). Shared with `extract-ticket` by relative import.
- `trip-plan.ts` (ai-trip-plan step 1) — request `GenerateTripPlanRequestSchema` (`PlanScopeSchema`, `PLAN_RADII_KM`, `extraCities` IATA only ≤ `MAX_EXTRA_CITIES` = 2, `PlanPreferenceSchema` chips, both pace chips rejected together, `townPlaceIds` ≤ `MAX_PLAN_TOWNS` = 3 unique Google ids, default `[]`; plan-towns), Gemini output `GeneratedPlanSchema` (days of `{date, cityId` (IATA or Google place id, checked against the city list)`, items ≤ 6 of {placeId, slot, reason ≤ 200, forPeople P1…P99}}`), stored `TripPlanSchema` / `StoredPlanDaySchema` (`cityIata` or `cityPlaceId`, never both; only `placeId`, forPeople `owner` | uuid — Google ToS), `PlaceDetails*` (≤ 40 ids; `websiteUri` http(s) or null, defaults to null; `WebsiteUriSchema` in `place.ts`), layover schemas (`LayoverIdSchema` L1/L2, `GeneratedLayoverSchema` / optional `GeneratedPlanSchema.layovers`, `StoredLayoverSchema` (required `direction` `outbound` | `return`) / optional `StoredPlanDay.layovers`, `planResponseJsonSchema(cityIds)` (per-request Gemini response schema), `LAYOVER_MIN_HOURS` = 8, `MAX_PLAN_LAYOVERS` = 2, `MAX_LAYOVER_ITEMS` = 3; plan-extras), `GeminiContentSchema` / `GeminiPartSchema` in `gemini.ts` (loose: thought signatures survive), `GenerateTripPlanResponseSchema`, `TripPlanErrorSchema`, `PlanSlotSchema`, `PlaceCategorySchema`, `PlanCitySchema` (`kind` `airport` | `place`), `MAX_PLAN_CITIES` = 6, `MAX_PLACES_CALLS_PER_PLAN` = 33, `CityPickSchema` (`cityIds` ≤ `MAX_PICKED_CITIES` = 10 short ids, Gemini's pick of nearby towns; plan-nearby-cities step 14), `MAX_PLAN_CANDIDATES` = 200, `PLANS_PER_DAY` = 3. Shared with both Edge Functions by relative import. Pure helpers in `src/lib/plan-*.ts` (cities, categories, people, preferences, validation, prompt).
- `town.ts` (plan-towns) — `search-towns` contract: `TownSearchRequestSchema`, `TownSuggestionSchema` (`placeId`, `name`, `region` or null), `TownSearchResponseSchema` (≤ `MAX_TOWN_SUGGESTIONS` = 5), `TownSearchErrorSchema`; `TOWN_SEARCHES_PER_DAY` = 100, `MAX_TOWN_DISTANCE_KM` = 300; raw Google answers `GoogleAutocompleteResponseSchema`, `GoogleTownDetailsSchema`. Pure helpers in `src/lib/town-search.ts` (request body, parsing, field masks).
- `trip-unlock.ts` (trip-pro) — `unlock-trip` contract: `UnlockTripRequestSchema` (`tripId`), `UnlockTripResponseSchema` (`status`: `unlocked` | `already_unlocked` | `no_purchase`), `UnlockTripErrorSchema`; `TripUnlockSchema` mirrors `trip_unlocks` (without the transaction id); `TRIP_PRO_PRODUCT_ID` = `trip_pro`.
- `plan-adjust.ts` (plan-offline) — `PlanAdjustReasonSchema` (fixed list, no free text), `PlanChangeTargetSchema` (`item` | `slot` | `day` | `place`), `PlanChangeRequestSchema` (mirrors `plan_change_requests`), `AdjustPlanRequestSchema` (propose / send / accept / reject) and responses, `GeneratedKeepSchema`, `AdjustPlanErrorSchema` (adds `expired`, `already_pending`, `already_in_plan`), `PLAN_ADJUSTS_PER_DAY` = 3. `trip-plan.ts` also has `PlanSettingsSchema`, `PlanMatchSchema`, `addedBy`, `requiredPlaceIds` and `MAX_REQUIRED_PLACES` = 10; `place.ts` has `PlaceLocationSchema`.
- `day-replan.ts` (day-replan step 1) — `REPLANS_PER_DAY` 5, `REPLAN_OTHER_MAX_LENGTH` 120, `DayReplanReasonSchema` (`rain` | `heat` | `place_closed` | `tired` | `other`), `ReplanDayRequestSchema` = discriminated union of `ReplanDayProposeSchema` (`tripId`, `date`, `fromSlot`, `reasons` 1–5 unique, `otherText` required non-blank iff `other`, `locale`) and `ReplanDayApplySchema` (`tripId`, `draftId`); `ReplanDayProposeResponseSchema` (`draftId`, `items` 1–6 `StoredPlanItem`, `places`, `remainingToday`), `ReplanDayApplyResponseSchema` = `TripPlanSchema`, Gemini output `GeneratedReplanSchema`. `trip-plan.ts` now exports `LocaleSchema`, and `TripPlanErrorSchema` also has `pro_required` and `not_found`. Helpers `src/lib/replan-{slots,merge,prompt,validate}.ts`; DB parity `src/schemas/__tests__/trip-plan-drafts-db-parity.test.ts`.
- `weather.ts` (home-weather) — `WeatherConditionSchema` (`clear | partly_cloudy | cloudy | wind | rain | thunderstorm | snow`), `WeatherRequestSchema` (`airport`, `date` or null), `WeatherHourSchema` (`time` with offset, `temperatureC`, `feelsLikeC`, `condition`, `isDaytime`, `rainChance` 0–100), `WeatherResponseSchema` (1–24 hours, `fetchedAt`), `WeatherErrorSchema`; Google input `GoogleForecastHoursSchema` (protobuf JSON leaves out zero values, hence the defaults). Not stored: no table and no phone copy.
- `preferences.ts` (profile-settings) — `ThemePreferenceSchema` (`system | light | dark`), `LanguagePreferenceSchema` (`system` + `LocaleSchema`), `ChartStylePreferenceSchema` (`line | bar | donut`, default `line`; trip-spend-chart); stored on the phone only.
- `expense.ts` also has `DailySpendSchema` (`{ spentOn, spentMinor }`, trip-spend-chart) — one point of the home line chart, output of `dailySpend()` in `src/lib/expense-budget.ts`; not stored.
- `index.ts` — re-exports the schemas.
- `auth.ts`:
  - `EmailSchema`: trimmed, lowercased, `validation.emailFormat`.
  - `OTP_CODE_LENGTH` 6, `OtpCodeSchema` (`validation.otpFormat`).
  - `EmailSignInInputSchema`, `EmailCodeInputSchema`.
- `create-trip-form.ts` — wizard input: `SegmentInputSchema` (each time must exist in its airport's zone — a time skipped when clocks go forward gives `validation.timeDoesNotExist`; arrival vs departure compared only when both exist), `FlightsStepInputSchema` (segment chain, return after outbound, first departure not before today at the departure airport, 0–19 companions), `FriendInputSchema` (`displayName`, `interests`, `friendCode` — null for a friend without an account, set once the code was found; friend-invite D12; without a code at least one interest, `validation.interestsRequired`, friends-edit D5. Input only: `TripMemberSchema` still accepts an empty list, because older trips have friends without interests), `FriendsStepInputSchema` (no two friends with the same code → `validation.friendDuplicate`), `BudgetStepInputSchema`, `TripDetailsInputSchema` (name trimmed, required, ≤ 60; required cover, `CoverChoiceSchema`), `CreateTripInputSchema` (flights, friends, budget, details); `AddFlightSegmentInputSchema` (`SegmentInputSchema` + direction outbound | return, joined with `.and` because Zod 4 cannot `.extend` a refined schema) and `AddFlightsInputSchema` (`tripId` UUID, 1–`MAX_TICKET_SEGMENTS` legs) for `TripRepository.addSegments`. Messages are i18n keys (`validation.*`).
- `trip-member-edit.ts` — editing the people of an existing trip (friends-edit): `TripFriendInputSchema` (alias of `FriendInputSchema`), `AddTripMemberInputSchema` (the id comes from the phone, so a retry adds nobody twice), `UpdateTripMemberInputSchema` (name and / or interests, at least one of them), `RemoveTripMemberInputSchema`.

**Server tables** (`supabase/migrations/20261006090351_trips.sql`, `20261102120000_expenses.sql`, `20261015182337_trip_photos.sql`, `20261015184306_trip_photos_storage.sql`, `20261018120000_trip_covers.sql`, `20261018150000_profiles.sql`, `20261020120000_friend_invite.sql` and `20261020130000_friend_invite_code_only.sql`, mirroring the schemas; row types generated into `src/data/database.types.ts`):
- `profiles` — one row per auth user.
  - Columns:
    - `id` (pk, references `auth.users`, on delete cascade);
    - `username` (unique, check = the `UsernameSchema` pattern);
    - `friend_code` (unique, check = 6 characters from the alphabet; set by `private.set_friend_code()` before insert, which overwrites any client value: pgcrypto bytes with rejection sampling, retried on collision);
    - `interests text[]` (≥ 1, ⊆ the 17 tags);
    - `avatar_id uuid` (null);
    - `created_at`, `updated_at`.
  - `private.touch_profile()` pins `id`, `friend_code` and `created_at` on update and sets `updated_at`.
  - A parity test (`profiles-db-parity.test.ts`) keeps the patterns, alphabet and columns in line with the Zod schemas.
- `trips` — `id`, `owner_id` (= `auth.uid()`), `name` (1–60), `cover_image_uri` (not null, default `preset:auckland`, check = the exact `CoverSchema` shape; a `photo:<uuid>` cover lives in Storage at `<tripId>/<uuid>.jpg` + `_thumb.jpg`, next to the trip's photos), `destination`, `start_date`, `end_date` (≥ start), `base_currency`, `daily_budget_minor` (bigint > 0, the organizer's budget per day; currency = `base_currency`; replaced `budget_per_person_minor` on 2026-11-04, backfill `private.daily_from_total` = `greatest(1, total / days)`), `budget_updated_at`, `created_at`.
- `trip_members` — `id`, `trip_id`, `user_id` (null = friend without an account; set only by `private.link_trip_member` from a friend code, friend-invite D12), `display_name` (trimmed, 1–40), `role`, `interests text[]` (⊆ the 17 tags), `budget_level`, `pace`, `dietary_notes` (≤ 200), `daily_budget_minor` (bigint > 0, the friend's budget per day, changed only through `set_trip_budget`); unique `(trip_id, user_id) where user_id is not null` (`trip_members_trip_user_key`).
- `flight_segments` — `id`, `trip_id`, `direction`, `position` (= `order`), `flight_number` (2–8), `from_iata`, `to_iata`, `depart_at`, `depart_tz`, `arrive_at` (> depart), `arrive_tz`; unique `(trip_id, direction, position)`.
- `trip_photos` — `id`, `trip_id` (deleted with its trip by cascade), `taken_at` (`timestamp without time zone`, nullable), `created_at`; an index on `trip_id`; no updates.
- `expenses` (`20261102120000_expenses.sql`, schema `src/schemas/expense.ts`) — mirrors `ExpenseSchema`; `trip_id` cascades with the trip (D17); composite FK `(trip_id, member_id)` → `trip_members (trip_id, id)` with RESTRICT (D18): a member with expenses, also soft-deleted ones, can't be deleted (23503), while deleting a trip or the organizer's account works (`expenses_rls.sql`). RLS: owner reads and writes any row of the trip; a linked member reads all, writes only rows with their own `member_id` (D15); no delete for anyone; column-level update without `id`, `trip_id`, `created_at`. `public.upsert_expense(expense jsonb)` (security invoker): upsert by `id`, a stale or repeated `updated_at` is a silent no-op.

**Storage** (`20261015184306_trip_photos_storage.sql`):
- A private bucket `trip-photos`, JPEG only, 10 MiB per file.
- Objects are `<tripId>/<photoId>.jpg` and `<tripId>/<photoId>_thumb.jpg`, with lowercase UUIDs. `private.trip_id_of_object(name)` returns null for any other name.
- A private bucket `avatars` (`20261018150000_profiles.sql`), JPEG only, 2 MiB:
  - objects are `<userId>/<avatarId>.jpg`;
  - `private.user_id_of_avatar(name)` reads the folder;
  - each user may insert / select / update / delete only in their own folder;
  - shown through a signed URL (1 h).

**SQLite tables** (`src/data/local-db.ts`, migrations v1–v6, `pragma user_version`):
- `expenses` (v5) — mirrors `LocalExpenseSchema`: `id`, `trip_id`, `member_id` (null = organizer), `name`, `amount_minor INTEGER`, `currency`, `category`, `spent_on`, `created_at`, `updated_at`, `deleted_at`, `sync_status`, `sync_error`, `attempts`, `last_attempt_at`; index on `trip_id`. Cleared by `clearUserData`, a trip's rows dropped by `forgetTrip`; a trip that only vanished from the server list keeps its rows (D22).
- `trip_overview_cache (trip_id, overview_json, cached_at)` — a copy of every trip read from Supabase on this phone; parsed with `TripOverviewSchema` (a corrupt copy counts as none). Copies of trips no longer on the server's list are deleted when the list is read.
- `trip_list_cache (id = 1, list_json, cached_at)` (v2) — the last list read from Supabase; parsed with `TripListSchema`.
- `selected_trip (id = 1, trip_id)` (v2) — the trip chosen in the side panel; parsed with `SelectedTripSchema`; forgotten when a new server list no longer has it.
- `trip_budget_changes (trip_id, amount_minor INTEGER, currency, members_json, updated_at, sync_status, sync_error, attempts, last_attempt_at)` — one unsynced budget change per trip (`amount_minor` = the organizer's daily amount, `members_json` (v6) = the friends' amounts; v6 dropped queued changes in the old whole-trip shape, B7) (its own outbox); parsed with `LocalTripBudgetChangeSchema`.
- `trip_photos_cache (trip_id, photos_json, cached_at)` (v3) — the last photo list read for a trip, parsed with `TripPhotoListSchema`.
  - The signed URLs in it expire after 1 h. The images themselves stay in expo-image's disk cache.
  - An invalid list is never written, and a corrupt one reads as none.
  - It is pruned with the list and dropped by `forgetTrip`.
- `my_profile_cache (id = 1, profile_json, cached_at)` (v4) — the signed-in user's own profile, without `avatarUrl` (signed URLs expire; the image stays in expo-image's cache under `avatar:<avatarId>`). Parsed with `ProfileSchema`; a corrupt copy reads as none.
- `clearUserData()` empties all six tables above in one transaction. It runs whenever the app is signed out (auth-onboarding D14).

The airport list is a static bundled file, validated row by row in its test (not parsed at runtime).

