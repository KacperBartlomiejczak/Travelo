# Zadanie: nowy mail z kodem logowania (gettravelo.app, Resend)
Status: w trakcie (zaakceptowany przez Kacpra 2026-12-21)

## Zrozumienie i założenia
- Cel: nowy projekt maila z 6-cyfrowym kodem logowania w Alpine Origin i wysyłka z własnej domeny.
- Decyzje Kacpra (2026-12-21):
  - D1 — mail **tylko po angielsku** (podstawa na start).
  - D2 — nadawca **no-reply@gettravelo.app**, wysyłka przez **Resend** (SMTP w Supabase); DNS domeny w Cloudflare.
  - D3 — temat: **„Your Travelo sign-in code”**.
  - D4 — projekt „karta pokładowa” (zielony pas marki, perforacja z wycięciami, kod jako jedyny mocny element, „Valid for / Uses”); **kod 44/52 pt to świadomy wyjątek od skali (`numericDisplay` 32/38)** dla czytelności w mailu.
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
- [x] 1. [ja] Podgląd: 1–2 warianty projektu jako statyczny HTML w scratchpadzie, zrzuty jasny/ciemny (szerokość telefonu i desktop) do Twojej akceptacji. — skill: frontend-design — weryfikacja: ui-critic + Twoje OK.
- [x] 2. [backend] Wybrany wariant do `magic_link.html`, testy najpierw. — skill: test-driven-development — weryfikacja: verifier, `pnpm test`, `pnpm typecheck`, `pnpm lint`.
- [x] 3. [ja, docs] Instrukcja wdrożenia dla Ciebie: Resend (domena gettravelo.app, rekordy SPF/DKIM/DMARC w Cloudflare), Supabase → Authentication → SMTP (host `smtp.resend.com`, nadawca no-reply@gettravelo.app, nazwa „Travelo”), wklejenie szablonu do „Magic Link” i „Confirm signup”; aktualizacja `backend.md`. — weryfikacja: verifier.
- [ ] 4. [tester] Po Twoim wdrożeniu: logowanie e-mailem na urządzeniu, mail dochodzi z no-reply@gettravelo.app, kod działa; podgląd w Gmailu (jasny/ciemny). Przed testem cve-auditor.

## Dziennik postępu
- Krok 1: wariant „karta pokładowa” vs obecny szablon, podgląd jasny/ciemny (qlmanage) · ui-critic FAIL (Outlook: wycięcia i szerokość karty, kod poza środkiem, auto-link domeny, preheader) → poprawione (bloki `[if mso]`, `padding-left` przy kodzie, `gettravelo<span>.</span>app`, `x-apple-data-detectors`, wypełnienie preheadera, etykieta „One-time code”) · Kacper OK (D3, D4) · źródło: scratchpad `email/a.html` · użyty skill: frontend-design.
- Krok 2: testy (red ✓: 5 — temat ×2, stopka z domeną bez linku, `tabular-nums` inline, tabele Outlooka) · szablon = `email/a.html` (cmp identyczny), temat „Your Travelo sign-in code” w obu sekcjach `config.toml` · green ✓ (301 zestawów, 6447 testów; typecheck, lint) · zmiany starych asercji: temat (D3), skan kolorów pomija encje `&#…;` (`(?<!&)`), bo wypełniacz preheadera `&#847;` był brany za kolor · verifier PASS · użyty skill: test-driven-development.
- Krok 3: `docs/development/email.md` (Resend + Cloudflare DNS + DMARC, Supabase SMTP, szablon, sprawdzenie; zgodne z dokumentacją Resend z 2026-12-21), `backend.md` (Code e-mail, SMTP w ustawieniach tylko z dashboardu), link w `commands.md` · verifier PASS · krok 4 czeka na wdrożenie przez Kacpra.

## Ryzyka i otwarte pytania
- Fonty Google w mailu ładują się tylko w części klientów (Apple Mail tak, Gmail nie) — reszta dostaje systemowy krój; obrazki/logo celowo pomijamy (blokowane domyślnie, wymagają hostingu).
- Resend: darmowy plan ma dzienny i miesięczny limit wysyłek — sprawdź aktualne limity przed premierą.
- Domena musi być zweryfikowana w Resend, zanim Supabase zacznie wysyłać; do tego czasu logowanie e-mailem w hostowanym projekcie używa domyślnego maila Supabase (z limitem wysyłek).
