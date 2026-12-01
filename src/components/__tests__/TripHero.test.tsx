import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { TripHero } from '@/components/TripHero';
import i18n from '@/i18n';
import type { TripSummary } from '@/schemas';
import { imageScrims, neutral, tokens } from '@/theme/tokens';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

// Jest turns every image into the number 1, so the Bali files are stood in by distinct objects.
jest.mock('../../../assets/covers/bali.jpg', () => ({ uri: 'bundled/bali.jpg' }));
jest.mock('../../../assets/covers/bali_thumb.jpg', () => ({ uri: 'bundled/bali_thumb.jpg' }));

const { tripOverview } = tokens.screenMetrics;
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
  await i18n.changeLanguage('pl');
});

// Alpine 1A (Main.dc.html): a 390∶268 photo with the header scrim, the title and dates on the photo in white.
describe('TripHero (1A, O9)', () => {
  it('is full width at the 390∶268 aspect ratio', async () => {
    await render(<TripHero trip={trip} />);
    expect(tripOverview.heroAspectRatio).toBe(390 / 268);
    expect(screen.getByTestId('trip-hero')).toHaveStyle({ width: '100%', aspectRatio: tripOverview.heroAspectRatio });
  });

  it('shows the cover photo under the header scrim, both hidden from screen readers', async () => {
    await render(<TripHero trip={{ ...trip, coverImageUri: 'preset:bali' }} />);
    expect(screen.queryByTestId('trip-hero-photo')).toBeNull();
    expect(screen.getByTestId('trip-hero-photo', hidden).props['aria-hidden']).toBe(true);
    expect(screen.getByTestId('trip-hero-image', hidden).props.source).toEqual([{ uri: 'bundled/bali.jpg' }]);
    const scrim = screen.getByTestId('trip-hero-scrim', hidden);
    expect(scrim.props.locations).toEqual(imageScrims.header.locations);
    expect(scrim.props.colors).toHaveLength(imageScrims.header.colors.length);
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
});
