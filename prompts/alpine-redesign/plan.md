# Zadanie: Redesign UI na Alpine Origin
Status: zrobione (PR)

Źródło: handoff z Claude Design w `docs/design/` (`DESIGN.md`, `tokens.json`, `alpine.css`, `README.md`,
`screens/*.dc.html`, `screensImage/*.png`, `images/`), prompt `docs/design/CLAUDE_CODE_PROMPT.md` („rule” od Kacpra,
2026-11-29).

## Zrozumienie i założenia
- Wygląd całej aplikacji przechodzi z Sunline Editorial na Alpine Origin: zieleń lasu jako marka, osobny gradient
  szmaragd → turkus → fiolet tylko dla AI, fonty Manrope + Inter. Do tego dochodzą nowe funkcje z makiety (D5), ale
  jako osobne zadania (Część B).
- Pliki `.dc.html` i PNG to referencja wizualna, nie kod do przeniesienia. Budujemy w RN + Expo + TS z `tokens.ts`,
  `expo-image`, `expo-linear-gradient`, `lucide-react-native` (wszystkie są już w `package.json`).
- Ścieżki z handoffu tłumaczymy na nasze repo: `apps/mobile/src/…` → `src/…`, `design/travelo-design-handoff/` →
  `docs/design/`, `design/screens-png/` → `docs/design/screensImage/`. Słowniki: `src/i18n/locales/{en,pl}.json`.
- Plików (PNG, `.dc.html`, kod) orchestrator nie przegląda sam. Robi to explorer na Haiku 5.5 (medium), a
  orchestrator pracuje na jego raportach.
- **Część A jest gotowa, gdy:**
  - każdy ekran z indeksu handoffu (1A–5C + TabBar) jest zbudowany na nowych tokenach, w Light i Dark z tych
    samych komponentów;
  - cały tekst idzie przez i18n (`pl` + `en`), cele dotyku mają ≥ 48 dp;
  - propozycje AI nigdy nie wyglądają jak potwierdzone punkty (DESIGN.md §12);
  - `src/theme/sunline/` i `src/theme/legacy/` są usunięte;
  - suite, `pnpm typecheck` i `pnpm lint` są zielone;
  - tester daje PASS w obu motywach, a końcowy verifier + CodeRabbit dają PASS.

### Decyzje Kacpra (2026-11-29)
- **D1. Pliki context:** `docs/design/DESIGN.md` zastępuje `context/design-context.md` (dochodzi sekcja „Notatki
  projektu” z decyzjami z tego planu). `context/app-context.md` przywracamy z gita bez zmian.
- **D2. Tokeny w kształcie Alpine:** nazwy 1:1 z DESIGN.md i README (`colors[theme].surfaceSecondary`,
  `semantic.success.light`, `interestColors`, `aiGradients`, `imageScrims`, `brand`, `elevation.level1…4`).
  Obecny Sunline trafia tymczasowo do `src/theme/sunline/`, a komponenty i ekrany migrują krok po kroku. Na końcu
  kasujemy `src/theme/sunline/` **i** stary `src/theme/legacy/`.
- **D3. Kreator ma 4 kroki:** Loty → Znajomi → Budżet → Podsumowanie. Krok Znajomi nie ma makiety, więc dostaje
  wygląd z tych samych komponentów co 2A–2C.
- **D4. Review po każdej fali:** każdy krok to osobny commit z własnym verifierem. Po fali orchestrator pokazuje
  zrzuty Light/Dark i czeka na „ok”.
- **D5. Zakres to frontend + nowe funkcje.** Ekrany mają być 1:1 z makietą.
  - **Część A (ten plan):** redesign, czyli wygląd plus wszystko, co da się pokazać z danych, które już mamy.
  - **Część B:** każda nowa funkcja to osobne zadanie z własnym `plan.md`, gałęzią i sub-sesją, zbudowane na
    komponentach z Części A.
- **D6. Kolory zainteresowań:** mapowanie 1:1 bez zmian w Zod: `food`→Food, `culture`→Culture, `nature`→Nature,
  `fun`→Nightlife, `relax`→Chill, `active`→Adventure. Kolor Budget zostaje w tokenach, nieużywany.
- **D7. Paywall 5D:** własny ekran wg makiety zamiast natywnego paywalla RevenueCat (Część B10).
- **D8. Gradient tylko dla AI:** PRO (przycisk trialu, baner Go PRO, odznaka) jest w zieleni marki, nie w gradiencie
  AI (DESIGN.md §12, „Human vs AI visual contract”). Sunline'owy wyjątek „gradient PRO” znika.
- **D9. i18n:** każdą falę otwiera krok „N.0 i18n”. Jeden frontend-agent dodaje wtedy wszystkie klucze fali w `pl` i
  `en`, z testem obecności kluczy. Pozostałe kroki fali słowników nie edytują. Brak klucza w trakcie kroku oznacza
  `Status: question`, a klucz dopisuje właściciel i18n.
- **D10. Licznik kreatora:** „Krok X z 4”, gdy organizator jedzie z towarzyszami, i „X z 3”, gdy jedzie sam (jak dziś).
- **D11. Mail z kodem logowania** przechodzi na kolory Alpine (krok backend 24b).

- **D12. Brakujące tokeny** (audyt kroku 1) dodajemy wszystkie, w tym `numericDisplay` (Inter 700 32/38 tabular),
  z wartościami z prozy DESIGN.md. W kroku 2 trafiają do `tokens.ts` (frontend), a orchestrator w tym samym kroku
  dopisuje je do `context/design-context.md`, `docs/design/DESIGN.md` i `docs/design/tokens.json`.
- **D13. Konflikty DESIGN.md kontra kod:** wygrywa DESIGN.md (lista w „Audycie tokenów”). Jedyny wyjątek: tab bar
  zostaje pływającą pigułką 64 dp z README.
- **D14. Kolory wydatków z palet Alpine:** stan budżetu pod / blisko / ponad → `success` / `warning` / `error`;
  kategorie → kolory zainteresowań: jedzenie→Food, transport→Chill, nocleg→Culture, atrakcje→Adventure,
  inne→Budget. Bez nowych hexów.
- **D15. Awatary neutralne** jak w makiecie (DESIGN §8.7): szare tło i inicjały wszędzie. Paleta osób z
  plan-timeline (`avatarFallback`, `colorIndex`) znika w kroku 6; na osi czasu osoby rozróżniają inicjały i podpisy.

- **D16. `tokens.json` bez zmian** (zamiast części D12): zostaje czystym eksportem z Claude Design; tokeny dodane w
  aplikacji opisuje Appendix A w DESIGN.md (i design-context) oraz `tokens.ts`.
- **D17. Cienie per motyw:** `elevation.{light,dark}.level0–4` zamiast płaskiego `elevation.level1–4` z handoffu —
  w ciemnym motywie poziom to ramka bez cienia (DESIGN §5); komponent bierze `elevation[theme.mode].levelN`.

- **D18. Nazwy grup zainteresowań bez zmian** (Food, Culture, Nature, Fun, Relax & more, Active / Jedzenie, Kultura,
  Natura, Zabawa, Relaks i inne, Aktywnie); zmieniają się tylko kolory (D6).
- **D19. Nowe teksty fali 2:** `ai.thinking` „Thinking…” / „Myślę…”; `airportField.placeholder` „Airport or city” /
  „Lotnisko lub miasto”; `airportField.noResultsHint` „Try a city or a code like CGK.” / „Wpisz miasto albo kod,
  np. CGK.”.

- **D20. Tokeny po fali 2 (krok 2.T):** `typography.component.tabLabel` (Inter 600 11/15),
  `components.tabBar.iconArea` 56×30 i `labelGap` 2 (zamiast lokalnych stałych w `PillNav`), `motion.press.button`
  0.985 (Primary/Secondary, zamiast Sunline 0.98 w domyślnym `usePressScale`).
- **D21. Kolejne tokeny kroku 2.T:** `typography.scale.buttonSmall` Inter 700 14/20 (etykiety Ghost i Destructive,
  alpine.css) i `motion.spinnerRotation` 1000 ms (spinner zwykłych przycisków; `AIButton` zostaje na `aiPulse`).
  W 2.T `usePressScale` bierze też czas wciśnięcia z `motion.duration.instant` (100) zamiast Sunline 90.
- **D22. Skeleton przy ograniczonym ruchu:** dwa stałe tony — tło `surfaceSecondary`, podświetlenie `surfaceTertiary`
  zatrzymane na nieprzezroczystości 0.5 (token w 2.T), bez animacji (DESIGN §8.15).
- **D23. Akcje dialogu po 48 dp** (DESIGN §8.14 wygrywa z §8.1 w dialogu): `PrimaryButton` dostaje opcjonalny
  rozmiar 48 używany tylko w `ConfirmDialog` (krok 2.T).
- **Zakres kroku 2.T** (frontend, właściciel `src/theme/**` w tym kroku): tokeny D20–D22; `useTheme` Alpine respektuje
  na czas migracji ciemny zakres Sunline (`DarkThemeScope`), żeby komponenty Alpine na ekranach wymuszonych na
  ciemno (powitanie, przeglądarka zdjęć) rysowały się ciemno — znika przy kroku 24; przejście `PillNav`,
  `usePressScale`, `TextButton`, `ButtonSpinner`, `SkeletonBlock`, `PrimaryButton` + `ConfirmDialog` na nowe tokeny;
  testy `WelcomeScreen` i `home-clearance` na wartości Alpine.

- **D24. Rozmiary awatarów (2026-11-30):** `sm` 24 (stos), `md` 40 (domyślny), `lg` 64 (profil, ustawienia), `xl` 96
  (edycja profilu); `xs` znika, `AvatarGroup` rysuje 24. `lg`/`xl` dochodzą w kroku 3.T. Inicjały `textSecondary` na
  `surfaceTertiary` (alpine.css `.av`).
- **D25. `FriendCodeBox` udostępnia jak dziś** (`Share.share`): wygląd z makiety, ikona udostępniania, bez
  `expo-clipboard` i bez komunikatu „Kod skopiowany”.
- **D26. Krok 7 tylko z obecnych danych:** `TimelineRow` w wariantach confirmed / next / ai z podpisem pory dnia;
  `AISuggestionCard` = odznaka „Propozycja AI”, powód z AI, „Otwórz w Mapach Google”. Godziny, przejazdy (transit) i
  przyciski Dodaj / Dostosuj / Odrzuć to Część B.
- **D27. Teksty fali 3** (PL / EN): `profile.friendCodeReady` „Gotowy · znajomi, którzy go wpiszą, dostaną dostęp
  tylko do odczytu.” / „Ready · friends who enter it get read-only access.”; `ai.suggestion` „Propozycja AI” / „AI
  suggestion”; `timeline.next` „Następny” / „Next”; `plan.match` „{{interest}} · {{count}} z {{total}}” /
  „{{interest}} · {{count}} of {{total}}”; `tripPhotos.galleryHint` „Wybierz z galerii” / „Choose from your gallery”
  (bez aparatu); `drawer.people` (liczba z organizatorem, liczba mnoga) „1 osoba / 2 osoby / 5 osób” / „1 person /
  2 people”; `tripMenu.editDetailsCaption` „Zmień nazwę albo wybierz nową okładkę” / „Rename the trip or pick a new
  cover”; `tripMenu.budgetCaptionShared` „Teraz {{amount}} dziennie na osobę” / „Now {{amount}} per day per
  person”; `tripMenu.budgetCaptionSeparate` „Osobna kwota dla każdego” / „A separate amount for each person”;
  `tripMenu.deleteCaption` „Usuwa loty, osoby, budżet, plan, wydatki i zdjęcia. Najpierw potwierdzisz.” / „Removes
  flights, people, budget, plan, expenses and photos. You'll confirm first.”.

- **D28. Próg „blisko” na wykresie wydatków (2026-11-30):** od 80% przysługującej kwoty `warning`, powyżej 100%
  `error`, poniżej 80% `success` (uzupełnia D14).

- **D29. Pasek wspólnych zainteresowań w 1A (2026-11-30):** liczy zainteresowania znajomych z podróży i
  organizatora z jego profilu (`useMyProfile`); wiersz organizatora („Anna · Ty”) zostaje w Części B (B12).
- **D30. Teksty fali 4** (PL / EN): `home.metrics.duration` „Długość” / „Duration”; `home.metrics.travellers`
  „Podróżni” / „Travellers”; `home.metrics.dailyBudget` „Budżet dzienny” / „Daily budget”; `home.flightLegs`
  (liczba mnoga) „1 odcinek / 2 odcinki / 5 odcinków” / „1 leg / 2 legs”; `home.flightStops` (liczba mnoga)
  „1 przesiadka / 2 przesiadki / 5 przesiadek” / „1 stop / 2 stops”, `home.flightNonstop` „bez przesiadek” /
  „nonstop” (razem „2 odcinki · 2 przesiadki”, suma przesiadek); `home.flightVia` „przez {{airport}}” / „via
  {{airport}}”; `home.budgetTotal` „Budżet całej podróży” / „Total trip budget”; `home.budgetGroupDaily` „{{amount}}
  dziennie na grupę · niewydane pieniądze przechodzą dalej” / „{{amount}} a day for the group · unspent money rolls
  over”; `home.travellersShared` „{{interest}} · {{count}} z {{total}} podróżnych” / „{{interest}} · {{count}} of
  {{total}} travellers”; `trips.empty.heading` „Czas zaplanować coś dobrego” / „Time to plan something good” i
  `trips.empty.description` „Dodaj pierwszą podróż i trzymaj plan w jednym miejscu.” / „Add your first trip and keep
  the plan in one place.” (DESIGN §11.2); `newTrip.flights.heading` „Dodaj swoje loty” / „Add your flights”;
  `newTrip.flights.hint` „Ustalą daty podróży i pierwszy dzień planu.” / „They set your trip dates and the first day
  of the plan.”; `newTrip.steps.{flights,friends,budget,summary}` „Loty / Znajomi / Budżet / Podsumowanie” /
  „Flights / Friends / Budget / Summary”; `expenses.groupBudget` „Budżet grupy” / „Group budget”; `expenses.progress`
  „Wydano {{spent}} z {{total}} · dzień {{day}} z {{days}}” / „{{spent}} of {{total}} spent · day {{day}} of
  {{days}}”; `expenses.nothingSpent` „Nic jeszcze nie wydano · {{amount}} dziennie na grupę” / „Nothing spent yet ·
  {{amount}} a day for the group”; `expenses.today` „Dziś · {{date}}” / „Today · {{date}}”; `expenses.paidBy`
  „Płatnik: {{name}}” / „Paid by {{name}}”; `plan.result.basis` „Na podstawie zainteresowań podróżnych” / „From the
  travellers' interests”; `plan.result.dayPill` „Dzień {{n}} · {{date}}” / „Day {{n}} · {{date}}”;
  `plan.result.aiCount` (liczba mnoga) „1 propozycja / 2 propozycje / 5 propozycji AI do przejrzenia” / „1 AI
  suggestion / 2 AI suggestions to review”; `discover.cardLabel` „Propozycja AI {{n}} z {{total}}: {{name}}” / „AI
  suggestion {{n}} of {{total}}: {{name}}”.
- **D31. Kreator planu AI (`PlanWizard` / `PlanGenerating`, 2026-12-01):** podczas tworzenia planu (`PlanWizard`) i
  generowania (`PlanGenerating`) ukrywamy nagłówek „Plan” oraz przełącznik „Plan | Odkryj”. W `PlanWizard` wyrównujemy
  nagłówki, opisy i chipy do lewej (oraz od góry) i przenosimy ekran na tokeny Alpine.
- **D32. Pasek statusu Androida (2026-12-01):** poprawka białych ikon w status barze w jasnym motywie (`Theme: System`
  oraz po przewinięciu 1A poniżej `TripHero`) przed startem Fali 5.
- **D33. Token `5.T` (2026-12-01):** dodajemy `components.pastTripCard: { width: 156, height: 196, radius: radii.lg }`
  do `src/theme/tokens.ts` oraz Appendix A.9 w DESIGN.md i design-context (źródło: `Profile.dc.html:68`).
- **D34. 5A Profil — „Zobacz wszystkie” i km wokół Ziemi (2026-12-01):** „Zobacz wszystkie” przy minionych podróżach
  otwiera szufladę podróży (`openDrawer()`); `TravelStatsCard` pokazuje podpis „Przelecone km · ok. {{times}}× wokół
  Ziemi” / „Km flown · about {{times}}× around the Earth” (liczone z `km / 40075`).
- **D35. 2B Budżet — waluta jako chipy (2026-12-01):** wybór waluty przechodzi z `SegmentedControl` na chipy `Chip`
  (jak w `NewTrip2.dc.html:48` i makiecie 2B).
- **D36. Teksty fali 5 (krok `5.N`, 2026-12-01):** `newTrip.budget.forTrip` („na podróż” / „for the trip”),
  `newTrip.budget.travellers_{one,few,many,other}` („{{count}} podróżny / podróżnych” / „{{count}} traveller /
  travellers”), `newTrip.budget.breakdown` („{{amount}} × {{travellers}} × {{days}}”), `newTrip.summary.routeReturn`
  („{{from}} → {{to}} · w obie strony” / „{{from}} → {{to}} · return”), `profile.interestsTitle` („Twoje
  zainteresowania” / „Your interests”), `profile.editInterests` („Edytuj” / „Edit”), `profile.pastSeeAll` („Zobacz
  wszystkie” / „See all”), `profile.pastTripMeta` („{{date}} · {{days}}”), `profile.stats.kmEarth` („Przelecone km ·
  ok. {{times}}× wokół Ziemi” / „Km flown · about {{times}}× around the Earth”).

- **D37. 2B Budżet — `Chip` z trybem pojedynczego wyboru (2026-12-01):** zamiast lokalnego `CurrencyChip` wspólny
  `Chip` dostaje tryb `radio` (rola `radio`, ten sam wygląd, fokus, animacja i reduce motion); waluta go używa.
- **D38. 2B Budżet — jedna suma (2026-12-01):** usuwamy wiersz „Razem dla N osób: …” z karty podsumowania; zostaje
  duża kwota „na podróż” i rozpisanie, jak w makiecie (asercja w teście aktualizowana).
- **D39. 2B Budżet — bez wiersza na osobę w trybie Razem (2026-12-01, po testerze):** usuwamy „{{total}} na osobę
  na podróż” (`newTrip.budget.tripTotal`) z karty w trybie Razem; kwoty na osobę zostają tylko w trybie Osobno.
- **D40. Znajomi — komunikat długości kodu (2026-12-01):** „Kod ma 6 znaków” znika od razu po wpisaniu 6 znaków
  (bez czekania na blur), a pusty, opcjonalny kod nie daje żadnego błędu.
- **D41. 1A — tytuł hero nie wchodzi pod przyciski (2026-12-01):** tytuł w `TripHero` nie może być zasłonięty przez
  okrągłe przyciski menu; poprawka w tej gałęzi. Podróż testowa „Warsaw → Bangkok” zostaje jako dane testowe.
- **D42. 1A — widoczny samolot na trasie lotu (2026-12-01, zgłoszenie Kacpra ze zrzutem w Dark):** ikona samolotu
  między lotniskami w kartach tras jest prawie niewidoczna (mała, ciemnozielona `brand.pine` na ciemnym tle) →
  poprawka w tej gałęzi.
- **D43. 5C — baner Go PRO z gradientem z makiety (2026-12-01):** baner w Ustawieniach rysujemy jak w `Settings.dc.html`
  (ramka i tło gradientowe, klasa `ai-card`: `aiGradients.signature` + `aiGradients.surface[mode]`, jak
  `AISuggestionCard`) — wyjątek od D8 tylko dla banera; `ProBadge` zostaje w pełnej zieleni.
- **D44. 5C — język w wierszu z „Systemowy” (2026-12-01):** motyw i język jako przełączniki w wierszu, oba z opcją
  „Systemowy” (Systemowy / Polski / English).
- **D45. 5C — wiersz „Mapy offline” jako nieaktywny (2026-12-01):** wiersz z makiety pokazujemy wyszarzony, bez akcji,
  z podpisem „Wkrótce” / „Coming soon”; funkcja offline to osobne zadanie.
- **D46. 5C — wylogowanie jako pełnoszeroki przycisk secondary (2026-12-01):** czerwień zostaje tylko dla „Usuń konto”
  z opisem pod spodem.
- **D47. Teksty fali 6 (krok `6.N`, 2026-12-01):** `settings.section.preferences` („Preferencje” / „Preferences”),
  `settings.section.legal` („Prawne i informacje o aplikacji” / „Legal & app info”), `settings.deleteAccountCaption`
  („Usuwa konto i podróże, które organizujesz. Najpierw potwierdzisz.” / „Deletes your account and the trips you
  organize. You'll confirm first.”), `settings.offlineMaps.title` („Mapy offline i zapisane podróże” / „Offline maps &
  cached trips”), `settings.offlineMaps.soon` („Wkrótce” / „Coming soon”) — `offlineMaps`, bo `settings.offline` to
  już tekst banera offline. Podtytuł banera PRO bez zmian
  (`settings.pro.subtitle`), bo „pakiety offline” jeszcze nie istnieją.
- **D48. 1A — samolot dalej nieczytelny po D42 (2026-12-01, zgłoszenie Kacpra, Light):** sam kolor nie był
  przyczyną; ikona nadal wygląda jak zygzak → szukamy prawdziwej przyczyny (podejrzenie: ikona ściśnięta w rzędzie
  flex między szynami, brak `flexShrink: 0`) i naprawiamy z testem.
- **D49. 1A — organizator w karcie „Podróżni” (2026-12-01, Kacper):** wiersz organizatora („Imię · Ty”, awatar,
  zainteresowania z profilu `useMyProfile`) jak w `1A · Trip overview · Dark.png`, razem ze znajomymi; liczba osób w
  nagłówku obejmuje organizatora. Przenosi B12 z Części B do tej gałęzi.
- **D50. Splash w Alpine jako osobny krok 23f (2026-12-01):** `AnimatedSplash` zostaje na Sunline w 23d; nowy krok
  23f (przed 24) przerabia natywny splash (`app.json`, ikony), animację Lottie i `AnimatedSplash` na Alpine razem,
  żeby kolor nie skakał przy przejściu.
- **D51. Welcome — scrim jak w `TripHero` (2026-12-01):** zamiast jednolitego przyciemnienia i przejścia od 0,35 —
  `LinearGradient` z `imageScrims.hero`; wejście z `motion.easing.emphasis`.
- **D52. Języki pod nazwami natywnymi (2026-12-01):** w przełączniku języka zawsze „Polski” i „English”, niezależnie
  od języka aplikacji.
- **D53. Rozmiar tekstów błędów i podpowiedzi w mediach (2026-12-01):** błąd usuwania zdjęcia w `scale.body` (14),
  podpowiedzi offline w `scale.label` (12), zamiast `caption` (11). Dotyczy też plakietki w podglądzie awatara:
  błędy wysyłania/usuwania/galerii 14, podpowiedź offline 12 (Kacper, 2026-12-01).
- **D54. Zakładka Plan — nagłówek zgodny z przełącznikiem (2026-12-01, zgłoszenie Kacpra):** gdy wybrane jest
  „Odkrywaj”, nagłówek h1 pokazuje „Odkrywaj” (`nav.discover`), nie „Plan”.
- **D55. Zakładka Plan/Odkryj — łagodne zanikanie pod przełącznikiem (2026-12-01, zgłoszenie Kacpra):** treść
  przewijana pod przełącznikiem nie jest ucinana ostrą krawędzią; pod przełącznikiem krótki gradient z koloru tła
  (`theme.background` → przezroczysty), nagłówek i przełącznik zostają na miejscu. Dotyczy trybu Plan i Odkryj.
- **D56. Logo w zieleni Alpine (2026-12-01, krok 23f):** słońce w logo w kolorze `theme.primary` (forest `#174B38`
  w Light, `#75C995` w Dark), „t” i napis w `theme.textPrimary` danego motywu — w animacji Lottie, PNG splasha i
  ikonach. Kit logo (`design/logo/kit/`) dostaje wersję Alpine.
- **D57. Tło splasha = tło Alpine (2026-12-01):** natywny splash i nakładka `AnimatedSplash` na `theme.background`
  (`#F8FAF7` / `#101813`), bez skoku koloru przy przejściu.
- **D58. Ikony z kitu teraz (2026-12-01):** ikony iOS (`assets/expo.icon` zamiast szablonu Expo), Android
  (adaptacyjne: tło zamiast `#E6F4FE`, pierwszy plan, monochrom), `icon.png` i favicon generowane z kitu w kolorach
  D56/D57. Widoczne dopiero w nowym dev buildzie.

### Decyzje orchestratora (techniczne, do akceptacji razem z planem)
- **O1.** `usePillClearance` zachowuje dzisiejszą semantykę (offset + wysokość pigułki). Odstęp +24 z README każdy
  ekran ustawia u siebie, więc krok 8 nie rusza 7 wywołań.
- **O2.** Krok 2 dostarcza alpejski `DarkThemeScope`, żeby 23c nie musiał edytować `src/theme/`.
- **O3.** Jeden test „brak hexów”, utworzony w kroku 2. Skanuje każdy plik `src/`, który już nie importuje
  `@/theme/sunline` ani `@/theme/legacy`, więc obejmuje kolejne pliki sam, w miarę migracji. Krok 24 rozszerza go na
  cały `src/` poza `src/theme/tokens.ts` (jedyne miejsce na hexy).
- **O4.** `src/theme/**` należy tylko do kroków 2 i 24. Gdy krok ekranu potrzebuje brakującego tokena, wraca
  `Status: question`, a token dodaje osobny krok między falami (po decyzji Kacpra, rule „stop and propose”).
- **O5.** `src/app/_layout.tsx` edytują tylko kroki 2 (fonty), 8 (wszystkie nagłówki Stack) i 24 (usunięcie starych
  fontów).
- **O6.** Wspólny test wyglądu kreatora (`src/__tests__/app/trips/new/look.test.tsx`) krok 12 dzieli na
  `look-friends`, `look-budget` i `look-summary`, bez zmiany asercji. Ich właścicielami są kroki 13, 14 i 15.

- **O7. Szczegóły komponentów z makiety** (wynika z D5/D13, inwentaryzacja fali 2): Secondary wypełniony
  `surfaceSecondary` bez ramki; Ghost i pozostałe 48 dp; Destructive pełna czerwień z `onError`; ładowanie = spinner
  `LoaderCircle`; `IconButton plain | floating` (floating = jasne koło 48 z elevation 2; `HeroIconButton` staje się
  wariantem floating, API bez zmian); fokus = pierścień `info` 2/2, pole w fokusie = ramka 2 `pine`; `BottomSheet`
  dostaje przycisk X (`common.close`) i cień wg makiety; snackbar 3000 ms; skeleton shimmer 1400; tab bar: etykiety
  zawsze widoczne, aktywna zakładka `primarySoft` + `primary`, ikony Luggage / Receipt / Route / CircleUserRound,
  odstęp 16; chip: kolor kategorii tylko gdy wybrany, filtr wybrany = `primarySoft` + 1 `pine`.

- **O8. Tokeny fali 3 z plików makiety** (explorer, 2026-11-30), krok 3.T: `avatar.lg` 64 / `xl` 96 (D24);
  `typography.component.aiBadgeLabel` Inter 600 12/16 (alpine.css `.ai-badge`); `timeline.aiNodeBorder` 2
  (Components.dc.html:100, pierścień z gradientu, wypełnienie `surface`); `photoDropzone` {borderWidth 1.5, dashed,
  kolor `iconMuted`, radius 16, minHeight 64, padding 12/14, gap 12} (Main.dc.html:47); `iconCircle` {size 40,
  radius full, icon 20; tła `surfaceSecondary` / `errorContainer` / `primarySoft`} (alpine.css `.ico`). Wiersz w
  szufladzie wg `Drawer.dc.html` (D5 wygrywa z `.row`; poprawka po verifierze kroku 10): padding 8, radius 16, odstęp 4
  między wierszami, bez kresek, wybrany = `primarySoft` z tym samym zaokrągleniem; podpisy wierszy = `caption` +
  `textSecondary`. Pierścień „next” = 3 dp `primarySoft` (też w Dark). Kolor „+N” nie ma źródła → `textSecondary`
  jak inicjały.

- **O9. Zasady fali 4** (z D5 / D13 / D26 / R3, inwentaryzacja explorera 2026-11-30):
  - 1A: hero wg Main.dc.html (390×268, tytuł i daty na zdjęciu w `neutral[0]` na `headerScrim`, arkusz treści
    nachodzi na zdjęcie z promieniem 24), ikona menu = pozioma elipsa, jeden wiersz trasy na kierunek (odcinki
    złączone, „przez DOH”, `LayoverLabel`), minuty z zerem („17h 00m”), karty metryk na `elevation.level0`; wykres
    wydatków zostaje pod kartą budżetu (R3).
  - 2A: przycisk X zamiast strzałki (LeaveGuard bez zmian), Wylot/Przylot w dwóch kolumnach, wiersz importu biletu
    wg makiety (aktywny, D12), nazwy kroków pod paskiem (D30).
  - 3A: pasek postępu = pozostała część w `pine` (makieta), kolor stanu (D14/D28) na kwocie; ikony kategorii
    (transport = Car wg makiety), daty dni krótkie („pt., 16 lip”), FAB nad pigułką (`usePillClearance` + 16, jak
    makieta 112 + 16).
  - 4A: wszystkie pozycje planu to wariant `ai` (DESIGN §12: AI nigdy nie wygląda na potwierdzone); chipy
    „Jedzenie · 2 z 2” pominięte (brak zainteresowań przy pozycji → Część B); `AvatarGroup` pod kartą zostaje (R3);
    `PlanDayPicker` należy do kroku 17; po kroku 17 krok 17b [backend] usuwa martwe `src/lib/avatar-color.ts`.
  - 4B: lista do 10 kart zostaje (R3, pager to B5); karta miejsca dostaje oznaczenie AI (§12: odznaka + ramka AI);
    podpis zdjęcia zostaje z autorami Google (wymóg Google); `AuthFormScreen` (23a) bez zmian w tej fali.
  - 4A (po pytaniu kroku 17): `TimelineRow.title` i `AISuggestionCard.onOpenMaps` opcjonalne, `AISuggestionCard`
    bez tekstu przy pustym powodzie i z opcjonalnym adresem (pinezka 14, jak 4A) — krok 17 przejmuje te pliki w fali
    4; etykiety pór dnia jako wiersze nad pierwszą pozycją pory; linia „podróżni” zastąpiona `plan.result.basis`;
    `plan.result.aiHint` zostaje pod odznaką AI (R3).
  - `aiCard.padding` 16 (token wygrywa z 14 w PlanAI.dc.html); czas „reduced” = `motion.duration.instant` 100
    (DESIGN: ≤ 120); `src/__tests__/app/tabs.test.tsx` należy do kroku 17 (16 i 18 zgłaszają, nie edytują).
  - Krok 4.T (tokeny): `iconography.size.xxs` 14 (ikony 14 px w Main / PlanAI / Discover.dc.html),
    `screenMetrics.tripOverview.heroAspectRatio` 390∶268 (Main.dc.html:17) i `sheetOverlap` 24 (istniejący `components.tripHero` 16∶9 bez zmian), `components.expenseRow.minHeight` 64
    (ExpensesList.dc.html:36), `components.photoCounter.height` 26 (Discover.dc.html).

## Podejście
1. **Najpierw dokumenty, potem audyt tokenów bez kodu, stop.** Rule każe zaproponować brakujący token do `tokens.ts`
   i DESIGN.md, zanim zostanie użyty. Dlatego krok 1 to raport braków, a fundament powstaje dopiero po decyzji Kacpra.
2. **Fundament w jednym kroku:**
   - przeniesienie Sunline (tylko przepisanie importów, ok. 150 plików);
   - nowy Alpine `tokens.ts` i `useTheme`;
   - fonty Manrope + Inter.

   Po tym kroku aplikacja wygląda jak dziś.
3. **Komponenty współdzielone równolegle, potem ekrany równolegle** (fale niżej). Na końcu sprzątanie, audyt CVE,
   tester i dokumentacja.
4. **Istniejące komponenty przerabiamy w miejscu**, z tą samą nazwą i API, dokładając warianty. Nowe tworzymy tylko
   tam, gdzie odpowiednika nie ma (DESIGN.md §14.5).

| Handoff | U nas | Akcja | Krok |
|---|---|---|---|
| `Button variant` (primary 52 / secondary, ghost, destructive 48) | `PrimaryButton`, `TextButton` | przerobić, dołożyć warianty | 3 |
| `AIButton` | — | nowy (etykieta na rdzeniu `evergreen`, §2.6) | 3 |
| `IconButton plain / floating` | `IconButton`, `HeroIconButton` | przerobić | 3 |
| `TextInput label state` | `Field`, `TextField`, `AmountField`, `AirportField`, `DateTimeField*` | przerobić | 4a |
| `InterestChip` md/sm, `.chip.on` | `Chip`, `InterestChips` | przerobić (kolory wg D6) | 4b |
| `SegmentedControl` | `SegmentedControl` | przerobić | 4b |
| `Card outlined / grouped` | `Card` | przerobić | 5 |
| `BottomSheet` | `BottomSheet` | przerobić | 5 |
| `Avatar`, `AvatarStack` | — | nowe | 6 |
| `FriendCodeBox` | `features/profile/FriendCode.tsx` | przenieść do `src/components/` i przerobić | 6 |
| `AIBadge`, `AISuggestionCard` | — | nowe | 7 |
| `TimelineRow confirmed / next / ai / transit` | — (+ `LayoverLabel`) | nowy | 7 |
| `BottomTabPillBar` | `PillNav` | przerobić | 8 |

Odrzucona alternatywa: przepisanie wszystkiego naraz na nowe nazwy komponentów (`Button` zamiast `PrimaryButton`).
Taki krok dotyka każdego ekranu jednocześnie i nie da się go zweryfikować małymi diffami.

**Agenci:**
- cały kod w Części A robią agenci `frontend` (Sonnet), kilka instancji równolegle na rozłącznych plikach;
- jedyny krok `backend` to 24b (mail);
- każdy krok sprawdza osobny `verifier` (Haiku);
- inwentaryzacje tekstów i porównania z PNG robi `explorer` (Haiku 5.5, medium).

## Struktury danych (Zod)
**Część A nie zmienia schematów.**
- Elementy makiety, które potrzebują nowych danych, w Części A nie są renderowane: bez atrap i bez danych wpisanych
  na sztywno. Wchodzą razem ze swoją funkcją z Części B.
- Dane, które już mamy, a dziś ich nie pokazujemy, zaczynamy pokazywać (raport explorera z 2026-11-29):
  - podróż: `trip.travellerCount`, `trip.dailyBudget` i suma budżetu (`expense-budget.ts`), przeniesienie z dnia
    poprzedniego (`TodayBudgetSchema`);
  - loty: `segment.flightNumber`, czas lotu (`formatDuration`);
  - podróżni: `member.interests` i pasek wspólnych zainteresowań (liczony z `interests`);
  - plan: `planItem.forPeople`, dni planu jako zakładki;
  - wydatki: kategoria jako tekst, „Dziś” w nagłówku dnia, „dzień N z M”;
  - profil: daty minionych podróży, sekcja zainteresowań.

## Część B — nowe funkcje z makiety (osobne zadania, każde z własnym planem)
Każda wymaga decyzji o zachowaniu i zwykle przechodzi drogę Zod → migracja → backend → frontend. Kolejność ustala
Kacper. Startują po scaleniu Części A do `main`, bo potrzebują nowych komponentów.

| # | Funkcja | Ekran | Co brakuje dziś |
|---|---|---|---|
| B1 | Dodawanie, edycja i usuwanie znajomego z ekranu podróży | 1A | brak hooków add/update/remove member |
| B2 | Zdjęcie z aparatu („or take one now”) | 1A | tylko galeria |
| B3 | Podział wydatku na osoby (awatary „Split between…”) | 3A | `ExpenseSchema` ma jedno `memberId` |
| B4 | Plan AI: godziny, dojazdy, loty w osi czasu, „Add to itinerary” / „Adjust”, stan potwierdzony | 4A, 4B | `slot` bez godzin, brak transit i flagi potwierdzenia |
| B5 | Filtry zainteresowań w Odkrywaj i pager jednej karty | 4B | request bez filtra |
| B6 | Miasto lub lotnisko domowe („Organizer · Warsaw”) | 5A, 5B | brak pola w profilu |
| B7 | Edycja profilu: nazwa wyświetlana, presety awatarów, zdjęcie w edycji, sprawdzanie nicku na żywo, waluta domyślna, pomijalne zainteresowania | 5B | brak pól; `interests` min 1 |
| B8 | Kod znajomego (makieta: 8 cyfr, `FriendCodeSchema`: 6 znaków A–Z/2–9) i przycisk kopiuj | 5A | konflikt formatu |
| B9 | Mapy offline i rozmiar cache w Ustawieniach | 5C | brak funkcji; zakres offline to decyzja Kacpra |
| B10 | Własny paywall PRO: oferty RevenueCat, Yearly/Monthly, trial, przywracanie, tabela Free vs PRO | 5D | czytamy tylko `useIsPro` |
| B11 | Kreator: dwa numery lotu na odcinek („QR 260 · QR 956”); makieta ma budżet tylko „na osobę”, my mamy Wspólny/Indywidualny | 2A, 2B | jeden `flightNumber`; tryb budżetu |
| B12 | Organizator jako podróżny z zainteresowaniami („Anna · You”) | 1A | wiersz właściciela wykluczony z członków |

## Testy
Zasady dla każdego kroku z kodem (Jest + RNTL, `--maxWorkers=2`):
- **Tokeny (krok 2):**
  - parytet `tokens.ts` z `docs/design/tokens.json`: każdy kolor Light i Dark, interest, semantic, gradient, scrim,
    elevation;
  - kontrast AA dla par tekst/tło z DESIGN.md §2.5;
  - test „brak hexów” (O3);
  - `useTheme` zwraca oba motywy.
- **Komponenty:** każdy stan z `Components.dc.html` i `Components.png` (default, pressed, disabled, loading, error,
  selected). Asercje sprawdzają:
  - `accessibilityState`, `accessibilityRole`;
  - etykiety z i18n;
  - wymiary ≥ 48 dp;
  - kolory z `colors[theme]` w wymuszonym Light i Dark.
- **Kontrakt AI (DESIGN.md §12):** `TimelineRow kind="ai"` i `AISuggestionCard` renderują `AIBadge` i gradient, a
  `kind="confirmed"` nie ma ani jednego, ani drugiego. Test pada, gdy oba wyglądają tak samo.
- **Ekrany:**
  - istniejące testy zachowania zostają; wolno zmieniać tylko selektory i teksty opisujące wygląd, nigdy osłabiać
    asercji;
  - nowe testy na sekcje z makiety, na nowo pokazane dane i na stany loading / empty / error / offline, w `pl` i `en`.
- **i18n (N.0):** test, że każdy nowy klucz fali istnieje w `pl` i `en`.
- **Sprzątanie:**
  - nic nie importuje `@/theme/sunline` ani `@/theme/legacy`;
  - fonty Fraunces i DM Sans nie są ładowane;
  - test maila z kodem sprawdza kolory Alpine.

## Pliki
- **Dokumenty:** `context/design-context.md` (z `docs/design/DESIGN.md`), `context/app-context.md` (przywrócony),
  `CLAUDE.md` (link do handoffu), `docs/architecture/{frontend,decisions,known-limitations}.md`,
  `docs/development/commands.md`.
- **Theme:** `src/theme/**`, `package.json` i lockfile, `src/app/_layout.tsx`, `src/hooks/usePreferences.ts`.
- **Komponenty:** `src/components/*` według tabeli w „Podejściu”, plus nowe `AIButton`, `Avatar`, `AvatarStack`,
  `FriendCodeBox`, `AIBadge`, `AISuggestionCard`, `TimelineRow`.
- **Ekrany:** `src/features/{home,drawer,trip-create,trip-photos,expenses,plan,discover,profile,nav,auth,legal}/*`,
  `src/app/**`, `src/__tests__/app/**`, `src/i18n/locales/{en,pl}.json`.
- **Mail (24b):** `src/schemas/__tests__/code-email-template.test.ts` i szablon maila w `supabase/`.

## Skille
- `frontend-design` — kroki 3–23 — struktura i jakość UI; podporządkowany DESIGN.md (makieta wygrywa).
- `frontend-ui-engineering` — kroki 3–23 — dostępność, stany, Dynamic Type.
- `test-driven-development` + `incremental-implementation` — każdy krok z kodem.
- `ui-taste` — verifier przy krokach z ekranami — dopracowanie wizualne względem PNG.
- `source-driven-development` — krok 2 — `expo-font` / `@expo-google-fonts/*`, `expo-linear-gradient`.
- `code-review-and-quality` — krok 27 (verifier + CodeRabbit).

## Kroki
**Każdy krok ekranu (9a–23d) ma tę samą kolejność:**
1. Inwentaryzacja (explorer, Haiku): lista użytych komponentów i potrzebnych danych, wpisana do dziennika. Brak
   danych oznacza `Status: question`.
2. Testy (red).
3. Budowa.
4. Porównanie z `.dc.html` i PNG z `docs/design/screensImage/`.

- [x] 0. [orchestrator] Przygotowanie gałęzi i dokumentów:
  - gałąź `feature/alpine-redesign` z aktualnego `origin/main`;
  - commit handoffu (`docs/design/`, razem z `screensImage/`);
  - D1, czyli design-context = DESIGN.md + „Notatki projektu” (D1–D11, O1–O6, tłumaczenie ścieżek, mapowanie D6) i
    przywrócenie app-context;
  - linki w `CLAUDE.md`.

  Weryfikacja: grep bez martwych odwołań, verifier.
- [x] 1. [orchestrator + explorer] **Audyt tokenów:** `alpine.css` + `tokens.json` + DESIGN.md kontra to, co musi
  mieć nowy `tokens.ts`. Do tego lista tokenów aplikacji z Sunline bez odpowiednika w Alpine (`partnerBrand`,
  `drawer`, `coverPicker`, `splash`, `emptyState`, `offlineBanner`, `screenMetrics` …).
  - Znane braki: `onError`, `numericDisplay` (32/38 Inter 700 tabular), `scrimInk`.
  - Wynik idzie do planu, potem **stop i decyzja Kacpra**.

  Weryfikacja: raport obejmuje każdą zmienną z `alpine.css`.
- [x] 2.0. [cve-auditor] `@expo-google-fonts/manrope` i `@expo-google-fonts/inter` (tryb pakietu). EXISTS albo
  UNKNOWN oznacza pytanie do Kacpra.
- [x] 2. [frontend] **Fundament:**
  - `tokens.ts` → `src/theme/sunline/tokens.ts` (tylko importy, ok. 150 plików);
  - nowy Alpine `tokens.ts` z decyzjami z kroku 1;
  - `useTheme` udostępnia Alpine obok Sunline, plus alpejski `DarkThemeScope` (O2);
  - fonty Manrope + Inter;
  - test „brak hexów” (O3).

  Weryfikacja: suite zielony, aplikacja startuje bez zmian wizualnych.
- [x] 3. [frontend] Przyciski: `PrimaryButton` (+ secondary/ghost/destructive), `TextButton`, `IconButton`,
  `HeroIconButton` (floating), `Fab` (56 dp), `usePressScale`, nowy `AIButton`.
- [x] 4a. [frontend] Pola: `Field`, `TextField`, `AmountField` (`numericDisplay`), `AirportField`,
  `DateTimeField{,.android,.web}`, `DateTimeFieldBase`.
- [x] 4b. [frontend] Wybór: `Chip`, `InterestChips` (md 36 / sm 28, hit 48, `.on`, D6), `SegmentedControl`,
  `StepIndicator` (styl „trasy” z 2A), `Stepper`, `CoverPicker`, `CoverImage`, `Checkbox` (nowy w `main`).
- [x] 5. [frontend] Powierzchnie: `Card` (outlined/grouped), `BottomSheet` (scrim, radius 24), `ConfirmDialog`,
  `Snackbar`, `OfflineBanner`, `SkeletonBlock`, `SyncIndicator`.
- [x] 3.N. [frontend] i18n fali 3: klucze D27 w `pl` i `en` + test obecności kluczy.
- [x] 3.T. [frontend] Tokeny fali 3 (O8) w `src/theme/tokens.ts` + testy; orchestrator dopisuje je do Appendix A.
- [x] 6. [frontend] Ludzie: przeróbka istniejących `Avatar` i `AvatarGroup` (= `AvatarStack` z handoffu, API bez
  zmian) oraz nowy `FriendCodeBox` (z `features/profile/FriendCode.tsx`, stary plik usunięty, jeden import w
  `ProfileScreen`).
- [x] 7. [frontend] AI i oś czasu: nowe `AIBadge`, `AISuggestionCard`, `TimelineRow` (confirmed / next / ai / transit),
  przerobiony `LayoverLabel`, test kontraktu AI. `PlanResult` nie jest ruszany, `TimelineRow` wpina krok 17.
- [x] 8. [frontend] Nawigacja: `PillNav` w wyglądzie `BottomTabPillBar` (64 wys., 16 odstępu, `surfaceElevated`,
  border 1, elevation 2), `features/nav/{usePillClearance,tabs}.ts` (O1), `(tabs)/_layout.tsx`, nagłówki Stack w
  `src/app/_layout.tsx` (O5).
- [x] 4.N. [frontend] i18n fali 4: klucze D30 w `pl` i `en` + test obecności kluczy.
- [x] 4.T. [frontend] Tokeny fali 4 (O9) w `src/theme/tokens.ts` + testy; orchestrator dopisuje Appendix A.
- [x] 9a. [frontend] 1A, powłoka:
  - `CurrentTrip` z kartami metryk, Lotami (numery, czasy), Podróżnymi (awatary, zainteresowania, pasek wspólnych)
    i Budżetem (dziennie, suma);
  - `HomeSkeleton`, `HeroMenuButton`, `TripMenuButton`;
  - `TripHero` 16:7 z `headerScrim`, `TripHeroSkeleton`, `TripsEmptyIllustration`;
  - `(tabs)/index.tsx`.
- [x] 9b. [frontend] 1A, dodatki: `PhotoStrip` / `PhotoTile` (dropzone z przerywaną ramką), `TripSpendChart`.
- [x] 10. [frontend] 1B Szuflada: `TripsDrawer` (liczba osób, przycisk zamknięcia), `(drawer)/_layout.tsx`.
- [x] 11. [frontend] 1C Menu podróży: `TripMenuSheet` (nagłówek z okładką, podpisy wierszy), `BudgetSheet`,
  `TripDetailsSheet`, `DeleteTripSheet`.
- [x] 12. [frontend] 2A Kreator, Loty, razem ze wspólną powłoką: `WizardScreen`, `SegmentCard`, `steps.ts` (D10),
  `trips/new/{_layout,index}.tsx`, podział `look.test` (O6). Import biletu działa już naprawdę (w makiecie
  „Coming soon”): przycisk wg makiety, ale aktywny; podpięcie `TicketImportSheet` / `BoardingPassScanner` /
  `ConfirmDialog` w `index.tsx` zostaje bez zmian.
- [x] 13. [frontend] Kreator, Znajomi (D3): `friends.tsx`, `FriendCard`.
- [x] 14. [frontend] 2B Kreator, Budżet (rozpisanie „100 PLN × 2 × 27 dni”).
- [x] 15. [frontend] 2C Kreator, Podsumowanie.
- [x] 16. [frontend] 3A Wydatki, pusty i lista: `src/features/expenses/**`, `(tabs)/expenses.tsx`.
- [x] 17. [frontend] 4A Plan AI: `PlanScreen` (nagłówek „Plan”), `PlanResult` (istniejąca oś czasu z `main`
  przechodzi na `TimelineRow` z kroku 7; dni jako zakładki, wiersze AI jako propozycje AI), `TripPlanSide`,
  `EmptyScreen`.
- [x] 17b. [backend] Usunięcie martwego `src/lib/avatar-color.ts` (+ test) po kroku 17.
- [x] 18. [frontend] 4B Odkrywaj: `src/features/discover/**`, `src/app/discover.tsx`.
- [x] 19. [frontend] 5A Profil: `ProfileScreen` (sekcja zainteresowań), `TravelStatsCard`, `PastTrips` (daty, liczba
  dni), `ProBadge` w zieleni marki (D8).
- [x] 20. [frontend] 5B Edycja profilu (tylko istniejące pola: nick i zainteresowania).
- [x] 21. [frontend] 5C Ustawienia: baner Go PRO w zieleni marki (D8), motyw i język jako przełączniki w wierszu (z
  opcją „Systemowy”), opis przy usuwaniu konta, `DeleteAccountDialog`.
- [x] 23a. [frontend] Bez makiety, logowanie: `WelcomeScreen`, `SignInSheet`, `EmailScreen`, `CodeScreen`,
  `AuthFormScreen`, przyciski partnerów, `(auth)/*`, `auth/callback.tsx`.
- [x] 23b. [frontend] Bez makiety, onboarding: `ProfileSetupScreen`, `AvatarPicker`, `onboarding.tsx`.
- [x] 23c. [frontend] Bez makiety, media: `PhotoViewer`, `DeletePhotoSheet`, `AvatarViewer`, `AvatarSheet`,
  `avatar.tsx`, `trips/[tripId]/photos.tsx` (import `DarkThemeScope` z legacy na alpejski, O2).
- [x] 23e. [frontend] Bez makiety, nowe w `main`: `TicketImportSheet`, `BoardingPassScanner`, `ProWelcomeScreen`
  (PRO w zieleni marki, D8), `src/app/pro-welcome.tsx`.
- [x] 23d. [frontend] Bez makiety, powłoka i plan: `AppLoading`, `FullScreenError`, `AnimatedSplash`, `LegalScreen`,
  `legal/[doc].tsx`, `PlanWizard`, `PlanGenerating`.
- [x] 23f. [frontend] Splash i ikony w Alpine (D50, D56–D58): natywny splash w `app.json`, `AnimatedSplash`, animacja
  `assets/animations/splash.json`, PNG splasha i ikon (iOS `expo.icon`, Android adaptacyjne, `icon.png`, favicon) z
  `design/logo/kit/` przekolorowane na Alpine, testy `app-config`, `splash-animation`, `AnimatedSplash`.
- [x] 24. [frontend] Sprzątanie:
  - usunięcie `src/theme/sunline/` i `src/theme/legacy/` (z testami);
  - usunięcie fontów Fraunces i DM Sans;
  - test „brak hexów” obejmuje cały `src/`;
  - usunięcie nieużywanych kluczy i18n.
  Podział (task-planner, 2026-12-01). Fala 24-1: **24.1** wspólna ramka karty AI (`AICardFrame`) w
  `AISuggestionCard`, `PlaceCard`, `SettingsScreen`; **24.2a** [backend] `initialOf` w `src/lib/initial-of.ts`;
  **24.3a/b** kontrast stałego `brand.pine` w Dark (komponenty / ekrany, precedens D42: `theme.primary`, próg 3:1);
  **24.4** token `button.borderWidth` dla `BrandButton`; **24.5** usunięcie nieużywanych kluczy i18n (ręczna lista +
  test nieobecności, bo klucze dynamiczne); **24b** razem w tej fali. Fala 24-2: **24.2b** podpięcie `initialOf` w
  `summary.tsx`, `CurrentTrip.tsx`, `PlanResult.tsx`. Fala 24-3: **24.6** usunięcie `sunline/`, `legacy/`, fontów
  Fraunces i DM Sans, ostatnie testy na Alpine, test „brak hexów” na cały `src/` (po 24b).
- [x] 24b. [backend] Mail z kodem logowania w kolorach Alpine (D11): szablon w `supabase/` i
  `code-email-template.test.ts`.
- [x] 25. [cve-auditor] Pełny audyt (opus 5.5, low). EXISTS albo UNKNOWN oznacza pytanie do Kacpra.
- [x] 26. [tester] Scenariusze ręczne (niżej) na emulatorze, w Light i Dark.
- [x] 26a. [frontend] Hero 1A: tytuł nie może wjeżdżać pod okrągłe przyciski przy przewijaniu (D41) — test najpierw — verifier — ponowny tester tylko tego scenariusza. (zaakceptowany 2026-12-02)
- [x] 27. [orchestrator] Dokumentacja (`docs/architecture/frontend.md`, `decisions.md`, `known-limitations.md`,
  „Notatki projektu”), potem verifier końcowy całej gałęzi + CodeRabbit.

## Fale
Każdą falę z krokami frontend otwiera **N.0 i18n** (D9). Po każdej fali jest stop na review Kacpra (D4).

| Fala | Kroki (równolegle) | Zależy od |
|---|---|---|
| 0 | 0 → 1 (stop: decyzja o tokenach) | — |
| 1 | 2.0 → 2 (sam w fali, ok. 150 plików importów) | 1 |
| 2 | 2.N i18n → **3, 4a, 4b, 5, 8** → 2.T tokeny (D20) | 2 |
| 3 | 3.N i18n + 3.T tokeny → **6, 7, 9b, 10, 11** | 3, 4a, 4b, 5 |
| 4 | 4.N i18n + 4.T tokeny → **9a, 12, 16, 17, 18** → 17b | 6, 7, 11 |
| 5 | 5.N i18n → **13, 14, 15, 19, 20** | 12, 6 |
| 6 | 6.N i18n → **21, 23a, 23b, 23c, 23d** | 8, 9a, 17 |
| 6b | **23e** | 3, 4b, 5, 12 |
| 7 | **24, 24b** | wszystkie powyżej |
| 8 | 25 → 26 → 27 | 24, 24b |

W każdej fali najwyżej 5 równoległych agentów frontend, każdy z własnym verifierem.

## Weryfikacja
- **Każdy krok:** red → green, pełny suite + `pnpm typecheck` + `pnpm lint` zielone, verifier PASS, commit.
- **Każda fala:** zrzuty Light/Dark z emulatora i porównanie z PNG przez explorera (Haiku). Metro i emulator zamykane
  po sobie, `--maxWorkers=2`. Potem stop i „ok” Kacpra.
- **Scenariusze testera (krok 26):**
  - start i 1A (z podróżą i bez), szuflada, menu podróży;
  - kreator w wersji 4-krokowej i 3-krokowej (sam);
  - wydatki, pusty i lista, FAB;
  - Plan AI (potwierdzone kontra propozycje AI, zakładki dni), Odkrywaj;
  - Profil → Edycja → Ustawienia;
  - logowanie i onboarding, przeglądarka zdjęć, podgląd awatara;
  - przełączenie Light ↔ Dark i PL ↔ EN;
  - offline (baner, zablokowane akcje), Dynamic Type 1.3×.

## Audyt tokenów (krok 1, explorer Haiku, 2026-11-29)
Wszystkie grupy z `alpine.css`, `tokens.json` i DESIGN.md §2–8 da się zbudować w kształcie Alpine.

**Braki (tokenu nie ma w `tokens.json` albo nigdzie); propozycja: dodać do `tokens.ts`, `tokens.json` i DESIGN.md:**
- `onError` (FFFFFF / 10231A; jest w `tokens.json`, brak wiersza w DESIGN §2.4) i `scrimInk` rgba(10,30,22,.88);
- `numericDisplay`: Inter 700 32/38 tabular (2B „100”, 3A „5,400 PLN”), brak w obu plikach;
- scrimy zdjęć `heroScrim` / `headerScrim` / `aiPhotoScrim` / `emptyPhotoScrim` (tylko DESIGN §2.7);
- ruch: czasy 100/160/220/320/420, `aiPulse` 1400, krzywe, reduced ≤ 120, press (chip/FAB .97, AI .985, karty
  .99), arkusz 220/180, kopiowanie 2200 (tylko DESIGN §7);
- `focusRing` 2/2 w kolorze `info`, ikony 16/20/24/28 z obrysem 2, pasek postępu 8/12, przerywana linia transferu
  (wzór kreski), rozmiary komponentów z prozy DESIGN §8 (FAB 56, chip 36/28, day pill 44, karta AI 4:3, nagłówek
  16:7, arkusz 24, dialog 420/20/24, snackbar 12/3000, awatary 24/40), `interest.*.border` (jest w JSON).

**Konflikty DESIGN.md kontra obecny kod.** Propozycja: wygrywa DESIGN.md. Wyjątek: tab bar zostaje pływającą
pigułką 64 z README, bo tak już działa aplikacja. Lista konfliktów:
- czasy animacji;
- promień arkusza 28→24, scrim .48→.40/.56;
- karta 20→16, pole 16→12, cel dotyku 44→48;
- breakpoint 390→360, max szerokość 720→560, odstęp sekcji 32→24;
- kolumna czasu 56→68;
- obrys ikon 1.75→2;
- elewacja Androida, dialog, snackbar, padding chipa;
- focus pól (pierścień `info`);
- miniatura szuflady 48→56;
- skeleton: pulse 1200 → shimmer 1400.

**Tokeny Sunline bez odpowiednika w Alpine:**
- **mapowane wprost:**
  - `brand.*` → `primary*`, `semantic.*` → semantic + `*Container`, `sync.*` → success/warning/error;
  - `disabled.*` / `skeleton.*` → `surfaceSecondary` / `surfaceTertiary` / `textTertiary`;
  - `hero.scrim` → `heroScrim`;
  - style tekstu: headingXL→h1 … moneyXL→`numericDisplay`, moneyLG→`numericLarge`, displayXL/LG→`display`,
    eyebrow→`label`, moneyMD/numeric→`numericLarge`, bodySM→`caption`.
- **usuwane** (zero użyć albo konkurencyjna paleta, której DESIGN zabrania): `primitives`, `accent.*`,
  `quickExpense`, `shareSummary`, martwe klucze `layout.*` i `motion.microinteraction.*`.
- **zostają jako tokeny aplikacji** w `components` / `screenMetrics`: `partnerBrand` (oficjalne kolory Google i
  Discord), `drawer`, `coverPicker`, `emptyState`, `offlineBanner`, `timeline` (pasy grupy), `progress`, `skeleton`
  (geometria), `welcomeRevealed`, `planGenerated`, `splash`, `photoStripHeight`.
- **rozstrzygnięte w D14 i D15:**
  - `budget.{under,near,over}`;
  - `expenseCategory.*` (5 kolorów);
  - `avatarFallback`: paleta osób z plan-timeline, podczas gdy DESIGN §8.7 i makieta 1A mają neutralne awatary z
    inicjałami.

**Fonty:** Manrope 600/700/800 i Inter 400/500/600/700 nie są ani zainstalowane, ani ładowane. Dziś ładujemy DM Sans
i Fraunces.

## Zmiany po nowym `main` (gałąź z `bc5a55b`, explorer Haiku, 2026-11-29)
Plan był pisany na `715f997`. Od tego czasu do `main` weszły plan-timeline, import biletów i ekran powitalny PRO.
- **Krok 6:** `Avatar` i `AvatarGroup` już istnieją, więc to przeróbka, nie tworzenie.
- **Kroki 7 i 17:** `PlanResult` jest już osią czasu z awatarami. `TimelineRow` tworzy krok 7, a wpina krok 17.
  Część B4 jest częściowo zrobiona; zostają godziny, dojazdy, „Add to itinerary” i stan potwierdzony.
- **Krok 12:** import biletu to prawdziwa funkcja: arkusz, skaner kart pokładowych, zgoda przez `Checkbox`.
- **Krok 4b:** dochodzi nowy `Checkbox`.
- **Kroki 3 i 5:** zachować API używane przez import biletu (`TextButton` z `icon`, `BottomSheet` z
  `dismissible`/`onDismissed`, `OfflineBanner` z `text`).
- **Nowy krok 23e:** `TicketImportSheet`, `BoardingPassScanner`, `ProWelcomeScreen` (bez makiety).
- **Krok 8:** zachować wpis `pro-welcome` w `src/app/_layout.tsx`.
- **Krok 17, pytanie na falę 4:** makieta 4A pokazuje chipy zainteresowań „Food · 2 of 2”, a `main` pokazuje awatary
  osób. Rozstrzygniemy przy inwentaryzacji tego kroku.

## Dziennik postępu
- 2026-11-29: szkic planu. Explorer (Haiku) zmapował ekrany na kod i wypisał braki danych (→ Część B). Task-planner
  ułożył fale. Odpowiedzi Kacpra to D1–D11. Plan zaakceptowany.
- Krok 0: commity `e015e37`, `bd66f29` · gałąź z `origin/main` `bc5a55b` · verifier FAIL (brak D1, D4, D7, D9,
  D11, O1–O6 w notatkach, martwe §12.1) → poprawka → verifier PASS · skill: brak · niezacommitowane zmiany Kacpra
  w regułach agentów przeniesione na gałąź bez commitu.
- Krok 1: audyt tokenów i przegląd nowego `main` (sekcje wyżej) · stop na decyzję Kacpra · plan uzupełniony o 23e,
  `Checkbox`, przeróbkę `Avatar`/`AvatarGroup`, oś czasu w `PlanResult` i import biletu · decyzje Kacpra D12–D15 ·
  czeka na akceptację zmian planu i start fali 1.
- Fala 1 zaakceptowana („Kontynuuj”, 2026-11-29).
- Krok 2.0: cve-auditor CLEAN dla `@expo-google-fonts/manrope@0.4.3` i `@expo-google-fonts/inter@0.4.2` (OSV, brak zależności).
- Krok 2: Sunline przeniesiony do `src/theme/sunline/` (`git mv`, ok. 185 plików z przepisanym importem); nowy Alpine
  `tokens.ts` / `theme.ts` / `useTheme.ts` z `DarkThemeScope`; fonty Manrope + Inter ładowane obok DM Sans / Fraunces ·
  testy: `tokens`, `contrast`, `useTheme`, `fonts`, `no-hex` w `src/theme/__tests__/` · red ✓ (fonts od razu; pozostałe
  potwierdzone mutacją: zmiana koloru, kontrastu, preferencji, wstawiony hex → red → revert → green) · suite 250/5146 ✓,
  lint ✓ · typecheck: 2 stare błędy `/pro-welcome` z nieaktualnego `.expo/types/router.d.ts` (gitignored) → typy
  odświeżone krótkim startem Metro, typecheck ✓, bez zmian w kodzie · skill: test-driven-development,
  source-driven-development · odstępstwa: (a) `elevation.{light,dark}.level0–4` zamiast płaskiego `elevation.level*`,
  bo ciemny motyw to ramka bez cienia (DESIGN §5); (b) linia transferu bez liczbowego wzoru kreski (brak w źródłach);
  (c) usunięte rozmiary awatarów 32/48/64/96 z Sunline — kroki 6/19 zapytają o rozmiary profilu (O4); (d) dodatki
  do tokenów opisane jako Appendix A w DESIGN.md i design-context; `tokens.json` zostaje bez zmian jako eksport z
  systemu designu (zamiast edytować jego format ręcznie).
  Verifier FAIL: odstępstwa (a) i (d) bez zgody Kacpra → Kacper zatwierdził je jako D16 i D17 → verifier PASS
  (suite 250/5146 ✓, typecheck ✓, lint ✓). Koniec fali 1, stop na review (D4).

- Fala 2 zaakceptowana („Ruszaj falę 2”). Inwentaryzacja (explorer Haiku) → D18, D19, O7.
- Krok 2.N i18n: `ai.thinking`, `airportField.placeholder`, `airportField.noResultsHint` (D19) · red ✓ → green ✓ ·
  verifier PASS · `0f37878`.
- Kroki 3, 4a, 4b, 5, 8 równolegle (5 agentów frontend). Przerwa na limit użycia, wznowienie bez utraty pracy.
  Wszyscy agenci pisali testy po kodzie → red potwierdzony mutacjami (3: 13/13, 4a: 7/7 + dopisany test web,
  4b: 10/10, 5: 6/6, 8: 5/5 + dopisany test kolorów nagłówka).
  · Krok 8: verifier PASS · `f74de15`, `c72f55b` (zapytania o rolę `tab` w `drawer-swipe`).
  · Krok 4a: verifier FAIL (odstęp pod polem 4 zamiast 6, test dopasowany do błędu; kod waluty `h4`) → poprawka →
    PASS · `0a5a2b9`; minimalna zmiana w `ExpenseSheet` (wywołanie `inputBoxStyle`).
  · Krok 3: verifier FAIL (etykieta Secondary w `primary` zamiast `textPrimary`) → poprawka → PASS · `2f8a775`;
    nowe `AIButton`, `ButtonSpinner`.
  · Krok 4b: verifier FAIL (pasek postępu: przebyte odcinki ciągłe `pine`) → poprawka → PASS · `1a3e374`.
  · Krok 5: verifier FAIL (usunięta asercja w `profile.test`, arkusz bez przenikania przy reduced motion) → poprawki
    → PASS · `d2c4559`; jedyny czerwony test (arkusz na ekranie powitalnym) przeniesiony do 2.T.
  · Decyzje Kacpra w trakcie: D20, D21, D22, D23.
- Krok 2.T: tokeny D20–D22, `PrimaryButton size="dialog"` (D23), most `useTheme` do ciemnego zakresu Sunline (do
  usunięcia w kroku 24), dodatek A.6 w DESIGN.md / design-context · red ✓ (13 testów) → green · verifier FAIL
  (krzywa wciśnięcia bez decyzji) → DESIGN §7.1 podaje ease-out, test dopisany → PASS · suite 253/5268 ✓,
  typecheck ✓, lint ✓.
- Audyt CVE (pełny, przed zrzutami): CLEAN dla aplikacji i Edge Functions; zgłoszenia tylko w narzędziach
  deweloperskich (`node-forge`, `minimatch`, `glob` przez Expo CLI / jest) — do podbicia razem z łatką Expo.
- Zrzuty fali 2: tester nie odesłał raportu (zawieszony na procesie Metro w tle). 2026-11-30 Kacper w nowej sesji:
  „kontynuować robienie motywu” → fala 3 rusza bez zrzutów fali 2. Od teraz `frontend` i `backend` działają na
  Opus 5.5, effort low (definicje agentów + `docs/agents/subagents.md`), a cała praca zostaje w jednej sesji.

- Fala 3 (2026-11-30): inwentaryzacja (explorer Haiku, dwa przebiegi) → D24–D27, O8.
  · Krok 3.T: tokeny O8 + `avatar.lg`/`xl`, Appendix A.7 w DESIGN.md i design-context · red ✓ → green · verifier
    PASS (wartości sprawdzone z alpine.css / *.dc.html) · `9af368f`.
  · Krok 3.N: klucze D27 + liczba mnoga `drawer.people` (EN ma też `_few`/`_many` dla testu parytetu) · red ✓ (10
    testów) → green · suite 5279 ✓, typecheck ✓, lint ✓ · verifier PASS.
  · Krok 6: verifier FAIL (`FriendCodeBox`: linia stanu obok przycisku, przycisk bez tła `surface`, odstępy, brak
    `lineHeight` 26) → poprawka (+ `typography.component.friendCode.lineHeight` 26 z makiety) → PASS · `541217b`.
    Odstęp 2 między etykietą a kodem jako literał z komentarzem (skala `spacing` zaczyna się od 4).
  · Krok 10: verifier FAIL (wiersze wg `.row` zamiast `Drawer.dc.html` — błąd w O8, O8 poprawione) → poprawka + tokeny
    `drawer.textGap` 2 / `checkInset` 6 (Drawer.dc.html, Appendix A.7) → PASS · `752c734`.
  · Krok 9b: verifier FAIL (podpis dropzone `caption`, brak strzałki, scrim arkusza na zdjęciach, tło wyłączonego
    kółka) + D28 → poprawka (scrim `imageScrims.aiPhoto`, wciśnięcie 4% `textPrimary`, wydane 0 = `success`) →
    PASS · nowy opcjonalny prop `AddPhotoTile wide`; `PhotoSkeleton` = `SkeletonBlock`.
  · Krok 11: odstępstwa od 1C (osobny tytuł, brak strzałek) → `BottomSheet` dostaje opcjonalne `leading` / `subtitle`
    → verifier FAIL (brak kreski pod nagłówkiem, wiersze 56/12 zamiast 64/14, okładka 56 zamiast 48 — błąd w moim
    briefie) → token `components.tripMenu` → FAIL (kreska 32 pod nagłówkiem przez `gap` arkusza) → PASS.
    `home.test`: asercje arkusza budżetu na Alpine, nagłówek menu = nazwa podróży.
  · Krok 7: zawieszony przebieg Jest (przyczyna: `home.test` zostawia otwarty uchwyt, R8, nie nowe komponenty) →
    poprawki: pierścień „next” na zewnątrz kropki 12 (18 razem), iskierka z gradientem jak w Components.dc.html →
    verifier PASS (każdy plik osobno). Uwaga na później: strona „ludzka” testu `ai-contract` sprawdza tylko testID.
  · Koniec fali 3: suite 257/5327 ✓, typecheck ✓, lint ✓ · cve-auditor CLEAN (tylko narzędzia Expo CLI) · tester
    (emulator, Kacper zalogował się sam): zrzuty Light/Dark bez błędów; braki w 1A (karty metryk, linie budżetu,
    zainteresowania) to krok 9a w fali 4 · stop na review Kacpra (D4).
- Fala 3 zaakceptowana, start fali 4 („Ok, rusz falę 4”, 2026-11-30).
- Fala 4 (2026-11-30): inwentaryzacja (explorer Haiku) → D29, D30, O9.
  · Krok 4.T: tokeny O9, Appendix A.8 · red ✓ → green · verifier PASS · `0925cda`.
  · Krok 4.N: klucze D30 + zmiana 3 tekstów (`trips.empty.*`, `newTrip.flights.heading`) z aktualizacją asercji w
    7 testach ekranów (tylko teksty) · red ✓ (27) → green · suite 5355 ✓, typecheck ✓, lint ✓ · verifier PASS · `fa25299`.
  · Krok 12 (2026-12-01, swarm): 2A Kreator Loty + podział `look.test` (O6) · 13/13 suite'ów (423 testy), lint ✓,
    typecheck ✓ · verifier PASS · `2d00a8c`.
  · Krok 16 (2026-12-01, swarm): 3A Wydatki (`BudgetHero`, `ExpenseTimeline`, `ExpensesScreen`, `category-meta`) ·
    6/6 suite'ów (91 testów), lint ✓, typecheck ✓ · verifier PASS · `eed7948`.
  · Krok 17 (2026-12-01, swarm): 4A Plan AI (`PlanScreen`, `PlanResult`, `PlanDayPicker`, `TripPlanSide`, `EmptyScreen`,
    opcjonalne `TimelineRow.title` / `AISuggestionCard.onOpenMaps`) · verifier FAIL (`PlanSide.test` stary tekst,
    usunięty test zawijania linku Map Google i brak `flexShrink: 1`, `ExternalLink` zamiast `MapPin`, `minHeight` +
    `tabular-nums` w `PlanDayPicker`, `scrollBottomExtra`) → poprawki (red ✓ → green) → verifier PASS · `b764ef5`.
  · Krok 18 (2026-12-01, swarm): 4B Odkrywaj (`DiscoverScreen`, `PlaceCard`) · verifier FAIL (`PrimaryButton` zamiast
    `AIButton`, brak ikony `Info` 14 px i `tabular-nums`, import Sunline w teście, styl oceny i `tabular-nums` na
    liczniku zdjęć, brak testu `DarkThemeScope` i asercji scrimu) → poprawki (red ✓ → green) → verifier PASS · `2aeae74`.
  · Krok 9a (2026-12-01, swarm): 1A powłoka (`CurrentTrip`, `TripHero` 390:268 z `headerScrim`, nachodzący arkusz,
    3 karty metryk, trasy lotów, pasek wspólnych zainteresowań D29, budżet + `TripSpendChart`, `HomeSkeleton`,
    `HeroMenuButton`, `TripMenuButton`, `TripsEmptyIllustration`, `(tabs)/index.tsx`) · red ✓ → green · 9/9 suite'ów
    (315 testów) + `home.test.tsx` (132 testy, R8) · verifier PASS · `cf73ada`.
  · Krok 17b (2026-12-01, swarm): usunięcie martwego `src/lib/avatar-color.ts` + testu (0 wywołań w `src/`) ·
    verifier PASS · `879dd40`.
  · Koniec fali 4 (2026-12-01): pełny suite 261/5424 ✓, typecheck ✓, lint ✓ · tester (Gemini 4 Hydrogen, emulator
    Android 17, Light i Dark): PASS 5/5 (1A, 2A, 3A, 4A, 4B) + 1 uwaga minor (biały status bar w Light/System oraz po
    przewinięciu 1A poniżej hero) · review Kacpra: D31 (ukrycie nagłówka/przełącznika w `PlanWizard`/`PlanGenerating` +
    wyrównanie `PlanWizard` do lewej i migracja na Alpine) i D32 (poprawka status bara).
  · Poprawka D31 (`3443702`) i D32 (`a70ba44`): oba verifier PASS · pełny suite 261/5439 ✓, typecheck ✓, lint ✓ ·
    inwentaryzacja fali 5 gotowa (`wave5-explorer`), czeka na 3 decyzje Kacpra przed startem fali 5.
- Fala 5 (2026-12-01): decyzje D33–D36. Agenci poprzedniej sesji przerwani limitem; stan w drzewie roboczym (bez
  commitów): 5.N i 5.T zielone; 13 i 20 testy zielone, bez verifiera; 14 i 15 testy red (14 testów), bez kodu; 19 nie
  ruszony. Kontynuacja w nowej sesji: verifier 5.N+5.T, agenci frontend 13, 14, 15, 19, 20.
  · Krok 5.N: klucze D36 · i18n 638 testów ✓, typecheck ✓ · verifier PASS · `df17ad3`.
  · Krok 5.T: `components.pastTripCard` + Appendix A.9 · verifier PASS · `bc2af3f`.
  · Krok 20: 5B Edycja profilu (`EditProfileScreen`, 15 testów) · typecheck ✓, lint ✓ · verifier PASS · `a749c9c`.
    Uwagi: nagłówek zainteresowań h4 (makieta ~h3), brak „@” i znaczka poprawności w `TextField` (pytanie do Kacpra).
  · Krok 13: Kreator, Znajomi (`friends.tsx`, `FriendCard`) · 41 testów ✓, typecheck ✓, lint ✓ · verifier PASS.
    Pytanie do Kacpra: `FriendCard` w obramowanej `Card` z h4 vs loty bez karty (bodyMedium).
  · Krok 15: 2C Podsumowanie (`summary.tsx`, trasa D36, ikony sekcji, awatary, `numericLarge`) · red ✓ (7) → green ·
    verifier FAIL (usunięta asercja `marginTop` przy „Lot tam”) → poprawka → verifier PASS. `initialOf` ×3 → krok 24.
  · Krok 14: verifier FAIL (lokalny `CurrencyChip` wbrew D35, brak testu rozpisania, podwójna suma) → decyzje D37,
    D38; testy rozpisania dodane (6) → `Chip` z `role="radio"`, bez wiersza „Razem dla” · 91 testów ✓, typecheck ✓,
    lint ✓ · verifier PASS. Uwaga do review: ikona portfela i „N podróżnych” w osobnym wierszu nad sumą (makieta:
    ikona obok sumy, bez etykiety).
  · Krok 19: 5A Profil (`ProfileScreen` z sekcją zainteresowań, `InterestTags`, `TravelStatsCard` z km wokół Ziemi,
    `PastTrips` 156×196 z „Zobacz wszystkie” → szuflada, `ProBadge` zielony, eksport `GROUP_CATEGORY`) · dwie rundy
    dokończenia migracji na Alpine · 768 testów ✓, typecheck ✓, lint ✓ · verifier PASS · `9bda202`. Uwagi: zdjęcie
    96→64 dp; brak @handle, chipa roli i ikony edycji (brak danych); pusta lista zainteresowań pokazuje sam nagłówek.
    Stary motyw zostaje w `SettingsScreen`, `DeleteAccountDialog`, `AvatarSheet`, `AvatarViewer`, `ProWelcomeScreen`
    (kroki 21, 23c, 23e).
  · Koniec fali 5 (2026-12-01): pełny suite 261/5490 ✓, typecheck ✓, lint ✓ · czeka na review Kacpra (D4) i decyzję
    o przebiegu cve-auditor + tester. Otwarte pytania: „@” i znaczek w `TextField` (5B), karta `FriendCard` vs loty bez
    karty (13), układ ikony portfela i „N podróżnych” (2B), forma „2 podróżnych”.
  · cve-auditor (opus, low, 2026-12-01): 25 ostrzeżeń, wszystkie w narzędziach deweloperskich (cross-spawn 7.0.6,
    node-forge 1.4.0, glob, minimatch) → NOT AFFECTED; Edge Functions czyste. Overrides pnpm → decyzja Kacpra.
  · tester (emulator Android 17, Light i Dark, EN i PL): 2C PASS, 5B PASS; 13 FAIL (komunikat „kod ma 6 znaków”
    zostaje do blur i pokazuje się dla pustego opcjonalnego kodu; spinnera sprawdzania nie zaobserwowano), 2B FAIL
    (w trybie Razem dodatkowy wiersz „300 THB na osobę na podróż”), 5A niepełny (konto bez PRO i bez minionych
    podróży). Poza falą: w 1A okrągły przycisk menu zasłania początek tytułu hero. Drobne: błędy „Podaj imię/kwotę”
    widoczne od wejścia na krok; kod znajomego wklejany ze schowka. Pytanie o zakres dat podróży (przylot → wylot vs
    wylot → powrót). Skutek uboczny: tester przypadkiem utworzył podróż „Warsaw → Bangkok” na koncie testowym.
  · Poprawka D40: logika `friendCodeStatus` poprawna (test regresji); przyczyna przypuszczalnie w klawiaturze Androida
    (komponowanie słowa do blur) → `keyboardType="visible-password"` · verifier PASS · `7d1033e`. Wymaga
    potwierdzenia na emulatorze.
  · Poprawka D39: jedna suma w karcie (bez wiersza na osobę w trybie Razem i bez powtórzenia `soloTotal` u solo, zgodnie
    z D38) · verifier PASS · `f6caad0`. `newTrip.budget.tripTotal` nieużywany → krok 24.
  · Poprawka D41: pierwsza wersja (`overflow: hidden`) obcinała tytuł od góry przy ~1,4× → zatrzymana; druga: liczba
    linii tytułu (1–2) liczona z wysokości hero, insetów, rzędu przycisków i `fontScale`, daty w 1 linii · testy przy
    1 / 1,3 / 2 · verifier PASS. Znany skrajny przypadek: 320–360 dp, 2×, duży inset → tytuł może dotknąć przycisków
    (decyzja projektowa: wyższe hero albo chowanie dat).
  · Pełny suite po poprawkach: 261/5495 ✓, typecheck ✓, lint ✓ · cve-auditor bez zmian (25 dev-only).
  · Retest D39–D41 (tester, Dark): D39 PASS (solo, Razem, Osobno), D40 PASS (komunikat znika przy 6. znaku bez blur,
    pusty kod bez błędu, wielkie litery; spinnera nie widać — lookup za szybki), D41 PASS (też przy czcionce 1,5).
    Light niedokończony: emulator zniknął w trakcie. Na emulatorze zostały font_scale 1,5 i motyw Light (do
    przywrócenia). Pytania: liczba dni w rozpisaniu („× 2 dni”) vs nagłówek („3 dni”); etykieta „Dzienna kwota na
    osobę” w trybie Razem.
  · Poprawka D42: samolot na trasie używał stałego `brand.pine` (kontrast 2,53:1 na ciemnej karcie) → `theme.primary`
    (8,13:1); rozmiar xs i obrót 45° zgodne z makietą · test kontrastu Light/Dark · verifier PASS. Ten sam stały
    `brand.pine` w `TimelineRow`, `StepIndicator`, `Chip` (ramka), `Field`/`AirportField` (fokus, kursor),
    `DateTimeField`, `BudgetHero`, `PlanDayPicker`, `PlanWizard` → przegląd kontrastu w Dark w kroku 24.
- Fala 6 (2026-12-01, „Tak, Fala 6”): inwentaryzacja (explorer Haiku): brak wspólnych plików między 21, 23a–d, brak
  nowych tokenów (`partnerBrand` już w Alpine, `DarkThemeScope` w `useTheme`), `PlanWizard` już Alpine (D31).
  Uchwyt `@handle` w 5C pomijamy (brak pola w schemacie, jak w 19/20). Decyzje D43–D47. Start: 6.N + 23a, 23b, 23c, 23d
  (limit 5 agentów); 21 po 6.N.
  · Krok 6.N: klucze D47 (`settings.offlineMaps.*`, bo `settings.offline` to tekst banera) · verifier PASS · `3d9e11b`.
  · Krok 23b: `AvatarPicker` na Alpine (ikona 32→28, największa w Alpine), testy `ProfileSetupScreen` 1:1 ·
    verifier PASS · `652fb2e`.
  · Krok 23c: media na Alpine, `DarkThemeScope` z `useTheme` (O2), nowy test `PhotoViewer` · verifier PASS ·
    `2e70d5f`. Poprawka D53 (błędy 14, podpowiedzi 12, także plakietka awatara z `size`) · verifier FAIL → PASS ·
    `13c44fb`.
  · Krok 21: 5C Ustawienia (D43 gradient PRO, D44 przełączniki z „Systemowy”, D45 nieaktywny wiersz offline, D46
    secondary „Wyloguj”, nagłówki sekcji, `DeleteAccountDialog`) · 144 testy ✓ · verifier PASS · `5acb22b`. Poprawka
    D52 (nazwy natywne języków) · verifier PASS · `3fc916b`. Uwaga: trzecia kopia ramki karty AI → krok 24.
  · Krok 23d: `AppLoading`, `FullScreenError`, `LegalScreen`, `PlanGenerating` na Alpine; `AnimatedSplash` zostaje
    (D50 → krok 23f) · verifier FAIL (brak testu czasu animacji `PlanGenerating`) → test → PASS · `d1e21a1`.
  · Krok 23a: logowanie na Alpine, Welcome ze scrimem `imageScrims.hero` (D51) · verifier PASS · `86d1167`. Uwaga:
    `BrandButton` pożycza `input.borderWidth` (shortcut) → krok 24.
  · Poprawki 1A ze zgłoszeń Kacpra: D48 samolot (przyczyna: react-native-svg kopiuje transform ze `style` na
    wewnętrzne `<G>`, które obraca się wokół lewego górnego rogu viewBox → obrót przeniesiony na `View`), D49 wiersz
    organizatora „<nick> · Ty” w „Podróżnych” · verifier PASS · `855e187`. D54 nagłówek „Odkryj” w zakładce Plan
    (wbrew makiecie 4B, na prośbę Kacpra) · verifier PASS · `6f164a1`.
  · Osobna sesja `flight-layovers` (gałąź `claude/flight-layover-details-*` na bazie tej gałęzi): szczegóły lotu z
    każdą przesiadką po kliknięciu — plan w `prompts/flight-layover-details/plan.md`.
  · Koniec fali 6 (2026-12-01): pełny suite wykrył 2 testy w `layout.test.tsx` (tło `app-loading` nadal Sunline) →
    poprawka 1:1 · verifier PASS. Typecheck ✓, lint ✓. Czeka na review Kacpra; zostały 23e, 23f (splash), 24, 24b,
    25–27.
  · Poprawka D55 (zgłoszenie Kacpra): gradient `theme.background` → przezroczysty pod przełącznikiem Plan/Odkryj w obu
    trybach; w trybie Plan `PlanResult` sięga pod gradient ujemnym marginesem (`-spacing[4]`), stany bez przewijania
    zostają na miejscu · verifier PASS. Do sprawdzenia na urządzeniu (tester): lista planu z błędem regeneracji nad
    nią i długa lista przewinięta pod przełącznik w obu trybach.
  · Scalenie `claude/flight-layover-details-6eca04` („Tak, scal”, 2026-12-01): arkusz `FlightLegsSheet` z odcinkami,
    otwierany z wiersza lotu z przesiadką · scalenie bez konfliktów · pełny suite 266/5574 ✓, typecheck ✓, lint ✓.
    Uwaga Kacpra po scaleniu: brak wskazówki, że kartę da się kliknąć; ma być klikalna cała karta „Loty” i pokazywać
    wylot i powrót razem → poprawka w sesji `flight-layovers`.
  · Scalenie iteracji 2 (`5271b6e`, `ba141c4`, `5da4097`; „Tak, scal”): cała karta „Loty” klikalna z chevronem,
    zawsze, arkusz z wylotem i powrotem · verifier + CodeRabbit (0 uwag) w sesji · po scaleniu pełny suite 266/5575 ✓,
    typecheck ✓, lint ✓. Nietestowane na urządzeniu.
  · cve-auditor (2026-12-01, przed testerem): bez zmian (25 dev-only), zależności nie zmienione.
  · tester (emulator Android 17, Expo Go, Light i Dark): 1A PASS (samolot, „<nick> · Ty”, karta Loty z chevronem →
    arkusz z wylotem i powrotem, tytuł hero), Plan/Odkryj: nagłówek PASS, zanikanie PASS w Odkryj (krótkie, ok.
    20–30 px), lista planu nietestowalna (brak planu); Ustawienia 5C PASS poza banerem PRO: tap → toast „Error
    presenting paywall: document is not available… requires a browser environment” (RevenueCat w Expo Go działa w
    trybie przeglądarkowym — przypuszczalnie ograniczenie Expo Go, do sprawdzenia w dev buildzie); media: podgląd
    awatara i podpowiedzi offline PASS, przeglądarka zdjęć nietestowalna (brak zdjęć); prawne PASS; zaległe Light D39
    i D40 PASS. Logowanie i onboarding pominięte (wymagają wylogowania). Uwagi drobne: biały zegar status bara na
    jasnym zdjęciu 1A; po przewinięciu tytuł hero pod okrągłymi przyciskami; Discover sam startuje wyszukiwanie AI
    (zużywa limit?).
  · Paywall w Expo Go: przyczyna potwierdzona — `react-native-purchases-ui` w Expo Go działa w Preview API mode i
    woła webowy `@revenuecat/purchases-js`, który rzuca „document is not available”; nie błąd aplikacji ani tej gałęzi
    · wpis w `known-limitations.md` (`6d00fa4`). Test paywalla tylko w dev buildzie.
- Fala 6b (2026-12-01, „Fala 6b (23e)”): krok 23e — `ProWelcomeScreen` (pełna zieleń D8 zamiast gradientu, wejście
  `motion.easing.emphasis`), `TicketImportSheet`, `BoardingPassScanner` (zostaje motyw urządzenia, bez wymuszonego
  Dark) na Alpine · verifier PASS · `d955190` · pełny suite 266/5584 ✓, typecheck ✓, lint ✓. Pozostały stary motyw w
  `src/`: `AnimatedSplash` + testy splash/`app-config` (23f), `usePreferences.test`, `flights.test`, `layout.test`
  (krok 24), `code-email-template.test` (24b).
- Krok 23f (2026-12-01, „Krok 23f (splash)”): inwentaryzacja (explorer Haiku) → D56–D58. Natywny splash `#F8FAF7` /
  `#101813`, Lottie: „t” i napis `#18231D`, słońce `#174B38`, Dark przez `colorFilters` (`textPrimary`/`primary`);
  `AnimatedSplash` na Alpine (wygaszanie `duration.standard` 220 ms / `reducedMaxDuration` 120 ms, `easing.easeInOut`,
  bo Alpine nie ma `reduced`/`exit`); ikony iOS/Android/favicon i PNG splasha z nowego `design/logo/kit/alpine/`
  (render przez `render_png.py`, headless Chrome, bez nowych zależności); szablon Expo usunięty · red ✓ (14) → green ·
  verifier PASS · `d9c26d9` · pełny suite 266/5589 ✓, typecheck ✓, lint ✓. Widoczne dopiero w nowym dev buildzie;
  ikona iOS niesprawdzona w Icon Composer. Docs splasha (`startup-and-splash.md`, `overview.md`) → krok 27.
- Fala 7 (2026-12-01, kroki 24 i 24b):
  · 24.1 (`e76865f`, `AICardFrame`), 24.2a (`93f5e71`, `initialOf`), 24.2b (`41b2103`, podpięcie `initialOf`),
    24.3a/b (`3b4d0f3`, `fea8ce3`, kontrast Dark `brand.pine` → `theme.primary` ≥ 3:1, `accentContrast.test.tsx`),
    24.4 (`f79c14e`, `button.borderWidth` dla `BrandButton` — do Appendix A w kroku 27), 24.5 (`c9e4d94`, usunięcie
    nieużywanych kluczy i18n + test nieobecności), 24b (`f324b01`, mail z kodem logowania w kolorach Alpine D11) ·
    wszystkie verifier PASS.
  · 24.6 (`04167bc`, swarm): usunięte `src/theme/sunline/` i `src/theme/legacy/` (11 plików), usunięte
    `@expo-google-fonts/fraunces` i `@expo-google-fonts/dm-sans` z `package.json`, `pnpm-lock.yaml` i `_layout.tsx`,
    usunięty mostek `DarkThemeScope` z `useTheme.ts`, `no-hex.test.ts` na cały `src/` (poza `src/theme/tokens.ts`),
    cofnięty nieaktualny diff w `budget.test.tsx` · verifier PASS · pełny suite 265/5495 ✓, typecheck ✓, lint
    (`--no-cache`) ✓.
- Fala 8 (2026-12-01):
  · Krok 25 (`cve-auditor`, pełny audyt po usunięciu starych fontów): CLEAN (0 EXISTS, 0 UNKNOWN, 30 NOT AFFECTED —
    wyłącznie narzędzia dev/CLI: `cross-spawn`, `node-forge`, `ws`, `minimatch`, `glob`, `terser`; Edge Functions 0).
    Start kroku 26 (`tester` Light/Dark).
- 2026-12-02: ponowny pełny audyt CVE przed testerem: CLEAN (0 EXISTS, 0 UNKNOWN, 30 NOT AFFECTED, te same
  narzędzia dev/CLI; lockfile bez nowych pakietów). Start kroku 26 (`tester`, emulator Medium Phone API 37).
  · Krok 26 (`tester`, Expo Go): **FAIL**, 1 major + 5 minor. PASS: szuflada, menu podróży, kreator 4- i 3-krokowy,
    wydatki (pusty), Odkryj, Profil/Edycja/Ustawienia, Light↔Dark, PL↔EN, offline, Dynamic Type 1.3×.
    NOT RUN (brak danych/konta testowego): home bez podróży, lista wydatków + FAB, Plan AI z dniami, logowanie i
    onboarding, przeglądarka zdjęć.
    - [major] Home 1A po przewinięciu ~250 dp: tytuł hero wjeżdża pod okrągły przycisk menu („rsaw → Jakarta”) —
      łamie D41.
    - [minor] Plan nie odświeża się sam po powrocie sieci (wymaga „Spróbuj ponownie”).
    - [minor] „Ułóż plan z AI” to pełny zielony przycisk, a „Szukaj miejsc” ma ramkę AI (§2.6).
    - [minor] Dynamic Type 1.3×: etykiety segmentów w Ustawieniach wypełniają segment od krawędzi do krawędzi.
    - [minor] Podgląd awatara: obraz przycięty z prawej (cover vs contain).
    - [minor] Strona prawna: tytuł w nagłówku obcięty („…Trave…”).
    - Krok 26a zaakceptowany przez Kacpra (2026-12-02).
  · Krok 26a: test „TripHero scroll fade (D41)” (red: opacity `undefined` zamiast 1) · tytuł i daty w hero znikają
    przewijaniem (opacity 1→0, `Animated.event` z native driverem, `fadeEnd` = góra bloku tytułu − dół okrągłych
    przycisków), wg §7.2 „scenic header collapse”; `handleScroll` (pasek statusu) jako `listener` · green ✓ ·
    typecheck ✓ · lint ✓ · pełny suite 265/5496 ✓ · verifier PASS · użyty skill: brak.
  · Retest D41 (cve-auditor CLEAN → tester, Expo Go): PASS — Dark/EN, Light/PL, czcionka 1,3×, szybki fling; tytuł
    znika przed przyciskami, wraca w pełni na górze, pasek statusu przełącza się jak wcześniej. Krok 26 zamknięty
    z otwartymi drobnymi punktami (→ `known-limitations.md`).
  · Krok 27 (orchestrator): `frontend.md` (fade tytułu hero, D41), `known-limitations.md` (drobne punkty z kroku 26 i
    scenariusze nieprzetestowane). Następnie verifier końcowy gałęzi + CodeRabbit.
  · Verifier końcowy (Sonnet 5.5, medium): typecheck ✓ · lint ✓ · 265/5496 ✓ · reguły CLAUDE.md ✓. CodeRabbit odmówił
    całej gałęzi (305 plików > 150) → za zgodą Kacpra 15 przebiegów po katalogach: 35 uwag, 0 krytycznych, 0
    potwierdzonych major → **PASS**. Drobne potwierdzone (do decyzji): a11y `PastTrips` (meta poza etykietą),
    `StepIndicator` (nazwy kroków ukryte przed czytnikiem), obcięty pierścień fokusu w `CoverPicker`, timing
    `onDismissed` w `BottomSheet` na Androidzie, słaby regex w `no-hex.test.ts`, drobiazgi w docs/design.

## Ryzyka i otwarte pytania
- **R1. README kontra DESIGN.md:** zakładki Trip | Expenses | Plan | Profile i pływający tab bar są już w aplikacji,
  więc zostają. Gradient PRO rozstrzyga D8, a „Save 37%” policzy B10 z cen sklepu.
- **R2. Ekrany bez makiety (23a–d):** dostają tokeny Alpine przez wspólne komponenty, bez nowego układu.
- **R3. Obecne funkcje, których makieta nie pokazuje, zostają w nowym stylu:**
  - wykres wydatków (1A), pasek zdjęć, wydatki na osobę (3A);
  - regeneracja planu i limit, kreator i generowanie planu;
  - Wspólny/Indywidualny, „Dodaj przesiadkę”, liczba towarzyszy w 2A;
  - „Styl wykresu” i Subskrypcja w Ustawieniach;
  - wszystkie stany loading / error / offline.
- **R4. PNG** leżą w `docs/design/screensImage/` (22 pliki). Porównuje z nimi explorer, verifier i tester.
- **R5. Zdjęcia w `docs/design/images/` są zastępcze.** Zostają obecne okładki aplikacji, a licencjonowane zdjęcia
  to osobne zadanie.
- **R6. Nowe zależności:** `@expo-google-fonts/manrope`, `@expo-google-fonts/inter` (krok 2, po 2.0).
- **R7. Duża gałąź:** ok. 35 commitów, a w trakcie wygląd jest mieszany. Gałąź nie wchodzi do `main` przed krokiem
  27. Największe ryzyko to krok 2 (ok. 150 plików w jednym diffie), który musi przejść w całości przed falą 2.
- **R8. `home.test.tsx` nie kończy procesu Jest** (zgłoszone w kroku 7, 2026-11-30): wszystkie 123 testy przechodzą
  w ok. 41 s, ale uruchomiony sam plik zostawia otwarty uchwyt i Jest nie wychodzi. Pełny zestaw kończy się normalnie.
  Nie wiadomo, czy to istniało przed gałęzią — do zbadania osobno.
