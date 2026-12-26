import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import AuthLayout from '@/app/(auth)/_layout';
import RootLayout from '@/app/_layout';
import NewTripLayout from '@/app/trips/new/_layout';
import i18n from '@/i18n';
import { lightTheme } from '@/theme/theme';
import { layout, typography } from '@/theme/tokens';

// Records what each layout passes to the native stack, so the transitions can be checked without a navigator.
type Options = Record<string, unknown>;
type ScreenOptionsProp = Options | ((props: { route: { params?: Record<string, unknown> } }) => Options);
const mockStacks: Options[] = [];
const mockScreens: Record<string, ScreenOptionsProp> = {};
const mockRouterBack = jest.fn();
const mockRouterReplace = jest.fn();
const mockRouterCanGoBack = jest.fn(() => true);
let mockReduceMotion: boolean | null = false;

jest.mock('expo-router', () => {
  const Stack = ({ screenOptions, children }: { screenOptions?: Options; children?: ReactNode }) => {
    mockStacks.push(screenOptions ?? {});
    return children;
  };
  Stack.Screen = function Screen({ name, options }: { name: string; options?: ScreenOptionsProp }) {
    mockScreens[name] = options ?? {};
    return null;
  };
  Stack.Protected = function Protected({ children }: { children?: ReactNode }) {
    return children;
  };
  return {
    Stack,
    router: {
      back: (...args: unknown[]) => mockRouterBack(...args),
      replace: (...args: unknown[]) => mockRouterReplace(...args),
      canGoBack: () => mockRouterCanGoBack(),
    },
  };
});
jest.mock('expo-router/react-navigation', () => ({ HeaderBackButton: () => null, usePreventRemove: jest.fn() }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock('@/providers/AppProviders', () => ({ AppProviders: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/AnimatedSplash', () => ({ AnimatedSplash: () => null }));
jest.mock('@/features/auth/useGateView', () => ({ useGateView: () => ({ view: 'app', retry: jest.fn() }) }));

const MODALS = ['avatar', 'trips/[tripId]/photos'];

beforeEach(() => {
  mockStacks.length = 0;
  for (const key of Object.keys(mockScreens)) delete mockScreens[key];
});

describe.each([
  ['root', RootLayout],
  ['auth', AuthLayout],
  ['new trip', NewTripLayout],
])('%s stack transitions', (_name, Layout) => {
  it.each([false, null])('slides pushes in from the right (reduce motion %s)', async (reduce) => {
    mockReduceMotion = reduce;
    await render(<Layout />);
    expect(mockStacks.at(-1)).toMatchObject({ animation: 'slide_from_right' });
  });

  it('only fades when reduce motion is on', async () => {
    mockReduceMotion = true;
    await render(<Layout />);
    expect(mockStacks.at(-1)).toMatchObject({ animation: 'fade' });
  });
});

describe('root full-screen modals', () => {
  it.each([false, null])('keep their presentation and slide from the bottom (reduce motion %s)', async (reduce) => {
    mockReduceMotion = reduce;
    await render(<RootLayout />);
    for (const name of MODALS) {
      expect(mockScreens[name]).toMatchObject({ presentation: 'fullScreenModal', animation: 'slide_from_bottom' });
    }
  });

  it('only fade when reduce motion is on', async () => {
    mockReduceMotion = true;
    await render(<RootLayout />);
    for (const name of MODALS) {
      expect(mockScreens[name]).toMatchObject({ presentation: 'fullScreenModal', animation: 'fade' });
    }
  });

  // trip-pro step 6b: PRO's welcome is part of the paywall's own Modal. A route would open under our modal sheets.
  it('has no pro-welcome route', async () => {
    await render(<RootLayout />);
    expect(Object.keys(mockScreens)).not.toContain('pro-welcome');
    expect(Object.keys(mockScreens).length).toBeGreaterThan(0);
  });
});

function resolveOptions(name: string): Options {
  const opt = mockScreens[name];
  return typeof opt === 'function' ? opt({ route: { params: { doc: 'terms' } } }) : opt;
}

describe('unified stack header options (Step 1e)', () => {
  const expectedTitleStyle = { ...typography.scale.h4, color: lightTheme.textPrimary };

  beforeEach(async () => {
    mockRouterBack.mockClear();
    mockRouterReplace.mockClear();
    mockRouterCanGoBack.mockReturnValue(true);
    await i18n.changeLanguage('pl');
  });

  it('root stack screens use h4 + textPrimary title, centered alignment, and 48x48 IconButton back controls', async () => {
    const root = await render(<RootLayout />);
    const captured = (['settings', 'edit-profile', 'discover', 'legal/[doc]', 'trips/[tripId]/friends'] as const).map((name) => [name, resolveOptions(name)] as const);
    await root.unmount();

    for (const [, opts] of captured) {
      expect(opts).toMatchObject({
        headerStyle: { backgroundColor: lightTheme.background },
        headerTitleStyle: expectedTitleStyle,
        headerShadowVisible: false,
        headerTitleAlign: 'center',
      });
      const headerLeft = opts.headerLeft as () => ReactElement;
      const view = await render(headerLeft());
      const button = screen.getByRole('button');
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({ width: layout.touchTarget, height: layout.touchTarget });
      await fireEvent.press(button);
      expect(mockRouterBack).toHaveBeenCalled();
      mockRouterBack.mockClear();
      await view.unmount();
    }
  });

  // friends-edit step 7: a regular pushed screen with a header, not a full-screen modal like the photos.
  it('registers the trip friends screen with the title "Osoby w podróży", a header and no modal presentation', async () => {
    await render(<RootLayout />);
    const options = resolveOptions('trips/[tripId]/friends');
    expect(options).toMatchObject({ title: 'Osoby w podróży' });
    expect(options.headerShown).not.toBe(false);
    expect(options.presentation).toBeUndefined();
  });

  it('auth stack email & code screens use h4 + textPrimary title and centered alignment', async () => {
    await render(<AuthLayout />);
    for (const name of ['email', 'code'] as const) {
      expect(resolveOptions(name)).toMatchObject({
        headerShown: true,
        headerStyle: { backgroundColor: lightTheme.background },
        headerTitleStyle: expectedTitleStyle,
        headerShadowVisible: false,
        headerTitleAlign: 'center',
      });
    }
  });

  it('new trip stack uses h4 + textPrimary title and centered alignment', async () => {
    await render(<NewTripLayout />);
    expect(mockStacks.at(-1)).toMatchObject({
      headerStyle: { backgroundColor: lightTheme.background },
      headerTitleStyle: expectedTitleStyle,
      headerShadowVisible: false,
      headerTitleAlign: 'center',
    });
  });
});
