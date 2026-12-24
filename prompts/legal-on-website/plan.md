# Zadanie: dokumenty prawne na gettravelo.app
Status: w trakcie (zaakceptowany przez Kacpra 2026-12-24)
Gałąź: `feature/legal-on-website`

## Zrozumienie i założenia
- D1 (Kacper, 2026-12-24): polityka prywatności na naszej stronie zamiast GitHub Pages.
- D2 (zaakceptowane z planem): razem z polityką przechodzą regulamin i strona usuwania konta, bo linkują do siebie nawzajem.
- Źródłem tekstu zostaje `docs/legal/*.md`. Dziś `https://gettravelo.app/privacy-policy.en.html` zwraca 200, ale to strona główna, nie polityka.
- Aplikacja pokazuje dokumenty z i18n i nie używa tych adresów. Używają ich stopka strony, paywall RevenueCat i, zależnie od konfiguracji, panele sklepów.

## Podejście
Mała wtyczka w `website/vite.config.ts` zamienia przy buildzie pliki `docs/legal/{privacy-policy,terms,delete-account}.<język>.md` na statyczne strony o tych samych nazwach (`/privacy-policy.pl.html`). Działają bez JavaScriptu, a linki między dokumentami zostają bez zmian. Nowy język to tylko nowy plik `.md`. `README.md` z notatkami wewnętrznymi nigdy nie jest publikowany.
Odrzucone: strony w React, bo wymagają routera i JavaScriptu.

Nowa zależność deweloperska do akceptacji: `marked` (tabele i zagnieżdżone listy w Markdown). Przed instalacją cve-auditor.

## Wygląd i ruch
Biała strona, logo z linkiem do strony głównej, kolumna tekstu do ok. 720 px, style z tokenów strony. Bez animacji: to tekst do czytania.

## Struktury danych (Zod)
Brak zmian.

## Testy
- Powstaje strona dla każdego dokumentu i języka; `README.md` nie powstaje.
- Strona ma właściwe `<html lang>`, tytuł, canonical i tabelę zamiast surowego Markdown; brak skryptów i stylów inline (CSP).
- `legalUrl` zwraca adres na `gettravelo.app`.

## Pliki
`website/vite.config.ts`, `website/src/legal/*`, `website/src/config.ts` i test, `website/index.html`, `website/public/sitemap.xml`, `website/package.json`, `website/pnpm-lock.yaml`, `website/README.md`, `docs/legal/README.md`, `docs/architecture/`, później `.github/workflows/legal-pages.yml`.

## Skille
- `test-driven-development` — kroki 1 i 2.
- `frontend-design` — krok 1, układ strony tekstowej.

## Kroki
- [x] 1. [frontend] Generowanie stron z Markdown — najpierw testy — weryfikacja: testy, typecheck, build i podgląd 375 / 1280 px.
- [x] 2. [frontend] Stopka, `<noscript>` i sitemap na nowe adresy — najpierw test `legalUrl`.
- [x] 3. [orkiestrator] Dokumentacja, ui-critic, końcowy verifier, PR.
- [ ] 4. [Kacper] W Cloudflare dodać `docs/legal/*` do Build watch paths; po wdrożeniu podmienić linki w paywallu RevenueCat i w panelach sklepów, jeśli są tam wpisane.
- [ ] 5. [orkiestrator, osobny PR] Dopiero po kroku 4: usunąć `legal-pages.yml`; Kacper wyłącza Pages w ustawieniach repo.

## Dziennik postępu
- Verifier kroków 1–2: PASS. Drobne, bez zmian: powtórzona nazwa w tytułach („Travelo Privacy Policy — Travelo”), ostrzeżenie Vite o importach bez rozszerzeń.
- cve-auditor: `marked@18.4.2` CLEAN (18.4.4 miało dwa dni, więc nie brane).
- Kroki 1–2 (2026-12-24, jeden agent, jeden commit): strony generowane przez `website/src/legal/` · red ✓ (brak `./pages`, potem stary adres w `legalUrl`) → green ✓ (189 testów, typecheck, build) · brak folderu `docs/legal` przerywa build (sprawdzone ręcznie i testem) · obejrzane przy 320, 375 i 1280 px: bez przewijania w bok, konsola czysta · po obejrzeniu tabela zawija tekst zamiast się przewijać (te zmiany bez osobnego red).
- Krok 3 (2026-12-24): końcowy verifier PASS, CodeRabbit 5 drobnych uwag, 3 poprawione (test publikowania stron, uzasadnienie rzutowania, `--tap-target`); 190 testów · PR #134. Osobnego ui-critica nie było: strony obejrzane przy 320, 375 i 1280 px. Podgląd Cloudflare pada na każdym PR-ze (także #126–#131, `main` przechodzi), więc budowanie z `docs/legal` potwierdzimy dopiero po scaleniu; gdyby padło, zostaje stara wersja strony.

## Ryzyka i otwarte pytania
- GitHub Pages musi działać do końca kroku 4, inaczej opublikowany paywall będzie miał martwe linki.
- Build na Cloudflare musi widzieć `docs/legal` poza folderem `website`; sprawdzamy na wdrożeniu podglądowym.
