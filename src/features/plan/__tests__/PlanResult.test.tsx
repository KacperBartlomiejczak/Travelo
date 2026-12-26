import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { PlanResult } from '@/features/plan/PlanResult';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import i18n from '@/i18n';
import type { PlanPersonView } from '@/lib/plan-people-view';
import type { PlaceDetails, PlanPersonRef, TripPlan } from '@/schemas';
import { colors, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const mockWithTiming = jest.fn((toValue: number, _config?: { duration?: number; easing?: unknown }) => toValue);
const mockWithDelay = jest.fn((_delayMs: number, animation: number) => animation);
const mockCancelAnimation = jest.fn();

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
  withDelay: (delayMs: number, animation: number) => mockWithDelay(delayMs, animation),
  cancelAnimation: (value: unknown) => mockCancelAnimation(value),
}));
jest.mock('@/hooks/useReduceMotion');
const mockReduceMotion = jest.mocked(useReduceMotion);

const TRIP_ID = '11111111-1111-4111-8111-111111111111';
const MEMBER = '22222222-2222-4222-8222-222222222222';
const plan: TripPlan = {
  tripId: TRIP_ID,
  model: 'gemini',
  createdAt: '2026-11-14T10:00:00+01:00',
  days: [
    {
      date: '2026-11-20',
      cityIata: 'BCN',
      items: [
        { placeId: 'b', slot: 'evening', reason: 'Tapas night', forPeople: ['owner', MEMBER] },
        { placeId: 'a', slot: 'morning', reason: 'Great views', forPeople: ['owner'] },
        { placeId: 'gone', slot: 'evening', reason: 'Lost one', forPeople: ['owner'] },
      ],
    },
    { date: '2026-11-21', cityIata: 'GRO', items: [{ placeId: 'a', slot: 'afternoon', reason: 'Again', forPeople: ['owner'] }] },
    { date: '2026-11-22', cityIata: 'GRO', items: [] },
  ],
};
const places: Record<string, PlaceDetails> = {
  a: { placeId: 'a', name: 'Park Guell', address: 'Carrer d’Olot', googleMapsUri: 'https://maps.google.com/?cid=1', websiteUri: null, location: null },
  b: { placeId: 'b', name: 'Bar Pinotxo', address: null, googleMapsUri: 'https://maps.google.com/?cid=2', websiteUri: null, location: null },
};
const manyItems: TripPlan = {
  ...plan,
  days: [{ ...plan.days[1], items: Array.from({ length: 8 }, () => plan.days[1].items[0]) }],
};
const cityName = (iata: string) => ({ BCN: 'Barcelona', GRO: 'Girona' })[iata] ?? iata;
const people: Record<string, PlanPersonView> = {
  owner: { key: 'owner', name: 'Kasia', photoUri: 'https://example.com/me.jpg' },
  [MEMBER]: { key: MEMBER, name: 'Ola' },
};
const resolvePeople = (refs: readonly PlanPersonRef[]) => refs.flatMap((r) => (people[r] ? [people[r]] : []));

beforeEach(async () => {
  await i18n.changeLanguage('pl');
  mockReduceMotion.mockReturnValue(false);
  mockWithTiming.mockClear();
  mockWithDelay.mockClear();
  mockCancelAnimation.mockClear();
});
afterEach(() => jest.restoreAllMocks());

const setup = async (canRegenerate = true, today = '2026-01-01', p: TripPlan = plan) => {
  const onRegenerate = jest.fn();
  await render(
    <PlanResult
      plan={p}
      places={places}
      cityName={cityName}
      resolvePeople={resolvePeople}
      today={today}
      onRegenerate={onRegenerate}
      canRegenerate={canRegenerate}
    />,
  );
  return { onRegenerate };
};

describe('PlanResult', () => {
  it('renders no empty text for an item without a reason', async () => {
    const noReason: TripPlan = { ...plan, days: [{ ...plan.days[1], items: [{ ...plan.days[1].items[0], reason: '' }] }] };
    await setup(true, '2026-01-01', noReason);
    expect(screen.getByText('Park Guell')).toBeOnTheScreen();
    expect(screen.queryAllByText('')).toHaveLength(0);
  });

  // friends-edit step 7 (H): the only person of an item was removed from the trip, so nobody resolves.
  it('renders an item whose only person is no longer in the trip, with its place and reason and no person', async () => {
    const REMOVED = '99999999-9999-4999-8999-999999999999';
    const orphan: TripPlan = { ...plan, days: [{ ...plan.days[1], items: [{ ...plan.days[1].items[0], forPeople: [REMOVED] }] }] };
    await setup(true, '2026-01-01', orphan);
    expect(screen.getByText('Park Guell')).toBeOnTheScreen();
    expect(screen.getByText('Again')).toBeOnTheScreen();
  });

  it('hides a reason that mentions a person id (D31) but keeps the place and a normal reason', async () => {
    const reason = 'Hard Rock Cafe offers live music for P1.';
    const legacy: TripPlan = {
      ...plan,
      days: [{ ...plan.days[0], items: [{ ...plan.days[0].items[1], reason }, plan.days[0].items[0]] }],
    };
    await setup(true, '2026-01-01', legacy);
    expect(screen.queryByText(reason)).not.toBeOnTheScreen();
    expect(screen.getByText('Park Guell')).toBeOnTheScreen();
    expect(screen.getByText('Tapas night')).toBeOnTheScreen();
  });

  it('shows the AI badge, the basis line and the hint (4A, R3)', async () => {
    await setup();
    expect(screen.getByLabelText('Wygenerowane przez AI')).toBeOnTheScreen();
    expect(screen.getByText('Na podstawie zainteresowań podróżnych')).toHaveStyle({
      ...tokens.typography.scale.caption,
      color: colors.light.textSecondary,
    });
    expect(screen.getByText('Sprawdź godziny otwarcia i ceny przed wyjściem.')).toBeOnTheScreen();
  });

  it('draws every item as an AI timeline row with an AI suggestion card (DESIGN §12)', async () => {
    await setup();
    expect(screen.getAllByTestId('timeline-node-ai-ring', { includeHiddenElements: true })).toHaveLength(3);
    expect(screen.getAllByTestId('ai-card-border')).toHaveLength(3);
    expect(screen.queryByTestId('timeline-node-dot', { includeHiddenElements: true })).toBeNull();
  });

  it('shows a chip per day and defaults to day 1 when today is outside the plan', async () => {
    await setup();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.getAllByRole('tab')[0]).toBeSelected();
    expect(screen.getByText('Dzień 1 · 20 lis')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Dzień 1 · pt. 20 lis · Barcelona' })).toBeOnTheScreen();
  });

  it('defaults to today when it is one of the plan days', async () => {
    await setup(true, '2026-11-21');
    expect(screen.getAllByRole('tab')[1]).toBeSelected();
    expect(screen.getByRole('header', { name: 'Dzień 2 · sob. 21 lis · Girona' })).toBeOnTheScreen();
  });

  it('shows the day header as an h3 and the AI suggestion count', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Dzień 1 · pt. 20 lis · Barcelona' })).toHaveStyle({
      ...tokens.typography.scale.h3,
      color: colors.light.textPrimary,
    });
    expect(screen.getByText('3 propozycje AI do przejrzenia')).toBeOnTheScreen();
  });

  it('switches the day when a chip is tapped', async () => {
    await setup();
    expect(screen.queryByText('Again')).toBeNull();
    await fireEvent.press(screen.getAllByRole('tab')[1]);
    expect(screen.getByText('Again')).toBeOnTheScreen();
    expect(screen.queryByText('Great views')).toBeNull();
    expect(screen.getByRole('header', { name: /Girona/ })).toBeOnTheScreen();
  });

  it('orders by slot and puts one section label above each slot', async () => {
    await setup();
    expect(screen.getAllByText('Rano')).toHaveLength(1);
    expect(screen.getAllByText('Wieczór')).toHaveLength(1);
    expect(screen.getByText('Rano')).toHaveStyle({ ...tokens.typography.scale.label, color: colors.light.textSecondary });
    const shown = screen.getAllByText(/Park Guell|Bar Pinotxo|Miejsce niedostępne/).map((n) => n.props.children);
    expect(shown).toEqual(['Park Guell', 'Bar Pinotxo', 'Miejsce niedostępne']);
  });

  it('shows the people of each card as an avatar group', async () => {
    await setup();
    expect(screen.getByLabelText('Wybrane dla: Kasia, Ola')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Wybrane dla: Kasia')).toHaveLength(2);
    expect(screen.getByText('O', { includeHiddenElements: true })).toBeTruthy();
  });

  it('uses the dark roles', async () => {
    await render(
      <DarkThemeScope>
        <PlanResult plan={plan} places={places} cityName={cityName} resolvePeople={resolvePeople} today="2026-01-01" onRegenerate={jest.fn()} canRegenerate />
      </DarkThemeScope>,
    );
    expect(screen.getByRole('header', { name: /Barcelona/ })).toHaveStyle({ color: colors.dark.textPrimary });
    expect(screen.getByText('Rano')).toHaveStyle({ color: colors.dark.textSecondary });
  });

  it('shows a text for a day without places', async () => {
    await setup(true, '2026-11-22');
    expect(screen.getByText('Dzień wolny — odpocznij albo odkrywaj na własną rękę.')).toBeOnTheScreen();
    expect(screen.queryByText('Brak miejsc na ten dzień.')).toBeNull();
  });

  it('shows the free-day text in English', async () => {
    await i18n.changeLanguage('en');
    await setup(true, '2026-11-22');
    expect(screen.getByText('Free day — rest or explore on your own.')).toBeOnTheScreen();
    expect(screen.queryByText('No places for this day.')).toBeNull();
  });

  describe('city of a day found in Google Places', () => {
    const placeDay = (cityPlaceId: string): TripPlan => ({
      ...plan,
      days: [{ date: '2026-11-20', cityPlaceId, items: [plan.days[0].items[1]] }],
    });
    const withCity: Record<string, PlaceDetails> = {
      ...places,
      c1: { placeId: 'c1', name: 'Sitges', address: null, googleMapsUri: 'https://maps.google.com/?cid=9', websiteUri: null, location: null },
    };

    it('uses the name from the place details', async () => {
      await render(
        <PlanResult plan={placeDay('c1')} places={withCity} cityName={cityName} resolvePeople={resolvePeople} today="2026-01-01" onRegenerate={jest.fn()} canRegenerate />,
      );
      expect(screen.getByRole('header', { name: /· Sitges$/ })).toBeOnTheScreen();
    });

    it.each([
      ['pl', 'Miasto niedostępne'],
      ['en', 'City unavailable'],
    ])('falls back when the city details are missing (%s)', async (lang, text) => {
      await i18n.changeLanguage(lang);
      await setup(true, '2026-01-01', placeDay('missing'));
      expect(screen.getByRole('header', { name: new RegExp(`· ${text}$`) })).toBeOnTheScreen();
    });
  });

  it('falls back for a missing place and gives it no maps link', async () => {
    await setup();
    expect(screen.getByText('Miejsce niedostępne')).toBeOnTheScreen();
    expect(screen.getByText('Lost one')).toBeOnTheScreen();
    // a + b have the Maps action, gone does not
    expect(screen.getAllByRole('button', { name: /Otwórz w Mapach Google/ })).toHaveLength(2);
  });

  it('hides the address when it is null', async () => {
    await setup();
    expect(screen.getAllByText('Carrer d’Olot')).toHaveLength(1);
    expect(screen.queryByText('null')).toBeNull();
  });

  it('opens the place in Google Maps', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: /Otwórz w Mapach Google, Park Guell/ }));
    expect(open).toHaveBeenCalledWith('https://maps.google.com/?cid=1');
  });

  it('calls back on regenerate when allowed', async () => {
    const { onRegenerate } = await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Ułóż od zera' }));
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });

  it('hides regenerate when not allowed', async () => {
    await setup(false);
    expect(screen.queryByRole('button', { name: 'Ułóż od zera' })).toBeNull();
  });

  it('does not let a rejected openURL escape', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no maps'));
    await setup();
    await fireEvent.press(screen.getAllByRole('button', { name: /Otwórz w Mapach Google/ })[0]);
    await Promise.resolve();
    expect(open).toHaveBeenCalled(); // an unhandled rejection would fail the run
    expect(await screen.findByText('Nie udało się otworzyć linku. Spróbuj ponownie.')).toBeOnTheScreen();
  });

  describe('entry animation (Step 3b, DESIGN §7.3)', () => {
    const { cardEnterDuration, cardStagger, maxStaggeredCards } = tokens.motion.planGenerated;

    it('initial reveal uses interruptible withTiming + easeOutStrong over 220 ms with 45 ms stagger capped at 6th card (no Keyframe)', async () => {
      const bezier = jest.spyOn(Easing, 'bezier');
      await setup(true, '2026-01-01', manyItems);
      const cardTimings = mockWithTiming.mock.calls.filter(([, cfg]) => cfg?.duration === cardEnterDuration);
      expect(cardTimings).toHaveLength(8);
      cardTimings.forEach(([toValue]) => expect(toValue).toBe(1));
      expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOutStrong);
      expect(bezier).not.toHaveBeenCalledWith(...tokens.motion.easing.easeOut);
      // Cards 1..7 are delayed by min(i, 5) * 45ms; card 0 has no delay.
      const expectedDelays = Array.from({ length: 7 }, (_, idx) => Math.min(idx + 1, maxStaggeredCards - 1) * cardStagger);
      expect(mockWithDelay.mock.calls.map(([ms]) => ms)).toEqual(expectedDelays);
      // No Keyframe entering prop on items.
      expect(screen.getByTestId('plan-result-item-0').props.entering).toBeUndefined();
    });

    it.each([true, null] as const)('skips staggered card entrance when reduceMotion is %s', async (reduced) => {
      mockReduceMotion.mockReturnValue(reduced);
      await setup();
      expect(mockWithTiming.mock.calls.filter(([, cfg]) => cfg?.duration === cardEnterDuration)).toHaveLength(0);
      expect(mockWithDelay).not.toHaveBeenCalled();
    });
  });

  describe('Maps action button (Step 1f / 3b)', () => {
    it('renders the trailing IconButton(ArrowUpRight) with accessible label on each place card', async () => {
      await setup();
      const buttons = screen.getAllByRole('button', { name: /Otwórz w Mapach Google/ });
      expect(buttons).toHaveLength(2);
      expect(screen.getAllByTestId('ai-card-maps-icon', { includeHiddenElements: true })).toHaveLength(2);
    });
  });

  describe('day change (Step 3b)', () => {
    const twoDays: TripPlan = { ...plan, days: [plan.days[1], { ...plan.days[1], date: '2026-11-22' }] };

    it('crossfades the day list over 160 ms (duration.fast) with easeOutStrong instead of re-staggering cards', async () => {
      await setup(true, '2026-01-01', twoDays);
      mockWithTiming.mockClear();
      mockWithDelay.mockClear();
      const bezier = jest.spyOn(Easing, 'bezier');

      await fireEvent.press(screen.getAllByRole('tab')[1]);

      const crossfades = mockWithTiming.mock.calls.filter(([, cfg]) => cfg?.duration === tokens.motion.duration.fast);
      expect(crossfades).toHaveLength(1);
      expect(crossfades[0][0]).toBe(1);
      expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOutStrong);
      // No staggered card entrance replay on day switch.
      expect(mockWithTiming.mock.calls.filter(([, cfg]) => cfg?.duration === tokens.motion.planGenerated.cardEnterDuration)).toHaveLength(0);
      expect(mockWithDelay).not.toHaveBeenCalled();
    });

    it.each([true, null] as const)('switches day instantly without animation when reduceMotion is %s', async (reduced) => {
      mockReduceMotion.mockReturnValue(reduced);
      await setup(true, '2026-01-01', twoDays);
      mockWithTiming.mockClear();
      mockWithDelay.mockClear();

      await fireEvent.press(screen.getAllByRole('tab')[1]);

      expect(mockWithTiming.mock.calls.filter(([, cfg]) => cfg?.duration === tokens.motion.duration.fast)).toHaveLength(0);
      expect(mockWithDelay).not.toHaveBeenCalled();
    });
  });

  it('speaks English', async () => {
    await i18n.changeLanguage('en');
    await setup();
    expect(screen.getByLabelText('Generated by AI')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Day 1 · Fri Nov 20 · Barcelona' })).toBeOnTheScreen();
    expect(screen.getByText("From the travellers' interests")).toBeOnTheScreen();
    expect(screen.getByText('3 AI suggestions to review')).toBeOnTheScreen();
    expect(screen.getByText('Morning')).toBeOnTheScreen();
    expect(screen.getByText('Place unavailable')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Start over' })).toBeOnTheScreen();
  });
});

describe('PlanResult scroll under the Plan tab fade (D55)', () => {
  it('extends its scroll area up into the parent top padding and keeps the first item in place with content padding', async () => {
    await setup();
    const scroll = screen.getByTestId('plan-result-scroll');
    expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({ marginTop: -tokens.spacing[4] });
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({ paddingTop: tokens.spacing[4] });
  });
});

describe('replan entry (day-replan step 8a)', () => {
  const nearbyCityPlaces: Record<string, PlaceDetails> = {
    ...places,
    c1: { placeId: 'c1', name: 'Sitges', address: null, googleMapsUri: 'https://maps.google.com/?cid=9', websiteUri: null, location: null },
  };
  const nearbyCityPlan: TripPlan = {
    ...plan,
    days: [{ date: '2026-11-20', cityPlaceId: 'c1', items: [plan.days[0].items[1]] }, plan.days[1]],
  };

  const renderReplan = async (isPro: boolean, today = '2026-11-20', isOffline = false, p: TripPlan = plan) => {
    const onOpenReplan = jest.fn();
    const onUpgrade = jest.fn();
    await render(
      <PlanResult
        plan={p}
        places={nearbyCityPlaces}
        cityName={cityName}
        resolvePeople={resolvePeople}
        today={today}
        onRegenerate={jest.fn()}
        canRegenerate
        isPro={isPro}
        onOpenReplan={onOpenReplan}
        onUpgrade={onUpgrade}
        isOffline={isOffline}
      />,
    );
    return { onOpenReplan, onUpgrade };
  };

  it('shows the button when the selected day is today', async () => {
    await renderReplan(true);
    expect(screen.getByRole('button', { name: 'Przebuduj resztę dnia' })).toBeTruthy();
    expect(screen.queryByTestId('pro-badge', { includeHiddenElements: true })).toBeNull();
  });

  it('hides the button for another day', async () => {
    await renderReplan(true, '2026-01-01');
    expect(screen.queryByRole('button', { name: 'Przebuduj resztę dnia' })).toBeNull();
  });

  it('hides the replan button and shows a localized notice when today is a nearby city (cityPlaceId)', async () => {
    await renderReplan(true, '2026-11-20', false, nearbyCityPlan);
    expect(screen.queryByRole('button', { name: /Przebuduj resztę dnia/ })).toBeNull();
    expect(screen.queryByTestId('pro-badge', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText('Zmiana planu dnia nie jest jeszcze dostępna dla pobliskich miast.')).toHaveStyle({
      ...tokens.typography.scale.caption,
      color: colors.light.textSecondary,
    });
  });

  it('shows the nearby-city replan notice in English and without PRO badge when not PRO', async () => {
    await i18n.changeLanguage('en');
    await renderReplan(false, '2026-11-20', false, nearbyCityPlan);
    expect(screen.queryByRole('button', { name: /Rebuild the rest of today/ })).toBeNull();
    expect(screen.queryByTestId('pro-badge', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText("Day replanning isn't available for nearby cities yet.")).toBeOnTheScreen();
  });

  it('does not show the nearby-city notice on a non-today cityPlaceId day', async () => {
    await renderReplan(true, '2026-01-01', false, nearbyCityPlan);
    expect(screen.queryByRole('button', { name: /Przebuduj resztę dnia/ })).toBeNull();
    expect(screen.queryByText('Zmiana planu dnia nie jest jeszcze dostępna dla pobliskich miast.')).toBeNull();
  });

  it('PRO: tap opens the replan', async () => {
    const { onOpenReplan, onUpgrade } = await renderReplan(true);
    fireEvent.press(screen.getByRole('button', { name: 'Przebuduj resztę dnia' }));
    expect(onOpenReplan).toHaveBeenCalledTimes(1);
    expect(onUpgrade).not.toHaveBeenCalled();
  });

  it('not PRO: shows the PRO badge and tap goes to upgrade', async () => {
    const { onOpenReplan, onUpgrade } = await renderReplan(false);
    // Visible, but hidden from screen readers: the button label already says PRO.
    expect(screen.getByTestId('pro-badge', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('pro-badge')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Przebuduj resztę dnia, funkcja PRO' }));
    expect(onUpgrade).toHaveBeenCalledTimes(1);
    expect(onOpenReplan).not.toHaveBeenCalled();
  });

  describe('day actions group', () => {
    const group = () => screen.getByTestId('day-action-group');
    const names = () => within(group()).getAllByRole('button').map((b) => b.props.accessibilityLabel);
    const renderDay = async ({ today = '2026-11-20', isPro = false, isOffline = false, adjust = true, replan = true } = {}) => {
      const onOpen = jest.fn();
      const onUpgrade = jest.fn();
      await render(
        <PlanResult
          plan={plan}
          places={places}
          cityName={cityName}
          resolvePeople={resolvePeople}
          today={today}
          onRegenerate={jest.fn()}
          canRegenerate
          isPro={isPro}
          isOffline={isOffline}
          onOpenReplan={replan ? jest.fn() : undefined}
          onUpgrade={onUpgrade}
          adjust={adjust ? { onOpen, locked: !isPro } : undefined}
        />,
      );
      return { onOpen, onUpgrade };
    };

    it('holds two full-width rows on one surface, each at least 48 dp, with the badge inside', async () => {
      const { onOpen, onUpgrade } = await renderDay();
      expect(names()).toEqual(['Dostosuj dzień 1, funkcja PRO', 'Przebuduj resztę dnia, funkcja PRO']);
      expect(group()).toHaveStyle({ backgroundColor: colors.light.surfaceSecondary, borderRadius: tokens.components.card.radius });
      expect(within(group()).getAllByTestId('day-action-divider')).toHaveLength(1);
      for (const row of within(group()).getAllByTestId('day-action-row')) {
        expect(row).toHaveStyle({ minHeight: tokens.components.listRow.minHeight });
        expect(within(row).getByTestId('pro-badge', { includeHiddenElements: true })).toBeTruthy();
      }
      expect(screen.queryByTestId('pro-badge')).toBeNull();
      expect(within(group()).getByText('Dostosuj dzień')).toHaveStyle({ color: colors.light.textPrimary });
      await fireEvent.press(within(group()).getByRole('button', { name: /^Dostosuj/ }));
      expect(onOpen).toHaveBeenCalledWith({ kind: 'day', date: '2026-11-20' });
      await fireEvent.press(within(group()).getByRole('button', { name: /^Przebuduj/ }));
      expect(onUpgrade).toHaveBeenCalledTimes(1);
    });

    it('gives each row one trailing slot: the badge, or else the Settings arrow', async () => {
      await renderDay();
      expect(screen.queryByTestId('day-action-arrow', { includeHiddenElements: true })).toBeNull();
      await screen.unmount();
      await renderDay({ isPro: true });
      expect(within(group()).getAllByTestId('day-action-arrow', { includeHiddenElements: true })).toHaveLength(2);
      expect(screen.queryByTestId('day-action-arrow')).toBeNull();
      expect(within(group()).getAllByTestId('day-action-arrow', { includeHiddenElements: true })[0]).toHaveStyle({
        width: tokens.spacing[8],
        height: tokens.spacing[8],
        borderRadius: tokens.radii.pill,
        backgroundColor: colors.light.surface,
      });
    });

    it('lines "Start over" up with the text above it', async () => {
      await renderDay();
      expect(screen.getByRole('button', { name: i18n.t('plan.result.regenerate') })).toHaveStyle({ paddingLeft: 0 });
    });

    it('has no badge with PRO', async () => {
      await renderDay({ isPro: true });
      expect(names()).toEqual(['Dostosuj dzień 1', 'Przebuduj resztę dnia']);
      expect(within(group()).queryByTestId('pro-badge', { includeHiddenElements: true })).toBeNull();
    });

    it.each([
      ['another day', { today: '2026-01-01' }, 'Dostosuj dzień 1, funkcja PRO'],
      ['no adjust', { adjust: false }, 'Przebuduj resztę dnia, funkcja PRO'],
    ])('is a single row without a divider: %s', async (_, options, name) => {
      await renderDay(options);
      expect(names()).toEqual([name]);
      expect(within(group()).queryByTestId('day-action-divider')).toBeNull();
    });

    it('draws nothing without an action', async () => {
      await renderDay({ adjust: false, replan: false });
      expect(screen.queryByTestId('day-action-group')).toBeNull();
    });

    it('disables the replan row offline without PRO', async () => {
      await renderDay({ isOffline: true });
      expect(names()).toEqual(['Przebuduj resztę dnia, funkcja PRO']);
      expect(within(group()).getByRole('button')).toBeDisabled();
    });
  });

  it('not PRO and offline: the button is disabled, like the PRO banner in Settings', async () => {
    const { onUpgrade } = await renderReplan(false, '2026-11-20', true);
    const button = screen.getByRole('button', { name: 'Przebuduj resztę dnia, funkcja PRO' });
    expect(button).toBeDisabled();
    fireEvent.press(button);
    expect(onUpgrade).not.toHaveBeenCalled();
  });

  it('PRO and offline: the button still opens the sheet (it shows its own offline state)', async () => {
    const { onOpenReplan } = await renderReplan(true, '2026-11-20', true);
    fireEvent.press(screen.getByRole('button', { name: 'Przebuduj resztę dnia' }));
    expect(onOpenReplan).toHaveBeenCalledTimes(1);
  });
});

describe('PlanResult match line (plan-offline step 4c)', () => {
  const match = { group: 'food' as const, count: 3, total: 4 };
  const withItem = (extra: { reason?: string; match?: typeof match }): TripPlan => ({
    ...plan,
    days: [{ ...plan.days[1], items: [{ ...plan.days[1].items[0], ...extra }] }],
  });

  it('shows the line above the AI reason', async () => {
    await setup(true, '2026-01-01', withItem({ match }));
    const texts = screen.getAllByText(/^(3 z 4 osób lubi jedzenie|Again)$/).map((n) => n.props.children);
    expect(texts).toEqual(['3 z 4 osób lubi jedzenie', 'Again']);
  });

  it.each(['', 'Great for P1.'])('keeps the line when the reason is not shown (%j)', async (reason) => {
    await setup(true, '2026-01-01', withItem({ match, reason }));
    expect(screen.getByText('3 z 4 osób lubi jedzenie')).toBeOnTheScreen();
  });

  it('has no line for an older plan without the field', async () => {
    await setup(true, '2026-01-01', withItem({}));
    expect(screen.getByText('Again')).toBeOnTheScreen();
    expect(screen.queryByText(/lubi|Lubisz/)).toBeNull();
  });

  it('shows the line on a numbered offline card', async () => {
    await render(
      <PlanResult plan={withItem({ match })} places={{}} unnamed cityName={cityName} resolvePeople={resolvePeople} today="2026-01-01" onRegenerate={jest.fn()} canRegenerate />,
    );
    expect(screen.getByText(i18n.t('plan.result.placeNumber', { n: 1 }))).toBeOnTheScreen();
    expect(screen.getByText('3 z 4 osób lubi jedzenie')).toBeOnTheScreen();
  });
});

describe('PlanResult avatar label (plan-offline step 4c)', () => {
  it('labels the avatars of each day card', async () => {
    await setup();
    expect(screen.getAllByText('Wybrane dla', { includeHiddenElements: true })).toHaveLength(3);
  });
});

describe('PlanResult continuous rail', () => {
  const three: TripPlan = {
    ...plan,
    days: [
      {
        date: '2026-11-20',
        cityIata: 'BCN',
        items: [
          { placeId: 'a', slot: 'morning', reason: 'r', forPeople: ['owner'] },
          { placeId: 'b', slot: 'afternoon', reason: 'r', forPeople: ['owner'] },
          { placeId: 'a', slot: 'afternoon', reason: 'r', forPeople: ['owner'] },
          { placeId: 'b', slot: 'evening', reason: 'r', forPeople: ['owner'] },
        ],
      },
    ],
  };
  const hidden = { includeHiddenElements: true } as const;

  it('draws the rail through slot headings 2 and 3 only, and above every node but the first', async () => {
    await setup(true, '2026-01-01', three);
    expect(screen.getAllByTestId('slot-heading', hidden)).toHaveLength(3);
    expect(screen.getAllByTestId('slot-heading-rail', hidden)).toHaveLength(2);
    const [first] = screen.getAllByTestId('slot-heading', hidden);
    expect(within(first).queryByTestId('slot-heading-rail', hidden)).toBeNull();
    expect(screen.getAllByTestId('timeline-rail-above', hidden)).toHaveLength(3);
    // no rail below the last row: 4 rows, 3 rails
    expect(screen.getAllByTestId('timeline-rail', hidden)).toHaveLength(3);
  });

  it('enters each slot heading together with the first card of its slot', async () => {
    await setup(true, '2026-01-01', three);
    const headingsIn = (i: number) => within(screen.getByTestId(`plan-result-item-${i}`, hidden)).queryAllByTestId('slot-heading', hidden);
    expect([0, 1, 2, 3].map((i) => headingsIn(i).length)).toEqual([1, 1, 0, 1]);
  });
});
