import { isHiddenFromAccessibility } from '@testing-library/react-native';
import { useFonts } from 'expo-font';
import { fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';

import DrawerLayout from '@/app/(drawer)/_layout';
import TabsLayout from '@/app/(drawer)/(tabs)/_layout';
import HomeScreen from '@/app/(drawer)/(tabs)/index';
import RootLayout from '@/app/_layout';
import FlightsStep from '@/app/trips/new/index';
import NewTripLayout from '@/app/trips/new/_layout';
import i18n from '@/i18n';
import { colors, tokens } from '@/theme/tokens';

let mockScheme: 'light' | 'dark' | null = 'light';
let mockWindowWidth = 375;

// The ticket import hook builds the Supabase client, which needs env variables tests do not have.
jest.mock('@/data/supabase', () => ({ supabase: {} }));
// useColorScheme reads Appearance through an internal import, so it is mocked at its module path.
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWindowWidth, height: 812, scale: 2, fontScale: 1 }),
}));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: jest.fn() }));
jest.mocked(useFonts).mockReturnValue([true, null]);

// Waits until the trips have loaded (the screen shows a loading state first).
async function renderTrips() {
  const rendered = await renderRouter({
    _layout: RootLayout,
    '(drawer)/_layout': DrawerLayout,
    '(drawer)/(tabs)/_layout': TabsLayout,
    '(drawer)/(tabs)/index': HomeScreen,
    'trips/new/_layout': NewTripLayout,
    'trips/new/index': FlightsStep,
    discover: () => null,
  });
  await waitFor(() => expect(screen.queryByTestId('trips-loading')).toBeNull());
  return rendered;
}

beforeEach(async () => {
  mockScheme = 'light';
  mockWindowWidth = 375;
  await i18n.changeLanguage('pl');
});

describe('Trips screen — empty state', () => {
  it('shows the Polish title, empty-state copy and create button', async () => {
    await renderTrips();
    expect(screen.getByRole('header', { name: 'Twoje podróże' })).toBeTruthy();
    expect(screen.getByText('Czas zaplanować coś dobrego')).toBeTruthy();
    expect(screen.getByText('Dodaj pierwszą podróż i trzymaj plan w jednym miejscu.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Utwórz podróż' })).toBeTruthy();
  });

  it('shows the English copy', async () => {
    await i18n.changeLanguage('en');
    await renderTrips();
    expect(screen.getByRole('header', { name: 'Your trips' })).toBeTruthy();
    expect(screen.getByText("Time to plan something good")).toBeTruthy();
    expect(screen.getByText('Add your first trip and keep the plan in one place.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create trip' })).toBeTruthy();
  });

  it('opens Discover places from the secondary action under the create button (D16)', async () => {
    const rendered = await renderTrips();
    await fireEvent.press(screen.getByRole('button', { name: 'Odkryj miejsca' }));
    expect(rendered.getPathname()).toBe('/discover');
  });

  it('has the create button and the Discover action next to the menu button (§10.19, trips-drawer P5)', async () => {
    await renderTrips();
    // Within the screen: the side panel's scrim sits beside it (hidden on a device while the panel is closed).
    const buttons = within(screen.getByTestId('trips-screen')).getAllByRole('button').map((button) => button.props.accessibilityLabel);
    expect(buttons).toEqual(['Otwórz listę podróży', 'Utwórz podróż', 'Odkryj miejsca']);
  });

  it('opens the new trip screen when the button is pressed', async () => {
    const rendered = await renderTrips();
    expect(rendered.getPathname()).toBe('/');
    await fireEvent.press(screen.getByRole('button', { name: 'Utwórz podróż' }));
    expect(rendered.getPathname()).toBe('/trips/new');
  });

  it('hides the decorative illustration from screen readers', async () => {
    await renderTrips();
    const illustration = screen.getByTestId('trips-empty-illustration', { includeHiddenElements: true });
    expect(isHiddenFromAccessibility(illustration)).toBe(true);
    // aria-hidden must sit on a React Native View: View.js turns it into the props iOS and Android read
    // (accessibilityElementsHidden / importantForAccessibility). On Svg it never reaches native.
    // Jest mocks View, so that conversion itself can't be observed here.
    expect(illustration.type).toBe('View');
    expect(illustration.props['aria-hidden']).toBe(true);
    const drawing = screen.getByTestId('trips-empty-illustration-svg', { includeHiddenElements: true });
    expect(drawing.props.width).toBe(tokens.components.emptyState.illustrationSize); // §8.20: 96 × 96
  });

  it.each(['light', 'dark'] as const)('sets the Alpine title, heading and description styles in %s (D30, DESIGN §11.2)', async (scheme) => {
    mockScheme = scheme;
    await renderTrips();
    const theme = colors[scheme];
    expect(screen.getByRole('header', { name: 'Twoje podróże' })).toHaveStyle({ ...tokens.typography.scale.h1, color: theme.textPrimary });
    expect(screen.getByText('Czas zaplanować coś dobrego')).toHaveStyle({ ...tokens.typography.scale.h2, color: theme.textPrimary });
    expect(screen.getByText('Dodaj pierwszą podróż i trzymaj plan w jednym miejscu.')).toHaveStyle({ ...tokens.typography.scale.body, color: theme.textSecondary });
  });

  it('uses the light background token in light mode', async () => {
    await renderTrips();
    expect(screen.getByTestId('trips-screen')).toHaveStyle({ backgroundColor: colors.light.background });
  });

  it('uses the dark background token in dark mode', async () => {
    mockScheme = 'dark';
    await renderTrips();
    expect(screen.getByTestId('trips-screen')).toHaveStyle({ backgroundColor: colors.dark.background });
  });

  it('uses the standard 20dp side padding on standard phones', async () => {
    await renderTrips();
    expect(screen.getByTestId('trips-screen')).toHaveStyle({ paddingHorizontal: tokens.layout.screenGutter });
  });

  it('reduces the side padding to 16dp on compact screens (§18)', async () => {
    mockWindowWidth = 320;
    await renderTrips();
    expect(screen.getByTestId('trips-screen')).toHaveStyle({ paddingHorizontal: tokens.layout.compactGutter });
  });
});
