import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { useState } from 'react';
import { Pressable, StyleSheet, View, AccessibilityInfo } from 'react-native';

import { fetchAppTripUnlocked, unlockAppTrip } from '@/data/app-trip-unlock';
import { applyAppDayReplan, fetchAppPlaceDetails, fetchAppTripPlan, generateAppTripPlan, proposeAppDayReplan } from '@/data/app-trip-plan';
import { LOCAL_PROFILE_ID } from '@/data/profile-repository';
import { TripPlanCallError, TripPlanTownUnavailableError } from '@/data/trip-plan';
import { useCurrentTrip } from '@/hooks/useTrips';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import type { GenerateTripPlanRequest, PlaceDetails, TripPlan } from '@/schemas';
import { deviceToday } from '@/lib/trip-sections';
import { setAppProfileRepository, repositoryWithProfile } from '@/test/fake-profile-repository';
import { setNetwork } from '@/test/mock-network';
import { PURCHASES_ERROR_CODE, purchasesError, purchasesMock } from '@/test/mock-purchases';
import { colors, tokens } from '@/theme/tokens';

import { PlanScreen } from '../PlanScreen';
import { TripPlanSide } from '../TripPlanSide';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));
jest.mock('@/hooks/useTrips');
jest.mock('@/data/app-places', () => ({ fetchAppPlaceRecommendations: jest.fn() }));
jest.mock('@/data/app-plan-adjust', () => ({ fetchAppPlanChangeRequests: jest.fn(() => Promise.resolve([])) }));
jest.mock('@/data/app-trip-plan', () => ({
  generateAppTripPlan: jest.fn(),
  fetchAppTripPlan: jest.fn(),
  fetchAppPlaceDetails: jest.fn(),
  proposeAppDayReplan: jest.fn(),
  applyAppDayReplan: jest.fn(),
}));
// null: RevenueCat has not answered yet (neither a lock nor an offer is shown then).
let mockPro: boolean | null = false;
let mockConfirmed = true;
jest.mock('@/providers/Purchases', () => ({
  ...jest.requireActual('@/providers/Purchases'),
  useIsPro: () => mockPro === true,
  useProStatus: () => mockPro,
  useIsProIdentityConfirmed: () => mockConfirmed,
}));
// Fixed "now" for the slots (D2): afternoon, so the sheet says "popołudnie i wieczór".
jest.mock('@/lib/replan-slots', () => ({ slotsFrom: () => ['afternoon', 'evening'] }));

const mockConfirmProps: { destructive?: boolean }[] = [];
jest.mock('@/components/ConfirmDialog', () => {
  const actual = jest.requireActual('@/components/ConfirmDialog');
  return { ConfirmDialog: (props: { destructive?: boolean }) => (mockConfirmProps.push(props), actual.ConfirmDialog(props)) };
});

const mockResultMounts = jest.fn();
jest.mock('../PlanResult', () => {
  const React = jest.requireActual('react');
  const actual = jest.requireActual('../PlanResult');
  return { PlanResult: (props: object) => (React.useEffect(() => mockResultMounts(), []), actual.PlanResult(props)) };
});

const TRIP_ID = '00000000-0000-4000-8000-0000000000a1';
const mockRequest: GenerateTripPlanRequest = { tripId: TRIP_ID, scope: { kind: 'city_only' }, extraCities: [], preferences: [], locale: 'pl' };
const mockChoices = {
  scope: 'nearby',
  radiusKm: 200,
  cities: [],
  towns: [{ placeId: 'g-zakopane', name: 'Zakopane', region: null }],
  preferences: ['more_food'],
};
const mockTownRequest: GenerateTripPlanRequest = { ...mockRequest, requiredPlaceIds: ['p1', 'p2'] };
// The wizard has its own tests; here it is a stand-in that reports what the side gives it.
jest.mock('../PlanWizard', () => ({
  PlanWizard: ({
    destination,
    onSubmit,
    onCancel,
    isPro,
    tripDays,
    requiredPlaceIds,
    onUpgrade,
    keyboardOffset,
    initial,
    onChoices,
  }: {
    destination: { iata: string };
    onSubmit: (r: unknown) => void;
    onCancel: () => void;
    isPro?: boolean;
    tripDays?: number;
    requiredPlaceIds?: string[];
    onUpgrade?: () => void;
    keyboardOffset?: number;
    initial?: { scope: string; radiusKm: number; cities: { iata: string }[]; towns: { name: string }[]; preferences: string[] };
    onChoices?: (choices: unknown) => void;
  }) => {
    const { Pressable, Text, View } = jest.requireActual('react-native');
    return (
      <View testID="wizard">
        <Text>{`wizard ${destination.iata}`}</Text>
        <Text>{`pro:${String(isPro)}`}</Text>
        <Text>{`days:${String(tripDays)}`}</Text>
        <Text>{`offset:${String(keyboardOffset)}`}</Text>
        <Text>{`initial:${initial ? `${initial.scope} ${initial.towns.map((town) => town.name).join(',')}` : 'none'}`}</Text>
        <Text>{`rest:${initial ? `${initial.radiusKm}|${initial.cities.map((city) => city.iata).join(',')}|${initial.preferences.join(',')}` : 'none'}`}</Text>
        <Text>{`places:${(requiredPlaceIds ?? []).join(',')}`}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="stub-submit" onPress={() => onSubmit(mockRequest)} />
        <Pressable accessibilityRole="button" accessibilityLabel="stub-submit-places" onPress={() => onSubmit(mockTownRequest)} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="stub-submit-choices"
          onPress={() => {
            onChoices?.(mockChoices);
            onSubmit(mockTownRequest);
          }}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="stub-upgrade" onPress={() => onUpgrade?.()} />
        <Pressable accessibilityRole="button" accessibilityLabel="stub-cancel" onPress={onCancel} />
      </View>
    );
  },
}));

const plan: TripPlan = {
  tripId: TRIP_ID,
  model: 'm',
  createdAt: '2026-11-14T10:00:00+01:00',
  days: [{ date: '2026-12-01', cityIata: 'LIS', items: [{ placeId: 'p1', slot: 'morning', reason: 'Nice view', forPeople: ['owner'] }] }],
};
const place: PlaceDetails = { placeId: 'p1', name: 'Alfama', address: null, googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location: null };

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

const mockTrip = (ownerId: string, id = TRIP_ID, destination = 'LIS') =>
  jest.mocked(useCurrentTrip).mockReturnValue({ isPending: false, isError: false, data: { overview: { trip: { id, ownerId, destination, startDate: '2026-12-01', endDate: '2026-12-04', travellerCount: 1 }, members: [] } } } as never);

async function open(ownerId: string = LOCAL_PROFILE_ID, destination = 'LIS') {
  mockTrip(ownerId, TRIP_ID, destination);
  setAppProfileRepository(await repositoryWithProfile());
  await renderRouter({ _layout: Layout, plan: PlanScreen, profile: () => <View testID="other-route" /> }, { initialUrl: '/plan' });
}

const button = (name: string) => screen.getByRole('button', { name });
const ownerReady = async () => {
  await open();
  await screen.findByRole('button', { name: 'Ułóż plan z AI' });
};

beforeEach(async () => {
  mockResultMounts.mockClear();
  mockPro = false;
  mockConfirmed = true;
  jest.mocked(fetchAppTripUnlocked).mockReset().mockResolvedValue(false);
  jest.mocked(unlockAppTrip).mockReset().mockResolvedValue('no_purchase');
  jest.mocked(proposeAppDayReplan).mockReset();
  jest.mocked(applyAppDayReplan).mockReset();
  jest.mocked(fetchAppTripPlan).mockReset();
  jest.mocked(fetchAppPlaceDetails).mockReset();
  jest.mocked(generateAppTripPlan).mockReset();
  setNetwork({ isConnected: true, isInternetReachable: true });
  await i18n.changeLanguage('pl');
  jest.mocked(fetchAppTripPlan).mockResolvedValue(null);
  jest.mocked(fetchAppPlaceDetails).mockResolvedValue({ p1: place });
});

describe('Plan side of the Plan tab (ai-trip-plan step 9)', () => {
  it('uses Alpine type and roles for the empty title and the error text', async () => {
    await ownerReady();
    expect(StyleSheet.flatten(screen.getByRole('header', { name: 'Nie masz jeszcze planu podróży' }).props.style)).toMatchObject({
      ...tokens.typography.scale.h3,
      color: colors.light.textPrimary,
    });
    await screen.unmount();
    jest.mocked(fetchAppTripPlan).mockRejectedValueOnce(new TripPlanCallError('failed', 'x'));
    await open();
    expect(StyleSheet.flatten((await screen.findByText('Nie udało się wczytać planu.')).props.style)).toMatchObject({
      ...tokens.typography.scale.body,
      color: colors.light.textPrimary,
    });
  });

  it('shows accessible busy skeletons while the plan loads', async () => {
    jest.mocked(fetchAppTripPlan).mockReturnValue(new Promise(() => {}));
    await open();
    const skeleton = screen.getByTestId('plan-side-loading-skeleton', { includeHiddenElements: true });
    expect(skeleton.props.accessible).toBe(true);
    expect(skeleton.props.accessibilityLabel).toBe('Wczytuję plan');
    expect(skeleton.props.accessibilityState).toEqual({ busy: true });
  });

  it('uses AIButton, visual anchor icon, and descriptive copy in the empty state (R13, §2.6)', async () => {
    await ownerReady();
    expect(screen.getByTestId('ai-button-gradient')).toBeTruthy();
    expect(screen.getByTestId('plan-side-empty-icon', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText(/AI ułoży plan dzień po dniu/)).toBeTruthy();
  });

  it('shows an error with retry when the plan fails to load', async () => {
    jest.mocked(fetchAppTripPlan).mockRejectedValueOnce(new TripPlanCallError('failed', 'x'));
    await open();
    expect(await screen.findByText('Nie udało się wczytać planu.')).toBeTruthy();
    await fireEvent.press(button('Spróbuj ponownie'));
    expect(await screen.findByRole('button', { name: 'Ułóż plan z AI' })).toBeTruthy();
  });

  it('offline: banner and the saved plan, no AI button under it', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    await open();
    await screen.findByText('Alfama');
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await waitFor(() => expect(screen.getByTestId('offline-banner')).toBeTruthy());
    expect(await screen.findByText('Alfama')).toBeTruthy();
    expect(screen.queryByText('Plan wymaga internetu.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ułóż plan z AI' })).toBeNull();
  });

  it('offline: banner sits below the plan body and directly above the AI button (P36-a)', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await open();
    await screen.findByRole('button', { name: 'Ułóż plan z AI' });
    const tree = JSON.stringify(screen.toJSON());
    const banner = tree.indexOf('offline-banner');
    expect(banner).toBeGreaterThan(tree.indexOf('Plan wymaga internetu.'));
    expect(banner).toBeLessThan(tree.indexOf('Ułóż plan z AI'));
  });

  it('offline without the AI button: banner is the last child of the panel', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await open(LOCAL_PROFILE_ID, '');
    await waitFor(() => expect(screen.getByTestId('offline-banner')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Ułóż plan z AI' })).toBeNull();
    // The hidden ConfirmDialog Modal is not visible content, so it does not count.
    const kids = screen.getByTestId('plan-side').children.filter((c) => typeof c !== 'string' && c.type !== 'Modal');
    const last = kids[kids.length - 1];
    expect(typeof last !== 'string' && last.props.testID).toBe('plan-side-offline-slot');
    expect(within(screen.getByTestId('plan-side-offline-slot')).getByTestId('offline-banner')).toBeTruthy();
  });

  it('offline: 12 dp above the banner like Home and Expenses, 16 dp between banner and AI button (A11)', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await open();
    await screen.findByRole('button', { name: 'Ułóż plan z AI' });
    expect(StyleSheet.flatten(screen.getByTestId('plan-side').props.style).gap).toBeUndefined();
    expect(StyleSheet.flatten(screen.getByTestId('plan-side-offline-slot').props.style)).toMatchObject({ paddingTop: tokens.spacing[3] });
    expect(StyleSheet.flatten(screen.getByTestId('plan-side-action-slot').props.style)).toMatchObject({ paddingTop: tokens.spacing[4] });
  });

  it('online: no offline banner', async () => {
    await ownerReady();
    expect(screen.queryByTestId('offline-banner')).toBeNull();
  });

  it('owner without a plan: empty state, wizard with the destination, cancel goes back', async () => {
    await ownerReady();
    expect(screen.getByText('Nie masz jeszcze planu podróży')).toBeTruthy();
    await fireEvent.press(button('Ułóż plan z AI'));
    expect(screen.getByText('wizard LIS')).toBeTruthy();
    await fireEvent.press(button('stub-cancel'));
    expect(screen.getByText('Nie masz jeszcze planu podróży')).toBeTruthy();
  });

  it('owner: wizard submit shows generating, then the plan with names', async () => {
    let resolve: (v: unknown) => void = () => {};
    jest.mocked(generateAppTripPlan).mockReturnValue(new Promise((r) => (resolve = r)) as never);
    await ownerReady();
    await fireEvent.press(button('Ułóż plan z AI'));
    await fireEvent.press(button('stub-submit'));
    expect(await screen.findByText('Układam plan podróży…')).toBeTruthy();
    expect(generateAppTripPlan).toHaveBeenCalledWith(mockRequest);
    resolve({ plan, places: [place], remainingToday: 2 });
    expect(await screen.findByText('Alfama')).toBeTruthy();
  });

  describe('links after generating (plan-extras step 5)', () => {
    const generated = async () => {
      jest.mocked(generateAppTripPlan).mockResolvedValue({ plan, places: [place], remainingToday: 2 } as never);
      await ownerReady();
      await fireEvent.press(button('Ułóż plan z AI'));
      await fireEvent.press(button('stub-submit'));
      expect(await screen.findByText('Alfama')).toBeTruthy();
    };

    it('refreshes the place details in the background and shows the website link', async () => {
      jest.mocked(fetchAppPlaceDetails).mockResolvedValue({ p1: { ...place, websiteUri: 'https://alfama.example/' } });
      await generated();
      expect(await screen.findByRole('button', { name: 'Strona miejsca, Alfama' })).toBeTruthy();
      expect(fetchAppPlaceDetails).toHaveBeenCalledTimes(1);
    });

    it('keeps the plan, without links or an error, when the background refresh fails', async () => {
      jest.mocked(fetchAppPlaceDetails).mockRejectedValue(new TripPlanCallError('failed', 'x'));
      await generated();
      await waitFor(() => expect(fetchAppPlaceDetails).toHaveBeenCalled());
      expect(screen.getByText('Alfama')).toBeTruthy();
      expect(screen.queryByText('Nie udało się wczytać miejsc.')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Strona miejsca, Alfama' })).toBeNull();
    });

    it('keeps the plan when the refresh hits the daily details limit', async () => {
      jest.mocked(fetchAppPlaceDetails).mockRejectedValue(new TripPlanCallError('limit_reached', 'x'));
      await generated();
      await waitFor(() => expect(fetchAppPlaceDetails).toHaveBeenCalled());
      expect(screen.getByText('Alfama')).toBeTruthy();
      expect(screen.queryByText(/limit wczytywania miejsc/)).toBeNull();
    });
  });

  it('passes the organizer nick and members to the timeline and shows the interest basis', async () => {
    const memberId = '00000000-0000-4000-8000-0000000000b2';
    const withPeople: TripPlan = { ...plan, days: [{ ...plan.days[0], items: [{ ...plan.days[0].items[0], forPeople: ['owner', memberId] }] }] };
    jest.mocked(fetchAppTripPlan).mockResolvedValue(withPeople);
    jest.mocked(useCurrentTrip).mockReturnValue({
      isPending: false,
      isError: false,
      data: { overview: { trip: { id: TRIP_ID, ownerId: LOCAL_PROFILE_ID, destination: 'LIS', travellerCount: 2 }, members: [{ id: memberId, userId: null, displayName: 'Ola' }] } },
    } as never);
    setAppProfileRepository(await repositoryWithProfile());
    await renderRouter({ _layout: Layout, plan: PlanScreen }, { initialUrl: '/plan' });
    expect(await screen.findByLabelText('Wybrane dla: kacper, Ola')).toBeTruthy();
    expect(screen.getByText('Na podstawie zainteresowań podróżnych')).toBeTruthy();
  });

  it('a generation in flight survives leaving the Plan side: remount shows generating, hides header, no generate button, then the plan', async () => {
    let resolve: (v: unknown) => void = () => {};
    jest.mocked(generateAppTripPlan).mockReturnValue(new Promise((r) => (resolve = r)) as never);
    await ownerReady();
    await fireEvent.press(button('Ułóż plan z AI'));
    await fireEvent.press(button('stub-submit'));
    await screen.findByText('Układam plan podróży…');
    expect(screen.queryByRole('header', { name: 'Plan' })).toBeNull();
    expect(screen.queryByLabelText('Widok ekranu Plan')).toBeNull();
    await act(async () => router.replace('/profile'));
    await waitFor(() => expect(screen.queryByTestId('plan-side')).toBeNull());
    await act(async () => router.replace('/plan'));
    expect(await screen.findByText('Układam plan podróży…')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Plan' })).toBeNull();
    expect(screen.queryByLabelText('Widok ekranu Plan')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ułóż plan z AI' })).toBeNull();
    expect(generateAppTripPlan).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ plan, places: [place], remainingToday: 2 }));
    expect(await screen.findByText('Alfama')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy();
    expect(screen.getByLabelText('Widok ekranu Plan')).toBeTruthy();
  });

  describe('header and Plan/Discover switch visibility during PlanWizard & PlanGenerating (D31)', () => {
    const expectHeaderHidden = () => {
      expect(screen.queryByRole('header', { name: 'Plan' })).toBeNull();
      expect(screen.queryByLabelText('Widok ekranu Plan')).toBeNull();
    };
    const expectHeaderVisible = () => {
      expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy();
      expect(screen.getByLabelText('Widok ekranu Plan')).toBeTruthy();
    };

    it('hides the Plan heading and switch in PlanWizard and restores them on Cancel', async () => {
      await ownerReady();
      expectHeaderVisible();
      await fireEvent.press(button('Ułóż plan z AI'));
      expect(screen.getByText('wizard LIS')).toBeTruthy();
      expectHeaderHidden();
      await fireEvent.press(button('stub-cancel'));
      expect(screen.getByText('Nie masz jeszcze planu podróży')).toBeTruthy();
      expectHeaderVisible();
    });

    it('keeps the Plan heading and switch hidden through PlanWizard -> PlanGenerating and restores them on completion', async () => {
      let resolve: (v: unknown) => void = () => {};
      jest.mocked(generateAppTripPlan).mockReturnValue(new Promise((r) => (resolve = r)) as never);
      await ownerReady();
      await fireEvent.press(button('Ułóż plan z AI'));
      expectHeaderHidden();
      await fireEvent.press(button('stub-submit'));
      expect(await screen.findByText('Układam plan podróży…')).toBeTruthy();
      expectHeaderHidden();
      await act(async () => resolve({ plan, places: [place], remainingToday: 2 }));
      expect(await screen.findByText('Alfama')).toBeTruthy();
      expectHeaderVisible();
    });

    it('restores the Plan heading and switch when generation fails and hides them again on retry', async () => {
      jest.mocked(generateAppTripPlan).mockRejectedValueOnce(new TripPlanCallError('failed', 'x'));
      await ownerReady();
      await fireEvent.press(button('Ułóż plan z AI'));
      await fireEvent.press(button('stub-submit'));
      expect(await screen.findByText('Nie udało się ułożyć planu')).toBeTruthy();
      expectHeaderVisible();
      jest.mocked(generateAppTripPlan).mockReturnValue(new Promise(() => {}) as never);
      await fireEvent.press(button('Spróbuj ponownie'));
      expect(await screen.findByText('Układam plan podróży…')).toBeTruthy();
      expectHeaderHidden();
    });

    it('restores the Plan heading and switch when switching trips while PlanWizard is open', async () => {
      await ownerReady();
      await fireEvent.press(button('Ułóż plan z AI'));
      expectHeaderHidden();
      mockTrip(LOCAL_PROFILE_ID, '00000000-0000-4000-8000-0000000000a2');
      await act(async () => {
        await i18n.changeLanguage('en');
      });
      expect(await screen.findByText('No trip plan yet')).toBeTruthy();
      expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy();
      expect(screen.getByLabelText('Plan screen view')).toBeTruthy();
    });
  });

  it('linked friend without a plan: read-only message, no button', async () => {
    await open('someone-else');
    expect(await screen.findByText('Organizator nie ułożył jeszcze planu.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ułóż plan z AI' })).toBeNull();
  });

  it('linked friend with a plan: sees it, cannot regenerate', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    await open('someone-else');
    expect(await screen.findByText('Alfama')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ułóż od zera' })).toBeNull();
  });

  it('shows the city name of a cityPlaceId plan from the place details, and asks for the city id', async () => {
    const cityPlan: TripPlan = { ...plan, days: [{ date: '2026-12-01', cityPlaceId: 'c1', items: plan.days[0].items }] };
    jest.mocked(fetchAppTripPlan).mockResolvedValue(cityPlan);
    jest.mocked(fetchAppPlaceDetails).mockResolvedValue({
      p1: place,
      c1: { placeId: 'c1', name: 'Sintra', address: null, googleMapsUri: 'https://maps.google.com/?cid=2', websiteUri: null, location: null },
    });
    await open();
    expect(await screen.findByRole('header', { name: /· Sintra$/ })).toBeTruthy();
    expect(jest.mocked(fetchAppPlaceDetails).mock.calls[0][0].sort()).toEqual(['c1', 'p1']);
  });

  it('still shows the airport city of a cityIata plan', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    await open();
    expect(await screen.findByRole('header', { name: /Lizbona|Lisbon/ })).toBeTruthy();
  });

  it('plan details failing shows an error with retry instead of the plan', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    jest.mocked(fetchAppPlaceDetails).mockRejectedValueOnce(new TripPlanCallError('failed', 'x'));
    await open();
    expect(await screen.findByText('Nie udało się wczytać miejsc.')).toBeTruthy();
    await fireEvent.press(button('Spróbuj ponownie'));
    expect(await screen.findByText('Alfama')).toBeTruthy();
  });

  it('plan details hitting the daily limit shows the limit message, without retry', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    jest.mocked(fetchAppPlaceDetails).mockRejectedValue(new TripPlanCallError('limit_reached', 'x'));
    await open();
    const limit = await screen.findByText('Dzisiejszy limit wczytywania miejsc został wykorzystany. Plan jest zapisany, wróć jutro.');
    expect(limit.props.accessibilityRole).toBe('alert');
    expect(screen.queryByText('Nie udało się wczytać miejsc.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
  });

  it('regenerate asks first: cancel keeps the plan, confirm opens the wizard', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    await open();
    await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż od zera' }));
    expect(screen.getByText('Zastąpić obecny plan?')).toBeTruthy();
    await fireEvent.press(button('Anuluj'));
    expect(screen.queryByText('wizard LIS')).toBeNull();
    expect(screen.getByText('Alfama')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ułóż od zera' }));
    await fireEvent.press(button('Zastąp'));
    expect(screen.getByText('wizard LIS')).toBeTruthy();
  });

  it('the replace confirmation is destructive', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    await open();
    await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż od zera' }));
    expect(mockConfirmProps.at(-1)?.destructive).toBe(true);
  });

  it('without a known destination airport there is no generate button and no regenerate', async () => {
    await open(LOCAL_PROFILE_ID, 'ZZZ');
    await screen.findByText('Nie masz jeszcze planu podróży');
    expect(screen.queryByRole('button', { name: 'Ułóż plan z AI' })).toBeNull();
  });

  it('no regenerate when the destination airport is unknown', async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
    await open(LOCAL_PROFILE_ID, 'ZZZ');
    await screen.findByText('Alfama');
    expect(screen.queryByRole('button', { name: 'Ułóż od zera' })).toBeNull();
  });

  it('switching the trip resets a generation error', async () => {
    jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanCallError('failed', 'x'));
    await ownerReady();
    await fireEvent.press(button('Ułóż plan z AI'));
    await fireEvent.press(button('stub-submit'));
    await screen.findByText('Nie udało się ułożyć planu');
    mockTrip(LOCAL_PROFILE_ID, '00000000-0000-4000-8000-0000000000a2');
    await act(async () => {
      await i18n.changeLanguage('en'); // the hook is mocked: a language change re-renders the screen
    });
    expect(await screen.findByText('No trip plan yet')).toBeTruthy();
    expect(screen.queryByText("Couldn't build the plan")).toBeNull();
  });

  describe('failed regeneration keeps the plan (DESIGN §12 #8)', () => {
    const regenerateWith = async (kind: ConstructorParameters<typeof TripPlanCallError>[0]) => {
      jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
      jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanCallError(kind, 'x'));
      await open();
      await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż od zera' }));
      await fireEvent.press(button('Zastąp'));
      await fireEvent.press(button('stub-submit'));
    };

    it('shows the plan with an inline error, retry re-sends the last request, dismiss hides it', async () => {
      await regenerateWith('failed');
      expect(await screen.findByText('Nie udało się ułożyć planu')).toBeTruthy();
      expect(screen.getByText('Alfama')).toBeTruthy();
      jest.mocked(generateAppTripPlan).mockReturnValue(new Promise(() => {}) as never);
      await fireEvent.press(button('Spróbuj ponownie'));
      expect(generateAppTripPlan).toHaveBeenLastCalledWith(mockRequest);
      expect(await screen.findByText('Układam plan podróży…')).toBeTruthy();
    });

    it('keeps PlanResult mounted while the error shows and is dismissed (no replayed animation)', async () => {
      await regenerateWith('no_places');
      await screen.findByRole('button', { name: 'Anuluj' });
      await screen.findByText('Alfama');
      mockResultMounts.mockClear();
      await fireEvent.press(screen.getAllByRole('button', { name: 'Anuluj' })[0]);
      await waitFor(() => expect(screen.queryByText(/Nie znaleźliśmy wystarczającej/)).toBeNull());
      expect(screen.getByText('Alfama')).toBeTruthy();
      expect(mockResultMounts).not.toHaveBeenCalled();
    });

    it('can be dismissed', async () => {
      await regenerateWith('no_places');
      await screen.findByText('Nie znaleźliśmy wystarczającej liczby pasujących miejsc. Zmień zainteresowania albo zakres dnia.');
      const cancelButtons = await screen.findAllByRole('button', { name: 'Anuluj' });
      await fireEvent.press(cancelButtons[0]);
      await waitFor(() =>
        expect(screen.queryByText('Nie znaleźliśmy wystarczającej liczby pasujących miejsc. Zmień zainteresowania albo zakres dnia.')).toBeNull(),
      );
      expect(await screen.findByText('Alfama')).toBeTruthy();
    });

    it('limit: message above the plan, no retry', async () => {
      await regenerateWith('limit_reached');
      expect(await screen.findByText('Wykorzystano dzisiejszy limit planów (3). Spróbuj jutro.')).toBeTruthy();
      expect(screen.getByText('Alfama')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
    });
  });

  describe('generation errors', () => {
    const fail = async (kind: ConstructorParameters<typeof TripPlanCallError>[0]) => {
      jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanCallError(kind, 'x'));
      await ownerReady();
      await fireEvent.press(button('Ułóż plan z AI'));
      await fireEvent.press(button('stub-submit'));
    };

    it('limit_reached: the daily limit, no retry', async () => {
      await fail('limit_reached');
      expect((await screen.findByText('Wykorzystano dzisiejszy limit planów (3). Spróbuj jutro.')).props.accessibilityRole).toBe('alert');
      expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
    });
    it('trip_too_long: the day limit, no retry, cancel stays', async () => {
      await fail('trip_too_long');
      expect((await screen.findByText('Plan AI działa dla wyjazdów do 30 dni. Ten wyjazd jest dłuższy.')).props.accessibilityRole).toBe('alert');
      expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
      expect(button('Anuluj')).toBeTruthy();
    });
    it('no_places', async () => {
      await fail('no_places');
      expect(await screen.findByText('Nie znaleźliśmy wystarczającej liczby pasujących miejsc. Zmień zainteresowania albo zakres dnia.')).toBeTruthy();
    });
    it('offline', async () => {
      await fail('offline');
      expect(await screen.findByText('Generowanie planu wymaga internetu.')).toBeTruthy();
    });
    it('failed: title, retry re-sends the same request and shows generating (D21)', async () => {
      await fail('failed');
      expect(await screen.findByText('Nie udało się ułożyć planu')).toBeTruthy();
      jest.mocked(generateAppTripPlan).mockReturnValue(new Promise(() => {}) as never);
      await fireEvent.press(button('Spróbuj ponownie'));
      expect(await screen.findByText('Układam plan podróży…')).toBeTruthy();
      expect(generateAppTripPlan).toHaveBeenCalledTimes(2);
      expect(generateAppTripPlan).toHaveBeenLastCalledWith(mockRequest);
      expect(screen.queryByText('wizard LIS')).toBeNull();
    });
    it('is in English too', async () => {
      await i18n.changeLanguage('en');
      jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanCallError('limit_reached', 'x'));
      await open();
      await fireEvent.press(await screen.findByRole('button', { name: 'Plan with AI' }));
      await fireEvent.press(button('stub-submit'));
      expect(await screen.findByText("You've used today's plan limit (3). Try again tomorrow.")).toBeTruthy();
    });
  });

  describe('rest-of-day replan (day-replan step 8b)', () => {
    const DRAFT_ID = '00000000-0000-4000-8000-0000000000d1';
    const todayPlan: TripPlan = { ...plan, days: [{ ...plan.days[0]!, date: deviceToday(new Date()) }] };
    const newPlace: PlaceDetails = { placeId: 'p2', name: 'Oceanário', address: null, googleMapsUri: 'https://maps.google.com/?cid=2', websiteUri: null, location: null };
    const openReplan = async () => {
      jest.mocked(fetchAppTripPlan).mockResolvedValue(todayPlan);
      await open();
      await fireEvent.press(await screen.findByRole('button', { name: mockPro ? 'Przebuduj resztę dnia' : 'Przebuduj resztę dnia, funkcja PRO' }));
    };
    const propose = async () => {
      await fireEvent.press(screen.getByRole('checkbox', { name: 'Deszcz / zła pogoda' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Pokaż propozycję' }));
    };
    const proposed = () =>
      jest.mocked(proposeAppDayReplan).mockResolvedValue({
        draftId: DRAFT_ID,
        items: [{ placeId: 'p2', slot: 'afternoon', reason: 'Indoors', forPeople: ['owner'] }],
        places: [newPlace],
        remainingToday: 4,
      } as never);

    // The lock opens the app's own PRO paywall (trip-pro step 6b): one-time, monthly and yearly side by side.
    it('non-Pro tap opens the PRO sheet at the screen root and does not open the replan sheet', async () => {
      await openReplan();
      expect(await screen.findByRole('header', { name: 'Travelo PRO' })).toBeTruthy();
      expect(screen.queryByText('Zmienimy: popołudnie i wieczór')).toBeNull();
      // The paywall is a Modal of its own, not a bottom sheet: the replan sheet did not open, so there is no sheet at all.
      expect(screen.queryAllByTestId('bottom-sheet', { includeHiddenElements: true })).toHaveLength(0);
    });

    it('a subscription bought in the paywall shows the PRO welcome inside it, on the same screen', async () => {
      await openReplan();
      await fireEvent.press(await screen.findByRole('button', { name: 'Kontynuuj', busy: false }));
      expect(await screen.findByRole('header', { name: 'Witaj w Travelo PRO' })).toBeTruthy();
      expect(purchasesMock.purchasePackage).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Super!' }));
      await waitFor(() => expect(screen.queryByRole('header', { name: 'Witaj w Travelo PRO' })).toBeNull());
    });

    it('a purchase error shows in the PRO paywall, not in a snackbar behind it', async () => {
      purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR));
      await openReplan();
      await fireEvent.press(await screen.findByRole('button', { name: 'Kontynuuj', busy: false }));
      expect(await screen.findByText(/Nie udało się dokończyć zakupu/)).toBeTruthy();
      expect(screen.queryByTestId('snackbar')).toBeNull();
    });

    it('does not open the store before the PRO identity is confirmed', async () => {
      mockConfirmed = false;
      await openReplan();
      await fireEvent.press(await screen.findByRole('button', { name: 'Kontynuuj', busy: false }));
      expect(await screen.findByText('Nie udało się jeszcze potwierdzić Twojego konta. Spróbuj ponownie za chwilę.')).toBeTruthy();
      expect(purchasesMock.purchasePackage).not.toHaveBeenCalled();
    });

    it('says that message again on a new attempt (a screen reader hears each press)', async () => {
      mockConfirmed = false;
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
      announce.mockClear();
      await openReplan();
      const error = 'Nie udało się jeszcze potwierdzić Twojego konta. Spróbuj ponownie za chwilę.';
      const said = () => announce.mock.calls.filter(([text]) => text === error).length;
      await fireEvent.press(await screen.findByRole('button', { name: 'Kontynuuj', busy: false }));
      expect(await screen.findByText(error)).toBeTruthy();
      expect(said()).toBe(1);
      await fireEvent.press(screen.getByRole('button', { name: 'Kontynuuj' }));
      expect(said()).toBe(2);
      announce.mockRestore();
    });

    it('a linked friend sees no replan button', async () => {
      mockPro = true;
      jest.mocked(fetchAppTripPlan).mockResolvedValue(todayPlan);
      await open('someone-else');
      expect(await screen.findByText('Alfama')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Przebuduj resztę dnia' })).toBeNull();
    });

    it('Pro tap opens the sheet with the slots left today', async () => {
      mockPro = true;
      await openReplan();
      expect(await screen.findByText('Zmienimy: popołudnie i wieczór')).toBeTruthy();
    });

    it('propose sends the id locale in Indonesian', async () => {
      mockPro = true;
      proposed();
      await openReplan();
      await fireEvent.press(screen.getByRole('checkbox', { name: 'Deszcz / zła pogoda' }));
      await act(async () => void (await i18n.changeLanguage('id')));
      await fireEvent.press(screen.getByRole('button', { name: i18n.t('plan.replan.submit') }));
      expect(jest.mocked(proposeAppDayReplan).mock.calls[0]![0]).toEqual(expect.objectContaining({ locale: 'id' }));
    });

    it('propose success shows the preview with the new places', async () => {
      mockPro = true;
      proposed();
      await openReplan();
      await propose();
      expect(await screen.findByText('Nowa reszta dnia')).toBeTruthy();
      expect(screen.getByText('Oceanário')).toBeTruthy();
      expect(jest.mocked(proposeAppDayReplan).mock.calls[0]![0]).toEqual({
        action: 'propose', tripId: TRIP_ID, date: todayPlan.days[0]!.date, fromSlot: 'afternoon', reasons: ['rain'], locale: 'pl',
      });
    });

    it('propose limit_reached shows the quota message on the form', async () => {
      mockPro = true;
      jest.mocked(proposeAppDayReplan).mockRejectedValue(new TripPlanCallError('limit_reached', 'x'));
      await openReplan();
      await propose();
      expect(await screen.findByText('Wykorzystano 5 przebudów na dziś. Spróbuj jutro.')).toBeTruthy();
    });

    it('apply success closes the sheet', async () => {
      mockPro = true;
      proposed();
      jest.mocked(applyAppDayReplan).mockResolvedValue({ ...todayPlan, days: [{ ...todayPlan.days[0]!, items: [{ placeId: 'p2', slot: 'afternoon', reason: 'Indoors', forPeople: ['owner'] }] }] });
      await openReplan();
      await propose();
      await fireEvent.press(await screen.findByRole('button', { name: 'Zamień' }));
      await waitFor(() => expect(screen.queryByText('Nowa reszta dnia')).toBeNull());
      expect(jest.mocked(applyAppDayReplan).mock.calls[0]![0]).toEqual({ action: 'apply', tripId: TRIP_ID, draftId: DRAFT_ID });
    });

    it('apply error keeps the preview and shows the apply error', async () => {
      mockPro = true;
      proposed();
      jest.mocked(applyAppDayReplan).mockRejectedValue(new TripPlanCallError('failed', 'x'));
      await openReplan();
      await propose();
      await fireEvent.press(await screen.findByRole('button', { name: 'Zamień' }));
      expect(await screen.findByText('Nie udało się zamienić planu. Spróbuj ponownie.')).toBeTruthy();
      expect(screen.getByText('Nowa reszta dnia')).toBeTruthy();
    });

    it('closing resets the sheet to a fresh form', async () => {
      mockPro = true;
      proposed();
      await openReplan();
      await propose();
      await fireEvent.press(await screen.findByRole('button', { name: 'Zostaw stary' }));
      await waitFor(() => expect(screen.queryByText('Nowa reszta dnia')).toBeNull());
      await fireEvent.press(screen.getByRole('button', { name: 'Przebuduj resztę dnia' }));
      expect(await screen.findByRole('button', { name: 'Pokaż propozycję' })).toBeTruthy();
      expect(screen.queryByText('Nowa reszta dnia')).toBeNull();
    });
  });
});

// Specific towns (plan-towns step 5): what the side passes to the form and what it says when a town cannot be added.
describe('Plan side: specific towns', () => {
  const openForm = async () => {
    await ownerReady();
    await fireEvent.press(button('Ułóż plan z AI'));
    await screen.findByTestId('wizard');
  };

  it('gives the form PRO status, the paywall and the number of trip days (first to last day, inclusive)', async () => {
    mockPro = true;
    await openForm();
    expect(screen.getByText('pro:true')).toBeTruthy();
    expect(screen.getByText('days:4')).toBeTruthy();
  });

  it('gives the form the distance from the top of the window to its frame: the safe-area top plus the screen padding', async () => {
    await openForm();
    // useSafeAreaInsets is mocked with top 0 above; PlanScreen pads its content by insets.top + spacing[4] while the header is hidden.
    expect(screen.getByText(`offset:${tokens.spacing[4]}`)).toBeTruthy();
  });

  it('tells the form that the trip is not PRO', async () => {
    await openForm();
    // Found, not read at once: "free" is known only after the unlock read answered.
    expect(await screen.findByText('pro:false')).toBeTruthy();
  });

  it('the form opens the PRO paywall through the side, over the form', async () => {
    await openForm();
    await fireEvent.press(button('stub-upgrade'));
    expect(await screen.findByRole('header', { name: 'Travelo PRO' })).toBeTruthy();
    expect(screen.getByTestId('wizard')).toBeTruthy();
  });

  it('a purchase error from that paywall is visible while the form is open', async () => {
    purchasesMock.purchasePackage.mockRejectedValue(purchasesError(PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR));
    await openForm();
    await fireEvent.press(button('stub-upgrade'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Kontynuuj', busy: false }));
    expect(await screen.findByText(/Nie udało się dokończyć zakupu/)).toBeTruthy();
    expect(screen.getByTestId('wizard')).toBeTruthy();
  });

  describe('when a chosen town cannot be added', () => {
    const fail = async () => {
      mockPro = true;
      jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanTownUnavailableError('town_unavailable'));
      await openForm();
      await fireEvent.press(button('stub-submit-places'));
      await screen.findByText('Nie udało się dodać wybranej miejscowości do planu. Zmień ustawienia i spróbuj ponownie.');
    };

    it('says so as an alert, with "Zmień ustawienia" instead of a retry that would fail the same way', async () => {
      await fail();
      expect(
        screen.getByText('Nie udało się dodać wybranej miejscowości do planu. Zmień ustawienia i spróbuj ponownie.').props.accessibilityRole,
      ).toBe('alert');
      expect(screen.getByRole('button', { name: 'Zmień ustawienia' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Anuluj' })).toBeTruthy();
    });

    it('"Zmień ustawienia" opens the form again with the same required places, without a new request', async () => {
      await fail();
      await fireEvent.press(screen.getByRole('button', { name: 'Zmień ustawienia' }));
      expect(await screen.findByTestId('wizard')).toBeTruthy();
      expect(screen.getByText('places:p1,p2')).toBeTruthy();
      expect(screen.queryByText('Nie udało się dodać wybranej miejscowości do planu. Zmień ustawienia i spróbuj ponownie.')).toBeNull();
      expect(generateAppTripPlan).toHaveBeenCalledTimes(1);
    });

    const failWithChoices = async () => {
      mockPro = true;
      jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanTownUnavailableError('town_unavailable'));
      await openForm();
      await fireEvent.press(button('stub-submit-choices'));
      await screen.findByText('Nie udało się dodać wybranej miejscowości do planu. Zmień ustawienia i spróbuj ponownie.');
    };

    it('"Zmień ustawienia" opens the form with everything chosen, town names included (P9)', async () => {
      await failWithChoices();
      await fireEvent.press(screen.getByRole('button', { name: 'Zmień ustawienia' }));
      expect(await screen.findByText('initial:nearby Zakopane')).toBeTruthy();
      expect(screen.getByText('places:p1,p2')).toBeTruthy();
    });

    it('the first form has no initial choices', async () => {
      await openForm();
      expect(screen.getByText('initial:none')).toBeTruthy();
    });

    it('a form opened any other way is empty, also after an earlier town failure', async () => {
      await failWithChoices();
      await fireEvent.press(screen.getByRole('button', { name: 'Zmień ustawienia' }));
      await screen.findByText('initial:nearby Zakopane');
      await fireEvent.press(button('stub-cancel'));
      await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż plan z AI' }));
      expect(await screen.findByText('initial:none')).toBeTruthy();
    });

    it('"Ułóż od zera" with its confirmation opens an empty form after "Zmień ustawienia" and cancel', async () => {
      jest.mocked(fetchAppTripPlan).mockResolvedValue(plan);
      mockPro = true;
      jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanTownUnavailableError('town_unavailable'));
      await open();
      await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż od zera' }));
      await fireEvent.press(button('Zastąp'));
      await fireEvent.press(button('stub-submit-choices'));
      await fireEvent.press(await screen.findByRole('button', { name: 'Zmień ustawienia' }));
      await screen.findByText('initial:nearby Zakopane');
      await fireEvent.press(button('stub-cancel'));
      await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż od zera' }));
      await fireEvent.press(button('Zastąp'));
      expect(await screen.findByText('initial:none')).toBeTruthy();
    });

    it('without choices from the form "Zmień ustawienia" opens an empty form', async () => {
      await fail();
      await fireEvent.press(screen.getByRole('button', { name: 'Zmień ustawienia' }));
      expect(await screen.findByText('initial:none')).toBeTruthy();
    });

    it('other failures keep the retry', async () => {
      mockPro = true;
      jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanCallError('failed', 'x'));
      await openForm();
      await fireEvent.press(button('stub-submit-places'));
      expect(await screen.findByRole('button', { name: 'Spróbuj ponownie' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Zmień ustawienia' })).toBeNull();
    });
  });
});

// A recalculation from Discover that cannot add a town: "Change settings" opens the form with the settings of that attempt.
describe('Plan side: "Zmień ustawienia" after a failed recalculation', () => {
  const savedSettings = {
    scope: { kind: 'nearby' as const, radiusKm: 50 as const },
    extraCities: ['OPO', 'ZZZ'],
    preferences: ['pace_relaxed' as const],
    townPlaceIds: ['g-zakopane', 'g-other'],
  };
  const SAVED_REST = 'rest:50|OPO|pace_relaxed';

  function Harness() {
    const [recalculate, setRecalculate] = useState<string[] | null>(null);
    return (
      <View>
        <Pressable accessibilityRole="button" accessibilityLabel="harness-recalculate" onPress={() => setRecalculate(['p1', 'p2'])} />
        <TripPlanSide
          trip={{ id: TRIP_ID, ownerId: LOCAL_PROFILE_ID, destination: 'LIS', startDate: '2026-12-01', endDate: '2026-12-04' }}
          members={[]}
          recalculate={recalculate}
          onRecalculateTaken={() => setRecalculate(null)}
        />
      </View>
    );
  }

  const openSide = async (settings: object) => {
    mockPro = true;
    jest.mocked(fetchAppTripPlan).mockResolvedValue({ ...plan, settings } as TripPlan);
    jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanTownUnavailableError('town_unavailable'));
    setAppProfileRepository(await repositoryWithProfile());
    await renderRouter({ _layout: Layout, plan: Harness }, { initialUrl: '/plan' });
    await screen.findByRole('button', { name: 'Ułóż od zera' });
  };
  const recalculateAndChange = async () => {
    const before = jest.mocked(generateAppTripPlan).mock.calls.length;
    await fireEvent.press(button('harness-recalculate'));
    await waitFor(() => {
      expect(generateAppTripPlan).toHaveBeenCalledTimes(before + 1);
      expect(jest.mocked(generateAppTripPlan).mock.calls.at(-1)![0].requiredPlaceIds).toEqual(['p1', 'p2']);
    });
    await fireEvent.press(await screen.findByRole('button', { name: 'Zmień ustawienia' }));
    await screen.findByTestId('wizard');
  };

  it('opens with the saved scope, radius, known cities, preferences and the places, and no towns when none were chosen before', async () => {
    await openSide(savedSettings);
    await recalculateAndChange();
    expect(screen.getByText('initial:nearby ')).toBeTruthy();
    expect(screen.getByText(SAVED_REST)).toBeTruthy();
    expect(screen.getByText('places:p1,p2')).toBeTruthy();
  });

  it('uses the form default radius when the saved scope is the city only', async () => {
    await openSide({ ...savedSettings, scope: { kind: 'city_only' } });
    await recalculateAndChange();
    expect(screen.getByText('initial:city_only ')).toBeTruthy();
    expect(screen.getByText('rest:100|OPO|pace_relaxed')).toBeTruthy();
  });

  it('does not reuse unrelated choices from an earlier form', async () => {
    await openSide({ ...savedSettings, townPlaceIds: ['g-other'] });
    await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż od zera' }));
    await fireEvent.press(button('Zastąp'));
    await fireEvent.press(button('stub-submit-choices'));
    await screen.findByRole('button', { name: 'Zmień ustawienia' });
    await fireEvent.press(screen.getAllByRole('button', { name: 'Anuluj' })[0]);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Zmień ustawienia' })).toBeNull());
    await recalculateAndChange();
    expect(screen.getByText('initial:nearby ')).toBeTruthy();
    expect(screen.getByText(SAVED_REST)).toBeTruthy();
  });

  it('keeps a town from the earlier form only when its id is in the saved settings', async () => {
    await openSide(savedSettings);
    await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż od zera' }));
    await fireEvent.press(button('Zastąp'));
    await fireEvent.press(button('stub-submit-choices'));
    await screen.findByRole('button', { name: 'Zmień ustawienia' });
    await fireEvent.press(screen.getAllByRole('button', { name: 'Anuluj' })[0]);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Zmień ustawienia' })).toBeNull());
    await recalculateAndChange();
    expect(screen.getByText('initial:nearby Zakopane')).toBeTruthy();
    expect(screen.getByText(SAVED_REST)).toBeTruthy();
  });
});

// PRO for one trip (trip-pro step 5): a lock only when the trip is known to be free; the sheet sits in the sheet that is open.
describe('Plan side: PRO for one trip', () => {
  const todayPlan: TripPlan = { ...plan, days: [{ ...plan.days[0]!, date: deviceToday(new Date()) }] };
  const LOCKED = 'Przebuduj resztę dnia, funkcja PRO';
  const OPEN = 'Przebuduj resztę dnia';
  const read = async () => {
    await waitFor(() => expect(fetchAppTripUnlocked).toHaveBeenCalled());
    await act(async () => {});
  };
  const openToday = async () => {
    jest.mocked(fetchAppTripPlan).mockResolvedValue(todayPlan);
    await open();
    await screen.findByText('Alfama');
    await read();
  };
  const sheets = () => screen.getAllByTestId('bottom-sheet', { includeHiddenElements: true });

  it('an unlocked trip without a subscription has no lock and opens the replan sheet', async () => {
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    await openToday();
    expect(screen.queryByRole('button', { name: LOCKED })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: OPEN }));
    expect(await screen.findByText('Zmienimy: popołudnie i wieczór')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Travelo PRO' })).toBeNull();
  });

  it('gives an unlocked trip a form without locks', async () => {
    jest.mocked(fetchAppTripUnlocked).mockResolvedValue(true);
    jest.mocked(fetchAppTripPlan).mockResolvedValue(null);
    await open();
    await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż plan z AI' }));
    expect(await screen.findByText('pro:true')).toBeTruthy();
  });

  it('another trip that was unlocked does not unlock this one', async () => {
    jest.mocked(fetchAppTripUnlocked).mockImplementation(async (tripId) => tripId !== TRIP_ID);
    await openToday();
    expect(jest.mocked(fetchAppTripUnlocked).mock.calls.map(([tripId]) => tripId)).toContain(TRIP_ID);
    expect(screen.getByRole('button', { name: LOCKED })).toBeTruthy();
  });

  it('while RevenueCat has not answered there is no lock and the action goes on', async () => {
    mockPro = null;
    await openToday();
    expect(screen.queryByRole('button', { name: LOCKED })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: OPEN }));
    expect(await screen.findByText('Zmienimy: popołudnie i wieczór')).toBeTruthy();
  });

  it('when the unlock cannot be read there is no lock, and the form is not locked either', async () => {
    jest.mocked(fetchAppTripUnlocked).mockRejectedValue(new TripPlanCallError('offline', 'x'));
    await openToday();
    expect(screen.queryByRole('button', { name: LOCKED })).toBeNull();
    expect(screen.getByRole('button', { name: OPEN })).toBeTruthy();
  });

  it('when the unlock is not known, pro_required from the server opens the PRO sheet INSIDE the replan sheet', async () => {
    jest.mocked(fetchAppTripUnlocked).mockRejectedValue(new TripPlanCallError('failed', 'x'));
    jest.mocked(proposeAppDayReplan).mockRejectedValue(new TripPlanCallError('pro_required', 'x'));
    await openToday();
    await fireEvent.press(screen.getByRole('button', { name: OPEN }));
    await fireEvent.press(await screen.findByRole('checkbox', { name: 'Deszcz / zła pogoda' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Pokaż propozycję' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Zobacz PRO' }));
    // One bottom sheet, the PRO paywall (a Modal) inside it: iOS cannot show two sibling modals.
    expect(sheets()).toHaveLength(1);
    expect(within(sheets()[0]!).getByRole('header', { name: 'Travelo PRO', includeHiddenElements: true })).toBeTruthy();
    expect(within(sheets()[0]!).getByRole('header', { name: 'Przebuduj resztę dnia', includeHiddenElements: true })).toBeTruthy();
  });

  it('a lock with no sheet open puts the PRO sheet at the screen root', async () => {
    await openToday();
    await fireEvent.press(screen.getByRole('button', { name: LOCKED }));
    expect(await screen.findByRole('header', { name: 'Travelo PRO' })).toBeTruthy();
    // The paywall is a Modal of its own, not a bottom sheet.
    expect(screen.queryAllByTestId('bottom-sheet', { includeHiddenElements: true })).toHaveLength(0);
  });

  it('pro_required while making the first plan opens the PRO sheet', async () => {
    jest.mocked(generateAppTripPlan).mockRejectedValue(new TripPlanCallError('pro_required', 'x'));
    await ownerReady();
    await fireEvent.press(button('Ułóż plan z AI'));
    await fireEvent.press(button('stub-submit'));
    expect(await screen.findByRole('header', { name: 'Travelo PRO' })).toBeTruthy();
  });

  it('after the purchase the lock is gone and the action opens', async () => {
    jest.mocked(unlockAppTrip).mockResolvedValueOnce('no_purchase').mockResolvedValueOnce('unlocked');
    await openToday();
    await fireEvent.press(screen.getByRole('button', { name: LOCKED }));
    await fireEvent.press(await screen.findByRole('radio', { name: /^Jednorazowo/ }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Kontynuuj', busy: false }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Gotowe' }));
    await waitFor(() => expect(screen.queryByRole('header', { name: 'PRO odblokowane' })).toBeNull());
    expect(screen.queryByRole('button', { name: LOCKED })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: OPEN }));
    expect(await screen.findByText('Zmienimy: popołudnie i wieczór')).toBeTruthy();
  });

  it('closes the PRO sheet by itself when a subscription turns the trip PRO', async () => {
    await openToday();
    await fireEvent.press(screen.getByRole('button', { name: LOCKED }));
    await screen.findByRole('header', { name: 'Travelo PRO' });
    mockPro = true;
    // The status hook is mocked, so a blip in the connection re-renders the screen with the new answer.
    await act(async () => setNetwork({ isConnected: false, isInternetReachable: false }));
    await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Travelo PRO' })).toBeNull());
  });
});
