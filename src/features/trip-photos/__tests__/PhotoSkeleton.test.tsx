import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

import { PhotoSkeleton } from '../PhotoTile';

const { photoStripHeight: TILE } = tokens.screenMetrics.tripOverview;
const hidden = { includeHiddenElements: true };
const loading = () => screen.getByTestId('photo-strip-loading');
const tiles = () => screen.getAllByTestId('photo-skeleton-tile', hidden);

afterEach(() => jest.restoreAllMocks());

// Alpine SkeletonBlock look (D22): surfaceSecondary base with a surfaceTertiary highlight, static two-tone under reduce motion.
describe('PhotoSkeleton', () => {
  it('is three 80dp SkeletonBlocks with the medium radius, 8dp apart, named once for a screen reader and busy', async () => {
    await render(<PhotoSkeleton label="Zdjęcia z podróży" />);
    expect(loading().props.accessible).toBe(true);
    expect(loading().props.accessibilityLabel).toBe('Zdjęcia z podróży');
    expect(loading().props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    expect(loading()).toHaveStyle({ flexDirection: 'row', gap: tokens.spacing[2] });
    expect(tiles()).toHaveLength(3);
    for (const tile of tiles()) {
      expect(tile).toHaveStyle({ width: TILE, height: TILE, borderRadius: tokens.radii.md, backgroundColor: lightTheme.surfaceSecondary });
    }
    for (const highlight of screen.getAllByTestId('photo-skeleton-tile-highlight', hidden)) {
      expect(highlight).toHaveStyle({ backgroundColor: lightTheme.surfaceTertiary });
    }
  });

  it('uses the dark surfaces in dark mode', async () => {
    await render(<PhotoSkeleton label="Zdjęcia z podróży" />, { wrapper: DarkThemeScope });
    for (const tile of tiles()) expect(tile).toHaveStyle({ backgroundColor: darkTheme.surfaceSecondary });
  });

  it('is a static two-tone when the system asks to reduce motion (D22)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<PhotoSkeleton label="Zdjęcia z podróży" />);
    await act(async () => {});
    for (const highlight of screen.getAllByTestId('photo-skeleton-tile-highlight', hidden)) {
      expect(StyleSheet.flatten(highlight.props.style).opacity).toBe(tokens.components.skeleton.reducedHighlightOpacity);
    }
  });
});
