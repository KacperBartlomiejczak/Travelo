import { isHiddenFromAccessibility } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import i18n from '@/i18n';
import { AppProviders } from '@/providers/AppProviders';
import { setNetwork } from '@/test/mock-network';
import { darkTheme, lightTheme } from '@/theme/theme';
import { imageScrims, neutral, tokens } from '@/theme/tokens';

import { WelcomeScreen } from '../WelcomeScreen';

// The device is light: the welcome screen must be dark anyway (D5).
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => 'light' }));

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 47, left: 0, right: 0, bottom: 34 }),
}));

// The style the welcome screen last gave the status bar.
let mockStatusBarStyle: string | undefined;
jest.mock('expo-status-bar', () => ({
  StatusBar: ({ style }: { style?: string }) => {
    mockStatusBarStyle = style;
    return null;
  },
}));

// Jest turns every image into the number 1, so the Bali files are stood in by distinct objects.
jest.mock('../../../../assets/covers/bali.jpg', () => ({ uri: 'bundled/bali.jpg' }));
jest.mock('../../../../assets/covers/bali_thumb.jpg', () => ({ uri: 'bundled/bali_thumb.jpg' }));

jest.mock('@/data/app-auth', () => ({ appAuth: { signInWithProvider: jest.fn(async () => 'cancelled') } }));

function Layout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}

async function setup() {
  const rendered = await renderRouter({ _layout: Layout, index: WelcomeScreen, email: () => <Text>email screen</Text> });
  return { getPathname: () => rendered.getPathname() };
}

const signInButton = () => screen.getByRole('button', { name: 'Zaloguj się' });
const hidden = { includeHiddenElements: true };

beforeEach(async () => {
  mockWidth = 390;
  mockStatusBarStyle = undefined;
  await i18n.changeLanguage('pl');
});

describe('WelcomeScreen (auth-onboarding D5, D6, P4, P5, P6)', () => {
  it('shows the title as a header, the sentence and "Zaloguj się" (PL)', async () => {
    await setup();
    expect(screen.getByRole('header', { name: 'Witaj w Travelo' })).toBeTruthy();
    expect(screen.getByText('Zaplanuj wyjazd dla całej ekipy — loty, budżet i dni w jednym miejscu.')).toBeTruthy();
    expect(signInButton()).toBeEnabled();
  });

  it('speaks English on an English phone', async () => {
    await i18n.changeLanguage('en');
    await setup();
    expect(screen.getByRole('header', { name: 'Welcome to Travelo' })).toBeTruthy();
    expect(screen.getByText('Plan a trip for the whole crew — flights, budget and days in one place.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it('is always dark: ink background, light text, the dark primary button, a light status bar', async () => {
    await setup();
    expect(screen.getByTestId('welcome-screen')).toHaveStyle({ backgroundColor: darkTheme.background });
    expect(screen.getByText('Witaj w Travelo')).toHaveStyle({ ...tokens.typography.scale.display, color: neutral[0] });
    expect(screen.getByText(/Zaplanuj wyjazd/)).toHaveStyle({ ...tokens.typography.scale.bodyLarge, color: neutral[0] });
    expect(signInButton()).toHaveStyle({ backgroundColor: darkTheme.primary });
    expect(signInButton()).not.toHaveStyle({ backgroundColor: lightTheme.primary });
    expect(mockStatusBarStyle).toBe('light');
  });

  it('uses the Bali cover full screen, hidden from screen readers, fading into ink with the hero token', async () => {
    await setup();
    expect(screen.queryByTestId('welcome-photo')).toBeNull(); // not reachable for screen readers
    expect(screen.getByTestId('welcome-photo', hidden).props['aria-hidden']).toBe(true);
    const image = screen.getByTestId('welcome-image', hidden);
    expect(image.props.source).toEqual([{ uri: 'bundled/bali.jpg' }]); // expo-image normalises to a list
    expect(image).toHaveStyle({ backgroundColor: darkTheme.background });
  });

  it('covers the photo with the Alpine hero scrim, like the trip hero, with no separate dim (Kacper, 23a Q1/Q2)', async () => {
    await setup();
    const scrim = screen.getByTestId('welcome-scrim', hidden);
    expect(scrim.props.locations).toEqual(imageScrims.hero.locations);
    expect(scrim.props.colors).toHaveLength(imageScrims.hero.colors.length);
    expect(scrim).toHaveStyle(StyleSheet.flatten(StyleSheet.absoluteFill));
    expect(screen.queryByTestId('welcome-dim', hidden)).toBeNull();
    expect(screen.queryByTestId('welcome-gradient', hidden)).toBeNull();
    const json = JSON.stringify(screen.toJSON());
    expect(json.indexOf('"welcome-image"')).toBeLessThan(json.indexOf('"welcome-scrim"'));
    // The scrim sits inside the photo layer, so screen readers skip it.
    expect(screen.queryByTestId('welcome-scrim')).toBeNull();
  });

  it('puts the content in the thumb zone: at the bottom, above the safe area, 560dp wide at most, 20dp from the sides', async () => {
    await setup();
    const container = StyleSheet.flatten(screen.getByTestId('welcome-content').props.contentContainerStyle);
    expect(container).toMatchObject({ flexGrow: 1, justifyContent: 'flex-end' });
    const column = screen.getByTestId('welcome-column');
    expect(column).toHaveStyle({
      maxWidth: tokens.layout.maxContentWidth,
      paddingHorizontal: tokens.spacing[5],
      paddingBottom: 34 + tokens.spacing[4],
      gap: tokens.spacing[4],
    });
  });

  it.each([340, 359])('uses 16dp side padding below the 360dp compact breakpoint: %s', async (width) => {
    mockWidth = width;
    await setup();
    expect(screen.getByTestId('welcome-column')).toHaveStyle({ paddingHorizontal: tokens.spacing[4] });
  });

  it('reads title, sentence, then the button (focus order follows the visual order)', async () => {
    await setup();
    const json = JSON.stringify(screen.toJSON());
    const order = ['Witaj w Travelo', 'Zaplanuj wyjazd', '"Zaloguj się"'].map((text) => json.indexOf(text));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('"Zaloguj się" opens the sign-in sheet with the three options', async () => {
    await setup();
    expect(screen.queryByTestId('sign-in-options')).toBeNull();

    await fireEvent.press(signInButton());

    const sheet = await screen.findByTestId('bottom-sheet');
    expect(within(sheet).getByRole('header', { name: 'Zaloguj się' })).toBeTruthy();
    expect(within(sheet).getAllByRole('button').filter((b) => /Kontynuuj/.test(String(b.props.accessibilityLabel)))).toHaveLength(3);
    // Inside the dark scope, so the sheet is dark too.
    expect(sheet).toHaveStyle({ backgroundColor: darkTheme.surfaceElevated });
  });

  it('closing the sheet keeps SignInSheet mounted so BottomSheet plays its 180ms exit animation, and it opens again afresh', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
    await setup();
    await fireEvent.press(signInButton());
    await screen.findByTestId('bottom-sheet');

    withTimingSpy.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.queryByTestId('bottom-sheet')).toBeNull());
    expect(withTimingSpy).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ duration: tokens.motion.sheet.close }),
      expect.any(Function),
    );
    expect(screen.getByRole('header', { name: 'Witaj w Travelo' })).toBeTruthy();

    await fireEvent.press(signInButton());
    expect(await screen.findByTestId('bottom-sheet')).toBeTruthy();
    jest.restoreAllMocks();
  });

  it('the e-mail option leaves for the e-mail screen and the status bar follows that screen explicitly (D32)', async () => {
    const { getPathname } = await setup();
    await fireEvent.press(signInButton());
    await fireEvent.press(await screen.findByRole('button', { name: 'Kontynuuj z e-mailem' }));

    await waitFor(() => expect(getPathname()).toBe('/email'));
    await waitFor(() => expect(mockStatusBarStyle).toBe('dark'));
    expect(screen.queryByTestId('bottom-sheet')).toBeNull();
  });

  describe('offline (P4)', () => {
    it('shows the banner above a disabled button', async () => {
      setNetwork({ isConnected: false, isInternetReachable: false });
      await setup();

      expect(screen.getByTestId('offline-banner')).toBeTruthy();
      expect(signInButton()).toBeDisabled();
      const json = JSON.stringify(screen.toJSON());
      expect(json.indexOf('offline-banner')).toBeLessThan(json.indexOf('"Zaloguj się"'));
      await fireEvent.press(signInButton());
      expect(screen.queryByTestId('bottom-sheet')).toBeNull();
    });

    it('has no banner online, and the button works again when the connection returns', async () => {
      setNetwork({ isConnected: false, isInternetReachable: false });
      await setup();
      await act(async () => setNetwork({ isConnected: true, isInternetReachable: true }));
      expect(screen.queryByTestId('offline-banner')).toBeNull();
      expect(signInButton()).toBeEnabled();
    });
  });

  describe('entrance animation (useStaggerEntrance, Step 2b)', () => {
    const { duration, delays, offsetY } = tokens.motion.welcomeRevealed;
    const parts = ['welcome-title', 'welcome-body', 'welcome-action'] as const;

    const look = (testID: (typeof parts)[number]) => {
      const flat = StyleSheet.flatten(screen.getByTestId(testID).props.style);
      const transform = flat.transform as { translateY: number }[] | undefined;
      return { opacity: flat.opacity as number, translateY: transform?.find((entry) => 'translateY' in entry)?.translateY };
    };

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('uses the welcomeRevealed tokens: 320 ms duration, [0, 50, 90, 120] delays, 16 dp offsetY', () => {
      expect(duration).toBe(320);
      expect(delays).toEqual([0, 50, 90, 120]);
      expect(offsetY).toBe(16);
    });

    describe('without reduced motion', () => {
      beforeEach(() => {
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      });

      it('runs Reanimated useStaggerEntrance with 320 ms duration, welcomeRevealed.delays, and easeOutStrong', async () => {
        const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
        const withDelaySpy = jest.spyOn(Reanimated, 'withDelay');
        const bezier = jest.spyOn(Reanimated.Easing, 'bezier');
        await setup();
        await act(async () => {});
        const entranceTimings = withTimingSpy.mock.calls.filter(([, cfg]) => cfg?.duration === duration);
        expect(entranceTimings).toHaveLength(3);
        entranceTimings.forEach(([toValue]) => expect(toValue).toBe(1));
        expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOutStrong);
        expect(withDelaySpy.mock.calls.map(([ms]) => ms)).toEqual([delays[1], delays[2]]);
      });

      it('"Zaloguj się" works immediately', async () => {
        await setup();
        await fireEvent.press(signInButton());
        expect(await screen.findByTestId('bottom-sheet')).toBeTruthy();
      });

      it('does not animate the offline banner, and the disabled button still does not open the sheet', async () => {
        setNetwork({ isConnected: false, isInternetReachable: false });
        await setup();
        expect(screen.getByTestId('offline-banner')).toBeTruthy();
        expect(StyleSheet.flatten(screen.getByTestId('offline-banner').props.style)?.opacity).not.toBe(0);
        await fireEvent.press(signInButton());
        expect(screen.queryByTestId('bottom-sheet')).toBeNull();
      });
    });

    describe('with reduced motion or unknown preference', () => {
      it('never flashes opacity 0 while reduced motion is still unknown (null)', async () => {
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
        const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
        const withDelaySpy = jest.spyOn(Reanimated, 'withDelay');
        await setup();
        for (const part of parts) expect(look(part)).toEqual({ opacity: 1, translateY: 0 });
        expect(withTimingSpy.mock.calls.filter(([, cfg]) => cfg?.duration === duration)).toHaveLength(0);
        expect(withDelaySpy).not.toHaveBeenCalled();
      });

      it('shows everything in place at once, without any animation, when reduced motion is enabled', async () => {
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
        const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
        const withDelaySpy = jest.spyOn(Reanimated, 'withDelay');
        await setup();
        await act(async () => {});
        for (const part of parts) expect(look(part)).toEqual({ opacity: 1, translateY: 0 });
        expect(withTimingSpy.mock.calls.filter(([, cfg]) => cfg?.duration === duration)).toHaveLength(0);
        expect(withDelaySpy).not.toHaveBeenCalled();
      });

      it('"Zaloguj się" opens the sheet under reduced motion', async () => {
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
        await setup();
        await fireEvent.press(signInButton());
        expect(await screen.findByTestId('bottom-sheet')).toBeTruthy();
      });

      it('shows everything in place, without animating, when the system cannot say whether to reduce motion', async () => {
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('no native module'));
        const withTimingSpy = jest.spyOn(Reanimated, 'withTiming');
        await setup();
        await act(async () => {});
        for (const part of parts) expect(look(part)).toEqual({ opacity: 1, translateY: 0 });
        expect(withTimingSpy.mock.calls.filter(([, cfg]) => cfg?.duration === duration)).toHaveLength(0);
        await fireEvent.press(signInButton());
        expect(await screen.findByTestId('bottom-sheet')).toBeTruthy();
      });

      it('cancels and settles at once when reduce motion switches on while the entrance runs', async () => {
        let setReduceMotion: (enabled: boolean) => void = () => {};
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
        const cancelSpy = jest.spyOn(Reanimated, 'cancelAnimation');
        const addListener = (_event: string, handler: (enabled: boolean) => void) => {
          setReduceMotion = handler;
          return { remove: jest.fn() };
        };
        jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(addListener as unknown as typeof AccessibilityInfo.addEventListener);
        await setup();
        await act(async () => {});
        cancelSpy.mockClear();
        await act(async () => {
          setReduceMotion(true);
        });
        expect(cancelSpy.mock.calls.length).toBeGreaterThanOrEqual(3);
      });
    });

    it('stays dark on a light phone while it animates', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
      await setup();
      await act(async () => {});
      expect(screen.getByTestId('welcome-screen')).toHaveStyle({ backgroundColor: darkTheme.background });
      expect(screen.getByText('Witaj w Travelo')).toHaveStyle({ color: neutral[0] });
    });
  });

  it('scrolls when the text is huge, so nothing is cut off at 200 % font size', async () => {
    await setup();
    const scroll = screen.getByTestId('welcome-content');
    expect(scroll.type).toBe('RCTScrollView');
    expect(scroll.props.alwaysBounceVertical).toBe(false);
    expect(isHiddenFromAccessibility(scroll)).toBe(false);
  });
});
