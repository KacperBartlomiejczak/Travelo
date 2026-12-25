import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';

import { fetchAppPlaceRecommendations } from '@/data/app-places';
import { acceptAppPlanChange, fetchAppPlanChangeRequests, proposeAppPlanChange, rejectAppPlanChange } from '@/data/app-plan-adjust';
import { fetchAppPlaceDetails, fetchAppTripPlan, generateAppTripPlan } from '@/data/app-trip-plan';
import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { PlanAdjustCallError, type PlanAdjustErrorKind } from '@/data/plan-adjust';
import { LOCAL_PROFILE_ID } from '@/data/profile-repository';
import { TripPlanCallError, TripPlanPlaceUnavailableError } from '@/data/trip-plan';
import { useCurrentTrip } from '@/hooks/useTrips';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import type { PlaceDetails, PlanChangeRequest, TripPlan } from '@/schemas';
import { repositoryWithProfile, setAppProfileRepository } from '@/test/fake-profile-repository';
import { mockKeyboard } from '@/test/keyboard';
import { setNetwork } from '@/test/mock-network';

import { PlanScreen } from '../PlanScreen';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('@/hooks/useTrips');
jest.mock('@/data/app-places', () => ({ fetchAppPlaceRecommendations: jest.fn() }));
jest.mock('@/data/app-trip-plan', () => ({
  generateAppTripPlan: jest.fn(),
  fetchAppTripPlan: jest.fn(),
  fetchAppPlaceDetails: jest.fn(),
  proposeAppDayReplan: jest.fn(),
  applyAppDayReplan: jest.fn(),
}));
jest.mock('@/data/app-plan-adjust', () => ({
  fetchAppPlanChangeRequests: jest.fn(),
  proposeAppPlanChange: jest.fn(),
  sendAppPlanChange: jest.fn(),
  acceptAppPlanChange: jest.fn(),
  rejectAppPlanChange: jest.fn(),
}));
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 750, height: 1334, scale: 2, fontScale: mockFontScale }),
}));
// null: RevenueCat has not answered yet (neither a lock nor an offer is shown then).
let mockPro: boolean | null = true;
let mockConfirmed = true;
jest.mock('@/providers/Purchases', () => ({
  ...jest.requireActual('@/providers/Purchases'),
  useIsPro: () => mockPro === true,
  useProStatus: () => mockPro,
  useIsProIdentityConfirmed: () => mockConfirmed,
}));

const OLA = '00000000-0000-4000-8000-0000000000c1';
const OTHER_OWNER = '00000000-0000-4000-8000-0000000000ff';
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DATE = '2030-05-01';
// A fresh trip per test: the query cache must not carry one test's plan into the next.
let tripSeq = 0;
let TRIP_ID = '';

const settings = { scope: { kind: 'nearby' as const, radiusKm: 50 as const }, extraCities: ['OPO'], preferences: ['more_food' as const] };
const item = (placeId: string, over: object = {}) => ({ placeId, slot: 'morning' as const, reason: `Why ${placeId}`, forPeople: ['owner'], ...over });
const planOf = (over: Partial<TripPlan> = {}, items = [item('p1')]): TripPlan => ({
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T10:00:00+01:00',
  days: [{ date: DATE, cityIata: 'LIS', items }],
  settings,
  ...over,
});
const NAMES: Record<string, string> = { p1: 'Alfama', d1: 'Muzeum', d2: 'Ogród' };
const nameOf = (id: string) => NAMES[id] ?? `Miejsce ${id}`;
const detail = (placeId: string): PlaceDetails => ({ placeId, name: nameOf(placeId), address: null, googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location: null });
let unnamedIds: string[] = [];
const details = async (ids: string[]) => Object.fromEntries(ids.filter((id) => !unnamedIds.includes(id)).map((id) => [id, detail(id)]));
let cards: string[] = [];
const card = (placeId: string) => ({ placeId, name: nameOf(placeId), types: ['museum'], location: { latitude: 38.7, longitude: -9.1 }, googleMapsUri: 'https://maps.google.com/?cid=1', reason: null, photos: [] });

const request = (n: number, over: Partial<PlanChangeRequest> = {}): PlanChangeRequest => ({
  id: uuid(n),
  tripId: TRIP_ID,
  requestedBy: OLA,
  target: { kind: 'place', placeId: `f${n}` },
  reason: null,
  replacement: [],
  replacedPlaceIds: [],
  status: 'accepted',
  createdAt: `2026-12-01T10:00:${String(n).padStart(2, '0')}+01:00`,
  ...over,
});
let server: PlanChangeRequest[] = [];
let saved: TripPlan | null = null;

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

// Only the fields the screen reads, not a full query result; hence `as never` where `useCurrentTrip` is mocked with it.
const trip = (owner: boolean, destination = 'LIS') => ({
  isPending: false,
  isError: false,
  data: {
    overview: {
      trip: { id: TRIP_ID, ownerId: owner ? LOCAL_PROFILE_ID : OTHER_OWNER, destination, travellerCount: 1 },
      members: [{ id: uuid(900), userId: OLA, displayName: 'Ola', interests: [] }],
      organizerUsername: 'Kuba',
    },
  },
});

// TanStack Query notifies on a timer, and `renderRouter` fakes timers.
const settle = () => act(async () => void (await jest.advanceTimersByTimeAsync(50)));

async function open({ owner = true, destination = 'LIS' } = {}) {
  jest.mocked(useCurrentTrip).mockReturnValue(trip(owner, destination) as never);
  setAppProfileRepository(await repositoryWithProfile());
  await renderRouter({ _layout: Layout, plan: PlanScreen, profile: () => <View />, 'pro-welcome': () => <View /> }, { initialUrl: '/plan' });
  await settle();
  await settle();
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const query = (name: string | RegExp) => screen.queryByRole('button', { name });
const press = async (name: string | RegExp) => {
  await fireEvent.press(button(name));
  await settle();
};
const goDiscover = async () => {
  await fireEvent.press(screen.getByRole('radio', { name: /Odkryj|Discover/ }));
  await act(async () => {});
  await press(/Szukaj miejsc|Find places/);
  await screen.findByText('Dane: Google');
};
const goPlan = async () => {
  await fireEvent.press(screen.getByRole('radio', { name: /^Plan$/ }));
  await act(async () => {});
};
const sheet = () => within(screen.getByTestId('bottom-sheet'));
const BAR = /^Przelicz plan \(\d+\)$/;
const SUBMIT = 'Przelicz plan';
const NEXT = 'Dalej';
const NO_PLAN_BAR = /^Ułóż plan z miejscami \(\d+\)$/;
const add = (id: string) => `Dodaj do planu: ${nameOf(id)}`;
const box = (id: string) => sheet().getByRole('checkbox', { name: new RegExp(`${nameOf(id)}(?!\\d)`) });
const sent = () => jest.mocked(generateAppTripPlan).mock.calls[0]![0];
const fit = 'Nie udało się dodać wszystkich wybranych miejsc. Odznacz część z nich, na przykład najdalsze.';

beforeEach(async () => {
  TRIP_ID = uuid(++tripSeq + 1000);
  setNetwork({ isConnected: true, isInternetReachable: true });
  await i18n.changeLanguage('pl');
  mockPro = true;
  mockConfirmed = true;
  mockFontScale = 1;
  server = [];
  saved = planOf();
  unnamedIds = [];
  cards = ['d1', 'd2', 'p1'];
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  jest.mocked(RevenueCatUI.presentPaywall).mockReset().mockResolvedValue(PAYWALL_RESULT.CANCELLED);
  jest.mocked(fetchAppTripUnlocked).mockReset().mockResolvedValue(false);
  jest.mocked(unlockAppTrip).mockReset().mockResolvedValue('no_purchase');
  jest.mocked(fetchAppTripPlan).mockReset().mockImplementation(async () => saved);
  jest.mocked(fetchAppPlaceDetails).mockReset().mockImplementation(details);
  jest.mocked(fetchAppPlaceRecommendations).mockReset().mockImplementation(async () => ({ places: cards.map(card), remainingToday: 4 }));
  jest.mocked(fetchAppPlanChangeRequests).mockReset().mockImplementation(async () => server);
  jest.mocked(generateAppTripPlan).mockReset().mockImplementation(async (input) => ({
    plan: planOf({ createdAt: '2026-12-22T10:00:00+01:00' }, [item('p1'), ...(input.requiredPlaceIds ?? []).map((id) => item(id, { addedBy: 'owner' }))]),
    places: [],
    remainingToday: 2,
  }));
  jest.mocked(proposeAppPlanChange).mockReset().mockImplementation(async ({ target }) => {
    const r = request(50, { target, status: 'pending', requestedBy: LOCAL_PROFILE_ID });
    server = [r, ...server];
    return { request: r, places: [], remainingToday: 2 };
  });
  jest.mocked(acceptAppPlanChange).mockReset().mockImplementation(async ({ requestId }) => {
    server = server.map((r) => (r.id === requestId ? { ...r, status: 'accepted' } : r));
    return { request: server.find((r) => r.id === requestId)! };
  });
  jest.mocked(rejectAppPlanChange).mockReset().mockImplementation(async ({ requestId }) => {
    server = server.map((r) => (r.id === requestId ? { ...r, status: 'rejected' } : r));
    return { request: server.find((r) => r.id === requestId)! };
  });
});
afterEach(() => jest.restoreAllMocks());

describe('Discover card, organizer', () => {
  it('selects, shows the bar on both sides and undoes', async () => {
    await open();
    await goDiscover();
    expect(query(BAR)).toBeNull();
    expect(button(add('d1'))).not.toBeSelected();
    await press(add('d1'));
    expect(screen.getByText('Wybrane')).toBeOnTheScreen();
    // The label stays; the state says it is selected.
    expect(button(add('d1'))).toBeSelected();
    expect(button('Przelicz plan (1)')).toBeOnTheScreen();
    await goPlan();
    expect(button('Przelicz plan (1)')).toBeOnTheScreen();
    await goDiscover();
    await press(add('d1'));
    expect(query(BAR)).toBeNull();
  });

  it('says a place is already in the plan and offers no action', async () => {
    await open();
    await goDiscover();
    expect(screen.getByText('Jest w planie')).toBeOnTheScreen();
    expect(query(add('p1'))).toBeNull();
  });

  it('counts waiting places of friends toward the cap of 10 and says so on the next press', async () => {
    server = Array.from({ length: 9 }, (_, i) => request(i + 1));
    await open();
    await goDiscover();
    await press(add('d1'));
    expect(button('Przelicz plan (10)')).toBeOnTheScreen();
    await press(add('d2'));
    expect(screen.getByText('Wybrano już 10 miejsc. Odznacz jedno albo ułóż plan.')).toBeOnTheScreen();
    expect(button('Przelicz plan (10)')).toBeOnTheScreen();
  });

  it('without PRO opens the PRO sheet, with one badge for the list', async () => {
    mockPro = false;
    await open();
    await goDiscover();
    expect(screen.getByText('Dodawanie miejsc do planu to funkcja PRO.')).toBeOnTheScreen();
    expect(screen.getAllByTestId('pro-badge', { includeHiddenElements: true })).toHaveLength(1);
    await press(`${add('d1')}, funkcja PRO`);
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
    expect(screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true })).toHaveLength(1);
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expect(query(BAR)).toBeNull();
  });

  it('without a confirmed purchase identity says so in the PRO sheet, and forgets it once the paywall opens', async () => {
    mockPro = false;
    mockConfirmed = false;
    await open();
    await goDiscover();
    const error = 'Nie udało się otworzyć oferty. Spróbuj ponownie.';
    await press(`${add('d1')}, funkcja PRO`);
    await press('Zobacz subskrypcję');
    expect(screen.getByText(error)).toBeOnTheScreen();
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    mockConfirmed = true;
    // A network blip renders the card again, so it sees the confirmed identity.
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    await press('Zamknij');
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Odblokuj PRO' })).toBeNull());
    await press(`${add('d1')}, funkcja PRO`);
    await press('Zobacz subskrypcję');
    expect(RevenueCatUI.presentPaywall).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(error)).toBeNull();
  });

  it('is disabled and explained offline', async () => {
    await open();
    await goDiscover();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(button(add('d1'))).toBeDisabled();
    expect(screen.getByText('Potrzebujesz internetu, aby dodawać miejsca do planu.')).toBeOnTheScreen();
  });

  it('does not carry picks to another trip', async () => {
    await open();
    await goDiscover();
    await press(add('d1'));
    TRIP_ID = uuid(++tripSeq + 1000);
    saved = planOf({}, [item('p2')]);
    jest.mocked(useCurrentTrip).mockReturnValue(trip(true) as never);
    await goPlan();
    await settle();
    // The other trip's plan is on screen, so a shared pick would show by now.
    expect(screen.getByText('Why p2')).toBeOnTheScreen();
    expect(query(BAR)).toBeNull();
    await goDiscover();
    expect(button(add('d1'))).not.toBeSelected();
  });
});

describe('Indonesian requests', () => {
  it('a friend proposal carries the id locale', async () => {
    await open({ owner: false });
    await goDiscover();
    await act(async () => void (await i18n.changeLanguage('id')));
    await press(i18n.t('discover.search')); // the results are per language, so the search runs again
    await press(i18n.t('plan.places.proposeLabel', { name: nameOf('d1') }));
    expect(proposeAppPlanChange).toHaveBeenCalledWith(expect.objectContaining({ locale: 'id' }));
  });
});

describe('Discover card, friend', () => {
  it('proposes a place and then waits for the organizer', async () => {
    await open({ owner: false });
    await goDiscover();
    await press(`Zaproponuj do planu: ${nameOf('d1')}`);
    expect(proposeAppPlanChange).toHaveBeenCalledWith({ action: 'propose', tripId: TRIP_ID, target: { kind: 'place', placeId: 'd1' }, locale: 'pl' });
    expect(screen.getByText('Czeka na organizatora')).toBeOnTheScreen();
    expect(query(`Zaproponuj do planu: ${nameOf('d1')}`)).toBeNull();
    expect(query(BAR)).toBeNull();
    expect(screen.queryByText(/funkcja PRO/)).toBeNull();
  });

  it.each<[PlanAdjustErrorKind, string]>([
    ['limit_reached', 'Na decyzję czeka już 10 Twoich miejsc.'],
    ['already_pending', 'To miejsce już czeka na decyzję albo na ułożenie planu.'],
    ['already_in_plan', 'To miejsce jest już w planie.'],
    ['pro_required', 'Organizator potrzebuje PRO, aby zmieniać plan.'],
  ])('explains %s', async (kind, text) => {
    jest.mocked(proposeAppPlanChange).mockRejectedValue(new PlanAdjustCallError(kind, 'x'));
    await open({ owner: false });
    await goDiscover();
    await press(`Zaproponuj do planu: ${nameOf('d1')}`);
    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it('sends one proposal on a double tap', async () => {
    jest.mocked(proposeAppPlanChange).mockReturnValue(new Promise(() => {}));
    await open({ owner: false });
    await goDiscover();
    const node = button(`Zaproponuj do planu: ${nameOf('d1')}`);
    await fireEvent.press(node);
    await fireEvent.press(node);
    expect(proposeAppPlanChange).toHaveBeenCalledTimes(1);
  });
});

describe('Recalculate sheet', () => {
  const openWithPick = async () => {
    await open();
    await goDiscover();
    await press(add('d1'));
  };

  it('lists places with who chose them and warns', async () => {
    server = [request(1)];
    await openWithPick();
    await press('Przelicz plan (2)');
    expect(sheet().getByText('Propozycja: Ola')).toBeOnTheScreen();
    expect(sheet().getByText('Twój wybór')).toBeOnTheScreen();
    expect(box('f1')).toBeChecked();
    expect(box('d1')).toBeChecked();
    expect(sheet().getByText(/zastąpi obecny.*zostaną.*1 z 3.*2 minut/)).toBeOnTheScreen();
  });

  it('sends the saved settings and the ticked ids, then switches to the plan and clears the picks', async () => {
    server = [request(1)];
    await openWithPick();
    await press('Przelicz plan (2)');
    await fireEvent.press(box('f1'));
    await press(SUBMIT);
    expect(generateAppTripPlan).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual({ tripId: TRIP_ID, ...settings, locale: 'pl', requiredPlaceIds: ['d1'] });
    expect(screen.getByText('Plan przeliczony.')).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: /^Plan$/ })).toBeChecked();
    // The friend's unticked place keeps waiting.
    expect(button('Przelicz plan (1)')).toBeOnTheScreen();
  });

  it.each([
    ['removed', ['d1']],
    ['kept after a failure', ['d1', 'f1']],
  ])('holds submit while a removal is pending; the place is then %s', async (outcome, ids) => {
    server = [request(1)];
    let finish = () => {};
    jest.mocked(rejectAppPlanChange).mockImplementation(
      ({ requestId }) =>
        new Promise((resolve, fail) => {
          finish = () => {
            if (outcome !== 'removed') return fail(new PlanAdjustCallError('failed', 'x'));
            server = server.map((r) => (r.id === requestId ? { ...r, status: 'rejected' } : r));
            resolve({ request: server[0]! });
          };
        }),
    );
    await openWithPick();
    await press('Przelicz plan (2)');
    await press(`Usuń z wybranych: ${nameOf('f1')}`);
    await press('Usuń');
    await press(SUBMIT);
    expect(generateAppTripPlan).not.toHaveBeenCalled();
    await act(async () => finish());
    await settle();
    await press(SUBMIT);
    expect(sent().requiredPlaceIds).toEqual(ids);
  });

  it('removes an own pick and a friend proposal', async () => {
    server = [request(1)];
    await openWithPick();
    await press('Przelicz plan (2)');
    await press(`Usuń z wybranych: ${nameOf('d1')}`);
    await press(`Usuń z wybranych: ${nameOf('f1')}`);
    expect(screen.getByText('Usunąć to miejsce z wybranych?')).toBeOnTheScreen();
    expect(screen.getByText('Propozycja od: Ola zostanie odrzucona. Tego nie da się cofnąć.')).toBeOnTheScreen();
    await press('Anuluj');
    expect(rejectAppPlanChange).not.toHaveBeenCalled();
    await press(`Usuń z wybranych: ${nameOf('f1')}`);
    await press('Usuń');
    expect(rejectAppPlanChange).toHaveBeenCalledWith({ action: 'reject', tripId: TRIP_ID, requestId: uuid(1) });
    expect(screen.queryByTestId('bottom-sheet')).toBeNull();
    expect(query(BAR)).toBeNull();
  });

  it('shows a place without a name as unavailable and never sends it', async () => {
    server = [request(1)];
    unnamedIds = ['f1'];
    await openWithPick();
    await press('Przelicz plan (2)');
    const unavailable = sheet().getByRole('checkbox', { name: /Miejsce niedostępne/ });
    expect(unavailable).not.toBeChecked();
    expect(unavailable).toBeDisabled();
    await press(SUBMIT);
    expect(sent().requiredPlaceIds).toEqual(['d1']);
  });

  it('ticks the oldest 10 and explains the rest', async () => {
    server = Array.from({ length: 11 }, (_, i) => request(i + 1));
    await open();
    await press('Przelicz plan (10)');
    expect(box('f1')).toBeChecked();
    expect(box('f11')).not.toBeChecked();
    expect(box('f11')).toBeDisabled();
    expect(sheet().getByText(/najwyżej 10 miejsc/)).toBeOnTheScreen();
  });

  it('keeps the unticked choice when a new accepted place arrives', async () => {
    server = [request(1), request(2)];
    await open();
    await press('Przelicz plan (2)');
    await fireEvent.press(box('f1'));
    server = [request(1), request(2), request(3)];
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    expect(box('f1')).not.toBeChecked();
    expect(box('f3')).toBeChecked();
  });

  it('never ticks or sends more than 10 when a ticked place leaves the list and comes back', async () => {
    const all = Array.from({ length: 11 }, (_, i) => request(i + 1));
    const refetch = async (next: PlanChangeRequest[]) => {
      server = next;
      await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
      await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
      await settle();
    };
    // Untick and tick again, so the tick is the user's own.
    const tick = async (id: string) => {
      await fireEvent.press(box(id));
      await fireEvent.press(box(id));
    };
    server = all;
    await open();
    await press('Przelicz plan (10)');
    await tick('f1');
    await refetch(all.slice(1));
    for (let n = 2; n <= 11; n++) await tick(`f${n}`);
    await refetch(all);
    expect(box('f1')).toBeChecked();
    expect(box('f11')).not.toBeChecked();
    await press(SUBMIT);
    expect(sent().requiredPlaceIds).toEqual(Array.from({ length: 10 }, (_, i) => `f${i + 1}`));
  });

  it('starts one recalculation on a double tap', async () => {
    jest.mocked(generateAppTripPlan).mockReturnValue(new Promise(() => {}));
    await openWithPick();
    await press('Przelicz plan (1)');
    const submit = button(SUBMIT);
    await fireEvent.press(submit);
    await fireEvent.press(submit);
    await settle();
    expect(generateAppTripPlan).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Układam plan podróży…')).toBeOnTheScreen();
  });

  it('starts one recalculation when both taps land before the sheet closes', async () => {
    jest.mocked(generateAppTripPlan).mockReturnValue(new Promise(() => {}));
    await openWithPick();
    await press('Przelicz plan (1)');
    const { onClick } = button(SUBMIT).props;
    await act(async () => {
      onClick({});
      onClick({});
    });
    await settle();
    expect(generateAppTripPlan).toHaveBeenCalledTimes(1);
  });

  it('keeps plan and selection after a failure, and offers the list when places do not fit', async () => {
    jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanPlaceUnavailableError('x'));
    server = [request(1)];
    await openWithPick();
    await press('Przelicz plan (2)');
    await fireEvent.press(box('f1'));
    await press(SUBMIT);
    expect(screen.getByText(fit)).toBeOnTheScreen();
    expect(screen.getByText('Why p1')).toBeOnTheScreen();
    expect(button('Przelicz plan (2)')).toBeOnTheScreen();
    await press('Wróć do wybranych miejsc');
    expect(box('f1')).not.toBeChecked();
    expect(box('d1')).toBeChecked();
  });

  it.each(['failed', 'offline', 'limit_reached', 'no_places'] as const)('keeps the selection after %s', async (kind) => {
    jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanCallError(kind, 'x'));
    await openWithPick();
    await press('Przelicz plan (1)');
    await press(SUBMIT);
    expect(button('Przelicz plan (1)')).toBeOnTheScreen();
    expect(screen.getByText('Why p1')).toBeOnTheScreen();
    expect(screen.queryByText('Plan przeliczony.')).toBeNull();
  });

  it('opens the PRO sheet when the server says PRO ran out', async () => {
    jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanCallError('pro_required', 'x'));
    await openWithPick();
    await press('Przelicz plan (1)');
    await press(SUBMIT);
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
  });

  it('opens the wizard with the places kept when the plan has no settings', async () => {
    saved = planOf({ settings: null });
    await openWithPick();
    await press('Przelicz plan (1)');
    expect(sheet().getByText(/zastąpi obecny.*Najpierw wybierzesz ustawienia planu\./)).toBeOnTheScreen();
    await press(NEXT);
    expect(generateAppTripPlan).not.toHaveBeenCalled();
    expect(screen.getByText('Wybrane miejsca: 1')).toBeOnTheScreen();
    await press('Ułóż plan');
    expect(sent().requiredPlaceIds).toEqual(['d1']);
  });

  it('opens the wizard for a trip without a plan', async () => {
    saved = null;
    await openWithPick();
    await goPlan();
    expect(query(BAR)).toBeNull();
    expect(query('Ułóż plan z AI')).toBeNull();
    await press('Ułóż plan z miejscami (1)');
    expect(sheet().getByText(/pierwszego planu.*Najpierw wybierzesz ustawienia planu\./)).toBeOnTheScreen();
    await press(NEXT);
    await press('Ułóż plan');
    expect(sent()).toMatchObject({ requiredPlaceIds: ['d1'], scope: { kind: 'city_only' } });
    expect(screen.getByText('Plan gotowy.')).toBeOnTheScreen();
    expect(query(NO_PLAN_BAR)).toBeNull();
  });

  it('the recalculated plan and the place names are requested with the id locale', async () => {
    server = [request(1)];
    await openWithPick();
    await press('Przelicz plan (2)');
    await act(async () => void (await i18n.changeLanguage('id')));
    await settle();
    expect(jest.mocked(fetchAppPlaceDetails).mock.calls.at(-1)![1]).toBe('id');
    await press(i18n.t('plan.places.submit'));
    expect(sent().locale).toBe('id');
  });
});

describe('Added stop card', () => {
  const show = async (addedBy: string, { owner = true } = {}) => {
    saved = planOf({}, [item('d1', { addedBy })]);
    await open({ owner });
  };

  it.each<[string, string, boolean, string, string]>([
    ['the organizer viewing their own', 'owner', true, 'Dodane przez Ciebie', 'Added by you'],
    ['a friend viewing the organizer', 'owner', false, 'Dodane przez: Kuba', 'Added by Kuba'],
    ['a friend addition', uuid(900), true, 'Dodane przez: Ola', 'Added by Ola'],
  ])('names %s in both languages', async (_, addedBy, owner, pl, en) => {
    await show(addedBy, { owner });
    expect(screen.getByText(pl)).toBeOnTheScreen();
    expect(screen.queryByText('Why d1')).toBeNull();
    expect(screen.queryByText('Sugestia AI')).toBeNull();
    expect(screen.queryByText(/propozycj.* AI/)).toBeNull();
    expect(button(`Otwórz w Mapach Google, ${nameOf('d1')}`)).toBeOnTheScreen();
    expect(button(new RegExp(`^Dostosuj: ${nameOf('d1')}`))).toBeOnTheScreen();
    expect(within(screen.getByTestId('day-action-group')).getByRole('button', { name: 'Dostosuj dzień 1' })).toBeOnTheScreen();
    await act(async () => void (await i18n.changeLanguage('en')));
    await settle();
    expect(screen.getByText(en)).toBeOnTheScreen();
  });

  it('calls a member who left a friend, never the organizer', async () => {
    await show(uuid(901), { owner: false });
    expect(screen.getByText('Dodane przez: Znajomy')).toBeOnTheScreen();
    expect(screen.queryByText('Dodane przez: Kuba')).toBeNull();
    await act(async () => void (await i18n.changeLanguage('en')));
    await settle();
    expect(screen.getByText('Added by a friend')).toBeOnTheScreen();
  });

  it('keeps the caption offline, with a numbered title', async () => {
    jest.mocked(fetchAppPlaceDetails).mockRejectedValue(new TripPlanCallError('offline', 'x'));
    await show('owner');
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(screen.getByText('Miejsce 1')).toBeOnTheScreen();
    expect(screen.getByText('Dodane przez Ciebie')).toBeOnTheScreen();
  });

  it('warns that regenerating removes added places', async () => {
    await show('owner');
    await press('Ułóż od zera');
    expect(screen.getByText(/Dodane miejsca też znikną\./)).toBeOnTheScreen();
  });
});

describe('Friends proposals sheet, places', () => {
  const pending = () => request(1, { status: 'pending' });

  it('accepts a place into the list', async () => {
    server = [pending()];
    await open();
    await press('Propozycje znajomych (1)');
    expect(sheet().getByText('Nowe miejsce do planu')).toBeOnTheScreen();
    expect(sheet().getByText(nameOf('f1'))).toBeOnTheScreen();
    await press('Dodaj do wybranych');
    expect(acceptAppPlanChange).toHaveBeenCalledWith({ action: 'accept', tripId: TRIP_ID, requestId: uuid(1) });
    expect(screen.getByText('Miejsce czeka na ułożenie planu.')).toBeOnTheScreen();
    expect(button('Przelicz plan (1)')).toBeOnTheScreen();
  });

  it('is reachable without a plan and can be turned down', async () => {
    saved = null;
    server = [pending()];
    await open();
    await press('Propozycje znajomych (1)');
    await press('Nie dodawaj');
    expect(rejectAppPlanChange).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Propozycja odrzucona.')).toBeOnTheScreen();
  });

  it('leads to the PRO sheet, inside the proposals sheet, without PRO', async () => {
    mockPro = false;
    server = [pending()];
    await open();
    await press('Propozycje znajomych (1)');
    await press('Dodaj do wybranych, funkcja PRO');
    const sheets = screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true });
    expect(sheets).toHaveLength(2);
    expect(within(sheets[0]!).getByRole('header', { name: 'Odblokuj PRO', includeHiddenElements: true })).toBeTruthy();
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expect(acceptAppPlanChange).not.toHaveBeenCalled();
  });
});

describe('After the UI review', () => {
  it('confirms every pick with a snackbar', async () => {
    await open();
    await goDiscover();
    await press(add('d1'));
    expect(screen.getByText('Miejsce czeka na ułożenie planu.')).toBeOnTheScreen();
    await act(async () => void (await jest.advanceTimersByTimeAsync(5000)));
    await press(add('d2'));
    expect(screen.getByText('Miejsce czeka na ułożenie planu.')).toBeOnTheScreen();
  });

  it('shows who proposed a waiting place under the selected button', async () => {
    server = [request(1, { target: { kind: 'place', placeId: 'd1' } })];
    await open();
    await goDiscover();
    expect(button(add('d1'))).toBeSelected();
    expect(button(add('d1'))).toBeDisabled();
    expect(screen.getByText('Propozycja: Ola')).toBeOnTheScreen();
  });

  it('announces a new waiting note to the friend', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await open({ owner: false });
    await goDiscover();
    await press(`Zaproponuj do planu: ${nameOf('d1')}`);
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Czeka na organizatora');
    expect(screen.getByText('Czeka na organizatora')).toHaveProp('accessibilityLiveRegion', 'polite');
  });

  it('tells a friend their place was accepted and waits for the recalculation', async () => {
    server = [request(1, { target: { kind: 'place', placeId: 'd1' }, requestedBy: LOCAL_PROFILE_ID })];
    await open({ owner: false });
    await goDiscover();
    expect(screen.getByText('Przyjęte, czeka na ułożenie planu')).toBeOnTheScreen();
    expect(screen.queryByText('Czeka na organizatora')).toBeNull();
  });

  it('centres a status note in a 48 dp row', async () => {
    await open();
    await goDiscover();
    expect(StyleSheet.flatten(screen.getByTestId('place-note').props.style)).toMatchObject({ minHeight: 48, justifyContent: 'center' });
  });

  it('offers no empty-state action while places are selected, also with the bar hidden', async () => {
    const keyboard = mockKeyboard();
    saved = null;
    server = [request(1)];
    await open();
    await keyboard.showKeyboard();
    expect(query(NO_PLAN_BAR)).toBeNull();
    expect(query('Ułóż plan z AI')).toBeNull();
  });

  it('offers no empty-state action before the waiting places are known', async () => {
    saved = null;
    jest.mocked(fetchAppPlanChangeRequests).mockReturnValue(new Promise(() => {}));
    await open();
    expect(screen.getByText('Nie masz jeszcze planu podróży')).toBeOnTheScreen();
    expect(query('Ułóż plan z AI')).toBeNull();
  });

  it('leaves the free first plan open without PRO, and the places keep waiting', async () => {
    mockPro = false;
    saved = null;
    server = [request(1)];
    await open();
    await press('Ułóż plan z AI');
    expect(screen.queryByText(/Wybrane miejsca/)).toBeNull();
    await press('Ułóż plan');
    // The empty list is the schema default, as before places existed.
    expect(sent().requiredPlaceIds).toEqual([]);
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expect(rejectAppPlanChange).not.toHaveBeenCalled();
    expect(button('Przelicz plan (1), funkcja PRO')).toBeOnTheScreen();
  });

  it('keeps the empty-state button, disabled, offline while the requests hang', async () => {
    saved = null;
    jest.mocked(fetchAppPlanChangeRequests).mockReturnValue(new Promise(() => {}));
    setNetwork({ isConnected: false, isInternetReachable: false });
    await open();
    expect(button('Ułóż plan z AI')).toBeDisabled();
  });

  it.each(['offline', 'unauthorized', 'failed'] as const)('keeps the empty-state button when the requests end with %s', async (kind) => {
    saved = null;
    jest.mocked(fetchAppPlanChangeRequests).mockRejectedValue(new PlanAdjustCallError(kind, 'x'));
    await open();
    expect(button('Ułóż plan z AI')).toBeEnabled();
  });

  it('has no dead button when the destination airport is unknown', async () => {
    saved = null;
    server = [request(1)];
    await open({ destination: 'QQQ' });
    await press('Ułóż plan z miejscami (1)');
    expect(button(NEXT)).toBeDisabled();
    expect(sheet().getByText('Nie rozpoznajemy lotniska tej wycieczki, więc nie możemy ułożyć planu.')).toBeOnTheScreen();
    // In place of the warning, not below it.
    expect(sheet().queryByText(/pierwszego planu/)).toBeNull();
    await fireEvent.press(box('f1'));
    expect(sheet().queryByText('Zaznacz co najmniej jedno miejsce.')).toBeNull();
  });

  it('opens the PRO sheet instead of generating when PRO ends with the sheet open', async () => {
    server = [request(1)];
    await open();
    await press('Przelicz plan (1)');
    mockPro = false;
    // The status is read again once the subscription is gone; a blip in the connection renders the screen with it.
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    await press(SUBMIT);
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expect(generateAppTripPlan).not.toHaveBeenCalled();
  });

  it('ticks the remaining place after the first ten went into the plan', async () => {
    server = Array.from({ length: 11 }, (_, i) => request(i + 1));
    await open();
    await press('Przelicz plan (10)');
    await press(SUBMIT);
    await press('Przelicz plan (1)');
    expect(box('f11')).toBeChecked();
    expect(button(SUBMIT)).toBeEnabled();
  });

  it('says why a place cannot be added when ten already wait, and lets it be tried again', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    server = [request(1, { status: 'pending' })];
    jest.mocked(acceptAppPlanChange).mockRejectedValueOnce(new PlanAdjustCallError('limit_reached', 'x'));
    await open();
    await press('Propozycje znajomych (1)');
    await press('Dodaj do wybranych');
    const text = 'Na ułożenie planu czeka już 10 miejsc. Ułóż plan albo usuń jedno z wybranych.';
    expect(sheet().getByText(text)).toBeOnTheScreen();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(text);
    expect(sheet().queryByText(/3 propozycje/)).toBeNull();
    await press('Dodaj do wybranych');
    expect(acceptAppPlanChange).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Miejsce czeka na ułożenie planu.')).toBeOnTheScreen();
  });

  it('takes the limits in the copy from the schema constant', () => {
    for (const language of ['pl', 'en']) {
      const t = i18n.getFixedT(language);
      expect(t('plan.places.error.limit', { max: 7 })).toContain('7');
      expect(t('plan.places.listFull', { max: 7 })).toContain('7');
    }
    expect(i18n.getFixedT('en')('plan.places.listFull', { max: 10 })).toBe('10 places already wait for the next itinerary. Build it or remove one of the selected places.');
  });

  it('keeps one row per place and a fixed footer in the sheet', async () => {
    server = [request(1)];
    await open();
    await goDiscover();
    await press(add('d1'));
    await press('Przelicz plan (2)');
    const list = within(screen.getByTestId('places-list'));
    expect(list.getAllByRole('checkbox')).toHaveLength(2);
    expect(list.getByRole('button', { name: `Usuń z wybranych: ${nameOf('f1')}` })).toHaveStyle({ width: 48, height: 48 });
    expect(list.queryByRole('button', { name: SUBMIT })).toBeNull();
    expect(list.queryByText(/zastąpi obecny/)).toBeNull();
    expect(sheet().getByText('Odznaczone miejsca zostaną na później.')).toBeOnTheScreen();
  });

  it('closes the removal question when the place disappears meanwhile', async () => {
    server = [request(1), request(2)];
    await open();
    await press('Przelicz plan (2)');
    await press(`Usuń z wybranych: ${nameOf('f1')}`);
    server = [request(2)];
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    await act(async () => void (await jest.advanceTimersByTimeAsync(1000)));
    expect(screen.queryByText('Usunąć to miejsce z wybranych?')).toBeNull();
    expect(rejectAppPlanChange).not.toHaveBeenCalled();
  });

  it.each<[PlanAdjustErrorKind, string]>([
    ['expired', 'Plan w międzyczasie się zmienił.'],
    ['already_in_plan', 'Jest w planie'],
  ])('says the right thing about a place proposal after %s', async (kind, text) => {
    server = [request(1, { status: 'pending' }), request(2, { status: 'pending' })];
    jest.mocked(acceptAppPlanChange).mockRejectedValue(new PlanAdjustCallError(kind, 'x'));
    await open();
    await press('Propozycje znajomych (2)');
    await fireEvent.press(screen.getAllByRole('button', { name: /^Ola, Nowe miejsce do planu/ })[0]!);
    await settle();
    await press('Dodaj do wybranych');
    expect(sheet().getByText(text)).toBeOnTheScreen();
    if (kind === 'expired') expect(sheet().queryByText('Jest w planie')).toBeNull();
  });

  it('has its own text when the place name cannot be loaded', async () => {
    server = [request(1, { status: 'pending' })];
    unnamedIds = ['f1'];
    await open();
    await press('Propozycje znajomych (1)');
    expect(sheet().getByText('Nie udało się wczytać nazwy miejsca. Bez niej nie można go dodać.')).toBeOnTheScreen();
  });

  it.each([
    ['does not fit', () => new TripPlanPlaceUnavailableError('x'), fit],
    ['failed', () => new TripPlanCallError('failed', 'x'), 'Nie udało się ułożyć planu'],
  ])('gives the error after generating (%s) an alert role', async (_, error, text) => {
    jest.mocked(generateAppTripPlan).mockRejectedValue(error());
    await open();
    await goDiscover();
    await press(add('d1'));
    await press('Przelicz plan (1)');
    await press(SUBMIT);
    expect(screen.getByText(text)).toHaveProp('accessibilityRole', 'alert');
  });

  it('says "Start over" instead of "Generate again"', async () => {
    await i18n.changeLanguage('en');
    await open();
    expect(button('Start over')).toBeOnTheScreen();
    expect(query('Generate again')).toBeNull();
  });

  it('has the English copy of the review', () => {
    const t = i18n.getFixedT('en');
    expect(t('plan.places.accepted')).toBe('Accepted, waits for the next itinerary');
    expect(t('plan.places.next')).toBe('Continue');
    expect(t('plan.places.settingsFirst')).toBe("You'll choose the itinerary settings first.");
    expect(t('plan.places.barFirst', { n: 2 })).toBe('Plan with places (2)');
    expect(t('plan.places.ready')).toBe('Itinerary ready.');
    expect(t('plan.places.later')).toBe('Unticked places stay for later.');
    expect(t('plan.places.removeTitle')).toBe('Remove this place from selected?');
    expect(t('plan.places.removeMessage', { name: 'Ola' })).toBe("The suggestion from Ola will be declined. This can't be undone.");
    expect(t('plan.requests.dontAdd')).toBe("Don't add");
    expect(t('plan.requests.declined')).toBe('Suggestion declined.');
    expect(t('plan.requests.newPlace')).toBe('New place for the itinerary');
    expect(t('plan.requests.addToList')).toBe('Add to selected');
    expect(t('plan.requests.placeNameError')).toBe("Couldn't load the place name. You need it to add the place.");
    expect(t('plan.places.full', { max: 10 })).toBe('10 places are already selected. Untick one or build the itinerary.');
    expect(t('plan.places.doesNotFit')).toBe("Couldn't add all selected places. Untick some of them, for example the farthest.");
    expect(t('plan.places.error.alreadyPending')).toBe('This place is already waiting for a decision or for the next itinerary.');
    expect(t('plan.requests.placeAccepted')).toBe('The place waits for the next itinerary.');
    expect(t('plan.places.unlistLabel', { name: 'X' })).toBe('Remove from selected: X');
    expect(t('plan.places.removeError')).toBe("Couldn't remove the place from selected. Try again.");
    expect(t('plan.places.tickOne')).toBe('Tick at least one place.');
    expect(t('plan.places.noAirport')).toBe("We don't recognise this trip's airport, so we can't build an itinerary.");
    for (const key of ['warning', 'warningFirst', 'overflow']) expect(t(`plan.places.${key}`, { max: 3 })).not.toMatch(/\bplans?\b/i);
  });
});

describe('Second UI review', () => {
  it.each([
    ['with a plan', 'Przelicz plan (1)', () => planOf()],
    ['without a plan', 'Ułóż plan z miejscami (1)', () => null],
  ])('opens the PRO sheet from the bar without PRO, %s', async (_, name, stored) => {
    mockPro = false;
    saved = stored();
    server = [request(1)];
    await open();
    await press(`${name}, funkcja PRO`);
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    // The only sheet is the PRO one: the places sheet did not open.
    expect(screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
    expect(within(screen.getByTestId('recalculate-bar')).getAllByTestId('pro-badge', { includeHiddenElements: true })).toHaveLength(1);
    // The sheet is modal; the screen behind it is reached again once it is closed.
    await press('Zamknij');
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Odblokuj PRO' })).toBeNull());
    if (!saved) expect(button('Ułóż plan z AI')).toBeEnabled();
    mockPro = true;
    await goDiscover();
    expect(button(name)).toBeOnTheScreen();
    expect(query(`${name}, funkcja PRO`)).toBeNull();
  });

  it("drops the PRO sheet's paywall error once a later press opens the paywall (bar)", async () => {
    mockPro = false;
    mockConfirmed = false;
    server = [request(1)];
    await open();
    const error = 'Nie udało się otworzyć oferty. Spróbuj ponownie.';
    await press('Przelicz plan (1), funkcja PRO');
    await press('Zobacz subskrypcję');
    expect(screen.getByText(error)).toBeOnTheScreen();
    mockConfirmed = true;
    // A network blip renders the bar again, so it sees the confirmed identity.
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    await settle();
    await press('Zobacz subskrypcję');
    expect(RevenueCatUI.presentPaywall).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(error)).toBeNull();
  });

  it('shows only the bar offline without a plan while places are selected', async () => {
    saved = null;
    server = [request(1)];
    await open();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await settle();
    expect(button('Ułóż plan z miejscami (1)')).toBeDisabled();
    expect(query('Ułóż plan z AI')).toBeNull();
  });

  it.each([
    [1.3, false],
    [1.31, true],
  ])('at font scale %s puts the sheet footer inside the list: %s', async (scale, inside) => {
    mockFontScale = scale;
    server = [request(1)];
    await open();
    await press('Przelicz plan (1)');
    expect(sheet().getByRole('button', { name: SUBMIT })).toBeOnTheScreen();
    expect(!!within(screen.getByTestId('places-list')).queryByRole('button', { name: SUBMIT })).toBe(inside);
  });

  it('hides the confirmation when the pick is undone', async () => {
    await open();
    await goDiscover();
    await press(add('d1'));
    await press(add('d1'));
    expect(screen.queryByText('Miejsce czeka na ułożenie planu.')).toBeNull();
  });

  it('asks for a tick only when nothing is ticked', async () => {
    server = [request(1)];
    await open();
    await press('Przelicz plan (1)');
    const hint = 'Zaznacz co najmniej jedno miejsce.';
    expect(sheet().queryByText(hint)).toBeNull();
    await fireEvent.press(box('f1'));
    expect(sheet().getByText(hint)).toBeOnTheScreen();
  });

  it('does not ask for a tick when no place can be ticked', async () => {
    unnamedIds = ['f1'];
    server = [request(1)];
    await open();
    await press('Przelicz plan (1)');
    expect(sheet().queryByText('Zaznacz co najmniej jedno miejsce.')).toBeNull();
  });
});

// PRO for one trip (trip-pro step 5): the four hosts of this file (Discover note, card action, bar, proposals) lock only a free trip.
describe('PRO for one trip', () => {
  const LOCK = /funkcja PRO/;
  const read = async () => {
    await waitFor(() => expect(fetchAppTripUnlocked).toHaveBeenCalled());
    await settle();
  };

  it('an unlocked trip without a subscription has no lock, note or badge anywhere, and selects and recalculates normally', async () => {
    mockPro = false;
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    server = [request(1)];
    await open();
    await goDiscover();
    await read();
    expect(screen.queryByText('Dodawanie miejsc do planu to funkcja PRO.')).toBeNull();
    expect(screen.queryAllByTestId('pro-badge', { includeHiddenElements: true })).toHaveLength(0);
    expect(query(LOCK)).toBeNull();
    await press(add('d1'));
    expect(button(add('d1'))).toBeSelected();
    expect(button('Przelicz plan (2)')).toBeOnTheScreen();
    await press('Przelicz plan (2)');
    // The places sheet opened, not the PRO one.
    expect(screen.getAllByTestId('bottom-sheet')).toHaveLength(1);
    expect(screen.queryByRole('header', { name: 'Odblokuj PRO' })).toBeNull();
  });

  it('a trip whose unlock is not known has no lock, and the first server pro_required opens the PRO sheet', async () => {
    mockPro = false;
    jest.mocked(fetchAppTripUnlocked).mockRejectedValue(new TripPlanCallError('failed', 'x'));
    jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanCallError('pro_required', 'x'));
    server = [request(1)];
    await open();
    await goDiscover();
    await read();
    expect(screen.queryByText('Dodawanie miejsc do planu to funkcja PRO.')).toBeNull();
    expect(query(LOCK)).toBeNull();
    await press('Przelicz plan (1)');
    await press(SUBMIT);
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
  });

  it('while RevenueCat has not answered there is no lock either', async () => {
    mockPro = null;
    server = [request(1)];
    await open();
    await goDiscover();
    await read();
    expect(screen.queryByText('Dodawanie miejsc do planu to funkcja PRO.')).toBeNull();
    expect(query(LOCK)).toBeNull();
  });

  it('another trip that was unlocked does not unlock this one', async () => {
    mockPro = false;
    jest.mocked(fetchAppTripUnlocked).mockImplementation(async (tripId) => tripId !== TRIP_ID);
    server = [request(1)];
    await open();
    await goDiscover();
    await read();
    expect(jest.mocked(fetchAppTripUnlocked).mock.calls.map(([tripId]) => tripId)).toContain(TRIP_ID);
    expect(screen.getByText('Dodawanie miejsc do planu to funkcja PRO.')).toBeOnTheScreen();
    expect(button(`${add('d1')}, funkcja PRO`)).toBeOnTheScreen();
    expect(button('Przelicz plan (1), funkcja PRO')).toBeOnTheScreen();
  });

  it('after buying PRO for the trip from a card, every lock of the trip is gone', async () => {
    mockPro = false;
    jest.mocked(unlockAppTrip).mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    server = [request(1)];
    await open();
    await goDiscover();
    await press(`${add('d1')}, funkcja PRO`);
    await press('Odblokuj za 20,00 zł');
    await press('Gotowe');
    await waitFor(() => expect(screen.queryByRole('header', { name: 'PRO odblokowane' })).toBeNull());
    expect(screen.queryByText('Dodawanie miejsc do planu to funkcja PRO.')).toBeNull();
    expect(query(LOCK)).toBeNull();
    await press(add('d1'));
    expect(button(add('d1'))).toBeSelected();
  });
});
