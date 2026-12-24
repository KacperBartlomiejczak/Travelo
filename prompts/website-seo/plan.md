# Zadanie: SEO i udostępnianie strony gettravelo.app

Status: zaakceptowany (Kacper, 2026-12-24: „Akceptuję plan SEO”), kroki 1–4 zrobione; zostają merge, krok 5 (Kacper) i krok 6 (Kacper 2026-12-24: „akceptuje wszystko rob”)

Gałąź: `feature/website-seo` (ze świeżego `origin/main`, 72a30f6e). Start kodu dopiero po merge PR #134 (`feature/legal-on-website`), bo zmienia te same pliki: `vite.config.ts`, `index.html`, `sitemap.xml`.

## Zrozumienie i założenia

Cel: Google, Facebook, WhatsApp i inne serwisy mają widzieć pełną treść strony bez uruchamiania JavaScriptu, w obu językach, z dobrym podglądem linku.

Stan sprawdzony na żywej stronie 2026-12-24:

| Element | Stan | Co robimy |
|---|---|---|
| `<meta name="description">` | jest | zostaje |
| `og:title`, `og:description`, `og:image` | są, ale obrazek to kwadratowe logo 1024×1024, a karta Twittera jest mała | obrazek 1200×630 i duża karta (krok 3) |
| Treść w HTML | **brak**: `<div id="root"></div>` jest pusty | prerendering (krok 1) |
| Tekst, czym Travelo różni się od zwykłych planerów | brak osobnej sekcji | nowa sekcja (krok 2) |
| Wersja angielska | ten sam adres co polska, wybierana w przeglądarce. Google nie może zindeksować obu. Robot bez polskiego języka w przeglądarce dostaje angielską treść pod polskim tytułem | osobny adres `/en/` + `hreflang` (kroki 1 i 3) |
| Nieistniejące adresy | zwracają stronę główną z kodem 200 („soft 404”) | `404.html` (krok 4) |
| `http://` i `www.` | odpowiadają 200 zamiast przekierowania, więc strona ma 4 adresy | ustawienia Cloudflare (krok 5, Kacper) |
| `robots.txt`, `sitemap.xml`, canonical | są i działają | sitemap dostaje `/en/` |

Decyzje (potwierdzone przez Kacpra 2026-12-24, wszystkie zgodnie z rekomendacją):

| # | Pytanie | Rekomendacja |
|---|---|---|
| S1 | Adresy języków. Zmienia D4 z `landing-page` (język z przeglądarki) | `/` zawsze po polsku, `/en/` zawsze po angielsku, PL/EN w stopce to zwykłe linki. Bez automatycznego przekierowania, bo Google je odradza. Koszt: Anglik, który wejdzie na `/`, zobaczy polski i musi kliknąć EN |
| S2 | Treść nowej sekcji | tekst poniżej |
| S3 | Tytuł strony | pl: `Travelo: planer wyjazdów ze znajomymi dla organizatora`, en: `Travelo: group trip planner for the organizer`. Dodaje frazę „wyjazdy ze znajomymi” / „group trip”. Nie mam danych o liczbie wyszukiwań, to wybór na podstawie treści strony |
| S4 | Animacja wejścia po prerenderingu (Kacper, 2026-12-24) | Gra od razu, bez czekania na zdjęcia i fonty. `useEntrance`, `entrance` i ich testy znikają |
| S5 | Adresy stron prawnych (Kacper, 2026-12-24) | Canonical, sitemap i linki w stopce bez `.html`, bo Cloudflare przekierowuje `/x.html` na `/x`. Krok 3 |

Tekst sekcji (S2), między „Funkcje” a „PRO”:

> **Planer dla organizatora, nie dla całej grupy**
> Wiele planerów wyjazdów grupowych zakłada, że każdy zainstaluje aplikację i coś w niej uzupełni. W Travelo wyjazd prowadzi jedna osoba.
> - **Jedna osoba, jedna aplikacja.** Znajomi nie muszą niczego instalować ani zakładać konta.
> - **Plan pod całą grupę.** Zaznaczasz, co kto lubi, a AI układa dni z prawdziwych miejsc z Map Google.
> - **Loty i budżet obok planu.** Bilet, przesiadki, dzienny budżet i wydatki masz w jednym miejscu. Wydatki zapiszesz też bez internetu.

> **A planner for the organizer, not the whole group**
> Many group trip planners expect everyone to install the app and fill something in. With Travelo, one person runs the trip.
> - **One person, one app.** Friends don't have to install anything or create an account.
> - **A plan for the whole group.** Mark what each person enjoys, and AI builds the days from real places on Google Maps.
> - **Flights and budget next to the plan.** Your ticket, layovers, daily budget and expenses are in one place. You can add expenses offline too.

## Podejście

- **Prerendering przy buildzie, bez nowej zależności.** Po `vite build` drugi build `vite build --ssr src/prerender.tsx` i mały skrypt Node zapisują `dist/index.html` (pl) i `dist/en/index.html` (en) z gotową treścią. `App` już dziś renderuje się przez `react-dom/server` w `App.test.tsx`. Drugi build zamiast dev serwera Vite, żeby logo miało ten sam adres z hashem co w buildzie klienta.
- W przeglądarce `hydrateRoot` zamiast `createRoot`; język z `<html lang>`.
- Odrzucone: SSR na Cloudflare Functions (serwer dla strony, która się nie zmienia) i przejście na Astro/Next (przepisywanie strony).
- Treść statyczna jest tą samą treścią, którą widzi użytkownik. Żadnego ukrytego tekstu dla robotów.
- Dane strukturalne: tylko jeden blok JSON-LD `WebSite` z nazwą „Travelo”. `SoftwareApplication` dopiero, gdy aplikacja będzie w sklepach i będą oceny.

## Struktury danych (Zod)

Nie dotyczy: brak danych z zewnątrz (jak w `prompts/landing-page/plan.md`).

## Testy

Vitest w `website/`, najpierw czerwone:
1. Prerender: dla pl i en wynik zawiera `<h1>`, wszystkie pytania FAQ i nową sekcję; `<html lang>` zgadza się z językiem; `#root` nie jest pusty.
2. Head: każda wersja ma własny title, description, canonical, `og:url`, `og:locale`, `og:image`; `hreflang` pl, en i `x-default` wskazują na siebie nawzajem; JSON-LD parsuje się jako JSON.
3. Brakujący znacznik w szablonie przerywa build błędem (cicha pomyłka dałaby pustą stronę).
4. Stopka: PL/EN to linki do `/` i `/en/`, bieżący ma `aria-current="page"`.
5. Render po stronie serwera i pierwszy render klienta są takie same. Dziś psuje to `canShare` w `Friends.tsx` i `new Date().getFullYear()` w `Footer.tsx` przy zmianie roku.
6. Słowniki: parytet pl/en (istniejący test) obejmuje nowe klucze.
7. `sitemap.xml` zawiera `/` i `/en/`; żaden adres w sitemap, canonical ani `legalUrl` nie kończy się na `.html` (S5).

Usuwane za zgodą w tym planie (S1): `pickLang` i jego testy, bo znika wybór języka z przeglądarki. Zastępuje je test 4 i test języka z `<html lang>`.

## Pliki

- Nowe: `website/src/prerender.tsx`, `website/scripts/prerender.mjs`, `website/src/head.ts`, `website/src/sections/Why.tsx`, `website/public/404.html`, `website/public/og-pl.png`, `website/public/og-en.png` + testy.
- Zmiany: `website/index.html`, `website/package.json` (tylko skrypt `build`), `website/src/main.tsx`, `App.tsx`, `i18n/{pl,en,index,useLang}.ts`, `sections/{Footer,Friends}.tsx`, CSS nowej sekcji, `public/sitemap.xml`, `website/README.md`.
- Usunięte: `website/src/i18n/pickLang.ts` (typ `Lang` przechodzi do `i18n/index.ts`), `public/og-image.png`.
- Docs: `docs/architecture/overview.md`, `decisions.md` (S1).

## Skille

- `test-driven-development` — kroki 1–4 — testy przed kodem.
- `better-writing` — krok 2 — teksty pl/en.
- `frontend-design`, `ui-design-critic` — kroki 2 i 3 — sekcja i obrazek podglądu.

## Kroki

- [x] 1. [frontend] Prerendering i adresy `/` oraz `/en/`, hydratacja, PL/EN jako linki. — testy 1, 3, 4, 5 — weryfikacja: `curl` na `pnpm preview` pokazuje pełną treść bez JS; konsola bez błędów hydratacji i CSP.
- [x] 2. [frontend] Sekcja „Planer dla organizatora, nie dla całej grupy”. — test 6 — weryfikacja: 375 / 768 / 1280 px, ui-critic.
- [x] 3. [frontend] Head dla obu języków: tytuły, OG, `summary_large_image`, `hreflang`, JSON-LD, sitemap, adresy prawne bez `.html` (S5), obrazki 1200×630. — testy 2, 7 — weryfikacja: Kacper ogląda oba obrazki przed commitem.
- [x] 4. [frontend] `404.html` po polsku i angielsku z linkiem do strony głównej, README i docs. Usuwa z README zakaz dodawania `404.html`. — weryfikacja: po deployu nieznany adres zwraca 404, a `/privacy-policy.pl.html` i `/en/` zwracają 200.
- [ ] 5. [Kacper] Panel Cloudflare: „Always Use HTTPS” oraz reguła przekierowania `www.gettravelo.app` → `gettravelo.app` (301). Google Search Console: dodać domenę (rekord DNS TXT), wysłać `sitemap.xml`, poprosić o indeksację `/` i `/en/`.
- [ ] 6. Po deployu: sprawdzenie nagłówków, obu języków i podglądu linku.

## Weryfikacja

Po każdym kroku verifier; `pnpm --dir website test`, `typecheck` i `build` zielone. Na końcu verifier całej gałęzi z CodeRabbit, potem PR.

## Dziennik postępu

- 2026-12-24: audyt żywej strony i plan.
- 2026-12-24: Kacper zaakceptował plan razem z S1–S3 (adresy, tekst sekcji, tytuły). Start po merge PR #134.
- 2026-12-24: PR #134 scalony, ale build Cloudflare padł: w `website/` brakowało `@types/node`. Naprawa: PR #137 (zgoda Kacpra na zależność), build ✓, sześć stron prawnych działa na żywo. Wniosek: przed merge build strony sprawdzamy w kopii poza repo.
- Krok 1 (2026-12-24): testy najpierw (red ✓: 5 testów i 2 pliki bez modułu) · `prerender.tsx`, `scripts/prerender.mjs`, `homePath`, linki PL/EN, `hydrateRoot`, usunięte `pickLang`, `useLang` i czekanie animacji (S4) · green ✓ 194/194, typecheck i build w czystej kopii poza repo · przeglądarka: `/` i `/en/` bez błędów w konsoli, na opóźnionym serwerze animacja już nie staje · w HTML nie ma `style=` ani skryptów inline, więc CSP nic nie blokuje · verifier PASS · skill: test-driven-development · odstępstwo: usunięty `<noscript>`, bo treść jest już w HTML.
- Uwagi verifiera na później: `/en/` ma jeszcze polski tytuł i opis (krok 3, dlatego nie scalać wcześniej); w starych przeglądarkach cena „30,00 zł” zamiast „30 zł” (Intl).
- Krok 2 (2026-12-24): testy najpierw (red ✓: 5 testów i `why.test.tsx` bez modułu) · `Why.tsx` między „Funkcje” i „PRO”, teksty z S2, trzy punkty z cienką linią, bez kart i ikon · green ✓ 207/207, typecheck i build w czystej kopii · przeglądarka: 320, 375, 768 i 1280 px bez przewijania w bok, konsola czysta, tekst jest w HTML obu stron · ui-critic PASS, verifier PASS · twarda spacja w nagłówku, żeby „nie dla” się nie rozdzielało.
- Uwaga o mignięciu treści (z kroku 1) sprawdzona w kodzie: `reveal.ts` ukrywa tylko elementy poniżej ekranu i tylko na nieprzewiniętej stronie, więc nic widocznego nie znika. Bez zmian.
- Krok 3 (2026-12-24): włączony `origin/main` (strony prawne po indonezyjsku) · testy najpierw (red ✓: 11 testów i `head.test.ts` bez modułu) · `head.ts` + znacznik `<!--head-->`, tytuły S3, Open Graph, `hreflang`, JSON-LD, sitemap i `legalUrl` bez `.html` · green ✓ 229/229, build w czystej kopii, `<head>` obu stron przejrzany · verifier PASS · odstępstwa: obrazki `og-pl.jpg` i `og-en.jpg` (JPG zamiast PNG, bo jest w nich zdjęcie; po 165 KB), `x-default` wskazuje na `/en/`, `pnpm dev` nie ma tytułu. Obrazki wysłane Kacprowi, do obejrzenia przed scaleniem.
- Skąd bierze się kod 200 dla każdego adresu (2026-12-24, próba w kopii poza repo): w repo nie ma pliku `wrangler`, więc `wrangler deploy` sam ustawia projekt. Dokłada `not_found_handling: "single-page-application"` i wtyczkę `@cloudflare/vite-plugin`. Z tą wtyczką build z prerenderingiem kończy się błędem (`dist-ssr/prerender.js` nie istnieje). Dlatego `website/wrangler.jsonc` jest potrzebny nie tylko dla 404, ale też żeby deploy w ogóle przeszedł.
- Krok 4 (2026-12-24): testy najpierw (red ✓: 3 pliki bez modułu i bez konfiguracji) · `src/legal/notFound.ts` (404 po polsku i angielsku, budowane przez wtyczkę stron prawnych, bo potrzebuje CSS z hashem; dlatego nie `public/404.html`) · `wrangler.jsonc`: `404-page`, `workers_dev: false`, bez `routes`, domena zostaje w panelu · `_headers`: `noindex` dla `workers.dev` zamiast martwych reguł `pages.dev` · README i `docs/` opisują Workers · green ✓ 236/236, build i `wrangler deploy --dry-run` w czystej kopii · lokalnie w `wrangler dev`: `/` i `/en/` 200, nieznane adresy 404, `/x.html` → `/x`, CSP nic nie blokuje · ui-critic PASS (404 i obrazki). Końcowy verifier całej gałęzi z CodeRabbit: PASS; z 7 uwag żadna nie blokuje.

## Ryzyka i otwarte pytania

- **Animacja wejścia.** Rozstrzygnięte w S4. Pomiar na opóźnionym serwerze (JS 600 ms, zdjęcia 2 s): animacja ruszała po 0,1 s i stała w połowie od 0,6 do 1,2 s.
- **Pierwszy deploy z `wrangler.jsonc`.** Nazwa Workera (`travelo`) i komenda deployu są w panelu Cloudflare, którego nie widzę; nazwę potwierdza check „Workers Builds: travelo”. Według dokumentacji brak `routes` i `workers_dev: false` zostawia domenę ustawioną w panelu. Po merge sprawdzamy to od razu (krok 6); powrót: revert PR albo Rollback w panelu.
- **Kolejność z #133.** Indonezyjski dotyka stron prawnych i sitemapy; możliwy mały konflikt. Strona marketingowa zostaje w pl i en.
- **Nazwa.** W wynikach wyszukiwania jest dużo produktów o nazwie „Travelo” i podobnych, więc na samą nazwę będzie trudno się wybić. Prerendering tego nie zmieni.
- **Poza zakresem:** blog i strony pod konkretne frazy, konwersja zdjęć do WebP/AVIF (`mountains.jpg` ma 339 KB), analityka.
