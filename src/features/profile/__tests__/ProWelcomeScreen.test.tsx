import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { ProWelcomeScreen } from '../ProWelcomeScreen';

let mockScheme = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 47, left: 0, right: 0, bottom: 34 }),
}));

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

// Opened on top of a home screen, so going back is observable as the path.
async function setup() {
  const rendered = await renderRouter({ _layout: Layout, index: () => <Text>home</Text>, 'pro-welcome': ProWelcomeScreen });
  await act(async () => router.push('/pro-welcome'));
  return rendered;
}
const done = () => screen.getByRole('button', { name: 'Super!' });
const hidden = { includeHiddenElements: true };
const parts = ['pro-welcome-art', 'pro-welcome-title', 'pro-welcome-body', 'pro-welcome-action'] as const;
const { duration, delays } = tokens.motion.welcomeRevealed;

const look = (testID: (typeof parts)[number]) => {
  const flat = StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style);
  const transform = flat.transform as { translateY: number }[] | undefined;
  return { opacity: flat.opacity as number, translateY: transform?.find((entry) => 'translateY' in entry)?.translateY };
};

beforeEach(async () => {
  mockScheme = 'light';
  await i18n.changeLanguage('pl');
});

describe('ProWelcomeScreen (premium-welcome-screen step 1)', () => {
  it('shows the title as a header, the body and "Super!" (PL), on the canvas', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Witaj w Travelo PRO' })).toBeTruthy();
    expect(screen.getByText('Dziękujemy, że wspierasz Travelo. Twoja subskrypcja jest już aktywna.')).toBeTruthy();
    expect(done()).toBeEnabled();
    expect(screen.getByTestId('pro-welcome-screen')).toHaveStyle({ backgroundColor: lightTheme.background });
  });

  it('speaks English on an English phone', async () => {
    await i18n.changeLanguage('en');
    await setup();
    expect(screen.getByRole('header', { name: 'Welcome to Travelo PRO' })).toBeTruthy();
    expect(screen.getByText('Thanks for supporting Travelo. Your subscription is now active.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Great!' })).toBeTruthy();
  });

  it.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ] as const)('%s: Alpine look, PRO art in solid brand green (D8)', async (mode, theme) => {
    mockScheme = mode;
    await setup();
    expect(screen.getByTestId('pro-welcome-screen')).toHaveStyle({ backgroundColor: theme.background });
    expect(screen.getByTestId('pro-welcome-art', hidden)).toHaveStyle({ backgroundColor: theme.primary });
    expect(screen.getByRole('header', { name: 'Witaj w Travelo PRO' })).toHaveStyle({ ...tokens.typography.scale.display, color: theme.textPrimary });
    expect(screen.getByText(/Dziękujemy/)).toHaveStyle({ ...tokens.typography.scale.bodyLarge, color: theme.textSecondary });
  });

  it('"Super!" goes back', async () => {
    const rendered = await setup();
    expect(rendered.getPathname()).toBe('/pro-welcome');
    await fireEvent.press(done());
    expect(rendered.getPathname()).toBe('/');
  });

  it('hides the art from screen readers', async () => {
    await setup();
    expect(screen.queryByTestId('pro-welcome-art')).toBeNull();
    expect(screen.getByTestId('pro-welcome-art', hidden).props['aria-hidden']).toBe(true);
  });

  it('fills the scroll area, so the art is centred and the button sits at the bottom', async () => {
    await setup();
    expect(StyleSheet.flatten(screen.getByTestId('pro-welcome-column').props.style)).toMatchObject({ flexGrow: 1 });
  });

  it('scrolls when the text is huge', async () => {
    await setup();
    expect(screen.getByTestId('pro-welcome-content').type).toBe('RCTScrollView');
  });

  describe('entrance (useStaggerEntrance, Step 2b)', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('with motion: runs Reanimated useStaggerEntrance with 320 ms duration, welcomeRevealed.delays, and easeOutStrong', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
      const withDelaySpy = jest.spyOn(Reanimated, 'withDelay');
      const bezier = jest.spyOn(Reanimated.Easing, 'bezier');
      await setup();
      await act(async () => {});
      const entranceTimings = withTimingSpy.mock.calls.filter(([, cfg]) => cfg?.duration === duration);
      expect(entranceTimings).toHaveLength(4);
      entranceTimings.forEach(([toValue]) => expect(toValue).toBe(1));
      expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOutStrong);
      expect(withDelaySpy.mock.calls.map(([ms]) => ms)).toEqual([delays[1], delays[2], delays[3]]);
    });

    it('with motion: "Super!" works immediately', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      const rendered = await setup();
      await fireEvent.press(done());
      expect(rendered.getPathname()).toBe('/');
    });

    it('never flashes opacity 0 while reduced motion is still unknown (null)', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
      const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
      const withDelaySpy = jest.spyOn(Reanimated, 'withDelay');
      await setup();
      for (const part of parts) expect(look(part)).toEqual({ opacity: 1, translateY: 0 });
      expect(withTimingSpy.mock.calls.filter(([, cfg]) => cfg?.duration === duration)).toHaveLength(0);
      expect(withDelaySpy).not.toHaveBeenCalled();
    });

    it('with reduced motion: everything is in place at once without animating', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
      const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
      const withDelaySpy = jest.spyOn(Reanimated, 'withDelay');
      await setup();
      await act(async () => {});
      for (const part of parts) expect(look(part)).toEqual({ opacity: 1, translateY: 0 });
      expect(withTimingSpy.mock.calls.filter(([, cfg]) => cfg?.duration === duration)).toHaveLength(0);
      expect(withDelaySpy).not.toHaveBeenCalled();
    });

    it('when reduce motion cannot be read: everything is in place at once without animating', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('no native module'));
      const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
      await setup();
      await act(async () => {});
      for (const part of parts) expect(look(part)).toEqual({ opacity: 1, translateY: 0 });
      expect(withTimingSpy.mock.calls.filter(([, cfg]) => cfg?.duration === duration)).toHaveLength(0);
    });
  });
});
