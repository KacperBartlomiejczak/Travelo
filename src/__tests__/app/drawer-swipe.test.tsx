import { useFonts } from 'expo-font';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import TabsLayout from '@/app/(drawer)/(tabs)/_layout';
import ExpensesScreen from '@/app/(drawer)/(tabs)/expenses';
import HomeScreen from '@/app/(drawer)/(tabs)/index';
import PlanScreen from '@/app/(drawer)/(tabs)/plan';
import ProfileScreen from '@/app/(drawer)/(tabs)/profile';
import DrawerLayout from '@/app/(drawer)/_layout';
import RootLayout from '@/app/_layout';
import i18n from '@/i18n';

// Home's weather card never calls the Edge Function in these tests.
jest.mock('@/data/app-weather', () => ({ fetchAppWeather: jest.fn(() => new Promise(() => {})) }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: jest.fn() }));
jest.mocked(useFonts).mockReturnValue([true, null]);

jest.mock('expo-status-bar', () => ({ ...jest.requireActual('expo-status-bar'), StatusBar: () => null }));
jest.mock('@/data/app-places', () => ({ fetchAppPlaceRecommendations: jest.fn() })); // the Plan tab now hosts Discover
jest.mock('@/data/app-plan-adjust', () => ({ fetchAppPlanChangeRequests: jest.fn(() => Promise.resolve([])) }));
jest.mock('@/data/app-trip-plan', () => ({ generateAppTripPlan: jest.fn(), fetchAppTripPlan: jest.fn(), fetchAppPlaceDetails: jest.fn() })); // and the plan side

// The real Drawer, wrapped only to see which options the layout gave it: the edge swipe itself needs a device.
let mockSwipeEnabled: unknown;
jest.mock('expo-router/drawer', () => {
  const actual = jest.requireActual('expo-router/drawer');
  const RealDrawer = actual.Drawer;
  return {
    ...actual,
    // The layout declares its screen (`Drawer.Screen`), so the wrapper keeps the real one.
    Drawer: Object.assign(
      (props: { screenOptions?: { swipeEnabled?: boolean } }) => {
        mockSwipeEnabled = props.screenOptions?.swipeEnabled;
        return <RealDrawer {...props} />;
      },
      { Screen: RealDrawer.Screen },
    ),
  };
});

const ROUTES = {
  _layout: RootLayout,
  '(drawer)/_layout': DrawerLayout,
  '(drawer)/(tabs)/_layout': TabsLayout,
  '(drawer)/(tabs)/index': HomeScreen,
  '(drawer)/(tabs)/expenses': ExpensesScreen,
  '(drawer)/(tabs)/plan': PlanScreen,
  '(drawer)/(tabs)/profile': ProfileScreen,
  'trips/new/index': () => null,
};

beforeEach(async () => {
  mockSwipeEnabled = undefined;
  await i18n.changeLanguage('pl');
});

describe('Side panel only on the home screen (pill-nav-and-dialog R3)', () => {
  it('lets the edge swipe open the panel on "/"', async () => {
    const app = await renderRouter(ROUTES);
    expect(app.getPathname()).toBe('/');
    expect(mockSwipeEnabled).toBe(true);
  });

  it.each(['/expenses', '/plan', '/profile'])('turns the edge swipe off on %s', async (path) => {
    const app = await renderRouter(ROUTES, { initialUrl: path });
    expect(app.getPathname()).toBe(path);
    expect(mockSwipeEnabled).toBe(false);
  });

  it('follows the pill: off after leaving the home screen, on again after coming back', async () => {
    const app = await renderRouter(ROUTES);
    await screen.findByTestId('trips-screen');
    await fireEvent.press(screen.getByRole('tab', { name: 'Wydatki' }));
    await waitFor(() => expect(app.getPathname()).toBe('/expenses'));
    expect(mockSwipeEnabled).toBe(false);
    await fireEvent.press(screen.getByRole('tab', { name: 'Podróż' }));
    await waitFor(() => expect(app.getPathname()).toBe('/'));
    expect(mockSwipeEnabled).toBe(true);
  });
});
