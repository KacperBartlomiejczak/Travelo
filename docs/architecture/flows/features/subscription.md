# PRO: subscription and one trip (RevenueCat)

Entry: the "Go PRO" banner (subtitle "More from Travelo") and the "Subscription" row on Settings (`/settings`); the "PRO" badge on "Profile" (spoken as "PRO account"). PRO unlocks the day replan ([day-replan.md](day-replan.md)), "Adjust" and places from Discover in the plan ([plan-adjust.md](plan-adjust.md)), and specific towns in the AI plan ([ai-trip-plan.md](ai-trip-plan.md)); the Edge Functions check it again on the server. PRO comes from a subscription (every trip the user organizes) or from a one-time purchase for one trip (last section).

- **SDK setup:** `PurchasesProvider` (`src/providers/Purchases.tsx`, inside `SessionProvider` in `AppProviders`) calls `configurePurchases()` (`src/data/purchases.ts`) once per app run with `EXPO_PUBLIC_REVENUECAT_API_KEY`, validated by `RevenueCatConfigSchema` (`test_` / `appl_` / `goog_` keys only). A missing or invalid key is swallowed by the provider: everyone is non-PRO, nothing crashes.
- **Status:** `useIsPro()` = an active `travelo_pro` entitlement (`hasPro` in `src/lib/pro.ts`) on the RevenueCat `CustomerInfo`. `useProStatus()` is the same with `null` until RevenueCat has answered for this session. No server copy and no webhook (D1); the server asks RevenueCat itself.
- **Identity** (Z1, D5): the session's Supabase user id is the RevenueCat app user id.
  - signed in with a user id: if the SDK already holds that user (`Purchases.getAppUserID()`), its cached `getCustomerInfo()` status shows at once (works offline) and `logIn(userId)` refreshes it; a failed `logIn` keeps it. Another user in the SDK → not PRO until `logIn` answers.
  - signed in without a user id (offline start): the SDK's cached status, but the identity is not confirmed (D7). Once a token refresh gives the session its user id, the path above runs.
  - signed out (also at launch): not PRO, `Purchases.logOut()` (an anonymous-user rejection is ignored).
  - Every SDK answer belongs to the session (status + user id) it started for and is dropped once the session has changed; customer-info listener updates count only while signed in with a confirmed identity or on an offline start.
- **Paywall:** non-PRO users see the banner; a tap opens our own `ProPaywall` (last section) with monthly and yearly. The banner is disabled until `useIsProIdentityConfirmed()` is true, i.e. the SDK user is confirmed to match the session user, so a purchase can never be credited to a previous account left in the SDK (D6). The paywall published in RevenueCat is used only by app versions older than this one.
- **Customer Center:** PRO users see "Subscription" (first row of the first card) instead of the banner; a tap calls `RevenueCatUI.presentCustomerCenter()`; a rejection → `settings.subscription.error` ("Couldn't open your subscription. Try again."). Like the banner, the row is disabled (and a tap opens nothing) until `useIsProIdentityConfirmed()` is true, so Customer Center never manages a previous account left in the SDK (P6); no reason text for this case (Z8).
- **Offline:** banner and row are disabled with a reason under them (D3): "Connect to the internet to go PRO." and "Connect to the internet to manage your subscription."; the badge still shows from the SDK cache.
- **Tests:** `react-native-purchases` and `react-native-purchases-ui` are mocked globally (`src/test/mock-purchases.ts`, reset after each test in `jest.setup.ts`).

## Our paywall and PRO for one trip

`ProPaywall` (`src/features/pro/ProPaywall.tsx`, trip-pro D4, D5): a full-screen Modal, so it also works as a child of our open sheets. From a locked feature of a trip (organizer only: Plan, Discover, `RecalculateBar`, the proposals sheet, the plan form, or the server's `pro_required`) it offers one-time, monthly and yearly; from Settings monthly and yearly. RevenueCat still does products, prices and payments: offering `trip` (packages `one_trip`, `$rc_monthly`, `$rc_annual`) and the current offering. The text is in the app, so changing it needs a release.

- **Motion:** slides up from the bottom (`motion.paywall`); the yearly card has a turning border in brand green (`SpinningBorder`, an approved exception to "gradient means AI only", never the AI colours), dimmed when another plan is chosen, still with reduced motion.
- **Welcome** (`ProWelcome`, D6): after any purchase it replaces the offer in the same Modal: a plane draws a ring, the disk fills, the crown draws, then text and button (`motion.proWelcome`). There is no `/pro-welcome` route.
- **Subscription** (`useSubscribe`), **restore** (`restorePro`): offline and unconfirmed identity stop them before the store.
- **Status:** `useTripPro(tripId)` = subscriber, or a row in `trip_unlocks` (read by the trip owner through RLS, never stored on the phone). `unknown` shows neither locks nor the offer.
- **One-time purchase** (`useBuyTripPro`): `unlock-trip` first (an earlier payment may be unused) → only on `no_purchase` the store opens for `trip_pro` → `unlock-trip` again → the trip shows as PRO at once. If the server cannot be asked, no payment starts. One run at a time in the whole app.
- **Paid but not recorded:** with the one-time card selected the button becomes "Finish unlocking" and asks only the server until an unlock succeeds; the store stays closed meanwhile. The flag is in memory only and counts for the user, not the trip, because the server uses the oldest unused purchase.
- **Outcomes:** cancelled → nothing; waiting for approval → a calm note, the button keeps working (D3); price or product missing, offline, identity not confirmed, failure → text under the button; success → the welcome. It cannot be closed while buying.
- **Server:** [backend.md](../../backend.md) (`unlock-trip`, "PRO of a trip", `trip_unlocks`).
- **Deleting the trip** loses the purchase; `DeleteTripSheet` warns ([trip-edit.md](trip-edit.md)).

Plans and decisions: `prompts/revenuecat/plan.md`, `prompts/trip-pro/plan.md`.
