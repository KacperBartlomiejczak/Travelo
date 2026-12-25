# Travelo Design System --- Alpine Origin

## Project notes (Travelo app, `prompts/alpine-redesign/plan.md`)

"DESIGN.md" in the text below means this file. It is a copy of `docs/design/DESIGN.md` from the Claude Design
handoff (2026-11-29); the handoff itself (screens, PNGs, `alpine.css`, `tokens.json`, `README.md`) lives in
`docs/design/`. Where this file and an older feature decision differ, this file wins, except for the points below.

- **Paths:** `apps/mobile/src/…` in the text means `src/…` in this repo; `design/travelo-design-handoff/` means
  `docs/design/`; `design/screens-png/` means `docs/design/screensImage/`; i18n files are
  `src/i18n/locales/{en,pl}.json`.
- **Migration complete (D2, Step 24.6):** `src/theme/tokens.ts` uses the Alpine Origin shape (names 1:1 with this file and the handoff README); `src/theme/sunline/`, `src/theme/legacy/`, and the old Fraunces / DM Sans fonts have been deleted.
- **Interest colors** map our six groups to the design categories: `food` → Food, `culture` → Culture,
  `nature` → Nature, `fun` → Nightlife, `relax` → Chill, `active` → Adventure. The Budget color stays in the tokens,
  unused (D6).
- **Gradient means AI only:** PRO (`ProBadge`, `ProPaywall`, `ProWelcome`, trial actions) uses the forest-green brand colors,
  not the AI gradient (D8, §12 "Human vs AI visual contract"). **Two approved exceptions:** the Settings Go PRO
  banner uses `AICardFrame` (AI signature gradient border + AI surface) to match the `Settings.dc.html` mockup (D43); the
  yearly card of the paywall has a turning border in a brand-green gradient, never the AI colours (trip-pro D5).
- **New-trip wizard** keeps four steps (Flights → Friends → Budget → Summary); Friends has no mockup and is built from
  the same components as the other steps. The counter reads "X of 4", or "X of 3" when the organizer travels alone
  (D3, D10).
- **Context files (D1):** this file replaces the Sunline design context; `context/app-context.md` is unchanged.
- **Review per wave (D4):** every redesign step is its own commit with its own verifier; after each wave of parallel
  steps the orchestrator shows Light/Dark screenshots and waits for Kacper's OK.
- **Paywall (D7, trip-pro D4–D6):** the PRO paywall is our own screen, `src/features/pro/ProPaywall.tsx`; RevenueCat does
  only products, prices and payments.
- **i18n per wave (D9):** each wave opens with one "i18n" step that adds all of the wave's keys to `pl` and `en`; the
  other steps of the wave never edit the locale files and return `Status: question` for a missing key.
- **Sign-in code email (D11):** the email template moves to the Alpine colors.
- **Pill clearance (O1):** `usePillClearance` keeps returning offset + pill height; each screen adds its own 24 dp.
- **Dark scope (O2):** the Alpine theme provides its own `DarkThemeScope` for the photo viewer and avatar preview.
- **No hex test (O3, Step 24.6):** `src/theme/__tests__/no-hex.test.ts` scans all of `src/` except `src/theme/tokens.ts`
  for raw hex/rgb literals and asserts zero imports of removed `sunline/` or `legacy/` themes.
- **Theme ownership (O4):** only the foundation and cleanup steps edit `src/theme/**`. A missing token is a
  `Status: question`; after Kacper's decision a separate token step between waves adds it here and in `tokens.ts`.
- **Root layout (O5):** `src/app/_layout.tsx` is edited only by the foundation (fonts), navigation (all Stack headers)
  and cleanup steps.
- **Wizard look tests (O6):** the shared wizard look test is split per step (`look-friends`, `look-budget`,
  `look-summary`) without changing assertions.
- **Old section numbers:** historical plan logs and some older comments still cite Sunline section numbers (§8.14, §9.4,
  §10.x, §12.11, §13.7 …); current `docs/architecture/` and Alpine Origin components follow this file's sections.
- **Token decisions (D12–D15):** every token missing from `tokens.json` is added with the values in this file's prose,
  including `numericDisplay` (Inter 700 32/38 tabular). Where this file and the old Sunline values differ, this file
  wins; the only exception is the floating pill tab bar (64 dp). Expense colors come from Alpine palettes: budget
  under / near / over → `success` / `warning` / `error`; categories → interest colors (food→Food, transport→Chill,
  stay→Culture, activities→Adventure, other→Budget). Avatars are neutral with initials everywhere (§8.7); there are
  no per-person colors.
- **Token source files (D16):** `docs/design/tokens.json` stays the unmodified Claude Design export; tokens added in
  the app are listed in Appendix A at the end of this file and live in `src/theme/tokens.ts`.
- **Elevation per theme (D17):** `elevation.{light,dark}.level0–4`; in dark mode a level is a border without a shadow
  (§5). Components read `elevation[theme.mode].levelN`. The tab bar is the floating 64 dp pill (D13), not the 60 dp
  bar in §8.11.
- **Scope:** design elements that need data the app does not have yet are not drawn until their own feature task
  adds that data (D5, plan Part B). Current features the mockups do not show stay, restyled (plan R3).

**Version:** 1.0.0\
**Status:** Approved visual direction\
**Platform:** React Native + Expo + TypeScript\
**Themes:** Light (default), Dark\
**Locales:** Polish (`pl`), English (`en`)\
**Design direction:** Alpine Origin

> Travelo is a calm, decisive group-trip planning companion. Forest
> green is the human-led brand language; a distinct
> emerald--turquoise--violet gradient is reserved for AI-generated
> assistance. Scenic photography creates anticipation, while schedules
> and operational information always live on clean, high-contrast solid
> surfaces.

------------------------------------------------------------------------

## 0. Implementation contract

This document and `apps/mobile/src/theme/tokens.ts` are the source of
truth for visual tokens.

### Required packages

``` bash
npx expo install expo-linear-gradient expo-image
npm install lucide-react-native
npx expo install @expo-google-fonts/manrope @expo-google-fonts/inter expo-font
```

Use `@expo-google-fonts/manrope` for headings and
`@expo-google-fonts/inter` for body/UI text. Load fonts with `useFonts`
before rendering the app. Include the required font files in the
application bundle; do not rely on network font loading at runtime.

### Non-negotiable implementation rules

1.  Import all colors, spacing, radii, typography, shadows, gradients,
    scrims and motion values from `tokens.ts`.
2.  No hardcoded hex colors, spacing values, corner radii, font sizes,
    shadow values, or animation durations in screen/component files.
3.  All user-facing copy comes from i18n keys. No inline Polish or
    English copy in components.
4.  Every reusable component must implement its documented states and
    accessibility behavior.
5.  The selected theme is explicit (`light` or `dark`); do not infer it
    from individual component context.
6.  Use `expo-image` for remote/local scenic images and
    `expo-linear-gradient` for all gradients and image scrims.
7.  Confirmed organizer-entered stops and AI proposals must never share
    the same visual treatment.
8.  Do not place photographs, gradients, or decorative textures behind
    dense schedules, maps, or editable form fields.
9.  Respect system font scaling and `AccessibilityInfo` reduced-motion
    preferences.
10. Use `tabular-nums` for time, duration, distance, counters and other
    aligned numeric data.

------------------------------------------------------------------------

# 1. Design principles

  ----------------------------------------------------------------------
  Principle           Do               Don't            Rationale
  ------------------- ---------------- ---------------- ----------------
  One organizer, zero Add a local      Require an       The organizer's
  friction            friend with a    account, email   main job is
                      name and         or invite link   coordination,
                      optional         to add someone   not account
                      interests in one                  administration
                      compact flow                      

  Scenic inspiration, Use destination  Put a photo      Emotion belongs
  solid execution     photography in   behind an        at discovery
                      trip covers and  itinerary row or moments;
                      inspiration      time label       operational
                      cards                             information
                                                        needs stable
                                                        contrast

  Human decisions, AI Show AI          Make an AI       Provenance and
  assistance          suggestions as   suggestion look  control prevent
                      proposals with a like a confirmed accidental
                      reason and       stop             commitments
                      explicit Accept                   
                      action                            

  Group-aware, not    Show relevant    Add feeds,       The product
  socially noisy      interest matches likes, comments  synthesizes
                      and concise      or constant      preferences
                      overlap          social           instead of
                      summaries        notifications    creating another
                                                        social network

  Street mode first   Keep the next    Hide key details Users often
                      activity, time   behind tiny      check the plan
                      and location     controls or      outdoors, moving
                      visible with     decorative       and one-handed
                      48dp targets     headers          

  Calm density        Use clear day    Use multiple     Predictable
                      sections,        competing accent hierarchy lowers
                      compact metadata colors or        scanning effort
                      and consistent   decorative       
                      alignment        badges           

  Offline-resilient   Cache itinerary  Treat a network  Travel
                      data and image   failure as an    connectivity is
                      fallbacks;       empty trip       unreliable; the
                      expose sync                       plan must remain
                      state                             useful
  ----------------------------------------------------------------------

------------------------------------------------------------------------

# 2. Color, gradients and image scrims

## 2.1 Brand palette

  ---------------------------------------------------------------------
  Token                                        Hex Use
  -------------------- --------------------------- --------------------
  `forest`                               `#174B38` Primary brand,
                                                   primary buttons,
                                                   active navigation

  `pine`                                 `#246B4D` Secondary brand,
                                                   selected states,
                                                   links

  `emerald`                              `#39866A` Brand accent,
                                                   supporting
                                                   highlights

  `mint`                                 `#DDEFE5` Soft brand
                                                   containers

  `mintStrong`                           `#C6E2D2` Selected soft
                                                   surfaces

  `evergreen`                            `#102F24` Deep brand surface
                                                   and dark-theme
                                                   accent
  ---------------------------------------------------------------------

Brand colors are stable across themes. Their foreground/surface pairings
change by theme.

## 2.2 Neutral scale

  ---------------------------------------------------------------------
  Token                                        Hex Intended use
  -------------------- --------------------------- --------------------
  `neutral0`                             `#FFFFFF` Light elevated
                                                   surface

  `neutral50`                            `#F8FAF7` Light app background

  `neutral100`                           `#EEF2ED` Light secondary
                                                   surface

  `neutral200`                           `#DCE4DD` Light
                                                   borders/dividers

  `neutral300`                           `#C2CEC4` Disabled borders

  `neutral400`                           `#AAB8AD` Muted icons and
                                                   secondary outlines

  `neutral500`                           `#7D8C81` Tertiary text; not
                                                   for small text on
                                                   light backgrounds

  `neutral600`                           `#53635A` Secondary text

  `neutral700`                           `#3B4B41` Strong secondary
                                                   text

  `neutral800`                           `#24352D` Primary dark text

  `neutral900`                           `#18231D` Darkest text / dark
                                                   surfaces

  `neutral950`                           `#101813` Dark theme app
                                                   background
  ---------------------------------------------------------------------

## 2.3 Semantic colors

  Token                     Light        Dark Usage
  ------------------- ----------- ----------- -----------------------------------
  Success               `#237A4B`   `#75C995` Saved, synced, completed
  Success container     `#E2F3E8`   `#173B29` Success banners
  Warning               `#94620A`   `#F0C36B` Schedule conflict, attention
  Warning container     `#FFF2D6`   `#493718` Warning banners
  Error                 `#B42332`   `#FF8790` Invalid code, destructive failure
  Error container       `#FCE8E9`   `#4A2026` Error banners
  Info                  `#245F9B`   `#83B9F0` Sync and neutral information
  Info container        `#E6F1FC`   `#1C344B` Informational banners

Semantic color must always be paired with an icon or text label. Never
communicate status through color alone.

## 2.4 Theme tokens

### Light theme

  Token                        Hex Usage
  -------------------- ----------- -------------------------------------
  `background`           `#F8FAF7` Main screen background
  `surface`              `#FFFFFF` Cards, sheets, fields
  `surfaceSecondary`     `#EEF2ED` Grouped sections
  `surfaceTertiary`      `#E5ECE6` Inset areas
  `surfaceElevated`      `#FFFFFF` Dialogs, menus
  `textPrimary`          `#18231D` Titles, schedule labels
  `textSecondary`        `#53635A` Supporting copy
  `textTertiary`         `#66766B` Metadata and captions
  `textInverse`          `#FFFFFF` Text on dark brand surfaces
  `border`               `#DCE4DD` Card and input outlines
  `divider`              `#E6ECE7` Separators
  `icon`                 `#3B4B41` Standard icons
  `iconMuted`            `#66766B` Secondary icons
  `primary`              `#174B38` Primary action
  `primaryPressed`       `#103A2B` Pressed primary action
  `primarySoft`          `#DDEFE5` Selected chips and soft brand areas
  `onPrimary`            `#FFFFFF` Primary button label

### Dark theme

  Token                        Hex Usage
  -------------------- ----------- -------------------------------------
  `background`           `#101813` Main screen background
  `surface`              `#18231D` Cards, sheets, fields
  `surfaceSecondary`     `#202D25` Grouped sections
  `surfaceTertiary`      `#29382F` Inset areas
  `surfaceElevated`      `#24352D` Dialogs, menus
  `textPrimary`          `#F2F6F2` Titles, schedule labels
  `textSecondary`        `#C2CEC4` Supporting copy
  `textTertiary`         `#AAB8AD` Metadata and captions
  `textInverse`          `#18231D` Text on light surfaces
  `border`               `#3B4B41` Card and input outlines
  `divider`              `#29382F` Separators
  `icon`                 `#DCE4DD` Standard icons
  `iconMuted`            `#AAB8AD` Secondary icons
  `primary`              `#75C995` Primary action
  `primaryPressed`       `#91D9AA` Pressed primary action
  `primarySoft`          `#173B29` Selected chips and soft brand areas
  `onPrimary`            `#10231A` Primary button label

## 2.5 Contrast verification

Contrast ratios below use the WCAG relative-luminance formula and the
exact foreground/background tokens listed. Ratios are rounded to two
decimals. WCAG AA requires 4.5:1 for normal text and 3:1 for large text;
AAA requires 7:1 for normal text.

  Theme   Foreground   Background       Ratio Result
  ------- ------------ ------------ --------- --------
  Light   `#18231D`    `#F8FAF7`      15.43:1 AAA
  Light   `#53635A`    `#F8FAF7`       6.06:1 AA
  Light   `#66766B`    `#FFFFFF`       4.81:1 AA
  Light   `#FFFFFF`    `#174B38`      10.00:1 AAA
  Light   `#FFFFFF`    `#246B4D`       6.39:1 AA
  Dark    `#F2F6F2`    `#101813`      16.56:1 AAA
  Dark    `#C2CEC4`    `#18231D`       9.96:1 AAA
  Dark    `#AAB8AD`    `#18231D`       7.84:1 AA
  Dark    `#10231A`    `#75C995`       8.26:1 AAA
  Dark    `#F2F6F2`    `#24352D`      11.86:1 AAA

**Contrast contract:** Use `textPrimary` for all essential schedule
times and activity titles. `textSecondary` is permitted for supporting
text. `textTertiary` is for non-essential metadata only. Never put text
directly on a photograph without the defined scrim. Any new
foreground/surface pairing must be checked before merging.

## 2.6 AI gradient tokens

AI is the only feature family allowed to use the signature multi-stop
gradient.

### `aiSignature`

-   Stops: `#39866A` at 0%, `#36B6A1` at 48%, `#8585D9` at 100%.
-   Expo coordinates: `start: { x: 0, y: 0.5 }`,
    `end: { x: 1, y: 0.5 }`.
-   Use: AI itinerary generation, group-interest synthesis, smart
    conflict resolution, AI suggestion cards and AI CTA.
-   Never use for ordinary navigation, confirmed stops, form fields or
    generic success states.

### `aiSurface`

-   Stops: `#E5F2EB` at 0%, `#E7F5F1` at 52%, `#F0EFFA` at 100%.
-   Dark stops: `#18382B` at 0%, `#183D3A` at 52%, `#302D4B` at 100%.
-   Use: AI suggestion preview panels and low-emphasis AI containers.

### `aiButton`

-   Same stops as `aiSignature`.
-   Height: 52dp; radius: 16dp; horizontal padding: 18dp.
-   Label: white, Manrope 700, 15sp.
-   Pressed state: opacity 0.88; scale 0.985; duration 100ms.
-   Loading: preserve gradient, replace leading icon with 16dp activity
    indicator, label "Thinking..." / localized equivalent.
-   Do not animate the gradient position; use a subtle opacity pulse
    only when the AI request is active.

### Text contrast on AI surfaces

-   White text is allowed on the saturated `aiSignature` only after
    contrast is verified against the actual rendered gradient at every
    text location. Use a dark solid label container if the local
    gradient stop fails 4.5:1.
-   `aiSurface` uses theme `textPrimary`, not white.
-   AI suggestion content must include a visible "AI suggestion" label
    and a rationale. Gradient alone is not sufficient provenance.

## 2.7 Image scrim tokens

All scenic image text uses a dark green-black scrim, not a blur. The
scrim is implemented with `expo-linear-gradient` layered over
`expo-image`.

  ------------------------------------------------------------------------------------
  Token               Stops                   Coordinates    Use
  ------------------- ----------------------- -------------- -------------------------
  `heroScrim`         `rgba(10,30,22,0)` 0%;  top → bottom   Trip hero
                      `rgba(10,30,22,0.12)`                  title/date/friend count
                      28%;                                   
                      `rgba(10,30,22,0.55)`                  
                      62%;                                   
                      `rgba(10,30,22,0.88)`                  
                      100%                                   

  `aiPhotoScrim`      `rgba(10,30,22,0.08)`   top → bottom   AI
                      0%;                                    destination/inspiration
                      `rgba(10,30,22,0.28)`                  card
                      40%;                                   
                      `rgba(10,30,22,0.82)`                  
                      100%                                   

  `emptyPhotoScrim`   `rgba(10,30,22,0.08)`   top → bottom   Scenic empty-state canvas
                      0%;                                    
                      `rgba(10,30,22,0.40)`                  
                      55%;                                   
                      `rgba(10,30,22,0.86)`                  
                      100%                                   

  `headerScrim`       `rgba(10,30,22,0)` 0%;  top → bottom   Collapsible itinerary
                      `rgba(10,30,22,0.18)`                  destination header
                      50%;                                   
                      `rgba(10,30,22,0.72)`                  
                      100%                                   

  `statusBarScrim`    `rgba(10,30,22,0.45)`   top → bottom   Status bar over the trip
                      0%;                                    hero; `insets.top` + 64dp
                      `rgba(10,30,22,0.36)`                  tall, layered over
                      50%;                                   `heroScrim`
                      `rgba(10,30,22,0)`                     
                      100%                                   
  ------------------------------------------------------------------------------------

**Contrast and placement rule:** Put all image-overlay text in the
bottom 35% of the image, where scrim opacity is strongest. Use white
text only in that region. A photo is not a guaranteed uniform
background: validate representative bright snow, sky and water images.
If text does not reach 4.5:1, increase the final scrim stop to 0.92 or
place text on a solid dark inset surface. Never claim a fixed gradient
guarantees contrast for every possible image without testing the actual
crop.

## 2.8 Interest category colors

Each interest chip has a pale container, a dark foreground and a border.
Color is supplementary; every chip also has a text label and optional
icon.

  -----------------------------------------------------------------------
  Interest             Light     Light text           Dark      Dark text
                  background                    background 
  ----------- -------------- -------------- -------------- --------------
  Food             `#FCEBDD`      `#82451B`      `#49301F`      `#FFD0A8`

  Culture          `#EEE8FA`      `#563A8A`      `#342B49`      `#D6C5FF`

  Nature           `#DDEFE5`      `#205B3C`      `#1C3D2B`      `#A9E0BC`

  Nightlife        `#F9E4EC`      `#873D5A`      `#482638`      `#FFBBD2`

  Chill            `#E2EFF8`      `#285A7D`      `#20394A`      `#B5DDF5`

  Adventure        `#F7EFCF`      `#705713`      `#463B1D`      `#F4D987`

  Budget           `#E8ECEF`      `#43515C`      `#2D3941`      `#C6D3DC`
  -----------------------------------------------------------------------

Do not assign a unique color to each individual friend. Use neutral
avatar colors or initials; interest colors represent categories, not
people.

------------------------------------------------------------------------

# 3. Typography

## 3.1 Font families

  ---------------------------------------------------------------------------
  Role           Family         Expo package                   Weights
  -------------- -------------- ------------------------------ --------------
  Display and    Manrope        `@expo-google-fonts/manrope`   600, 700, 800
  headings                                                     

  Body, controls Inter          `@expo-google-fonts/inter`     400, 500, 600,
  and numeric                                                  700
  data                                                         
  ---------------------------------------------------------------------------

Use Manrope for expressive titles and Inter for information-dense UI. Do
not introduce a third type family.

## 3.2 Type scale

Sizes are React Native logical points (sp-like font sizes), not pixel
values.

  Token               Size   Line height   Weight   Letter spacing Usage
  ----------------- ------ ------------- -------- ---------------- -------------------------
  `display`             32            38      800             -0.8 Welcome/hero title only
  `h1`                  28            34      800             -0.6 Screen title
  `h2`                  24            30      700             -0.4 Major section
  `h3`                  20            26      700            -0.25 Card/section title
  `h4`                  18            24      700             -0.2 Subsection
  `bodyLarge`           16            24      400                0 Main explanatory text
  `body`                14            20      400                0 Standard UI text
  `bodyMedium`          14            20      600                0 Emphasized UI text
  `label`               12            16      600              0.1 Chips, metadata labels
  `caption`             11            15      500              0.1 Supporting metadata
  `button`              15            20      700                0 Button labels
  `scheduleTime`        14            18      700              0.2 Time range
  `scheduleTitle`       16            22      700             -0.1 Activity title
  `numericLarge`        24            30      700                0 Day/date counters

### Numeric typography

-   Apply `fontVariant: ['tabular-nums']` to times, durations, dates,
    distances, group counts and counters.
-   Display time ranges in 24-hour format: `09:30–11:00`.
-   Keep the time column width stable within a day timeline.
-   Use locale-aware formatting for date labels and distances.
-   Do not use all-caps for long labels or activity titles.

### Dynamic type

-   Use `allowFontScaling={true}` by default.
-   Set `maxFontSizeMultiplier={1.4}` only for dense time labels where
    clipping would otherwise occur; provide an accessible full label.
-   Avoid fixed-height text containers. Use `minHeight` and
    content-driven height.
-   At 1.3x font scale, cards must grow vertically rather than truncate
    primary content.

------------------------------------------------------------------------

# 4. Spacing, layout and shape

## 4.1 Spacing scale

  Token     dp Usage
  ------- ---- ----------------------------
  `0`        0 Flush alignment
  `1`        4 Icon/text micro-gap
  `2`        8 Compact internal gap
  `3`       12 Chip/card internal spacing
  `4`       16 Standard spacing
  `5`       20 Card section spacing
  `6`       24 Screen section spacing
  `8`       32 Major section spacing
  `10`      40 Large separation
  `12`      48 Large hero spacing
  `16`      64 Empty-state breathing room

## 4.2 Screen layout

-   Horizontal screen gutter: 20dp on widths below 600dp.
-   Compact gutter: 16dp on devices below 360dp width.
-   Maximum content width: 560dp; center content on larger screens.
-   Bottom tab safe area: respect device insets; tab bar content height
    60dp.
-   Scroll content bottom padding: tab bar height + bottom safe area +
    24dp.
-   Standard card gap: 12dp.
-   Major section gap: 24dp.
-   Form field vertical gap: 16dp.

## 4.3 Touch targets and thumb zones

-   Minimum interactive target: 48 × 48dp.
-   Preferred primary action height: 52dp.
-   Icon-only action visual size: 20--24dp inside a 48dp hit area.
-   Primary actions on street-mode screens belong in the lower 60% of
    the screen where possible.
-   Destructive actions must not sit adjacent to the primary thumb
    action.
-   Do not make a horizontal swipe the only way to reach a day or
    action.

## 4.4 Radii

  Token       dp Usage
  -------- ----- ----------------------------------------
  `xs`         8 Small tags, compact fields
  `sm`        12 Buttons, inputs, small cards
  `md`        16 Standard cards, AI surfaces
  `lg`        20 Trip hero card
  `xl`        24 Bottom sheets, large panels
  `2xl`       28 Full-screen welcome/empty surfaces
  `pill`     999 Chips, avatars, segmented day selector

------------------------------------------------------------------------

# 5. Elevation and surfaces

  -----------------------------------------------------------------------
  Level            iOS shadow          Android elevation Use
  ---------------- ---------------- -------------------- ----------------
  0                none                                0 Background,
                                                         timeline rows

  1                opacity 0.06,                       1 Standard cards
                   radius 8, offset                      
                   (0, 2)                                

  2                opacity 0.10,                       3 Floating
                   radius 14,                            controls, menus
                   offset (0, 5)                         

  3                opacity 0.16,                       6 Bottom sheets
                   radius 22,                            
                   offset (0, 10)                        

  4                opacity 0.20,                      12 Modal dialogs
                   radius 28,                            
                   offset (0, 14)                        
  -----------------------------------------------------------------------

Shadow color: `#10251B`. In dark mode, prefer tonal layering over
stronger shadows: - Background `#101813` - Surface `#18231D` - Secondary
surface `#202D25` - Elevated surface `#24352D`

Borders remain visible in dark mode; do not rely on shadow to separate
adjacent surfaces. Use elevation sparingly because itinerary cards
should read as one coherent timeline, not a stack of floating tiles.

------------------------------------------------------------------------

# 6. Iconography, imagery and timeline visualization

## 6.1 Iconography

-   Library: `lucide-react-native`.
-   Default stroke width: 2.
-   Sizes: 16dp metadata, 20dp standard, 24dp prominent, 28dp
    empty-state illustration accents.
-   Use consistent outline icons; do not mix filled emoji, platform
    glyphs and outline icons in the same control group.
-   Icon-only buttons require an accessibility label and a 48dp hit
    area.
-   Recommended mappings: `MapPin`, `CalendarDays`, `Users`, `Compass`,
    `Utensils`, `Landmark`, `Trees`, `MoonStar`, `Wallet`, `Mountain`,
    `TrainFront`, `Car`, `Footprints`, `Sparkles`, `Plus`,
    `MoreHorizontal`, `ChevronDown`, `Check`, `WifiOff`.

## 6.2 Scenic imagery

Use `expo-image` with `contentFit="cover"`, `transition={250}` and an
explicit fallback. Bundle at least one local fallback image in the app
so offline and failed remote loads never produce a blank region.

### Image sources and licensing

-   Production default: curated, self-hosted images with documented
    source and license in `assets/images/README.md`.
-   Unsplash may be used for development and prototypes. For production,
    comply with the current Unsplash license/API terms and keep source
    attribution metadata where required.
-   Do not hotlink arbitrary search-engine image URLs.
-   Avoid identifiable people as the dominant subject unless the image
    is specifically licensed and intentionally selected.

### Aspect ratios

  Placement                                  Ratio   Minimum display height
  -------------------------------- --------------- ------------------------
  Trip hero card                              16:9                    176dp
  Collapsible destination header     16:7 expanded                    220dp
  AI inspiration card                          4:3                    148dp
  Empty-state canvas                           4:5                    280dp
  Small destination thumbnail                  1:1                     56dp

### Fallback behavior

-   Use a bundled alpine landscape fallback with the same crop and
    scrim.
-   If the image fails, preserve the container geometry and all text.
-   Cache trip cover and destination images using `expo-image` cache
    policy.
-   Never show a broken-image icon in a trip cover.

## 6.3 Itinerary timeline

-   Time column: 68dp fixed width on standard phones.
-   Timeline rail: 2dp width; connector color `border`. Unbroken from
    the first to the last node of a list: it runs through the slot
    headings (Morning, Afternoon, …) and touches every node (Kacper,
    2026-12-23). A layover block and the day's own stops are separate
    lists, each with its own rail.
-   Confirmed stop node: 10dp filled `pine` circle with 2dp surface
    outline.
-   Current/next stop node: 12dp filled `forest` with 3dp `mint` ring in
    light mode; theme-equivalent in dark mode.
-   AI proposal node: 10dp hollow circle with `aiSignature` border
    treatment; add explicit AI label.
-   Transit segment: dashed rail, 16dp transport icon, compact duration
    pill.
-   Buffer segment: muted neutral rail and "Buffer" label; never style
    as an activity.
-   Timeline connectors are decorative visually but must be represented
    semantically in screen-reader descriptions.

## 6.4 Group interest overlap

-   Use a horizontal stacked bar with one segment per category
    represented in the group.
-   Each segment uses the matching interest category color.
-   Always pair with text such as "Food · 3 of 4 friends".
-   If there are no interest tags, show a neutral empty state and a CTA
    to add interests; do not fabricate group preferences.

------------------------------------------------------------------------

# 7. Motion

## 7.1 Motion tokens

  ------------------------------------------------------------------------
  Token                       Duration Easing / curve      Usage
  --------------- -------------------- ------------------- ---------------
  `instant`                      100ms ease-out            Press feedback

  `fast`                         160ms ease-out            Chip selection,
                                                           icon feedback

  `standard`                     220ms ease-in-out         Card expansion,
                                                           modal entrance

  `emphasis`                     320ms cubic-bezier(0.2,   Header
                                       0.8, 0.2, 1)        collapse,
                                                           reorder

  `slow`                         420ms ease-in-out         Scenic
                                                           transition

  `aiPulse`                     1400ms ease-in-out loop    AI working
                                                           indicator only
  ------------------------------------------------------------------------

Use native-driver-compatible transforms and opacity where possible. Do
not animate layout dimensions continuously when a transform can achieve
the same result.

## 7.2 Interaction specifications

  ---------------------------------------------------------------------
  Interaction                        Motion
  ---------------------------------- ----------------------------------
  Add friend                         New roster row fades in and
                                     translates up 8dp over 220ms

  Select interest tag                Scale 0.97 → 1, background/border
                                     transition over 160ms; haptic
                                     selection if enabled

  Reorder itinerary stop             Lift card by 4dp, shadow level 2,
                                     animate into position over 320ms

  Insert stop                        New timeline node and card
                                     fade/translate in over 220ms

  Trigger AI suggestions             AI icon rotates once over 420ms;
                                     AI surface opacity pulses 0.88--1
                                     over 1400ms; never flash

  Scenic header collapse             Interpolate image height and title
                                     opacity over 320ms; avoid
                                     excessive parallax

  Copy friend code                   Check icon replaces copy icon over
                                     160ms; success toast for 2200ms

  Open bottom sheet                  Translate from bottom over 220ms
                                     with dim overlay fade

  Close bottom sheet                 Reverse over 180ms
  ---------------------------------------------------------------------

## 7.3 Reduced motion

Read `AccessibilityInfo.isReduceMotionEnabled()` and subscribe to
changes. When enabled: - Remove parallax and looping pulses. - Replace
large translations with opacity changes no longer than 120ms. - Do not
rotate the AI icon. - Keep state changes and confirmations immediate and
understandable.

------------------------------------------------------------------------

# 8. Component specifications

All dimensions are dp. Component state colors must come from theme
tokens. All controls use 48dp minimum hit areas unless explicitly
non-interactive.

## 8.1 Buttons

  Variant         Height   Radius Background           Label
  ------------- -------- -------- -------------------- ---------------------------
  Primary             52       12 `primary`            `onPrimary`, 15/700
  Secondary           48       12 `surfaceSecondary`   `textPrimary`, 14/600
  Ghost               48       12 transparent          `primary`, 14/700
  Destructive         48       12 semantic error       white/light contrast-safe
  AI gradient         52       16 `aiButton`           white, 15/700

**Anatomy:** optional leading icon (20dp), label, optional trailing icon
(16dp), horizontal padding 16--18dp, gap 8dp.

**States:** - Default: token background and label. - Pressed: primary
uses `primaryPressed`; secondary/ghost use a 4% theme overlay; AI uses
opacity 0.88 and scale 0.985. - Focused: 2dp focus ring with 2dp offset
using `info`. - Disabled: neutral container `surfaceSecondary`, label
`textTertiary`, opacity must not be the only disabled cue. - Loading:
preserve width; show 16dp spinner; prevent duplicate submission. -
Error: do not turn a button red for a form error; show adjacent error
text and icon.

## 8.2 Icon button

-   Hit area: 48 × 48dp.
-   Icon: 20 or 24dp.
-   Radius: 12dp.
-   Default: transparent.
-   Pressed: `surfaceSecondary`.
-   Focused: 2dp info ring.
-   Disabled: `textTertiary`.
-   Loading: 18dp spinner.
-   Error: not a standalone state; report action failure via snackbar.

## 8.3 Floating action button --- "Add Stop"

-   Visual: 56 × 56dp; hit area at least 56 × 56dp.
-   Radius: pill.
-   Background: `forest` in light mode; `primary` in dark mode.
-   Icon: `Plus`, 24dp; label omitted in compact layout.
-   Shadow: elevation level 2.
-   Position: bottom-right, 16dp from content edge and above bottom tab
    bar + safe area.
-   Accessibility label: localized "Add stop".
-   Pressed: scale 0.97 over 100ms.
-   Disabled: not shown when adding a stop is impossible; explain the
    reason in the screen.

## 8.4 Trip hero card

-   Width: full available width.
-   Aspect ratio: 16:9; minimum height 176dp.
-   Radius: 20dp.
-   Image: `expo-image`, `cover`, transition 250ms.
-   Overlay: `heroScrim`.
-   Content inset: 16dp; content bottom-aligned.
-   Title: Manrope 700, 22/28, white, max 2 lines.
-   Metadata: Inter 500, 12/16, white; date range and friend count.
-   Optional status pill: translucent dark inset with text, not a glass
    blur.
-   Pressed: image scale 1.015 and card scale 0.99 over 160ms.
-   Loading: image placeholder + text skeleton.
-   Error: bundled scenic fallback.
-   Accessibility: one combined card label containing destination, date
    and friend count.

## 8.5 Day selector

-   Height: 44dp; hit target at least 48dp.
-   Pill radius: 999.
-   Horizontal gap: 8dp.
-   Default: `surfaceSecondary`, `textSecondary`.
-   Selected: `primarySoft`, `primary`, 1dp `pine` border.
-   Disabled: neutral tertiary surface and tertiary text.
-   Focused: info ring.
-   Selected day label includes localized day/date and an accessibility
    selected state.
-   Horizontal list must keep the selected day visible after selection.

## 8.6 Friend interest chip

-   Minimum height: 36dp; touch wrapper: 48dp.
-   Radius: pill; horizontal padding 12dp; gap 6dp.
-   Optional icon: 14dp.
-   Selected: category background/text/border from interest tokens.
-   Unselected: `surfaceSecondary` with `textSecondary`.
-   Pressed: scale 0.97 over 100ms.
-   Disabled: `surfaceSecondary` and `textTertiary`.
-   Focused: info ring.
-   Loading: not applicable.
-   Error: validation message appears outside the chip group.
-   Include category label; color alone is never the identifier.

## 8.7 Friend roster card

-   Minimum height: 72dp; padding: 12dp; radius: 16dp.
-   Avatar: 40dp circle with neutral background, 14sp Manrope 700
    initials.
-   Name: 15sp Inter 600.
-   Interest chips: compact 28dp visual chips, wrap to a second line
    when needed.
-   Local friend: show no account indicator by default; local is the
    normal state.
-   Linked read-only friend: small link icon + "Read-only" label; do not
    imply edit permission.
-   Actions: 48dp overflow target.
-   Pressed: `surfaceSecondary`.
-   Loading: avatar + two text skeletons.
-   Error: preserve friend row and show inline retry only for link
    errors.
-   Accessibility: name, interests and link/read-only status in one
    coherent announcement.

## 8.8 Itinerary timeline card

-   Card surface: `surface`; radius 16dp; padding 12dp.
-   Layout: fixed time column 68dp + flexible content.
-   Time: 14/18 Inter 700 tabular figures.
-   Title: 16/22 Inter 700.
-   Supporting line: 12/16 Inter 500.
-   Transit pill: `surfaceSecondary`, 12/16, transport icon 14dp.
-   Matched friend avatars: 24dp circles, maximum 4 visible, `+N`
    overflow.
-   Confirmed organizer stop: solid `surface`, standard border.
-   Current/next stop: 2dp `pine` border and a small "Next" label.
-   Cancelled stop: muted text and explicit cancelled label; do not rely
    on strikethrough alone.
-   Pressed: `surfaceSecondary`.
-   Focused: info ring.
-   Loading: stable geometry skeleton.
-   Error: keep stop details; show route error as a separate inline
    message.
-   Screen reader: announce time, title, transit duration, matching
    friends and status; connector itself is not a separate focus target.

## 8.9 AI suggestion card

-   Container: `aiSurface` gradient; 1dp `aiSignature` border; radius
    16dp; padding 16dp.
-   Optional image: 4:3, clipped to 12dp radius, `aiPhotoScrim` if text
    overlays it.
-   Label: Sparkles icon + "AI suggestion".
-   Title: Manrope 700, 18/24.
-   Rationale: body 14/20, e.g. "Picked because 3 of 4 friends love
    street food."
-   Trade-off: show one short sentence when preferences conflict.
-   Actions: "Accept" primary and "Adjust" secondary.
-   Default: preview state, never inserted into confirmed itinerary.
-   Pressed: subtle 0.99 scale.
-   Loading: gradient surface with non-looping shimmer disabled under
    Reduce Motion.
-   Error: neutral card with retry; never imply an unreturned
    recommendation exists.
-   Accepted: convert to a standard confirmed timeline card and remove
    AI proposal styling.

## 8.10 Bottom sheet

-   Radius: 24dp top corners.
-   Background: `surfaceElevated`.
-   Top handle: 36 × 4dp, `neutral400`, centered; decorative to screen
    readers.
-   Side inset: 16dp.
-   Top padding: 12dp; content padding: 20dp.
-   Scrim: black at 40% in light mode, black at 56% in dark mode.
-   Maximum height: 90% of available screen.
-   Keyboard: content scrolls above keyboard; focused field remains
    visible.
-   Dismiss by close button, swipe down or Android back; never make
    swipe the only dismissal.
-   Reduced motion: fade in/out without vertical travel.

## 8.11 Bottom tab bar

-   Four destinations: Trips, Itinerary (only when inside a trip;
    otherwise Friends), Friends, Settings. Keep the product's top-level
    navigation consistent; hide contextual itinerary tab when no trip is
    selected and show the agreed Trips/Friends/Settings structure.
-   Height: 60dp plus safe-area inset.
-   Background: `surfaceElevated`; top border `border`.
-   Icon: 22dp; label 11/15.
-   Active: `primary`; inactive: `textTertiary`.
-   Minimum touch target: 48dp.
-   No badges for non-actionable counts.
-   Respect Android navigation and iOS safe area.

## 8.12 Friend-code share box

-   Surface: `surfaceSecondary`; radius 16dp; padding 16dp.
-   Code: Inter 700, 20sp, tabular figures, letter spacing 2.
-   Copy button: 48dp target.
-   Helper text: explain read-only access and what is visible.
-   States: ready, copied, expired, unavailable, offline.
-   Copied feedback: check icon + localized confirmation for 2200ms.
-   Never expose private organizer editing controls through a read-only
    friend code.

## 8.13 Toast / snackbar

-   Minimum height: 48dp; radius 12dp; horizontal padding 16dp.
-   Background: `neutral900` in light mode; `neutral800` in dark mode.
-   Text: white, 14/20, 600.
-   Optional action: 48dp hit target.
-   Default duration: 3000ms; success copy feedback 2200ms; persistent
    for actionable errors.
-   Position above tab bar and safe area.
-   Do not stack more than one snackbar; queue subsequent messages.

## 8.14 Dialog

-   Width: min(screen width − 40dp, 420dp).
-   Radius: 20dp; padding: 24dp.
-   Surface: `surfaceElevated`; elevation level 4.
-   Title: Manrope 700, 20/26.
-   Body: Inter 400, 14/20.
-   Actions: 48dp high, right aligned; destructive action separated from
    safe action.
-   Focus trap on web-like accessibility navigation is not applicable to
    native, but focus must remain within the modal until dismissal.
-   Android back dismisses only when the dialog is cancellable.

## 8.15 Skeleton loaders

-   Use `surfaceSecondary` base and `surfaceTertiary` highlight.
-   Radius matches the final component.
-   Shimmer duration: 1400ms; one pass per loop; stop under Reduce
    Motion and use a static two-tone placeholder.
-   Skeletons preserve final geometry; do not show skeletons for content
    that is already cached and available.
-   Never show a skeleton indefinitely; transition to error/empty after
    request resolution.

## 8.16 Empty states

-   Scenic background allowed for top-level trip onboarding and
    destination discovery only.
-   Aspect ratio: 4:5, minimum 280dp; `emptyPhotoScrim`.
-   Title: white 24/30 Manrope 700.
-   Body: white 14/20 with verified contrast.
-   Primary CTA: green/white solid button, not AI gradient unless the
    action actually invokes AI.
-   For an empty friend list, use a clean solid surface and a small
    landscape illustration/thumbnail rather than a full-screen photo.
-   For no itinerary stops, show a calm solid surface with a single "Add
    first stop" CTA.

------------------------------------------------------------------------

# 9. Patterns and key screens

## 9.1 Trips Home

1.  Safe-area top header with "Your trips" title (H1) and
    profile/settings icon button.
2.  Current/upcoming section with Trip Hero Cards; destination title and
    date/friend count sit in the bottom scrim region.
3.  A compact "Continue planning" card for the most recently edited
    trip.
4.  Primary "Create trip" CTA, visible without scrolling on an empty
    account.
5.  Friend-code sync status appears as a small neutral/info row, not a
    large promotional banner.
6.  Past trips appear in a collapsed archive section.
7.  Empty state: scenic alpine welcome canvas, one concise explanation
    and one create-trip CTA.

**Do:** prioritize the next actionable trip.\
**Don't:** make the home screen a photo feed or add a separate dashboard
metric for every trip attribute.

## 9.2 Trip Itinerary / Day Timeline

1.  Collapsible 16:7 destination photo header, expanded height 220dp.
2.  Destination name, date range and friend count over `headerScrim`.
3.  Sticky day-selector pill strip on a solid `background` surface.
4.  "Next up" summary card at the top of the selected day for
    street-mode glanceability.
5.  Timeline rows below on solid surfaces only.
6.  Time column aligned consistently; transit and buffer segments
    visually distinct.
7.  Matched friend avatars and interest tags appear as supporting
    metadata, never before the activity title.
8.  AI "Fill gaps" and "Optimize route" actions live in a dedicated AI
    surface or bottom action area.
9.  FAB "Add stop" sits above the tab bar.

**Do:** show the next stop's time, title and location without requiring
the user to expand a card.\
**Don't:** place schedule text over the destination photograph.

## 9.3 Zero-account Friend & Interest Builder

Target completion: under 10 seconds for a typical friend.

1.  Open from a visible "Add friend" action.
2.  Name field is first and focused; placeholder is localized.
3.  Interest chips appear in a compact wrap layout with Food, Culture,
    Nature, Nightlife, Chill, Adventure and Budget.
4.  Interest selection is optional; no category is preselected.
5.  One primary "Add friend" action saves a local profile immediately.
6.  After save, show the friend card and a short undo snackbar.
7.  Friend code linking is a separate optional action, never a blocker.

**Do:** allow saving with name only.\
**Don't:** ask for email, password, account creation or permissions for
a local friend.

## 9.4 AI Group-Match & Gap-Filler Flow

1.  Organizer taps "Fill gaps" or "Optimize route".
2.  Show a short AI working state with the AI gradient and a clear
    statement of what is being analyzed.
3.  AI proposes one or more stops as preview cards, separate from the
    confirmed timeline.
4.  Each proposal includes: suggested time, estimated duration,
    interest-match explanation and any trade-off.
5.  Example rationale: "Picked because 3/4 friends love street food."
6.  If preferences conflict, state the compromise: "Balances food and
    culture interests; one friend may prefer a shorter visit."
7.  Actions: Accept, Adjust, Dismiss. Accept is explicit and inserts a
    normal confirmed stop.
8.  If no interests exist, ask whether the organizer wants general
    destination suggestions; do not imply group personalization.
9.  If route or AI service fails, preserve the itinerary and show a
    retryable inline error.

**Do:** explain why each recommendation appears.\
**Don't:** silently rewrite the schedule or treat an AI proposal as
confirmed.

## 9.5 Read-only Friend Code Linking

1.  Organizer opens Trip Settings → Share.
2.  Explain exactly what a linked friend can see: trip destination,
    dates and itinerary; no editing.
3.  Generate or reveal a code with copy action.
4.  Linked friend enters code in their account-enabled app.
5.  Validate code and show trip preview before linking.
6.  Confirm read-only status in both organizer settings and linked view.
7.  Provide unlink/revoke action with a confirmation dialog.
8.  Offline state preserves the last known linked status and explains
    that changes may not sync.

**Do:** make read-only permissions explicit before linking.\
**Don't:** imply that local friends need accounts or that a code grants
editing rights.

------------------------------------------------------------------------

# 10. Screen states

  -----------------------------------------------------------------------
  State                   Visual treatment        Required behavior
  ----------------------- ----------------------- -----------------------
  Loading                 Geometry-matched        Keep cached content
                          skeletons               visible when possible

  AI thinking             AI gradient panel,      No fabricated
                          Sparkles icon, concise  percentage; allow
                          progress copy           cancel where supported

  Empty                   Context-specific empty  One primary next action
                          state                   

  Error                   Inline semantic error   Preserve user-entered
                          with icon and retry     data

  Offline                 Persistent compact      Show cached itinerary
                          banner with WifiOff     and last sync time
                          icon                    

  Partial data            Existing content +      Never replace valid
                          inline missing-data     content with a
                          notice                  full-screen error

  Sync pending            Small clock/cloud       Explain whether local
                          status                  changes are safe

  Sync conflict           Warning panel with      Never silently
                          explicit choices        overwrite organizer
                                                  changes
  -----------------------------------------------------------------------

### Offline requirements

-   Cache trip metadata, friends, interests, confirmed itinerary and
    last successful route summary.
-   Cache trip cover images and a local alpine fallback.
-   All locally created or edited data must persist before attempting
    network sync.
-   Clearly distinguish "Saved on this device" from "Synced".
-   Never show an empty trip because a request timed out.
-   Friend-code linking and live route recalculation may be unavailable
    offline; preserve the last known state.

------------------------------------------------------------------------

# 11. Voice and microcopy

## 11.1 Voice

Travelo speaks like a capable, encouraging co-pilot. It is direct, calm
and practical. It does not blame the organizer, overpromise AI accuracy
or create urgency.

-   Prefer short verbs: Add, Plan, Review, Accept, Adjust, Share.
-   Explain the outcome before the mechanism.
-   Avoid "magical", "revolutionary", "perfect trip" and exaggerated AI
    claims.
-   State uncertainty plainly.
-   Use friendly but not childish language.
-   Polish copy should use natural everyday phrasing and correct
    inflection.

## 11.2 Required copy examples

  -----------------------------------------------------------------------
  Context                 Polish (`pl`)           English (`en`)
  ----------------------- ----------------------- -----------------------
  Empty trips title       Czas zaplanować coś     Time to plan something
                          dobrego                 good

  Empty trips body        Dodaj pierwszy wyjazd i Add your first trip and
                          zbierz plan w jednym    keep the plan in one
                          miejscu.                place.

  Create trip CTA         Utwórz wyjazd           Create trip

  Local friend            Dodaj znajomych po      Add friends by name.
  explanation             imieniu. Nie muszą mieć They don't need a
                          konta w Travelo.        Travelo account.

  Add friend CTA          Dodaj osobę             Add friend

  Interest helper         Zaznacz, co lubi ---    Choose what they enjoy
                          możesz pominąć ten      --- you can skip this
                          krok.                   step.

  AI rationale            Wybrano, bo 3 z 4 osób  Picked because 3 of 4
                          lubią street food.      friends love street
                                                  food.

  AI conflict             Łączy jedzenie i        Balances food and
                          kulturę, ale wymaga     culture, but works best
                          krótszej wizyty.        as a shorter visit.

  AI accept               Dodaj do planu          Add to itinerary

  AI adjust               Dostosuj                Adjust

  Offline                 Jesteś offline. Ostatni You're offline. Your
                          zapisany plan jest      last saved itinerary is
                          dostępny na tym         available on this
                          urządzeniu.             device.

  Local save              Zapisano na tym         Saved on this device
                          urządzeniu              

  Sync success            Plan zsynchronizowany   Itinerary synced

  Copy success            Kod skopiowany          Code copied

  Read-only               Dostęp tylko do odczytu Read-only access

  Invalid code            Nie znaleziono          No active code found.
                          aktywnego kodu. Sprawdź Check it and try again.
                          go i spróbuj ponownie.  

  Route failure           Nie udało się obliczyć  Couldn't calculate the
                          trasy. Plan pozostaje   route. Your itinerary
                          bez zmian.              is unchanged.
  -----------------------------------------------------------------------

All strings must be stored in locale files, e.g. `pl.json` and
`en.json`. Do not concatenate translated sentence fragments; use
interpolation keys for counts and names.

------------------------------------------------------------------------

# 12. AI-specific UX rules

1.  **Gradient is provenance, not decoration.** Use it only when the
    action or content is generated by AI.
2.  **Photo is inspiration, not a schedule surface.** AI destination
    imagery may appear in a suggestion card, never behind dense time
    slots.
3.  **Proposals are not commitments.** AI suggestions remain visually
    distinct until the organizer explicitly accepts them.
4.  **Explain the match.** Show the number of friends whose interests
    match, using actual data only.
5.  **Show trade-offs.** When preferences conflict, summarize who
    benefits and what compromise is being made.
6.  **No interests means no personalized claim.** Offer general
    suggestions with an explicit label.
7.  **No silent route edits.** Optimization returns a preview; the
    organizer accepts or rejects it.
8.  **Failure preserves the plan.** AI or route service errors must
    never clear or mutate confirmed itinerary data.
9.  **Loading is honest.** Use "Finding ideas..." or "Comparing group
    interests..."; never invent progress percentages.
10. **Accessibility remains equivalent.** AI status is announced by
    screen reader and does not rely on gradient color.

### Human vs AI visual contract

  -----------------------------------------------------------------------
  Content                 Visual style            Status
  ----------------------- ----------------------- -----------------------
  Organizer-created stop  Solid surface, standard Confirmed
                          border, green timeline  
                          node                    

  AI suggestion           AI surface/gradient     Proposed
                          border, hollow node, AI 
                          label                   

  Accepted AI suggestion  Converts to standard    Confirmed
                          confirmed style         

  Route optimization      AI proposal treatment   Not applied
  preview                 with before/after       
                          summary                 

  Applied route           Standard itinerary with Confirmed
  optimization            saved confirmation      
  -----------------------------------------------------------------------

------------------------------------------------------------------------

# 13. Accessibility

-   Minimum interactive target: 48 × 48dp; prefer 52dp for primary
    actions.
-   Body text contrast: at least 4.5:1; large text at least 3:1.
-   Essential schedule times and titles use the highest-contrast text
    token.
-   White text over photographs must use the defined scrim and be
    validated against real image crops.
-   Never communicate interest, status or selection through color alone.
-   Provide accessible labels for icon-only controls.
-   Avatar clusters announce names and match context, e.g. "Matches
    Anna, Marek and 2 others".
-   Timeline rows announce time, title, transit and status in logical
    order.
-   Decorative connectors and scrims are hidden from screen readers.
-   Keep focus order aligned with visual order.
-   Dynamic type must not clip primary content; test at 1.3x and the
    platform's largest accessibility setting.
-   Support bold text and increased contrast where the OS exposes those
    settings.
-   Respect reduced motion for all transitions and AI animations.
-   Do not make swipe, drag or color the only way to perform an action.
-   Form errors are announced and associated with the relevant field.
-   Polish, English and Indonesian labels must be localized; do not expose internal
    IDs or untranslated enum values.

------------------------------------------------------------------------

# 14. Team and AI-agent rules

## 14.1 Folder contract

Recommended structure:

``` text
apps/mobile/src/
  theme/
    tokens.ts
    ThemeProvider.tsx
    useTheme.ts
  components/
    Button/
    IconButton/
    TripHeroCard/
    DaySelector/
    InterestChip/
    FriendCard/
    Timeline/
    AISuggestionCard/
    BottomSheet/
    Snackbar/
  features/
    trips/
    itinerary/
    friends/
    sharing/
  i18n/
    pl.json
    en.json
```

## 14.2 Token-only styling

-   Components import theme values through the theme provider and static
    layout tokens from `tokens.ts`.
-   No inline hex strings or magic spacing/radius/duration values.
-   Do not duplicate token values in feature folders.
-   If a new token is required, update `tokens.ts` and this document in
    the same pull request.
-   Do not add a one-off color because a screenshot looks slightly
    different; identify the semantic token first.

## 14.3 Component state coverage

Every reusable interactive component must be reviewed for: - Default -
Pressed - Focused (where applicable) - Disabled - Loading (where
applicable) - Error (where applicable) - Empty (where applicable) -
Offline (where network-dependent) - Dark theme - Dynamic type - Screen
reader - Reduced motion

## 14.4 Code review checklist

-   [ ] Uses tokens only; no hardcoded hex, dp, radius, shadow or motion
    values.
-   [ ] Light and dark themes both implemented.
-   [ ] Polish, English and Indonesian strings use i18n keys.
-   [ ] Touch targets are at least 48dp.
-   [ ] Contrast meets WCAG AA for text and controls.
-   [ ] Text scales without clipping.
-   [ ] Loading, empty, error and offline states are covered where
    relevant.
-   [ ] AI proposals are visibly distinct from confirmed organizer data.
-   [ ] Photo scrims are used only in approved placements.
-   [ ] No photograph behind schedule rows or dense form controls.
-   [ ] Reduced motion is respected.
-   [ ] Screen-reader labels and logical focus order are present.
-   [ ] Offline behavior preserves locally saved data.
-   [ ] Screenshot tests cover light/dark and narrow/wide device sizes.

## 14.5 Agent instructions

When an AI coding agent changes Travelo UI: 1. Read this file and
`tokens.ts` before editing UI. 2. Reuse an existing component before
creating a new one. 3. Never invent visual tokens or add a competing
palette. 4. Keep business logic out of presentation components. 5.
Preserve organizer authority: AI can propose, organizer confirms. 6.
Include the affected states in the implementation and test plan. 7.
Report any conflict between a requested design and this system instead
of silently overriding tokens.

------------------------------------------------------------------------

# 15. Acceptance criteria

A release is visually aligned with Alpine Origin when:

-   The brand reads as forest green, not generic blue or neon.
-   AI gradient is limited to AI-generated actions and proposals.
-   Trip cover and inspiration photography use defined scrims and
    fallbacks.
-   Itinerary rows remain solid, high-contrast and scannable.
-   The next activity is immediately identifiable on the itinerary
    screen.
-   Local friends can be added without an account.
-   Interest tags use category colors plus readable labels.
-   AI suggestions explain their group match and require explicit
    acceptance.
-   Read-only friend-code access is clearly labeled.
-   Light and dark themes are complete.
-   Offline states preserve the last saved itinerary.
-   Polish, English and Indonesian copy are present.
-   No hardcoded visual values exist outside the token source of truth.

**Final product rule:** Travelo should make planning feel lighter. If a
visual element adds decoration but does not improve orientation,
confidence, decision-making or delight, remove it.

------------------------------------------------------------------------

# Appendix A. Tokens added in the app (Travelo, D12–D15)

`tokens.json` is the export from the design system and stays as received. These tokens exist in `src/theme/tokens.ts`
in addition to it. Each one takes its value from the prose of this file or from `alpine.css`.

## A.1 Colors and gradients

| Token | Value | Source |
|---|---|---|
| `colors.<mode>.onError` | light `#FFFFFF`, dark `#10231A` | `tokens.json` `on-error` (no row in §2.4) |
| `colors.<mode>.sheetScrim` | `rgba(0,0,0,.40)` light, `rgba(0,0,0,.56)` dark | §8.10 |
| `colors.<mode>.snackbarBackground` | `#18231D` light, `#24352D` dark | §8.13 |
| `colors.<mode>.shadow` | `#10251B` | §5 |
| `scrimInk` | `rgba(10,30,22,.88)` | `alpine.css` `--scrim-ink` |
| `imageScrims.hero` | alpha 0 → .12 @ .28 → .55 @ .62 → .88 of `rgba(10,30,22,a)`, top to bottom | §2.7 |
| `imageScrims.header` | 0 → .18 @ .5 → .72 | §2.7 |
| `imageScrims.aiPhoto` | .08 → .28 @ .4 → .82 | §2.7 |
| `imageScrims.emptyPhoto` | .08 → .40 @ .55 → .86 | §2.7 |
| `imageScrims.statusBar` | .45 → .36 @ .5 → 0, `insets.top` + 64dp tall | §2.7 (Kacper, 2026-12-23) |
| `aiGradients.signature` / `button` | locations 0 / .48 / 1, left to right | §2.6 |
| `aiGradients.surface[mode]` | locations 0 / .52 / 1, left to right | §2.6 |
| `budgetState` | under → `success`, near → `warning`, over → `error` | D14 |
| `expenseCategoryInterest` | food → food, transport → chill, stay → culture, activities → adventure, other → budget | D14 |

## A.2 Typography

| Token | Value | Source |
|---|---|---|
| `typography.scale.numericDisplay` | Inter 700, 32/38, tabular | D12 (large amounts in 2B and 3A) |
| `typography.component.heroTitle` | Manrope 700, 22/28 | §8.4 |
| `typography.component.heroMeta` | Inter 500, 12/16 | §8.4 |
| `typography.component.avatarInitials` | Manrope 700, 14 | §8.7 |
| `typography.component.friendName` | Inter 600, 15 | §8.7 |
| `typography.component.friendCode` | Inter 700, 20, letter spacing 2, tabular | §8.12 |
| `typography.component.aiButtonLabel` | Manrope 700, 15/20 | §2.6 |

## A.3 Layout, icons, focus and motion

| Token | Value | Source |
|---|---|---|
| `layout.compactBreakpoint` | 360 | §4.2 |
| `iconography` | sizes 16 / 20 / 24 / 28, stroke 2, touch target 48 | §6.1, §4.3 |
| `focusRing` | width 2, offset 2, color `info` | §8.1 |
| `motion.duration` | instant 100, fast 160, standard 220, emphasis 320, slow 420, aiPulse 1400 | §7.1 |
| `motion.easing` | easeOut, easeInOut (CSS keyword curves), emphasis `cubic-bezier(.2,.8,.2,1)` | §7.1 |
| `motion.reducedMaxDuration` | 120 | §7.3 |
| `motion.press` | chip .97, fab .97, ai .985, card .99, hero image 1.015 | §7.2 |
| `motion` (other) | AI pressed opacity .88, sheet open 220 / close 180, copy feedback 2200, skeleton shimmer 1400 | §7.2, §8.15 |

## A.4 Component sizes (`components.*`)

| Token | Value | Source |
|---|---|---|
| `button` | primary 52, others 48, radius 12, border 1 (`borderWidth`, Step 24.4) | §8.1 |
| `aiButton` | 52 high, radius 16, inner core 40 high, radius 12 | §2.6 |
| `iconButton` | 48, radius 12, icon 20 / 24 | §8.2 |
| `fab` | 56, icon 24, inset 16 | §8.3 |
| `input` | 52 high, radius 12, border 1, focus border 2 | `alpine.css` |
| `chip` | 36 visual (compact 28), 48 hit, padding 12 | §8.6 |
| `dayPill` | 44 high, 48 hit, gap 8 | §8.5 |
| `segmentedControl` | 44 high, padding 4, radius 12 | `alpine.css` |
| `card` | padding 16, radius 16, border 1 | §8.8 |
| `tripHero` | 16:9, min 176, radius 20 | §8.4 |
| `destinationHeader` | 16:7, min 220 | §6.2 |
| `aiCard` | padding 16, radius 16, image 4:3, image min 148 | §8.9 |
| `aiBadge` | 28 high, padding 10, border 1 | `alpine.css` |
| `emptyCanvas` | 4:5, min 280 | §8.16 |
| `avatar` | 24 / 40, stack overlap 6, max 4 visible; neutral, no per-person colors | §8.7, D15 |
| `rosterCard` | min 72, padding 12, radius 16 | §8.7 |
| `friendCodeBox` | padding 16, radius 16 | §8.12 |
| `bottomSheet` | radius 24, max height 90%, handle 36×4 | §8.10 |
| `tabBar` | floating pill 64 high, inset 16, border 1, elevation 2 | handoff README (D13 exception to §8.11) |
| `dialog` | max 420, radius 20, padding 24 | §8.14 |
| `snackbar` | min 48, radius 12, 3000 ms | §8.13 |
| `progress` | track 8, large 12 | §8 |
| `timeline` | time column 68, rail 2, confirmed node 10, current node 12 + ring 3, AI node 10, transit rail dashed | §6.3 |

## A.5 App-specific tokens (no design source)

`partnerBrand` (Google and Discord official colors), `components.drawer` (max width 360, thumbnail 56),
`components.coverPicker`, `components.emptyState`, `components.offlineBanner`, timeline group lanes,
`motion.welcomeRevealed`, `motion.planGenerated`, `screenMetrics.splash`, `screenMetrics.tripOverview.photoStripHeight`.

## A.6 Tokens added after wave 2 (D20–D23)

| Token | Value | Source |
|---|---|---|
| `typography.component.tabLabel` | Inter 600, 11/15 | `TabBar.dc.html` (D20) |
| `typography.scale.buttonSmall` | Inter 700, 14/20 (Ghost and Destructive labels) | `alpine.css` `.btn-ghost`, `.btn-destructive` (D21) |
| `components.tabBar.iconAreaWidth` / `iconAreaHeight` / `labelGap` | 56 / 30 / 2 | `TabBar.dc.html` (D20) |
| `motion.press.button` | 0.985 (Primary, Secondary, Ghost, Destructive) | `Components.dc.html` (D20) |
| `motion.spinnerRotation` | 1000 ms per turn (button spinners; `AIButton` keeps `aiPulse`) | D21 |
| `components.skeleton.reducedHighlightOpacity` | 0.5: static two-tone skeleton under reduced motion | §8.15 (D22) |
| `PrimaryButton size="dialog"` | 48 dp (`components.dialog.actionHeight`), used by `ConfirmDialog` | §8.14 wins in dialogs (D23) |

## A.7 Tokens added for wave 3 (D24, O8)

| Token | Value | Source |
|---|---|---|
| `components.avatar.lg` / `xl` | 64 (profile, settings) / 96 (edit profile); `xs` is gone, the stack uses `sm` 24 | `Profile.dc.html`, `EditProfile.dc.html` (D24) |
| `typography.component.aiBadgeLabel` | Inter 600, 12/16 | `alpine.css` `.ai-badge` (O8) |
| `components.timeline.aiNodeBorder` | 2: hollow AI node, `aiGradients.signature` ring on `surface` fill | `Components.dc.html` (O8) |
| `components.photoDropzone` | border 1.5 dashed `iconMuted`, radius 16, min height 64, padding 12/14, gap 12 | `Main.dc.html` (O8) |
| `components.iconCircle` | 40 circle, 20 icon; background `surfaceSecondary`, `errorContainer` (delete) or `primarySoft` | `alpine.css` `.ico` (O8) |
| `typography.component.friendCode.lineHeight` | 26 (Inter 700 20/26) | `Profile.dc.html` (step 6) |
| `components.drawer.textGap` / `checkInset` | 2 (name / meta gap) / 6 (right margin of the selected check) | `Drawer.dc.html` (step 10) |
| `components.tripMenu` | rows min height 64, gap 14; header cover 48 | `TripMenu.dc.html` (step 11) |

## A.8 Tokens added for wave 4 (O9)

| Token | Value | Source |
|---|---|---|
| `iconography.size.xxs` | 14 (meta and chip icons) | `Main.dc.html` |
| `screenMetrics.tripOverview.heroAspectRatio` / `sheetOverlap` | 390∶268 / 24 (content sheet overlaps the hero) | `Main.dc.html` |
| `components.expenseRow.minHeight` | 64 | `ExpensesList.dc.html` |
| `components.photoCounter.height` | 26 (photo counter pill) | `Discover.dc.html` |

## A.9 Tokens added for wave 5 (D33)

| Token | Value | Source |
|---|---|---|
| `components.pastTripCard` | width 156, height 196, radius `radii.lg` (20) | `Profile.dc.html` (D33) |
