# Legal documents

Privacy policy and terms of use, Polish, English and Indonesian (`*.id.md`, a translation: the Polish version prevails, as its version line says):

- `privacy-policy.pl.md`, `privacy-policy.en.md`, `privacy-policy.id.md`
- `terms.pl.md`, `terms.en.md`, `terms.id.md`
- `delete-account.pl.md`, `delete-account.en.md`, `delete-account.id.md` (public account-deletion page required by Google Play; web only, not shown in the app)

The in-app screen `/legal/[doc]` shows the same text from i18n keys (`legal.*` in `src/i18n/locales/{pl,en,id}.json`). When a document changes, change both the file here and the i18n keys, and bump the version date.

## Public URLs (gettravelo.app)

The website build turns every `<doc>.<lang>.md` in this folder into a static page (`website/src/legal/`); Cloudflare Workers Builds deploys it from `main`. This README is never published. A new language is a new file here plus its line in `website/public/sitemap.xml`.

- https://gettravelo.app/privacy-policy.pl
- https://gettravelo.app/privacy-policy.en
- https://gettravelo.app/terms.pl
- https://gettravelo.app/terms.en
- https://gettravelo.app/delete-account.pl
- https://gettravelo.app/delete-account.en
- the same three as `*.id`

Cloudflare redirects the same addresses with `.html` to these, so old links keep working.

Cloudflare setting (repo owner): the Worker's Build watch paths must include `docs/legal/*` next to `website/*`, or a change here does not redeploy the site.

## Old URLs (GitHub Pages, until every link is switched)

`.github/workflows/legal-pages.yml` builds this folder with Jekyll (`_config.yml`, `README.md` excluded) and deploys it on every push to `main` that touches `docs/legal/`, or by hand (Actions → Legal pages → Run workflow).

- https://kacperbartlomiejczak.github.io/Travelo/privacy-policy.pl.html
- https://kacperbartlomiejczak.github.io/Travelo/privacy-policy.en.html
- https://kacperbartlomiejczak.github.io/Travelo/terms.pl.html
- https://kacperbartlomiejczak.github.io/Travelo/terms.en.html
- https://kacperbartlomiejczak.github.io/Travelo/delete-account.pl.html
- https://kacperbartlomiejczak.github.io/Travelo/delete-account.en.html
- the same three as `*.id.html`; the Indonesian in-app text links to `https://gettravelo.app/delete-account.id.html`

One-time setup (repo owner): GitHub → repo `Travelo` → Settings → Pages → Build and deployment → Source: **GitHub Actions**. The pages go live after the workflow first runs on `main`.

## Note for Kacper (not for users)

These texts were drafted by an AI assistant from what the app does (plan `prompts/places-legal-navbar/plan.md`, D12, D13, D17). They are not legal advice. **Have a lawyer review them before publishing**, in particular:

- **Address (art. 5 of the Polish e-services act, ustawa o świadczeniu usług drogą elektroniczną):** the provider must give an address (for a natural person: place of residence or a correspondence address). The terms and the privacy policy (Markdown and i18n) give the correspondence address ul. Różana 28/3, 62-600 Koło (Kacper, 21 Dec 2026). The stores also show the trader address publicly for monetized apps.
- **Unregistered business (działalność nierejestrowana, legal-launch D1):** the provider sells PRO as a natural person without a registered business. Check the revenue limit and how store payouts are taxed with an accountant; switch the documents to the business name and NIP if a sole proprietorship (JDG) is registered.
- **Supabase region:** section 4 of the privacy policy says Ireland (AWS eu-west-1); confirm it in the Supabase dashboard (Project Settings → General) before publishing.
- **Gemini paid tier:** the policy says the paid tier is used (D17: paid before release). Do not publish while the app runs on the free tier.
- **Age 16+**, the 14-day complaint deadline, the 14-day notice for changes and the 30-day notice for withdrawing features are drafting choices to confirm.
- Friends without an account: the policy relies on legitimate interest and on the organizer telling friends; a lawyer should confirm the art. 14 GDPR information duty is covered.
- Data processing agreement (DPA) with Supabase and Sentry, and the transfer mechanism (DPF / SCC) for Supabase, Google, Discord and Sentry.
- **Sentry (section 2.9, 21 Dec 2026):** "no longer than 90 days" covers the plans in use: Developer keeps errors, spans and profiles 30 days, the Business trial (until 31 Dec 2026) keeps errors 90 days (docs.sentry.io → Data Retention Periods). A paid plan with longer retention needs a policy change; the EU region is from the DSN host (`ingest.de.sentry.io`). The policy describes what `src/lib/sentry.ts` sends; change both together.
- **Brevo (sections 4, 5 and 6, 23 Dec 2026):** sends the sign-in code e-mails. The entity (Brevo, simplified joint-stock company, Paris), the server locations (OVH in France, Google Cloud in Belgium) and the support access from the USA and India come from its terms and their data processing agreement, annex 2 (https://www.brevo.com/legal/termsofuse/, read 23 Dec 2026). Section 6 (one month) follows the Brevo dashboard: Settings → Transactional emails → Retention rules, all senders, 1 month, "Never store previews" (set by Kacper, 23 Dec 2026); change both together. Check that the DPA is accepted for the Brevo account. If the mail provider changes, change the policy too.
- **RevenueCat (section 2.10, 21 Dec 2026):** the app passes only the Supabase user id (`Purchases.logIn`), no subscriber attributes; RevenueCat records app version, platform, OS version and country (checked on a customer in the RevenueCat dashboard). Data region not stated in the policy (not verified). Needs a DPA with RevenueCat.
- **Terms vs PRO (done 21 Dec 2026, legal-launch D2):** the basic version is free; section 7 describes PRO in general terms (store purchase, auto-renewal, cancelling in the store, refunds by the store, consumer rights kept) without a feature list or prices. Section 12 holds Apple's minimum terms for a custom EULA. A lawyer should check sections 7, 9.2 and 12.
- **PRO for one trip (25 Dec 2026, trip-pro):** terms 1.4, 7.1–7.8 and 9.2; privacy 2.10, 3, 4, 6 and 8; the account-deletion page. 7.8 says the purchase is lost with the trip or the account and cannot be moved (P3); a lawyer should check it against consumer law (digital service, right of withdrawal). The privacy policy lists what `trip_unlocks` stores; change both together.

## Store and paywall checklist (before launch, legal-launch step 4)

Nothing here is in code; each item is a setting in a dashboard.

- **RevenueCat paywall:** the published paywall (offering `default`) already has "Terms" / "Regulamin" and "Privacy" / "Prywatność" links in its footer, pointing at the old GitHub Pages pl and en URLs (checked 21 Dec 2026). **Switch them to the gettravelo.app URLs once those pages are live**; GitHub Pages may be turned off only after that. Apple expects them in the purchase flow of an auto-renewable subscription (App Review Guideline 3.1.2 — check the current text); keep them when the paywall changes.
- **App Store Connect:**
  - App Privacy → Privacy Policy URL: `privacy-policy.en.html` (and the pl one for the Polish localization).
  - License Agreement: a custom EULA with the text of `terms.en.md` (section 12 holds Apple's minimum terms), or Apple's standard EULA plus a link to our terms in the app description.
  - The app description of every localization links to the terms and the privacy policy (required for auto-renewable subscriptions).
  - App Privacy questionnaire ("nutrition label"): fill it from sections 2 and 4 of the privacy policy (account e-mail and user id, photos, user content, purchases via RevenueCat, crash and performance data via Sentry; no tracking, no ads).
  - RevenueCat has an App Store app "Travelo iOS" (`com.baxton.travelo`, created 21 Dec 2026) without the App Store Connect API key, the In-App Purchase key or products yet; `app.json` has no `ios.bundleIdentifier` yet.
- **Google Play Console:**
  - Store settings → Privacy policy URL: `privacy-policy.en.html`.
  - Data safety form: same sources as the App Privacy questionnaire; data is encrypted in transit (HTTPS — confirm before filling in); users can request deletion.
  - App content → Account deletion URL: `delete-account.en.html`.

## New external APIs (legal-launch D3)

A feature plan that sends data to a new external service updates the privacy policy (sections 2, 3, 4, 5 and 6), the terms if users see that service's data, all three languages, the i18n copy (`legal.*`) and this README, in the same plan, before release. Check the provider's attribution and caching rules at that time and record them here. Draft clauses for the planned services (to adapt to what the feature really sends):

- **Google Routes API** (Google Maps Platform, already a recipient): "To show travel times between places in the plan, our server sends Google the coordinates of those places and the travel mode. We do not send your location or personal data." Terms section 6.4 already covers Google Maps data; mention that times are estimates. Check the Google Maps Platform terms on caching route results.
- **Google Weather API** (done 24 Dec 2026, home-weather; used instead of WeatherAPI.com): sections 2.6, 3 and 4 of the privacy policy. Google Maps Platform rules followed by the card: hourly forecasts cached for one hour at most, the "Google Maps" credit always visible, an extra Weathernews credit for Japan and South Korea. The terms (section 6.4) still name only place data; changing them needs 14 days' notice in the app (section 13 of the terms, to be decided by Kacper).
- **Foursquare Places API** (place data): "Some place data comes from Foursquare; our server sends it the city or coordinates and the categories searched." Add Foursquare to the terms next to Google Maps (its terms and privacy links, not a party to our terms) and to sections 4–5 of the privacy policy. Check Foursquare's attribution and storage rules (how long place data may be kept).
