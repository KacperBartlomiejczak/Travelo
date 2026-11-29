import { renderHook } from '@testing-library/react-native';

import { darkTheme, lightTheme } from '../theme';
import { colors, elevation } from '../tokens';
import { setThemePreference } from '../themePreference';
import { DarkThemeScope, useTheme } from '../useTheme';
import { createElement } from 'react';
import { DarkThemeScope as SunlineDarkThemeScope, useTheme as useSunlineTheme } from '../sunline/useTheme';
import { darkTheme as sunlineDark, lightTheme as sunlineLight } from '../sunline/theme';

let mockScheme: 'light' | 'dark' | null = null;

jest.mock('@/data/preferences', () => ({ readThemePreference: jest.fn(() => 'system') }));

// useColorScheme reads Appearance through an internal import, so it is mocked at its module path.
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

describe('Alpine themes', () => {
  it('spread the flat colors and elevation of their mode', () => {
    expect(lightTheme.mode).toBe('light');
    expect(darkTheme.mode).toBe('dark');
    expect(lightTheme.surfaceSecondary).toBe(colors.light.surfaceSecondary);
    expect(darkTheme.primary).toBe(colors.dark.primary);
    expect(lightTheme.elevation).toEqual(elevation.light);
    expect(darkTheme.elevation.level1).toEqual(elevation.dark.level1);
  });
});

describe('useTheme (Alpine)', () => {
  beforeEach(() => setThemePreference('system'));

  it('returns the light theme on a light device', async () => {
    mockScheme = 'light';
    expect((await renderHook(() => useTheme())).result.current).toBe(lightTheme);
  });

  it('returns the dark theme on a dark device', async () => {
    mockScheme = 'dark';
    expect((await renderHook(() => useTheme())).result.current).toBe(darkTheme);
  });

  it('falls back to light when there is no scheme', async () => {
    mockScheme = null;
    expect((await renderHook(() => useTheme())).result.current).toBe(lightTheme);
  });

  it('DarkThemeScope forces dark on a light device', async () => {
    mockScheme = 'light';
    expect((await renderHook(() => useTheme(), { wrapper: DarkThemeScope })).result.current).toBe(darkTheme);
  });

  it.each([
    ['dark', 'light', darkTheme, sunlineDark],
    ['light', 'dark', lightTheme, sunlineLight],
    ['system', 'dark', darkTheme, sunlineDark],
    ['system', 'light', lightTheme, sunlineLight],
  ] as const)('preference %s with scheme %s agrees with the Sunline hook', async (pref, scheme, expected, sunlineExpected) => {
    mockScheme = scheme;
    setThemePreference(pref);
    expect((await renderHook(() => useTheme())).result.current).toBe(expected);
    expect((await renderHook(() => useSunlineTheme())).result.current).toBe(sunlineExpected);
  });

  it('DarkThemeScope still forces dark on a light preference', async () => {
    mockScheme = 'light';
    setThemePreference('light');
    expect((await renderHook(() => useTheme(), { wrapper: DarkThemeScope })).result.current).toBe(darkTheme);
  });
});

describe('useTheme (Alpine) inside the Sunline dark scope (transitional bridge)', () => {
  it('returns the dark Alpine theme on a light device', async () => {
    mockScheme = 'light';
    setThemePreference('system');
    const wrapper = ({ children }: { children: React.ReactNode }) => createElement(SunlineDarkThemeScope, null, children);
    expect((await renderHook(() => useTheme(), { wrapper })).result.current).toBe(darkTheme);
  });
});
