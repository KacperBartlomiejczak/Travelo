import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Animated, processColor, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TripHero as BareTripHero } from '@/components/TripHero';
import i18n from '@/i18n';
import type { TripSummary } from '@/schemas';
import { imageScrims, neutral, tokens } from '@/theme/tokens';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

let mockWidth = 390;
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: mockFontScale }),
}));

// Jest turns every image into the number 1, so the Bali files are stood in by distinct objects.
jest.mock('../../../assets/covers/bali.jpg', () => ({ uri: 'bundled/bali.jpg' }));
jest.mock('../../../assets/covers/bali_thumb.jpg', () => ({ uri: 'bundled/bali_thumb.jpg' }));

const { tripOverview } = tokens.screenMetrics;
const insets = { top: 47, left: 0, right: 0, bottom: 34 };
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets };
// The hero sits under the status bar like on the trip overview, so it is rendered with real safe-area insets.
function TripHero(props: React.ComponentProps<typeof BareTripHero>) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <BareTripHero {...props} />
    </SafeAreaProvider>
  );
}
const hidden = { includeHiddenElements: true };

const trip: TripSummary = {
  id: '0b9e7c4e-6a43-4c4b-9a55-2f6f0f7e1a01',
  ownerId: 'local-user',
  name: 'Warsaw → Bangkok',
  coverImageUri: 'preset:auckland',
  destination: 'BKK',
  startDate: '2026-11-03',
  endDate: '2026-11-15',
  baseCurrency: 'THB',
  dailyBudget: { amountMinor: 3000000, currency: 'THB' },
  createdAt: '2026-10-04T12:00:00.000Z',
  budgetUpdatedAt: '2026-10-04T12:00:00.000Z',
  travellerCount: 3,
};

beforeEach(async () => {
  mockScheme = 'light';
  mockWidth = 390;
  mockFontScale = 1;
  await i18n.changeLanguage('pl');
});

// Alpine 1A (Main.dc.html): a 390∶268 photo with the hero scrim, the title and dates on the photo in white.
describe('TripHero (1A, O9)', () => {
  it('is full width at the 390∶268 aspect ratio', async () => {
    await render(<TripHero trip={trip} />);
    expect(tripOverview.heroAspectRatio).toBe(390 / 268);
    expect(screen.getByTestId('trip-hero')).toHaveStyle({ width: '100%', aspectRatio: tripOverview.heroAspectRatio });
  });

  it('shows the cover photo under the hero scrim, both hidden from screen readers', async () => {
    await render(<TripHero trip={{ ...trip, coverImageUri: 'preset:bali' }} />);
    expect(screen.queryByTestId('trip-hero-photo')).toBeNull();
    expect(screen.getByTestId('trip-hero-photo', hidden).props['aria-hidden']).toBe(true);
    expect(screen.getByTestId('trip-hero-image', hidden).props.source).toEqual([{ uri: 'bundled/bali.jpg' }]);
    const scrim = screen.getByTestId('trip-hero-scrim', hidden);
    expect(scrim.props.locations).toEqual(imageScrims.hero.locations);
    expect(scrim.props.colors).toEqual(imageScrims.hero.colors.map(processColor));
  });

  it('darkens the top of the photo under the status bar, as tall as the round-button row, hidden from screen readers', async () => {
    await render(<TripHero trip={trip} />);
    const photo = screen.getByTestId('trip-hero-photo', hidden);
    const scrim = screen.getByTestId('trip-hero-status-scrim', hidden);
    expect(within(photo).getByTestId('trip-hero-status-scrim', hidden)).toBe(scrim);
    expect(photo.props['aria-hidden']).toBe(true);
    expect(scrim.props.locations).toEqual(imageScrims.statusBar.locations);
    expect(scrim.props.colors).toEqual(imageScrims.statusBar.colors.map(processColor));
    expect(StyleSheet.flatten(scrim.props.style)).toEqual({
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: insets.top + tokens.spacing[2] + tokens.components.iconButton.size + tokens.spacing[2],
    });
    expect(screen.getByTestId('trip-hero-scrim', hidden)).toBeTruthy();
  });

  it("shows a gallery cover from its signed full-size URL, cached under the cover's own id (trip-covers C3)", async () => {
    const photoId = '5b1f0f6a-2c7d-4a8e-9b3c-1d2e3f4a5b6c';
    const coverUrls = { url: 'https://example.com/signed/cover.jpg?token=a', thumbnailUrl: 'https://example.com/signed/cover_thumb.jpg?token=a' };
    await render(<TripHero trip={{ ...trip, coverImageUri: `photo:${photoId}`, coverUrls }} />);
    expect(screen.getByTestId('trip-hero-image', hidden).props.source).toEqual([{ uri: coverUrls.url, cacheKey: `cover:${photoId}:full` }]);
  });

  it.each(['light', 'dark'] as const)('puts the title (Manrope H1) and the date line (Body Medium) on the photo in white, in %s', async (scheme) => {
    mockScheme = scheme;
    await render(<TripHero trip={trip} />);
    expect(screen.getByRole('header', { name: 'Warsaw → Bangkok' })).toHaveStyle({ ...tokens.typography.scale.h1, color: neutral[0] });
    expect(screen.getByText('3 lis – 15 lis 2026 · 13 dni')).toHaveStyle({ ...tokens.typography.scale.bodyMedium, color: neutral[0] });
  });

  it('keeps the text above the part the content sheet covers, inset by the screen gutter', async () => {
    await render(<TripHero trip={trip} />);
    const block = StyleSheet.flatten(screen.getByRole('header', { name: 'Warsaw → Bangkok' }).parent?.props.style);
    expect(block).toMatchObject({ position: 'absolute', left: tokens.layout.screenGutter, right: tokens.layout.screenGutter });
    expect(block.bottom).toBeGreaterThan(tripOverview.sheetOverlap);
  });

  it('uses the compact gutter on a narrow screen', async () => {
    mockWidth = tokens.layout.compactBreakpoint - 1;
    await render(<TripHero trip={trip} />);
    const block = screen.getByRole('header', { name: 'Warsaw → Bangkok' }).parent;
    expect(block).toHaveStyle({ left: tokens.layout.compactGutter, right: tokens.layout.compactGutter });
  });

  it('reads in English', async () => {
    await i18n.changeLanguage('en');
    await render(<TripHero trip={trip} />);
    expect(screen.getByText('Nov 3 – Nov 15, 2026 · 13 days')).toBeTruthy();
  });

  // D41: the round menu buttons are pinned insets.top + 8 from the top and are one icon button tall. The bottom-anchored
  // title block must end below them (plus a gap) at any font scale, without clipping: the title drops to fewer lines
  // (ellipsis) and the dates keep one line, so the block's scaled height always fits under the button row.
  it.each([1, 1.3, 2])('keeps the title whole and clear of the round hero buttons at font scale %s (D41)', async (fontScale) => {
    mockFontScale = fontScale;
    await render(<TripHero trip={{ ...trip, name: 'Warsaw → Bangkok and a very long trip name that wraps' }} />);
    const block = StyleSheet.flatten(screen.getByTestId('trip-hero-title-block').props.style);
    expect(block.overflow).not.toBe('hidden');
    const title = screen.getByRole('header');
    const dates = screen.getByText(/2026/);
    expect(title.props.numberOfLines).toBeGreaterThanOrEqual(1);
    expect(dates.props.numberOfLines).toBe(1);
    const { h1, bodyMedium } = tokens.typography.scale;
    const blockHeight =
      title.props.numberOfLines * h1.lineHeight * fontScale + tokens.spacing[1] + bodyMedium.lineHeight * fontScale;
    const heroHeight = 390 / tripOverview.heroAspectRatio;
    const buttonsBottom = insets.top + tokens.spacing[2] + tokens.components.iconButton.size;
    expect(heroHeight - block.bottom - blockHeight).toBeGreaterThanOrEqual(buttonsBottom + tokens.spacing[2]);
  });
});

// D41: once scrolled, the title block fades out (opacity only, §7.2) before its top edge reaches the round menu buttons.
describe('TripHero scroll fade (D41)', () => {
  it('fades the title block from 1 at rest to 0 where its top meets the bottom of the round buttons', async () => {
    const scrollY = new Animated.Value(0);
    await render(<TripHero trip={trip} scrollY={scrollY} />);
    const block = screen.getByTestId('trip-hero-title-block', hidden);
    const titleTop = 180;
    await fireEvent(block, 'layout', { nativeEvent: { layout: { x: 16, y: titleTop, width: 358, height: 60 } } });
    const fadeEnd = titleTop - (insets.top + tokens.spacing[2] + tokens.components.iconButton.size);
    const opacity = () => StyleSheet.flatten(screen.getByTestId('trip-hero-title-block', hidden).props.style).opacity;

    expect(opacity()).toBe(1);
    await act(() => scrollY.setValue(fadeEnd / 2));
    expect(opacity()).toBeCloseTo(0.5);
    await act(() => scrollY.setValue(fadeEnd));
    expect(opacity()).toBe(0);
    await act(() => scrollY.setValue(fadeEnd * 3));
    expect(opacity()).toBe(0);
  });
});
