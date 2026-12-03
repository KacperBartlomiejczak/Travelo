import { isHiddenFromAccessibility, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppLoading } from '@/features/auth/AppLoading';
import i18n from '@/i18n';
import { colors, tokens } from '@/theme/tokens';

let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

let mockWidth = 360;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 812, scale: 2, fontScale: 1 }),
}));

const metrics = { frame: { x: 0, y: 0, width: 360, height: 812 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const hidden = { includeHiddenElements: true };
const style = (element: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(element.props.style);

function ui() {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <AppLoading />
    </SafeAreaProvider>
  );
}

beforeEach(async () => {
  mockScheme = 'light';
  mockWidth = 360;
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  await i18n.changeLanguage('pl');
});

describe('AppLoading (app-loading-skeleton step 4, D2, A3, A4)', () => {
  it('is a busy, labelled view on the canvas that fills the screen', async () => {
    await render(ui());
    const root = screen.getByTestId('app-loading');
    expect(root.props.accessible).toBe(true);
    expect(root.props.accessibilityState).toEqual({ busy: true });
    expect(root.props.accessibilityLabel).toBe('Wczytywanie');
    expect(style(root)).toMatchObject({ flex: 1, backgroundColor: colors.light.background });
  });

  it('speaks English', async () => {
    await i18n.changeLanguage('en');
    await render(ui());
    expect(screen.getByTestId('app-loading').props.accessibilityLabel).toBe('Loading');
  });

  it('contains the home skeleton: hero and the three cards', async () => {
    await render(ui());
    const root = screen.getByTestId('app-loading');
    expect(root).toBeTruthy();
    expect(screen.getByTestId('home-skeleton', hidden)).toBeTruthy();
    expect(screen.getByTestId('trip-hero-skeleton', hidden)).toBeTruthy();
    for (const name of ['flights', 'travellers', 'budget']) expect(screen.getByTestId(`home-skeleton-${name}`, hidden)).toBeTruthy();
  });

  it('puts a round 48 dp placeholder where the menu button sits, drawn above the hero', async () => {
    mockWidth = 320;
    await render(ui());
    const menu = screen.getByTestId('app-loading-menu', hidden);
    expect(style(menu)).toMatchObject({ width: tokens.components.iconButton.size, height: tokens.components.iconButton.size, borderRadius: tokens.components.iconButton.floatingRadius });
    expect(tokens.components.iconButton.size).toBe(48);
    // The wrapper is the one HeroMenuButton uses: absolute, under the status bar, 16 dp from the left, above the content.
    expect(style(menu.parent!)).toMatchObject({
      position: 'absolute',
      zIndex: 1,
      top: metrics.insets.top + tokens.spacing[2],
      left: tokens.spacing[4],
    });
  });

  it.each([
    ['359 dp (compact)', 359],
    ['390 dp (regular)', 390],
  ])("keeps the menu placeholder at the real button's 16 dp inset at %s", async (_name, width) => {
    mockWidth = width;
    await render(ui());
    expect(style(screen.getByTestId('app-loading-menu', hidden).parent!).left).toBe(tokens.spacing[4]);
  });

  it("draws a pill-shaped placeholder with the pill's width, height and position", async () => {
    await render(ui());
    const pill = screen.getByTestId('app-loading-pill', hidden);
    expect(style(pill)).toMatchObject({
      width: Math.min(tokens.layout.maxContentWidth, mockWidth - 2 * tokens.components.tabBar.inset),
      height: tokens.components.tabBar.pillHeight,
      borderRadius: tokens.radii.pill,
    });
    expect(style(pill.parent!)).toMatchObject({
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: metrics.insets.bottom + 16, // the real pill's offset (usePillBottomOffset, D13)
      alignItems: 'center',
    });
  });

  it('caps the pill placeholder at the max content width on a wide screen', async () => {
    mockWidth = 1024;
    await render(ui());
    expect(style(screen.getByTestId('app-loading-pill', hidden)).width).toBe(560);
  });

  it.each(['light', 'dark'] as const)('draws the chrome blocks in border, which shows over the hero skeleton and the canvas in %s (D1)', async (scheme) => {
    mockScheme = scheme;
    await render(ui());
    const hero = style(screen.getByTestId('trip-hero-skeleton', hidden)).backgroundColor;
    expect(hero).toBe(colors[scheme].surfaceSecondary);
    for (const id of ['app-loading-menu', 'app-loading-pill']) {
      const color = style(screen.getByTestId(id, hidden)).backgroundColor;
      expect(color).toBe(colors[scheme].border);
      expect(color).not.toBe(hero);
      expect(color).not.toBe(colors[scheme].background);
    }
    expect(style(screen.getByTestId('app-loading')).backgroundColor).toBe(colors[scheme].background);
  });

  it('hides every block from screen readers: only the busy root with its label is reachable', async () => {
    await render(ui());
    expect(isHiddenFromAccessibility(screen.getByTestId('app-loading'))).toBe(false);
    for (const id of ['home-skeleton', 'trip-hero-skeleton', 'app-loading-menu', 'app-loading-pill']) {
      expect(isHiddenFromAccessibility(screen.getByTestId(id, hidden))).toBe(true);
    }
  });
});
