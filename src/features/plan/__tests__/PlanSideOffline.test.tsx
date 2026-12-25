import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AppState, type AppStateStatus, Linking, View } from 'react-native';

import { appLocalStore } from '@/data/app-local-store';
import { fetchAppTripUnlocked } from '@/data/app-trip-unlock';
import { fetchAppPlaceDetails, fetchAppTripPlan } from '@/data/app-trip-plan';
import type { LocalStore } from '@/data/local-store';
import { LOCAL_PROFILE_ID } from '@/data/profile-repository';
import { TripPlanCallError } from '@/data/trip-plan';
import { useCurrentTrip } from '@/hooks/useTrips';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import type { PlaceDetails, TripPlan } from '@/schemas';
import { setAppProfileRepository, repositoryWithProfile } from '@/test/fake-profile-repository';
import { resetNetwork, setNetwork } from '@/test/mock-network';
import { deviceToday } from '@/lib/trip-sections';

import { PlanScreen } from '../PlanScreen';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('@/hooks/useTrips');
let mockPro = false;
jest.mock('@/providers/Purchases', () => ({ ...jest.requireActual('@/providers/Purchases'), useIsPro: () => mockPro, useProStatus: () => mockPro, useIsProIdentityConfirmed: () => true }));
jest.mock('@/data/app-places', () => ({ fetchAppPlaceRecommendations: jest.fn() }));
jest.mock('@/data/app-local-store', () => ({ appLocalStore: jest.fn() }));
jest.mock('@/data/app-plan-adjust', () => ({ fetchAppPlanChangeRequests: jest.fn(() => Promise.resolve([])) }));
jest.mock('@/data/app-trip-plan', () => ({
  generateAppTripPlan: jest.fn(),
  fetchAppTripPlan: jest.fn(),
  fetchAppPlaceDetails: jest.fn(),
  proposeAppDayReplan: jest.fn(),
  applyAppDayReplan: jest.fn(),
}));

const mockResultMounts = jest.fn();
jest.mock('../PlanResult', () => {
  const React = jest.requireActual('react');
  const actual = jest.requireActual('../PlanResult');
  return { PlanResult: (props: object) => (React.useEffect(() => mockResultMounts(), []), actual.PlanResult(props)) };
});

const TRIP_ID = '00000000-0000-4000-8000-0000000000a1';
const item = (placeId: string, reason: string, slot: 'morning' | 'evening' = 'morning') => ({ placeId, slot, reason, forPeople: ['owner' as const] });
const stop = (placeId: string) => ({ placeId, reason: `stop ${placeId}`, forPeople: ['owner' as const] });
const layover = (direction: 'outbound' | 'return', placeId: string) => ({
  airportIata: 'PEK',
  start: '2030-12-01T01:00:00Z',
  end: '2030-12-01T07:00:00Z',
  items: [stop(placeId)],
  direction,
});
const plan: TripPlan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T10:00:00+01:00',
  days: [
    // The evening item comes first in the data: numbering follows what is on screen.
    { date: '2030-12-01', cityIata: 'LIS', items: [item('p2', 'Sunset', 'evening'), item('p1', 'Nice view')], layovers: [layover('outbound', 'l1'), layover('return', 'l2')] },
    { date: '2030-12-02', cityPlaceId: 'c1', items: [item('p3', 'Second day')] },
  ],
};
const details = (placeId: string, name: string): PlaceDetails => ({
  placeId,
  name,
  address: `${name} street`,
  googleMapsUri: `https://maps.google.com/?cid=${placeId}`,
  websiteUri: `https://${placeId}.example/`,
  location: null,
});
const places = Object.fromEntries(
  [['p1', 'Alfama'], ['p2', 'Belem'], ['p3', 'Pena'], ['l1', 'Temple'], ['l2', 'Wall'], ['c1', 'Sintra']].map(([id, name]) => [id, details(id!, name!)]),
);
const unreachable = new TripPlanCallError('offline', 'no network');

// The phone's clock in every test, and when the cached copy was written; local fields, so any zone reads the same.
const NOW = new Date(2026, 11, 22, 16, 0);
const SAVED_AT = new Date(2026, 10, 14, 11, 0).toISOString();

let store: LocalStore;

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

// `as never` on `useCurrentTrip`: only the fields the screen reads, not a full query result.
async function open(ownerId: string = LOCAL_PROFILE_ID) {
  jest.mocked(useCurrentTrip).mockReturnValue({ isPending: false, isError: false, data: { overview: { trip: { id: TRIP_ID, ownerId, destination: 'LIS', travellerCount: 1 }, members: [] } } } as never);
  setAppProfileRepository(await repositoryWithProfile());
  jest.useFakeTimers({ now: NOW });
  await renderRouter({ _layout: Layout, plan: PlanScreen, profile: () => <View /> }, { initialUrl: '/plan' });
}

const offline = () => setNetwork({ isConnected: false, isInternetReachable: false });
/** A restart without a connection: the plan is on the phone, place names are not. */
async function restartOffline() {
  await store.cachePlan(plan, SAVED_AT);
  offline();
  jest.mocked(fetchAppTripPlan).mockRejectedValue(unreachable);
  jest.mocked(fetchAppPlaceDetails).mockRejectedValue(unreachable);
}
const titles = () => screen.getAllByRole('header', { name: /^(Miejsce|Place) \d+$/ }).map((node) => node.props.children as string);
const openDay2 = () => fireEvent.press(screen.getByRole('tab', { name: /2 grudnia/ }));
const noAiActions = () => {
  expect(screen.queryByRole('button', { name: 'Ułóż plan z AI' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Ułóż od zera' })).toBeNull();
};

beforeEach(async () => {
  const { openTestDb } = jest.requireActual('@/test/node-sqlite');
  const { migrateLocalDb } = jest.requireActual('@/data/local-db');
  const { createLocalStore } = jest.requireActual('@/data/local-store');
  const db = openTestDb();
  await migrateLocalDb(db);
  store = createLocalStore(db);
  jest.mocked(appLocalStore).mockImplementation(async () => store);
  mockResultMounts.mockClear();
  mockPro = false;
  jest.mocked(fetchAppTripUnlocked).mockReset().mockResolvedValue(false);
  jest.mocked(fetchAppTripPlan).mockReset().mockResolvedValue(plan);
  jest.mocked(fetchAppPlaceDetails).mockReset().mockResolvedValue(places);
  await i18n.changeLanguage('pl');
  // Also before `open`: what a test stores first must be stamped by the same clock.
  jest.useFakeTimers({ now: NOW });
});
afterEach(() => {
  jest.useRealTimers();
  resetNetwork();
  jest.restoreAllMocks();
});

describe('saved plan offline (plan-offline step 4)', () => {
  it('keeps the names from memory when the connection drops', async () => {
    await open();
    await screen.findByText('Alfama');
    await act(async () => offline());
    expect(screen.getByText('Alfama')).toBeTruthy();
    expect(screen.getByTestId('offline-banner')).toBeTruthy();
    expect(screen.queryByText('Plan wymaga internetu.')).toBeNull();
    expect(screen.queryByText('Nazwy miejsc wrócą po połączeniu.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Otwórz w Mapach Google, Alfama' })).toBeTruthy();
    noAiActions();
  });

  it('after a restart shows numbered places with the note, reasons, slots, people and layovers', async () => {
    await restartOffline();
    await open();
    expect(await screen.findByText('Nazwy miejsc wrócą po połączeniu.')).toBeTruthy();
    expect(titles()).toEqual(['Miejsce 1', 'Miejsce 2', 'Miejsce 3', 'Miejsce 4']);
    for (const text of ['stop l1', 'Nice view', 'Sunset', 'stop l2', 'Rano', 'Wieczór']) expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getAllByRole('header', { name: 'Przesiadka · Beijing' })).toHaveLength(2);
    await waitFor(() => expect(screen.getAllByLabelText(/kacper/)).toHaveLength(4));
    expect(screen.getByTestId('offline-banner')).toBeTruthy();
    expect(screen.queryByText('Miejsce niedostępne')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Strona miejsca/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Otwórz w Mapach Google/ })).toBeNull();
    noAiActions();
  });

  it('numbers each day from 1 and leaves an unknown city out of the header', async () => {
    await restartOffline();
    await open();
    await screen.findByRole('header', { name: /^Dzień 1 · .* · (Lizbona|Lisbon)$/ });
    await openDay2();
    expect(titles()).toEqual(['Miejsce 1']);
    expect(screen.getByRole('header', { name: /^Dzień 2 · [^·]+$/ })).toBeTruthy();
    expect(screen.queryByText(/Miasto niedostępne/)).toBeNull();
  });

  it('opens stored coordinates in Google Maps, and only for places that have them', async () => {
    await restartOffline();
    await store.cachePlaceLocations({ p1: { latitude: 38.7, longitude: -9.1 }, l1: { latitude: 40, longitude: 116 } }, new Date().toISOString());
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await open();
    await fireEvent.press(await screen.findByRole('button', { name: 'Otwórz w Mapach Google, Miejsce 2' }));
    await waitFor(() => expect(openURL).toHaveBeenLastCalledWith('https://www.google.com/maps/search/?api=1&query=38.7%2C-9.1&query_place_id=p1'));
    await fireEvent.press(screen.getByRole('button', { name: 'Otwórz w Mapach Google, Miejsce 1' }));
    await waitFor(() => expect(openURL).toHaveBeenLastCalledWith('https://www.google.com/maps/search/?api=1&query=40%2C116&query_place_id=l1'));
    expect(screen.getAllByRole('button', { name: /^Otwórz w Mapach Google/ })).toHaveLength(2);
  });

  it('is in English', async () => {
    await i18n.changeLanguage('en');
    await restartOffline();
    await open();
    expect(await screen.findByText("Place names will come back once you're connected.")).toBeTruthy();
    expect(titles()[0]).toBe('Place 1');
  });

  it('shows the plan to a linked friend too', async () => {
    await restartOffline();
    await open('someone-else');
    expect(await screen.findByText('Nice view')).toBeTruthy();
    noAiActions();
  });

  it('without a copy keeps the message and the disabled AI button', async () => {
    await restartOffline();
    await store.forgetPlan(TRIP_ID);
    await open();
    expect(await screen.findByText('Plan wymaga internetu.')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Ułóż plan z AI' })).toBeDisabled();
  });

  it('shows the copy with the banner when the server is unreachable but the phone says online', async () => {
    await store.cachePlan(plan, SAVED_AT);
    jest.mocked(fetchAppTripPlan).mockRejectedValue(unreachable);
    jest.mocked(fetchAppPlaceDetails).mockRejectedValue(unreachable);
    await open();
    expect(await screen.findByText('Nazwy miejsc wrócą po połączeniu.')).toBeTruthy();
    expect(screen.getByTestId('offline-banner')).toBeTruthy();
    noAiActions();
  });

  it.each([
    ['failed', 'Nie udało się wczytać miejsc.'],
    ['limit_reached', 'Dzisiejszy limit wczytywania miejsc został wykorzystany. Plan jest zapisany, wróć jutro.'],
  ] as const)('does not turn a %s details error into numbered places', async (kind, text) => {
    jest.mocked(fetchAppPlaceDetails).mockRejectedValue(new TripPlanCallError(kind, 'x'));
    await open();
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByText('Nice view')).toBeNull();
  });

  it('brings the names back on reconnect without remounting the plan or losing the day', async () => {
    await restartOffline();
    await open();
    await screen.findByText('Nazwy miejsc wrócą po połączeniu.');
    await openDay2();
    mockResultMounts.mockClear();

    let arrive: (value: Record<string, PlaceDetails>) => void = () => {};
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    jest.mocked(fetchAppPlaceDetails).mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    // Names still loading: the numbered plan stays.
    expect(titles()).toEqual(['Miejsce 1']);
    await act(async () => arrive(places));

    expect(await screen.findByText('Pena')).toBeTruthy();
    expect(screen.getByRole('header', { name: /^Dzień 2 · .* · Sintra$/ })).toBeTruthy();
    expect(screen.queryByText('Nazwy miejsc wrócą po połączeniu.')).toBeNull();
    expect(screen.queryByTestId('offline-banner')).toBeNull();
    expect(mockResultMounts).not.toHaveBeenCalled();
  });

  const SAVED_PL = 'Jesteś offline. Ostatni zapisany plan jest dostępny na tym urządzeniu. Zapisano 14 lis, 11:00';
  const UNREACHABLE_PL = 'Nie udało się połączyć. Widzisz plan zapisany na tym urządzeniu. Zapisano 14 lis, 11:00';
  // The server answered in this test, so the copy is from today.
  const UNREACHABLE_TODAY_PL = 'Nie udało się połączyć. Widzisz plan zapisany na tym urządzeniu. Zapisano dziś, 16:00';
  const DEFAULT_PL = () => i18n.t('offline.banner');
  const retry = () => screen.queryByRole('button', { name: 'Spróbuj ponownie' });
  const online = () => act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));

  it.each([
    ['pl', SAVED_PL],
    ['en', "You're offline. Your last saved itinerary is available on this device. Saved Nov 14, 11:00 AM"],
  ])('says the saved plan is available while the phone is offline (%s), without a retry', async (language, text) => {
    await i18n.changeLanguage(language);
    await restartOffline();
    await open();
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Spróbuj ponownie|Try again/ })).toBeNull();
  });

  it('never claims a saved plan when there is none', async () => {
    await restartOffline();
    await store.forgetPlan(TRIP_ID);
    await open();
    await screen.findByText('Plan wymaga internetu.');
    expect(screen.getByText(DEFAULT_PL())).toBeTruthy();
    expect(screen.queryByText(SAVED_PL)).toBeNull();
    expect(retry()).toBeNull();
  });

  it.each([
    ['pl', UNREACHABLE_PL, 'Spróbuj ponownie'],
    ['en', "Couldn't connect. You're seeing the itinerary saved on this device. Saved Nov 14, 11:00 AM", 'Try again'],
  ])('offers a retry under the banner when the server is unreachable (%s), reading plan and names again', async (language, text, label) => {
    await i18n.changeLanguage(language);
    await store.cachePlan(plan, SAVED_AT);
    jest.mocked(fetchAppTripPlan).mockRejectedValue(unreachable);
    jest.mocked(fetchAppPlaceDetails).mockRejectedValue(unreachable);
    await open();
    expect(await screen.findByText(text)).toBeTruthy();
    let arrive: (value: TripPlan) => void = () => {};
    jest.mocked(fetchAppTripPlan).mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    jest.mocked(fetchAppPlaceDetails).mockClear().mockResolvedValue(places);
    await fireEvent.press(screen.getByRole('button', { name: label }));
    await waitFor(() => expect(screen.getByRole('button', { name: label }).props.accessibilityState).toMatchObject({ busy: true }));
    await act(async () => arrive(plan));
    expect(await screen.findByText('Alfama')).toBeTruthy();
    expect(fetchAppPlaceDetails).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId('offline-banner')).toBeNull());
  });

  it('shows the banner and retry when only the names cannot be reached, and keeps them while retrying', async () => {
    jest.mocked(fetchAppPlaceDetails).mockRejectedValue(unreachable);
    await open();
    expect(await screen.findByText(UNREACHABLE_TODAY_PL)).toBeTruthy();
    expect(titles()[0]).toBe('Miejsce 1');
    expect(screen.queryByRole('button', { name: 'Ułóż od zera' })).toBeNull();
    jest.mocked(fetchAppPlaceDetails).mockReturnValue(new Promise(() => {}));
    await fireEvent.press(retry()!);
    await waitFor(() => expect(retry()!.props.accessibilityState).toMatchObject({ busy: true }));
    expect(screen.getByText(UNREACHABLE_TODAY_PL)).toBeTruthy();
  });

  it.each([
    ['failed', 'Nie udało się wczytać miejsc.'],
    ['limit_reached', 'Dzisiejszy limit wczytywania miejsc został wykorzystany. Plan jest zapisany, wróć jutro.'],
  ] as const)('keeps the numbered plan and the day when the reconnect ends in %s', async (kind, text) => {
    await restartOffline();
    await open();
    await screen.findByText('Nazwy miejsc wrócą po połączeniu.');
    await openDay2();
    mockResultMounts.mockClear();
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    jest.mocked(fetchAppPlaceDetails).mockRejectedValue(new TripPlanCallError(kind, 'x'));
    await online();
    expect(await screen.findByText(text)).toBeTruthy();
    expect(titles()).toEqual(['Miejsce 1']);
    expect(screen.queryByTestId('offline-banner')).toBeNull();
    expect(mockResultMounts).not.toHaveBeenCalled();
    expect(Boolean(retry())).toBe(kind === 'failed');
  });

  it('forgets the numbered places when the trip changes', async () => {
    await restartOffline();
    await open();
    await screen.findByText('Nazwy miejsc wrócą po połączeniu.');
    const other = { ...plan, tripId: '00000000-0000-4000-8000-0000000000a2' };
    jest.mocked(fetchAppTripPlan).mockResolvedValue(other);
    jest.mocked(fetchAppPlaceDetails).mockReturnValue(new Promise(() => {}));
    await online();
    jest.mocked(useCurrentTrip).mockReturnValue({ isPending: false, isError: false, data: { overview: { trip: { id: other.tripId, ownerId: LOCAL_PROFILE_ID, destination: 'LIS', travellerCount: 1 }, members: [] } } } as never);
    await act(async () => void (await i18n.changeLanguage('en'))); // the hook is mocked: a language change re-renders the screen
    expect(await screen.findByTestId('plan-side-loading-skeleton', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("Place names will come back once you're connected.")).toBeNull();
  });

  it('disables the day rebuild when the server is unreachable', async () => {
    const today: TripPlan = { ...plan, days: [{ date: deviceToday(new Date()), cityIata: 'LIS', items: [item('p1', 'Nice view')] }] };
    await store.cachePlan(today, SAVED_AT);
    jest.mocked(fetchAppTripPlan).mockRejectedValue(unreachable);
    await open();
    expect(await screen.findByRole('button', { name: 'Przebuduj resztę dnia, funkcja PRO' })).toBeDisabled();
  });

  it('shows no lock when the server is unreachable and the trip\'s unlock cannot be read; the rebuild opens in its offline state', async () => {
    jest.mocked(fetchAppTripUnlocked).mockRejectedValue(unreachable);
    const today: TripPlan = { ...plan, days: [{ date: deviceToday(new Date()), cityIata: 'LIS', items: [item('p1', 'Nice view')] }] };
    await store.cachePlan(today, SAVED_AT);
    jest.mocked(fetchAppTripPlan).mockRejectedValue(unreachable);
    await open();
    await fireEvent.press(await screen.findByRole('button', { name: 'Przebuduj resztę dnia' }));
    expect(await screen.findByText('Potrzebujesz internetu, aby przebudować dzień.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Odblokuj PRO' })).toBeNull();
  });

  it('opens the day rebuild in its offline state for PRO when the server is unreachable', async () => {
    mockPro = true;
    const today: TripPlan = { ...plan, days: [{ date: deviceToday(new Date()), cityIata: 'LIS', items: [item('p1', 'Nice view')] }] };
    await store.cachePlan(today, SAVED_AT);
    jest.mocked(fetchAppTripPlan).mockRejectedValue(unreachable);
    await open();
    await fireEvent.press(await screen.findByRole('button', { name: 'Przebuduj resztę dnia' }));
    expect(await screen.findByText('Potrzebujesz internetu, aby przebudować dzień.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pokaż propozycję' })).toBeDisabled();
  });

  const banner = (sentence: 'offlineSaved' | 'unreachableSaved', saved?: string) => [i18n.t(`plan.side.${sentence}`), saved].filter(Boolean).join(' ');

  it.each([
    ['pl', 'today', new Date(2026, 11, 22, 14, 30), 'Zapisano dziś, 14:30'],
    ['pl', 'earlier this year', new Date(2026, 11, 21, 14, 30), 'Zapisano 21 gru, 14:30'],
    ['pl', 'another year', new Date(2025, 11, 22, 14, 30), 'Zapisano 22 gru 2025, 14:30'],
    ['en', 'today', new Date(2026, 11, 22, 14, 30), 'Saved today, 2:30 PM'],
    ['en', 'earlier this year', new Date(2026, 11, 21, 14, 30), 'Saved Dec 21, 2:30 PM'],
    ['en', 'another year', new Date(2025, 11, 22, 14, 30), 'Saved Dec 22, 2025, 2:30 PM'],
  ])('says when the plan was saved (%s, %s)', async (language, _when, savedAt, saved) => {
    await i18n.changeLanguage(language);
    await restartOffline();
    await store.cachePlan(plan, savedAt.toISOString());
    await open();
    expect(await screen.findByText(banner('offlineSaved', saved))).toBeTruthy();
  });

  /** Collects the foreground listeners before the screen mounts; the midnight itself is `jest.setSystemTime`. */
  const trackForeground = () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: jest.fn() } as never;
    });
    return async () => {
      jest.setSystemTime(new Date(2026, 11, 23, 12, 0));
      await act(async () => listeners.forEach((listener) => listener('active')));
    };
  };

  it('moves to the new day, and the day rebuild with it, when the app returns to the foreground after midnight', async () => {
    mockPro = true;
    const twoDays: TripPlan = {
      ...plan,
      days: [
        { date: '2026-12-22', cityIata: 'LIS', items: [item('p1', 'Nice view')] },
        { date: '2026-12-23', cityIata: 'LIS', items: [item('p3', 'Second day')] },
      ],
    };
    await store.cachePlan(twoDays, SAVED_AT);
    jest.mocked(fetchAppTripPlan).mockRejectedValue(unreachable);
    const midnight = trackForeground();
    await open();
    await screen.findByRole('header', { name: /^Dzień 1 ·/ });
    expect(screen.getAllByRole('button', { name: 'Przebuduj resztę dnia' })).toHaveLength(1);
    await midnight();
    expect(await screen.findByRole('header', { name: /^Dzień 2 ·/ })).toBeTruthy();
    expect(screen.queryByRole('header', { name: /^Dzień 1 ·/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Przebuduj resztę dnia' })).toHaveLength(1);
  });

  it('says "Zapisano 22 gru, 14:30" instead of "dziś" once midnight has passed and the app is back in the foreground', async () => {
    // Online by the phone, server unreachable: no network change re-renders the screen, only the foreground event can.
    await store.cachePlan(plan, new Date(2026, 11, 22, 14, 30).toISOString());
    jest.mocked(fetchAppTripPlan).mockRejectedValue(unreachable);
    const midnight = trackForeground();
    await open();
    expect(await screen.findByText(banner('unreachableSaved', 'Zapisano dziś, 14:30'))).toBeTruthy();
    await midnight();
    expect(await screen.findByText(banner('unreachableSaved', 'Zapisano 22 gru, 14:30'))).toBeTruthy();
  });

  it('adds no time when the copy does not say when it was saved', async () => {
    await restartOffline();
    await store.cachePlan(plan, 'unreadable');
    await open();
    expect(await screen.findByText(banner('offlineSaved'))).toBeTruthy();
  });

  /** Restart offline, then the network returns while the reload of plan and names is still running. */
  async function reconnectSlowly() {
    await restartOffline();
    await open();
    await screen.findByText(SAVED_PL);
    let arrive: (value: TripPlan) => void = () => {};
    let fail: (error: Error) => void = () => {};
    jest.mocked(fetchAppTripPlan).mockReturnValue(new Promise((resolve, reject) => ((arrive = resolve), (fail = reject))));
    jest.mocked(fetchAppPlaceDetails).mockReturnValue(new Promise(() => {}));
    await act(async () => void jest.advanceTimersByTime(1000));
    await online();
    expect(screen.getByText(SAVED_PL)).toBeTruthy();
    expect(screen.queryByText(UNREACHABLE_PL)).toBeNull();
    expect(retry()).toBeNull();
    noAiActions();
    return { arrive: () => act(async () => arrive(plan)), fail: () => act(async () => fail(unreachable)) };
  }

  it('keeps the offline banner during the reload after a reconnect, and removes it when the server answers', async () => {
    const reload = await reconnectSlowly();
    await reload.arrive();
    await waitFor(() => expect(screen.queryByTestId('offline-banner')).toBeNull());
  });

  it('says it could not connect only once that reload ends from the copy, and keeps saying so while retrying', async () => {
    const reload = await reconnectSlowly();
    await reload.fail();
    expect(await screen.findByText(UNREACHABLE_PL)).toBeTruthy();
    noAiActions();
    jest.mocked(fetchAppTripPlan).mockReturnValue(new Promise(() => {}));
    await fireEvent.press(retry()!);
    await waitFor(() => expect(retry()!.props.accessibilityState).toMatchObject({ busy: true }));
    expect(screen.getByText(UNREACHABLE_PL)).toBeTruthy();
  });
});
