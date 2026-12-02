import type { ViewStyle } from 'react-native';

import { colors, elevation, type ElevationLevel, type ThemeMode } from './tokens';

// Color literals widened to string so both modes share one type.
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };

// Flat Alpine colors of one mode at the top level, plus that mode's name and elevation. Semantic, interest and AI
// tokens are theme-independent objects in tokens.ts, indexed with `theme.mode`.
export type Theme = Widen<typeof colors.light> & { mode: ThemeMode; elevation: Record<ElevationLevel, ViewStyle> };

export const lightTheme: Theme = { ...colors.light, mode: 'light', elevation: elevation.light };
export const darkTheme: Theme = { ...colors.dark, mode: 'dark', elevation: elevation.dark };
