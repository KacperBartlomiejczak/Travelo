/**
 * Travelo — Alpine Origin design tokens (docs/design/DESIGN.md §2–8, tokens.json, alpine.css).
 *
 * Rules:
 * - No component may hardcode a color, spacing value, radius, type style, elevation or motion value.
 * - This file is the only place for color literals (src/theme/__tests__/no-hex.test.ts).
 * - React Native units are unitless dp/pt.
 * - Names follow the handoff README (kebab → camel).
 */

type TabularFontVariant = 'tabular-nums';
const tabularNums: TabularFontVariant[] = ['tabular-nums'];

const shadowColor = '#10251B'; // DESIGN §5, same in both themes

// DESIGN §2.4, flat per theme (README: colors[theme].*). sheetScrim and snackbarBackground come from alpine.css.
export const colors = {
  light: {
    background: '#F8FAF7',
    surface: '#FFFFFF',
    surfaceSecondary: '#EEF2ED',
    surfaceTertiary: '#E5ECE6',
    surfaceElevated: '#FFFFFF',
    textPrimary: '#18231D',
    textSecondary: '#53635A',
    textTertiary: '#66766B',
    textInverse: '#FFFFFF',
    border: '#DCE4DD',
    divider: '#E6ECE7',
    icon: '#3B4B41',
    iconMuted: '#66766B',
    primary: '#174B38',
    primaryPressed: '#103A2B',
    primarySoft: '#DDEFE5',
    onPrimary: '#FFFFFF',
    onError: '#FFFFFF', // D12: label on a Destructive button
    sheetScrim: 'rgba(0,0,0,0.4)',
    snackbarBackground: '#18231D',
    shadow: shadowColor,
  },
  dark: {
    background: '#101813',
    surface: '#18231D',
    surfaceSecondary: '#202D25',
    surfaceTertiary: '#29382F',
    surfaceElevated: '#24352D',
    textPrimary: '#F2F6F2',
    textSecondary: '#C2CEC4',
    textTertiary: '#AAB8AD',
    textInverse: '#18231D',
    border: '#3B4B41',
    divider: '#29382F',
    icon: '#DCE4DD',
    iconMuted: '#AAB8AD',
    primary: '#75C995',
    primaryPressed: '#91D9AA',
    primarySoft: '#173B29',
    onPrimary: '#10231A',
    onError: '#10231A', // white on dark-theme error is 2.3:1, so dark uses 7.14:1
    sheetScrim: 'rgba(0,0,0,0.56)',
    snackbarBackground: '#24352D',
    shadow: shadowColor,
  },
} as const;

// DESIGN §2.3. Always paired with an icon or a text label.
export const semantic = {
  success: { light: '#237A4B', dark: '#75C995', lightContainer: '#E2F3E8', darkContainer: '#173B29' },
  warning: { light: '#94620A', dark: '#F0C36B', lightContainer: '#FFF2D6', darkContainer: '#493718' },
  error: { light: '#B42332', dark: '#FF8790', lightContainer: '#FCE8E9', darkContainer: '#4A2026' },
  info: { light: '#245F9B', dark: '#83B9F0', lightContainer: '#E6F1FC', darkContainer: '#1C344B' },
} as const;

// DESIGN §2.1, stable across themes.
export const brand = {
  forest: '#174B38',
  pine: '#246B4D',
  emerald: '#39866A',
  mint: '#DDEFE5',
  mintStrong: '#C6E2D2',
  evergreen: '#102F24',
} as const;

// DESIGN §2.2. Raw scale: components use theme colors.
export const neutral = {
  0: '#FFFFFF',
  50: '#F8FAF7',
  100: '#EEF2ED',
  200: '#DCE4DD',
  300: '#C2CEC4',
  400: '#AAB8AD',
  500: '#7D8C81',
  600: '#53635A',
  700: '#3B4B41',
  800: '#24352D',
  900: '#18231D',
  950: '#101813',
} as const;

// alpine.css --scrim-ink: darkest hero scrim stop, for dark insets on photos.
export const scrimInk = 'rgba(10,30,22,0.88)';

// DESIGN §2.8. Categories, never people. Budget stays in the tokens (D6), used by expense categories (D14).
export const interestColors = {
  food: {
    light: { background: '#FCEBDD', foreground: '#82451B', border: '#EBC9A9' },
    dark: { background: '#49301F', foreground: '#FFD0A8', border: '#765036' },
  },
  culture: {
    light: { background: '#EEE8FA', foreground: '#563A8A', border: '#D3C4ED' },
    dark: { background: '#342B49', foreground: '#D6C5FF', border: '#584878' },
  },
  nature: {
    light: { background: '#DDEFE5', foreground: '#205B3C', border: '#B9DCC7' },
    dark: { background: '#1C3D2B', foreground: '#A9E0BC', border: '#356348' },
  },
  nightlife: {
    light: { background: '#F9E4EC', foreground: '#873D5A', border: '#EBC2D1' },
    dark: { background: '#482638', foreground: '#FFBBD2', border: '#704057' },
  },
  chill: {
    light: { background: '#E2EFF8', foreground: '#285A7D', border: '#C0D9EA' },
    dark: { background: '#20394A', foreground: '#B5DDF5', border: '#36566B' },
  },
  adventure: {
    light: { background: '#F7EFCF', foreground: '#705713', border: '#E8DCA9' },
    dark: { background: '#463B1D', foreground: '#F4D987', border: '#6A592B' },
  },
  budget: {
    light: { background: '#E8ECEF', foreground: '#43515C', border: '#CAD3D9' },
    dark: { background: '#2D3941', foreground: '#C6D3DC', border: '#485964' },
  },
} as const;

// D14: expense colors come from the Alpine palettes, no new hex. Values are keys of `semantic` / `interestColors`.
export const budgetState = { under: 'success', near: 'warning', over: 'error' } as const;
export const expenseCategoryInterest = {
  food: 'food',
  transport: 'chill',
  stay: 'culture',
  activities: 'adventure',
  other: 'budget',
} as const;

// DESIGN §2.6, expo-linear-gradient props. AI only; the AI label sits on an evergreen core (white on the middle stop fails AA).
const aiSignature = {
  colors: ['#39866A', '#36B6A1', '#8585D9'],
  locations: [0, 0.48, 1],
  start: { x: 0, y: 0.5 },
  end: { x: 1, y: 0.5 },
} as const;
export const aiGradients = {
  signature: aiSignature,
  button: aiSignature,
  surface: {
    light: {
      colors: ['#E5F2EB', '#E7F5F1', '#F0EFFA'],
      locations: [0, 0.52, 1],
      start: { x: 0, y: 0.5 },
      end: { x: 1, y: 0.5 },
    },
    dark: {
      colors: ['#18382B', '#183D3A', '#302D4B'],
      locations: [0, 0.52, 1],
      start: { x: 0, y: 0.5 },
      end: { x: 1, y: 0.5 },
    },
  },
} as const;

// DESIGN §2.7, top → bottom. Image overlay text goes in the bottom 35%.
const topToBottom = { start: { x: 0, y: 0 }, end: { x: 0, y: 1 } } as const;
export const imageScrims = {
  hero: {
    colors: ['rgba(10,30,22,0)', 'rgba(10,30,22,0.12)', 'rgba(10,30,22,0.55)', 'rgba(10,30,22,0.88)'],
    locations: [0, 0.28, 0.62, 1],
    ...topToBottom,
  },
  header: {
    colors: ['rgba(10,30,22,0)', 'rgba(10,30,22,0.18)', 'rgba(10,30,22,0.72)'],
    locations: [0, 0.5, 1],
    ...topToBottom,
  },
  // Light darkening under the status bar so its white clock and icons read over any photo.
  statusBar: {
    colors: ['rgba(10,30,22,0.45)', 'rgba(10,30,22,0.36)', 'rgba(10,30,22,0)'],
    locations: [0, 0.5, 1],
    ...topToBottom,
  },
  aiPhoto: {
    colors: ['rgba(10,30,22,0.08)', 'rgba(10,30,22,0.28)', 'rgba(10,30,22,0.82)'],
    locations: [0, 0.4, 1],
    ...topToBottom,
  },
  emptyPhoto: {
    colors: ['rgba(10,30,22,0.08)', 'rgba(10,30,22,0.4)', 'rgba(10,30,22,0.86)'],
    locations: [0, 0.55, 1],
    ...topToBottom,
  },
} as const;

// The sign-in buttons wear their provider's official colours: written exceptions to the palette (auth-onboarding
// D10 Google, D13 Discord), used for these two buttons and nowhere else, the same in both themes.
// `pressed` is the provider's own pressed/hover colour (Google: a 12 % state layer of the text colour on white).
export const partnerBrand = {
  google: {
    background: '#FFFFFF',
    border: '#747775',
    text: '#1F1F1F',
    pressed: '#E4E4E4',
    // The "Google Maps" attribution next to weather data: Google allows only #5E5E5E, #1F1F1F or white, so grey on light surfaces and white on dark.
    attribution: { light: '#5E5E5E', dark: '#FFFFFF' },
    logo: { red: '#EA4335', blue: '#4285F4', yellow: '#FBBC05', green: '#34A853' },
  },
  discord: { background: '#5865F2', pressed: '#4752C4', text: '#FFFFFF' },
} as const;

// DESIGN §3. Names are the @expo-google-fonts export names; the root layout loads exactly these.
const family = {
  manrope600: 'Manrope_600SemiBold',
  manrope700: 'Manrope_700Bold',
  manrope800: 'Manrope_800ExtraBold',
  inter400: 'Inter_400Regular',
  inter500: 'Inter_500Medium',
  inter600: 'Inter_600SemiBold',
  inter700: 'Inter_700Bold',
} as const;

export const typography = {
  family,
  // DESIGN §3.2 / tokens.json; numericDisplay is D12 (the display size in Inter, README exception).
  scale: {
    display: { fontFamily: family.manrope800, fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.8 },
    h1: { fontFamily: family.manrope800, fontSize: 28, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6 },
    h2: { fontFamily: family.manrope700, fontSize: 24, lineHeight: 30, fontWeight: '700', letterSpacing: -0.4 },
    h3: { fontFamily: family.manrope700, fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.25 },
    h4: { fontFamily: family.manrope700, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.2 },
    bodyLarge: { fontFamily: family.inter400, fontSize: 16, lineHeight: 24, fontWeight: '400', letterSpacing: 0 },
    body: { fontFamily: family.inter400, fontSize: 14, lineHeight: 20, fontWeight: '400', letterSpacing: 0 },
    bodyMedium: { fontFamily: family.inter600, fontSize: 14, lineHeight: 20, fontWeight: '600', letterSpacing: 0 },
    label: { fontFamily: family.inter600, fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.1 },
    caption: { fontFamily: family.inter500, fontSize: 11, lineHeight: 15, fontWeight: '500', letterSpacing: 0.1 },
    button: { fontFamily: family.inter700, fontSize: 15, lineHeight: 20, fontWeight: '700', letterSpacing: 0 },
    buttonSmall: { fontFamily: family.inter700, fontSize: 14, lineHeight: 20, fontWeight: '700', letterSpacing: 0 }, // D21: ghost, destructive
    scheduleTime: {
      fontFamily: family.inter700,
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '700',
      letterSpacing: 0.2,
      fontVariant: tabularNums,
    },
    scheduleTitle: { fontFamily: family.inter700, fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: -0.1 },
    numericLarge: {
      fontFamily: family.inter700,
      fontSize: 24,
      lineHeight: 30,
      fontWeight: '700',
      letterSpacing: 0,
      fontVariant: tabularNums,
    },
    numericDisplay: {
      fontFamily: family.inter700,
      fontSize: 32,
      lineHeight: 38,
      fontWeight: '700',
      letterSpacing: 0,
      fontVariant: tabularNums,
    },
  },
  // Component text from the DESIGN §8 prose; line heights the prose does not give are left out.
  component: {
    heroTitle: { fontFamily: family.manrope700, fontSize: 22, lineHeight: 28, fontWeight: '700' }, // §8.4
    heroMeta: { fontFamily: family.inter500, fontSize: 12, lineHeight: 16, fontWeight: '500' }, // §8.4
    avatarInitials: { fontFamily: family.manrope700, fontSize: 14, fontWeight: '700' }, // §8.7
    friendName: { fontFamily: family.inter600, fontSize: 15, fontWeight: '600' }, // §8.7
    friendCode: {
      fontFamily: family.inter700,
      fontSize: 20,
      lineHeight: 26,
      fontWeight: '700',
      letterSpacing: 2,
      fontVariant: tabularNums,
    }, // §8.12
    tabLabel: { fontFamily: family.inter600, fontSize: 11, lineHeight: 15, fontWeight: '600', letterSpacing: 0.1 }, // D20
    aiBadgeLabel: { fontFamily: family.inter600, fontSize: 12, lineHeight: 16, fontWeight: '600' }, // O8: alpine.css .ai-badge
    aiButtonLabel: { fontFamily: family.manrope700, fontSize: 15, lineHeight: 20, fontWeight: '700', letterSpacing: 0 }, // §2.6
  },
} as const;

// DESIGN §4.1.
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

// DESIGN §4.4.
export const radii = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  '2xl': 28,
  pill: 999,
} as const;

// DESIGN §4.2 / §4.3 and tokens.json `layout`.
export const layout = {
  screenGutter: 20,
  compactGutter: 16,
  compactBreakpoint: 360, // D13: gutter drops to compactGutter below this width (was 390)
  maxContentWidth: 560,
  cardGap: 12,
  sectionGap: 24,
  formFieldGap: 16,
  touchTarget: 48,
  primaryActionHeight: 52,
  tabBarHeight: 60,
  timeColumnWidth: 68,
  scrollBottomExtra: 24,
  tightGap: 2, // P3-a: stacked label/value text and bar segments (Profile.dc.html, Main.dc.html:99); below the 4 dp spacing scale
} as const;

// DESIGN §5: iOS values from the table, Android elevation 1/3/6/12. Dark mode is tonal: no shadow, a visible border.
const lift = (offsetY: number, radius: number, opacity: number, androidElevation: number) =>
  ({
    shadowColor,
    shadowOffset: { width: 0, height: offsetY },
    shadowOpacity: opacity,
    shadowRadius: radius,
    elevation: androidElevation,
  }) as const;
const tonal = (borderWidth: number) =>
  ({
    shadowColor,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
    borderWidth,
    borderColor: colors.dark.border,
  }) as const;

export const elevation = {
  light: {
    level0: lift(0, 0, 0, 0),
    level1: lift(2, 8, 0.06, 1),
    level2: lift(5, 14, 0.1, 3),
    level3: lift(10, 22, 0.16, 6),
    level4: lift(14, 28, 0.2, 12),
  },
  dark: {
    level0: tonal(0),
    level1: tonal(1),
    level2: tonal(1),
    level3: tonal(1),
    level4: tonal(1),
  },
} as const;

// DESIGN §6.1.
export const iconography = {
  library: 'lucide-react-native',
  strokeWidth: 2,
  size: { xxs: 14, xs: 16, sm: 20, md: 24, lg: 28 }, // xxs: Main.dc.html:34 meta icons (svg width="14")
  touchTarget: 48,
} as const;

// DESIGN §8.0 focused state: 2 dp ring, 2 dp gap, `info` (a key of `semantic`).
export const focusRing = { width: 2, offset: 2, color: 'info' } as const;

// DESIGN §7. Easings are the CSS keyword curves the table names; reduced motion caps durations at 120 ms.
export const motion = {
  duration: { instant: 100, fast: 160, standard: 220, emphasis: 320, slow: 420, aiPulse: 1400 },
  easing: {
    easeOut: [0, 0, 0.58, 1],
    easeInOut: [0.42, 0, 0.58, 1],
    emphasis: [0.2, 0.8, 0.2, 1],
    easeOutStrong: [0.23, 1, 0.32, 1], // ui-polish-motion M1: entrances / reveals
  },
  // Reanimated withSpring configs. gentle: slightly overdamped (critical = 2*sqrt(180) ≈ 26.8), no overshoot; sheet release.
  spring: { gentle: { damping: 28, stiffness: 180, mass: 1, overshootClamping: true } },
  reducedMaxDuration: 120,
  tripCreatedHold: 2400, // ui-polish-motion M12/P28: "Trip created" overlay stays this long, then the wizard closes
  enterScale: 0.9, // P14: shared start scale for small pop-in elements (step node, checkbox check, copy icon)
  press: { button: 0.985, chip: 0.97, fab: 0.97, ai: 0.985, card: 0.99 },
  pressedOpacityAI: 0.88,
  aiPulseMinOpacity: 0.88,
  sheet: { open: 220, close: 180 },
  copyFeedback: 2200, // toast / copied state after copying the friend code
  addRowOffset: 8,
  imageTransition: 220,
  skeletonShimmer: 1400,
  spinnerRotation: 800, // D21 / ui-design-audit-fixes 1a: snappy spinner turn (perceived performance)
  welcomeRevealed: { duration: 320, offsetY: 16, delays: [0, 50, 90, 120] }, // theme-split-and-profile-prefill D13 + ui-design-audit-fixes 1a
  paywall: { enter: 420, exit: 220, borderTurn: 4000 }, // trip-pro D5: the panel slides up, the yearly border turns once per borderTurn
  // trip-pro D6: the PRO welcome, in ms from its start. The plane flies one lap and draws the ring (`flight`), the disk fills as it lands,
  // the crown draws itself, rays burst, then title, body and button rise (`rise`: dp each starts below its place).
  // `reveal` is how long the disk fill, rays, title, body and button take to appear; `crownDraw` is how long the crown takes to draw.
  proWelcome: { flight: 1600, fillAt: 1480, crownAt: 1750, raysAt: 2250, titleAt: 2150, bodyAt: 2250, buttonAt: 2350, reveal: 450, crownDraw: 700, rise: { title: 12, body: 8, button: 6 } },
  planGenerated: { cardEnterDuration: 220, cardStagger: 45, maxStaggeredCards: 6 }, // plan generation reveal
} as const;

// Sizes from DESIGN §8 and alpine.css; tokens without a design source are marked with their decision.
export const components = {
  button: {
    primaryHeight: 52,
    height: 48, // secondary, ghost, destructive
    radius: radii.sm,
    horizontalPadding: 16,
    iconGap: 8,
    leadingIconSize: 20,
    trailingIconSize: 16,
    spinnerSize: 16,
    pressedOverlayOpacity: 0.04,
    borderWidth: 1, // brand (partner) buttons: Google / Discord outline
  },
  aiButton: {
    height: 52,
    radius: radii.md,
    padding: 6,
    innerHeight: 40,
    innerRadius: radii.sm,
    innerHorizontalPadding: 18,
  },
  iconButton: { size: 48, radius: radii.sm, iconSize: 20, largeIconSize: 24, spinnerSize: 18, floatingRadius: radii.pill },
  fab: { size: 56, iconSize: 24, inset: 16, radius: radii.pill },
  input: {
    height: 52,
    horizontalPadding: 14,
    labelGap: 6,
    radius: radii.sm,
    borderWidth: 1,
    focusBorderWidth: 2,
    iconGap: 10,
  },
  chip: {
    visualHeight: 36,
    compactHeight: 28,
    largeHeight: 44,
    hitHeight: 48,
    horizontalPadding: 12,
    compactHorizontalPadding: 10,
    iconGap: 6,
    compactIconGap: 4,
    iconSize: 14,
    radius: radii.pill,
    borderWidth: 1,
  },
  dayPill: { height: 44, hitHeight: 48, gap: 8, radius: radii.pill, horizontalPadding: 16, selectedBorderWidth: 1 },
  segmentedControl: { height: 44, padding: 4, gap: 4, radius: radii.sm, segmentRadius: 9 },
  card: { padding: 16, compactPadding: 12, radius: radii.md, borderWidth: 1 },
  paywall: { borderWidth: 2, cardMinHeight: 96, crownSize: 64, crownRadius: radii.lg, benefitCircle: 28, badgeHeight: 24, restOpacity: 0.45 }, // trip-pro D5: plan cards, the spinning yearly border (2 dp), the crown tile, benefit icons; restOpacity: the yearly gradient while another plan is chosen
  tripHero: { aspectRatio: 16 / 9, minHeight: 176, radius: radii.lg, contentInset: 16, statusPillHeight: 28 },
  destinationHeader: { aspectRatio: 16 / 7, minHeight: 220 },
  aiCard: { padding: 16, radius: radii.md, borderWidth: 1, imageAspectRatio: 4 / 3, imageMinHeight: 148, imageRadius: radii.sm },
  aiBadge: { height: 28, horizontalPadding: 10, gap: 6, borderWidth: 1 },
  emptyCanvas: { aspectRatio: 4 / 5, minHeight: 280 },
  thumbnail: { minSize: 56 },
  avatar: { sm: 24, md: 40, lg: 64, xl: 96, stackOverlap: 6, stackMaxVisible: 4, borderWidth: 2 }, // D15: neutral surfaceTertiary + initials
  // O8 (Main.dc.html): borderColor is a colour role name, resolved by the component.
  photoDropzone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'iconMuted',
    radius: radii.md,
    minHeight: 64,
    verticalPadding: 12,
    horizontalPadding: 14,
    gap: 12,
  },
  iconCircle: { size: 40, iconSize: 20, radius: radii.pill }, // O8 alpine.css .ico; background role chosen by the component
  tripMenu: { rowMinHeight: 64, rowGap: 14, coverSize: 48 }, // TripMenu.dc.html: header cover, list rows
  rosterCard: { minHeight: 72, padding: 12, radius: radii.md },
  friendCodeBox: { padding: 16, radius: radii.md },
  listRow: { minHeight: 56, horizontalPadding: 16, gap: 12 },
  bottomSheet: {
    radius: radii.xl,
    maxHeightRatio: 0.9,
    handleWidth: 36,
    handleHeight: 4,
    sideInset: 16,
    topPadding: 12,
    contentPadding: 20,
    lightScrimOpacity: 0.4,
    darkScrimOpacity: 0.56,
  },
  // D13 exception to DESIGN §8.11: the tab bar stays the floating pill of the README (64 high, 16 inset, 1 border, level 2).
  tabBar: { pillHeight: 64, inset: 16, borderWidth: 1, iconSize: 22, iconAreaWidth: 56, iconAreaHeight: 30, labelGap: 2, elevationLevel: 'level2' },
  dialog: { maxWidth: 420, horizontalMargin: 20, radius: radii.lg, padding: 24, actionHeight: 48 },
  snackbar: { minHeight: 48, radius: radii.sm, horizontalPadding: 16, duration: 3000, copyDuration: 2200, undoDuration: 6000 },
  progress: { trackHeight: 8, largeTrackHeight: 12, radius: radii.pill, markerSize: 16 }, // sizes §8; marker from Sunline progress
  skeleton: { lineHeight: 14, titleHeight: 22, radius: radii.sm, reducedHighlightOpacity: 0.5 }, // D22: static two-tone under reduced motion
  // skeleton geometry (above) kept from Sunline (sunline-redesign D5)
  timeline: {
    timeColumnWidth: 68,
    railColumnWidth: 20,
    railWidth: 2,
    confirmedNodeSize: 10,
    confirmedNodeOutline: 2,
    currentNodeSize: 12,
    currentNodeRing: 3,
    aiNodeSize: 10,
    aiNodeBorder: 2, // O8: hollow AI node, gradient ring on surface fill (Components.dc.html)
    transitIconSize: 16,
    transitPillHeight: 28,
    transitPillIconSize: 14,
    transitRailStyle: 'dashed', // alpine.css: 2 px dashed `border`; the dash length is the platform's
    // Group lanes of the split timeline (group-split plan, kept from Sunline): no Alpine counterpart.
    slotColumnWidth: 80,
    sharedCardMinHeight: 88,
    laneMinWidth: 132,
    laneGap: 8,
    splitHeaderHeight: 44,
    laneMarkerHeight: 3,
  },
  drawer: { maxWidth: 360, thumbnailSize: 56, textGap: 2, checkInset: 6 }, // trips-drawer P1; thumbnail 48→56 by D13 (DESIGN §6.2); textGap, checkInset from Drawer.dc.html
  coverPicker: { tileWidth: 112 }, // trip-covers P1
  emptyState: { illustrationSize: 96 }, // sunline-redesign D22: empty-state illustration
  offlineBanner: { minHeight: 44, horizontalPadding: 16, verticalPadding: 10 }, // offline-banner, kept from Sunline
  expenseRow: { minHeight: 64 }, // ExpensesList.dc.html:36
  photoCounter: { height: 26 }, // Discover.dc.html:43 "1/3" counter pill
  pastTripCard: { width: 156, height: 196, radius: radii.lg }, // Profile.dc.html:68
} as const;

export const screenMetrics = {
  // photoStripHeight: trip-photos photo strip; hero 390x268 (Main.dc.html:17), content sheet top 244 = 24 overlap (Main.dc.html:30)
  tripOverview: { photoStripHeight: 80, heroAspectRatio: 390 / 268, sheetOverlap: 24 },
  splash: { animationWidth: 280 }, // splash-animation A8: Lottie render width in dp; native splash imageWidth derives from it
} as const;

export const tokens = {
  colors,
  semantic,
  brand,
  neutral,
  scrimInk,
  interestColors,
  budgetState,
  expenseCategoryInterest,
  aiGradients,
  imageScrims,
  partnerBrand,
  typography,
  spacing,
  radii,
  layout,
  elevation,
  iconography,
  focusRing,
  motion,
  components,
  screenMetrics,
} as const;

export type ThemeMode = keyof typeof colors;
export type ThemeColors = (typeof colors)[ThemeMode];
export type SemanticName = keyof typeof semantic;
export type InterestCategory = keyof typeof interestColors;
export type SpacingToken = keyof typeof spacing;
export type RadiusToken = keyof typeof radii;
export type TypographyStyleName = keyof typeof typography.scale;
export type ElevationLevel = keyof typeof elevation.light;
export type ComponentTokenGroup = keyof typeof components;
export type IconSize = keyof typeof iconography.size;
