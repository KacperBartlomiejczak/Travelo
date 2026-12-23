# Zadanie: landing page Travelo (gettravelo.app)

Status: w trakcie (etap 2: nowy projekt z prawdziwymi zrzutami, kroki 9–16)

Gałąź: `feature/landing-page` (ze świeżego `origin/main`, dc506dd).

## Zrozumienie i założenia

Statyczna strona marketingowa aplikacji Travelo w zwykłym React (nie Expo), hostowana przez Kacpra na Cloudflare Pages pod domeną `gettravelo.app`. Styl Alpine Origin, ale **biały i profesjonalny**: tło i powierzchnie `#FFFFFF`, zielony `primary` `#174B38` tylko jako akcent (przycisk primary, linki, drobne ikony). Strona nie jest „zielonkawa” jak aplikacja.

Decyzje Kacpra (2026-12-17):

| # | Pytanie | Decyzja |
|---|---|---|
| D1 | Gdzie strona | Folder `website/` w tym repo, osobny `package.json`, wykluczony z Jest/tsc/lint aplikacji |
| D2 | Narzędzia | Vite + React + TypeScript, czysty CSS (tokeny jako CSS variables), bez Tailwinda i bibliotek UI; testy logiki przez Vitest |
| D3 | Sklepy | Aplikacji nie ma jeszcze w sklepach: odznaki „Wkrótce w Google Play / App Store”, nieklikalne. Linki w jednym pliku konfiguracyjnym do podmiany |
| D4 | Języki | pl + en, domyślnie język przeglądarki, przełącznik PL/EN w nagłówku, słowniki bez biblioteki i18n |
| D5 | Sekcje | Pełny zestaw: hero, „Jak to działa” (3 kroki), funkcje ze zrzutami, PRO, FAQ, stopka |
| D6 | Domena | `gettravelo.app` (canonical, og:url, sitemap) |
| D7 | Kontakt | `kacperbartlomiejczak@proton.me` (ten sam co w `docs/legal`) |
| D8 | Ceny PRO | Miesięczny **19,99 zł / 4,99 €**, roczny **99,99 zł / 24,99 €**. Wersja pl pokazuje PLN, en pokazuje EUR. Trip Pass pominięty (aplikacja go nie ma) |
| D9 | Logo | Ikona z `design/logo/kit/alpine/icon.svg` + słowo „Travelo” w Manrope, kolor `textPrimary` |
| D10 | Fonty | `@fontsource-variable/manrope` i `@fontsource-variable/inter`, self-hosted woff2 (bez Google Fonts) |
| D12 | Wygląd (zmiana 2026-12-17) | Kacper: obecny układ „płaski”, ma być „mniej więcej” jak jego referencja (hero z telefonem i pływającymi kartami, funkcje w bento). Kolory: biało + akcenty + jedna ciemna karta forest |
| D11 | Zrzuty ekranu | Nowe zrzuty Alpine robi tester na urządzeniu Kacpra (każdy ekran); zastępują stare w `docs/screenshots/` |

Założenia z repo:
- PRO odblokowuje przebudowę reszty dnia, „Dostosuj” i dodawanie miejsc z „Odkryj” do planu (stan po PR #122, patrz R2). Strona nie obiecuje nic więcej.
- Strony prawne są na GitHub Pages: `https://kacperbartlomiejczak.github.io/Travelo/{privacy-policy,terms,delete-account}.{pl,en}.html`. Stopka linkuje do wersji w bieżącym języku.
- Kod zastrzeżony (all rights reserved, PR #111): żadnych notek open source; w stopce „© 2026 Travelo. Wszelkie prawa zastrzeżone.”
- Stany loading / empty / error / offline z `CLAUDE.md` dotyczą ekranów aplikacji z danymi; strona jest w pełni statyczna (brak pobierania danych), więc ich nie ma. Jedyny stan: brak JS → `<noscript>` z krótką informacją.
- Ton tekstów wg design-context §11: konkretnie, bez „magicznych”/„idealnych podróży”.

## Podejście

- `website/` jako **osobny projekt pnpm**: własny `package.json`, `pnpm-lock.yaml` i pusty `pnpm-workspace.yaml` (żeby pnpm nie traktował go jako części workspace aplikacji z `nodeLinker: hoisted`). Instalacja i build nie dotykają `node_modules` aplikacji.
- Root: tylko wykluczenia — `tsconfig.json` `exclude` + `website`, `eslint.config.js` ignores + `website/*`, Jest `testPathIgnorePatterns` + `<rootDir>/website/`. Nic w `src/`.
- Jedna strona (SPA bez routera), sekcje jako komponenty w `website/src/sections/`. Teksty w `website/src/i18n/{pl,en}.ts`, typ słownika z `pl.ts` (en musi mieć te same klucze — sprawdza tsc i test).
- Wybór języka: `?lang=` → `localStorage` → `navigator.languages` → `en`. Zmiana ustawia `<html lang>` i tytuł.
- Tokeny: `website/src/styles/tokens.css` — kopia wartości z design-context (neutrals, primary, border, typografia, radii, cienie z kolorem `#10251B`). Paleta strony: tło `#FFFFFF`, sekcje naprzemiennie `#FFFFFF` / `#F8FAF7` (neutral50, prawie biały), tekst `#18231D` / `#53635A`, obramowania `#DCE4DD`, primary `#174B38` tylko na CTA, linkach i ikonach kroków. Bez gradientu AI poza jednym małym znacznikiem przy funkcji „Plan od AI” (zgodnie z §2.6).
- Zrzuty ekranu z `docs/screenshots/` kopiowane do `website/public/screenshots/` w ramce telefonu z CSS (bez obrazka ramki).
- Cloudflare: `website/public/_headers` (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, cache dla `/assets/*`), `robots.txt`, `sitemap.xml`, favicon/manifest z `design/logo/kit/alpine`. Wynik buildu: `website/dist/`.
- Wdrożenie robi Kacper; na końcu instrukcja w `website/README.md` i w PR.

## Struktury danych (Zod)

Nie dotyczy: strona nie ma danych z zewnątrz, formularzy ani granic zaufania (jedyne wejście to `?lang=` i `localStorage`, walidowane do `'pl' | 'en'` funkcją `pickLang`). Zod w `src/schemas/` dotyczy aplikacji; nie dodajemy go do strony.

## Testy

Vitest w `website/` (`pnpm --dir website test`, `--maxWorkers=2`), najpierw czerwone:
1. `pickLang`: `?lang=en` wygrywa; nieznana wartość ignorowana; zapisany `localStorage` przed przeglądarką; `pl-PL` → `pl`; `de-DE` → `en`; pusta lista → `en`.
2. Parytet słowników: `pl` i `en` mają identyczny zbiór kluczy (rekurencyjnie) i żaden tekst nie jest pusty.
3. `legalUrl(doc, lang)` / linki: zwraca poprawny URL GitHub Pages dla każdego dokumentu i języka.
4. Ceny: `pl` zawiera „19,99 zł” i „99,99 zł”, `en` zawiera „€4.99” i „€24.99” (formatowanie przez `Intl.NumberFormat` z kwot w groszach/centach: 1999 PLN, 9999 PLN, 499 EUR, 2499 EUR).

Poza testami jednostkowymi: `pnpm --dir website typecheck` (tsc strict) i `pnpm --dir website build` muszą przejść; root `pnpm typecheck`, `pnpm lint` i Jest nadal zielone (sprawdzamy, że wykluczenie działa). Wizualnie: dev server Vite w przeglądarce, szerokości 375 / 768 / 1280, plus ui-critic.

## Pliki

Nowe (wszystko w `website/`):
- `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.json`, `vite.config.ts`, `index.html`, `README.md`
- `src/main.tsx`, `src/App.tsx`
- `src/i18n/{pl,en,index}.ts`, `src/i18n/pickLang.ts`, `src/config.ts` (domena, mail, linki sklepów, URL-e prawne, ceny w jednostkach minor)
- `src/sections/{Header,Hero,HowItWorks,Features,Pro,Faq,Footer}.tsx`, `src/components/{PhoneFrame,StoreBadge,Logo}.tsx`
- `src/styles/{tokens,base,sections}.css`
- `src/**/*.test.ts`
- `public/_headers`, `public/robots.txt`, `public/sitemap.xml`, `public/favicon.svg`, `public/apple-touch-icon.png`, `public/og-image.png`, `public/screenshots/*.png`

Zmieniane (root, tylko wykluczenia): `tsconfig.json`, `eslint.config.js`, `package.json` (Jest `testPathIgnorePatterns`).

Docs: `docs/architecture/overview.md` (moduł `website/`), `docs/development/commands.md` (komendy strony).

Nowe zależności (tylko `website/`, zatwierdzone D2/D10): `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `vitest`, `@fontsource-variable/manrope`, `@fontsource-variable/inter`. Przed instalacją: cve-auditor dla tej listy.

## Skille

- `emil-design-eng` — na życzenie Kacpra (2026-12-17) dla całej strony: custom easing, `:active scale(0.97)`, hover tylko dla `(hover: hover)`, animujemy tylko transform/opacity, wejście hero ze staggerem, `prefers-reduced-motion`.
- `test-driven-development` — kroki 2 i 4 (logika).
- `frontend-design` + `design-taste-frontend` — kierunek wizualny „biało i profesjonalnie” (kroki 3–4).
- `better-writing` — teksty pl/en (krok 4).
- `better-accessibility` — kontrast, focus, alt, nawigacja klawiaturą (kroki 3–4).
- ui-critic na końcu (agent, ze swoimi skillami).

## Kroki

- [x] **1. Szkielet `website/` + wykluczenia w root.** cve-auditor dla listy zależności. Vite + React + TS + Vitest, fonty, `tokens.css`, pusta strona z logo. Root: exclude w tsconfig/eslint/Jest. Akceptacja: `pnpm --dir website build` tworzy `website/dist/`, `typecheck` strony zielony, root `pnpm typecheck` / `pnpm lint` / Jest (`--maxWorkers=2`) zielone.
- [x] **2. i18n i konfiguracja (TDD).** `pickLang`, słowniki pl/en (na razie klucze nagłówka i stopki), `config.ts`, `legalUrl`, formatowanie cen. Testy 1–4 najpierw czerwone.
- [x] **3. Nagłówek, hero, stopka.** Logo, nawigacja (kotwice do sekcji), przełącznik PL/EN, CTA, hero ze zrzutem w ramce telefonu i odznakami „Wkrótce”, stopka z linkami prawnymi, mailem i ©. Responsywnie 375–1440.
- [x] **4. Sekcje treści.** „Jak to działa” (stwórz wyjazd → dodaj znajomych i loty → plan i budżet), funkcje (kreator, loty z biletu PDF/zdjęcia, budżet i wydatki offline, odkrywanie miejsc, plan od AI z prawdziwych miejsc, przebudowa dnia PRO) ze zrzutami, PRO (darmowe vs PRO, ceny D8), FAQ (czy znajomi potrzebują aplikacji; czy działa offline; skąd pochodzą miejsca; co daje PRO i jak anulować; kiedy w sklepach; jak usunąć konto). Teksty pl + en.
- [x] **5. SEO i Cloudflare.** Meta (title, description, canonical `https://gettravelo.app/`, Open Graph, `og-image.png`), favicon/manifest, `_headers`, `robots.txt`, `sitemap.xml`, `<noscript>`, `website/README.md` z instrukcją Cloudflare Pages. Docs w `docs/`.
- [x] **6. Nowe zrzuty Alpine (D11).** Tester na telefonie Kacpra zapisuje zrzuty każdego ekranu do `docs/screenshots/` (nadpisuje stare); bez danych osobowych (Kacper 2026-12-21: zdjęcie profilowe i nazwy podróżnych mogą zostać). Strona przechodzi na nowe pliki (`screenshots.ts` + `public/screenshots/`).
- [x] **7. Redesign hero i funkcji wg referencji Kacpra (D12).** Hero wyśrodkowany: eyebrow, duży nagłówek, lead, odznaki; pod spodem telefon z nowym zrzutem i 3–4 „pływające” karty w HTML/CSS (np. lot z przesiadką, budżet „zostało”, znajomi z zainteresowaniami, plan dnia od AI) z cieniami, na delikatnym szarym gradiencie przechodzącym w biel. Funkcje jako siatka kart (bento) zamiast płaskich rzędów: karty białe z cieniem L1/L2, wycięte fragmenty zrzutów i małe fragmenty UI w HTML, miętowe chipy; jedna karta w ciemnej zieleni forest (`#174B38`) z białym tekstem. Zasady emil-design-eng (wejście hero ze staggerem, bez animacji przy scrollu). Responsywnie 360–1440. ui-critic po kroku.
- [ ] **8. ui-critic + końcowy verifier (CodeRabbit) + PR do `main`.** Zastąpiony krokiem 15: wygląd zmienia się w etapie 2, więc końcowa weryfikacja obejmie nową wersję. PR #121 zostaje ten sam.

Każdy krok: implementacja przez agenta **frontend** (test najpierw tam, gdzie jest logika) → **verifier** → commit → push gałęzi.

Instrukcja Cloudflare Pages (trafi do README i PR): Framework preset: None/Vite · Root directory: `website` · Build command: `pnpm install --frozen-lockfile && pnpm build` · Build output directory: `dist` · zmienna `NODE_VERSION=22` (i `PNPM_VERSION`, jeśli obraz buildu nie wykryje pnpm z `packageManager`) · Custom domain: `gettravelo.app`.

## Etap 2: nowy projekt z prawdziwymi zrzutami (2026-12-22)

Źródło wyglądu: projekt Kacpra „Travelo landing page” (https://claude.ai/artifact/T2hmdAws5tPDPDjeo5U3WQ, wersje desktop / tablet / mobile, en i pl). Zastępuje układ z kroku 7 (D12). Kod dalej w `website/`, ta sama gałąź i PR #121. Artifact jest publiczny i **nie jest zmieniany**: służy tylko jako wzór.

**Gotowe znaczy:** `website/` wygląda jak projekt w 390 / 768 / 1440 px, po polsku i angielsku, pokazuje prawdziwe zrzuty w języku strony, a każde zdanie opisuje coś, co aplikacja dziś robi.

### Decyzje Kacpra (2026-12-22)

| # | Pytanie | Decyzja |
|---|---|---|
| D13 | Zrzuty | Nowe, z podróżą demo jak w projekcie (Innsbruck, 5 osób), jasny motyw, pl + en. Zastępuje pliki z kroku 6 |
| D14 | Makiety HTML | Zrzuty w hero, planie, budżecie i miejscach; interaktywne zostają dwa dema: dodawanie znajomego i przebudowa dnia |
| D15 | PRO i FAQ | PRO z ceną miesięczną i roczną (ceny D8); opcja „za jedną podróż” dojdzie później. FAQ jako akordeon |
| D16 | Zdjęcia | Okładki z aplikacji (`assets/covers/`): w hero i w karcie końcowej |
| D17 | Animacje | Na razie tylko `emil-design-eng`: wciśnięcie, hover, focus, zmiany stanu w demach. Animacje wejścia i scrolla dochodzą później (krok 16), **takie jak na canvasie** |
| D18 | Opcja „za jedną podróż” (O1) | Teraz miesięczna i roczna; trzecia karta, gdy będzie ją można kupić w aplikacji |
| D19 | Kafelki z funkcjami | Kacper: poprzednia strona z kafelkami była lepsza. Zostaje nowa strona, a siatka 7 kafelków (`#features`, układ jak przed krokiem 12) wraca w miejsce sekcji „Budżet i miejsca” i „W biegu”. Wracają też fakty: budżet na dzień, wszystkie wyjazdy, zdjęcia bez GPS |
| D20 | Ceny PRO (2026-12-23, zastępuje D8) | Kacper: 21,99 zł za jedną podróż (najpierw 21,37; zmienione, bo App Store ma gotowe progi cen), 30 zł miesięcznie, 150 zł rocznie; ceny globalne zostawił mi: **$5.99 / $7.99 / $39.99** (USD zamiast EUR, w widełkach z jego tabeli). Rok = 5 miesięcy w obu walutach, więc tekst „Tyle co 5 miesięcy” zostaje prawdziwy. Karta „za jedną podróż” nadal czeka na zakup w aplikacji (D18) |
| D21 | Nowe okładki (2026-12-23, zastępuje D16) | Kacper: podmienić wszystkie pięć na zdjęcia, które przysłał („one sa napewno z pixabaya”), na stronie i w aplikacji. Układ i nazwy z kroków 21–22 zaakceptowane |

### Poprawki względem projektu (sprawdzone w kodzie na `origin/main`)

| W projekcie | Stan faktyczny | Na stronie |
|---|---|---|
| Przycisk „Google Play” z linkiem | Strona sklepu zwraca 404, D3: aplikacji nie ma w sklepach | Nieklikalne odznaki „Wkrótce” (`StoreBadge`, `STORES` w `config.ts`) |
| CTA „Pobierz aplikację” | Nie ma czego pobrać | Dopóki `STORES` jest puste: „Zobacz, jak działa” → `#friends`; po wpisaniu linku: „Pobierz aplikację” |
| „< 10 s i znajomy jest dodany” | Nikt tego nie zmierzył | „Do 19 znajomych, bez zakładania kont” |
| „Street mode” jako funkcja | Nie istnieje | Wyróżnik „Loty prosto z biletu” |
| „Każdy przycisk ma min. 48 punktów” | Token `touchTarget` = 48, ale niesprawdzone dla każdej kontrolki | Karta zastąpiona importem biletu (PDF, zdjęcie, kod z karty pokładowej) |
| Obecne FAQ i PRO: „PRO = przebudowa jednego dnia”, „offline tylko budżet i wydatki” | Po PR #122 PRO ma też „Dostosuj” i miejsca z „Odkryj”; wcześniej otwarty plan da się czytać offline (po restarcie aplikacji bez nazw miejsc) | Teksty PRO i FAQ poprawione w kroku 11 |
| Kody „tylko do odczytu” | Połączony znajomy dodaje i edytuje własne wydatki | „Znajomi z kodem widzą podróż i dopisują swoje wydatki” |

### Mapa strony i zrzuty

| Sekcja | Zawartość | Zrzut (`website/public/screenshots/{pl,en}/`) |
|---|---|---|
| Hero | Nagłówek, CTA, telefon na okładce Majorki | `home.jpg` |
| Pasek wyróżników | Znajomi po imieniu · loty z biletu / offline / kody · 19 znajomych | – |
| Znajomi | Demo: imię i zainteresowania → lista podróżnych i pasek wspólnych zainteresowań | – |
| Propozycje | Plan dnia + demo „Przebuduj resztę dnia” (PRO) | `plan.jpg` |
| Budżet i miejsca | Dwie karty | `expenses.jpg`, `discover.jpg` (z wynikami) |
| W biegu | Lot z przesiadką, import biletu, wydatki offline | `flights.jpg`, `import.jpg` |
| PRO | Za darmo vs PRO, miesięcznie i rocznie | – |
| FAQ | 6 obecnych pytań, akordeon | – |
| Karta końcowa, stopka | Okładka Bali, odznaki „Wkrótce”, linki prawne, PL/EN | – |

### Choreografia (`animate` + `choreograph`)

**Odłożona do kroku 16 (D17).** Wzorem jest canvas (`landing.css` i skrypt w `Main.dc.html`), a nie skrócona wersja poniżej; tabela zostaje jako propozycja do porównania. W krokach 12–14 powstają tylko stany: przyciski i chipy, zamiana wieczoru w demie, akordeon, reduced motion.

Ruch tylko na `transform` i `opacity`, krzywe z projektu: `--settle` (.2,.8,.2,1) i `--out` (.23,1,.32,1). Czysty CSS + jeden mały `IntersectionObserver`, bez biblioteki.

| Element | Rola | Start | Czas | Ruch | Relacja |
|---|---|---|---|---|---|
| Nagłówek, 3 linie | Lead | 0 / 70 / 120 ms | 420 ms | wysuwa się spod maski | nakładają się |
| Zdjęcie w hero | Decoration | 0 ms | 420 ms | samo zanikanie | razem z nagłówkiem |
| Telefon ze zrzutem | Support | 120 ms | 420 ms | 22 px w górę, obrót −1,5° → −5° | nakłada się; zrzut jedzie z telefonem |
| Opis i CTA | Support | 180 ms | 320 ms | 8 px w górę | nakłada się |
| Nagłówek sekcji (scroll) | Lead | wejście w ekran | 320 ms | 12 px w górę, raz | tytuł i opis razem |
| Karty sekcji (scroll) | Support | +60, potem +40 ms | 320 ms | 12 px w górę | nakładają się |
| Przebudowa dnia: stara → nowa | Lead | po 1400 ms „Szukam…” | 100 ms wyjście, 220 ms wejście | przenikanie w tym samym miejscu | jedna komórka siatki, strona nie skacze |
| Akordeon FAQ | Lead | klik | 200 ms | rozwinięcie wysokości | jeden otwarty naraz |
| Przyciski, chipy | Feedback | wciśnięcie | 100–160 ms | `scale(.985)` / `scale(.97)` | – |

**Bez ruchu, choć projekt go miał:** elementy wewnątrz telefonu i kafelków (kontener już wchodzi), chipy zainteresowań po kolei (35 ms × 17 to kolejka), wachlarz awatarów, znaczek przy nagłówku, nawigacja.
**Reduced motion:** bez przesunięć, skali i opóźnień; zostaje zanikanie 120 ms. Bez JS cała strona jest widoczna.
**Do oceny okiem:** czy telefon ląduje razem z trzecią linią nagłówka i czy zamiana wieczoru czyta się jako jedna karta (odtworzyć 4× wolniej).

### Testy (najpierw czerwone)

1. Zrzuty: dla każdego wpisu w `SHOTS` i każdego języka plik istnieje w `public/screenshots/`, a zapisane wymiary zgadzają się z plikiem.
2. `heroCta(stores)`: bez linków → „Zobacz, jak działa” i `#friends`; z linkiem Google Play → „Pobierz aplikację” i ten link.
3. Demo znajomych: przełączenie zainteresowania zmienia grupy i kolejność paska; puste imię → „Znajomy 4”; imię ucięte do 24 znaków.
4. Demo przebudowy: bez powodu nie rusza; powód → szukanie → podgląd → „Zamień” albo „Zostaw stary”; zmiana powodu wraca do początku.
5. Parytet słowników pl/en i ceny: obecne testy zostają bez osłabiania.

### Struktury danych (Zod)

Bez zmian: strona nadal nie ma danych z zewnątrz. Imię w demie zostaje w pamięci karty i nigdzie nie jest wysyłane.

### Pliki

- Nowe: `src/sections/{Strip,Friends,Suggestions,BudgetPlaces,OnTheGo,Closing}.tsx`, `src/demo/{friends,rebuild}.ts` z testami, `src/useReveal.ts`, `public/screenshots/{pl,en}/*.jpg`, `public/covers/*.jpg`
- Zmieniane: `App.tsx`, `Header`, `Hero`, `Pro`, `Faq`, `Footer`, `PhoneFrame`, `screenshots.ts`, `config.ts`, `i18n/{pl,en}.ts`, `styles/*.css`, `index.html`, `website/README.md`
- Usuwane: `HowItWorks.tsx`, `Features.tsx`, stare PNG w `public/screenshots/`
- Bez nowych zależności. `docs/screenshots/` nietknięte (Kacper ma tam niezacommitowane zmiany).

### Skille

`emil-design-eng` — kroki 12–14 · `animate`, `choreograph` — krok 16 · `test-driven-development` — kroki 11–14 · `better-writing` — krok 11 · `better-accessibility` — kroki 12–14.

### Kroki

- [x] **9. [orkiestrator] Merge `origin/main` do gałęzi** (12 commitów, m.in. nowe dokumenty prawne). Weryfikacja: testy strony i aplikacji, typecheck, lint zielone.
- [ ] **10. [tester] Podróż demo i zrzuty.** Najpierw cve-auditor (reguła przed urządzeniem). Podróż „Weekend w Innsbrucku”: 5 osób o zmyślonych imionach, loty WAW–VIE–INN i powrót, 80 EUR dziennie, 4 wydatki, wygenerowany plan AI, wyniki w „Odkryj”. Tryb demo paska stanu Androida (czysta godzina, bez ikon powiadomień). 6 ekranów × pl/en, JPEG ok. 800 px szerokości. Bez ekranów z e-mailem i kodem znajomego. Akceptacja: Kacper ogląda 12 zrzutów przed użyciem.
- [x] **11. [frontend] Teksty i konfiguracja.** Testy 2, 5. (Mapa zrzutów i test 1 przeniesione do kroku 12a, bo pliki powstają w kroku 10; krok 11 idzie przed 10, nie potrzebuje telefonu.) Teksty pl/en z projektu z poprawkami z tabeli.
- [x] **12a. [frontend] Mapa zrzutów** (`SHOTS` na język, JPEG w `public/screenshots/{pl,en}/`). Test 1. Po akceptacji zrzutów przez Kacpra.
- [x] **12. [frontend] Nagłówek, hero, pasek, karta końcowa, stopka.** Bez animacji wejścia (D17).
- [x] **13. [frontend] Znajomi i propozycje** z dwoma demami. Testy 3 i 4.
- [x] **14. [frontend] Budżet i miejsca, w biegu, PRO, FAQ**, usunięcie starych sekcji.
- [x] **14a. [frontend] Powrót kafelków (D19).** `Features` z historii (`41a2ac97`) na tokenach nowej strony, stare teksty z poprawkami faktów z tabeli wyżej; `BudgetPlaces`, `OnTheGo` i ich klucze, style i zrzuty bez użycia usunięte; nawigacja: „Funkcje” zamiast „Budżet” i „W biegu”. Do kroku 12a wracają `plan.png` i `side-panel.png`; tester robi dodatkowo zrzut panelu bocznego.
- [ ] **15. ui-critic → końcowy verifier z CodeRabbit → aktualizacja opisu PR #121 i dokumentacji.** Merge i wdrożenie na Cloudflare robi Kacper.
- [x] **16. [frontend] Animacje jak na canvasie** (D17): wejście strony i odsłanianie przy scrollu. Start: znak Kacpra 2026-12-22 („dodaj interakcje na ta strone tak samo jak na tej makiecie. Lepsze hovery”).
  - Wartości z makiety (`landing.css`, sekcje „States and motion” i „Entrances”, skrypt `reveal`/`turn`/`show`), a nie z tabeli „Choreografia” wyżej: nagłówek 0/70/140 ms, zdjęcie 40, telefon 120, CTA 200, pasek 340/400/460, odznaka 440, awatary 480/515/550. Scroll: raz, przy 15% widoczności, sąsiedzi co 60 ms (chipy 35, plan dnia 90), nikt nie czeka dłużej niż 280 ms.
  - Hovery: telefon w hero unosi się o 10 px i obraca o 1°; kafelek dostaje głębszy cień, a jego ekran wysuwa się o 8 px; kafelek ze zdjęciami rozkłada zdjęcia jak wachlarz. Sam kafelek się nie rusza i nie ma kursora dłoni, bo nie jest klikalny.
  - Bez ruchu: wiersze wewnątrz telefonu (u nas to zrzut, jedzie z telefonem). Nie dotyczy: pasek budżetu, karuzela miejsc i „Dodaj kolację” z makiety, bo tych elementów nie ma na stronie.
  - FAQ: rozwijanie wysokości 220 ms (jedyny wyjątek od `transform`/`opacity`), bez wsparcia w przeglądarce otwiera się od razu.

#### Etap 3: wejście strony, lepszy ruch, Cloudflare (2026-12-22)

Zlecenie Kacpra: „uzyj skilla /choreograph i dodaj fajne animacje wejscia na strone oraz tez popraw animacje i po tym przeprowadz /emil-design-eng jako veryfikator i przygotuj to wszystko na cloudflare pages”. Zastępuje wartości z makiety z kroku 16 tam, gdzie tabela mówi inaczej.

Co jest dziś nie tak (przeglądarka, animacje zatrzymane w 160 i 300 ms, 1440 px): telefon jest w trakcie półprzezroczysty i prześwituje przez niego zdjęcie; zdjęcie tylko zanika; główne ruchy trwają 420 ms, całość 730 ms; kafelki paska mają trzy warstwy wejścia (ramka, treść, wachlarz awatarów); przy scrollu wszystko robi to samo (12 px, 320 ms, co 60 ms).

Kacper: „Mam wrazenie ze te animacje wchodza za szybko ze ich w ogole nie widac”. Pomiar (1440×900, powolny scroll): każdy element startuje, gdy jego górna krawędź jest na 89–99% wysokości ekranu, czyli przy samym dole, i kończy po 0,2–0,4 s. Do tego krzywe `--ease-settle` i `--ease-out` robią większość drogi na samym początku. Stąd trzy zmiany: późniejszy start, dłuższy czas, łagodniejsza krzywa.

- [x] **17. [frontend] Wejście strony.** Skille: `choreograph`, `animate`. Czysty CSS, bez nowych zależności.

| Element | Rola | Start | Czas | Ruch | Relacja |
|---|---|---|---|---|---|
| Nagłówek, 3 linie | Lead | 0 / 120 / 220 ms | 1100 ms | wysuwa się spod maski | nakładają się, odstępy maleją |
| Zdjęcie Majorki | Support | 100 ms | 1200 ms | okno z łukiem otwiera się od dołu (`clip-path`), zdjęcie w środku 1,12 → 1 | razem ze sobą, nakłada się na nagłówek |
| Telefon | Support | 400 ms | 1200 ms | wyjeżdża zza dolnej krawędzi zdjęcia, od początku pełny (bez zanikania), obrót 3,5° → spoczynek | nakłada się na zdjęcie; zrzut jedzie z telefonem |
| CTA i opis | Support | 520 ms | 700 ms | zanikanie + 16 px w górę | nakłada się |
| Pasek, 3 kafelki | Support | 900 / 980 / 1040 ms | 600 ms | ramka zanika, treść 16 px w górę | nakładają się |
| Odznaka przy „plan” | Decoration | 1050 ms | 300 ms | koło 0,85 → 1, od 1180 ms rysuje się w nim ptaszek (350 ms) | ląduje, gdy trzecia linia się zatrzymuje |
| Menu i logo | Static | – | – | – | – |

  Koniec ok. 1,65 s. Krzywa `--ease-enter: cubic-bezier(0.33, 1, 0.68, 1)` (easeOutCubic): droga rozkłada się równiej, więc ruch widać. Poniżej 768 px te same relacje, krótsze drogi. Wszystko klikalne od pierwszej klatki. Start czeka na zdjęcie, zrzut i font, najwyżej 600 ms, żeby animacja nie grała na pustych obrazkach; po tym czasie rusza tak czy inaczej. Testy najpierw: limit czasu, błąd ładowania obrazka, reduced motion.
- [x] **18. [frontend] Ruch przy scrollu i w demach.** Skille jak wyżej. Testy `reveal.test.ts` najpierw.
  - Start dopiero, gdy element wejdzie na ok. 80% wysokości ekranu (dziś 89–99%). Na samym dole strony odsłania się wszystko, żeby stopka nigdy nie została niewidoczna: test najpierw.
  - Nagłówki sekcji: tytuł z opisem jako jeden ruch, 32 px, 700 ms (dziś 12 px, 320 ms, osobno).
  - Kafelki funkcji: ramka z tekstem zanika, a zrzut w tej samej chwili wysuwa się 48 px od dołu kafelka, 800 ms. Ten sam kierunek co hover.
  - Karta końcowa: zdjęcie w środku 1,06 → 1 razem z zanikaniem karty.
  - Odstępy między sąsiadami malejące (120 / 90 / 70 ms) zamiast równych 60, nikt nie czeka dłużej niż 400 ms.
  - Plan dnia zostaje po kolei, bo tu kolejność coś znaczy (oś dnia).
  - Usunięte: chipy znajomych po kolei i wachlarz awatarów (kontener już wchodzi). Hovery z kroku 16 zostają.
- [x] **18a. [frontend] Płynne przewijanie.** Kacper: „Dodatkowo dodaj jeszcze scrollowanie plywajace (…) ze tak szybko przechodzi”.
  - Kółko myszy i gładzik: strona dopływa do celu i miękko hamuje, zamiast skakać o cały krok. Linki w menu (`#friends` itd.) płyną do sekcji ok. 1,2 s.
  - Własny mały moduł, bez nowej zależności. Gdyby na gładziku czuć było opór, alternatywą jest biblioteka Lenis (nowa zależność, decyzja Kacpra).
  - Bez zmian: dotyk na telefonie (system już tak przewija), klawiatura, pasek przewijania, powiększanie `ctrl`/`cmd` + kółko, reduced motion.
  - Testy najpierw: hamowanie do celu, granice strony, przerwanie przez klawiaturę lub pasek, reduced motion, sprzątanie.
- [x] **18b. [frontend] Nowe ceny (D20).** `PRICES` w `config.ts`: pl PLN 3000 / 15000, en USD 799 / 3999; pełne kwoty bez „,00”. Testy cen najpierw. Zmiana cen w sklepach i RevenueCat to osobny krok Kacpra; dziś jest tam tylko Test Store z 9,99 i 79,99 USD.
- [x] **19. [ui-critic] Weryfikacja `emil-design-eng`.** Tabela Before / After / Why dla całej strony, w tym zatrzymane klatki wejścia, przerwanie w połowie, reduced motion, telefon. Poprawki robi frontend, potem verifier.
- [x] **20. [frontend + orkiestrator] Cloudflare Pages.**
  - `website/.node-version` (22), żeby Node nie zależał od ustawień w panelu; `PNPM_VERSION=12.11.2` zostaje zmienną w panelu, bo Pages nie czyta jej z repo.
  - `_headers`: `X-Robots-Tag: noindex` dla adresów `*.pages.dev`, cache dla `/covers/*`.
  - `preload` zdjęcia hero w `index.html`.
  - Próba jak na produkcji: `pnpm dlx wrangler pages dev dist` (jednorazowe pobranie narzędzia Cloudflare, bez dodawania do projektu i bez logowania). Sprawdzenie nagłówków, CSP w konsoli, nieznanego adresu.
  - README: watch path `website/*`, przeniesienie nameserverów `gettravelo.app` z name.com do Cloudflare (warunek domeny bez `www`), przekierowanie `*.pages.dev`.
  - Projekt w Cloudflare, domenę i merge robi Kacper (konto i logowanie). `main` nie ma jeszcze folderu `website/`, więc produkcja ruszy dopiero po merge PR #121.

Każdy krok: verifier PASS → commit → push. Subagenci po kolei, nie równolegle.

### Otwarte pytania i ryzyka etapu 2

- **O1: rozstrzygnięte** → D18.
- **R1: licencja okładek** Majorka i Bali jest w `known-limitations.md` nadal do potwierdzenia przez Kacpra. Nie blokuje budowy, blokuje publikację strony.
- **R2: zakres PRO.** Po PR #122 PRO odblokowuje trzy rzeczy: przebudowę reszty dnia, „Dostosuj” (zmiana miejsca, pory dnia albo dnia) i dodawanie miejsc z „Odkryj” do planu. Sekcja nie obiecuje więcej. Ceny D8 muszą zgadzać się ze sklepami w dniu premiery.
- **R3: krok 10 zużywa dzienne limity AI** na koncie Kacpra i zostawia na nim jedną podróż (można ją potem usunąć).


### Etap 4: nowe okładki (D21)

| Id w bazie (bez zmian) | Nowe zdjęcie | Nazwa pl / en |
|---|---|---|
| `auckland` (domyślna) | góry i rzeka | Góry / Mountains |
| `bali` (też ekran powitalny) | plaża | Plaża / Beach |
| `beijing` | czerwona świątynia | Świątynia / Temple |
| `jakarta` | wulkany nad chmurami | Wulkany / Volcanoes |
| `majorka` | miasto nocą | Miasto nocą / City at night |

Id zostają: są w ograniczeniu bazy, w zapisanych wyjazdach i w zainstalowanych wersjach aplikacji. Bez migracji. Nazwy opisują zdjęcie, bo nie wszystkie miejsca są pewne.

- [ ] **21. [frontend] Aplikacja.** Osobna gałąź od `origin/main`. Pliki `assets/covers/<id>.jpg` i `<id>_thumb.jpg` (480 px, JPEG 80, bez metadanych), nazwy w `pl.json` / `en.json`, komentarz przy id w `cover-presets.ts`. Testy najpierw (`cover-presets.test.ts` i testy z nazwami okładek). Dokumentacja: `trip-cover.md`, `frontend.md`, `known-limitations.md` (znika uwaga o 640 px). Czytelność tekstu na jasnej plaży: ekran powitalny i nagłówek wyjazdu. ui-critic, verifier.
- [x] **22. [frontend] Strona.** Hero: góry (pasują do podróży do Innsbrucka). Karta końcowa: plaża, z kontrolą kontrastu białego tekstu. Pliki `mountains.jpg` i `beach.jpg`, stare usunięte, preload w `index.html`. Kontrola w przeglądarce 1440 / 390 / 320 px, verifier.
- [ ] **23. [tester] Nowy zrzut ekranu głównego** pl i en z okładką „Góry” (dziś widać na nim Majorkę). Po kroku 21, na urządzeniu.

## Dziennik postępu

- 2026-12-22: Kacper wskazał nowy projekt strony (artifact) i poprosił o prawdziwe zrzuty i funkcje. Decyzje D13–D16 zapisane, etap 2 czeka na akceptację.
- 2026-12-22: Kacper zaakceptował etap 2 („akceptuje plan”) ze zmianą D17: na razie `emil-design-eng`, animacje z canvasu później.
- 2026-12-22: krok 9: merge `origin/main` (ce0973a, z PR #122 plan-offline) bez konfliktów. Strona: Vitest 13/13, build ✓; aplikacja: typecheck ✓, lint ✓. Skutek merge’a: nowy zakres PRO i plan offline (tabela poprawek, R2). Jest aplikacji: 323 zestawy, 7396 testów ✓. Verifier PASS.
- 2026-12-22: cve-auditor przed krokiem 10: CLEAN (nie sprawdzał całych zmian w `generate-trip-plan` i `replan-day`).
- 2026-12-22: krok 10, pierwsza próba: przerwana, brak zrzutów. Powiadomienie Messengera zasłoniło kreator i stuknięcie testera mogło uruchomić połączenie; zaraz potem Kacper odłączył telefon. Wznowienie dopiero przy włączonym „Nie przeszkadzać” i za zgodą Kacpra. Do przywrócenia na końcu: motyw i język aplikacji = System.
- 2026-12-22: krok 11 zrobiony. Red: 4 testy (`heroCta` ×3, nowe teksty), green: 17/17; typecheck ✓, build ✓. Blok `home` w pl/en, `heroCta` w `config.ts`, poprawione PRO i FAQ. Verifier PASS. Drobne: brak testu `heroCta` z oboma linkami (dodać w kroku 12); stare klucze znikają w kroku 14.
- 2026-12-22: krok 10, druga próba (za zgodą Kacpra, „Nie przeszkadzać” włączone na czas pracy): brak zrzutów, zablokowana błędem daty w kreatorze. Telefon przywrócony: motyw i język System, pasek stanu i dźwięk jak wcześniej (sprawdzone).
- 2026-12-22: **błąd aplikacji, poza tym planem** (osobna gałąź, decyzja Kacpra): na Androidzie data z kalendarza zapisuje się o dzień wcześniej, gdy pole startuje od daty zimowej, a wybrana jest letnia (Europe/Warsaw). `@expo/ui` 58 zwraca datę lokalną z godziną z `value`, a `androidDateValue` / `androidResultToLocal` w `src/lib/date-time.ts` liczą w UTC. Ten sam wzorzec na Androidzie w `src/features/expenses/ExpenseSheet.tsx:251-259`.
- 2026-12-22: do osobnego zadania: `profile.friendCodeReady` w aplikacji mówi o dostępie tylko do odczytu, a połączony znajomy dopisuje własne wydatki.
- 2026-12-17: pytania do Kacpra zadane, decyzje D1–D10 zapisane, plan czeka na akceptację.
- 2026-12-17: Kacper zaakceptował plan („Akceptuję”). Start kroku 1.
- 2026-12-17: krok 1 zrobiony. cve-auditor: 10 paczek CLEAN, piny dokładne; TypeScript 7.0.2 działa. `website/` buduje się do `dist/`, `pnpm audit` czysto; root typecheck/lint/Jest (288 suite, 6077 testów) zielone i nie widzą `website/`. Verifier PASS. Uwaga: ikona logo ma tło `#F8FAF7` (do decyzji w kroku 3).
- 2026-12-17: krok 2 zrobiony. Red: 3 pliki testów „Cannot find module”; green: 13 testów (pickLang, parytet słowników, legalUrl, ceny przez Intl). typecheck + build zielone. Klucz localStorage `travelo-lang`, en ceny przez `en-IE`. Verifier PASS.
- 2026-12-17: krok 3 w trakcie. Zrzuty w `docs/screenshots/` są ze starego ciemnego motywu (koral). Decyzja Kacpra (D11): tester zrobi nowe zrzuty każdego ekranu na urządzeniu, które Kacper uruchomi; przed tym pełny cve-auditor. Nowe zrzuty zastąpią stare w `docs/screenshots/` i trafią na stronę.
- 2026-12-17: krok 3 zrobiony. Header (skip link, kotwice, PL/EN 44 px, CTA ukryte <400 px, bo odznaki są tuż pod nim), hero ze starym zrzutem jako placeholder (D11), StoreBadge „Wkrótce”, PhoneFrame w CSS, stopka z linkami prawnymi. Sprawdzone w przeglądarce 360/375/1280. Verifier: FAIL (PL/EN 32 px na desktopie) → poprawione → PASS. pełny cve-auditor przed sesją zrzutów: CLEAN (root ma 36 ostrzeżeń w narzędziach dev, nic w aplikacji).
- 2026-12-17: krok 4 zrobiony. Sekcje HowItWorks, Features (4 funkcje, zrzuty w `screenshots.ts`), Pro (karty miesięczny/roczny, porównanie Za darmo/PRO), Faq (natywne details). Zasady emil-design-eng zastosowane też do kroku 3. Verifier FAIL (obietnica „najpierw Google Play”, „rozliczaj”, „dojazdy” — bez pokrycia) → poprawione → PASS. Odrzucone: zakaz przejść kolorów przy hover (skill każe `ease`).
- 2026-12-17: krok 5 zrobiony. Meta/OG/canonical dla gettravelo.app, favicony i og-image z kit/alpine, `_headers` (CSP bez inline; `assetsInlineLimit: 0`, bo Vite wklejał font jako `data:`), robots, sitemap, `website/README.md`. Dokumentacja Cloudflare (v3): domyślnie Node 22 i pnpm 10.11.1 → `PNPM_VERSION=12.11.2`; brak `404.html` = fallback na index.html. Docs: overview.md, commands.md. Verifier PASS. Na prośbę Kacpra ui-critic od razu po kroku 5.
- 2026-12-17: ui-critic (pierwotny krok 6): FAIL (rzędy funkcji niewyważone; zielonkawe tło sekcji; czarny aktywny PL/EN jako drugi akcent; brak tabular-nums w cenach; reduced motion 300 ms) → poprawki w sections.css → PASS. Pominięte sugestie: dodatkowy wiersz w kolumnie PRO, CTA w kartach planów.

## Ryzyka i otwarte pytania

- Strony prawne mają otwarte punkty (brak adresu usługodawcy, przegląd prawnika — `docs/legal/README.md`). Strona tylko do nich linkuje; to nie blokuje strony, ale publiczne linkowanie przed przeglądem jest decyzją Kacpra.
- Ceny D8 muszą zgadzać się z produktami w RevenueCat/sklepach przy premierze; są w jednym miejscu (`config.ts`).
- Zrzuty z `docs/screenshots/` pokazują aplikację w zielonych odcieniach — to OK jako treść, ale jeśli są nieaktualne, trzeba je odświeżyć (poza zakresem).
- Cloudflare Pages i pnpm 12: jeśli obraz buildu nie obsłuży `packageManager: pnpm@12`, Kacper ustawi `PNPM_VERSION`. Sprawdzę aktualne wymagania w dokumentacji Cloudflare w kroku 5.
- Przełączanie języka po stronie klienta = jedna wersja URL dla wyszukiwarek (domyślnie indeksowana treść zależy od JS). Akceptowalne na start; osobne `/en/` można dodać później.
- 2026-12-17: końcowy verifier: FAIL (root Jest łapał testy `website/` na Windowsie, literały px/rem zamiast tokenów, engines, Metro) → poprawione, w trakcie ponownej weryfikacji. Kacper odrzucił wygląd (stare zrzuty, „płasko”) → nowe kroki 6–8 (D12). Telefon podłączony: tester robi zrzuty.
- 2026-12-17: krok 7 zrobiony (kod). Hero wyśrodkowany: pill, nagłówek, telefon z 4 kartami (znajomi, plan AI = jedyna karta forest, lot WAW → CGK z przesiadką, budżet offline); mobile: telefon + 2 karty. Funkcje jako bento (7 kart; szerokie karty: tekst po lewej, ekran 280 px po prawej). Sprawdzone w przeglądarce 1280/375. Verifier FAIL (karta znajomych obiecywała dołączanie bez konta) → poprawione → PASS. Zrzuty z telefonu wyszły w ciemnym motywie → Kacper przełączy na jasny, tester powtórzy; PNG commitowane osobno.
- 2026-12-21 · Krok 6: tester zrobił 6 zrzutów w jasnym motywie na Androidzie Kacpra (1080×2400, motyw przywrócony na systemowy; build z telefonu, nie z gałęzi). Kacper zgodził się zostawić zdjęcie profilowe i nazwy podróżnych na `home-details` i `side-panel`. Skopiowane do `docs/screenshots/` i `website/public/screenshots/`; dodany brakujący `side-panel.png`, którego używała karta „trips” w `Features.tsx`. Bez zmian w kodzie, `plan-day.png` dalej nie istnieje · strona: Vitest 13/13, build ✓.
- 2026-12-21 · Krok 8: końcowy verifier (CodeRabbit na claude-haiku-5-5, nie Sonnet) FAIL: wzorzec `website` w `testPathIgnorePatterns`/`modulePathIgnorePatterns` niezakotwiczony (wycinałby wszystkie testy aplikacji w checkoucie pod katalogiem `website`). Poprawka do `<rootDir>/website/` zlecona agentowi frontend. Reszta zielona (root Jest 301 suite / 6444 testy, strona Vitest 13/13, build). Do decyzji Kacpra: brak Zod na stronie (wyjątek od reguły z CLAUDE.md), `.claude/launch.json` i helper `anchored()` w `metro.config.js` poza listą plików planu.
- 2026-12-22: krok 12 zrobiony. Red: `splitHeadline` (4 testy), green 22/22; typecheck ✓, build ✓. `heroCta` z oboma linkami to test regresji (przeszedł od razu). Pierwszy verifier: FAIL (literały px i kolory w `landing.css`, nazwy przycisków PL/EN, brak spacji w h1) → poprawione, drugi verifier: PASS. Sprawdzone w przeglądarce przy 320 / 390 / 768 / 1440 px: 339 elementów bez różnic po zamianie na tokeny, brak przewijania w poziomie. Kontrast na zdjęciu Bali tylko oszacowany z próbek (min. ok. 4,8:1 dla opisu).
- 2026-12-22: do kroku 14: usunąć `dict.footer.rights`, `dict.footer.tagline` i nieużywane tokeny (`--brand-emerald`, `--neutral-200/300/400/500/900`, `--text-feature`, `--text-display`).
- 2026-12-22: krok 13 zrobiony. Red: `demo/friends`, `demo/rebuild` (brak modułów), potem `mapsUrl`; green 44/44; typecheck ✓, build ✓. Sekcje `#friends` i `#suggestions` z demami, `HowItWorks` usunięte. Pierwszy verifier: FAIL (płynna zmiana ramki pola) → poprawione, drugi: PASS. Sprawdzone w przeglądarce: 1440 / 768 / 390 / 320 px, oba dema. Odstępstwa: tylko wieczór (rano i popołudnie nie mają zatwierdzonych tekstów), poniżej 1200 px trzy z sześciu grup zainteresowań (jak w projekcie). `plan.jpg` trafi w kroku 12a w puste miejsce po prawej w „Propozycjach”.
- 2026-12-22: do kroku 14: martwa reguła `[data-n='0']` w `demos.css`; odstęp pod kartą przebudowy na telefonie (karta dotyka linii następnej sekcji).
- 2026-12-22: krok 10, trzecia próba w toku (zgoda Kacpra na „Nie przeszkadzać” i zrzuty). Błąd daty na Androidzie: propozycja osobnej sesji i gałęzi, start na znak Kacpra.
- 2026-12-22: krok 14 zrobiony. Red: `planDay` bez pliku, pro3/pro4, `details name="faq"`, brak `BudgetPlaces`, stare klucze słowników; green 68/68; typecheck ✓, build ✓. Sekcje `#budget`, `#street`, PRO (2 karty) i FAQ w nowym stylu; `Features`, stare klucze, tokeny, `plan.png` i `side-panel.png` ze strony usunięte. Pierwszy verifier: FAIL (FAQ: „import biletu potrzebuje internetu”, a skan karty pokładowej działa offline) → poprawione, drugi: PASS. „148 EUR” zostaje: to wydatek z podróży demo, nie cena. Sprawdzone w przeglądarce: 1440 / 1200 / 768 / 390 / 320 px.
- 2026-12-22: fakty ze starej strony, których nowa nie mówi (do decyzji Kacpra, czy wracają): budżet na dzień w PLN/EUR/USD, wyjazdy w panelu bocznym, okładka i galeria bez lokalizacji GPS w zdjęciach.
- 2026-12-22: Kacper: „Tamta strona byla lepsza poprzednia z tymi kafelkami i featerami”; wybrał „Nowa + stare kafelki” i pokazał zrzut starej siatki → D19, krok 14a.
- 2026-12-22: krok 14a zrobiony, verifier PASS. Red: brak `Features`, `#features` nieobecne, `#budget` i `#street` nadal na stronie; green 76/76; typecheck ✓, build ✓. Poprawione fakty: plan na rano / popołudnie / wieczór (bez godzin), miejsca wg własnych zainteresowań, znajomi z kodem dopisują swoje wydatki. Sprawdzone w przeglądarce: 1440 / 768 / 390 / 320 px.
- 2026-12-22: krok 10, zrzuty en i pl z podróży „Innsbruck 2027” zrobione, telefon przywrócony. Do powtórzenia: polski plan (dzienny limit 3 planów), panel boczny (widać prywatne wyjazdy i podróże TEST), ekran główny z górską okładką. Czeka na akceptację Kacpra; pliki tylko w katalogu roboczym, poza repo.
- 2026-12-22: kroki 16 i 12a zrobione razem (te same pliki). Animacje i hovery z makiety; `useReveal` + `reveal.ts` (WAAPI, bez biblioteki). Zrzuty na język w `public/screenshots/{pl,en}/`; stary ekran główny ze zdjęciem profilowym usunięty na prośbę Kacpra. Duże kafelki wypełnione: dwa ekrany w lotach, większy w planie dnia, etykiety pod tekstem (Kacper: „te wieksze kafelki maja pusto strasznie”). Pierwszy verifier: FAIL (błąd `animate()` mógł zostawić sąsiadów niewidocznych; reduced motion czytane tylko przy starcie) → poprawione, drugi: PASS. Green 107/107, typecheck ✓, build ✓. Przeglądarka: 1440 / 1200 / 1024 / 768 / 390 px, `End`, wejście z `#pro`.
- Do zrobienia na telefonie (2026-12-23): polski plan dnia, ekran główny z górską okładką, panel boczny na koncie testowym, polskie „Odkryj” (widać „Zostało dziś wyszukiwań: 0”). `side-panel.png` musi zniknąć przed publikacją strony (prywatne wyjazdy, ikona WhatsAppa).
- Otwarte: stary zrzut ze zdjęciem profilowym jest w historii gałęzi `feature/landing-page` (repo publiczne). Przepisanie historii tylko po wyraźnej zgodzie Kacpra, najlepiej przed merge.
- 2026-12-22: kroki 16 i 12a wypchnięte do PR #121 za zgodą Kacpra (`687bc038`). Kacper zlecił nowe wejście strony, lepszy ruch, weryfikację `emil-design-eng` i przygotowanie Cloudflare Pages → kroki 17–20, czekają na akceptację.
- 2026-12-22: Kacper: animacje „wchodza za szybko”, potem „Dodatkowo dodaj jeszcze scrollowanie plywajace” → czasy wydłużone, krok 18a dopisany, start kroków 17–20. Pobranie `wrangler` (krok 20) czeka na osobną zgodę.
- 2026-12-23: kroki 17, 18, 18a, 18b, 19 i 20 zrobione razem (te same pliki), verifier PASS. Green 177/177; typecheck ✓, build ✓. ui-critic (`emil-design-eng`): PASS z uwagami, poprawki wdrożone. Pierwszy verifier: FAIL (element zatrzymany w dolnych 20% ekranu zostawał niewidoczny) → odsłanianie po 150 ms ciszy; drugi: FAIL (to samo po zmianie wysokości strony bez przewijania, np. FAQ) → `ResizeObserver`; trzeci: PASS. Sprawdzone w przeglądarce: klatki wejścia 1440 / 390 / 320 px, zatrzymania co 173 px na całej stronie, FAQ przy 320 px, ceny pl i en, build pod nagłówkami z `_headers`.
- 2026-12-23: znane ograniczenia: pasek elementu poniżej 96 px i 15% wysokości czeka na dalsze przewinięcie (celowo); zmiana układu bez zmiany wysokości strony nie odsłania elementu przy dole do następnego przewinięcia. Niesprawdzone: Safari, Firefox, prawdziwy telefon, gładzik, `wrangler` (brak zgody na pobranie).
- 2026-12-23: przed publikacją strony: ceny D20 muszą zgadzać się ze sklepami i RevenueCat (dziś tylko Test Store z innymi cenami), licencje okładek Majorka i Bali, wymiana `side-panel.png`.
- 2026-12-23: Kacper przysłał 5 nowych zdjęć (1920×1280) i potwierdził, że są z Pixabay → D21, kroki 21–23, czekają na akceptację. Linków do źródeł brak.
- 2026-12-23: Kacper zaakceptował D21 („akceptuję, podmień okładki i wypchnij commit do PR”); `903747ec` wypchnięty do PR #121.
- 2026-12-23: krok 22 zrobiony, verifier PASS. Red: brak plików z `/covers/` w `public/`; green 180/180; typecheck ✓, build ✓. Hero: `mountains.jpg` 1200×800 (339 KB), karta końcowa: `beach.jpg` 1440×960 (355 KB). Dół zdjęcia mocniej przyciemniony: najgorszy piksel pod nagłówkiem przy 320 px daje 3,63:1, pod akapitem 6,11:1. Sprawdzone w przeglądarce: 1440 / 390 / 320 px. Źródło zdjęć: Pixabay według Kacpra, linków brak. Ekran w telefonie nadal pokazuje Majorkę (krok 23).
- 2026-12-23: PR #121 połączony z `main`. Pierwszy build na Cloudflare: błąd w `tsc`, bo `covers.test.ts` używał typów Node, które lokalnie pochodziły z głównego `node_modules`. Poprawka na gałęzi `fix/website-build` (`import.meta.glob`, bez zależności), verifier PASS w czystej kopii: build ✓, 180/180. Odtąd build strony sprawdzamy w kopii `website/` poza repo.
- 2026-12-23: zrzut panelu bocznego (prywatne wyjazdy) usunięty ze strony na prośbę Kacpra („Okej usun je”). Red: 5 testów; green 180/180, build ✓ w czystej kopii, verifier PASS. Kafelek „Wszystkie wyjazdy pod ręką” ma na razie sam tekst.
- 2026-12-23: Kacper: „Zrob screeny stary ale w symulatorze w claudzie” → nowe zrzuty z iOS Simulator, na lokalnej bazie i koncie demo, z okładkami z PR #124.
- 2026-12-23: PR #125 połączony; build w Cloudflare („Workers Builds: travelo”) ✓, https://gettravelo.app działa (sprawdzone: wersja en, obrazki, nagłówki, konsola). Do zrobienia przez Kacpra w Cloudflare: „Always Use HTTPS”, przekierowanie `www`.
- 2026-12-23: zrzuty z symulatora iPhone 18 Pro (iOS 27.3), lokalne Supabase, konto demo, aplikacja z PR #124 (`70a50579`), cve-auditor: bezpieczne. 5 ekranów pl + en: `home`, `side-panel`, `flights` (arkusz lotów), `expenses`, `import`; 800×1739. Kacper: „tak, wstaw zrzuty i otwórz PR” → krok 23, gałąź `feature/website-ios-screenshots`. `plan` i `discover` zostają z Androida (wymagają Gemini i Places); pl `plan` nadal po angielsku.
- 2026-12-23: krok 23 zrobiony, verifier PASS (za drugim razem: pierwszy raz test nie wykrywał podmiany `sidePanel` na `home`, teraz każdy zrzut ma w teście swoją ścieżkę). 184/184, typecheck ✓, build ✓ w repo i w czystej kopii. Panel boczny wrócił do kafelka wyjazdów (tylko podróże demo). Na telefonie kafelek lotów pokazuje dolną część zrzutu, bo tam jest arkusz lotów. Sprawdzone w przeglądarce: 1440 (en), 390 i 320 px (pl). ui-critic nie był uruchamiany.
