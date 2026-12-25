import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';

import { acceptAppPlanChange, fetchAppPlanChangeRequests, proposeAppPlanChange, sendAppPlanChange } from '@/data/app-plan-adjust';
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
import * as proposalParts from '../proposalParts';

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
// null: RevenueCat has not answered yet (neither a lock nor an offer is shown then).
let mockPro: boolean | null = true;
let mockConfirmed = true;
jest.mock('@/providers/Purchases', () => ({
  ...jest.requireActual('@/providers/Purchases'),
  useIsPro: () => mockPro === true,
  useProStatus: () => mockPro,
  useIsProIdentityConfirmed: () => mockConfirmed,
}));

const TRIP_ID = '00000000-0000-4000-8000-0000000000a1';
const REQUEST_ID = '00000000-0000-4000-8000-0000000000b1';
const DATE = '2030-05-01';
const item = (placeId: string, slot: 'morning' | 'afternoon' | 'evening') => ({ placeId, slot, reason: `Why ${placeId}`, forPeople: ['owner'] });
const plan: TripPlan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T10:00:00+01:00',
  days: [
    {
      date: DATE,
      cityIata: 'LIS',
      items: [item('p1', 'morning'), item('p2', 'morning'), item('p3', 'afternoon')],
      layovers: [{ direction: 'outbound', airportIata: 'MAD', start: '2030-05-01T06:00:00+02:00', end: '2030-05-01T14:00:00+02:00', items: [item('lay', 'morning')] }],
    },
    { date: '2030-05-02', cityIata: 'LIS', items: [] },
  ],
};
const onePlace: TripPlan = { ...plan, days: [{ date: DATE, cityIata: 'LIS', items: [item('p1', 'morning')] }] };
const named = (placeId: string, name: string): PlaceDetails => ({ placeId, name, address: null, googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location: null });
const places = { p1: named('p1', 'Alfama'), p2: named('p2', 'Belem'), p3: named('p3', 'Chiado'), lay: named('lay', 'Prado') };
const NEW = named('n1', 'Gulbenkian');

const request = (target: PlanChangeTarget, over: Partial<PlanChangeRequest> = {}): PlanChangeRequest => ({
  id: REQUEST_ID,
  tripId: TRIP_ID,
  requestedBy: LOCAL_PROFILE_ID,
  target,
  reason: 'not_for_me',
  replacement: [item('n1', 'morning')],
  replacedPlaceIds: ['p1'],
  status: 'draft',
  createdAt: '2026-12-01T10:00:00+01:00',
  ...over,
});
const itemTarget: PlanChangeTarget = { kind: 'item', date: DATE, slot: 'morning', placeId: 'p1' };
const answer = (r: PlanChangeRequest = request(itemTarget), p: PlaceDetails[] = [NEW]) => ({ request: r, places: p, remainingToday: 2 });

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

const FRIEND = '00000000-0000-4000-8000-0000000000ff';
// `as never` on `useCurrentTrip`: only the fields the screen reads, not a full query result.
async function open({ owner = true, p = plan }: { owner?: boolean; p?: TripPlan } = {}) {
  jest.mocked(fetchAppTripPlan).mockResolvedValue(p);
  jest.mocked(useCurrentTrip).mockReturnValue({
    isPending: false,
    isError: false,
    data: { overview: { trip: { id: TRIP_ID, ownerId: owner ? LOCAL_PROFILE_ID : FRIEND, destination: 'LIS', travellerCount: 1 }, members: [] } },
  } as never);
  setAppProfileRepository(await repositoryWithProfile());
  await renderRouter({ _layout: Layout, plan: PlanScreen, profile: () => <View />, 'pro-welcome': () => <View /> }, { initialUrl: '/plan' });
  await screen.findByText('Why p1');
  // Whether the trip is locked is known once the unlock read has answered.
  await act(async () => {});
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));
const pick = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const sheet = () => within(screen.getByTestId('bottom-sheet'));
// Two sheets while the PRO one is open: it renders inside the adjust sheet, so it comes second in the tree.
const proSheetNode = () => screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true })[1]!;
const expectProSheetInside = () => {
  const sheets = screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true });
  expect(sheets).toHaveLength(2);
  expect(within(sheets[0]!).getByRole('header', { name: 'Odblokuj PRO', includeHiddenElements: true })).toBeTruthy();
};
const toPreview = async (entry = 'Dostosuj: Alfama', reason = 'Nie dla nas') => {
  await press(entry);
  await pick(reason);
  await press('Pokaż propozycję');
};

beforeEach(async () => {
  mockPro = true;
  mockConfirmed = true;
  setNetwork({ isConnected: true, isInternetReachable: true });
  await i18n.changeLanguage('pl');
  jest.mocked(RevenueCatUI.presentPaywall).mockReset().mockResolvedValue(PAYWALL_RESULT.CANCELLED);
  jest.mocked(fetchAppTripUnlocked).mockReset().mockResolvedValue(false);
  jest.mocked(unlockAppTrip).mockReset().mockResolvedValue('no_purchase');
  jest.mocked(fetchAppTripPlan).mockReset();
  jest.mocked(fetchAppPlaceDetails).mockReset().mockResolvedValue(places);
  jest.mocked(fetchAppPlanChangeRequests).mockReset().mockResolvedValue([]);
  jest.mocked(proposeAppPlanChange).mockReset().mockResolvedValue(answer());
  jest.mocked(sendAppPlanChange).mockReset().mockResolvedValue({ request: request(itemTarget, { status: 'pending' }) });
  jest.mocked(acceptAppPlanChange)
    .mockReset()
    .mockResolvedValue({ request: request(itemTarget, { status: 'accepted' }), plan });
});

describe('Adjust entries', () => {
  it.each([true, false])('are on every AI card, part of the day and day (owner: %s), not on layovers', async (owner) => {
    await open({ owner });
    for (const name of ['Dostosuj: Alfama', 'Dostosuj: Belem', 'Dostosuj: Chiado', 'Dostosuj: rano', 'Dostosuj: popołudnie', 'Dostosuj dzień 1']) {
      expect(button(name)).toBeOnTheScreen();
    }
    expect(screen.getByText('Prado')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Dostosuj: Prado' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Dostosuj/ })).toHaveLength(6);
  });

  it('reads the card entry after the title and before the next card', async () => {
    await open();
    const tree = JSON.stringify(screen.toJSON());
    const at = (s: string) => tree.indexOf(s);
    expect(at('Dostosuj dzień 1')).toBeLessThan(at('Alfama'));
    expect(at('Alfama')).toBeLessThan(at('Dostosuj: Alfama'));
    expect(at('Dostosuj: Alfama')).toBeLessThan(at('Belem'));
  });

  it('are absent on a day without items', async () => {
    await open();
    await fireEvent.press(screen.getByRole('tab', { name: /2 maja/ }));
    expect(screen.queryByRole('button', { name: /^Dostosuj/ })).toBeNull();
  });

  it('are absent offline', async () => {
    await open();
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(screen.queryByRole('button', { name: /^Dostosuj/ })).toBeNull();
  });

  it('are absent on numbered cards without names', async () => {
    jest.mocked(fetchAppPlaceDetails).mockRejectedValue(new TripPlanCallError('offline', 'x'));
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    await open();
    expect(screen.queryByRole('button', { name: /^Dostosuj/ })).toBeNull();
  });

  it('opens the PRO sheet for an organizer without PRO, marked as PRO', async () => {
    mockPro = false;
    await open();
    await press('Dostosuj: Alfama, funkcja PRO');
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    // The only sheet is the PRO one at the screen root: the adjust sheet did not open.
    expect(screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
    expect(screen.getAllByTestId('pro-badge', { includeHiddenElements: true }).length).toBeGreaterThan(0);
  });

  it('an unlocked trip without a subscription has no lock and no badge', async () => {
    mockPro = false;
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    await open();
    expect(screen.queryByTestId('pro-badge', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByRole('button', { name: /funkcja PRO/ })).toBeNull();
    await toPreview();
    expect(await screen.findByText('Gulbenkian')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Odblokuj PRO' })).toBeNull();
  });

  it('a trip whose unlock is not known has no lock, and the action goes on', async () => {
    mockPro = false;
    jest.mocked(fetchAppTripUnlocked).mockRejectedValue(new TripPlanCallError('offline', 'x'));
    await open();
    expect(screen.queryByTestId('pro-badge', { includeHiddenElements: true })).toBeNull();
    await toPreview();
    expect(await screen.findByText('Gulbenkian')).toBeOnTheScreen();
  });

  it('while RevenueCat has not answered there is no lock', async () => {
    mockPro = null;
    await open();
    expect(screen.queryByRole('button', { name: /funkcja PRO/ })).toBeNull();
  });

  it('another trip that was unlocked does not unlock this one', async () => {
    mockPro = false;
    jest.mocked(fetchAppTripUnlocked).mockImplementation(async (tripId) => tripId !== TRIP_ID);
    await open();
    expect(jest.mocked(fetchAppTripUnlocked).mock.calls.map(([tripId]) => tripId)).toContain(TRIP_ID);
    expect(screen.getAllByRole('button', { name: /^Dostosuj.*, funkcja PRO$/ })).toHaveLength(6);
  });

  it('works for a friend without PRO', async () => {
    mockPro = false;
    await open({ owner: false });
    expect(screen.queryByTestId('pro-badge', { includeHiddenElements: true })).toBeNull();
    await press('Dostosuj: Alfama');
    expect(screen.getByTestId('bottom-sheet')).toBeTruthy();
  });

  it('has English labels', async () => {
    await i18n.changeLanguage('en');
    await open();
    for (const name of ['Adjust: Alfama', 'Adjust: morning', 'Adjust day 1']) expect(button(name)).toBeOnTheScreen();
  });
});

describe('Adjust sheet', () => {
  it.each([
    ['Dostosuj: Alfama', 'Alfama', itemTarget],
    ['Dostosuj: rano', 'Dzień 1, rano', { kind: 'slot', date: DATE, slot: 'morning' }],
    ['Dostosuj dzień 1', 'Dzień 1', { kind: 'day', date: DATE }],
  ])('%s shows what changes and sends that target with one reason', async (entry, subtitle, target) => {
    await open();
    await press(entry);
    expect(sheet().getByRole('header', { name: 'Dostosuj' })).toBeOnTheScreen();
    expect(sheet().getByText(subtitle)).toBeOnTheScreen();
    expect(sheet().getByText('Co jest nie tak?')).toBeOnTheScreen();
    expect(button('Pokaż propozycję')).toBeDisabled();
    await pick('Za drogo');
    await pick('Za daleko');
    expect(sheet().getAllByRole('radio', { checked: true })).toHaveLength(1);
    await press('Pokaż propozycję');
    expect(proposeAppPlanChange).toHaveBeenCalledWith({ action: 'propose', tripId: TRIP_ID, target, reason: 'too_far', locale: 'pl' });
  });

  it('offers all five reasons', async () => {
    await open();
    await press('Dostosuj: Alfama');
    expect(sheet().getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['Nie dla nas', 'Byliśmy tam', 'Za drogo', 'Za daleko', 'Za dużo naraz']);
  });

  it('shows loading and ignores a second tap', async () => {
    jest.mocked(proposeAppPlanChange).mockReturnValue(new Promise(() => {}));
    await open();
    await toPreview();
    const ai = await screen.findByRole('button', { name: 'Myślę…' });
    expect(ai).toBeDisabled();
    await fireEvent.press(ai);
    expect(proposeAppPlanChange).toHaveBeenCalledTimes(1);
  });

  it('previews a replacement with the present names and the new card', async () => {
    await open();
    await toPreview();
    await screen.findByText('Gulbenkian');
    const s = sheet();
    expect(s.getByText('Zamiast')).toBeOnTheScreen();
    expect(s.getByText('Nowa propozycja')).toBeOnTheScreen();
    expect(within(s.getByTestId('adjust-removed')).getByText('Alfama')).toBeOnTheScreen();
    expect(s.getByText('Why n1')).toBeOnTheScreen();
    expect(s.getByText('Wybrane dla', { includeHiddenElements: true })).toBeTruthy();
    expect(button('Otwórz w Mapach Google, Gulbenkian')).toBeOnTheScreen();
  });

  it('previews a removal without a card and removes', async () => {
    const r = request(itemTarget, { reason: 'too_packed', replacement: [] });
    jest.mocked(proposeAppPlanChange).mockResolvedValue(answer(r, []));
    await open();
    await toPreview('Dostosuj: Alfama', 'Za dużo naraz');
    await screen.findByText('Zniknie z planu');
    expect(sheet().queryByText('Zostają')).toBeNull();
    expect(sheet().queryByText('Nowa propozycja')).toBeNull();
    await press('Usuń z planu');
    expect(acceptAppPlanChange).toHaveBeenCalledWith({ action: 'accept', tripId: TRIP_ID, requestId: REQUEST_ID });
    expect(await screen.findByText('Plan zmieniony.')).toBeOnTheScreen();
  });

  it('previews thinning with what goes and what stays', async () => {
    const r = request({ kind: 'slot', date: DATE, slot: 'morning' }, { reason: 'too_packed', replacement: [item('p2', 'morning')], replacedPlaceIds: ['p1', 'p2'] });
    jest.mocked(proposeAppPlanChange).mockResolvedValue(answer(r, []));
    await open();
    await toPreview('Dostosuj: rano', 'Za dużo naraz');
    await screen.findByText('Zniknie z planu');
    const s = sheet();
    expect(within(s.getByTestId('adjust-removed')).getByText('Alfama')).toBeOnTheScreen();
    expect(within(s.getByTestId('adjust-staying')).getByText('Belem')).toBeOnTheScreen();
    expect(s.queryByText('Why p2')).toBeNull();
    expect(button('Usuń z planu')).toBeOnTheScreen();
  });

  it('lets a friend send, closes and confirms, without a double send', async () => {
    let finish = () => {};
    jest.mocked(sendAppPlanChange).mockReturnValue(new Promise((resolve) => (finish = () => resolve({ request: request(itemTarget, { status: 'pending' }) }))));
    await open({ owner: false });
    await toPreview();
    await screen.findByText('Gulbenkian');
    const send = button('Wyślij do organizatora');
    await fireEvent.press(send);
    await fireEvent.press(send);
    await waitFor(() => expect(button('Inny powód')).toBeDisabled());
    expect(sendAppPlanChange).toHaveBeenCalledTimes(1);
    expect(sendAppPlanChange).toHaveBeenCalledWith({ action: 'send', tripId: TRIP_ID, requestId: REQUEST_ID });
    expect(sheet().queryByRole('button', { name: 'Zamknij' })).toBeNull();
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([request(itemTarget, { status: 'pending' })]);
    await act(async () => finish());
    expect(await screen.findByText('Wysłano. Organizator zdecyduje o zmianie.')).toBeOnTheScreen();
    expect(screen.queryByTestId('adjust-preview')).toBeNull();
    expect(await screen.findByText('Czeka na organizatora')).toBeOnTheScreen();
  });

  it('lets the organizer replace', async () => {
    await open();
    await toPreview();
    await screen.findByText('Gulbenkian');
    expect(screen.queryByRole('button', { name: 'Wyślij do organizatora' })).toBeNull();
    const replace = button('Zamień');
    await fireEvent.press(replace);
    await fireEvent.press(replace);
    expect(acceptAppPlanChange).toHaveBeenCalledTimes(1);
    expect(acceptAppPlanChange).toHaveBeenCalledWith({ action: 'accept', tripId: TRIP_ID, requestId: REQUEST_ID });
    expect(await screen.findByText('Plan zmieniony.')).toBeOnTheScreen();
    expect(screen.queryByTestId('adjust-preview')).toBeNull();
  });

  it('discards the draft on another reason and on closing', async () => {
    await open();
    await toPreview();
    await screen.findByText('Gulbenkian');
    await press('Inny powód');
    expect(await screen.findByText('Co jest nie tak?')).toBeOnTheScreen();
    expect(screen.queryByText('Gulbenkian')).toBeNull();
    await press('Pokaż propozycję');
    await screen.findByText('Gulbenkian');
    await fireEvent.press(sheet().getAllByRole('button', { name: 'Zamknij' })[0]!);
    await press('Dostosuj: Alfama');
    expect(screen.queryByText('Gulbenkian')).toBeNull();
    expect(screen.getByText('Co jest nie tak?')).toBeOnTheScreen();
  });

  it('hides "too much at once" for the only place in the plan', async () => {
    await open({ p: onePlace });
    await press('Dostosuj: Alfama');
    expect(sheet().getAllByRole('radio')).toHaveLength(4);
    expect(screen.queryByRole('radio', { name: 'Za dużo naraz' })).toBeNull();
  });

  it('refuses to apply a proposal when the plan changed meanwhile', async () => {
    jest.mocked(proposeAppPlanChange).mockResolvedValue(answer(request(itemTarget, { replacedPlaceIds: ['p9'], target: { ...itemTarget, placeId: 'p9' } })));
    await open();
    await toPreview();
    expect(await screen.findByText('Plan w międzyczasie się zmienił. Otwórz Dostosuj jeszcze raz.')).toBeOnTheScreen();
    expect(button('Zamień')).toBeDisabled();
  });

  it('disables the actions offline and explains why', async () => {
    await open();
    await toPreview();
    await screen.findByText('Gulbenkian');
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(sheet().getByText('Potrzebujesz internetu, aby dostosować plan.')).toBeOnTheScreen();
    expect(button('Zamień')).toBeDisabled();
    await press('Inny powód');
    expect(await screen.findByRole('button', { name: 'Pokaż propozycję' })).toBeDisabled();
  });
});

const ERRORS: [PlanAdjustErrorKind, string, string][] = [
  ['offline', 'Potrzebujesz internetu, aby dostosować plan.', 'You need internet to adjust the itinerary.'],
  ['limit_reached', 'Wykorzystano 3 propozycje na dziś. Spróbuj jutro.', "You've used today's 3 suggestions. Try again tomorrow."],
  ['no_places', 'Nie znaleźliśmy innego miejsca w okolicy.', "We couldn't find another place nearby."],
  ['expired', 'Plan w międzyczasie się zmienił. Otwórz Dostosuj jeszcze raz.', 'The itinerary has changed. Open Adjust again.'],
  ['not_found', 'Plan w międzyczasie się zmienił. Otwórz Dostosuj jeszcze raz.', 'The itinerary has changed. Open Adjust again.'],
  ['already_pending', 'Na decyzję czeka już inna propozycja tej zmiany.', 'Another suggestion for this is already waiting.'],
  ['forbidden', 'Nie masz dostępu do tej wycieczki.', "You don't have access to this trip."],
  ['unauthorized', 'Zaloguj się ponownie, aby dostosować plan.', 'Sign in again to adjust the itinerary.'],
  ['failed', 'Nie udało się przygotować propozycji.', "Couldn't prepare a suggestion."],
];

describe('Adjust errors', () => {
  it.each(ERRORS)('propose %s: own text in pl and en, no separate retry button', async (kind, pl, en) => {
    jest.mocked(proposeAppPlanChange).mockRejectedValue(new PlanAdjustCallError(kind, 'x'));
    await open();
    await toPreview();
    expect(await screen.findByText(pl)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(screen.getByText(en)).toBeOnTheScreen();
  });

  const SAVE_ERRORS = [
    ['failed', 'Nie udało się zapisać zmiany. Spróbuj ponownie.', "Couldn't save the change. Try again.", false],
    ['expired', 'Plan w międzyczasie się zmienił. Otwórz Dostosuj jeszcze raz.', 'The itinerary has changed. Open Adjust again.', true],
    ['not_found', 'Plan w międzyczasie się zmienił. Otwórz Dostosuj jeszcze raz.', 'The itinerary has changed. Open Adjust again.', true],
    ['already_pending', 'Na decyzję czeka już inna propozycja tej zmiany.', 'Another suggestion for this is already waiting.', true],
  ] as const;

  it.each(SAVE_ERRORS)('send %s', async (kind, pl, en, blocked) => {
    jest.mocked(sendAppPlanChange).mockRejectedValue(new PlanAdjustCallError(kind, 'x'));
    await open({ owner: false });
    await toPreview();
    await screen.findByText('Gulbenkian');
    await press('Wyślij do organizatora');
    expect(await screen.findByText(pl)).toBeOnTheScreen();
    expect(button('Wyślij do organizatora').props.accessibilityState.disabled).toBe(blocked);
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(screen.getByText(en)).toBeOnTheScreen();
  });

  it('offers the paywall when accept answers pro_required', async () => {
    jest.mocked(acceptAppPlanChange).mockRejectedValue(new PlanAdjustCallError('pro_required', 'x'));
    await open();
    await toPreview();
    await screen.findByText('Gulbenkian');
    await press('Zamień');
    expect(await screen.findByText('Dostosowanie planu wymaga PRO.')).toBeOnTheScreen();
    await press('Zobacz PRO');
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expectProSheetInside();
  });

  it('after buying PRO for the trip from inside the sheet, the same action can be retried without reopening it', async () => {
    mockPro = null;
    jest.mocked(acceptAppPlanChange).mockRejectedValueOnce(new PlanAdjustCallError('pro_required', 'x'));
    jest.mocked(unlockAppTrip).mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    await open();
    await toPreview();
    await screen.findByText('Gulbenkian');
    await press('Zamień');
    expect(await screen.findByText('Dostosowanie planu wymaga PRO.')).toBeOnTheScreen();
    await fireEvent.press(await screen.findByRole('button', { name: 'Zobacz PRO' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Odblokuj za 20,00 zł' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Gotowe' }));
    await waitFor(() => expect(screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true })).toHaveLength(1));
    // The adjust sheet is still open, on the same proposal.
    await press('Zamień');
    expect(await screen.findByText('Plan zmieniony.')).toBeOnTheScreen();
    expect(acceptAppPlanChange).toHaveBeenCalledTimes(2);
  });

  it('resends from the retry button after a failed accept', async () => {
    jest.mocked(acceptAppPlanChange).mockRejectedValueOnce(new PlanAdjustCallError('failed', 'x'));
    await open();
    await toPreview();
    await screen.findByText('Gulbenkian');
    await press('Zamień');
    expect(await screen.findByText('Nie udało się zapisać zmiany. Spróbuj ponownie.')).toBeOnTheScreen();
    await press('Zamień');
    expect(await screen.findByText('Plan zmieniony.')).toBeOnTheScreen();
  });

  it('tells a friend that the organizer needs PRO, without a purchase button', async () => {
    jest.mocked(proposeAppPlanChange).mockRejectedValue(new PlanAdjustCallError('pro_required', 'x'));
    await open({ owner: false });
    await toPreview();
    expect(await screen.findByText('Organizator potrzebuje PRO, aby zmieniać plan.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Zobacz PRO' })).toBeNull();
  });

  it('offers the organizer the paywall on pro_required', async () => {
    jest.mocked(proposeAppPlanChange).mockRejectedValue(new PlanAdjustCallError('pro_required', 'x'));
    await open();
    await toPreview();
    expect(await screen.findByText('Dostosowanie planu wymaga PRO.')).toBeOnTheScreen();
    await press('Zobacz PRO');
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expectProSheetInside();
  });
});

describe('Friend request status', () => {
  const WAITING = 'Czeka na organizatora';
  const KEPT = 'Organizator zostawił to bez zmian';

  it('replaces the action of the exact target while pending', async () => {
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([request({ kind: 'slot', date: DATE, slot: 'morning' }, { status: 'pending' })]);
    await open({ owner: false });
    expect(await screen.findByText(WAITING)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Dostosuj: rano' })).toBeNull();
    expect(button('Dostosuj: Alfama')).toBeOnTheScreen();
    expect(button('Dostosuj dzień 1')).toBeOnTheScreen();
  });

  it('keeps the action after a rejection', async () => {
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([request(itemTarget, { status: 'rejected' })]);
    await open({ owner: false });
    expect(await screen.findByText(KEPT)).toBeOnTheScreen();
    expect(button('Dostosuj: Alfama')).toBeOnTheScreen();
  });

  it.each(['accepted', 'expired'] as const)('the latest request wins: %s after a rejection shows nothing', async (status) => {
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([
      request(itemTarget, { status: 'rejected', createdAt: '2026-12-01T10:00:00+01:00' }),
      request(itemTarget, { id: TRIP_ID, status, createdAt: '2026-12-02T10:00:00+01:00' }),
    ]);
    await open({ owner: false });
    await act(async () => {});
    expect(screen.queryByText(KEPT)).toBeNull();
    expect(screen.queryByText(WAITING)).toBeNull();
    expect(button('Dostosuj: Alfama')).toBeOnTheScreen();
  });

  it.each(['accepted', 'expired'] as const)('the latest request wins in the server order, newest first: %s', async (status) => {
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([
      request(itemTarget, { id: TRIP_ID, status, createdAt: '2026-12-02T10:00:00+01:00' }),
      request(itemTarget, { status: 'rejected', createdAt: '2026-12-01T10:00:00+01:00' }),
    ]);
    await open({ owner: false });
    await act(async () => {});
    expect(screen.queryByText(KEPT)).toBeNull();
    expect(button('Dostosuj: Alfama')).toBeOnTheScreen();
  });

  it('shows the status on the day and on a part of the day', async () => {
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([
      request({ kind: 'day', date: DATE }, { status: 'pending', replacedPlaceIds: ['p1'] }),
      request({ kind: 'slot', date: DATE, slot: 'afternoon' }, { status: 'rejected', replacement: [item('n1', 'afternoon')] }),
    ]);
    await open({ owner: false });
    expect(await screen.findByText(WAITING)).toBeOnTheScreen();
    expect(screen.getByText(KEPT)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Dostosuj dzień 1' })).toBeNull();
    expect(button('Dostosuj: popołudnie')).toBeOnTheScreen();
  });

  it('keeps the rejection visible over a newer unsent draft', async () => {
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([
      request(itemTarget, { status: 'rejected' }),
      request(itemTarget, { id: TRIP_ID, createdAt: '2026-12-02T10:00:00+01:00' }),
    ]);
    await open({ owner: false });
    expect(await screen.findByText(KEPT)).toBeOnTheScreen();
  });

  it('keeps the plan working when the list cannot be read', async () => {
    jest.mocked(fetchAppPlanChangeRequests).mockRejectedValue(new PlanAdjustCallError('failed', 'no table'));
    await open({ owner: false });
    await act(async () => {});
    expect(screen.queryByText(WAITING)).toBeNull();
    expect(button('Dostosuj: Alfama')).toBeOnTheScreen();
  });

  it('is not shown to the organizer', async () => {
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([request(itemTarget, { status: 'pending' })]);
    await open();
    await act(async () => {});
    expect(screen.queryByText(WAITING)).toBeNull();
  });
});

describe('Adjust review fixes', () => {
  const announce = () => jest.mocked(AccessibilityInfo.announceForAccessibility);
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {}).mockClear();
  });
  afterEach(() => jest.restoreAllMocks());

  const PREPARING = 'Przygotowuję propozycję. To może potrwać do minuty.';

  it.each([
    ['pending', { kind: 'day', date: DATE }, 'day-actions', 'Czeka na organizatora', 0],
    ['rejected', { kind: 'day', date: DATE }, 'day-actions', 'Organizator zostawił to bez zmian', 1],
    ['pending', { kind: 'slot', date: DATE, slot: 'morning' }, 'slot-heading-row', 'Czeka na organizatora', 0],
    ['rejected', { kind: 'slot', date: DATE, slot: 'morning' }, 'slot-heading-row', 'Organizator zostawił to bez zmian', 1],
  ] as const)('puts a %s status of %o under the heading, not in its row', async (status, target, row, text, icons) => {
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([request(target, { status, replacedPlaceIds: ['p1'] })]);
    await open({ owner: false });
    const line = await screen.findByText(text);
    const first = screen.getAllByTestId(row)[0]!;
    expect(within(first).queryByText(text)).toBeNull();
    expect(within(first).queryAllByRole('button', { name: /^Dostosuj/ })).toHaveLength(icons);
    expect(StyleSheet.flatten(line.props.style)).toEqual(expect.objectContaining({ fontSize: tokens.typography.scale.caption.fontSize }));
  });

  it('shows the PRO badge only at the day button', async () => {
    mockPro = false;
    await open();
    expect(screen.getAllByTestId('pro-badge', { includeHiddenElements: true })).toHaveLength(1);
    expect(within(screen.getByTestId('day-actions')).getByTestId('pro-badge', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Dostosuj.*, funkcja PRO$/ })).toHaveLength(6);
    await press('Dostosuj: rano, funkcja PRO');
    expect(RevenueCatUI.presentPaywall).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Odblokuj PRO' })).toBeOnTheScreen();
  });

  const expectError = (text: string) => {
    const node = screen.getByText(text);
    expect(node.props.accessibilityLiveRegion).toBe('polite');
    expect(StyleSheet.flatten(node.props.style).color).toBe(semantic.error.light);
    expect(sheet().getByTestId('adjust-error-icon', { includeHiddenElements: true })).toBeTruthy();
    expect(announce().mock.calls.filter(([said]) => said === text)).toHaveLength(1);
  };

  it('shows and announces a propose error', async () => {
    jest.mocked(proposeAppPlanChange).mockRejectedValue(new PlanAdjustCallError('no_places', 'x'));
    await open();
    await toPreview();
    await screen.findByText('Nie znaleźliśmy innego miejsca w okolicy.');
    expectError('Nie znaleźliśmy innego miejsca w okolicy.');
  });

  it('shows and announces a save error', async () => {
    jest.mocked(acceptAppPlanChange).mockRejectedValue(new PlanAdjustCallError('failed', 'x'));
    await open();
    await toPreview();
    await screen.findByText('Gulbenkian');
    await press('Zamień');
    await screen.findByText('Nie udało się zapisać zmiany. Spróbuj ponownie.');
    expectError('Nie udało się zapisać zmiany. Spróbuj ponownie.');
  });

  it('shows and announces that the plan changed', async () => {
    jest.mocked(proposeAppPlanChange).mockResolvedValue(answer(request({ ...itemTarget, placeId: 'p9' }, { replacedPlaceIds: ['p9'] })));
    await open();
    await toPreview();
    await screen.findByText('Gulbenkian');
    expectError('Plan w międzyczasie się zmienił. Otwórz Dostosuj jeszcze raz.');
    expect(screen.queryByText('Plan jeszcze się nie zmienił.')).toBeNull();
  });

  it.each([
    ['Nowa propozycja', 'not_for_me', [item('n1', 'morning')]],
    ['Zniknie z planu', 'too_packed', []],
  ] as const)('announces the appearing preview: %s', async (heading, reason, replacement) => {
    jest.mocked(proposeAppPlanChange).mockResolvedValue(answer(request(itemTarget, { reason, replacement: [...replacement] }), [NEW]));
    await open();
    await toPreview();
    expect((await screen.findByText(heading)).props.accessibilityLiveRegion).toBe('polite');
    expect(announce()).toHaveBeenCalledWith(heading);
  });

  it('says it may take a minute while loading', async () => {
    jest.mocked(proposeAppPlanChange).mockReturnValue(new Promise(() => {}));
    await open();
    await press('Dostosuj: Alfama');
    expect(screen.queryByText(PREPARING)).toBeNull();
    await pick('Za drogo');
    await press('Pokaż propozycję');
    expect((await screen.findByText(PREPARING)).props.accessibilityLiveRegion).toBe('polite');
    expect(announce()).toHaveBeenCalledWith(PREPARING);
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(screen.getByText('Preparing a suggestion. This can take up to a minute.')).toBeOnTheScreen();
  });

  it('leaves speaking to the live region on Android', async () => {
    jest.mocked(proposeAppPlanChange).mockRejectedValue(new PlanAdjustCallError('no_places', 'x'));
    await open();
    jest.replaceProperty(Platform, 'OS', 'android');
    await toPreview();
    await screen.findByText('Nie znaleźliśmy innego miejsca w okolicy.');
    expect(announce()).not.toHaveBeenCalledWith('Nie znaleźliśmy innego miejsca w okolicy.');
  });

  it('removes with a destructive button for the organizer, a primary one for a friend', async () => {
    jest.mocked(proposeAppPlanChange).mockResolvedValue(answer(request(itemTarget, { reason: 'too_packed', replacement: [] }), []));
    jest.mocked(acceptAppPlanChange).mockReturnValue(new Promise(() => {}));
    await open();
    await toPreview('Dostosuj: Alfama', 'Za dużo naraz');
    await screen.findByText('Zniknie z planu');
    const remove = button('Usuń z planu');
    expect(StyleSheet.flatten(remove.props.style).backgroundColor).toBe(semantic.error.light);
    await fireEvent.press(remove);
    await waitFor(() => expect(button('Usuń z planu').props.accessibilityState.busy).toBe(true));
  });

  it('disables the destructive button offline', async () => {
    jest.mocked(proposeAppPlanChange).mockResolvedValue(answer(request(itemTarget, { reason: 'too_packed', replacement: [] }), []));
    await open();
    await toPreview('Dostosuj: Alfama', 'Za dużo naraz');
    await screen.findByText('Zniknie z planu');
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    expect(button('Usuń z planu')).toBeDisabled();
  });

  it('keeps "show a suggestion" disabled after the daily limit', async () => {
    jest.mocked(proposeAppPlanChange).mockRejectedValue(new PlanAdjustCallError('limit_reached', 'x'));
    await open();
    await toPreview();
    await screen.findByText('Wykorzystano 3 propozycje na dziś. Spróbuj jutro.');
    expect(button('Pokaż propozycję')).toBeDisabled();
    await pick('Za drogo');
    expect(button('Pokaż propozycję')).toBeDisabled();
    expect(screen.getByText('Wykorzystano 3 propozycje na dziś. Spróbuj jutro.')).toBeOnTheScreen();
  });

  it('treats an unknown motion setting as reduced', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    const motion = jest.spyOn(proposalParts, 'useSheetMotion');
    await open();
    await press('Dostosuj: Alfama');
    expect(motion).toHaveBeenLastCalledWith(false, true);
  });

  it.each([
    [false, 'Plan zmieni się dopiero, gdy organizator to zaakceptuje.', 'The itinerary changes only after the organizer accepts.'],
    [true, 'Plan jeszcze się nie zmienił.', "The itinerary hasn't changed yet."],
  ] as const)('says nothing has changed yet (owner: %s)', async (owner, pl, en) => {
    await open({ owner });
    await toPreview();
    expect(await screen.findByText(pl)).toBeOnTheScreen();
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(screen.getByText(en)).toBeOnTheScreen();
  });
});

describe('Paywall error in the PRO sheet', () => {
  it('shows inside the PRO sheet, which sits in the adjust sheet, and is gone after closing and reopening it', async () => {
    mockConfirmed = false;
    jest.mocked(proposeAppPlanChange).mockRejectedValue(new PlanAdjustCallError('pro_required', 'x'));
    await open();
    await toPreview();
    const error = 'Nie udało się otworzyć oferty. Spróbuj ponownie.';
    await fireEvent.press(await screen.findByRole('button', { name: 'Zobacz PRO' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Zobacz subskrypcję' }));
    const proSheet = () => within(proSheetNode());
    expect(proSheet().getByText(error)).toBeOnTheScreen();
    await fireEvent.press(proSheet().getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true })).toHaveLength(1));
    await fireEvent.press(await screen.findByRole('button', { name: 'Zobacz PRO' }));
    await screen.findByRole('button', { name: 'Zobacz subskrypcję' });
    expect(screen.queryByText(error)).toBeNull();
  });
});

describe('Adjust day button', () => {
  const today = () => new Intl.DateTimeFormat('en-CA').format(new Date());
  const todayPlan = (): TripPlan => ({ ...plan, days: [{ ...plan.days[0]!, date: today() }] });

  it('is a row under the heading, not an icon in it', async () => {
    await open();
    const actions = within(screen.getByTestId('day-actions'));
    expect(actions.getByText('Dostosuj dzień')).toBeOnTheScreen();
    expect(actions.getByRole('button', { name: 'Dostosuj dzień 1' })).toBeOnTheScreen();
    expect(actions.queryByRole('button', { name: /Przebuduj/ })).toBeNull();
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('propozycje AI')).toBeLessThan(tree.indexOf('Dostosuj dzień'));
    await act(async () => void (await i18n.changeLanguage('en')));
    expect(await screen.findByText('Adjust day')).toBeOnTheScreen();
    expect(button('Adjust day 1')).toBeOnTheScreen();
  });

  it("shares one group with the replan button on today's day, one under the other", async () => {
    await open({ p: todayPlan() });
    const group = within(screen.getByTestId('day-action-group'));
    expect(group.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual(['Dostosuj dzień 1', 'Przebuduj resztę dnia']);
    expect(StyleSheet.flatten(screen.getByTestId('day-action-group').props.style).flexDirection).toBeUndefined();
  });

  it.each([
    ['pending', 'Czeka na organizatora', false],
    ['rejected', 'Organizator zostawił to bez zmian', true],
  ] as const)('%s: shows the line, button kept: %s', async (status, text, kept) => {
    jest.mocked(fetchAppPlanChangeRequests).mockResolvedValue([request({ kind: 'day', date: DATE }, { status, replacedPlaceIds: ['p1'] })]);
    await open({ owner: false });
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(screen.queryByText('Dostosuj dzień') !== null).toBe(kept);
    expect(screen.queryByRole('button', { name: 'Dostosuj dzień 1' }) !== null).toBe(kept);
  });
});
