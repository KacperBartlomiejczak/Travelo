import { Stack } from 'expo-router';
import { act, fireEvent, isHiddenFromAccessibility, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { processColor, StyleSheet } from 'react-native';

import { LOCAL_PROFILE_ID } from '@/data/profile-repository';
import { useCurrentTrip } from '@/hooks/useTrips';
import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import { setAppProfileRepository, repositoryWithProfile } from '@/test/fake-profile-repository';
import { setNetwork } from '@/test/mock-network';
import { colors, tokens } from '@/theme/tokens';

import { PlanScreen } from '../PlanScreen';

const insets = { top: 47, left: 0, right: 0, bottom: 34 };
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 47, left: 0, right: 0, bottom: 34 }),
}));
let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));
const mockPush = jest.fn();
// A real push would persist in the router store into the next tests.
const mockOpenDrawer = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush }),
  useNavigation: () => ({ openDrawer: mockOpenDrawer }),
}));
jest.mock('@/hooks/useTrips');
jest.mock('@/data/app-places', () => ({ fetchAppPlaceRecommendations: jest.fn() }));
jest.mock('@/data/app-plan-adjust', () => ({ fetchAppPlanChangeRequests: jest.fn(() => Promise.resolve([])) }));
jest.mock('@/data/app-trip-plan', () => ({
  generateAppTripPlan: jest.fn(),
  fetchAppTripPlan: jest.fn().mockResolvedValue(null),
  fetchAppPlaceDetails: jest.fn(),
}));

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

const tripData = (destination = 'LIS') => ({ overview: { trip: { id: '00000000-0000-4000-8000-0000000000a1', ownerId: LOCAL_PROFILE_ID, destination, travellerCount: 1 }, members: [] } }) as never;

async function open(trip: Partial<ReturnType<typeof useCurrentTrip>> = { isPending: false, isError: false, data: tripData() }) {
  jest.mocked(useCurrentTrip).mockReturnValue({ isPending: false, isError: false, data: null, ...trip } as never);
  setAppProfileRepository(await repositoryWithProfile());
  await renderRouter({ _layout: Layout, plan: PlanScreen }, { initialUrl: '/plan' });
}

const comingSoon = () => screen.queryByText('Ten ekran pojawi się wkrótce.');
const placeholder = () => screen.queryByTestId('plan-side');
const searchButton = () => screen.queryByRole('button', { name: /Szukaj miejsc|Myślę…/ });
const radio = (name: string) => screen.getByRole('radio', { name });
const clearance = insets.bottom + tokens.components.tabBar.inset + tokens.components.tabBar.pillHeight;
const style = (element: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(element.props.style);

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('PlanScreen without a current trip (D3)', () => {
  const noSwitch = () => {
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByLabelText('Widok ekranu Plan')).toBeNull();
    expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy();
  };
  it('with no trips shows the trips empty state (illustration, copy, create action), no switch, never coming soon (U1b)', async () => {
    await open({ data: null });
    noSwitch();
    expect(comingSoon()).toBeNull();
    expect(screen.getByTestId('trips-empty-illustration', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Czas zaplanować coś dobrego')).toBeTruthy();
    expect(screen.getByText('Dodaj pierwszą podróż i trzymaj plan w jednym miejscu.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: /Utwórz podróż/ }));
    expect(mockPush).toHaveBeenCalledWith('/trips/new');
  });
  it('with no trips has the trips-list menu button that opens the drawer (U1c)', async () => {
    await open({ data: null });
    fireEvent.press(screen.getByRole('button', { name: 'Otwórz listę podróży' }));
    expect(mockOpenDrawer).toHaveBeenCalledTimes(1);
  });
  it('with no trips wraps the empty state in a ScrollView with pill clearance paddingBottom', async () => {
    await open({ data: null });
    const scroll = screen.getByTestId('plan-no-trip-scroll');
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({
      flexGrow: 1,
      paddingBottom: clearance + tokens.layout.scrollBottomExtra,
    });
  });
  it('while loading shows the title and an accessible busy skeleton, never the coming-soon text or a switch', async () => {
    await open({ isPending: true, data: undefined });
    expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy();
    const skeleton = screen.getByTestId('plan-loading-skeleton', { includeHiddenElements: true });
    expect(skeleton.props.accessible).toBe(true);
    expect(skeleton.props.accessibilityLabel).toBe('Wczytuję plan');
    expect(skeleton.props.accessibilityState).toEqual({ busy: true });
    expect(comingSoon()).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
  it('on error shows a centered error with a CircleAlert icon and retry, never the coming-soon text', async () => {
    const refetch = jest.fn();
    await open({ isError: true, data: undefined, refetch } as never);
    expect(screen.getByTestId('plan-error-icon', { includeHiddenElements: true })).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('plan-error').props.style)).toMatchObject({
      alignItems: 'center',
      justifyContent: 'center',
    });
    expect(screen.getByText('Nie udało się wczytać podróży.')).toBeTruthy();
    expect(comingSoon()).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe('PlanScreen (plan-discover-switch D1-D6)', () => {
  it('starts in Plan mode: labelled switch, Plan selected, placeholder shown, no Discover form', async () => {
    await open();
    expect(screen.getByLabelText('Widok ekranu Plan').props.accessibilityRole).toBe('radiogroup');
    expect(radio('Plan')).toBeChecked();
    expect(radio('Odkryj')).not.toBeChecked();
    expect(placeholder()).toBeTruthy();
    expect(searchButton()).toBeNull();
    expect(screen.queryByLabelText('Miasto')).toBeNull();
  });

  it('shows Discover under the switch after tapping Odkryj, and the placeholder is gone', async () => {
    await open();
    await fireEvent.press(radio('Odkryj'));
    expect(radio('Odkryj')).toBeChecked();
    expect(screen.getByLabelText('Miasto')).toBeTruthy();
    expect(searchButton()).toBeTruthy();
    expect(placeholder()).toBeNull();
    expect(radio('Plan')).toBeTruthy();
  });

  it('returns to the placeholder after tapping Plan', async () => {
    await open();
    await fireEvent.press(radio('Odkryj'));
    await fireEvent.press(radio('Plan'));
    expect(radio('Plan')).toBeChecked();
    expect(placeholder()).toBeTruthy();
    expect(searchButton()).toBeNull();
  });

  it('changes nothing when the selected option is tapped again', async () => {
    await open();
    await fireEvent.press(radio('Plan'));
    expect(radio('Plan')).toBeChecked();
    expect(placeholder()).toBeTruthy();
  });

  it('in Discover mode offline shows the banner and disables search', async () => {
    setNetwork({ isConnected: false, isInternetReachable: false });
    await open();
    await fireEvent.press(radio('Odkryj'));
    await waitFor(() => expect(screen.getByTestId('offline-banner')).toBeTruthy());
    expect(searchButton()).toBeDisabled();
  });

  it('keeps the content clear of the floating pill in Plan mode', async () => {
    await open();
    expect(style(screen.getByTestId('plan-content')).paddingBottom).toBeGreaterThanOrEqual(clearance + tokens.layout.scrollBottomExtra);
  });

  it('keeps the Discover content clear of the floating pill', async () => {
    await open();
    await fireEvent.press(radio('Odkryj'));
    expect(StyleSheet.flatten(screen.getByTestId('discover-screen-scroll').props.contentContainerStyle).paddingBottom).toBeGreaterThanOrEqual(clearance + tokens.spacing[4]);
  });

  it('shows the h1 "Plan" header above the switch on the Alpine background (4A)', async () => {
    await open();
    const header = screen.getByRole('header', { name: 'Plan' });
    expect(StyleSheet.flatten(header.props.style)).toMatchObject({ ...tokens.typography.scale.h1, color: colors.light.textPrimary });
    expect(style(screen.getByTestId('plan-screen')).backgroundColor).toBe(colors.light.background);
  });

  it('keeps the switch below the status bar', async () => {
    await open();
    expect(style(screen.getByTestId('plan-screen')).paddingTop).toBeGreaterThanOrEqual(insets.top);
  });

  it('has the new labels in English as well', async () => {
    await i18n.changeLanguage('en');
    await open();
    expect(screen.getByLabelText('Plan screen view').props.accessibilityRole).toBe('radiogroup');
    expect(radio('Discover')).toBeTruthy();
    expect(radio('Plan')).toBeChecked();
  });
});

describe('PlanScreen header follows the switch (D54)', () => {
  it('titles the screen "Odkryj" in Discover without duplicating DiscoverScreen title, and "Plan" back in Plan (pl)', async () => {
    await open();
    await fireEvent.press(radio('Odkryj'));
    expect(screen.getAllByRole('header')).toHaveLength(1);
    expect(screen.getByRole('header', { name: 'Odkryj' })).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Plan' })).toBeNull();
    await fireEvent.press(radio('Plan'));
    expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy();
  });

  it('titles the screen "Discover" in Discover (en)', async () => {
    await i18n.changeLanguage('en');
    await open();
    await fireEvent.press(radio('Discover'));
    expect(screen.getByRole('header', { name: 'Discover' })).toBeTruthy();
  });
});

describe('PlanScreen trip destination in Discover', () => {
  it("prefills Discover with the current trip's destination city", async () => {
    await open({ data: tripData('WAW') });
    await fireEvent.press(radio('Odkryj'));
    expect(screen.getByLabelText('Miasto').props.value).toBe('Warsaw · WAW');
  });
});

describe('PlanScreen while the current trip reloads (D8)', () => {
  const reload = async (trip: Partial<ReturnType<typeof useCurrentTrip>>) => {
    jest.mocked(useCurrentTrip).mockReturnValue({ isPending: false, isError: false, data: null, ...trip } as never);
    // The hook is mocked, so a language change is what re-renders the screen.
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  };

  it('keeps the switch and Discover state while the trip refetches, and after it resolves', async () => {
    await open();
    await fireEvent.press(radio('Odkryj'));
    await fireEvent.changeText(screen.getByLabelText('Miasto'), 'Lisbon');
    await reload({ isPending: true, data: undefined });
    expect(radio('Discover')).toBeChecked();
    expect(screen.getByLabelText('City').props.value).toBe('Lisbon');
    await reload({ data: tripData() });
    expect(radio('Discover')).toBeChecked();
    expect(screen.getByLabelText('City').props.value).toBe('Lisbon');
  });

  it('falls back to the placeholder when the reload finds no trip', async () => {
    await open();
    await reload({ isPending: true, data: undefined });
    expect(screen.getByLabelText('Plan screen view')).toBeTruthy();
    await reload({ data: null });
    expect(screen.queryByLabelText('Plan screen view')).toBeNull();
    expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy();
  });
});

describe('PlanScreen hides header during PlanWizard and PlanGenerating (D31)', () => {
  it('hides the "Plan" heading and "Plan | Discover" switch while PlanWizard is open and restores them on Cancel', async () => {
    await open();
    await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż plan z AI' }));
    expect(screen.getByTestId('plan-wizard')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Plan' })).toBeNull();
    expect(screen.queryByLabelText('Widok ekranu Plan')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.getByRole('header', { name: 'Plan' })).toBeTruthy();
    expect(screen.getByLabelText('Widok ekranu Plan')).toBeTruthy();
  });
});

describe('PlanScreen fade under the switch (D55)', () => {
  const fade = () => screen.queryByTestId('plan-header-fade', { includeHiddenElements: true });
  it.each(['light', 'dark'] as const)('overlays a non-interactive, a11y-hidden background fade in both modes (%s)', async (scheme) => {
    mockScheme = scheme;
    await open();
    for (const mode of ['Plan', 'Odkryj']) {
      await fireEvent.press(radio(mode));
      const el = fade()!;
      expect(el).toBeTruthy();
      expect(el.props.colors[0]).toBe(processColor(colors[scheme].background));
      expect(el.props.colors[1]).toBe(processColor(`${colors[scheme].background}00`));
      expect(el.props.pointerEvents).toBe('none');
      expect(isHiddenFromAccessibility(el)).toBe(true);
      expect(style(el)).toMatchObject({ position: 'absolute', top: 0, height: tokens.spacing[4] });
    }
    mockScheme = 'light';
  });

  it('is absent while the header is hidden (D31)', async () => {
    await open();
    await fireEvent.press(await screen.findByRole('button', { name: 'Ułóż plan z AI' }));
    expect(fade()).toBeNull();
  });
});
