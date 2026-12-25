import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState, ScrollView, StyleSheet, View, type AppStateStatus } from 'react-native';

import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';

import { acceptAppPlanChange, fetchAppPlanChangeRequests, rejectAppPlanChange } from '@/data/app-plan-adjust';
import { fetchAppPlaceDetails, fetchAppTripPlan } from '@/data/app-trip-plan';
import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { LOCAL_PROFILE_ID } from '@/data/profile-repository';
import { PlanAdjustCallError, type PlanAdjustErrorKind } from '@/data/plan-adjust';
import { TripPlanCallError } from '@/data/trip-plan';
import { useCurrentTrip } from '@/hooks/useTrips';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import type { PlaceDetails, PlanChangeRequest, PlanChangeTarget, TripPlan } from '@/schemas';
import { repositoryWithProfile, setAppProfileRepository } from '@/test/fake-profile-repository';
import { setNetwork } from '@/test/mock-network';
import { semantic, tokens } from '@/theme/tokens';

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
// A tiny store, so a purchase re-renders the screen like the real provider does.
// null: RevenueCat has not answered yet (neither a lock nor an offer is shown then).
let mockPro: boolean | null = true;
let mockConfirmed = true;
const mockProListeners = new Set<() => void>();
const mockUseProStatus = () =>
  jest.requireActual('react').useSyncExternalStore(
    (listener: () => void) => (mockProListeners.add(listener), () => mockProListeners.delete(listener)),
    () => mockPro,
  ) as boolean | null;
jest.mock('@/providers/Purchases', () => ({
  ...jest.requireActual('@/providers/Purchases'),
  useIsPro: () => mockUseProStatus() === true,
  useProStatus: () => mockUseProStatus(),
  useIsProIdentityConfirmed: () => mockConfirmed,
}));
const setPro = (value: boolean | null) => {
  mockPro = value;
  mockProListeners.forEach((listener) => listener());
};

const TRIP_ID = '00000000-0000-4000-8000-0000000000a1';
const OLA = '00000000-0000-4000-8000-0000000000c1';
const FRIEND = '00000000-0000-4000-8000-0000000000ff';
const ID1 = '00000000-0000-4000-8000-0000000000b1';
const ID2 = '00000000-0000-4000-8000-0000000000b2';
const DATE = '2030-05-01';
const item = (placeId: string, slot: 'morning' | 'afternoon' | 'evening') => ({ placeId, slot, reason: `Why ${placeId}`, forPeople: ['owner'] });
const plan: TripPlan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T10:00:00+01:00',
  days: [{ date: DATE, cityIata: 'LIS', items: [item('p1', 'morning'), item('p2', 'morning'), item('p3', 'afternoon')] }],
};
const named = (placeId: string, name: string): PlaceDetails => ({ placeId, name, address: null, googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location: null });
const ALL: Record<string, PlaceDetails> = { p1: named('p1', 'Alfama'), p2: named('p2', 'Belem'), p3: named('p3', 'Chiado'), n1: named('n1', 'Gulbenkian'), n2: named('n2', 'Oceanarium') };
const details = async (ids: string[]) => Object.fromEntries(ids.filter((id) => ALL[id]).map((id) => [id, ALL[id]!]));

const itemTarget: PlanChangeTarget = { kind: 'item', date: DATE, slot: 'morning', placeId: 'p1' };
const first = (over: Partial<PlanChangeRequest> = {}): PlanChangeRequest => ({
  id: ID1,
  tripId: TRIP_ID,
  requestedBy: OLA,
  target: itemTarget,
  reason: 'not_for_me',
  replacement: [item('n1', 'morning')],
  replacedPlaceIds: ['p1'],
  status: 'pending',
  createdAt: '2026-12-01T10:00:00+01:00',
  ...over,
});
const second = (over: Partial<PlanChangeRequest> = {}) =>
  first({
    id: ID2,
    target: { kind: 'item', date: DATE, slot: 'afternoon', placeId: 'p3' },
    reason: 'too_far',
    replacement: [item('n2', 'afternoon')],
    replacedPlaceIds: ['p3'],
    createdAt: '2026-12-02T10:00:00+01:00',
    ...over,
  });

// What the server holds, newest first.
let server: PlanChangeRequest[] = [];
const settle = (id: string, status: 'accepted' | 'rejected' | 'expired') => {
  server = server.map((r) => (r.id === id ? { ...r, status } : r));
  return server.find((r) => r.id === id)!;
};
const list = () => jest.mocked(fetchAppPlanChangeRequests);
let appListeners: ((state: AppStateStatus) => void)[] = [];

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

// `as never` on `useCurrentTrip`: only the fields the screen reads, not a full query result.
async function open({ owner = true } = {}) {
  jest.mocked(useCurrentTrip).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      overview: {
        trip: { id: TRIP_ID, ownerId: owner ? LOCAL_PROFILE_ID : FRIEND, destination: 'LIS', travellerCount: 1 },
        members: [{ id: 'm1', userId: OLA, displayName: 'Ola', interests: [] }],
      },
    },
  } as never);
  setAppProfileRepository(await repositoryWithProfile());
  await renderRouter({ _layout: Layout, plan: PlanScreen, profile: () => <View />, 'pro-welcome': () => <View /> }, { initialUrl: '/plan' });
  await screen.findByText('Why p1');
  await act(async () => {});
}

const ENTRY = /^Propozycje znajomych|^Friends' suggestions/;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const query = (name: string | RegExp) => screen.queryByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));
const sheet = () => within(screen.getByTestId('bottom-sheet'));
// Two sheets while the PRO one is open: it renders inside the proposals sheet, so it comes second in the tree.
const allSheets = () => screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true });
const proSheet = () => within(allSheets()[1]!);
const expectProSheetInside = () => {
  expect(allSheets()).toHaveLength(2);
  expect(within(allSheets()[0]!).getByRole('header', { name: /^(Odblokuj PRO|Unlock PRO)$/, includeHiddenElements: true })).toBeTruthy();
};
const closeProSheet = async () => {
  await fireEvent.press(proSheet().getByRole('button', { name: 'Zamknij' }));
  await waitFor(() => expect(allSheets()).toHaveLength(1));
};
const openSheet = async () => {
  await press(ENTRY);
  await act(async () => {});
};
const OLA_ALFAMA = 'Ola, Dzień 1, rano: Alfama, Nie dla nas';
const OLA_CHIADO = 'Ola, Dzień 1, popołudnie: Chiado, Za daleko';
const CHANGED = 'Plan w międzyczasie się zmienił.';
const OUTDATED = 'Plan zmienił się po wysłaniu tej propozycji, więc nie można jej już wprowadzić.';
const NAMES_ERROR = 'Nie udało się wczytać nazw miejsc. Bez nich nie można zamienić.';
const OFFLINE = 'Potrzebujesz internetu, aby dostosować plan.';
const LIST_ERROR = 'Nie udało się wczytać propozycji znajomych.';
const announced = () => jest.mocked(AccessibilityInfo.announceForAccessibility);
// React Native types host props as unknown, hence the cast.
const flat = (node: { props: Record<string, unknown> }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

beforeEach(async () => {
  setNetwork({ isConnected: true, isInternetReachable: true });
  await i18n.changeLanguage('pl');
  server = [first()];
  mockPro = true;
  appListeners = [];
  // `as never`: of the subscription only `remove` is used.
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    appListeners.push(listener);
    return { remove: () => (appListeners = appListeners.filter((l) => l !== listener)) } as never;
  });
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {}).mockClear();
  jest.mocked(RevenueCatUI.presentPaywall).mockReset().mockResolvedValue(PAYWALL_RESULT.CANCELLED);
  jest.mocked(fetchAppTripUnlocked).mockReset().mockResolvedValue(false);
  jest.mocked(unlockAppTrip).mockReset().mockResolvedValue('no_purchase');
  jest.mocked(fetchAppTripPlan).mockReset().mockResolvedValue(plan);
  jest.mocked(fetchAppPlaceDetails).mockReset().mockImplementation(details);
  list().mockReset().mockImplementation(async () => server);
  jest.mocked(acceptAppPlanChange)
    .mockReset()
    .mockImplementation(async ({ requestId }) => ({ request: settle(requestId, 'accepted'), plan }));
  jest.mocked(rejectAppPlanChange)
    .mockReset()
    .mockImplementation(async ({ requestId }) => ({ request: settle(requestId, 'rejected') }));
});
afterEach(() => jest.restoreAllMocks());

describe('Proposals entry', () => {
  it('counts pending requests only, in pl and en', async () => {
    server = [second(), first(), first({ id: TRIP_ID, status: 'accepted' })];
    await open();
    expect(button('Propozycje znajomych (2)')).toBeOnTheScreen();
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(await screen.findByRole('button', { name: "Friends' suggestions (2)" })).toBeOnTheScreen();
  });

  it('is absent for a friend', async () => {
    await open({ owner: false });
    expect(query(ENTRY)).toBeNull();
  });

  it('is absent with nothing pending', async () => {
    server = [first({ status: 'rejected' })];
    await open();
    expect(query(ENTRY)).toBeNull();
  });

  it('is absent while the list loads', async () => {
    list().mockReturnValueOnce(new Promise(() => {}));
    await open();
    expect(query(ENTRY)).toBeNull();
    expect(screen.queryByText(LIST_ERROR)).toBeNull();
  });

  it('stays after a failed refresh', async () => {
    await open();
    list().mockRejectedValue(new PlanAdjustCallError('failed', 'x'));
    await act(async () => appListeners.forEach((l) => l('active')));
    await act(async () => {});
    expect(button(ENTRY)).toBeOnTheScreen();
    expect(screen.queryByText(LIST_ERROR)).toBeNull();
  });

  it('says a failed first load to the organizer, with a retry, and keeps the plan', async () => {
    list().mockRejectedValue(new PlanAdjustCallError('failed', 'x'));
    await open();
    expect(await screen.findByText(LIST_ERROR)).toBeOnTheScreen();
    expect(screen.getByText('Why p1')).toBeOnTheScreen();
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(await screen.findByText("Couldn't load friends' suggestions.")).toBeOnTheScreen();
    list().mockImplementation(async () => server);
    await press('Try again');
    expect(await screen.findByRole('button', { name: "Friends' suggestions (1)" })).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't load friends' suggestions.")).toBeNull();
  });

  it('says nothing about a failed load to a friend, or offline', async () => {
    list().mockRejectedValue(new PlanAdjustCallError('failed', 'x'));
    await open({ owner: false });
    await act(async () => {});
    expect(screen.queryByText(LIST_ERROR)).toBeNull();
    screen.unmount();
    await open();
    expect(await screen.findByText(LIST_ERROR)).toBeOnTheScreen();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(screen.queryByText(LIST_ERROR)).toBeNull();
  });

  it('is hidden offline', async () => {
    await open();
    expect(button(ENTRY)).toBeOnTheScreen();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(query(ENTRY)).toBeNull();
  });
});

describe('Proposals sheet', () => {
  it('shows a single proposal open: who, what, reason, old and new', async () => {
    await open();
    await openSheet();
    const s = sheet();
    expect(s.getByRole('header', { name: 'Propozycje znajomych' })).toBeOnTheScreen();
    const header = s.getByRole('header', { name: OLA_ALFAMA });
    expect(flat(within(header).getByText('Ola'))).toEqual(expect.objectContaining({ fontSize: tokens.typography.scale.bodyMedium.fontSize }));
    expect(flat(within(header).getByText('Dzień 1, rano: Alfama'))).toEqual(expect.objectContaining({ fontSize: tokens.typography.scale.body.fontSize }));
    expect(flat(within(header).getByText('Nie dla nas'))).toEqual(expect.objectContaining({ fontSize: tokens.typography.scale.caption.fontSize }));
    expect(s.getByText('O', { includeHiddenElements: true })).toBeTruthy();
    expect(s.queryByText('O')).toBeNull();
    expect(within(s.getByTestId('request-removed')).getByText('Zamiast')).toBeOnTheScreen();
    expect(within(s.getByTestId('request-removed')).getByText('Alfama')).toBeOnTheScreen();
    expect(await s.findByText('Gulbenkian')).toBeOnTheScreen();
    expect(s.getByText('Why n1')).toBeOnTheScreen();
    expect(button('Zamień')).toBeEnabled();
    expect(button('Zostaw bez zmian')).toBeEnabled();
    expect(fetchAppPlaceDetails).toHaveBeenCalledWith(['n1'], 'pl');
  });

  it.each([
    [{ kind: 'slot', date: DATE, slot: 'morning' } as const, ['p1', 'p2'], 'Dzień 1, rano'],
    [{ kind: 'day', date: DATE } as const, ['p1', 'p2', 'p3'], 'Dzień 1'],
  ])('names a %o target', async (target, replacedPlaceIds, what) => {
    server = [first({ target, replacedPlaceIds })];
    await open();
    await openSheet();
    expect(sheet().getByText(what)).toBeOnTheScreen();
    expect(sheet().getByRole('header', { name: `Ola, ${what}, Nie dla nas` })).toBeOnTheScreen();
    expect(await sheet().findByText('Gulbenkian')).toBeOnTheScreen();
  });

  it('previews a removal with a destructive action', async () => {
    server = [first({ reason: 'too_packed', replacement: [] })];
    await open();
    await openSheet();
    const s = sheet();
    expect(within(s.getByTestId('request-removed')).getByText('Zniknie z planu')).toBeOnTheScreen();
    expect(s.queryByText('Zostają')).toBeNull();
    expect(s.queryByText('Nowa propozycja')).toBeNull();
    expect(StyleSheet.flatten(button('Usuń z planu').props.style).backgroundColor).toBe(semantic.error.light);
    expect(query('Zamień')).toBeNull();
  });

  it('previews thinning with what goes and what stays', async () => {
    server = [first({ target: { kind: 'slot', date: DATE, slot: 'morning' }, reason: 'too_packed', replacement: [item('p2', 'morning')], replacedPlaceIds: ['p1', 'p2'] })];
    await open();
    await openSheet();
    const s = sheet();
    expect(within(s.getByTestId('request-removed')).getByText('Alfama')).toBeOnTheScreen();
    expect(within(s.getByTestId('request-staying')).getByText('Belem')).toBeOnTheScreen();
    expect(s.queryByText('Why p2')).toBeNull();
    expect(s.getByText('Zniknie z planu')).toBeOnTheScreen();
    expect(s.getByText('Zostaje')).toBeOnTheScreen();
    expect(button('Usuń z planu')).toBeEnabled();
  });

  it.each([
    ['pl', 'Znikną z planu', 'Zostają'],
    ['en', 'Will be removed', 'Staying'],
  ])('uses plural headings for several places (%s)', async (lang, removed, staying) => {
    await i18n.changeLanguage(lang);
    jest.mocked(fetchAppTripPlan).mockResolvedValue({ ...plan, days: [{ ...plan.days[0]!, items: [...plan.days[0]!.items, item('n1', 'evening')] }] });
    server = [first({ target: { kind: 'day', date: DATE }, reason: 'too_packed', replacement: [item('p1', 'morning'), item('p2', 'morning')], replacedPlaceIds: ['p1', 'p2', 'p3', 'n1'] })];
    await open();
    await openSheet();
    expect(sheet().getByText(removed)).toBeOnTheScreen();
    expect(sheet().getByText(staying)).toBeOnTheScreen();
  });

  it.each([
    ['pl', 'Znajomy, Dzień 1, rano: Alfama, Nie dla nas'],
    ['en', 'A friend, Day 1, morning: Alfama, Not for us'],
  ])('calls an unlinked requester a friend (%s)', async (lang, title) => {
    await i18n.changeLanguage(lang);
    server = [first({ requestedBy: FRIEND })];
    await open();
    await openSheet();
    expect(sheet().getByRole('header', { name: title })).toBeOnTheScreen();
  });

  it('collapses several proposals, oldest first, one open at a time', async () => {
    server = [second(), first()];
    await open();
    await openSheet();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf(OLA_ALFAMA)).toBeLessThan(tree.indexOf(OLA_CHIADO));
    expect(query('Zostaw bez zmian')).toBeNull();
    await press(OLA_ALFAMA);
    expect(button(OLA_ALFAMA).props.accessibilityState.expanded).toBe(true);
    expect(await sheet().findByText('Gulbenkian')).toBeOnTheScreen();
    await press(OLA_CHIADO);
    expect(await sheet().findByText('Oceanarium')).toBeOnTheScreen();
    expect(sheet().queryByText('Gulbenkian')).toBeNull();
    expect(button(OLA_ALFAMA).props.accessibilityState.expanded).toBe(false);
    await press(OLA_CHIADO);
    expect(query('Zostaw bez zmian')).toBeNull();
  });

  it('adds a proposal that arrives while open, without closing the one shown', async () => {
    await open();
    await openSheet();
    server = [second(), first()];
    await act(async () => appListeners.forEach((l) => l('active')));
    expect(await screen.findByRole('button', { name: OLA_CHIADO })).toBeOnTheScreen();
    expect(button(OLA_ALFAMA).props.accessibilityState.expanded).toBe(true);
    expect(sheet().getByText('Gulbenkian')).toBeOnTheScreen();
  });

  it('accepts, keeps the sheet for the rest and closes after the last one', async () => {
    server = [second(), first()];
    await open();
    await openSheet();
    await press(OLA_ALFAMA);
    await sheet().findByText('Gulbenkian');
    await press('Zamień');
    expect(acceptAppPlanChange).toHaveBeenCalledWith({ action: 'accept', tripId: TRIP_ID, requestId: ID1 });
    const line = await sheet().findByText('Plan zmieniony.');
    expect(line.props.accessibilityLiveRegion).toBe('polite');
    expect(flat(line)).toEqual(expect.objectContaining({ fontSize: tokens.typography.scale.caption.fontSize }));
    expect(announced()).toHaveBeenCalledWith('Plan zmieniony.');
    expect(screen.queryByTestId('snackbar')).toBeNull();
    await waitFor(() => expect(query(OLA_ALFAMA)).toBeNull());
    // The only one left is shown open.
    expect(await sheet().findByText('Oceanarium')).toBeOnTheScreen();
    await press('Zostaw bez zmian');
    expect(rejectAppPlanChange).toHaveBeenCalledWith({ action: 'reject', tripId: TRIP_ID, requestId: ID2 });
    expect(await screen.findByText('Zostaje bez zmian.')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId('bottom-sheet')).toBeNull());
    expect(query(ENTRY)).toBeNull();
  });

  it('says "Kept as is." in English', async () => {
    await i18n.changeLanguage('en');
    await open();
    await openSheet();
    await press('Keep as is');
    expect(await screen.findByText('Kept as is.')).toBeOnTheScreen();
  });

  it('sends one action once and locks everything else while saving', async () => {
    jest.mocked(acceptAppPlanChange).mockReturnValue(new Promise(() => {}));
    server = [second(), first()];
    await open();
    await openSheet();
    await press(OLA_ALFAMA);
    await sheet().findByText('Gulbenkian');
    const replace = button('Zamień');
    const keep = button('Zostaw bez zmian');
    await fireEvent.press(replace);
    await fireEvent.press(replace);
    await fireEvent.press(keep);
    expect(acceptAppPlanChange).toHaveBeenCalledTimes(1);
    expect(rejectAppPlanChange).not.toHaveBeenCalled();
    expect(button('Zostaw bez zmian')).toBeDisabled();
    expect(button(OLA_CHIADO)).toBeDisabled();
    expect(sheet().queryByRole('button', { name: 'Zamknij' })).toBeNull();
  });

  it('blocks accept while a reject is saving', async () => {
    jest.mocked(rejectAppPlanChange).mockReturnValue(new Promise(() => {}));
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    const replace = button('Zamień');
    await press('Zostaw bez zmian');
    await fireEvent.press(replace);
    expect(acceptAppPlanChange).not.toHaveBeenCalled();
    expect(button('Zamień')).toBeDisabled();
  });

  // The cast keeps the rows typed as tuples for `it.each`.
  it.each([
    ['failed', 'Nie udało się zapisać zmiany. Spróbuj ponownie.', false],
    ['offline', 'Potrzebujesz internetu, aby dostosować plan.', false],
    ['unauthorized', 'Zaloguj się ponownie, aby dostosować plan.', false],
    ['forbidden', 'Nie masz dostępu do tej wycieczki.', true],
  ] as [PlanAdjustErrorKind, string, boolean][])('shows a %s error at the proposal', async (kind, text, blocked) => {
    jest.mocked(acceptAppPlanChange).mockRejectedValue(new PlanAdjustCallError(kind, 'x'));
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    await press('Zamień');
    expect((await sheet().findByText(text)).props.accessibilityLiveRegion).toBe('polite');
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(text);
    expect(button('Zamień').props.accessibilityState.disabled).toBe(blocked);
    expect(button('Zostaw bez zmian')).toBeEnabled();
  });

  it('shows a reject error at the proposal', async () => {
    jest.mocked(rejectAppPlanChange).mockRejectedValue(new PlanAdjustCallError('failed', 'x'));
    await open();
    await openSheet();
    await press('Zostaw bez zmian');
    expect(await sheet().findByText('Nie udało się zapisać zmiany. Spróbuj ponownie.')).toBeOnTheScreen();
  });

  it('offers the paywall on pro_required and still lets reject', async () => {
    jest.mocked(acceptAppPlanChange).mockRejectedValue(new PlanAdjustCallError('pro_required', 'x'));
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    await press('Zamień');
    expect(await sheet().findByText('Dostosowanie planu wymaga PRO.')).toBeOnTheScreen();
    await press('Zobacz PRO');
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expectProSheetInside();
    await closeProSheet();
    await press('Zostaw bez zmian');
    expect(await screen.findByText('Zostaje bez zmian.')).toBeOnTheScreen();
  });

  it('after buying PRO for the trip from inside the sheet, the same proposal can be accepted without reopening it', async () => {
    setPro(null);
    jest.mocked(acceptAppPlanChange).mockRejectedValueOnce(new PlanAdjustCallError('pro_required', 'x'));
    jest.mocked(unlockAppTrip).mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    await press('Zamień');
    expect(await sheet().findByText('Dostosowanie planu wymaga PRO.')).toBeOnTheScreen();
    await press('Zobacz PRO');
    await fireEvent.press(await proSheet().findByRole('button', { name: 'Odblokuj za 20,00 zł' }));
    await fireEvent.press(await proSheet().findByRole('button', { name: 'Gotowe' }));
    await waitFor(() => expect(allSheets()).toHaveLength(1));
    await press('Zamień');
    await waitFor(() => expect(acceptAppPlanChange).toHaveBeenCalledTimes(2));
  });

  it.each([
    ['pl', OUTDATED, 'Usuń propozycję', 'Propozycja usunięta.'],
    ['en', "The itinerary changed after this was sent, so it can't be applied.", 'Remove suggestion', 'Suggestion removed.'],
  ])('offers only removing an outdated proposal (%s)', async (lang, text, remove, done) => {
    await i18n.changeLanguage(lang);
    server = [first({ target: { ...itemTarget, placeId: 'p9' }, replacedPlaceIds: ['p9'] })];
    await open();
    await openSheet();
    const line = sheet().getByText(text);
    expect(flat(line).color).not.toBe(semantic.error.light);
    expect(sheet().queryByTestId('adjust-error-icon', { includeHiddenElements: true })).toBeNull();
    expect(query(/^(Zamień|Replace|Zostaw bez zmian|Keep as is)$/)).toBeNull();
    expect(flat(button(remove)).backgroundColor).not.toBe(semantic.error.light);
    await press(remove);
    expect(rejectAppPlanChange).toHaveBeenCalledWith({ action: 'reject', tripId: TRIP_ID, requestId: ID1 });
    expect(await screen.findByText(done)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId('bottom-sheet')).toBeNull());
  });

  it('keeps showing an outdated proposal as outdated while removing it', async () => {
    jest.mocked(rejectAppPlanChange).mockReturnValue(new Promise(() => {}));
    server = [first({ target: { ...itemTarget, placeId: 'p9' }, replacedPlaceIds: ['p9'] })];
    await open();
    await openSheet();
    await press('Usuń propozycję');
    expect(sheet().getByText(OUTDATED)).toBeOnTheScreen();
    expect(query('Zamień')).toBeNull();
    expect(button('Usuń propozycję').props.accessibilityState.busy).toBe(true);
  });

  it.each(['expired', 'not_found'] as const)('says the plan changed on %s and drops the last proposal', async (kind) => {
    jest.mocked(acceptAppPlanChange).mockImplementation(async () => {
      settle(ID1, 'expired');
      throw new PlanAdjustCallError(kind, 'x');
    });
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    await press('Zamień');
    expect(await screen.findByText(CHANGED)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByTestId('bottom-sheet')).toBeNull());
    expect(query(ENTRY)).toBeNull();
  });

  it('keeps the "plan changed" line when other proposals remain', async () => {
    server = [second(), first()];
    jest.mocked(acceptAppPlanChange).mockImplementation(async () => {
      settle(ID1, 'expired');
      throw new PlanAdjustCallError('expired', 'x');
    });
    await open();
    await openSheet();
    await press(OLA_ALFAMA);
    await sheet().findByText('Gulbenkian');
    await press('Zamień');
    await waitFor(() => expect(query(OLA_ALFAMA)).toBeNull());
    expect(sheet().getByText(CHANGED)).toBeOnTheScreen();
    expect(button('Zamień')).toBeOnTheScreen();
  });

  it('treats a proposal the server calls expired, still listed, as outdated', async () => {
    jest.mocked(acceptAppPlanChange).mockRejectedValue(new PlanAdjustCallError('expired', 'x'));
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    await press('Zamień');
    expect(await sheet().findByText(OUTDATED)).toBeOnTheScreen();
    expect(query('Zamień')).toBeNull();
    expect(button('Usuń propozycję')).toBeEnabled();
  });

  it('disables both actions offline and explains', async () => {
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(sheet().getAllByText(OFFLINE)).toHaveLength(1);
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('Why n1')).toBeLessThan(tree.indexOf(OFFLINE));
    expect(tree.indexOf(OFFLINE)).toBeLessThan(tree.indexOf('Zamień'));
    expect(button('Zamień')).toBeDisabled();
    expect(button('Zostaw bez zmian')).toBeDisabled();
  });

  it('explains offline once while every proposal is collapsed', async () => {
    server = [second(), first()];
    await open();
    await openSheet();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(sheet().getAllByText(OFFLINE)).toHaveLength(1);
  });

  it('spaces the preview, the decisions and the pressed row by tokens', async () => {
    server = [second(), first()];
    await open();
    await openSheet();
    await press(OLA_ALFAMA);
    await sheet().findByText('Gulbenkian');
    expect(flat(sheet().getByTestId('request-changes')).gap).toBe(tokens.spacing[4]);
    expect(flat(sheet().getByTestId('request-actions')).gap).toBe(tokens.spacing[3]);
    expect(flat(button(OLA_ALFAMA)).borderRadius).toBe(tokens.radii.sm);
  });
});

describe('Organizer without PRO', () => {
  const badges = () => sheet().queryAllByTestId('pro-badge', { includeHiddenElements: true });
  beforeEach(() => {
    mockPro = false;
  });

  it('marks "Zamień" as PRO and opens the PRO sheet inside this sheet, without accepting', async () => {
    await open();
    await openSheet();
    expect(badges()).toHaveLength(1);
    // The button's label says "PRO feature", so the badge is out of the reading order.
    expect(sheet().queryByTestId('pro-badge')).toBeNull();
    await press('Zamień, funkcja PRO');
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expectProSheetInside();
    expect(acceptAppPlanChange).not.toHaveBeenCalled();
  });

  it.each([
    ['pl', 'Usuń z planu, funkcja PRO'],
    ['en', 'Remove from plan, PRO feature'],
  ])('does the same for the removal, said in its label (%s)', async (lang, label) => {
    await i18n.changeLanguage(lang);
    server = [first({ reason: 'too_packed', replacement: [] })];
    await open();
    await openSheet();
    expect(badges()).toHaveLength(1);
    await press(label);
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expectProSheetInside();
    expect(acceptAppPlanChange).not.toHaveBeenCalled();
  });

  it('an unlocked trip without a subscription has no lock and accepts normally', async () => {
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    expect(badges()).toHaveLength(0);
    await press('Zamień');
    expect(acceptAppPlanChange).toHaveBeenCalledTimes(1);
  });

  it('a trip whose unlock is not known has no lock', async () => {
    jest.mocked(fetchAppTripUnlocked).mockRejectedValue(new TripPlanCallError('failed', 'x'));
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    expect(badges()).toHaveLength(0);
    expect(query('Zamień')).toBeTruthy();
  });

  it('another trip that was unlocked does not unlock this one', async () => {
    jest.mocked(fetchAppTripUnlocked).mockImplementation(async (tripId) => tripId !== TRIP_ID);
    await open();
    await openSheet();
    expect(jest.mocked(fetchAppTripUnlocked).mock.calls.map(([tripId]) => tripId)).toContain(TRIP_ID);
    expect(button('Zamień, funkcja PRO')).toBeOnTheScreen();
  });

  it('badges only the open proposal, not the rows or the entry', async () => {
    server = [second(), first()];
    await open();
    expect(screen.queryAllByTestId('pro-badge', { includeHiddenElements: true })).toHaveLength(1); // the day button's
    await openSheet();
    expect(badges()).toHaveLength(0);
    await press(OLA_ALFAMA);
    expect(badges()).toHaveLength(1);
  });

  it('says inside the PRO sheet that the offer cannot be opened', async () => {
    mockConfirmed = false;
    await open();
    await openSheet();
    await press('Zamień, funkcja PRO');
    await press('Zobacz subskrypcję');
    expect(await proSheet().findByText('Nie udało się otworzyć oferty. Spróbuj ponownie.')).toBeOnTheScreen();
    // Not in the snackbar, which the open sheet covers.
    expect(screen.queryByTestId('snackbar')).toBeNull();
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    mockConfirmed = true;
  });

  it("does not carry one proposal's paywall error to another", async () => {
    mockConfirmed = false;
    server = [second(), first()];
    await open();
    await openSheet();
    await press(OLA_ALFAMA);
    await press('Zamień, funkcja PRO');
    await press('Zobacz subskrypcję');
    const error = 'Nie udało się otworzyć oferty. Spróbuj ponownie.';
    expect(await proSheet().findByText(error)).toBeOnTheScreen();
    await closeProSheet();
    await press(OLA_CHIADO);
    expect(screen.queryByText(error)).toBeNull();
    mockConfirmed = true;
  });

  it('rejects without PRO', async () => {
    await open();
    await openSheet();
    await press('Zostaw bez zmian');
    expect(await screen.findByText('Zostaje bez zmian.')).toBeOnTheScreen();
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
  });

  it('removes an outdated proposal without PRO and without a badge', async () => {
    server = [first({ target: { ...itemTarget, placeId: 'p9' }, replacedPlaceIds: ['p9'] })];
    await open();
    await openSheet();
    expect(badges()).toHaveLength(0);
    await press('Usuń propozycję');
    expect(await screen.findByText('Propozycja usunięta.')).toBeOnTheScreen();
  });

  it('accepts normally after a purchase, in the same sheet', async () => {
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    await act(async () => setPro(true));
    expect(badges()).toHaveLength(0);
    await press('Zamień');
    expect(acceptAppPlanChange).toHaveBeenCalledTimes(1);
  });

  it('keeps the paywall action disabled offline', async () => {
    await open();
    await openSheet();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(button('Zamień, funkcja PRO')).toBeDisabled();
  });
});

describe('Keeping the place in the list', () => {
  const scrollTo = () => jest.mocked(ScrollView.prototype.scrollTo);
  const layout = (id: string, y: number) => fireEvent(sheet().getByTestId(`request-row-${id}`), 'layout', { nativeEvent: { layout: { x: 0, y, width: 300, height: 200 } } });

  it.each([
    [false, true],
    [true, false],
  ])('scrolls to the opened row (reduced motion: %s)', async (reduced, animated) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
    server = [second(), first()];
    await open();
    await openSheet();
    await layout(ID2, 80);
    scrollTo().mockClear();
    await press(OLA_CHIADO);
    await layout(ID2, 72);
    expect(scrollTo()).toHaveBeenLastCalledWith({ y: 72, animated });
    // Later layouts (names arriving) do not pull the list again.
    await layout(ID2, 90);
    expect(scrollTo()).toHaveBeenCalledTimes(1);
  });

  it('goes to the top and focuses the next proposal after a decision', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {}).mockClear();
    server = [second(), first()];
    await open();
    await openSheet();
    await press(OLA_ALFAMA);
    await sheet().findByText('Gulbenkian');
    scrollTo().mockClear();
    await press('Zamień');
    await waitFor(() => expect(scrollTo()).toHaveBeenCalledWith(expect.objectContaining({ y: 0 })));
    expect(focus).toHaveBeenCalledTimes(1);
    const [target, event] = focus.mock.calls[0]!;
    // The focused host node is untyped; only its label is read.
    expect(event).toBe('focus');
    expect((target as unknown as { props: { accessibilityLabel: string } }).props.accessibilityLabel).toBe(OLA_CHIADO);
  });
});

describe('New place names', () => {
  const failNew = () =>
    jest.mocked(fetchAppPlaceDetails).mockImplementation(async (ids) => {
      if (ids.includes('n1')) throw new TripPlanCallError('failed', 'x');
      return details(ids);
    });

  it('shows a skeleton while loading and holds accept', async () => {
    jest.mocked(fetchAppPlaceDetails).mockImplementation((ids) => (ids.includes('n1') ? new Promise(() => {}) : details(ids)));
    await open();
    await openSheet();
    expect(sheet().getAllByTestId('request-names-block', { includeHiddenElements: true })).toHaveLength(1);
    expect(flat(sheet().getByTestId('request-names-block', { includeHiddenElements: true })).height).toBe(tokens.components.aiCard.imageMinHeight);
    expect(button('Zamień')).toBeDisabled();
    expect(button('Zostaw bez zmian')).toBeEnabled();
  });

  it('offers a retry after a failure; accept stays disabled until the names are visible', async () => {
    failNew();
    await open();
    await openSheet();
    expect(await sheet().findByText(NAMES_ERROR)).toBeOnTheScreen();
    expect(announced()).toHaveBeenCalledWith(NAMES_ERROR);
    expect(button('Zamień')).toBeDisabled();
    expect(button('Zostaw bez zmian')).toBeEnabled();
    jest.mocked(fetchAppPlaceDetails).mockImplementation(details);
    await press('Spróbuj ponownie');
    expect(await sheet().findByText('Gulbenkian')).toBeOnTheScreen();
    expect(button('Zamień')).toBeEnabled();
  });

  it('shows the save error for a rejection that is not an Error', async () => {
    jest.mocked(acceptAppPlanChange).mockRejectedValue(undefined);
    await open();
    await openSheet();
    await sheet().findByText('Gulbenkian');
    await press('Zamień');
    expect(await sheet().findByText('Nie udało się zapisać zmiany. Spróbuj ponownie.')).toBeOnTheScreen();
  });

  it('treats a place Google skipped as a failure', async () => {
    server = [first({ replacement: [item('zz', 'morning')] })];
    await open();
    await openSheet();
    expect(await sheet().findByText(NAMES_ERROR)).toBeOnTheScreen();
    expect(button('Zamień')).toBeDisabled();
  });

  it('draws one skeleton block per new place', async () => {
    server = [first({ target: { kind: 'slot', date: DATE, slot: 'morning' }, replacement: [item('n1', 'morning'), item('n2', 'morning')], replacedPlaceIds: ['p1', 'p2'] })];
    jest.mocked(fetchAppPlaceDetails).mockImplementation((ids) => (ids.includes('n1') ? new Promise(() => {}) : details(ids)));
    await open();
    await openSheet();
    expect(sheet().getAllByTestId('request-names-block', { includeHiddenElements: true })).toHaveLength(2);
  });

  it('lets reject without the names', async () => {
    failNew();
    await open();
    await openSheet();
    await press('Zostaw bez zmian');
    expect(await screen.findByText('Zostaje bez zmian.')).toBeOnTheScreen();
  });
});

describe('Freshness', () => {
  it('reads once on mount', async () => {
    await open();
    expect(list()).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])('reads again when the app comes to the foreground (owner: %s)', async (owner) => {
    await open({ owner });
    await act(async () => appListeners.forEach((l) => l('background')));
    expect(list()).toHaveBeenCalledTimes(1);
    await act(async () => appListeners.forEach((l) => l('active')));
    expect(list()).toHaveBeenCalledTimes(2);
  });

  it('reads again when the Plan tab gets focus back', async () => {
    await open();
    await act(async () => router.push('/profile'));
    expect(list()).toHaveBeenCalledTimes(1);
    server = [second(), first()];
    await act(async () => router.back());
    expect(list()).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('button', { name: 'Propozycje znajomych (2)' })).toBeOnTheScreen();
  });
});
