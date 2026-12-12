import { Stack } from 'expo-router';
import { renderRouter, screen, within } from 'expo-router/testing-library';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type EmitterSubscription,
  type HostInstance,
  type KeyboardEvent,
  type MeasureInWindowOnSuccessCallback,
} from 'react-native';

import { AppProviders } from '@/providers/AppProviders';
import { darkTheme, lightTheme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';
import { mockKeyboard } from '@/test/keyboard';

import { AuthFormScreen, FormError } from '../AuthFormScreen';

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

async function setup(dark: boolean) {
  const form = (
    <AuthFormScreen testID="form" title="Tytuł" hint="Podpowiedź" topInset footer={<FormError testID="form-error" message="Błąd" />}>
      <Text>pole</Text>
    </AuthFormScreen>
  );
  await renderRouter({ _layout: Layout, index: () => (dark ? <DarkThemeScope>{form}</DarkThemeScope> : form) });
}

// The shared frame of the e-mail, code and Discover screens on Alpine tokens (alpine-redesign 23a, R2).
describe.each([
  ['light', false, lightTheme],
  ['dark', true, darkTheme],
] as const)('AuthFormScreen look (%s)', (mode, dark, theme) => {
  it('draws the canvas, heading and hint in the Alpine theme', async () => {
    await setup(dark);
    expect(screen.getByTestId('form')).toHaveStyle({ backgroundColor: theme.background });
    expect(screen.getByTestId('form-top-inset')).toHaveStyle({ height: 47, backgroundColor: theme.background });
    expect(screen.getByRole('header', { name: 'Tytuł' })).toHaveStyle({ ...tokens.typography.scale.h2, color: theme.textPrimary });
    expect(screen.getByText('Podpowiedź')).toHaveStyle({ ...tokens.typography.scale.body, color: theme.textSecondary });
  });

  it('lays out the scroll column and the pinned footer on the Alpine grid', async () => {
    await setup(dark);
    expect(StyleSheet.flatten(screen.getByTestId('form-scroll').props.contentContainerStyle)).toMatchObject({
      maxWidth: tokens.layout.maxContentWidth,
      paddingHorizontal: tokens.layout.screenGutter,
      paddingTop: tokens.spacing[4],
      paddingBottom: tokens.spacing[4],
      gap: tokens.spacing[6],
    });
    expect(screen.getByTestId('form-footer')).toHaveStyle({
      maxWidth: tokens.layout.maxContentWidth,
      paddingTop: tokens.spacing[3],
      paddingBottom: 34 + tokens.spacing[4],
      gap: tokens.spacing[3],
    });
  });

  it('shows a form error as an icon plus body text in the error colour', async () => {
    await setup(dark);
    const error = screen.getByTestId('form-error');
    expect(within(error).getByTestId('form-error-icon', { includeHiddenElements: true }).props).toMatchObject({
      width: tokens.iconography.size.xs,
      stroke: semantic.error[mode],
      strokeWidth: tokens.iconography.strokeWidth,
    });
    expect(within(error).getByText('Błąd')).toHaveStyle({ ...tokens.typography.scale.body, color: semantic.error[mode] });
  });
});

describe('AuthFormScreen keyboard scroll (iOS)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('scrolls a focused field hidden under the keyboard into view above the footer', async () => {
    const listeners: Record<string, ((event: KeyboardEvent) => void)[]> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      const fn = listener as (event: KeyboardEvent) => void;
      (listeners[name] ??= []).push(fn);
      return { remove: () => {} } as EmitterSubscription;
    });
    const viewInWindow = (top: number, height: number): HostInstance => {
      const measureInWindow = (cb: MeasureInWindowOnSuccessCallback) => cb(0, top, 390, height);
      return { measureInWindow } as unknown as HostInstance;
    };
    const scrollTo = jest.mocked(ScrollView.prototype.scrollTo);
    scrollTo.mockClear();

    await setup(false);
    jest.mocked(ScrollView.prototype.getNativeScrollRef).mockReturnValue(viewInWindow(100, 500));
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(viewInWindow(650, 48));

    const event = { endCoordinates: { screenX: 0, screenY: 400, width: 390, height: 300 } } as KeyboardEvent;
    for (const listener of listeners.keyboardDidShow ?? []) listener(event);

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 650 + 48 + tokens.spacing[4] - 600, animated: true });
  });
});

// KAV padding already covers the nav bar while the keyboard is open, so the footer drops the inset then (keyboard-gap step 3).
describe('AuthFormScreen footer inset with the keyboard', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('drops the bottom inset while the keyboard is open and restores it after', async () => {
    const keyboard = mockKeyboard();
    await setup(false);
    expect(screen.getByTestId('form-footer')).toHaveStyle({ paddingBottom: 34 + tokens.spacing[4] });
    await keyboard.showKeyboard();
    expect(screen.getByTestId('form-footer')).toHaveStyle({ paddingBottom: tokens.spacing[4] });
    await keyboard.hideKeyboard();
    expect(screen.getByTestId('form-footer')).toHaveStyle({ paddingBottom: 34 + tokens.spacing[4] });
  });
});
