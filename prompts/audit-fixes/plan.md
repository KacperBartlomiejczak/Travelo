# Zadanie: limit długości wyjazdu w planie AI + Brevo w polityce prywatności
Status: w trakcie (zaakceptowany 2026-12-23, limit 30 dni)

## Zrozumienie i założenia
- Źródło: audyt repo z 2026-12-23, punkty 1 i 2. Kacper: „napraw limit długości wyjazdu i politykę prywatności”.
- **Limit:** `generate-trip-plan` nie ma limitu długości wyjazdu. Plan musi mieć każdy dzień, więc przy bardzo długim wyjeździe odpowiedź Gemini jest zawsze błędna, a próba wraca (`plan_invalid` / `gemini_failed` → `failRefunded`) po opłaconych zapytaniach Places (do 33) i Gemini. Jedno konto może to powtarzać bez końca.
- **Polityka:** kod logowania wysyła Brevo (rekordy DNS domeny: `brevo-code`, DKIM `b1.gettravelo-app.dkim.brevo.com`; Kacper potwierdził nową wysyłkę z `no-reply@gettravelo.app`). Sekcja 4 polityki nie wymienia tej firmy.
- Dwa małe kroki, jedna gałąź i jeden PR.

## Decyzje
- **D1 (P1): 30 dni** (Kacper, 2026-12-23). Powód: Gemini ma 80 s na odpowiedź, a przy 60 dniach plan ma do 200 miejsc i może się nie zmieścić (szacunek, nie pomiar); wtedy zwrot próby wracałby jako problem.
- **D2:** limit dotyczy **tylko planu AI**. Dłuższy wyjazd nadal można utworzyć i liczyć w nim budżet i wydatki.
- **D3 (Kacper, 2026-12-23):** Brevo trzyma logi maili **1 miesiąc** (wszyscy nadawcy, automatyczne kasowanie), podglądy treści wyłączone („Never store previews”). Ustawione i zapisane przez Kacpra w panelu Brevo. Sekcja 6 polityki dostaje o tym zdanie (tekst zaakceptowany).

## Podejście
- Stała `MAX_PLAN_DAYS` i kod błędu `trip_too_long` w `src/schemas/trip-plan.ts`.
- `generate-trip-plan/handler.ts`: zaraz po sprawdzeniu właściciela, przed `datesBetween`, RevenueCat, limitem prób i Google → `422 trip_too_long`. Liczenie dni: istniejące `tripDayCount` (`src/lib/trip-days.ts`), bez tworzenia listy dat.
- Aplikacja: komunikat z liczbą dni zamiast ogólnego błędu, bez przycisku „Spróbuj ponownie” (jak przy `limit_reached`).
- Starsza wersja aplikacji pokaże ogólny błąd (nieznany kod → `failed`); próba nie jest pobierana.
- Bez migracji i bez zmian w kreatorze.

## Struktury danych (Zod)
- `TripPlanErrorSchema`: nowa wartość `trip_too_long`.
- `MAX_PLAN_DAYS = 30` (D1).

## Testy najpierw
1. handler: wyjazd `MAX_PLAN_DAYS + 1` dni → 422 `trip_too_long`; nie wywołuje `consumeQuota`, `isPro`, Places ani Gemini.
2. handler: dokładnie `MAX_PLAN_DAYS` dni przechodzi dalej.
3. handler: wyjazd do roku 9999 jest odrzucany tak samo, także z `requiredPlaceIds`.
4. handler: cudzy za długi wyjazd nadal daje 403 (nie zdradzamy, że istnieje).
5. `src/data/trip-plan.ts`: 422 `trip_too_long` → `TripPlanCallError('trip_too_long')`.
6. `TripPlanSide`: komunikat z liczbą dni, bez „Spróbuj ponownie”, w pl i en.
7. `legal.test.ts`: Brevo jest w sekcjach 4 i 5 obu języków, tekst aplikacji zgadza się z `docs/legal`, wersja z 23 grudnia 2026.
8. `legal.test.ts`: Brevo jest też w sekcji 6 obu języków (okres przechowywania), tekst aplikacji zgadza się z `docs/legal`.

## Teksty
- Błąd pl: „Plan AI działa dla wyjazdów do {{max}} dni. Ten wyjazd jest dłuższy.”
- Błąd en: “The AI plan works for trips of up to {{max}} days. This trip is longer.”
- Polityka, sekcja 4 pl: „**Brevo** (spółka francuska, Paryż) — wysyłka e-maili z kodem logowania (podmiot przetwarzający). Dostaje Twój adres e-mail i treść wiadomości z kodem, tylko jeśli logujesz się e-mailem. Dane są przechowywane na serwerach we **Francji i Belgii**.”
- Polityka, sekcja 4 en: “**Brevo** (a French company, Paris) — sending the sign-in code e-mails (processor). It receives your e-mail address and the message with the code, only if you sign in by e-mail. The data is stored on servers in **France and Belgium**.”
- Polityka, sekcja 5 pl (dopisane zdanie): „Brevo to firma z Francji; jej spółki i podwykonawcy, także w USA i Indiach, mogą mieć dostęp do danych przy obsłudze technicznej, na podstawie tych samych zabezpieczeń.”
- Polityka, sekcja 5 en: “Brevo is a French company; its group companies and subcontractors, also in the USA and India, may access the data for technical support, under the same safeguards.”
- Polityka, sekcja 6 pl (nowy punkt po Sentry): „Historia wysłanych e-maili z kodem logowania (Brevo) — przez miesiąc od wysłania, także po usunięciu konta; potem jest kasowana automatycznie, co może potrwać kilka dni.”
- Polityka, sekcja 6 en: “History of sent sign-in code e-mails (Brevo) — for one month after sending, also after you delete your account; it is then deleted automatically, which may take a few days.”
- Źródło: https://www.brevo.com/legal/termsofuse/ (1.1, umowa powierzenia: pkt 9 i aneks 2), odczyt 2026-12-23.

## Pliki
- Krok 1: `src/schemas/trip-plan.ts`, `supabase/functions/generate-trip-plan/handler.ts`, `src/data/trip-plan.ts`, `src/features/plan/TripPlanSide.tsx`, `src/i18n/locales/{pl,en}.json`, ich testy; `docs/architecture/{backend,known-limitations,decisions}.md`.
- Krok 2: `docs/legal/privacy-policy.{pl,en}.md`, `src/i18n/locales/{pl,en}.json`, `src/schemas/__tests__/legal.test.ts`; `docs/legal/README.md` (umowa powierzenia z Brevo).
- Krok 4: te same pliki co krok 2.

## Kroki
- [x] 1. [backend → frontend] Limit długości wyjazdu w planie AI (serwer, potem komunikat) — PASS verifiera (2026-12-23)
- [x] 2. [frontend] Brevo w polityce prywatności — PASS verifiera (2026-12-23)
- [ ] 3. Po akceptacji i merge: wdrożenie funkcji `generate-trip-plan` na serwer (osobna zgoda Kacpra)
- [x] 4. [frontend] Okres przechowywania maili w Brevo w sekcji 6 polityki (przed merge PR) (2026-12-23)

## Weryfikacja
Verifier po krokach 1, 2 i 4; pełne testy, `pnpm typecheck`, `pnpm lint`; push po każdym PASS; PR na końcu.

## Skille
- test-driven-development — kroki 1, 2 i 4
- supabase — krok 1

## Ryzyka i otwarte pytania
- Limit działa dopiero po wdrożeniu funkcji (krok 3), sam merge nie wystarczy.
- Zostaje znana droga: tekst „Inne” w `replan-day` (tylko PRO) może wywołać błąd Gemini i zwrot próby. Zabezpieczeniem jest twardy dzienny limit Places API w Google Cloud, ustawia go Kacper.
- PR #124 też zmienia `pl.json` i `en.json`, ale w innych miejscach.
- Tekst polityki przygotował AI; przed startem powinien go przejrzeć prawnik (jak reszta dokumentów).

## Dziennik postępu
- Krok 1 (2026-12-23): 422 `trip_too_long` przed limitem prób i Google; verifier: 7403 testy, typecheck ✓, lint ✓, trzy mutacje strażnika złapane. Dodatkowo (konieczne): `AdjustPlanSheet.tsx` (mapa błędów musi mieć każdy kod) i `flows/features/ai-trip-plan.md`. Nie sprawdzone na telefonie; na serwerze jeszcze nie działa (krok 3).
- Krok 2 (2026-12-23): sekcje 4 i 5, wersja 23 grudnia, pl i en; verifier: 7407 testów, typecheck ✓, lint ✓.
- Krok 4 (2026-12-23): nowy punkt w sekcji 6, pl i en; czerwone 4 testy przed zmianą. Verifier: treść, zakres, typecheck i lint ✓, ale FAIL na testach (dwie połowy zestawu puszczone naraz, 165 błędów w 14 plikach; te pliki osobno 506/506). Pełny zestaw powtórzony w jednym procesie: 7409/7409 ✓.
- Sekcja 6 a Brevo: rozstrzygnięte (D3). Nadal do sprawdzenia przez Kacpra: czy umowa powierzenia (DPA) z Brevo jest zaakceptowana.
