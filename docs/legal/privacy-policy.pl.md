# Polityka prywatności aplikacji Travelo

Wersja z 25 grudnia 2026 r.

Ta polityka wyjaśnia, jakie dane osobowe przetwarza aplikacja mobilna Travelo („Aplikacja”), po co, jak długo i jakie masz prawa.

## 1. Administrator danych

Administratorem Twoich danych osobowych jest **Kacper Bartłomiejczak**, osoba fizyczna prowadząca działalność nierejestrowaną, adres do korespondencji: **ul. Różana 28/3, 62-600 Koło**, Polska („my”, „Administrator”).

We wszystkich sprawach dotyczących danych osobowych napisz na: **kacperbartlomiejczak@proton.me**.

Nie wyznaczyliśmy inspektora ochrony danych — nie mamy takiego obowiązku.

## 2. Jakie dane przetwarzamy

### 2.1 Konto i logowanie
- Logowanie przez **Google**: adres e-mail i identyfikator konta Google, które Google przekazuje nam po Twojej zgodzie na ekranie logowania.
- Logowanie przez **Discord**: adres e-mail i identyfikator konta Discord.
- Logowanie **e-mailem**: adres e-mail, na który wysyłamy 6-cyfrowy kod.
- Dane techniczne logowania: data i godzina logowania, adres IP i informacje o urządzeniu zapisywane w logach serwera.

Nie znamy i nie przechowujemy Twojego hasła do Google ani Discorda.

### 2.2 Profil
- Nick (unikalny), wybrane zainteresowania, opcjonalne zdjęcie profilowe.
- Kod znajomego (6 znaków), nadawany automatycznie. Osoba, która zna Twój kod, może zobaczyć Twój nick i zainteresowania i dodać Cię do swojej podróży jako znajomego z kontem.

### 2.3 Podróże
- Nazwa podróży, zdjęcie okładki, loty (lotniska, daty i godziny, opcjonalnie numer lotu), dzienny budżet i waluta.
- **Znajomi bez konta:** imię (lub inne oznaczenie) i zainteresowania osób, które dodajesz do podróży. Te osoby nie mają konta w Aplikacji. Dodawaj je tylko wtedy, gdy wiedzą, że korzystasz z ich danych do zaplanowania wspólnej podróży.
- **Znajomi z kontem:** jeśli dodasz osobę po jej kodzie znajomego, widzi ona podróż (bez możliwości jej zmiany) i może dodawać własne wydatki oraz proponować zmiany w planie (patrz 2.6). Ty widzisz jej nick i zainteresowania.

### 2.4 Zdjęcia
- Zdjęcia, które dodajesz do podróży, oraz zdjęcie profilowe.
- Przed wysłaniem Aplikacja zmniejsza zdjęcie i zapisuje je ponownie **bez metadanych EXIF**, więc **bez lokalizacji GPS**, modelu aparatu itp. Zachowujemy tylko datę wykonania zdjęcia (do ułożenia zdjęć w kolejności).
- Zdjęcia są w prywatnym magazynie plików; widzą je tylko osoby z dostępem do danej podróży (zdjęcie profilowe — tylko Ty).

### 2.5 Wydatki
- Nazwa, kwota, waluta, kategoria i dzień wydatku oraz osoba, która go poniosła (Ty albo znajomy z podróży).

### 2.6 Odkrywanie miejsc i plan podróży (AI)
- Gdy korzystasz z „Odkrywaj miejsca”, wysyłamy do Google **tylko nazwę miasta i listę zainteresowań**. Nie wysyłamy Twojego nicku, e-maila, zdjęć, imion znajomych ani lokalizacji urządzenia.
- Gdy tworzysz **plan podróży** („Plan”), nasz serwer wysyła do Google Places położenie miast z podróży (miasto docelowe, wybrane miasta w okolicy i lotniska przesiadek) oraz zainteresowania podróżnych, a do Google Gemini: daty podróży, godziny przylotu i wylotu, czas przesiadek, miasta, wybrane preferencje (np. tempo zwiedzania), listę znalezionych miejsc oraz zainteresowania każdej osoby oznaczonej tylko symbolem (P1, P2…). Gemini może sam zlecić naszemu serwerowi dodatkowe wyszukiwania w Google Places. **Nie wysyłamy imion, nicków, e-maili, nazwy podróży, zdjęć ani wydatków.**
- Gdy w formularzu planu szukasz **konkretnej miejscowości** (funkcja PRO), nasz serwer wysyła do Google Places **tekst, który wpiszesz**, język aplikacji i położenie celu podróży. Nie wpisuj tam danych osobowych. Wpisanego tekstu nie zapisujemy i nie wysyłamy do Google Gemini. Zapisujemy tylko identyfikatory wybranych miejscowości. Zanim zaczniemy, nasz serwer sprawdza w RevenueCat, czy masz aktywne PRO.
- Zapisany plan zawiera: daty, miasta (kod lotniska albo identyfikator miasta w Google), przesiadki (lotnisko i godziny), identyfikatory miejsc Google, porę dnia, krótkie uzasadnienie od AI, informację, dla kogo z podróżnych jest dane miejsce (organizator albo identyfikator znajomego, bez imion), ilu podróżnych ma zainteresowanie pasujące do miejsca, kto dodał miejsce ręcznie, Twoje ustawienia planu oraz nazwę użytego modelu AI. Nie zapisujemy nazw, adresów ani linków miejsc jako osobnych danych — Aplikacja pobiera je z Google przy wyświetlaniu planu. Nazwa miejsca może się czasem pojawić w krótkim uzasadnieniu od AI. Plan widzą osoby z dostępem do podróży.
- **„Przebuduj resztę dnia”** (funkcja PRO) korzysta z Google Places i wysyła do Google Gemini identyfikatory miejsc z planu tego dnia, nowe propozycje z Google (z nazwami), zainteresowania osób oznaczonych symbolami (P1, P2…), wybrane powody (np. zła pogoda, upał, zamknięte miejsce, zmęczenie) oraz — jeśli wybierzesz „Inne” — **tekst, który wpiszesz**. Nie wpisuj tam danych osobowych. Propozycja zmiany jest zapisywana, dopóki jej nie zatwierdzisz albo nie poprosisz o nową; wpisanego tekstu nie zapisujemy. Zanim zaczniemy, nasz serwer sprawdza w RevenueCat, czy masz aktywne PRO.
- **„Dostosuj”** i dodawanie miejsc z „Odkryj” do planu (funkcje PRO organizatora podróży). Przy „Dostosuj” nasz serwer wysyła do Google Places położenie, wokół którego szuka, rodzaje miejsc pasujące do zainteresowań podróżnych i identyfikatory miejsc z planu, a do Google Gemini: datę i porę dnia, nowe propozycje z Google (z nazwami) albo miejsca z planu (identyfikatory i krótkie uzasadnienia), zainteresowania osób oznaczonych symbolami (P1, P2…) i powód wybrany z gotowej listy. Przy przeliczaniu planu z wybranymi miejscami wysyłamy to samo co przy tworzeniu planu oraz identyfikatory i nazwy tych miejsc. **Nie wysyłamy imion ani nicków.** Serwer sprawdza w RevenueCat, czy organizator podróży ma aktywne PRO, także gdy zmianę proponuje znajomy.
- **Propozycje zmian w planie** zapisujemy: kto je złożył, czego dotyczą, powód z listy, zmieniane i proponowane miejsca (identyfikatory, krótkie uzasadnienie od AI i dla kogo są), datę i decyzję. Widzi je osoba, która je złożyła, a po wysłaniu także organizator podróży.
- **Pogoda** na ekranie głównym: nasz serwer wysyła do Google (Weather API) **tylko położenie lotniska docelowego** i liczbę godzin prognozy. Nie wysyłamy położenia Twojego telefonu, danych konta ani podróżnych. Prognozy nie zapisujemy; Aplikacja trzyma ją w pamięci telefonu najwyżej godzinę.
- Zapisujemy liczniki użyć funkcji AI i pogody w danym dniu (dzienne limity na konto), żeby chronić usługę przed nadużyciem.

### 2.7 Dane tylko na telefonie
Aplikacja trzyma na telefonie kopię Twoich podróży, planów, profilu i wydatków, żeby działała bez internetu, a także wybór motywu i języka. Kopia planu nie zawiera osobno zapisanych nazw miejsc. Współrzędnych miejsc z planu używamy najwyżej 30 dni; starsze Aplikacja kasuje z telefonu przy następnym otwarciu. Przy wylogowaniu i usunięciu konta kopia danych jest kasowana z telefonu (motyw i język zostają).

Aplikacja **nie używa** narzędzi reklamowych ani analityki marketingowej i **nie śledzi** Twojej lokalizacji. Do wykrywania błędów i mierzenia wydajności Aplikacji używamy Sentry (patrz 2.9).

### 2.8 Import biletu lotniczego
- Gdy wczytujesz bilet (PDF albo zdjęcie biletu lub karty pokładowej), plik trafia na nasz serwer, gdzie jest najpierw odczytywany automatycznie, bez AI. Tylko gdy to nie wystarczy, plik trafia do Google Gemini API wyłącznie w celu odczytania danych lotu.
- **Nie przechowujemy pliku** — jest przetwarzany w pamięci serwera, a gdy sam odczyt nie wystarczy, wysyłany do Google Gemini; nie trafia do naszego magazynu plików ani logów. Aplikacja próbuje skasować kopię roboczą na telefonie zaraz po wysłaniu.
- Aplikacja dostaje z pliku tylko: lotniska, numery lotów, daty i godziny. Nie odczytujemy imienia i nazwiska pasażera ani numeru rezerwacji.
- Skan kodu z karty pokładowej aparatem odbywa się **wyłącznie na telefonie** — obraz z aparatu nie trafia na serwer.
- Zapisujemy licznik analiz AI w danym dniu (dzienny limit na konto) i licznik odrzuconych plików, żeby chronić usługę przed nadużyciem.

### 2.9 Raporty błędów i wydajności (Sentry)
- Gdy w Aplikacji wystąpi błąd albo awaria, Aplikacja wysyła do Sentry raport: rodzaj i treść błędu (zwykle techniczną; rzadko może ona zawierać fragment danych, których dotyczył błąd), miejsce w kodzie, wersję Aplikacji i losowy identyfikator instalacji (niepowiązany z Twoim kontem).
- Raport zawiera dane techniczne urządzenia: model, wersję systemu, język i region ustawione w systemie, rozdzielczość i orientację ekranu, ilość pamięci oraz poziom baterii. Sentry ustala też przybliżony kraj na podstawie połączenia.
- Raport zawiera też ostatnie kroki przed błędem: nazwy otwartych ekranów, adresy zapytań do naszego serwera **bez parametrów** (ścieżka może zawierać losowe identyfikatory konta, podróży i zdjęć) oraz krótkie komunikaty techniczne Aplikacji.
- Aplikacja mierzy też wydajność: czas otwierania ekranów i zapytań do serwera oraz to, które części kodu zajmują czas procesora.
- **Nie dołączamy** do raportów Twojego e-maila, nicku, imion znajomych, treści podróży, wydatków ani zdjęć, zrzutów ekranu ani nagrań ekranu. Sentry nie zapisuje przy raporcie Twojego adresu IP.

### 2.10 Travelo PRO (RevenueCat)
- PRO (subskrypcję albo zakup na jedną podróż) kupujesz w Google Play (Android) albo w App Store (iPhone). Płatność obsługuje odpowiednio Google albo Apple jako osobny administrator — nie dostajemy danych Twojej karty ani konta płatniczego.
- Do obsługi zakupów PRO używamy RevenueCat. Aplikacja przekazuje RevenueCat identyfikator Twojego konta w Aplikacji (losowy ciąg znaków, bez e-maila i nicku) oraz losowy identyfikator nadawany przed zalogowaniem.
- RevenueCat dostaje od Google Play albo App Store dane zakupów: produkt, cenę i walutę, daty zakupu, odnowienia i wygaśnięcia oraz identyfikatory transakcji. Zapisuje też wersję Aplikacji, platformę i wersję systemu oraz przybliżony kraj ustalony na podstawie połączenia.
- Na tej podstawie Aplikacja i nasz serwer sprawdzają, czy masz aktywne PRO.
- Gdy kupisz PRO na jedną podróż, nasz serwer sprawdza ten zakup w RevenueCat i zapisuje w naszej bazie: identyfikator transakcji, podróż, Twoje konto, informację, czy zakup był testowy, i datę odblokowania. Dzięki temu jeden zakup odblokowuje jedną podróż.

## 3. Cele i podstawy prawne

| Cel | Podstawa prawna (RODO) |
|---|---|
| Założenie i prowadzenie konta, logowanie, profil | art. 6 ust. 1 lit. b — wykonanie umowy (regulaminu) |
| Planowanie podróży, zdjęcia, wydatki, synchronizacja między telefonem a serwerem | art. 6 ust. 1 lit. b — wykonanie umowy |
| Przetwarzanie danych znajomych bez konta, które wpisujesz | art. 6 ust. 1 lit. f — prawnie uzasadniony interes: umożliwienie Ci zaplanowania wspólnej podróży |
| Odkrywanie miejsc, plan podróży, „Przebuduj resztę dnia” i „Dostosuj” (AI), propozycje zmian w planie, pogoda | art. 6 ust. 1 lit. b — wykonanie umowy |
| Import biletu lotniczego (odczyt danych lotu z pliku) | art. 6 ust. 1 lit. b — wykonanie umowy |
| Bezpieczeństwo, logi, limit zapytań AI i pogody, zapobieganie nadużyciom | art. 6 ust. 1 lit. f — prawnie uzasadniony interes: bezpieczeństwo usługi |
| Obsługa PRO: zakup, odnowienia, sprawdzanie dostępu (RevenueCat) | art. 6 ust. 1 lit. b — wykonanie umowy |
| Wykrywanie i naprawianie błędów, pomiar wydajności (Sentry) | art. 6 ust. 1 lit. f — prawnie uzasadniony interes: stabilne i sprawne działanie Aplikacji |
| Odpowiedzi na wiadomości, reklamacje, obrona przed roszczeniami | art. 6 ust. 1 lit. f oraz art. 6 ust. 1 lit. c (obowiązki z prawa konsumenckiego) |

Podanie danych jest dobrowolne, ale bez adresu e-mail (lub konta Google/Discord) i nicku nie da się założyć konta.

Nie podejmujemy wobec Ciebie decyzji opartych wyłącznie na zautomatyzowanym przetwarzaniu, które wywołują skutki prawne lub podobnie istotnie na Ciebie wpływają. Rekomendacje miejsc i plany od AI to tylko propozycje, a dane odczytane z biletu sprawdzasz i zatwierdzasz sam przed zapisaniem podróży.

## 4. Komu przekazujemy dane

- **Supabase Inc.** — hosting bazy danych, logowania, plików i funkcji serwerowych (podmiot przetwarzający na podstawie umowy powierzenia). Dane są przechowywane w regionie **Irlandia (AWS eu-west-1)**.
- **Brevo** (spółka francuska, Paryż) — wysyłka e-maili z kodem logowania (podmiot przetwarzający). Dostaje Twój adres e-mail i treść wiadomości z kodem, tylko jeśli logujesz się e-mailem. Dane są przechowywane na serwerach we **Francji i Belgii**.
- **Google** — (a) jeśli logujesz się przez Google: Google jako osobny administrator uwierzytelnia Cię i przekazuje nam e-mail; (b) Google Places API, Weather API i Gemini API dostają tylko dane opisane w punkcie 2.6 (miasta, położenie lotniska docelowego, zainteresowania, daty i godziny podróży, miejsca, osoby oznaczone symbolami, tekst wpisany przy powodzie „Inne” i przy szukaniu miejscowości), a Gemini API — także plik biletu, gdy automatyczny odczyt nie wystarczy (patrz 2.8). Zapytanie wysyła nasz serwer, nie Twój telefon. Używamy płatnej wersji Gemini API, w której Google nie wykorzystuje zapytań do trenowania modeli.
- **Google Play** i **Apple (App Store)** — jeśli kupujesz PRO, sklep jako osobny administrator obsługuje płatność (patrz 2.10).
- **Discord Inc.** — jeśli logujesz się przez Discord, jako osobny administrator.
- **RevenueCat, Inc.** — obsługa zakupów PRO (podmiot przetwarzający, patrz 2.10).
- **Functional Software, Inc. (Sentry)** — raporty błędów i dane o wydajności Aplikacji (podmiot przetwarzający, patrz 2.9). Dane są przechowywane w regionie **Unii Europejskiej (Niemcy)**.
- **Znajomi z kontem**, których dodasz do podróży lub którzy dodali Ciebie — widzą dane tej podróży (patrz 2.3).
- Organy publiczne — tylko gdy wymaga tego prawo.

Nie sprzedajemy danych i nie udostępniamy ich do celów marketingowych.

## 5. Przekazywanie poza Europejski Obszar Gospodarczy

Supabase, Google, Apple, Discord, Sentry i RevenueCat to firmy z USA (albo ich spółki zależne). Jeśli dane trafiają poza EOG, odbywa się to na podstawie decyzji Komisji Europejskiej o odpowiednim stopniu ochrony (EU-US Data Privacy Framework) albo standardowych klauzul umownych (art. 46 RODO). Kopię zabezpieczeń możesz otrzymać, pisząc na adres z punktu 1. Brevo to firma z Francji; jej spółki i podwykonawcy, także w USA i Indiach, mogą mieć dostęp do danych przy obsłudze technicznej, na podstawie tych samych zabezpieczeń.

## 6. Jak długo przechowujemy dane

- Dane konta, profilu, podróży, zdjęć i wydatków — **do usunięcia konta** (albo wcześniejszego usunięcia przez Ciebie danej podróży, zdjęcia czy wydatku).
- Po usunięciu konta dane są kasowane od razu z bazy i magazynu plików. Kopie zapasowe dostawcy mogą je zawierać jeszcze przez ograniczony czas wynikający z cyklu kopii, po czym są nadpisywane.
- Wyjątek: w **cudzych podróżach**, do których należysz, Twój nick i Twoje wydatki zostają jako „znajomy bez konta”, bo są częścią podróży innej osoby.
- Plan podróży — do jego zastąpienia nowym planem, usunięcia podróży albo usunięcia konta; propozycja z „Przebuduj resztę dnia” — do jej zatwierdzenia albo zastąpienia nową; propozycje zmian w planie — do usunięcia podróży albo konta osoby, która je złożyła.
- Liczniki użyć funkcji AI i pogody — do usunięcia konta.
- Logi techniczne — przez okres ustawiony przez dostawcę hostingu, zwykle kilka dni.
- Raporty błędów i dane o wydajności (Sentry) — nie dłużej niż 90 dni.
- Historia wysłanych e-maili z kodem logowania (Brevo) — przez miesiąc od wysłania, także po usunięciu konta; potem jest kasowana automatycznie, co może potrwać kilka dni.
- Zapis o PRO kupionym na jedną podróż — do usunięcia konta. Po usunięciu samej podróży zostaje identyfikator transakcji powiązany z Twoim kontem, żeby tego samego zakupu nie dało się użyć drugi raz.
- Dane zakupów PRO (RevenueCat) — do usunięcia konta; wtedy prosimy RevenueCat o usunięcie Twojego rekordu. Zapisy zakupów w Google Play i App Store przechowują Google i Apple na własnych zasadach.
- Korespondencja z nami — do czasu załatwienia sprawy, a jeśli dotyczy reklamacji lub roszczeń — do upływu terminu przedawnienia.

## 7. Twoje prawa

Masz prawo do:
- dostępu do swoich danych i otrzymania ich kopii,
- sprostowania danych (nick i zainteresowania zmienisz sam w „Edytuj profil”),
- usunięcia danych,
- ograniczenia przetwarzania,
- przenoszenia danych,
- sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie,
- wniesienia skargi do **Prezesa Urzędu Ochrony Danych Osobowych** (ul. Stawki 2, 00-193 Warszawa, uodo.gov.pl).

Aby skorzystać z praw, napisz na adres z punktu 1. Odpowiemy w ciągu miesiąca.

Jeśli jesteś osobą dodaną do czyjejś podróży bez konta i chcesz usunięcia swoich danych, napisz do nas albo poproś organizatora, żeby Cię usunął.

## 8. Usunięcie konta

Konto usuniesz sam w Aplikacji: **Profil → Ustawienia → Usuń konto** (wymaga internetu). Usunięcie kasuje konto, profil, zdjęcie profilowe i wszystkie podróże, których jesteś organizatorem, razem z ich wydatkami i zdjęciami — także dla dodanych znajomych. Możesz też poprosić o usunięcie konta e-mailem (zob. [Usuń konto](delete-account.pl.html)).

Przy usuwaniu konta prosimy też RevenueCat o usunięcie Twojego rekordu zakupów. PRO kupione na jedną podróż przepada razem z kontem. Usunięcie konta nie anuluje subskrypcji PRO w Google Play ani w App Store — anuluj ją tam wcześniej, bo inaczej sklep będzie dalej pobierać opłaty.

## 9. Bezpieczeństwo

Połączenia są szyfrowane (HTTPS). Dostęp do danych w bazie ograniczają reguły bezpieczeństwa na poziomie wierszy — każdy widzi tylko swoje dane i podróże, do których należy. Zdjęcia są w prywatnym magazynie i pokazywane przez linki ważne godzinę. Klucze do usług zewnętrznych są tylko na serwerze.

## 10. Wiek

Aplikacja jest przeznaczona dla osób, które ukończyły 16 lat.

## 11. Zmiany polityki

O istotnych zmianach poinformujemy w Aplikacji przed ich wejściem w życie. Aktualna wersja jest zawsze dostępna w Aplikacji i pod adresem publicznym tej polityki.
