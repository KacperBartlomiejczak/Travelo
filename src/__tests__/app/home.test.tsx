import { formatMoney } from '@/lib/money';
import { useFonts } from 'expo-font';
import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState, ScrollView, StyleSheet, type AppStateStatus } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import DrawerLayout from '@/app/(drawer)/_layout';
import TabsLayout from '@/app/(drawer)/(tabs)/_layout';
import HomeScreen from '@/app/(drawer)/(tabs)/index';
import RootLayout from '@/app/_layout';
import { extractTicket } from '@/data/ticket-import';
import { pickTicketFile } from '@/features/ticket-import/ticket-pick';
import i18n from '@/i18n';
import type { LocalExpense, SyncStatus, TripOverview, TripPhotoList } from '@/schemas';
import { drawerStatus } from '@/test/drawer-status';
import { LOCAL_PROFILE_ID } from '@/test/fake-profile-repository';
import { setNetwork } from '@/test/mock-network';
import { darkTheme as alpineDarkTheme, lightTheme as alpineLightTheme } from '@/theme/theme';
import { interestColors, neutral, tokens as alpineTokens } from '@/theme/tokens';

const tokens = alpineTokens;
const { scale } = alpineTokens.typography;

const channel = (hex: string, start: number) => {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

jest.mock('@/data/supabase', () => ({ supabase: {} }));
jest.mock('@/data/ticket-import', () => ({ ...jest.requireActual('@/data/ticket-import'), extractTicket: jest.fn() }));
jest.mock('@/features/ticket-import/ticket-pick', () => ({ pickTicketFile: jest.fn(), pickTicketPhoto: jest.fn() }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: jest.fn() }));
jest.mocked(useFonts).mockReturnValue([true, null]);

// The trip view follows the phone's theme (theme-split D1, D6); tests switch the scheme.
let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

// The style the home screen last gave the status bar.
let mockStatusBarStyle: string | undefined;
jest.mock('expo-status-bar', () => ({
  ...jest.requireActual('expo-status-bar'),
  StatusBar: ({ style }: { style?: string }) => {
    mockStatusBarStyle = style;
    return null;
  },
}));

// The screen reads the current trip through the repository; tests decide what `current` returns.
let mockCurrent: () => Promise<TripOverview | null> = () => Promise.resolve(null);
let mockSyncStatus: SyncStatus = 'synced';
let mockFromCache = false;
const mockSetBudget = jest.fn(async (_trip: { id: string; baseCurrency: string }, _budget: { organizerDailyMinor: number; members: unknown[] }) => {});
const mockSyncBudgets = jest.fn(async () => ({ nextAttemptAt: null }));
const mockUpdateDetails = jest.fn(async (_tripId: string, _input: { name: string; coverImageUri?: string }) => {});
const mockDelete = jest.fn(async (_tripId: string) => {});
const mockAddSegments = jest.fn(async (_input: { tripId: string; segments: unknown[] }) => []);
// The trip's photos (trip-photos): none unless a test says otherwise.
let mockPhotos: (tripId: string) => Promise<TripPhotoList> = () => Promise.resolve([]);
jest.mock('@/data/app-trip-repository', () => ({
  createAppTripRepository: () => ({
    list: async () => [],
    current: async () => {
      const overview = await mockCurrent();
      return overview && { overview, budgetSyncStatus: mockSyncStatus, fromCache: mockFromCache };
    },
    create: () => Promise.reject(new Error('unused')),
    setBudget: (trip: { id: string; baseCurrency: string }, budget: { organizerDailyMinor: number; members: unknown[] }) => mockSetBudget(trip, budget),
    syncBudgets: () => mockSyncBudgets(),
    updateDetails: (tripId: string, input: { name: string; coverImageUri?: string }) => mockUpdateDetails(tripId, input),
    delete: (tripId: string) => mockDelete(tripId),
    photos: (tripId: string) => mockPhotos(tripId),
    addPhoto: () => Promise.reject(new Error('unused')),
    deletePhoto: () => Promise.reject(new Error('unused')),
    addSegments: (input: { tripId: string; segments: unknown[] }) => mockAddSegments(input),
  }),
}));

// The chart library draws nothing in tests; its stubs tell which variant the card chose.
jest.mock('react-native-gifted-charts', () => {
  const { View } = jest.requireActual('react-native');
  const stub = (testID: string) =>
    function Stub({ data }: { data?: unknown[] }) {
      return <View testID={testID} accessibilityLabel={String(data?.length)} />;
    };
  return { LineChart: stub('line-chart'), BarChart: stub('bar-chart'), PieChart: stub('pie-chart') };
});
// Weather comes from the Edge Function; Home tests never reach it. Tests that want data replace the answer.
const mockWeatherFetch = jest.fn();
jest.mock('@/data/app-weather', () => ({ fetchAppWeather: (request: unknown) => mockWeatherFetch(request) }));
// The device-only chart style (trip-spend-chart A1): tests pick it here.
let mockChartStyle: 'line' | 'bar' | 'donut' = 'line';
jest.mock('@/data/preferences', () => ({ ...jest.requireActual('@/data/preferences'), readChartStylePreference: () => mockChartStyle }));
// Expenses come from the in-memory repository; a test may replace the query result (pending / error) to see those states.
let mockExpensesResult: object | null = null;
jest.mock('@/hooks/useExpenses', () => {
  const actual = jest.requireActual('@/hooks/useExpenses');
  return { ...actual, useExpenses: (tripId: string) => ({ ...actual.useExpenses(tripId), ...mockExpensesResult }) };
});

const TRIP_ID = '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01';
let nextId = 0;
const id = () => `7c2d9e1f-3a4b-4c5d-8e6f-${String(++nextId).padStart(12, '0')}`;

function segment(direction: 'outbound' | 'return', order: number, from: [string, string, string], to: [string, string, string]) {
  return { id: id(), tripId: TRIP_ID, direction, order, fromIata: from[0], departAt: from[1], departTz: from[2], toIata: to[0], arriveAt: to[1], arriveTz: to[2] };
}

// Warsaw → Dubai → Bangkok and back, Kasia and Ola fly along, 3000 THB per person.
function overview(patch: Partial<TripOverview['trip']> = {}): TripOverview {
  return {
    trip: {
      id: TRIP_ID,
      ownerId: LOCAL_PROFILE_ID,
      name: 'Warsaw → Bangkok',
      coverImageUri: 'preset:auckland',
      destination: 'BKK',
      startDate: '2026-11-03',
      endDate: '2026-11-15',
      baseCurrency: 'THB',
      dailyBudget: { amountMinor: 300000, currency: 'THB' },
      createdAt: '2026-10-04T12:00:00.000Z',
      budgetUpdatedAt: '2026-10-04T12:00:00.000Z',
      travellerCount: 3,
      ...patch,
    },
    members: [
      { id: id(), tripId: TRIP_ID, userId: null, displayName: 'Kasia', role: 'viewer', interests: [], dailyBudgetMinor: 300000 },
      { id: id(), tripId: TRIP_ID, userId: null, displayName: 'Ola', role: 'viewer', interests: [], dailyBudgetMinor: 300000 },
    ],
    segments: [
      segment('outbound', 0, ['WAW', '2026-11-02T10:00:00+01:00', 'Europe/Warsaw'], ['DXB', '2026-11-02T18:30:00+04:00', 'Asia/Dubai']),
      segment('outbound', 1, ['DXB', '2026-11-03T03:30:00+04:00', 'Asia/Dubai'], ['BKK', '2026-11-03T12:45:00+07:00', 'Asia/Bangkok']),
      segment('return', 0, ['BKK', '2026-11-15T09:00:00+07:00', 'Asia/Bangkok'], ['WAW', '2026-11-15T17:00:00+01:00', 'Europe/Warsaw']),
    ],
  };
}

/** A traveller name as read aloud: the nick plus any nested caption ("kacper · Ty"). */
function nameText(node: { props: { children?: unknown } }): string {
  return [node.props.children].flat().map((child) => (typeof child === 'string' ? child : nameText(child as { props: { children?: unknown } }))).join('');
}

function renderHome() {
  return renderRouter({ _layout: RootLayout, '(drawer)/_layout': DrawerLayout, '(drawer)/(tabs)/_layout': TabsLayout, '(drawer)/(tabs)/index': HomeScreen, 'trips/new/index': () => null });
}

const MENU = 'Otwórz listę podróży';

beforeEach(async () => {
  mockCurrent = () => Promise.resolve(null);
  mockSyncStatus = 'synced';
  mockFromCache = false;
  mockChartStyle = 'line';
  mockExpensesResult = null;
  mockWeatherFetch.mockReset();
  mockWeatherFetch.mockReturnValue(new Promise(() => {}));
  mockPhotos = () => Promise.resolve([]);
  mockSetBudget.mockReset();
  mockSyncBudgets.mockClear();
  mockUpdateDetails.mockReset();
  mockDelete.mockReset();
  mockAddSegments.mockClear();
  mockStatusBarStyle = undefined;
  mockScheme = 'light';
  await i18n.changeLanguage('pl');
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Home screen — current trip (D4)', () => {
  it('shows the hero skeleton while loading', async () => {
    mockCurrent = () => new Promise(() => {});
    await renderHome();
    const loading = screen.getByTestId('trips-loading');
    // One accessibility element, so VoiceOver reads "Wczytywanie podróży" (the skeleton is hidden).
    expect(loading.props.accessible).toBe(true);
    expect(loading.props.accessibilityLabel).toBe('Wczytywanie podróży');
    expect(loading).toBeBusy();
    expect(screen.getByTestId('trip-hero-skeleton', { includeHiddenElements: true })).toBeTruthy();
    // The skeleton matches the trip view, which has no pinned button any more (trips-drawer A6).
    expect(screen.queryByRole('button', { name: 'Utwórz podróż' })).toBeNull();
  });

  // app-loading-skeleton step 3: the placeholder is the whole trip view (hero + the three cards), not only the hero.
  it('loads with the hero skeleton and the three card skeletons inside the loading element', async () => {
    mockCurrent = () => new Promise(() => {});
    await renderHome();
    const loading = within(screen.getByTestId('trips-loading'));
    const skeleton = within(loading.getByTestId('home-skeleton', { includeHiddenElements: true }));
    expect(skeleton.getByTestId('trip-hero-skeleton', { includeHiddenElements: true })).toBeTruthy();
    for (const testID of ['home-skeleton-flights', 'home-skeleton-travellers', 'home-skeleton-budget']) {
      expect(skeleton.getByTestId(testID, { includeHiddenElements: true })).toBeTruthy();
    }
  });

  it('swaps the skeleton for the trip view when the trip arrives', async () => {
    let load: () => void = () => {};
    mockCurrent = () => new Promise((resolve) => (load = () => resolve(overview())));
    await renderHome();
    expect(screen.getByTestId('trips-loading')).toBeTruthy();
    await act(async () => load());
    expect(await screen.findByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    expect(screen.queryByTestId('trips-loading')).toBeNull();
    expect(screen.queryByTestId('home-skeleton', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('home-flights')).toBeTruthy();
  });

  it('opens on the current trip: the hero with its name and dates', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect(await screen.findByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    expect(within(screen.getByTestId('trip-hero')).getByText('3 lis – 15 lis 2026 · 13 dni')).toBeTruthy();
    expect(screen.queryByText('Czas zaplanować coś dobrego')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Odkryj miejsca' })).toBeNull();
  });

  it('aligns the layover label with the flight lines, no left inset (friend-invite D8)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const flights = within(await screen.findByTestId('home-flights'));
    expect(flights.getByText('9 godz. przesiadki w DXB').parent).not.toHaveStyle({ paddingLeft: alpineTokens.spacing[4] });
  });

  // 1A (O9): one route row per direction, its segments merged; times in each airport's own time.
  it('shows one route per direction in airport-local time: merged segments, total time, the stop, the layover', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const flights = within(await screen.findByTestId('home-flights'));
    expect(flights.getByRole('header', { name: 'Loty' })).toBeTruthy();
    expect(flights.getByText('2 odcinki · 1 przesiadka')).toBeTruthy();
    const outbound = within(flights.getByTestId('home-route-outbound'));
    expect(outbound.getByText('Lot tam · pon., 2 lis')).toBeTruthy();
    expect(outbound.getByText('WAW')).toBeTruthy();
    expect(outbound.getByText('10:00')).toBeTruthy();
    expect(outbound.getByText('BKK')).toBeTruthy();
    expect(outbound.getByText('12:45')).toBeTruthy();
    expect(outbound.getByText('+1')).toBeTruthy();
    expect(outbound.getByText('20 godz. 45 min · przez DXB')).toBeTruthy();
    expect(outbound.getByText('9 godz. przesiadki w DXB')).toBeTruthy();
    const back = within(flights.getByTestId('home-route-return'));
    expect(back.getByText('Powrót · niedz., 15 lis')).toBeTruthy();
    expect(back.getByText('09:00')).toBeTruthy();
    expect(back.getByText('17:00')).toBeTruthy();
    // Whole hours keep their zero minutes ("17h 00m", O9).
    expect(back.getByText('14 godz. 00 min')).toBeTruthy();
    expect(back.queryByText('+1')).toBeNull();
  });

  it('shows the flight numbers of a direction when the segments have them, and "bez przesiadek" when no direction stops', async () => {
    const trip = overview();
    trip.segments = [
      { ...segment('outbound', 0, ['WAW', '2026-11-02T10:00:00+01:00', 'Europe/Warsaw'], ['BKK', '2026-11-03T05:00:00+07:00', 'Asia/Bangkok']), flightNumber: 'TG 921' },
      segment('return', 0, ['BKK', '2026-11-15T09:00:00+07:00', 'Asia/Bangkok'], ['WAW', '2026-11-15T17:00:00+01:00', 'Europe/Warsaw']),
    ];
    mockCurrent = () => Promise.resolve(trip);
    await renderHome();
    const flights = within(await screen.findByTestId('home-flights'));
    expect(flights.getByText('2 odcinki · bez przesiadek')).toBeTruthy();
    expect(within(flights.getByTestId('home-route-outbound')).getByText('TG 921')).toBeTruthy();
  });

  it('draws the route row in the 1A type: IATA in H2, times in Schedule Time, the line under it in Caption', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const outbound = within(await screen.findByTestId('home-route-outbound'));
    expect(outbound.getByText('Lot tam · pon., 2 lis')).toHaveStyle({ ...scale.label, color: alpineLightTheme.textSecondary });
    expect(outbound.getByText('WAW')).toHaveStyle({ ...scale.h2, color: alpineLightTheme.textPrimary });
    expect(outbound.getByText('10:00')).toHaveStyle({ ...scale.scheduleTime, color: alpineLightTheme.textPrimary });
    expect(outbound.getByText('20 godz. 45 min · przez DXB')).toHaveStyle({ ...scale.caption, color: alpineLightTheme.textSecondary });
  });

  // flight-layover-details iteration 2: the whole Flights card opens one sheet with both directions.
  it('makes the whole flights card a button with a chevron that opens outbound and return legs, and closes it', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const card = await screen.findByTestId('home-flights');
    expect(card).toHaveProp('accessibilityRole', 'button');
    expect(card).toHaveProp('accessibilityHint', 'Pokaż szczegóły lotów');
    expect(within(card).getByTestId('home-flights-chevron', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('home-route-outbound')).not.toHaveProp('accessibilityRole', 'button');
    expect(screen.getByTestId('home-route-return')).not.toHaveProp('accessibilityRole', 'button');
    await fireEvent.press(card);
    const sheet = within(screen.getByTestId('bottom-sheet-modal'));
    expect(sheet.getByTestId('flight-leg-outbound-0')).toBeTruthy();
    expect(within(sheet.getByTestId('flight-leg-outbound-1')).getByText('BKK')).toBeTruthy();
    expect(sheet.getByTestId('flight-leg-return-0')).toBeTruthy();
    await fireEvent.press(sheet.getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.queryByTestId('flight-leg-outbound-0')).toBeNull()); // the closing sheet first plays its exit slide
  });

  it('opens the flights sheet also when every flight is nonstop', async () => {
    const trip = overview();
    trip.segments = [
      segment('outbound', 0, ['WAW', '2026-11-02T10:00:00+01:00', 'Europe/Warsaw'], ['BKK', '2026-11-03T05:00:00+07:00', 'Asia/Bangkok']),
      segment('return', 0, ['BKK', '2026-11-15T09:00:00+07:00', 'Asia/Bangkok'], ['WAW', '2026-11-15T17:00:00+01:00', 'Europe/Warsaw']),
    ];
    mockCurrent = () => Promise.resolve(trip);
    await renderHome();
    await fireEvent.press(await screen.findByTestId('home-flights'));
    const sheet = within(screen.getByTestId('bottom-sheet-modal'));
    expect(sheet.getByTestId('flight-leg-outbound-0')).toBeTruthy();
    expect(sheet.getByTestId('flight-leg-return-0')).toBeTruthy();
  });

  it.each([
    ['light', alpineLightTheme],
    ['dark', alpineDarkTheme],
  ] as const)('shows the three metric cards at level 0 in %s: duration, travellers, daily budget', async (scheme, theme) => {
    mockScheme = scheme;
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const metrics = within(await screen.findByTestId('home-metrics'));
    expect(metrics.getByText('Długość')).toHaveStyle({ ...scale.caption, color: theme.textSecondary });
    expect(metrics.getByText('13 dni')).toHaveStyle({ ...scale.scheduleTitle, color: theme.textPrimary });
    expect(metrics.getByText('Podróżni')).toBeTruthy();
    expect(metrics.getByText('3 osoby')).toBeTruthy();
    expect(metrics.getByText('Budżet dzienny')).toBeTruthy();
    expect(metrics.getByText(formatMoney({ amountMinor: 300000, currency: 'THB' }, 'pl'))).toBeTruthy();
    const cards = metrics.getAllByTestId('home-metric');
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(StyleSheet.flatten(card.props.style)).toMatchObject({
        backgroundColor: theme.surface,
        borderColor: theme.border,
        borderWidth: alpineTokens.components.card.borderWidth,
        borderRadius: alpineTokens.components.card.radius,
        padding: alpineTokens.components.card.compactPadding,
        shadowOpacity: 0,
      });
    }
  });

  // D42: the plane between the dashed rails is theme-aware and points along the line toward the destination.
  it.each([
    ['light', alpineLightTheme],
    ['dark', alpineDarkTheme],
  ] as const)('draws the route plane in the primary colour, readable on the card, pointing right in %s (D42)', async (scheme, theme) => {
    mockScheme = scheme;
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const route = within(await screen.findByTestId('home-route-outbound'));
    const plane = route.getByTestId('home-route-plane', { includeHiddenElements: true });
    expect(plane.props.stroke ?? plane.props.color).toBe(theme.primary);
    expect(contrast(theme.primary, theme.surface)).toBeGreaterThanOrEqual(3);
    expect(plane.props.width).toBe(alpineTokens.iconography.size.xs);
    // lucide Plane's nose points up-right; +45deg turns it to point right, toward the destination.
    // D48: the rotation lives on a fixed box that cannot shrink; react-native-svg turns a style transform on the svg into
    // a rotation about its top-left corner, which pushed most of the plane out of its own viewBox.
    const box = route.getByTestId('home-route-plane-box', { includeHiddenElements: true });
    const size = alpineTokens.iconography.size.xs;
    expect(StyleSheet.flatten(box.props.style)).toMatchObject({ width: size, height: size, flexShrink: 0, transform: [{ rotate: '45deg' }] });
    expect(StyleSheet.flatten(plane.props.style)?.transform).toBeUndefined();
  });

  // D49: the organizer's own row ("kacper · Ty") comes first, with their avatar and profile interests, then the friends.
  it.each(['light', 'dark'] as const)('lists the organizer first, then the friends with avatars and names (D49), in %s', async (scheme) => {
    mockScheme = scheme;
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const people = within(await screen.findByTestId('home-travellers'));
    expect(people.getByRole('header', { name: 'Podróżni · 3 osoby' })).toBeTruthy();
    const me = within(await people.findByTestId('home-traveller-me'));
    // Mockup 1A: the nick in the name style, "· Ty" as a smaller muted caption nested in it, read as one line.
    const theme = scheme === 'light' ? alpineLightTheme : alpineDarkTheme;
    expect(me.getByText('kacper · Ty')).toHaveStyle({ ...alpineTokens.typography.component.friendName, color: theme.textPrimary });
    expect(me.getByText('· Ty')).toHaveStyle({ ...scale.caption, color: theme.textSecondary });
    expect(me.getByRole('image', { name: 'kacper' })).toBeTruthy();
    expect(me.getByText('Kultura')).toBeTruthy();
    expect(people.getAllByTestId('home-traveller-name').map(nameText)).toEqual(['kacper · Ty', 'Kasia', 'Ola']);
    expect(people.getByText('Kasia')).toHaveStyle({ ...alpineTokens.typography.component.friendName, color: theme.textPrimary });
    expect(people.getByText('Ola')).toBeTruthy();
    expect(people.getByRole('image', { name: 'Kasia' })).toHaveStyle({ width: alpineTokens.components.avatar.md });
  });

  it('shows a solo trip as one traveller', async () => {
    mockCurrent = () => Promise.resolve({ ...overview({ travellerCount: 1 }), members: [] });
    await renderHome();
    const people = within(await screen.findByTestId('home-travellers'));
    expect(people.getByRole('header', { name: 'Podróżni · 1 osoba' })).toBeTruthy();
  });

  it.each(['light', 'dark'] as const)('shows the interests by group in the D6 colours and the shared bar with the organizer counted (D29), in %s', async (scheme) => {
    mockScheme = scheme;
    const trip = overview();
    trip.members[0].interests = ['local_cuisine', 'street_food', 'museums'];
    trip.members[1].interests = ['cafes_desserts'];
    mockCurrent = () => Promise.resolve(trip);
    await renderHome();
    const people = within(await screen.findByTestId('home-travellers'));
    // Kasia: culture and food, one chip per group in group order; Ola: food. The organizer's profile has museums (culture).
    const kasia = within(people.getByTestId(`home-traveller-${trip.members[0].id}`));
    expect(kasia.getAllByText(/./).map((node) => node.props.children)).toEqual(['K', 'Kasia', 'Kultura', 'Jedzenie']);
    const chip = kasia.getByText('Jedzenie').parent;
    expect(chip).toHaveStyle({ backgroundColor: interestColors.food[scheme].background, borderColor: interestColors.food[scheme].border });
    expect(kasia.getByText('Jedzenie')).toHaveStyle({ ...scale.label, color: interestColors.food[scheme].foreground });
    // Culture and food are both 2 of 3; ties keep the group order, so culture leads.
    expect(people.getByText('Kultura · 2 z 3 podróżnych')).toBeTruthy();
    const bar = people.getAllByTestId('home-shared-segment', { includeHiddenElements: true });
    expect(bar.map((segment) => StyleSheet.flatten(segment.props.style))).toEqual([
      expect.objectContaining({ flex: 2, backgroundColor: interestColors.culture[scheme].border }),
      expect.objectContaining({ flex: 2, backgroundColor: interestColors.food[scheme].border }),
    ]);
  });

  it("shows the organizer's interests alone in the shared bar when the friends have none", async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect(await within(await screen.findByTestId('home-travellers')).findByText('Kultura · 1 z 3 podróżnych')).toBeTruthy();
  });

  it('shows the budget: the daily amount per person, the trip total and the group a day (1A)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const money = (amountMinor: number) => formatMoney({ amountMinor, currency: 'THB' }, 'pl');
    const budget = within(await screen.findByTestId('home-budget'));
    expect(budget.getByRole('header', { name: 'Budżet' })).toBeTruthy();
    expect(budget.getByText(money(300000))).toHaveStyle({ ...scale.numericLarge, color: alpineLightTheme.textPrimary });
    expect(budget.getByText('dziennie na osobę')).toHaveStyle({ ...scale.body, color: alpineLightTheme.textSecondary });
    expect(budget.getByText('Budżet całej podróży')).toBeTruthy();
    // 3 people × 3000 THB × 13 days.
    expect(budget.getByText(money(900000 * 13))).toHaveStyle({ ...scale.scheduleTitle, color: alpineLightTheme.textPrimary });
    expect(budget.getByText(`${money(900000)} dziennie na grupę · niewydane pieniądze przechodzą dalej`)).toBeTruthy();
  });

  it('adds up different daily amounts for the total', async () => {
    const money = (amountMinor: number) => formatMoney({ amountMinor, currency: 'THB' }, 'pl');
    const base = overview({ travellerCount: 2 });
    mockCurrent = () => Promise.resolve({ ...base, members: [{ ...base.members[0], dailyBudgetMinor: 100000 }] });
    await renderHome();
    expect(within(await screen.findByTestId('home-budget')).getByText(money(400000 * 13))).toBeTruthy();
  });

  it('has no group line on a solo trip', async () => {
    const money = (amountMinor: number) => formatMoney({ amountMinor, currency: 'THB' }, 'pl');
    mockCurrent = () => Promise.resolve({ ...overview({ travellerCount: 1 }), members: [] });
    await renderHome();
    const solo = within(await screen.findByTestId('home-budget'));
    expect(solo.getByText(money(300000 * 13))).toBeTruthy();
    expect(solo.queryByText(/dziennie na grupę/)).toBeNull();
  });

  it.each([
    ['light', alpineLightTheme],
    ['dark', alpineDarkTheme],
  ] as const)('follows the phone theme: %s background, the sheet over the hero, white title on the photo', async (scheme, theme) => {
    mockScheme = scheme;
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect(await screen.findByTestId('home-screen')).toHaveStyle({ backgroundColor: theme.background });
    expect(screen.getByTestId('home-sheet')).toHaveStyle({
      backgroundColor: theme.background,
      marginTop: -alpineTokens.screenMetrics.tripOverview.sheetOverlap,
      borderTopLeftRadius: alpineTokens.radii.xl,
      borderTopRightRadius: alpineTokens.radii.xl,
    });
    expect(screen.getByRole('header', { name: 'Warsaw → Bangkok' })).toHaveStyle({ color: neutral[0] });
  });

  // §8.9 Base Card (sunline-redesign step 7, replaces theme-split D7's white card with a shadow): primary surface, 20dp
  // corners, 16dp padding; a 1dp subtle border in light, the dark level 1 border (no shadow) in dark.
  it.each([
    ['light', alpineLightTheme],
    ['dark', alpineDarkTheme],
  ] as const)('draws the cards as DESIGN §8.8 base cards in the %s theme', async (scheme, theme) => {
    mockScheme = scheme;
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    for (const testID of ['home-flights', 'home-travellers', 'home-budget']) {
      const style = StyleSheet.flatten(screen.getByTestId(testID).props.style);
      expect(style).toMatchObject({
        backgroundColor: theme.surface,
        borderRadius: alpineTokens.components.card.radius,
        padding: alpineTokens.components.card.padding,
        borderWidth: alpineTokens.components.card.borderWidth,
        borderColor: theme.border,
      });
      expect(style.shadowOpacity ?? 0).toBe(0);
      expect(style.elevation ?? 0).toBe(0);
    }
  });

  it('sets the card titles in H4 and the empty budget lines in Body', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    for (const [testID, title] of [['home-flights', 'Loty'], ['home-travellers', 'Podróżni · 3 osoby'], ['home-budget', 'Budżet']]) {
      expect(within(await screen.findByTestId(testID)).getByRole('header', { name: title })).toHaveStyle({ ...scale.h4, color: alpineLightTheme.textPrimary });
    }
    const budget = within(screen.getByTestId('home-budget'));
    expect(await budget.findByText('Nie masz jeszcze wydatków')).toHaveStyle({ ...scale.body, color: alpineLightTheme.textPrimary });
    expect(budget.getByText(`Twój budżet: ${formatMoney({ amountMinor: 3900000, currency: 'THB' }, 'pl')} na wyjazd`)).toHaveStyle({
      ...scale.body,
      color: alpineLightTheme.textSecondary,
    });
  });

  it.each([
    ['light', alpineLightTheme],
    ['dark', alpineDarkTheme],
  ] as const)('keeps ☰ and ⋮ floating over the photo in the %s theme (theme-split D1)', async (scheme, theme) => {
    mockScheme = scheme;
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    for (const name of [MENU, 'Opcje podróży']) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveStyle({ backgroundColor: theme.surfaceElevated });
      expect(within(button).getByTestId('hero-icon-button-icon', { includeHiddenElements: true }).props.stroke).toBe(theme.icon);
    }
  });

  it('has no pinned "Utwórz podróż" any more: a new trip starts from the side panel (trips-drawer D4)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    expect(screen.queryByRole('button', { name: 'Utwórz podróż' })).toBeNull();
    expect(screen.queryByTestId('home-action')).toBeNull();
  });

  it('uses explicit dark status bar on the empty home screen in Light mode (D32)', async () => {
    mockCurrent = () => Promise.resolve(null);
    await renderHome();
    await screen.findByTestId('trips-screen');
    expect(mockStatusBarStyle).toBe('dark');
  });

  it('uses a light status bar over the hero, and switches to explicit theme style when another screen opens on top (D32)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    expect(mockStatusBarStyle).toBe('light');
    // The home screen stays mounted under the wizard; its status bar must explicitly match Light mode.
    await act(async () => router.push('/trips/new'));
    expect(mockStatusBarStyle).toBe('dark');
  });

  it('switches the status bar from light to dark in Light mode when scrolled past TripHero and back when returning to top (D32)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    expect(mockStatusBarStyle).toBe('light');

    const scroll = screen.getByTestId('home-scroll');
    // Still over the dark hero photo.
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 80 } } });
    expect(mockStatusBarStyle).toBe('light');

    // Scrolled past TripHero so the overlapping light sheet sits under the status bar.
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 600 } } });
    expect(mockStatusBarStyle).toBe('dark');

    // Scrolled back over the dark hero photo.
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    expect(mockStatusBarStyle).toBe('light');
  });

  it('keeps the status bar light in Dark mode even when scrolled past TripHero (D32)', async () => {
    mockScheme = 'dark';
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    expect(mockStatusBarStyle).toBe('light');

    await fireEvent.scroll(screen.getByTestId('home-scroll'), { nativeEvent: { contentOffset: { x: 0, y: 600 } } });
    expect(mockStatusBarStyle).toBe('light');
  });

  it('switches the status bar to dark in Light mode when switching away from Home to another tab (D32)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderRouter({
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/(tabs)/_layout': TabsLayout,
      '(drawer)/(tabs)/index': HomeScreen,
      '(drawer)/(tabs)/expenses': () => null,
      '(drawer)/(tabs)/plan': () => null,
      '(drawer)/(tabs)/profile': () => null,
      'trips/new/index': () => null,
    });
    await screen.findByTestId('home-screen');
    expect(mockStatusBarStyle).toBe('light');

    await act(async () => router.navigate('/expenses'));
    await waitFor(() => expect(mockStatusBarStyle).toBe('dark'));

    await act(async () => router.navigate('/'));
    await waitFor(() => expect(mockStatusBarStyle).toBe('light'));
  });

  it('measures a layover from the stored instants, also in the hour repeated when clocks go back', async () => {
    // Lands in Warsaw at the first 02:30 (CEST), leaves at the second 02:45 (CET): 1 h 15 min, not 15 min.
    const trip = overview();
    trip.segments = [
      segment('outbound', 0, ['LHR', '2026-10-24T23:00:00+01:00', 'Europe/London'], ['WAW', '2026-10-25T02:30:00+02:00', 'Europe/Warsaw']),
      segment('outbound', 1, ['WAW', '2026-10-25T02:45:00+01:00', 'Europe/Warsaw'], ['BKK', '2026-10-25T20:00:00+07:00', 'Asia/Bangkok']),
      segment('return', 0, ['BKK', '2026-11-15T09:00:00+07:00', 'Asia/Bangkok'], ['WAW', '2026-11-15T17:00:00+01:00', 'Europe/Warsaw']),
    ];
    mockCurrent = () => Promise.resolve(trip);
    await renderHome();
    const flights = within(await screen.findByTestId('home-flights'));
    expect(flights.getByText('1 godz. 15 min przesiadki w WAW')).toBeTruthy();
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const flights = within(await screen.findByTestId('home-flights'));
    expect(flights.getByRole('header', { name: 'Flights' })).toBeTruthy();
    expect(within(screen.getByTestId('home-travellers')).getByRole('header', { name: 'Travellers · 3 people' })).toBeTruthy();
    expect(within(screen.getByTestId('home-metrics')).getByText('Duration')).toBeTruthy();
  });

  it('shows and announces an error, with a retry that loads again', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    jest.useFakeTimers({ advanceTimers: true });
    let fail = true;
    mockCurrent = () => (fail ? Promise.reject(new Error('offline')) : Promise.resolve(overview()));
    await renderHome();
    // TanStack Query retries before giving up.
    await act(async () => {
      await jest.runAllTimersAsync();
    });
    expect(await screen.findByText('Nie udało się wczytać podróży.')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Nie udało się wczytać podróży.');
    // The error state keeps its way to create a trip (trips-drawer A6).
    expect(screen.getByRole('button', { name: 'Utwórz podróż' })).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(await screen.findByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
  });
});

describe('Home screen — spend chart on the budget card (trip-spend-chart A3, A4, A7, A8)', () => {
  // The line draws days up to today, so "today" is fixed inside the trip (11-03 .. 11-15).
  beforeEach(() => {
    jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-11-10T12:00:00Z') });
  });
  afterEach(() => {
    jest.useRealTimers();
  });
  const FRIEND = '5d8f6a0e-2b1c-4e7d-9f3a-8c4b1e6d2a09';
  const money = (amountMinor: number) => formatMoney({ amountMinor, currency: 'THB' }, 'pl');
  const expense = (memberId: string | null, amountMinor: number, extra: Partial<LocalExpense> = {}): LocalExpense => ({
    id: id(),
    tripId: TRIP_ID,
    memberId,
    name: 'Kolacja',
    amount: { amountMinor, currency: 'THB' },
    category: 'food',
    spentOn: '2026-11-03',
    createdAt: '2026-11-03T10:00:00.000Z',
    updatedAt: '2026-11-03T10:00:00.000Z',
    deletedAt: null,
    syncStatus: 'synced',
    attempts: 0,
    ...extra,
  });
  // The signed-in user is a linked friend: someone else owns the trip and the first member row is theirs.
  const asFriend = (): TripOverview => {
    const base = overview({ ownerId: FRIEND });
    return { ...base, members: [{ ...base.members[0], userId: LOCAL_PROFILE_ID, dailyBudgetMinor: 100000 }, base.members[1]] };
  };
  const withExpenses = (list: LocalExpense[]) => {
    mockExpensesResult = { data: list, isPending: false, isError: false, status: 'success' };
  };
  const card = async () => within(await screen.findByTestId('home-budget'));
  const renderWithExpensesTab = () =>
    renderRouter({
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/(tabs)/_layout': TabsLayout,
      '(drawer)/(tabs)/index': HomeScreen,
      '(drawer)/(tabs)/expenses': () => null,
    });
  const layOut = async () =>
    fireEvent(await screen.findByTestId('trip-spend-chart-frame'), 'layout', { nativeEvent: { layout: { width: 300, height: 0 } } });

  it("shows the organizer's own chart: a button with spent, left and the pool", async () => {
    const trip = overview();
    withExpenses([expense(null, 120000), expense(null, 30000, { deletedAt: '2026-11-04T10:00:00.000Z' }), expense(trip.members[0].id, 999)]);
    mockCurrent = () => Promise.resolve(trip);
    await renderHome();
    const budget = await card();
    const chart = await budget.findByRole('button', { name: 'Pokaż budżet' });
    expect(chart.props.accessibilityValue.text).toBe(`Wydałem ${money(120000)}, zostało ${money(3780000)}, z ${money(3900000)}`);
    expect(budget.queryByText('Nie masz jeszcze wydatków')).toBeNull();
  });

  it("shows a linked friend their own amounts, not the organizer's or the others'", async () => {
    const trip = asFriend();
    withExpenses([expense(null, 500000), expense(trip.members[0].id, 20000), expense(trip.members[1].id, 777)]);
    mockCurrent = () => Promise.resolve(trip);
    await renderHome();
    const chart = await (await card()).findByRole('button', { name: 'Pokaż budżet' });
    expect(chart.props.accessibilityValue.text).toBe(`Wydałem ${money(20000)}, zostało ${money(1280000)}, z ${money(1300000)}`);
  });

  it.each([
    ['line', 'line-chart'],
    ['bar', 'bar-chart'],
    ['donut', 'pie-chart'],
  ] as const)('draws the %s variant chosen in Settings', async (style, testID) => {
    mockChartStyle = style;
    withExpenses([expense(null, 120000)]);
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await layOut();
    expect(screen.getByTestId(testID, { includeHiddenElements: true })).toBeTruthy();
  });

  it('reads the chart style again when Home regains focus, as Home stays mounted under the tabs', async () => {
    withExpenses([expense(null, 120000)]);
    mockCurrent = () => Promise.resolve(overview());
    const app = await renderWithExpensesTab();
    await layOut();
    expect(screen.getByTestId('line-chart', { includeHiddenElements: true })).toBeTruthy();
    await act(async () => router.navigate('/expenses'));
    expect(app.getPathname()).toBe('/expenses');
    mockChartStyle = 'bar'; // chosen in Settings meanwhile
    await act(async () => router.navigate('/'));
    expect(await screen.findByTestId('bar-chart', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('line-chart', { includeHiddenElements: true })).toBeNull();
  });

  it('reads the chart style again after Settings, a screen above the drawer that leaves Home focused in its tabs', async () => {
    withExpenses([expense(null, 120000)]);
    mockCurrent = () => Promise.resolve(overview());
    const app = await renderRouter({
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/(tabs)/_layout': TabsLayout,
      '(drawer)/(tabs)/index': HomeScreen,
      settings: () => null,
    });
    await layOut();
    expect(screen.getByTestId('line-chart', { includeHiddenElements: true })).toBeTruthy();
    await act(async () => router.push('/settings'));
    expect(app.getPathname()).toBe('/settings');
    mockChartStyle = 'bar'; // chosen in Settings
    await act(async () => router.back());
    expect(await screen.findByTestId('bar-chart', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('line-chart', { includeHiddenElements: true })).toBeNull();
  });

  it('moves "today" on when the app returns to the foreground after midnight, as Home stays mounted', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() } as never;
    });
    withExpenses([expense(null, 120000)]);
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await layOut();
    const days = () => screen.getByTestId('line-chart', { includeHiddenElements: true }).props.accessibilityLabel;
    expect(days()).toBe('8'); // 11-03 .. 11-10
    jest.setSystemTime(new Date('2026-11-11T12:00:00Z'));
    await act(async () => listeners.forEach((listener) => listener('active')));
    expect(days()).toBe('9');
  });

  it('moves "today" on when Home regains focus after midnight (fake clock set in beforeEach)', async () => {
    withExpenses([expense(null, 120000)]);
    mockCurrent = () => Promise.resolve(overview());
    await renderWithExpensesTab();
    await layOut();
    const days = () => screen.getByTestId('line-chart', { includeHiddenElements: true }).props.accessibilityLabel;
    expect(days()).toBe('8'); // 11-03 .. 11-10
    await act(async () => router.navigate('/expenses'));
    jest.setSystemTime(new Date('2026-11-11T12:00:00Z')); // midnight passes while Home is in the background
    await act(async () => router.navigate('/'));
    await waitFor(() => expect(days()).toBe('9'));
  });

  it('opens the Budżet tab when the chart is tapped (A7)', async () => {
    withExpenses([expense(null, 120000)]);
    mockCurrent = () => Promise.resolve(overview());
    const app = await renderWithExpensesTab();
    await fireEvent.press(await (await card()).findByRole('button', { name: 'Pokaż budżet' }));
    expect(app.getPathname()).toBe('/expenses');
  });

  it("with no expenses of their own: no chart, a hint and the budget for the trip (A4); others' expenses do not count", async () => {
    const trip = overview();
    withExpenses([expense(trip.members[0].id, 20000), expense(null, 30000, { deletedAt: '2026-11-04T10:00:00.000Z' })]);
    mockCurrent = () => Promise.resolve(trip);
    await renderHome();
    const budget = await card();
    expect(await budget.findByText('Nie masz jeszcze wydatków')).toBeTruthy();
    expect(budget.getByText(`Twój budżet: ${money(3900000)} na wyjazd`)).toBeTruthy();
    expect(budget.queryByRole('button', { name: 'Pokaż budżet' })).toBeNull();
  });

  it("shows a linked friend's empty state with their own budget (1000 x 13 days)", async () => {
    withExpenses([expense(null, 500000)]);
    mockCurrent = () => Promise.resolve(asFriend());
    await renderHome();
    const budget = await card();
    expect(await budget.findByText('Nie masz jeszcze wydatków')).toBeTruthy();
    expect(budget.getByText(`Twój budżet: ${money(1300000)} na wyjazd`)).toBeTruthy();
  });

  it('shows the empty state when a linked friend has no member row of their own', async () => {
    withExpenses([expense(null, 500000)]);
    mockCurrent = () => Promise.resolve(overview({ ownerId: FRIEND }));
    await renderHome();
    const budget = await card();
    expect(await budget.findByText('Nie masz jeszcze wydatków')).toBeTruthy();
    expect(budget.queryByRole('button', { name: 'Pokaż budżet' })).toBeNull();
  });

  it('shows a busy skeleton while the expenses load', async () => {
    mockExpensesResult = { data: undefined, isPending: true, isError: false, status: 'pending' };
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const budget = await card();
    const loading = budget.getByTestId('home-budget-loading');
    expect(loading.props.accessibilityLabel).toBe('Wczytywanie podróży');
    expect(loading).toBeBusy();
    expect(budget.queryByRole('button', { name: 'Pokaż budżet' })).toBeNull();
  });

  it('shows an error with a retry that loads the expenses again', async () => {
    const refetch = jest.fn();
    mockExpensesResult = { data: undefined, isPending: false, isError: true, status: 'error', refetch };
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const budget = await card();
    expect(await budget.findByText('Nie udało się wczytać wydatków.')).toBeTruthy();
    await fireEvent.press(budget.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('keeps "Zmień" for the owner', async () => {
    withExpenses([expense(null, 120000)]);
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect((await card()).getByRole('button', { name: 'Zmień budżet' })).toBeTruthy();
  });

  it('gives a linked friend no "Zmień"', async () => {
    const trip = asFriend();
    withExpenses([expense(trip.members[0].id, 20000)]);
    mockCurrent = () => Promise.resolve(trip);
    await renderHome();
    const budget = await card();
    await budget.findByRole('button', { name: 'Pokaż budżet' });
    expect(budget.queryByRole('button', { name: 'Zmień budżet' })).toBeNull();
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    withExpenses([]);
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const budget = await card();
    expect(await budget.findByText('You have no expenses yet')).toBeTruthy();
    expect(budget.getByText(`Your budget: ${formatMoney({ amountMinor: 3900000, currency: 'THB' }, 'en')} for the trip`)).toBeTruthy();
  });
});

describe('Home screen — changing the budget (trips-supabase D5, D10–D13)', () => {
  async function openSheet() {
    const budget = within(await screen.findByTestId('home-budget'));
    await fireEvent.press(budget.getByRole('button', { name: 'Zmień budżet' }));
  }

  it('opens a sheet with the current amount per person in the trip\'s currency', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openSheet();
    expect(screen.getByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toBeTruthy();
    expect(screen.getByText('Bez lotów: noclegi, jedzenie, atrakcje, transport na miejscu. Czego nie wydasz danego dnia, przechodzi na następny.')).toHaveStyle({
      ...alpineTokens.typography.scale.body,
      color: alpineLightTheme.textSecondary,
    });
    expect(screen.getByLabelText('Kwota dziennie na osobę').props.value).toBe('3000');
    expect(within(screen.getByTestId('amount-field-box')).getByText('THB')).toBeTruthy();
  });

  it('asks "Ile chcesz wydać dziennie?" on a solo trip', async () => {
    mockCurrent = () => Promise.resolve({ ...overview({ travellerCount: 1 }), members: [] });
    await renderHome();
    await openSheet();
    expect(screen.getByRole('header', { name: 'Ile chcesz wydać dziennie?' })).toBeTruthy();
    expect(screen.getByLabelText('Kwota dziennie')).toBeTruthy();
  });

  it.each([
    ['0', 'Kwota musi być większa od zera'],
    ['', 'Wpisz kwotę'],
    ['dużo', 'Wpisz kwotę liczbą, np. 2500 lub 2500,50'],
  ])('does not save "%s" and says why', async (typed, message) => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openSheet();
    await fireEvent.changeText(screen.getByLabelText('Kwota dziennie na osobę'), typed);
    await fireEvent.press(screen.getByRole('button', { name: 'Zapisz' }));
    expect(screen.getByText(message)).toBeTruthy();
    expect(mockSetBudget).not.toHaveBeenCalled();
  });

  it('saves the new amount on the device, closes, and shows it on the card', async () => {
    let amountMinor = 300000;
    mockCurrent = () => {
      const base = overview({ dailyBudget: { amountMinor, currency: 'THB' } });
      return Promise.resolve({ ...base, members: base.members.map((member) => ({ ...member, dailyBudgetMinor: amountMinor })) });
    };
    mockSetBudget.mockImplementation(async (_trip, next) => {
      amountMinor = next.organizerDailyMinor;
      mockSyncStatus = 'pending';
    });
    await renderHome();
    await openSheet();
    await fireEvent.changeText(screen.getByLabelText('Kwota dziennie na osobę'), '2500,50');
    await fireEvent.press(screen.getByRole('button', { name: 'Zapisz' }));

    expect(mockSetBudget).toHaveBeenCalledWith(expect.objectContaining({ id: TRIP_ID, baseCurrency: 'THB' }), { organizerDailyMinor: 250050, members: [{ memberId: expect.any(String), dailyMinor: 250050 }, { memberId: expect.any(String), dailyMinor: 250050 }] });
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toBeNull()); // the closing sheet first plays its exit slide
    const budget = within(screen.getByTestId('home-budget'));
    expect(await budget.findByText(`Twój budżet: ${formatMoney({ amountMinor: 250050 * 13, currency: 'THB' }, 'pl')} na wyjazd`)).toBeTruthy();
    expect(budget.getByText('Czeka na wysłanie')).toBeTruthy();
    expect(mockSyncBudgets).toHaveBeenCalled();
  });

  it('closes right after saving on the device, without waiting for Supabase (weak connection)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openSheet();
    // From now on reading the trip never answers, like a request hanging on a captive portal.
    mockCurrent = () => new Promise(() => {});
    await fireEvent.changeText(screen.getByLabelText('Kwota dziennie na osobę'), '2500');
    await fireEvent.press(screen.getByRole('button', { name: 'Zapisz' }));
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toBeNull()); // the closing sheet first plays its exit slide
    expect(mockSyncBudgets).toHaveBeenCalled();
  });

  it('keeps the sheet open with an error when saving on the device fails', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    mockCurrent = () => Promise.resolve(overview());
    mockSetBudget.mockRejectedValue(new Error('disk full'));
    await renderHome();
    await openSheet();
    await fireEvent.changeText(screen.getByLabelText('Kwota dziennie na osobę'), '2500');
    await fireEvent.press(screen.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Nie udało się zapisać. Spróbuj ponownie.')).toHaveStyle({
      ...alpineTokens.typography.scale.caption,
      color: alpineTokens.semantic.error.light,
    });
    expect(announce).toHaveBeenCalledWith('Nie udało się zapisać. Spróbuj ponownie.');
    expect(screen.getByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toBeTruthy();
  });

  it('closes without saving from the backdrop', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openSheet();
    // The sheet's backdrop; the side panel's scrim has the same label (hidden on a device while the panel is closed).
    await fireEvent.press(within(screen.getByTestId('bottom-sheet-modal')).getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toBeNull()); // the closing sheet first plays its exit slide
    expect(mockSetBudget).not.toHaveBeenCalled();
  });

  it('shows a waiting change on the card', async () => {
    mockSyncStatus = 'pending';
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect(within(await screen.findByTestId('home-budget')).getByText('Czeka na wysłanie')).toBeTruthy();
  });

  it('shows a failed change with a retry that sends it again', async () => {
    mockSyncStatus = 'failed';
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const budget = within(await screen.findByTestId('home-budget'));
    expect(budget.getByText('Nie udało się wysłać')).toBeTruthy();
    mockSyncBudgets.mockClear();
    await fireEvent.press(budget.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(mockSyncBudgets).toHaveBeenCalled();
  });

  it('shows nothing extra once the budget is synced', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const budget = within(await screen.findByTestId('home-budget'));
    expect(budget.queryByText('Czeka na wysłanie')).toBeNull();
    expect(budget.queryByText('Nie udało się wysłać')).toBeNull();
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const budget = within(await screen.findByTestId('home-budget'));
    await fireEvent.press(budget.getByRole('button', { name: 'Change budget' }));
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });
});

describe('Home screen — offline (D6, D11)', () => {
  it('shows the trip from the device copy with the offline banner pinned at the bottom', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    mockFromCache = true;
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect(await screen.findByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    const action = within(screen.getByTestId('home-action'));
    expect(action.getByText('Jesteś offline. Zmiany zapiszą się po połączeniu.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Utwórz podróż' })).toBeNull();
  });

  it('keeps the offline banner in the centred content column (tablets, §18)', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect(await screen.findByTestId('home-action')).toHaveStyle({ maxWidth: tokens.layout.maxContentWidth, alignSelf: 'center' });
  });

  it('still draws the budget chart offline, from the local expenses', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    mockExpensesResult = {
      data: [{ id: id(), tripId: TRIP_ID, memberId: null, name: 'Kolacja', amount: { amountMinor: 120000, currency: 'THB' }, category: 'food', spentOn: '2026-11-03', createdAt: '2026-11-03T10:00:00.000Z', updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, syncStatus: 'pending', attempts: 0 }],
      isPending: false,
      isError: false,
      status: 'success',
    };
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    const chart = await within(await screen.findByTestId('home-budget')).findByRole('button', { name: 'Pokaż budżet' });
    expect(chart.props.accessibilityValue.text).toContain('Wydałem');
    expect(within(screen.getByTestId('home-action')).getByText('Jesteś offline. Zmiany zapiszą się po połączeniu.')).toBeTruthy();
  });

  it('still lets the budget be changed offline', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await fireEvent.press(within(await screen.findByTestId('home-budget')).getByRole('button', { name: 'Zmień budżet' }));
    await fireEvent.changeText(screen.getByLabelText('Kwota dziennie na osobę'), '2500');
    await fireEvent.press(screen.getByRole('button', { name: 'Zapisz' }));
    expect(mockSetBudget).toHaveBeenCalledWith(expect.objectContaining({ id: TRIP_ID }), { organizerDailyMinor: 250000, members: [{ memberId: expect.any(String), dailyMinor: 250000 }, { memberId: expect.any(String), dailyMinor: 250000 }] });
  });

  it('shows the banner on the empty screen too', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await renderHome();
    expect(await screen.findByText('Czas zaplanować coś dobrego')).toBeTruthy();
    expect(screen.getByText('Jesteś offline. Zmiany zapiszą się po połączeniu.')).toBeTruthy();
  });

  it('shows the banner on the error screen (offline, no copy on the device)', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    setNetwork({ isConnected: false, isInternetReachable: false });
    mockCurrent = () => Promise.reject(new Error('Network request failed'));
    await renderHome();
    await act(async () => {
      await jest.runAllTimersAsync();
    });
    expect(await screen.findByText('Nie udało się wczytać podróży.')).toBeTruthy();
    expect(screen.getByText('Jesteś offline. Zmiany zapiszą się po połączeniu.')).toBeTruthy();
  });

  it('has no banner online', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });
});

describe('Home screen — menu button (trips-drawer P5)', () => {
  async function failToLoad() {
    jest.useFakeTimers({ advanceTimers: true });
    mockCurrent = () => Promise.reject(new Error('offline'));
    const rendered = await renderHome();
    // TanStack Query retries before giving up.
    await act(async () => {
      await jest.runAllTimersAsync();
    });
    await screen.findByText('Nie udało się wczytać podróży.');
    return { rendered };
  }

  async function showState(state: 'loading' | 'empty' | 'error' | 'trip') {
    if (state === 'error') return failToLoad();
    mockCurrent = state === 'loading' ? () => new Promise(() => {}) : () => Promise.resolve(state === 'trip' ? overview() : null);
    const rendered = await renderHome();
    if (state === 'empty') await screen.findByText('Czas zaplanować coś dobrego');
    if (state === 'trip') await screen.findByTestId('home-screen');
    return { rendered };
  }

  it.each(['loading', 'empty', 'error', 'trip'] as const)('opens the side panel from the %s state', async (state) => {
    const { rendered } = await showState(state);
    expect(drawerStatus(rendered)).toBe('closed');
    await fireEvent.press(screen.getByRole('button', { name: MENU }));
    expect(drawerStatus(rendered)).toBe('open');
  });

  it('stays pinned over the photo: it does not scroll away with the trip', async () => {
    await showState('trip');
    expect(screen.getByRole('button', { name: MENU })).toHaveStyle({ backgroundColor: alpineLightTheme.surfaceElevated });
    expect(within(screen.getByTestId('home-scroll')).queryByRole('button', { name: MENU })).toBeNull();
  });

  it('is there over the skeleton while the trip loads (§10.18)', async () => {
    await showState('loading');
    expect(screen.getByRole('button', { name: MENU })).toHaveStyle({ backgroundColor: alpineLightTheme.surfaceElevated });
  });

  it('comes first for screen readers, before the trip (§15 focus order: navigation first)', async () => {
    await showState('trip');
    const labels = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
    expect(labels[0]).toBe(MENU);
    expect(labels).toContain('Zmień budżet');
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    await showState('trip');
    expect(screen.getByRole('button', { name: 'Open trips list' })).toBeTruthy();
  });
});

describe('Home screen — trip menu ⋮ (trip-edit-menu D3, D4, D6, D8, D15)', () => {
  const OPEN = 'Opcje podróży';
  // The newest sheet: a sheet that just closed stays in the tree during its exit slide, and the menu is rendered first.
  const sheet = () => within(screen.getAllByTestId('bottom-sheet').at(-1)!);

  async function openMenu() {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    await fireEvent.press(screen.getByRole('button', { name: OPEN }));
  }

  it('shows the button on the trip view, pinned top right like the side panel button, second for screen readers', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    expect(screen.getByRole('button', { name: OPEN })).toHaveStyle({ backgroundColor: alpineLightTheme.surfaceElevated });
    expect(within(screen.getByTestId('home-scroll')).queryByRole('button', { name: OPEN })).toBeNull();
    // The mirror image of ☰ (D4): same top, the same side inset, but on the right.
    const menu = screen.getByRole('button', { name: MENU }).parent;
    const options = screen.getByRole('button', { name: OPEN }).parent;
    expect(options).toHaveStyle({ position: 'absolute', right: alpineTokens.spacing[4] });
    expect(menu).toHaveStyle({ position: 'absolute', left: alpineTokens.spacing[4] });
    expect(StyleSheet.flatten(options?.props.style).top).toBe(StyleSheet.flatten(menu?.props.style).top);
    expect(StyleSheet.flatten(options?.props.style).top).toBeGreaterThanOrEqual(alpineTokens.spacing[2]);
    expect(StyleSheet.flatten(options?.props.style).left).toBeUndefined();
    const labels = screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
    expect(labels.slice(0, 2)).toEqual([MENU, OPEN]);
  });

  it.each(['loading', 'empty', 'error'] as const)('has no button in the %s state (A1)', async (state) => {
    if (state === 'error') {
      jest.useFakeTimers({ advanceTimers: true });
      mockCurrent = () => Promise.reject(new Error('offline'));
      await renderHome();
      await act(async () => {
        await jest.runAllTimersAsync();
      });
      await screen.findByText('Nie udało się wczytać podróży.');
    } else {
      mockCurrent = state === 'loading' ? () => new Promise(() => {}) : () => Promise.resolve(null);
      await renderHome();
      if (state === 'empty') await screen.findByText('Czas zaplanować coś dobrego');
    }
    expect(screen.queryByRole('button', { name: OPEN })).toBeNull();
  });

  it('opens a sheet with name and photo, budget and delete, and nothing about trip photos (D6)', async () => {
    await openMenu();
    expect(sheet().getByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    expect(sheet().getByRole('button', { name: 'Nazwa i zdjęcie' })).toBeTruthy();
    expect(sheet().getByRole('button', { name: 'Zmień budżet' })).toBeTruthy();
    expect(sheet().getByRole('button', { name: 'Usuń podróż' })).toBeTruthy();
    expect(screen.queryByText(/zdjęcia podróży/i)).toBeNull();
  });

  it('closes from the backdrop', async () => {
    await openMenu();
    await fireEvent.press(within(screen.getByTestId('bottom-sheet-modal')).getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.getAllByRole('header', { name: 'Warsaw → Bangkok' })).toHaveLength(1)); // only the hero: the menu has slid out
  });

  it('"Zmień budżet" closes the menu and opens the budget sheet (A6)', async () => {
    await openMenu();
    await fireEvent.press(sheet().getByRole('button', { name: 'Zmień budżet' }));
    await waitFor(() => expect(screen.getAllByRole('header', { name: 'Warsaw → Bangkok' })).toHaveLength(1)); // only the hero: the menu has slid out
    expect(screen.getByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('bottom-sheet')).toHaveLength(1));
  });

  it('keeps the budget section\'s own button working (A7)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await fireEvent.press(within(await screen.findByTestId('home-budget')).getByRole('button', { name: 'Zmień budżet' }));
    expect(screen.getByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toBeTruthy();
    expect(screen.getAllByRole('header', { name: 'Warsaw → Bangkok' })).toHaveLength(1); // only the hero: the menu is closed
  });

  // Step 7 replaced the interim "Usuń podróż closes the menu (its sheet comes in a later step)" (step 5, kept by step 6):
  // the plan gives the delete row its confirmation sheet (D7); the whole flow is in "deleting the trip" below.
  it('online: "Usuń podróż" closes the menu and opens the confirmation (D7)', async () => {
    await openMenu();
    await fireEvent.press(sheet().getByRole('button', { name: 'Usuń podróż' }));
    await waitFor(() => expect(screen.getAllByRole('header', { name: 'Warsaw → Bangkok' })).toHaveLength(1)); // only the hero: the menu has slid out
    expect(screen.getByRole('header', { name: 'Usunąć podróż „Warsaw → Bangkok”?' })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('bottom-sheet')).toHaveLength(1));
  });

  it('online: "Nazwa i zdjęcie" closes the menu and opens the details sheet with the current name (step 6)', async () => {
    await openMenu();
    await fireEvent.press(sheet().getByRole('button', { name: 'Nazwa i zdjęcie' }));
    await waitFor(() => expect(screen.getAllByRole('header', { name: 'Warsaw → Bangkok' })).toHaveLength(1)); // only the hero: the menu has slid out
    expect(screen.getByRole('header', { name: 'Nazwa i zdjęcie' })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('bottom-sheet')).toHaveLength(1));
    expect(screen.getByLabelText('Nazwa podróży').props.value).toBe('Warsaw → Bangkok');
  });

  it('saving a new name closes the details sheet and the hero shows it (step 6)', async () => {
    let name = 'Warsaw → Bangkok';
    mockCurrent = () => Promise.resolve(overview({ name }));
    mockUpdateDetails.mockImplementation(async (_tripId, input) => {
      name = input.name;
    });
    await renderHome();
    await screen.findByTestId('home-screen');
    await fireEvent.press(screen.getByRole('button', { name: OPEN }));
    await fireEvent.press(sheet().getByRole('button', { name: 'Nazwa i zdjęcie' }));
    await fireEvent.changeText(screen.getByLabelText('Nazwa podróży'), '  Bangkok z Kasią ');
    await fireEvent.press(sheet().getByRole('button', { name: 'Zapisz' }));

    expect(mockUpdateDetails).toHaveBeenCalledWith(TRIP_ID, { name: 'Bangkok z Kasią', coverImageUri: 'preset:auckland' }); // the trip's own cover goes back unchanged
    expect(await screen.findByRole('header', { name: 'Bangkok z Kasią' })).toBeTruthy();
    expect(screen.queryByTestId('bottom-sheet')).toBeNull();
  });

  it('online: no offline hint', async () => {
    await openMenu();
    expect(screen.queryByText('Bez internetu nie zmienisz nazwy ani nie usuniesz podróży.')).toBeNull();
    expect(sheet().getByRole('button', { name: 'Nazwa i zdjęcie' })).toBeEnabled();
    expect(sheet().getByRole('button', { name: 'Usuń podróż' })).toBeEnabled();
  });

  it('offline: name and delete are disabled with the hint, budget stays enabled and opens its sheet (D5, D8)', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await openMenu();
    expect(sheet().getByRole('button', { name: 'Nazwa i zdjęcie' })).toBeDisabled();
    expect(sheet().getByRole('button', { name: 'Usuń podróż' })).toBeDisabled();
    expect(screen.getByText('Bez internetu nie zmienisz nazwy ani nie usuniesz podróży.')).toBeTruthy();
    expect(sheet().getByRole('button', { name: 'Zmień budżet' })).toBeEnabled();
    await fireEvent.press(sheet().getByRole('button', { name: 'Zmień budżet' }));
    expect(screen.getByRole('header', { name: 'Ile każdy może wydać dziennie?' })).toBeTruthy();
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    await fireEvent.press(screen.getByRole('button', { name: 'Trip options' }));
    expect(sheet().getByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    expect(sheet().getByRole('button', { name: 'Name and photo' })).toBeTruthy();
    expect(sheet().getByRole('button', { name: 'Delete trip' })).toBeTruthy();
  });
});

describe('Home screen — sheets stay mounted while they slide out (ui-design-audit-fixes 2f)', () => {
  const MENU = 'Warsaw → Bangkok';
  const sheets: { name: string; open: string | null; header: string }[] = [
    { name: 'TripMenuSheet', open: null, header: MENU },
    { name: 'TripDetailsSheet', open: 'Nazwa i zdjęcie', header: 'Nazwa i zdjęcie' },
    { name: 'BudgetSheet', open: 'Zmień budżet', header: 'Ile każdy może wydać dziennie?' },
    { name: 'DeleteTripSheet', open: 'Usuń podróż', header: 'Usunąć podróż „Warsaw → Bangkok”?' },
  ];
  // Holds every withTiming callback, so a slide-out stays "in flight" until the test finishes it.
  function holdAnimations() {
    const pending: (((finished?: boolean) => void) | undefined)[] = [];
    const spy = jest.spyOn(Reanimated, 'withTiming').mockImplementation((toValue, _config, done) => {
      pending.push(done);
      return toValue;
    });
    return { finish: () => act(async () => pending.forEach((done) => done?.(true))), restore: () => spy.mockRestore() };
  }
  const newest = () => within(screen.getAllByTestId('bottom-sheet').at(-1)!);

  async function openFromMenu(row: string | null) {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await fireEvent.press(await screen.findByRole('button', { name: 'Opcje podróży' }));
    if (row) {
      await fireEvent.press(newest().getByRole('button', { name: row }));
      await waitFor(() => expect(screen.getAllByTestId('bottom-sheet')).toHaveLength(1));
    }
  }

  it.each(sheets)('$name stays in the tree after its close button until the exit slide ends', async ({ open, header }) => {
    await openFromMenu(open);
    const held = holdAnimations();
    await fireEvent.press(newest().getByRole('button', { name: 'Zamknij' }));
    expect(newest().getByRole('header', { name: header })).toBeTruthy();
    await held.finish();
    await waitFor(() => expect(screen.queryByTestId('bottom-sheet')).toBeNull());
    held.restore();
  });

  it('FlightLegsSheet stays in the tree after its close button until the exit slide ends', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await fireEvent.press(await screen.findByTestId('home-flights'));
    const held = holdAnimations();
    await fireEvent.press(newest().getByRole('button', { name: 'Zamknij' }));
    expect(screen.getByTestId('flight-leg-outbound-0')).toBeTruthy();
    await held.finish();
    await waitFor(() => expect(screen.queryByTestId('flight-leg-outbound-0')).toBeNull());
    held.restore();
  });

  it.each(sheets.slice(1))('the menu slides out while $name opens', async ({ open, header }) => {
    await openFromMenu(null);
    const held = holdAnimations();
    await fireEvent.press(newest().getByRole('button', { name: open! }));
    expect(screen.getAllByRole('header', { name: MENU })).toHaveLength(2); // the hero and the menu sliding out
    expect(newest().getByRole('header', { name: header })).toBeTruthy();
    await held.finish();
    await waitFor(() => expect(screen.getAllByRole('header', { name: MENU })).toHaveLength(1));
    expect(screen.getAllByTestId('bottom-sheet')).toHaveLength(1);
    held.restore();
  });
});

describe('Home screen — deleting the trip (trip-edit-menu D7, D8, D9, D11, D19)', () => {
  const OPEN = 'Opcje podróży';
  const OTHER_ID = '5d8f6a0e-2b1c-4e7d-9f3a-8c4b1e6d2a02';
  const SNACKBAR = 'Podróż usunięta.';
  // The newest sheet: a sheet that just closed stays in the tree during its exit slide, and the menu is rendered first.
  const sheet = () => within(screen.getAllByTestId('bottom-sheet').at(-1)!);
  const other = () => overview({ id: OTHER_ID, name: 'Kraków → Rome' });

  async function openConfirmation(name = 'Warsaw → Bangkok') {
    await fireEvent.press(await screen.findByRole('button', { name: OPEN }));
    await waitFor(() => expect(screen.getAllByTestId('bottom-sheet')).toHaveLength(1)); // a previous delete sheet has slid out
    await fireEvent.press(sheet().getByRole('button', { name: 'Usuń podróż' }));
    expect(screen.getByRole('header', { name: `Usunąć podróż „${name}”?` })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('bottom-sheet')).toHaveLength(1)); // the menu has slid out
  }
  const confirm = () => fireEvent.press(sheet().getByRole('button', { name: 'Usuń podróż' }));
  // The server keeps the trips that are left: once the delete has run, `current` answers with `next` (null = none left).
  const deletingLeaves = (next: (() => TripOverview) | null) =>
    mockDelete.mockImplementation(async () => {
      mockCurrent = () => Promise.resolve(next ? next() : null);
    });

  it('says that the photos go too (trip-photos P7)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openConfirmation();
    expect(sheet().getByText('Znikną loty, uczestnicy, budżet i zdjęcia. Tego nie da się cofnąć.')).toBeTruthy();
  });

  it('"Anuluj" keeps the trip: nothing is deleted, no snackbar', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openConfirmation();
    await fireEvent.press(sheet().getByRole('button', { name: 'Anuluj' }));
    expect(mockDelete).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('bottom-sheet')).toBeNull()); // the closing sheet first plays its exit slide
    expect(screen.getByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    expect(screen.queryByText(SNACKBAR)).toBeNull();
  });

  it('shows the default trip and the snackbar after a delete, though the trip view unmounted meanwhile', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openConfirmation();
    // The next trip takes a moment to load: the home screen goes to its skeleton, so CurrentTrip (and the sheet) unmount
    // before the delete settles. The message must not depend on a callback of the unmounted sheet (TanStack Query v5
    // skips per-call `mutate` callbacks then).
    let load: () => void = () => {};
    mockDelete.mockImplementation(async () => {
      mockCurrent = () => new Promise((resolve) => (load = () => resolve(other())));
    });
    await confirm();
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockDelete).toHaveBeenCalledWith(TRIP_ID);
    expect(await screen.findByTestId('trips-loading')).toBeTruthy();
    expect(screen.queryByTestId('bottom-sheet')).toBeNull();
    expect(screen.queryByText(SNACKBAR)).toBeNull();
    await act(async () => load());
    expect(await screen.findByRole('header', { name: 'Kraków → Rome' })).toBeTruthy();
    expect(await screen.findByText(SNACKBAR)).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Warsaw → Bangkok' })).toBeNull();
  });

  it('deleting the last trip shows the empty state and the snackbar', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openConfirmation();
    deletingLeaves(null);
    await confirm();
    expect(await screen.findByText('Czas zaplanować coś dobrego')).toBeTruthy();
    expect(screen.queryByTestId('home-screen')).toBeNull();
    expect(await screen.findByText(SNACKBAR)).toBeTruthy();
  });

  it('the snackbar goes away after its time, cleared by the screen, and shows again after a second delete', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    const snackbarAutoDismiss = alpineTokens.components.snackbar.duration;
    const small = alpineTokens.motion.duration.standard;
    // The screen clears the message after the snackbar's time (onHide); the fade-out then runs and removes the snackbar.
    const hideSnackbar = async () => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(snackbarAutoDismiss);
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(small + 50);
      });
      expect(screen.queryByText(SNACKBAR)).toBeNull();
    };
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openConfirmation();
    deletingLeaves(other);
    await confirm();
    expect(await screen.findByText(SNACKBAR)).toBeTruthy();

    await hideSnackbar();

    // The same text again, later: it shows again, because the screen cleared it the first time.
    await openConfirmation('Kraków → Rome');
    deletingLeaves(null);
    await confirm();
    expect(await screen.findByText(SNACKBAR)).toBeTruthy();
    expect(await screen.findByText('Czas zaplanować coś dobrego')).toBeTruthy();
    await hideSnackbar();
  });

  it('keeps the trip and shows an inline error when deleting fails, with no snackbar', async () => {
    mockCurrent = () => Promise.resolve(overview());
    mockDelete.mockRejectedValue(new Error('trip-not-deletable'));
    await renderHome();
    await openConfirmation();
    await confirm();
    expect(await screen.findByText('Nie udało się usunąć podróży. Spróbuj ponownie.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Usunąć podróż „Warsaw → Bangkok”?' })).toBeTruthy();
    expect(screen.getByTestId('home-screen')).toBeTruthy();
    expect(screen.queryByText(SNACKBAR)).toBeNull();
  });

  it('offline while the confirmation is open: delete is disabled with the hint (D8)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openConfirmation();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(sheet().getByRole('button', { name: 'Usuń podróż' })).toBeDisabled();
    expect(screen.getByText('Bez internetu nie zmienisz nazwy ani nie usuniesz podróży.')).toBeTruthy();
  });

  it('sits above the pinned "Utwórz podróż" button on the empty state, at the usual place on the trip view (D21, §10.16)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openConfirmation();
    deletingLeaves(other);
    await confirm();
    const tripBottom = StyleSheet.flatten((await screen.findByTestId('snackbar-container')).props.style).bottom;
    expect(screen.queryByRole('button', { name: 'Utwórz podróż' })).toBeNull();

    await openConfirmation('Kraków → Rome');
    deletingLeaves(null);
    await confirm();
    expect(await screen.findByText('Czas zaplanować coś dobrego')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Utwórz podróż' })).toBeTruthy();
    // Clear of the whole pinned block: the create and Discover buttons (both default height), each with a spacing[3] gap.
    const emptyBottom = StyleSheet.flatten(screen.getByTestId('snackbar-container').props.style).bottom;
    expect(emptyBottom - tripBottom).toBe(2 * (alpineTokens.components.button.primaryHeight + alpineTokens.spacing[3]));
  });

  it('draws the snackbar in the theme of the screen behind it: the system theme over both the trip view and the empty state (D11, theme-split D1)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await openConfirmation();
    deletingLeaves(other);
    await confirm();
    // The trip view follows the phone's theme (theme-split D1): on this light device the snackbar is the light theme's.
    expect(await screen.findByRole('header', { name: 'Kraków → Rome' })).toBeTruthy();
    expect(await screen.findByTestId('snackbar')).toHaveStyle({ backgroundColor: alpineLightTheme.snackbarBackground });
    expect(screen.getByText(SNACKBAR)).toHaveStyle({ color: alpineTokens.neutral[0] });

    await openConfirmation('Kraków → Rome');
    deletingLeaves(null);
    await confirm();
    expect(await screen.findByText('Czas zaplanować coś dobrego')).toBeTruthy();
    expect(await screen.findByTestId('snackbar')).toHaveStyle({ backgroundColor: alpineLightTheme.snackbarBackground });
    expect(screen.getByText(SNACKBAR)).toHaveStyle({ color: alpineTokens.neutral[0] });
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await fireEvent.press(await screen.findByRole('button', { name: 'Trip options' }));
    await fireEvent.press(sheet().getByRole('button', { name: 'Delete trip' }));
    expect(screen.getByRole('header', { name: 'Delete trip “Warsaw → Bangkok”?' })).toBeTruthy();
    expect(sheet().getByText("Flights, members, budget and photos will be gone. This can't be undone.")).toBeTruthy();
    deletingLeaves(other);
    // The button waits for the unlock read.
    await waitFor(() => expect(sheet().getByRole('button', { name: 'Delete trip' })).toBeEnabled());
    await fireEvent.press(sheet().getByRole('button', { name: 'Delete trip' }));
    expect(await screen.findByText('Trip deleted.')).toBeTruthy();
  });
});

describe('Home screen — photo strip (trip-photos P1, A3, D23)', () => {
  const PHOTO_IDS = ['4a1e7c2d-0b3f-4d5a-8e6b-000000000001', '4a1e7c2d-0b3f-4d5a-8e6b-000000000002'];
  const shown = (photoId: string, index: number) => ({
    id: photoId,
    tripId: TRIP_ID,
    takenAt: `2026-11-0${index + 3}T10:00`,
    createdAt: '2026-10-15T12:00:00.000Z',
    url: `https://photos.invalid/${photoId}.jpg`,
    thumbnailUrl: `https://photos.invalid/${photoId}-thumb.jpg`,
  });
  const twoPhotos = () => Promise.resolve(PHOTO_IDS.map(shown));
  const NO_PHOTOS_HINT = 'Dodaj zdjęcia z tej podróży.';
  const OFFLINE_HINT = 'Bez internetu nie dodasz ani nie usuniesz zdjęć.';

  type Rendered = ReturnType<typeof screen.toJSON>;
  /** The given testIDs in the order they are rendered, top to bottom. */
  function renderOrder(ids: string[]) {
    const found: string[] = [];
    const walk = (node: Rendered | string) => {
      if (!node || typeof node === 'string') return;
      if (Array.isArray(node)) return node.forEach(walk);
      const testID = node.props.testID as string | undefined;
      if (testID && ids.includes(testID)) found.push(testID);
      node.children?.forEach(walk);
    };
    walk(screen.toJSON());
    return found;
  }

  it('sits after the metric cards and before "Loty" (1A), with the trip\'s photos', async () => {
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = twoPhotos;
    await renderHome();
    expect(await screen.findByLabelText('Zdjęcie 1 z 2')).toBeTruthy();
    expect(screen.getByLabelText('Zdjęcie 2 z 2')).toBeTruthy();
    const order = ['trip-hero', 'home-metrics', 'photo-strip', 'home-flights', 'home-travellers', 'home-budget'];
    expect(renderOrder(order)).toEqual(order);
    expect(within(screen.getByTestId('home-scroll')).getByTestId('photo-strip')).toBeTruthy();
  });

  it('reads the photos of the trip shown', async () => {
    const asked = jest.fn(twoPhotos);
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = asked;
    await renderHome();
    await screen.findByLabelText('Zdjęcie 1 z 2');
    expect(asked).toHaveBeenCalledWith(TRIP_ID);
  });

  it('keeps the strip out of the padded column, in its own wrapper with the column\'s width rules, so tiles are not clipped', async () => {
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = twoPhotos;
    await renderHome();
    await screen.findByLabelText('Zdjęcie 1 z 2');
    const wrapper = screen.getByTestId('home-photos');
    expect(wrapper).toHaveStyle({ width: '100%', maxWidth: tokens.layout.maxContentWidth, alignSelf: 'center' });
    expect(StyleSheet.flatten(wrapper.props.style).paddingHorizontal).toBeUndefined();
    expect(within(wrapper).getByTestId('photo-strip')).toBeTruthy();
    // The cards keep their side padding in the column; the strip pads its own row by the same amount, so the first tile lines up.
    expect(StyleSheet.flatten(screen.getByTestId('home-flights').parent?.props.style).paddingHorizontal).toBe(tokens.layout.screenGutter);
    expect(StyleSheet.flatten(within(wrapper).getByLabelText('Zdjęcia z podróży').props.contentContainerStyle).paddingHorizontal).toBe(tokens.layout.screenGutter);
  });

  it('keeps the 1A rhythm: 12 more between the strip and "Loty"', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect(await screen.findByTestId('home-photos')).toHaveStyle({ marginBottom: alpineTokens.layout.cardGap });
  });

  it('shows the add tile and the hint when the trip has no photos', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect(await screen.findByText(NO_PHOTOS_HINT)).toBeTruthy();
    expect(within(screen.getByTestId('photo-strip')).getByRole('button', { name: 'Dodaj zdjęcia' })).toBeEnabled();
    // The row pads itself like the cards, so the add tile lines up with them.
    expect(screen.getByLabelText('Zdjęcia z podróży')).toHaveStyle({ paddingHorizontal: tokens.layout.screenGutter });
  });

  it('shows skeleton tiles while the photos load, and the trip is already there', async () => {
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = () => new Promise(() => {});
    await renderHome();
    expect(await screen.findByTestId('photo-strip-loading')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    expect(screen.getByTestId('home-flights')).toBeTruthy();
  });

  it('is not there while the trip loads', async () => {
    mockCurrent = () => new Promise(() => {});
    await renderHome();
    await screen.findByTestId('trips-loading');
    expect(screen.queryByTestId('photo-strip')).toBeNull();
    expect(screen.queryByTestId('home-photos')).toBeNull();
  });

  it('is not there on the empty state', async () => {
    await renderHome();
    expect(await screen.findByText('Czas zaplanować coś dobrego')).toBeTruthy();
    expect(screen.queryByTestId('photo-strip')).toBeNull();
    expect(screen.queryByTestId('home-photos')).toBeNull();
  });

  it('is not there on the error state', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    mockCurrent = () => Promise.reject(new Error('offline'));
    await renderHome();
    await act(async () => {
      await jest.runAllTimersAsync();
    });
    expect(await screen.findByText('Nie udało się wczytać podróży.')).toBeTruthy();
    expect(screen.queryByTestId('photo-strip')).toBeNull();
    expect(screen.queryByTestId('home-photos')).toBeNull();
  });

  it('offline: shows the phone\'s copy of the photos, the disabled add tile and why', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    mockFromCache = true;
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = twoPhotos;
    await renderHome();
    expect(await screen.findByLabelText('Zdjęcie 1 z 2')).toBeTruthy();
    expect(screen.getByLabelText('Zdjęcie 2 z 2')).toBeTruthy();
    const strip = within(screen.getByTestId('photo-strip'));
    expect(strip.getByRole('button', { name: 'Dodaj zdjęcia' })).toBeDisabled();
    expect(strip.getByText(OFFLINE_HINT)).toBeTruthy();
  });

  it('a failed read of the photos shows inside the strip only: the trip stays (A3)', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = () => Promise.reject(new Error('photos failed'));
    await renderHome();
    await act(async () => {
      await jest.runAllTimersAsync();
    });
    const strip = within(await screen.findByTestId('photo-strip'));
    expect(strip.getByText('Nie udało się wczytać zdjęć.')).toBeTruthy();
    expect(strip.getByRole('button', { name: 'Spróbuj ponownie' })).toBeTruthy();
    expect(screen.queryByText('Nie udało się wczytać podróży.')).toBeNull();
    expect(screen.getByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    expect(within(screen.getByTestId('home-flights')).getByRole('header', { name: 'Loty' })).toBeTruthy();
  });

  it('shows the photos again after a retry', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    let fail = true;
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = () => (fail ? Promise.reject(new Error('photos failed')) : twoPhotos());
    await renderHome();
    await act(async () => {
      await jest.runAllTimersAsync();
    });
    await screen.findByText('Nie udało się wczytać zdjęć.');
    fail = false;
    await fireEvent.press(within(screen.getByTestId('photo-strip')).getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(await screen.findByLabelText('Zdjęcie 1 z 2')).toBeTruthy();
  });

  // Step 12 (D23): the viewer route exists now, so the photo tiles are buttons. This replaces the step 11 test "photo tiles
  // are not buttons yet", which was written for the time before the route.
  it('photo tiles are buttons now: the viewer is wired (D23)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = twoPhotos;
    await renderHome();
    await screen.findByLabelText('Zdjęcie 1 z 2');
    const buttons = within(screen.getByTestId('photo-strip')).getAllByRole('button');
    expect(buttons.map((button) => button.props.accessibilityLabel)).toEqual(['Dodaj zdjęcia', 'Zdjęcie 1 z 2', 'Zdjęcie 2 z 2']);
  });

  it('pressing a photo tile opens the viewer on that photo, with the trip and the photo in the route', async () => {
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = twoPhotos;
    const app = await renderRouter({
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/(tabs)/_layout': TabsLayout,
      '(drawer)/(tabs)/index': HomeScreen,
      'trips/[tripId]/photos': () => null,
      'trips/new/index': () => null,
    });
    await fireEvent.press(await screen.findByRole('button', { name: 'Zdjęcie 2 z 2' }));
    await waitFor(() => expect(app.getPathname()).toBe(`/trips/${TRIP_ID}/photos`));
    expect(app.getSearchParams()).toEqual({ tripId: TRIP_ID, photoId: PHOTO_IDS[1] });
  });

  it('the home screen stays mounted under the viewer, and a tile of another photo opens that one', async () => {
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = twoPhotos;
    const app = await renderRouter({
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/(tabs)/_layout': TabsLayout,
      '(drawer)/(tabs)/index': HomeScreen,
      'trips/[tripId]/photos': () => null,
      'trips/new/index': () => null,
    });
    await fireEvent.press(await screen.findByRole('button', { name: 'Zdjęcie 1 z 2' }));
    await waitFor(() => expect(app.getPathname()).toBe(`/trips/${TRIP_ID}/photos`));
    expect(screen.getByTestId('home-screen', { includeHiddenElements: true })).toBeTruthy();
    expect(app.getSearchParams()).toEqual({ tripId: TRIP_ID, photoId: PHOTO_IDS[0] });
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    mockCurrent = () => Promise.resolve(overview());
    mockPhotos = twoPhotos;
    await renderHome();
    expect(await screen.findByLabelText('Photo 1 of 2')).toBeTruthy();
    expect(within(screen.getByTestId('photo-strip')).getByRole('button', { name: 'Add photos' })).toBeTruthy();
  });
});

// friend-invite A2, A3, D4, D15: a friend linked by code sees the trip without any edit control. "My trip" is decided by the
// own profile (it is cached, so it works offline), never by the session.
describe('Home screen — linked member, read-only (friend-invite A2, A3, D4, D15)', () => {
  const ORGANIZER_ID = '5b1f0f6a-2c7d-4a8e-9b3c-1d2e3f4a5b6c';
  const PHOTO_IDS = ['4a1e7c2d-0b3f-4d5a-8e6b-000000000001', '4a1e7c2d-0b3f-4d5a-8e6b-000000000002'];
  const photo = (photoId: string, index: number) => ({
    id: photoId,
    tripId: TRIP_ID,
    takenAt: `2026-11-0${index + 3}T10:00`,
    createdAt: '2026-10-15T12:00:00.000Z',
    url: `https://photos.invalid/${photoId}.jpg`,
    thumbnailUrl: `https://photos.invalid/${photoId}-thumb.jpg`,
  });
  const twoPhotos = () => Promise.resolve(PHOTO_IDS.map(photo));

  // The organizer is no member row; the viewer's own row has their account id; Kasia is a friend without an account.
  function shared(organizerUsername: string | null = 'ola.k'): TripOverview {
    const base = overview({ ownerId: ORGANIZER_ID });
    return {
      ...base,
      members: [
        { id: id(), tripId: TRIP_ID, userId: LOCAL_PROFILE_ID, displayName: 'kacper', role: 'viewer', interests: [], dailyBudgetMinor: 300000 },
        { id: id(), tripId: TRIP_ID, userId: null, displayName: 'Kasia', role: 'viewer', interests: [], dailyBudgetMinor: 300000 },
      ],
      ...(organizerUsername ? { organizerUsername } : {}),
    };
  }

  /** The traveller names, top to bottom. */
  const travellers = () => within(screen.getByTestId('home-travellers')).getAllByTestId('home-traveller-name').map(nameText);

  it('shows no ⋮ button, no budget "Zmień" and no add tile, but keeps ☰, the hero, the numbers and the photos', async () => {
    mockCurrent = () => Promise.resolve(shared());
    mockPhotos = twoPhotos;
    await renderHome();
    expect(await screen.findByRole('header', { name: 'Warsaw → Bangkok' })).toBeTruthy();
    await screen.findByLabelText('Zdjęcie 1 z 2');
    expect(screen.queryByRole('button', { name: 'Opcje podróży' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zmień budżet' })).toBeNull();
    expect(screen.queryByText('Zmień')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dodaj zdjęcia' })).toBeNull();
    // Everything else stays.
    expect(screen.getByRole('button', { name: MENU })).toBeTruthy();
    expect(await within(screen.getByTestId('home-budget')).findByText(`Twój budżet: ${formatMoney({ amountMinor: 3900000, currency: 'THB' }, 'pl')} na wyjazd`)).toBeTruthy();
    expect(within(screen.getByTestId('home-flights')).getByText('20 godz. 45 min · przez DXB')).toBeTruthy();
    const tiles = within(screen.getByTestId('photo-strip')).getAllByRole('button');
    expect(tiles.map((tile) => tile.props.accessibilityLabel)).toEqual(['Zdjęcie 1 z 2', 'Zdjęcie 2 z 2']);
  });

  it('keeps ☰ first for screen readers, with no trip buttons after it', async () => {
    mockCurrent = () => Promise.resolve(shared());
    await renderHome();
    await screen.findByTestId('home-screen');
    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)[0]).toBe(MENU);
  });

  it('lists the travellers: the organizer, you, then the others', async () => {
    mockCurrent = () => Promise.resolve(shared());
    await renderHome();
    const people = within(await screen.findByTestId('home-travellers'));
    expect(people.getByRole('header', { name: 'Podróżni · 3 osoby' })).toBeTruthy();
    expect(travellers()).toEqual(['ola.k (organizator)', 'Ty', 'Kasia']);
    expect(people.queryByText('kacper')).toBeNull();
  });

  it('reads "Organizator" when the organizer\'s nick is not known (D15)', async () => {
    mockCurrent = () => Promise.resolve(shared(null));
    await renderHome();
    await screen.findByTestId('home-travellers');
    expect(travellers()).toEqual(['Organizator', 'Ty', 'Kasia']);
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    mockCurrent = () => Promise.resolve(shared());
    await renderHome();
    await screen.findByTestId('home-travellers');
    expect(travellers()).toEqual(['ola.k (organizer)', 'You', 'Kasia']);
  });

  it('reads "Organizer" in English without a nick', async () => {
    await i18n.changeLanguage('en');
    mockCurrent = () => Promise.resolve(shared(null));
    await renderHome();
    await screen.findByTestId('home-travellers');
    expect(travellers()).toEqual(['Organizer', 'You', 'Kasia']);
  });

  it('still lists "Ty" when the viewer\'s own row is missing from the members', async () => {
    mockCurrent = () => Promise.resolve({ ...shared(), members: [{ id: id(), tripId: TRIP_ID, userId: null, displayName: 'Kasia', role: 'viewer', interests: [], dailyBudgetMinor: 300000 }] });
    await renderHome();
    await screen.findByTestId('home-travellers');
    expect(travellers()).toEqual(['ola.k (organizator)', 'Ty', 'Kasia']);
  });

  it('works from the copy on the phone: offline, same read-only view and the offline banner', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    mockFromCache = true;
    mockCurrent = () => Promise.resolve(shared());
    mockPhotos = twoPhotos;
    await renderHome();
    await screen.findByLabelText('Zdjęcie 1 z 2');
    expect(screen.queryByRole('button', { name: 'Opcje podróży' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zmień budżet' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dodaj zdjęcia' })).toBeNull();
    expect(travellers()).toEqual(['ola.k (organizator)', 'Ty', 'Kasia']);
    expect(within(screen.getByTestId('home-action')).getByText('Jesteś offline. Zmiany zapiszą się po połączeniu.')).toBeTruthy();
  });

  // D17: no strip and no space for it, so nothing sits between the hero and "Loty" but the usual spacing.
  it('has no photo strip and no wrapper for it when the trip has no photos, once they have loaded (D17)', async () => {
    const asked = jest.fn(() => Promise.resolve([]));
    mockCurrent = () => Promise.resolve(shared());
    mockPhotos = asked;
    await renderHome();
    await screen.findByTestId('home-screen');
    await waitFor(() => expect(asked).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('photo-strip')).toBeNull());
    expect(screen.queryByTestId('home-photos')).toBeNull();
    expect(screen.getByTestId('home-flights')).toBeTruthy();
  });

  it('still has the strip and its wrapper for the owner of a trip without photos', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    expect(await screen.findByTestId('home-photos')).toBeTruthy();
    expect(screen.getByTestId('photo-strip')).toBeTruthy();
  });

  it('shows the strip with the load error and a retry for a member when the photos cannot be read', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    mockCurrent = () => Promise.resolve(shared());
    mockPhotos = () => Promise.reject(new Error('photos failed'));
    await renderHome();
    await act(async () => {
      await jest.runAllTimersAsync();
    });
    const strip = within(await screen.findByTestId('photo-strip'));
    expect(strip.getByText('Nie udało się wczytać zdjęć.')).toBeTruthy();
    expect(strip.getByRole('button', { name: 'Spróbuj ponownie' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dodaj zdjęcia' })).toBeNull();
  });

  it('says nothing about adding or deleting photos: not when the trip has none, not offline', async () => {
    mockCurrent = () => Promise.resolve(shared());
    await renderHome();
    await screen.findByTestId('home-screen');
    expect(screen.queryByText('Dodaj zdjęcia z tej podróży.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dodaj zdjęcia' })).toBeNull();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(screen.queryByText('Bez internetu nie dodasz ani nie usuniesz zdjęć.')).toBeNull();
  });

  it('shows the photo skeleton while they load, and still no add tile', async () => {
    mockCurrent = () => Promise.resolve(shared());
    mockPhotos = () => new Promise(() => {});
    await renderHome();
    expect(await screen.findByTestId('photo-strip-loading')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dodaj zdjęcia' })).toBeNull();
  });

  it('the owner keeps all three: ⋮, "Zmień" and the add tile, and sees their own row then the friends (D49)', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');
    expect(screen.getByRole('button', { name: 'Opcje podróży' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zmień budżet' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dodaj zdjęcia' })).toBeTruthy();
    await within(screen.getByTestId('home-travellers')).findByTestId('home-traveller-me');
    expect(travellers()).toEqual(['kacper · Ty', 'Kasia', 'Ola']);
  });
});

describe('Home screen — no trips (trips-drawer D5)', () => {
  it('shows the empty state with the menu and "Utwórz podróż", never a blank screen', async () => {
    await renderHome();
    expect(await screen.findByText('Czas zaplanować coś dobrego')).toBeTruthy();
    expect(screen.getByText('Dodaj pierwszą podróż i trzymaj plan w jednym miejscu.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Utwórz podróż' })).toBeTruthy();
    expect(screen.getByRole('button', { name: MENU })).toBeTruthy();
  });

  it('shows the empty state when the last trip disappears from the server', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    const foreground = (state: AppStateStatus) => listeners.forEach((listener) => listener(state));
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() } as never;
    });
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-screen');

    // Deleted on another phone; the app comes back to the foreground and reads the trips again.
    mockCurrent = () => Promise.resolve(null);
    await act(async () => foreground('active'));

    expect(await screen.findByText('Czas zaplanować coś dobrego')).toBeTruthy();
    expect(screen.queryByTestId('home-screen')).toBeNull();
    expect(screen.getByRole('button', { name: MENU })).toBeTruthy();
  });
});

// ticket-import-gaps #99: the organizer adds flights from a ticket to a trip that already exists.
describe('Home screen — import a ticket into this trip (ticket-import-gaps #99)', () => {
  const ACTION = 'Importuj bilet, dodaj loty do tej podróży';
  const OTHER_OWNER = '5b1f0f6a-2c7d-4a8e-9b3c-1d2e3f4a5b6c';
  const ticket = {
    segments: [
      {
        direction: 'return' as const,
        fromIata: 'DXB',
        toIata: 'WAW',
        flightNumber: 'LO10',
        flightDate: '2026-11-10',
        departAt: '2026-11-10T10:00',
        arriveAt: '2026-11-10T14:00',
      },
    ],
    source: 'parser' as const,
    complete: true,
    remainingToday: 4,
  };

  async function openFlights() {
    await renderHome();
    await fireEvent.press(await screen.findByTestId('home-flights'));
  }

  it('offers the action to the organizer in the flights sheet', async () => {
    mockCurrent = () => Promise.resolve(overview());
    await openFlights();
    expect(await screen.findByRole('button', { name: ACTION })).toBeEnabled();
  });

  it('offers a linked friend no action', async () => {
    mockCurrent = () => Promise.resolve(overview({ ownerId: OTHER_OWNER }));
    await openFlights();
    await screen.findByTestId('flight-leg-outbound-0');
    expect(screen.queryByRole('button', { name: ACTION })).toBeNull();
  });

  it('offline: the action is disabled with the reason', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    mockCurrent = () => Promise.resolve(overview());
    await openFlights();
    expect(await screen.findByRole('button', { name: ACTION })).toBeDisabled();
    expect(screen.getByText('Połącz się z internetem, aby dodać loty.')).toBeTruthy();
  });

  it('a trip without flights says so and still offers the action', async () => {
    mockCurrent = () => Promise.resolve({ ...overview(), segments: [] });
    await openFlights();
    expect(await screen.findByText('Brak lotów', { includeHiddenElements: false })).toBeTruthy();
    expect(screen.getByRole('button', { name: ACTION })).toBeEnabled();
  });

  it('opens the import sheet, previews the ticket, saves the new leg and confirms it in a snackbar', async () => {
    mockCurrent = () => Promise.resolve(overview());
    jest.mocked(pickTicketFile).mockResolvedValue({ mimeType: 'application/pdf', dataBase64: 'JVBERi0=' });
    jest.mocked(extractTicket).mockResolvedValue(ticket);
    await openFlights();
    await fireEvent.press(await screen.findByRole('button', { name: ACTION }));
    const dismissed = screen.getAllByTestId('bottom-sheet-modal').at(-1)!.props.onDismiss as () => void;
    await fireEvent.press(await screen.findByRole('button', { name: 'Wczytaj z pliku' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: /Rozumiem i akceptuję/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Wyślij' }));
    await waitFor(() => expect(extractTicket).toHaveBeenCalled());
    await act(async () => dismissed());
    expect(await screen.findByRole('header', { name: 'Loty z biletu' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Dodaj loty (1)' }));
    await waitFor(() => expect(mockAddSegments).toHaveBeenCalledTimes(1));
    expect(mockAddSegments.mock.calls[0][0]).toMatchObject({
      tripId: TRIP_ID,
      segments: [expect.objectContaining({ direction: 'return', fromIata: 'DXB', toIata: 'WAW', flightNumber: 'LO10' })],
    });
    expect(await screen.findByText('Dodano loty: 1')).toBeTruthy();
  });
});


describe('Home screen — weather card (home-weather)', () => {
  it('sits between the travellers and the budget while the trip is on', async () => {
    jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-11-10T05:00:00Z') });
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-weather');
    const ids = ['home-travellers', 'home-weather', 'home-budget'];
    const tree = JSON.stringify(screen.toJSON());
    const positions = ids.map((testID) => tree.indexOf(`"testID":"${testID}"`));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(mockWeatherFetch).toHaveBeenCalledWith({ airport: 'BKK', date: null });
  });

  it('is not there after the trip, and nothing is requested', async () => {
    jest.useFakeTimers({ advanceTimers: true, now: new Date('2026-12-24T05:00:00Z') });
    mockCurrent = () => Promise.resolve(overview());
    await renderHome();
    await screen.findByTestId('home-budget');
    expect(screen.queryByTestId('home-weather')).toBeNull();
    expect(screen.queryByTestId('home-weather-reveal')).toBeNull(); // no wrapper, so no extra card gap
    expect(mockWeatherFetch).not.toHaveBeenCalled();
  });
});

// home-weather step 5: opening the card scrolls just enough to keep its bottom clear of the navigation pill.
describe('Home screen — weather card in view (home-weather)', () => {
  const NOW = new Date('2026-11-10T05:00:00Z');
  const VIEWPORT = 800;
  const HEADER = 62;
  const TOP = 500; // the card's top in the scrolled content
  const forecast = () => ({
    hours: Array.from({ length: 24 }, (_, i) => ({
      time: `${new Date(NOW.getTime() + (i + 7) * 3_600_000).toISOString().slice(0, 13)}:00:00+07:00`,
      temperatureC: 30,
      feelsLikeC: 33,
      condition: 'clear',
      isDaytime: true,
      rainChance: 0,
    })),
    fetchedAt: '2026-11-10T05:00:00+00:00',
  });
  let scrollTo: jest.SpyInstance;

  // Holds back the end of the opening animation, as on a device where it runs for 220 ms.
  const holdOpening = () => {
    const ends: ((finished?: boolean) => void)[] = [];
    jest.spyOn(Reanimated, 'withTiming').mockImplementation((toValue, _config, done) => {
      if (done) ends.push(done);
      return toValue;
    });
    return async () => {
      await act(async () => {
        ends.forEach((end) => end(true));
        await jest.advanceTimersByTimeAsync(0);
      });
    };
  };

  let finishOpening: () => Promise<void>;

  // Shows Home with the weather card measured at TOP, the scroll view VIEWPORT tall and scrolled to `offset`.
  async function showCard(offset = 0, viewport = VIEWPORT, reduceMotion = false) {
    jest.useFakeTimers({ advanceTimers: true, now: NOW });
    mockWeatherFetch.mockResolvedValue(forecast());
    mockCurrent = () => Promise.resolve(overview());
    scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    scrollTo.mockClear(); // the preset's scrollTo is one shared jest.fn, restoring a spy keeps its calls
    jest.spyOn(ScrollView.prototype, 'getInnerViewRef').mockReturnValue({} as never);
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduceMotion);
    finishOpening = holdOpening(); // like a device: the opening ends 220 ms after the tap, not at once
    await renderHome();
    await screen.findByTestId('home-weather');
    const scroll = screen.getByTestId('home-scroll');
    await fireEvent(scroll, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: viewport } } });
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: offset } } });
    // Every View of the jest preset shares one jest.fn measureLayout; answer it with the card's place.
    const { default: nativeMethods } = jest.requireActual<{ default: { measureLayout: jest.Mock } }>('@react-native/jest-preset/jest/MockNativeMethods');
    nativeMethods.measureLayout.mockImplementation((_to: unknown, done: (x: number, y: number, w: number, h: number) => void) => done(0, TOP, 358, HEADER));
    await fireEvent(screen.getByTestId('home-weather-header'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 358, height: HEADER } } });
    return scroll;
  }
  const clearanceOf = (scroll: ReturnType<typeof screen.getByTestId>) =>
    Number(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom) - tokens.layout.scrollBottomExtra + tokens.layout.cardGap;
  const content = (height: number) =>
    fireEvent(screen.getByTestId('home-weather-content'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 358, height } } });
  const openCard = async (height: number) => {
    await fireEvent.press(screen.getByTestId('home-weather-header'));
    await content(height);
    await act(async () => void (await jest.advanceTimersByTimeAsync(0)));
  };

  it('scrolls just enough to show the opened card above the pill', async () => {
    const scroll = await showCard();
    const covered = clearanceOf(scroll);
    await openCard(300); // bottom at 500 + 62 + 300 = 862
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: TOP + HEADER + 300 - (VIEWPORT - covered), animated: true });
  });

  it('counts from where the user has scrolled to', async () => {
    const scroll = await showCard(150);
    const covered = clearanceOf(scroll);
    await openCard(300);
    expect(scrollTo).toHaveBeenCalledWith({ y: 150 + (TOP + HEADER + 300 - (150 + VIEWPORT - covered)), animated: true });
  });

  it('does not scroll when the card already fits', async () => {
    await showCard(0, 1400);
    await openCard(300);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('never scrolls the card header off the top, however tall the card is', async () => {
    await showCard();
    await openCard(3000);
    expect(scrollTo).toHaveBeenCalledWith({ y: TOP, animated: true });
  });

  it('does not scroll when the header is already above the top on a card that is taller than the screen', async () => {
    await showCard(TOP + 40);
    await openCard(3000);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('offline: the banner sits below the scroll view, so only the card gap is kept clear', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    const scroll = await showCard();
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom).toBe(tokens.spacing[6]);
    await openCard(300);
    expect(scrollTo).toHaveBeenCalledWith({ y: TOP + HEADER + 300 - (VIEWPORT - tokens.layout.cardGap), animated: true });
  });

  it('jumps without animation when the system asks for reduced motion', async () => {
    await showCard(0, VIEWPORT, true);
    await openCard(300);
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ animated: false }));
  });

  it('does not scroll on closing, nor when the data refreshes while open', async () => {
    await showCard();
    await openCard(300);
    scrollTo.mockClear();
    await content(340); // the content got taller (a refresh)
    await fireEvent.press(screen.getByTestId('home-weather-header'));
    await act(async () => void (await jest.advanceTimersByTimeAsync(0)));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not scroll when the user has started scrolling since the tap', async () => {
    const scroll = await showCard();
    await fireEvent.press(screen.getByTestId('home-weather-header'));
    await act(async () => void (await jest.advanceTimersByTimeAsync(5)));
    await fireEvent(scroll, 'scrollBeginDrag');
    await content(300);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('asks again when the opening has finished: a first scroll the platform clamped gets the rest', async () => {
    const scroll = await showCard();
    await openCard(300);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    const first = (scrollTo.mock.calls[0] as [{ y: number }])[0].y;
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: first - 40 } } }); // the list was still short
    await finishOpening();
    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: first, animated: true });
  });

  it('asks again when the opening has finished, and moves nothing when the first scroll arrived', async () => {
    const scroll = await showCard();
    await openCard(300);
    const first = (scrollTo.mock.calls[0] as [{ y: number }])[0].y;
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { x: 0, y: first } } });
    await finishOpening();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});

// friends-edit step 7 (G): the two entries to the screen of the trip's people. Only the organizer has them.
describe('Home screen — entries to the trip’s people (friends-edit step 7)', () => {
  const EDIT_PEOPLE = 'Edytuj osoby w podróży';
  const renderWithFriends = () =>
    renderRouter({
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/(tabs)/_layout': TabsLayout,
      '(drawer)/(tabs)/index': HomeScreen,
      'trips/[tripId]/friends': () => null,
      'trips/new/index': () => null,
    });

  it('shows a text button "Edytuj" in the travellers card header, named "Edytuj osoby w podróży", and opens the screen', async () => {
    mockCurrent = () => Promise.resolve(overview());
    const app = await renderWithFriends();
    const people = within(await screen.findByTestId('home-travellers'));
    const edit = people.getByRole('button', { name: EDIT_PEOPLE });
    expect(within(edit).getByText('Edytuj')).toBeTruthy();
    await fireEvent.press(edit);
    await waitFor(() => expect(app.getPathname()).toBe(`/trips/${TRIP_ID}/friends`));
  });

  it('has a row "Osoby w podróży" in the ⋮ menu that closes the sheet before opening the screen', async () => {
    mockCurrent = () => Promise.resolve(overview());
    const app = await renderWithFriends();
    await fireEvent.press(await screen.findByRole('button', { name: 'Opcje podróży' }));
    await fireEvent.press(within(await screen.findByTestId('bottom-sheet')).getByRole('button', { name: 'Osoby w podróży' }));
    await waitFor(() => expect(app.getPathname()).toBe(`/trips/${TRIP_ID}/friends`));
    await waitFor(() => expect(screen.queryByTestId('bottom-sheet')).toBeNull());
  });

  it('gives a friend neither the header button nor the menu row', async () => {
    mockCurrent = () => Promise.resolve(overview({ ownerId: '5b1f0f6a-2c7d-4a8e-9b3c-1d2e3f4a5b6c' }));
    await renderWithFriends();
    await within(await screen.findByTestId('home-travellers')).findByText('Kasia');
    expect(screen.queryByRole('button', { name: EDIT_PEOPLE })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Opcje podróży' })).toBeNull();
  });
});
