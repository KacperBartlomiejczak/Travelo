# Travelo Privacy Policy

Version of 25 December 2026

This policy explains what personal data the Travelo mobile app (the "App") processes, why, for how long, and what rights you have.

## 1. Data controller

The controller of your personal data is **Kacper Bartłomiejczak**, a natural person running an unregistered business activity (działalność nierejestrowana), correspondence address: **ul. Różana 28/3, 62-600 Koło**, Poland ("we", the "Controller").

For anything about personal data, write to: **kacperbartlomiejczak@proton.me**.

We have not appointed a data protection officer, as we are not required to.

## 2. What data we process

### 2.1 Account and sign-in
- Sign-in with **Google**: your e-mail address and Google account ID, which Google passes to us after you agree on its sign-in screen.
- Sign-in with **Discord**: your e-mail address and Discord account ID.
- Sign-in with **e-mail**: the e-mail address we send a 6-digit code to.
- Technical sign-in data: date and time of sign-in, IP address and device information kept in server logs.

We never see or store your Google or Discord password.

### 2.2 Profile
- Nickname (unique), chosen interests, an optional profile photo.
- Friend code (6 characters), assigned automatically. Anyone who knows your code can see your nickname and interests and add you to their trip as a friend with an account.

### 2.3 Trips
- Trip name, cover photo, flights (airports, dates and times, optionally the flight number), daily budget and currency.
- **Friends without an account:** the name (or other label) and interests of the people you add to a trip. These people have no account in the App. Only add them if they know you are using their details to plan a shared trip.
- **Friends with an account:** if you add someone by their friend code, they can see the trip (without changing it), add their own expenses and suggest changes to the plan (see 2.6). You see their nickname and interests.

### 2.4 Photos
- Photos you add to a trip, and your profile photo.
- Before uploading, the App downsizes each photo and re-saves it **without EXIF metadata**, so **without GPS location**, camera model etc. We keep only the date the photo was taken (to sort photos).
- Photos are kept in private file storage; only people with access to the trip can see them (your profile photo: only you).

### 2.5 Expenses
- Name, amount, currency, category and day of the expense, and who paid it (you or a friend on the trip).

### 2.6 Discovering places and the trip plan (AI)
- When you use "Discover places", we send Google **only the city name and a list of interests**. We do not send your nickname, e-mail, photos, friends' names or your device location.
- When you create a **trip plan** ("Plan"), our server sends Google Places the location of the trip's cities (the destination, chosen nearby cities and layover airports) and the travellers' interests, and sends Google Gemini: the trip dates, arrival and departure times, layover times, the cities, the preferences you chose (e.g. pace), the list of places found, and the interests of each person marked only by a symbol (P1, P2…). Gemini may ask our server for extra Google Places searches. **We do not send names, nicknames, e-mails, the trip name, photos or expenses.**
- When you search for a **specific town** in the plan form (a PRO feature), our server sends Google Places **the text you type**, the app language and the location of the trip's destination. Do not type personal data there. We do not save the text you typed and do not send it to Google Gemini. We save only the identifiers of the towns you choose. Before starting, our server checks with RevenueCat whether you have an active PRO subscription.
- A saved plan holds: the dates, the cities (an airport code or a Google city identifier), layovers (airport and times), Google place identifiers, the time of day, a short reason from the AI, who among the travellers each place is for (the organizer or a friend's identifier, without names), how many travellers have an interest that matches the place, who added a place by hand, your plan settings, and the name of the AI model used. We do not store the names, addresses or links of places as separate data — the App fetches them from Google when it shows the plan. A short reason from the AI may occasionally mention the name of a place. Everyone with access to the trip can see the plan.
- **"Rebuild the rest of today"** (a PRO feature) uses Google Places and sends Google Gemini the identifiers of the places in that day's plan, new suggestions from Google (with names), the interests of people marked by symbols (P1, P2…), the reasons you chose (e.g. bad weather, heat, a closed place, tiredness) and — if you choose "Other" — **the text you type**. Do not type personal data there. The proposed change is saved until you confirm it or ask for a new one; we do not save the text you typed. Before starting, our server checks with RevenueCat whether you have an active PRO subscription.
- **"Adjust"** and adding places from "Discover" to the plan (PRO features of the trip organizer). With "Adjust", our server sends Google Places the location it searches around, the kinds of places that match the travellers' interests and the identifiers of places in the plan, and sends Google Gemini: the date and time of day, new suggestions from Google (with names) or the places in the plan (identifiers and short reasons), the interests of people marked by symbols (P1, P2…) and the reason chosen from a fixed list. When a plan is recalculated with chosen places, we send the same data as when creating a plan, plus the identifiers and names of those places. **We do not send people's names or nicknames.** Our server checks with RevenueCat whether the trip organizer has an active PRO subscription, also when a friend suggests the change.
- **Suggested changes to the plan** are saved with: who made them, what they are about, the reason from the list, the places being changed and suggested (identifiers, a short reason from the AI and who they are for), the date and the decision. The person who made a suggestion can see it and, once it is sent, so can the trip organizer.
- **Weather** on the home screen: our server sends Google (Weather API) **only the position of the destination airport** and the number of forecast hours. We do not send your phone's location, account data or travellers' data. We do not store the forecast; the App keeps it in the phone's memory for at most one hour.
- We keep a count of your uses of AI features and the weather per day (daily limits per account) to protect the service from abuse.

### 2.7 Data on your phone only
The App keeps a copy of your trips, plans, profile and expenses on your phone so it works without internet, plus your theme and language choice. The copy of a plan does not hold the names of places as separate data. We use the coordinates of places in the plan for at most 30 days; the App erases older ones from your phone the next time you open it. When you sign out or delete your account, the copy of your data is erased from the phone (theme and language stay).

The App **does not use** advertising tools or marketing analytics and **does not track** your location. We use Sentry to detect errors and measure the App's performance (see 2.9).

### 2.8 Flight ticket import
- When you import a ticket (a PDF or a photo of a ticket or boarding pass), the file goes to our server, where it is first read automatically, without AI. Only if that is not enough, the file is sent to the Google Gemini API solely to read the flight details.
- **We do not store the file** — it is processed in the server's memory and, when our own reading is not enough, sent to Google Gemini; it never goes to our file storage or logs. The app tries to delete the working copy on your phone right after sending.
- The App receives only these details from the file: airports, flight numbers, dates and times. We do not read the passenger's name or the booking reference.
- Scanning a boarding pass code with the camera happens **only on your phone** — the camera image is not sent to the server.
- We keep a count of AI analyses per day (a daily limit per account) and a count of rejected files to protect the service from abuse.

### 2.9 Error and performance reports (Sentry)
- When an error or crash happens in the App, the App sends Sentry a report: the type and text of the error (usually technical; rarely it may contain part of the data the error concerned), the place in the code, the App version and a random installation identifier (not linked to your account).
- The report holds technical device data: the model, the system version, the language and region set in the system, the screen resolution and orientation, the amount of memory and the battery level. Sentry also works out the approximate country from the connection.
- The report also holds the last steps before the error: the names of the screens you opened, the addresses of requests to our server **without parameters** (the path may contain random account, trip and photo identifiers) and short technical messages from the App.
- The App also measures performance: how long screens and server requests take, and which parts of the code use processor time.
- We **do not attach** your e-mail, nickname, friends' names, trip contents, expenses or photos, screenshots or screen recordings to reports. Sentry does not store your IP address with a report.

### 2.10 Travelo PRO (RevenueCat)
- You buy PRO (the subscription or a one-trip purchase) in Google Play (Android) or the App Store (iPhone). Google or Apple, respectively, handles the payment as a separate controller — we do not receive your card or payment account details.
- We use RevenueCat to manage PRO purchases. The App passes RevenueCat your App account identifier (a random string, without your e-mail or nickname) and a random identifier assigned before you sign in.
- RevenueCat receives purchase data from Google Play or the App Store: the product, price and currency, the purchase, renewal and expiry dates and the transaction identifiers. It also records the App version, the platform and system version and the approximate country worked out from the connection.
- The App and our server use this to check whether you have an active PRO subscription.
- When you buy PRO for one trip, our server checks the purchase with RevenueCat and saves in our database: the transaction identifier, the trip, your account, whether it was a test purchase, and the date it was unlocked. This way one purchase unlocks one trip.

## 3. Purposes and legal bases

| Purpose | Legal basis (GDPR) |
|---|---|
| Creating and running your account, sign-in, profile | Art. 6(1)(b) — performance of a contract (the Terms) |
| Trip planning, photos, expenses, syncing between phone and server | Art. 6(1)(b) — performance of a contract |
| Processing the details of friends without an account that you enter | Art. 6(1)(f) — legitimate interest: letting you plan a shared trip |
| Discovering places, the trip plan, "Rebuild the rest of today" and "Adjust" (AI), suggested changes to the plan, weather | Art. 6(1)(b) — performance of a contract |
| Flight ticket import (reading flight details from a file) | Art. 6(1)(b) — performance of a contract |
| Security, logs, the AI and weather request limits, preventing abuse | Art. 6(1)(f) — legitimate interest: security of the service |
| Managing PRO: purchase, renewals, access checks (RevenueCat) | Art. 6(1)(b) — performance of the contract |
| Detecting and fixing errors, measuring performance (Sentry) | Art. 6(1)(f) — legitimate interest: a stable and smooth App |
| Replying to messages, complaints, defending against claims | Art. 6(1)(f) and Art. 6(1)(c) (consumer-law obligations) |

Providing data is voluntary, but an account cannot be created without an e-mail address (or a Google/Discord account) and a nickname.

We do not make decisions about you based solely on automated processing that produce legal effects or similarly significantly affect you. AI place recommendations and plans are only suggestions, and you check and confirm the details read from a ticket yourself before saving the trip.

## 4. Who receives your data

- **Supabase Inc.** — hosting of the database, sign-in, files and server functions (a processor under a data processing agreement). Data is stored in **Ireland (AWS eu-west-1)**.
- **Brevo** (a French company, Paris) — sending the sign-in code e-mails (processor). It receives your e-mail address and the message with the code, only if you sign in by e-mail. The data is stored on servers in **France and Belgium**.
- **Google** — (a) if you sign in with Google: Google, as a separate controller, authenticates you and passes us your e-mail; (b) the Google Places API, the Weather API and the Gemini API receive only the data described in section 2.6 (cities, the position of the destination airport, interests, trip dates and times, places, people marked by symbols, the text typed with the "Other" reason and in the town search), and the Gemini API also receives the ticket file when automatic reading is not enough (see 2.8). The request is sent by our server, not by your phone. We use the paid tier of the Gemini API, where Google does not use requests to train its models.
- **Google Play** and **Apple (App Store)** — if you buy PRO, the store handles the payment as a separate controller (see 2.10).
- **Discord Inc.** — if you sign in with Discord, as a separate controller.
- **RevenueCat, Inc.** — managing PRO purchases (processor, see 2.10).
- **Functional Software, Inc. (Sentry)** — error reports and App performance data (processor, see 2.9). The data is stored in the **European Union (Germany)** region.
- **Friends with an account** whom you add to a trip, or who added you — they see that trip's data (see 2.3).
- Public authorities — only where the law requires it.

We do not sell your data or share it for marketing.

## 5. Transfers outside the European Economic Area

Supabase, Google, Apple, Discord, Sentry and RevenueCat are US companies (or their subsidiaries). Where data leaves the EEA, this is based on a European Commission adequacy decision (the EU-US Data Privacy Framework) or standard contractual clauses (Art. 46 GDPR). You can get a copy of the safeguards by writing to the address in section 1. Brevo is a French company; its group companies and subcontractors, also in the USA and India, may access the data for technical support, under the same safeguards.

## 6. How long we keep data

- Account, profile, trip, photo and expense data — **until you delete your account** (or earlier, if you delete a given trip, photo or expense).
- When you delete your account, the data is erased from the database and file storage at once. The provider's backups may still contain it for a limited time set by the backup cycle, after which they are overwritten.
- Exception: in **other people's trips** you belong to, your nickname and your expenses stay as a "friend without an account", because they are part of another person's trip.
- Trip plan — until it is replaced by a new plan, the trip is deleted or you delete your account; a "Rebuild the rest of today" proposal — until you confirm it or it is replaced by a new one; suggested changes to the plan — until the trip or the account of the person who made them is deleted.
- AI feature and weather use counts — until you delete your account.
- Technical logs — for the period set by the hosting provider, usually a few days.
- Error reports and performance data (Sentry) — no longer than 90 days.
- History of sent sign-in code e-mails (Brevo) — for one month after sending, also after you delete your account; it is then deleted automatically, which may take a few days.
- The record of PRO bought for one trip — until you delete your account. If you delete only the trip, the transaction identifier linked to your account stays, so that the same purchase cannot be used twice.
- PRO purchase data (RevenueCat) — until you delete your account; we then ask RevenueCat to delete your record. Google and Apple keep their Google Play and App Store purchase records under their own rules.
- Correspondence with us — until the matter is closed; for complaints or claims, until the limitation period ends.

## 7. Your rights

You have the right to:
- access your data and get a copy,
- rectify your data (you can change your nickname and interests yourself in "Edit profile"),
- erasure,
- restriction of processing,
- data portability,
- object to processing based on legitimate interest,
- lodge a complaint with a supervisory authority — in Poland the **President of the Personal Data Protection Office** (ul. Stawki 2, 00-193 Warszawa, uodo.gov.pl), or the authority in your EU country of residence.

To use your rights, write to the address in section 1. We reply within one month.

If you were added to someone's trip without an account and want your data removed, write to us or ask the organizer to remove you.

## 8. Deleting your account

You can delete your account yourself in the App: **Profile → Settings → Delete account** (needs internet). This erases your account, profile, profile photo and every trip you organize, with its expenses and photos — also for the friends added to it. You can also ask us by e-mail to delete your account (see [Delete your account](delete-account.en.html)).

When you delete your account, we also ask RevenueCat to delete your purchase record. PRO bought for one trip is lost together with the account. Deleting your account does not cancel a PRO subscription in Google Play or the App Store — cancel it there first, or the store will keep charging you.

## 9. Security

Connections are encrypted (HTTPS). Row-level security rules limit access in the database — everyone sees only their own data and the trips they belong to. Photos are in private storage and shown through links valid for one hour. Keys for external services are kept on the server only.

## 10. Age

The App is intended for people aged 16 and over.

## 11. Changes to this policy

We will tell you about significant changes in the App before they take effect. The current version is always available in the App and at this policy's public address.
