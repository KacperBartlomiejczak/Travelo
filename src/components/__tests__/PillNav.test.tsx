import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PillNav } from '@/components/PillNav';
import { NAV_TABS } from '@/features/nav/tabs';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { components, focusRing, layout, motion, radii, semantic, spacing, typography } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// Records the scale each pressIn asks the shared press hook for (ui-polish-motion M2).
const mockPressIn = jest.fn();
jest.mock('@/components/usePressScale', () => {
  const actual: typeof import('@/components/usePressScale') = jest.requireActual('@/components/usePressScale');
  return {
    usePressScale: (scale?: number) => {
      const hook = actual.usePressScale(scale);
      return { ...hook, onPressIn: () => { mockPressIn(scale); hook.onPressIn(); } };
    },
  };
});

// Records timing configs (the Reanimated mock turns animations into their target values).
const mockWithTiming = jest.fn((toValue: unknown, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: unknown, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));
const standardCalls = () => mockWithTiming.mock.calls.filter(([, config]) => config?.duration === motion.duration.standard);
afterEach(() => jest.restoreAllMocks());

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => 'light' }));

const { pillHeight, inset } = components.tabBar;
const metrics = { frame: { x: 0, y: 0, width: 360, height: 812 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const PL = ['Podróż', 'Wydatki', 'Plan', 'Profil'];

function ui(activeKey = 'index', onSelect: (key: string) => void = () => {}) {
  const items = NAV_TABS.map(({ key, labelKey, Icon }) => ({ key, label: i18n.t(labelKey), Icon }));
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <PillNav items={items} activeKey={activeKey} onSelect={onSelect} />
    </SafeAreaProvider>
  );
}

const style = (element: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(element.props.style);
const tab = (name: string) => screen.getByRole('tab', { name });
const icon = (key: string) => screen.getByTestId(`pill-nav-icon-${key}`, { includeHiddenElements: true });

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('PillNav (DESIGN §8.11, handoff README decision 2, D13)', () => {
  it('shows four tabs in order, every label always visible as text', async () => {
    await render(ui());
    expect(screen.getAllByRole('tab').map((item) => item.props.accessibilityLabel)).toEqual(PL);
    PL.forEach((label) => expect(screen.getByText(label)).toBeTruthy());
  });

  it('shows English labels', async () => {
    await i18n.changeLanguage('en');
    await render(ui());
    expect(screen.getAllByRole('tab').map((item) => item.props.accessibilityLabel)).toEqual(['Trip', 'Expenses', 'Plan', 'Profile']);
  });

  it('calls onSelect with the key of the pressed tab, also for the active one', async () => {
    const onSelect = jest.fn();
    await render(ui('index', onSelect));
    await fireEvent.press(tab('Plan'));
    await fireEvent.press(tab('Podróż'));
    expect(onSelect.mock.calls).toEqual([['plan'], ['index']]);
  });

  it('exposes only the active tab as selected', async () => {
    await render(ui('plan'));
    PL.forEach((label) => expect(tab(label).props.accessibilityState).toEqual(expect.objectContaining({ selected: label === 'Plan' })));
    expect(screen.getAllByRole('tab', { selected: true })).toHaveLength(1);
  });

  it('keeps every tab at least 48 dp high', async () => {
    await render(ui());
    PL.forEach((label) => expect(style(tab(label)).minHeight).toBeGreaterThanOrEqual(layout.touchTarget));
  });

  it.each([
    ['light', lightTheme, undefined],
    ['dark', darkTheme, DarkThemeScope],
  ] as const)('%s: active tab is primarySoft + primary, the others textTertiary on a transparent area', async (_mode, theme, wrapper) => {
    await render(ui('expenses'), { wrapper });
    expect(style(screen.getByTestId('pill-nav-area-expenses')).backgroundColor).toBe(theme.primarySoft);
    expect(icon('expenses').props.stroke).toBe(theme.primary);
    expect(style(screen.getByText('Wydatki')).color).toBe(theme.primary);
    ['index', 'plan', 'profile'].forEach((key) => {
      expect(icon(key).props.stroke).toBe(theme.textTertiary);
      expect(style(screen.getByTestId(`pill-nav-area-${key}`)).backgroundColor).toBe('transparent');
    });
    expect(style(screen.getByText('Plan'))).toMatchObject({ color: theme.textTertiary, ...typography.component.tabLabel });
  });

  it('uses the 56x30 icon area and 22 dp icons', async () => {
    await render(ui());
    expect(style(screen.getByTestId('pill-nav-area-index'))).toMatchObject({ width: components.tabBar.iconAreaWidth, height: components.tabBar.iconAreaHeight, borderRadius: radii.pill });
    NAV_TABS.forEach(({ key }) => expect(icon(key).props.width).toBe(components.tabBar.iconSize));
  });

  it('light: a 64 dp minHeight pill (grows with Dynamic Type), surfaceElevated, 1 px border, level 2 shadow', async () => {
    await render(ui());
    expect(pillHeight).toBe(64);
    const pillStyle = style(screen.getByTestId('pill-nav'));
    expect(pillStyle).toMatchObject({
      ...lightTheme.elevation.level2,
      minHeight: pillHeight,
      backgroundColor: lightTheme.surfaceElevated,
      borderWidth: 1,
      borderColor: lightTheme.border,
      borderRadius: radii.pill,
      padding: spacing[1],
    });
    expect(pillStyle.height).toBeUndefined();
    expect(pillStyle.shadowOpacity).toBeGreaterThan(0);
  });

  it('dark: surfaceElevated with the level 2 border instead of a shadow', async () => {
    await render(ui(), { wrapper: DarkThemeScope });
    expect(style(screen.getByTestId('pill-nav'))).toMatchObject({
      backgroundColor: darkTheme.surfaceElevated,
      borderColor: darkTheme.border,
      shadowOpacity: 0,
      elevation: 0,
    });
  });

  it('floats 16 dp from the sides and 16 dp above the bottom safe area, letting touches through around the pill', async () => {
    await render(ui());
    expect(inset).toBe(16);
    expect(style(screen.getByTestId('pill-nav-container'))).toMatchObject({
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: metrics.insets.bottom + inset,
      paddingHorizontal: inset,
    });
    expect(screen.getByTestId('pill-nav-container').props.pointerEvents).toBe('box-none');
  });

  it('shows a pressed inactive tab on surfaceSecondary', async () => {
    await render(ui());
    await fireEvent(tab('Plan'), 'responderGrant', { nativeEvent: { timestamp: Date.now() }, currentTarget: 1, persist: jest.fn() });
    expect(style(screen.getByTestId('pill-nav-area-plan')).backgroundColor).toBe(lightTheme.surfaceSecondary);
  });

  it('shows a 2 dp info focus ring while focused', async () => {
    await render(ui());
    expect(tab('Plan')).not.toHaveStyle({ outlineWidth: focusRing.width });
    await fireEvent(tab('Plan'), 'focus');
    expect(tab('Plan')).toHaveStyle({ outlineWidth: focusRing.width, outlineColor: semantic.info.light });
    await fireEvent(tab('Plan'), 'blur');
    expect(tab('Plan')).not.toHaveStyle({ outlineWidth: focusRing.width });
  });
});

describe('PillNav press motion (ui-polish-motion M2)', () => {
  it('scales a pressed tab by motion.press.chip', async () => {
    await render(ui());
    await fireEvent(tab('Plan'), 'pressIn');
    expect(mockPressIn).toHaveBeenLastCalledWith(motion.press.chip);
  });
});

describe('PillNav active-tab motion (ui-polish-motion M3)', () => {
  it('plays nothing on the first render', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    mockWithTiming.mockClear();
    await render(ui('index'));
    expect(standardCalls()).toHaveLength(0);
  });

  it('grows only the newly active tab over motion.duration.standard with easeOutStrong', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    const view = await render(ui('index'));
    mockWithTiming.mockClear();
    await view.rerender(ui('plan'));
    // Only plan (inactive -> active) grows (icon area + label share one value); index, the tab being left, switches instantly.
    expect(standardCalls()).toHaveLength(1);
    standardCalls().forEach(([value]) => expect(value).toBe(1));
    expect(bezier).toHaveBeenCalledWith(...motion.easing.easeOutStrong);
  });

  it('under reduced motion: no timing on a tab change', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const view = await render(ui('index'));
    mockWithTiming.mockClear();
    await view.rerender(ui('plan'));
    expect(standardCalls()).toHaveLength(0);
  });
});
