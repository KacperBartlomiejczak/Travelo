# Sign-in code e-mail: sending from gettravelo.app

How the hosted Supabase project sends the sign-in code e-mail from `no-reply@gettravelo.app` through Resend (`prompts/code-email/plan.md` D2). These are dashboard settings: the Supabase MCP cannot change SMTP or e-mail templates, and Cloudflare / Resend are not connected to the repo. Checked against the Resend docs (Supabase SMTP guide, Cloudflare DNS guide) on 21 Dec 2026.

## 1. Resend: add the domain

1. Create a Resend account and open **Domains → Add domain**, enter `gettravelo.app`.
2. Choose **Sign in to Cloudflare** (Domain Connect): Resend adds its DNS records to the Cloudflare zone by itself. Manual alternative: copy each record Resend shows into Cloudflare → DNS → Records:
   - `MX` `send` → the `feedback-smtp…amazonses.com` value, priority `10` (pick another priority if 10 is taken),
   - `TXT` `send` → `v=spf1 include:amazonses.com ~all`,
   - `TXT` `resend._domainkey` → the DKIM key Resend shows,
   - paste only the name (`send`), not `send.gettravelo.app`; leave TTL on Auto; DNS-only (grey cloud) for these records.
3. Add a DMARC record yourself (not created by Resend): `TXT` `_dmarc` → `v=DMARC1; p=none;` (tighten to `quarantine` once mail flows without problems).
4. Wait until the domain shows **Verified** in Resend.
5. Open tracking and click tracking: turn both **off** for the domain (the code e-mail has no links and should not carry a tracking pixel).

## 2. Supabase: custom SMTP

Dashboard → project → **Authentication → Emails → SMTP Settings** (the Resend guide calls it Notifications → Email → SMTP Settings):

- Enable custom SMTP.
- Sender email `no-reply@gettravelo.app`, sender name `Travelo`.
- Host, port, username and password: copy them from Resend → **Settings → SMTP** (the password is a Resend API key; create one with sending access only, for this domain).
- Save, then check **Authentication → Rate limits**: the e-mail limit applies to custom SMTP too; set it to what launch traffic needs.

## 3. Supabase: the template

**Authentication → Emails → Templates**, for both **Magic Link** and **Confirm signup** (`signInWithOtp` sends the second one to a new address):

- Subject: `Your Travelo sign-in code`
- Body: paste the whole of `supabase/templates/magic_link.html`.

The local stack reads the same file and subject from `supabase/config.toml`.

## 4. Check

Sign in with e-mail on a phone: the mail comes from `Travelo <no-reply@gettravelo.app>`, shows the code in the inbox preview, and the code signs you in. Look at it in Gmail and Apple Mail, light and dark. In Gmail, "Show original" should report SPF, DKIM and DMARC as PASS.

## Notes

- Replies to `no-reply@` go nowhere unless Cloudflare Email Routing forwards the address; the footer does not invite replies.
- Resend's free plan has daily and monthly sending limits: check the current numbers before launch.
