import { createContext, createElement, useContext, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { useInSunlineDarkScope } from './sunline/useTheme';
import { darkTheme, lightTheme, type Theme } from './theme';
import { useThemePreference } from './themePreference';

// Set by DarkThemeScope; null = follow the device.
const ForcedTheme = createContext<Theme | null>(null);

/** Everything inside uses the dark theme, on light devices too (the photo viewer and the avatar preview, O2). */
export function DarkThemeScope({ children }: { children: ReactNode }) {
  return createElement(ForcedTheme.Provider, { value: darkTheme }, children);
}

export function useTheme(): Theme {
  // shortcut: transitional bridge to the Sunline dark scope, remove in step 24
  const sunlineDark = useInSunlineDarkScope();
  const forced = useContext(ForcedTheme) ?? (sunlineDark ? darkTheme : null);
  const scheme = useColorScheme();
  const preference = useThemePreference();
  // An explicit choice wins; only 'system' follows the device.
  const dark = preference === 'system' ? scheme === 'dark' : preference === 'dark';
  return forced ?? (dark ? darkTheme : lightTheme);
}
