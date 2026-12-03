import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import AuthLayout from '@/app/(auth)/_layout';
import RootLayout from '@/app/_layout';
import NewTripLayout from '@/app/trips/new/_layout';

// Records what each layout passes to the native stack, so the transitions can be checked without a navigator.
type Options = Record<string, unknown>;
const mockStacks: Options[] = [];
const mockScreens: Record<string, Options> = {};
let mockReduceMotion: boolean | null = false;

jest.mock('expo-router', () => {
  const Stack = ({ screenOptions, children }: { screenOptions?: Options; children?: ReactNode }) => {
    mockStacks.push(screenOptions ?? {});
    return children;
  };
  Stack.Screen = function Screen({ name, options }: { name: string; options?: Options }) {
    mockScreens[name] = options ?? {};
    return null;
  };
  Stack.Protected = function Protected({ children }: { children?: ReactNode }) {
    return children;
  };
  return { Stack, router: { back: jest.fn() } };
});
jest.mock('expo-router/react-navigation', () => ({ HeaderBackButton: () => null, usePreventRemove: jest.fn() }));
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockReduceMotion }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock('@/providers/AppProviders', () => ({ AppProviders: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/AnimatedSplash', () => ({ AnimatedSplash: () => null }));
jest.mock('@/features/auth/useGateView', () => ({ useGateView: () => ({ view: 'app', retry: jest.fn() }) }));

const MODALS = ['avatar', 'pro-welcome', 'trips/[tripId]/photos'];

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
});
