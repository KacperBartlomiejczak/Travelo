# Zadanie: SEO i udostępnianie strony gettravelo.app

Status: zaakceptowany (Kacper, 2026-12-24: „Akceptuję plan SEO”), krok 1 czeka na merge PR #134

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
7. `sitemap.xml` zawiera `/` i `/en/`.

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

- [ ] 1. [frontend] Prerendering i adresy `/` oraz `/en/`, hydratacja, PL/EN jako linki. — testy 1, 3, 4, 5 — weryfikacja: `curl` na `pnpm preview` pokazuje pełną treść bez JS; konsola bez błędów hydratacji i CSP.
- [ ] 2. [frontend] Sekcja „Planer dla organizatora, nie dla całej grupy”. — test 6 — weryfikacja: 375 / 768 / 1280 px, ui-critic.
- [ ] 3. [frontend] Head dla obu języków: tytuły, OG, `summary_large_image`, `hreflang`, JSON-LD, sitemap, obrazki 1200×630. — testy 2, 7 — weryfikacja: Kacper ogląda oba obrazki przed commitem.
- [ ] 4. [frontend] `404.html` po polsku i angielsku z linkiem do strony głównej, README i docs. Usuwa z README zakaz dodawania `404.html`. — weryfikacja: po deployu nieznany adres zwraca 404, a `/privacy-policy.pl.html` i `/en/` zwracają 200.
- [ ] 5. [Kacper] Panel Cloudflare: „Always Use HTTPS” oraz reguła przekierowania `www.gettravelo.app` → `gettravelo.app` (301). Google Search Console: dodać domenę (rekord DNS TXT), wysłać `sitemap.xml`, poprosić o indeksację `/` i `/en/`.
- [ ] 6. Po deployu: sprawdzenie nagłówków, obu języków i podglądu linku.

## Weryfikacja

Po każdym kroku verifier; `pnpm --dir website test`, `typecheck` i `build` zielone. Na końcu verifier całej gałęzi z CodeRabbit, potem PR.

## Dziennik postępu

- 2026-12-24: audyt żywej strony i plan.
- 2026-12-24: Kacper zaakceptował plan razem z S1–S3 (adresy, tekst sekcji, tytuły). Start po merge PR #134.

## Ryzyka i otwarte pytania

- **Animacja wejścia.** Dziś czeka na zdjęcia i fonty, bo startuje z JS. Po prerenderze CSS ruszy przy pierwszym malowaniu, zanim JS ją wstrzyma. Do sprawdzenia w kroku 1 na wolnym łączu; jeśli widać skok, wracam z pytaniem.
- **Hosting to Workers, nie Pages.** Build w GitHubie nazywa się „Workers Builds: travelo”, a `website/README.md` opisuje Pages. W Workers stronę 404 włącza ustawienie `not_found_handling: "404-page"`, sam plik `404.html` nie wystarczy. W repo nie ma konfiguracji `wrangler`, więc przed krokiem 4 trzeba ustalić, skąd bierze się obecne ustawienie (panel Cloudflare). Jeśli potrzebny będzie plik konfiguracyjny albo zmiana w panelu, pytam Kacpra. README poprawiam w kroku 4.
- **Kolejność z #133.** Indonezyjski dotyka stron prawnych i sitemapy; możliwy mały konflikt. Strona marketingowa zostaje w pl i en.
- **Nazwa.** W wynikach wyszukiwania jest dużo produktów o nazwie „Travelo” i podobnych, więc na samą nazwę będzie trudno się wybić. Prerendering tego nie zmieni.
- **Poza zakresem:** blog i strony pod konkretne frazy, konwersja zdjęć do WebP/AVIF (`mountains.jpg` ma 339 KB), analityka.
