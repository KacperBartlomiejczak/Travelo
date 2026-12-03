import { act, isHiddenFromAccessibility, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { HomeSkeleton } from '@/features/home/HomeSkeleton';
import { colors as alpineColors, tokens as alpine } from '@/theme/tokens';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

let mockWidth = 375;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 812, scale: 2, fontScale: 1 }),
}));

// The Reanimated test mock turns every animation into a plain number; this wrapper records that a pulse was built.
const mockWithRepeat = jest.fn((animation: number, _times?: number) => animation);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withRepeat: (animation: number, times?: number) => mockWithRepeat(animation, times),
}));

const hidden = { includeHiddenElements: true };
const style = (element: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(element.props.style);
const linesOf = (card: ReturnType<typeof screen.getByTestId>) => within(card).getAllByTestId('home-skeleton-line', hidden);

beforeEach(() => {
  mockScheme = 'light';
  mockWidth = 375;
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

describe('HomeSkeleton (app-loading-skeleton D1, D3, A2, §10.18)', () => {
  it('draws the hero skeleton and the three cards with title bar and lines', async () => {
    await render(<HomeSkeleton />);
    expect(screen.getByTestId('home-skeleton', hidden)).toBeTruthy();
    expect(screen.getByTestId('trip-hero-skeleton', hidden)).toBeTruthy();
    const cards = {
      flights: screen.getByTestId('home-skeleton-flights', hidden),
      travellers: screen.getByTestId('home-skeleton-travellers', hidden),
      budget: screen.getByTestId('home-skeleton-budget', hidden),
    };
    for (const card of Object.values(cards)) {
      const title = within(card).getByTestId('home-skeleton-title', hidden);
      expect(style(title)).toMatchObject({ width: '40%', height: alpine.typography.scale.h4.lineHeight });
    }
    expect(linesOf(cards.flights)).toHaveLength(3);
    expect(linesOf(cards.travellers)).toHaveLength(2);
    // Kacper 2026-10-21 (revised A2): the Budget card has the amount plus two body lines, not one amount line.
    expect(linesOf(cards.budget)).toHaveLength(3);
    for (const line of [...linesOf(cards.flights), ...linesOf(cards.travellers)]) {
      expect(style(line).height).toBe(alpine.typography.scale.body.lineHeight);
    }
  });

  // 1A: three metric cards between the hero and the flights, each a caption and a value line.
  it.each(['light', 'dark'] as const)('draws the three metric cards at level 0 in %s', async (scheme) => {
    mockScheme = scheme;
    await render(<HomeSkeleton />);
    const metrics = screen.getAllByTestId('home-skeleton-metric', hidden);
    expect(metrics).toHaveLength(3);
    for (const metric of metrics) {
      expect(style(metric)).toMatchObject({
        flex: 1,
        backgroundColor: alpineColors[scheme].surface,
        borderRadius: alpine.components.card.radius,
        padding: alpine.components.card.compactPadding,
        borderColor: alpineColors[scheme].border,
        borderWidth: alpine.components.card.borderWidth,
        shadowOpacity: 0,
      });
      expect(within(metric).getAllByTestId('home-skeleton-line', hidden).map((line) => style(line).height)).toEqual([
        alpine.typography.scale.caption.lineHeight,
        alpine.typography.scale.scheduleTitle.lineHeight,
      ]);
    }
  });

  it.each(['light', 'dark'] as const)('lays the content on a sheet that overlaps the hero by 24 with 24 top corners, in %s', async (scheme) => {
    mockScheme = scheme;
    await render(<HomeSkeleton />);
    expect(style(screen.getByTestId('home-skeleton-sheet', hidden))).toMatchObject({
      marginTop: -alpine.screenMetrics.tripOverview.sheetOverlap,
      borderTopLeftRadius: alpine.radii.xl,
      borderTopRightRadius: alpine.radii.xl,
      backgroundColor: alpineColors[scheme].background,
    });
  });

  it('draws the Budget card like the real one: title row with the "Zmień" button placeholder, the amount, two body lines', async () => {
    await render(<HomeSkeleton />);
    const budget = screen.getByTestId('home-skeleton-budget', hidden);
    const title = within(budget).getByTestId('home-skeleton-title', hidden);
    const action = within(budget).getByTestId('home-skeleton-action', hidden);
    // Title and action share one row laid out like the header of `Section`.
    expect(action.parent).toBe(title.parent);
    expect(style(title.parent!)).toMatchObject({
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: alpine.spacing[2],
    });
    expect(style(title)).toMatchObject({ width: '40%', height: alpine.typography.scale.h4.lineHeight });
    // The ghost TextButton is 48 tall.
    expect(style(action)).toMatchObject({ width: '20%', height: alpine.components.button.height });
    const lines = linesOf(budget);
    expect(lines.map((line) => style(line).height)).toEqual([
      alpine.typography.scale.numericLarge.lineHeight,
      alpine.typography.scale.body.lineHeight,
      alpine.typography.scale.body.lineHeight,
    ]);
  });

  it('keeps the title and the action out of the lines, and Flights and Travellers without an action', async () => {
    await render(<HomeSkeleton />);
    expect(screen.getAllByTestId('home-skeleton-action', hidden)).toHaveLength(1);
    for (const name of ['flights', 'travellers']) {
      const card = screen.getByTestId(`home-skeleton-${name}`, hidden);
      expect(within(card).queryByTestId('home-skeleton-action', hidden)).toBeNull();
    }
  });

  it('draws no photo strip', async () => {
    await render(<HomeSkeleton />);
    expect(screen.queryByTestId('home-photos', hidden)).toBeNull();
  });

  it.each(['light', 'dark'] as const)('draws the cards on the Alpine card spec (surface, border, radius, padding) in %s', async (scheme) => {
    mockScheme = scheme;
    await render(<HomeSkeleton />);
    const { card } = alpine.components;
    for (const id of ['home-skeleton-flights', 'home-skeleton-travellers', 'home-skeleton-budget']) {
      expect(style(screen.getByTestId(id, hidden))).toMatchObject({
        backgroundColor: alpineColors[scheme].surface,
        borderRadius: card.radius,
        borderWidth: card.borderWidth,
        borderColor: alpineColors[scheme].border,
        padding: card.padding,
        gap: alpine.spacing[3],
      });
    }
  });

  it.each(['light', 'dark'] as const)('draws every block, hero and cards, in surfaceSecondary, which differs from the card (D2) in %s', async (scheme) => {
    mockScheme = scheme;
    expect(alpineColors[scheme].surfaceSecondary).not.toBe(alpineColors[scheme].surface);
    await render(<HomeSkeleton />);
    for (const card of [...['flights', 'travellers', 'budget'].map((name) => screen.getByTestId(`home-skeleton-${name}`, hidden))]) {
      const blocks = [within(card).getByTestId('home-skeleton-title', hidden), ...within(card).queryAllByTestId('home-skeleton-action', hidden), ...linesOf(card)];
      for (const block of blocks) expect(style(block).backgroundColor).toBe(alpineColors[scheme].surfaceSecondary);
    }
    expect(style(screen.getByTestId('trip-hero-skeleton', hidden)).backgroundColor).toBe(alpineColors[scheme].surfaceSecondary);
  });

  it.each([
    ['359 dp (compact)', 359, alpine.layout.compactGutter],
    ['360 dp (regular)', 360, alpine.layout.screenGutter],
  ])("pads the column by the trip view's gutter at %s, up to the max content width", async (_name, width, side) => {
    mockWidth = width;
    await render(<HomeSkeleton />);
    const column = screen.getByTestId('home-skeleton-flights', hidden).parent!;
    expect(style(column)).toMatchObject({
      gap: alpine.layout.cardGap,
      paddingHorizontal: side,
      width: '100%',
      maxWidth: alpine.layout.maxContentWidth,
      alignSelf: 'center',
    });
  });

  it('is hidden from screen readers, root and every block', async () => {
    await render(<HomeSkeleton />);
    expect(screen.queryByTestId('home-skeleton')).toBeNull();
    expect(isHiddenFromAccessibility(screen.getByTestId('home-skeleton', hidden))).toBe(true);
    for (const id of ['trip-hero-skeleton', 'home-skeleton-flights', 'home-skeleton-travellers', 'home-skeleton-budget']) {
      expect(isHiddenFromAccessibility(screen.getByTestId(id, hidden))).toBe(true);
    }
    for (const line of screen.getAllByTestId('home-skeleton-line', hidden)) expect(isHiddenFromAccessibility(line)).toBe(true);
    expect(isHiddenFromAccessibility(screen.getByTestId('home-skeleton-action', hidden))).toBe(true);
  });

  it('pulses with reduced motion off', async () => {
    await render(<HomeSkeleton />);
    await act(async () => {});
    expect(mockWithRepeat).toHaveBeenCalledWith(expect.anything(), -1);
  });

  it('stays still with reduced motion on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<HomeSkeleton />);
    await act(async () => {});
    expect(mockWithRepeat).not.toHaveBeenCalled();
  });
});
