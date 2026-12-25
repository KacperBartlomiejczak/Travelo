# Zadanie: PRO na jedną podróż na stronie internetowej
Status: zaakceptowany przez Kacpra 2026-12-24 (P1: dolary, P2: merge czeka)

## Zrozumienie i założenia
- Strona (`website/`) pokazuje dziś tylko subskrypcję: miesięcznie i rocznie. Dochodzi trzeci wariant: jednorazowy zakup PRO dla jednej podróży.
- Decyzje z zaakceptowanego planu `trip-pro` (commit `e18328f9`): 20 zł w Polsce, 5 € międzynarodowo; zakup odblokowuje całe PRO dla tej jednej podróży.
- Zakupu nie ma jeszcze w aplikacji: 2026-12-24 istnieje tylko plan `trip-pro`, bez kodu, i nie ma produktu w RevenueCat.

## Decyzje Kacpra (2026-12-24)
- **P1:** wersja angielska w całości w dolarach, jedna podróż za $5.99. W Google Play tę cenę ustawiamy ręcznie dla USA.
- **P2:** PR czeka z merge do wdrożenia `trip-pro` w aplikacji, bo `main` publikuje stronę automatycznie.

## Podejście
1. Trzecia karta w sekcji PRO, pierwsza w kolejności: „Jedna podróż”, cena, „/ podróż”, dopisek „Płacisz raz, bez odnawiania.”. Wyróżnienie „Najkorzystniej” zostaje przy planie rocznym.
2. Angielska wersja: „One trip”, „/ trip”, „Pay once, no renewal.”.
3. Zdanie pod planami i odpowiedź w FAQ (q4) rozróżniają zakup jednorazowy od subskrypcji: jednorazowego nie trzeba anulować, działa tylko w wybranej podróży.
4. Na szerokim ekranie trzy karty obok siebie, na telefonie jedna pod drugą. Istniejące style `.tier`, bez nowych komponentów.

**Poza zakresem:** zakup w aplikacji, regulamin i polityka prywatności (oba w planie `trip-pro`), indonezyjska wersja strony, wybór miejscowości na liście funkcji PRO (jeszcze niezmergowany PR z `feature/plan-towns`).

## Struktury danych
Bez zmian w Zod. Stała `PRICES` w `config.ts` dostaje pole `trip` (kwota w groszach / centach).

## Testy (najpierw)
- `config.test.ts`: `formatPrice(PRICES.pl.trip)` daje „20 zł”; `formatPrice(PRICES.en.trip)` daje „$5.99”.
- `pro.test.tsx`: dokładnie trzy karty, jedna wyróżniona; cena i dopisek jednej podróży w obu językach.
- `dicts.test.ts` (istniejący): identyczne klucze w pl i en.
- `faq.test.tsx`: q4 wspomina zakup na jedną podróż w obu językach.

## Pliki
- `website/src/config.ts`, `config.test.ts`
- `website/src/sections/Pro.tsx`, `pro.test.tsx`, `faq.test.tsx`
- `website/src/i18n/pl.ts`, `en.ts`
- `website/src/styles/product.css`

## Skille
- `test-driven-development`, `ui-design-critic`

## Kroki
- [x] 1. [frontend] Testy, cena, teksty, trzecia karta i układ; potem verifier i ui-critic.
- [ ] 2. PR; merge według P2.

## Weryfikacja
`pnpm test`, `pnpm typecheck`, `pnpm build` w `website/`; podgląd w przeglądarce w obu językach na szerokości telefonu, tabletu i komputera (znaczek „Najkorzystniej” nie nachodzi na nazwę planu).

## Ryzyka
- Ceny na stronie są wpisane ręcznie i mogą rozjechać się ze sklepem; przed merge porównujemy je z Google Play.

## Dziennik postępu
- 2026-12-24, krok 1: trzecia karta, ceny `trip` (2000 gr / 599 c), teksty pl i en, FAQ q4. Czerwone: 10 testów (cena NaN, 2 karty zamiast 3, brak tekstów); zielone: 240 z 240, typecheck i build czyste.
- Układ: trzy karty obok siebie od 960 px (próg używany już w `demos.css`), niżej jedna pod drugą. Na wąskim tablecie znika poprzedni układ dwóch kolumn, żeby trzecia karta nie została sama w rzędzie.
- Podgląd zbudowanej strony w WebKit przy 360, 959, 960, 1024 i 1200 px w obu językach: znaczek nie nachodzi na nazwę ani cenę.
- Verifier: PASS. ui-critic: PASS; po ich uwagach zmieniony próg z 1200 na 960 px, komentarz w CSS i test kolejności kart.
- Poza zakresem, zauważone: telefon w sekcji `#top` poszerza stronę o kilka pikseli przy 768 px.
