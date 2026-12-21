# Zadanie: nowy mail z kodem logowania (gettravelo.app, Resend)
Status: w trakcie (zaakceptowany przez Kacpra 2026-12-21)

## Zrozumienie i założenia
- Cel: nowy projekt maila z 6-cyfrowym kodem logowania w Alpine Origin i wysyłka z własnej domeny.
- Decyzje Kacpra (2026-12-21):
  - D1 — mail **tylko po angielsku** (podstawa na start).
  - D2 — nadawca **no-reply@gettravelo.app**, wysyłka przez **Resend** (SMTP w Supabase); DNS domeny w Cloudflare.
- Stan dziś: `supabase/templates/magic_link.html` (Alpine Origin, jasny + ciemny, bez linków i obrazków, ukryty preheader z kodem), pilnowany przez `src/schemas/__tests__/code-email-template.test.ts`; w hostowanym projekcie według `docs/architecture/backend.md` nadal domyślny mail Supabase (wymaga własnego SMTP).
- Zostaje bez zmian (bezpieczeństwo): tylko kod, bez linku i `{{ .TokenHash }}`, bez obietnicy „nikt inny się nie zaloguje”, kolory tylko z tokenów (`src/theme/tokens.ts`), Manrope + Inter, jeden szablon dla „Magic Link” i „Confirm signup”.
- MCP nie zmienia szablonów ani SMTP w Supabase i nie ustawia DNS w Cloudflare ani domeny w Resend — te kroki robi Kacper według instrukcji z planu.

## Podejście
Nowy układ maila w tokenach Alpine Origin: znak „Travelo” (tekst, bez obrazka), nagłówek h1, krótki opis, kod w kafelku `numericDisplay` (Inter 700, cyfry tabelaryczne, odstęp między cyframi), czas ważności, uwaga bezpieczeństwa, stopka z domeną gettravelo.app (tekst, bez linku). Najpierw podgląd (jasny i ciemny) do akceptacji, potem wdrożenie.

## Struktury danych (Zod)
Bez zmian (szablon HTML, nie dane aplikacji).

## Testy
- `code-email-template.test.ts` (najpierw red): stopka z „gettravelo.app”, temat w `config.toml` bez zmian lub nowy według D3 niżej, nadal: angielski dokument, kod w widocznym elemencie i w preheaderze, brak linków, kolory tylko z tokenów, ciemny tryb (`prefers-color-scheme: dark`) obecny.

## Pliki
- `supabase/templates/magic_link.html`, `supabase/config.toml` (temat, jeśli się zmieni), `src/schemas/__tests__/code-email-template.test.ts`
- `docs/architecture/backend.md` (sekcja „Code e-mail”), `docs/development/commands.md` lub nowy `docs/development/email.md` (instrukcja Resend + Cloudflare + Supabase)

## Skille
- frontend-design, better-typography — krok 1 — układ i typografia maila w Alpine Origin
- test-driven-development — krok 2 — test szablonu przed zmianą

## Kroki
- [ ] 1. [ja] Podgląd: 1–2 warianty projektu jako statyczny HTML w scratchpadzie, zrzuty jasny/ciemny (szerokość telefonu i desktop) do Twojej akceptacji. — skill: frontend-design — weryfikacja: ui-critic + Twoje OK.
- [ ] 2. [backend] Wybrany wariant do `magic_link.html`, testy najpierw. — skill: test-driven-development — weryfikacja: verifier, `pnpm test`, `pnpm typecheck`, `pnpm lint`.
- [ ] 3. [ja, docs] Instrukcja wdrożenia dla Ciebie: Resend (domena gettravelo.app, rekordy SPF/DKIM/DMARC w Cloudflare), Supabase → Authentication → SMTP (host `smtp.resend.com`, nadawca no-reply@gettravelo.app, nazwa „Travelo”), wklejenie szablonu do „Magic Link” i „Confirm signup”; aktualizacja `backend.md`. — weryfikacja: verifier.
- [ ] 4. [tester] Po Twoim wdrożeniu: logowanie e-mailem na urządzeniu, mail dochodzi z no-reply@gettravelo.app, kod działa; podgląd w Gmailu (jasny/ciemny). Przed testem cve-auditor.

## Dziennik postępu
- (pusto)

## Ryzyka i otwarte pytania
- D3 (do decyzji przy podglądzie): temat zostaje „Your Travelo code”, czy np. „Your Travelo sign-in code”?
- Fonty Google w mailu ładują się tylko w części klientów (Apple Mail tak, Gmail nie) — reszta dostaje systemowy krój; obrazki/logo celowo pomijamy (blokowane domyślnie, wymagają hostingu).
- Resend: darmowy plan ma dzienny i miesięczny limit wysyłek — sprawdź aktualne limity przed premierą.
- Domena musi być zweryfikowana w Resend, zanim Supabase zacznie wysyłać; do tego czasu logowanie e-mailem w hostowanym projekcie używa domyślnego maila Supabase (z limitem wysyłek).
