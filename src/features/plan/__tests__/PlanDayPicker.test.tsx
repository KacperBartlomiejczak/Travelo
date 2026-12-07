import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, ScrollView, StyleSheet } from 'react-native';

import { PlanDayPicker } from '@/features/plan/PlanDayPicker';
import i18n from '@/i18n';
import { colors, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const mockPressIn = jest.fn();
jest.mock('@/components/usePressScale', () => {
  const actual: typeof import('@/components/usePressScale') = jest.requireActual('@/components/usePressScale');
  return {
    usePressScale: (scale?: number) => {
      const hook = actual.usePressScale(scale);
      return {
        ...hook,
        onPressIn: () => {
          mockPressIn(scale);
          hook.onPressIn();
        },
      };
    },
  };
});

// WCAG relative-luminance contrast, as in src/__tests__/app/home.test.tsx (D42).
const channel = (hex: string, start: number) => {
  const value = parseInt(hex.slice(start, start + 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const dates = ['2026-11-20', '2026-11-21', '2026-11-22'];
const { dayPill } = tokens.components;
const pill = (text: string) => StyleSheet.flatten(screen.getByText(text).parent?.props.style);

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});

describe('PlanDayPicker (4A day pills)', () => {
  it('renders one pill per day as "Dzień n · date" with a full-date label', async () => {
    await render(<PlanDayPicker dates={dates} selected={0} onSelect={jest.fn()} />);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.getByText('Dzień 1 · 20 lis')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: /piątek, 20 listopada 2026/ })).toBeOnTheScreen();
  });

  it('speaks English', async () => {
    await i18n.changeLanguage('en');
    await render(<PlanDayPicker dates={dates} selected={0} onSelect={jest.fn()} />);
    expect(screen.getByText('Day 2 · Nov 21')).toBeOnTheScreen();
  });

  it('marks only the selected pill as selected', async () => {
    await render(<PlanDayPicker dates={dates} selected={1} onSelect={jest.fn()} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs[1]).toBeSelected();
    expect(tabs[0]).not.toBeSelected();
  });

  it('styles selected and idle pills with the dayPill token, minHeight, tabular figures and Alpine roles', async () => {
    await render(<PlanDayPicker dates={dates} selected={0} onSelect={jest.fn()} />);
    expect(pill('Dzień 1 · 20 lis')).toMatchObject({
      minHeight: dayPill.height,
      borderRadius: dayPill.radius,
      paddingHorizontal: dayPill.horizontalPadding,
      backgroundColor: colors.light.primarySoft,
      borderWidth: dayPill.selectedBorderWidth,
      borderColor: colors.light.primary,
    });
    expect(pill('Dzień 1 · 20 lis').height).toBeUndefined();
    expect(screen.getByText('Dzień 1 · 20 lis')).toHaveStyle({
      ...tokens.typography.scale.bodyMedium,
      color: colors.light.primary,
      fontVariant: ['tabular-nums'],
    });
    expect(pill('Dzień 2 · 21 lis')).toMatchObject({ minHeight: dayPill.height, backgroundColor: colors.light.surfaceSecondary });
    expect(screen.getByText('Dzień 2 · 21 lis')).toHaveStyle({
      color: colors.light.textSecondary,
      fontVariant: ['tabular-nums'],
    });
    expect(StyleSheet.flatten(screen.getAllByRole('tab')[0].props.style)).toMatchObject({ minHeight: dayPill.hitHeight });
  });

  it('uses the dark roles', async () => {
    await render(
      <DarkThemeScope>
        <PlanDayPicker dates={dates} selected={0} onSelect={jest.fn()} />
      </DarkThemeScope>,
    );
    expect(pill('Dzień 1 · 20 lis')).toMatchObject({ backgroundColor: colors.dark.primarySoft, borderColor: colors.dark.primary });
    expect(pill('Dzień 2 · 21 lis')).toMatchObject({ backgroundColor: colors.dark.surfaceSecondary });
  });

  it.each(['light', 'dark'] as const)('keeps the selected border >= 3:1 against its fill and the surface (%s)', (mode) => {
    expect(contrast(colors[mode].primary, colors[mode].primarySoft)).toBeGreaterThanOrEqual(3);
    expect(contrast(colors[mode].primary, colors[mode].surface)).toBeGreaterThanOrEqual(3);
  });

  it('reports the tapped day index', async () => {
    const onSelect = jest.fn();
    await render(<PlanDayPicker dates={dates} selected={0} onSelect={onSelect} />);
    await fireEvent.press(screen.getAllByRole('tab')[2]);
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it('scales a pressed day pill by motion.press.chip (Step 3b)', async () => {
    mockPressIn.mockClear();
    await render(<PlanDayPicker dates={dates} selected={0} onSelect={jest.fn()} />);
    await fireEvent(screen.getAllByRole('tab')[1], 'pressIn');
    expect(mockPressIn).toHaveBeenLastCalledWith(tokens.motion.press.chip);
  });

  it('measures the pill on its outer wrapper so a later selected day scrolls into view (F2)', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    await render(<PlanDayPicker dates={dates} selected={2} onSelect={jest.fn()} />);
    // Nearest host ancestor of the tab = the Animated.View press-scale wrapper.
    let wrapper = screen.getAllByRole('tab')[2].parent;
    while (wrapper && typeof wrapper.type !== 'string') wrapper = wrapper.parent;
    if (!wrapper) throw new Error('pill wrapper missing');
    scrollTo.mockClear();
    // Native onLayout does not bubble: call the wrapper's own handler (fireEvent would climb to DayPill's prop).
    const layout = { nativeEvent: { layout: { x: 400, y: 0, width: 100, height: 48 } } };
    await act(async () => wrapper.props.onLayout?.(layout));
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ x: 400 - tokens.spacing[4] }));
    jest.restoreAllMocks();
  });

  it('animates scrollTo when reduceMotion is false and skips animation when reduceMotion is true (Step P3-b)', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const view = await render(<PlanDayPicker dates={dates} selected={0} onSelect={jest.fn()} />);
    await act(async () => {});
    scrollTo.mockClear();
    await view.rerender(<PlanDayPicker dates={dates} selected={2} onSelect={jest.fn()} />);
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ animated: true }));
    await view.unmount();

    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const reducedView = await render(<PlanDayPicker dates={dates} selected={0} onSelect={jest.fn()} />);
    await act(async () => {});
    scrollTo.mockClear();
    await reducedView.rerender(<PlanDayPicker dates={dates} selected={2} onSelect={jest.fn()} />);
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ animated: false }));
    jest.restoreAllMocks();
  });
});
