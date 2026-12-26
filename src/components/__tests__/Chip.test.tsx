import * as Haptics from 'expo-haptics';
import { Moon } from 'lucide-react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { Chip } from '@/components/Chip';
import { darkTheme, lightTheme } from '@/theme/theme';
import { components, focusRing, motion, interestColors, semantic, typography } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// Records timing configs (the Reanimated mock turns animations into their target values).
const mockWithTiming = jest.fn((toValue: unknown, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: unknown, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));
const fastCalls = () => mockWithTiming.mock.calls.filter(([, config]) => config?.duration === motion.duration.fast);
afterEach(() => jest.restoreAllMocks());

const { chip } = components;
const checkSize = chip.iconSize;
const flat = (element: ReturnType<typeof screen.getByRole>) => StyleSheet.flatten(element.props.style);

const press = (element: ReturnType<typeof screen.getByRole>) =>
  fireEvent(element, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
const release = (element: ReturnType<typeof screen.getByRole>) =>
  fireEvent(element, 'pressOut');
// The pressed colour is its own layer so press feedback (instant) and selection (fast) never share a duration.
const overlay = () => StyleSheet.flatten(screen.getByTestId('chip-press-overlay', { includeHiddenElements: true }).props.style);

const modes = [
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const;

// DESIGN §8.6, alpine.css .chip / .chip.on / .chip-sm.
describe('Chip', () => {
  it('is a checkbox that toggles', async () => {
    const onToggle = jest.fn();
    await render(<Chip label="Plaże" selected={false} onToggle={onToggle} />);
    const target = screen.getByRole('checkbox', { name: 'Plaże' });
    expect(target).not.toBeChecked();
    await fireEvent.press(target);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('a toggle gives one selection haptic; rendering or a new selected prop gives none (M11)', async () => {
    jest.mocked(Haptics.selectionAsync).mockClear();
    const view = await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    await view.rerender(<Chip label="Plaże" selected onToggle={() => {}} />);
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  });

  it('is a radio in single-choice mode, with the same check mark when selected (D37)', async () => {
    const onToggle = jest.fn();
    await render(
      <>
        <Chip label="THB" selected onToggle={onToggle} role="radio" />
        <Chip label="PLN" selected={false} onToggle={onToggle} role="radio" />
      </>,
    );
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.getByRole('radio', { name: 'THB' })).toBeChecked();
    const other = screen.getByRole('radio', { name: 'PLN' });
    expect(other).not.toBeChecked();
    expect(screen.getAllByTestId('chip-check', { includeHiddenElements: true })).toHaveLength(1);
    await fireEvent.press(other);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  describe.each(modes)('%s mode', (_name, theme, wrapper) => {
    it('unselected: surfaceSecondary, transparent border, textSecondary label, 36 dp, fully rounded', async () => {
      await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />, { wrapper });
      expect(screen.getByRole('checkbox')).toHaveStyle({
        minHeight: chip.visualHeight,
        borderRadius: chip.radius,
        borderWidth: chip.borderWidth,
        borderColor: 'transparent',
        backgroundColor: theme.surfaceSecondary,
      });
      expect(screen.getByText('Plaże')).toHaveStyle({ ...typography.scale.label, color: theme.textSecondary });
      expect(screen.queryByTestId('chip-check', { includeHiddenElements: true })).toBeNull();
    });

    it('selected without a category (filter / currency pill): primarySoft, 1 px primary border, primary text, check mark', async () => {
      await render(<Chip label="PLN" selected onToggle={() => {}} />, { wrapper });
      const target = screen.getByRole('checkbox', { name: 'PLN' });
      expect(target).toBeChecked();
      expect(target).toHaveStyle({ backgroundColor: theme.primarySoft, borderWidth: chip.borderWidth, borderColor: theme.primary });
      expect(screen.getByText('PLN')).toHaveStyle({ color: theme.primary });
      const check = screen.getByTestId('chip-check', { includeHiddenElements: true });
      expect(check.props.width).toBe(checkSize);
      expect(check.props.stroke).toBe(theme.primary);
    });

    it.each(Object.keys(interestColors) as (keyof typeof interestColors)[])(
      'selected %s: interest colours of the mode',
      async (category) => {
        await render(<Chip label="X" selected category={category} onToggle={() => {}} />, { wrapper });
        const palette = interestColors[category][theme.mode];
        expect(screen.getByRole('checkbox')).toHaveStyle({ backgroundColor: palette.background, borderColor: palette.border });
        expect(screen.getByText('X')).toHaveStyle({ color: palette.foreground });
      },
    );

    it('unselected with a category stays neutral', async () => {
      await render(<Chip label="X" selected={false} category="food" onToggle={() => {}} />, { wrapper });
      expect(screen.getByRole('checkbox')).toHaveStyle({ backgroundColor: theme.surfaceSecondary, borderColor: 'transparent' });
    });

    it('is surfaceTertiary while an unselected chip is pressed', async () => {
      await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />, { wrapper });
      expect(overlay()).toMatchObject({ backgroundColor: theme.surfaceTertiary, opacity: 0 });
      await press(screen.getByRole('checkbox'));
      expect(overlay()).toMatchObject({ backgroundColor: theme.surfaceTertiary, opacity: 1 });
    });

    it('shows an info focus ring while focused, without changing the size', async () => {
      await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />, { wrapper });
      const target = screen.getByRole('checkbox');
      const before = flat(target);
      await fireEvent(target, 'focus');
      const focused = flat(screen.getByRole('checkbox'));
      expect(focused.outlineWidth).toBe(focusRing.width);
      expect(focused.outlineOffset).toBe(focusRing.offset);
      expect(focused.outlineColor).toBe(semantic.info[theme.mode]);
      expect(focused.paddingLeft).toBe(before.paddingLeft);
      await fireEvent(target, 'blur');
      expect(flat(screen.getByRole('checkbox')).outlineWidth).toBeUndefined();
    });

    it('can be disabled: no toggle, announced as disabled, surfaceSecondary with textTertiary, no opacity', async () => {
      const onToggle = jest.fn();
      await render(<Chip label="Plaże" selected category="food" onToggle={onToggle} disabled />, { wrapper });
      const target = screen.getByRole('checkbox', { name: 'Plaże' });
      expect(target).toBeDisabled();
      expect(target).toHaveStyle({ backgroundColor: theme.surfaceSecondary, borderColor: 'transparent' });
      expect(flat(target).opacity).toBeUndefined();
      expect(screen.getByText('Plaże')).toHaveStyle({ color: theme.textTertiary });
      expect(screen.getByTestId('chip-check', { includeHiddenElements: true }).props.stroke).toBe(theme.textTertiary);
      await fireEvent.press(target);
      expect(onToggle).not.toHaveBeenCalled();
    });
  });

  it('sm: 28 dp tall, 10 dp padding, 4 dp icon gap, still a 48 dp touch target', async () => {
    await render(<Chip label="Plaże" selected onToggle={() => {}} size="sm" />);
    const target = screen.getByRole('checkbox');
    expect(target).toHaveStyle({ minHeight: chip.compactHeight, paddingLeft: chip.compactHorizontalPadding, gap: chip.compactIconGap });
    const { hitSlop } = target.props;
    expect(chip.compactHeight + hitSlop.top + hitSlop.bottom).toBe(chip.hitHeight);
  });

  it('md has a 48 dp touch target although it is 36 dp tall', async () => {
    await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    const { hitSlop } = screen.getByRole('checkbox').props;
    expect(hitSlop).toEqual({ top: 6, bottom: 6, left: 0, right: 0 });
    expect(chip.visualHeight + hitSlop.top + hitSlop.bottom).toBe(chip.hitHeight);
  });

  it('grows and wraps with large text instead of clipping (§3.4)', async () => {
    await render(<Chip label="Aquaparki i parki rozrywki" selected={false} onToggle={() => {}} />);
    expect(screen.getByRole('checkbox')).not.toHaveStyle({ height: chip.visualHeight });
    expect(screen.getByRole('checkbox')).toHaveStyle({ maxWidth: '100%' });
    expect(screen.getByText('Aquaparki i parki rozrywki')).toHaveStyle({ flexShrink: 1 });
  });

  it('keeps the same width selected and unselected: the check mark room moves into the padding', async () => {
    const sides = () => {
      const style = flat(screen.getByRole('checkbox'));
      return { left: style.paddingLeft as number, right: style.paddingRight as number, gap: style.gap as number };
    };
    await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    const unselected = sides();
    await screen.rerender(<Chip label="Plaże" selected onToggle={() => {}} />);
    const selected = sides();
    expect(selected.left).toBe(chip.horizontalPadding);
    expect(unselected.left + unselected.right).toBe(selected.left + selected.right + checkSize + selected.gap);
  });

  it('is enabled by default and uses no opacity', async () => {
    await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    expect(screen.getByRole('checkbox')).toBeEnabled();
    expect(flat(screen.getByRole('checkbox')).opacity).toBeUndefined();
  });
});

describe('Chip selection motion (M4)', () => {
  it('eases fill, border and text to the selected colours over motion.duration.fast with easeOutStrong', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    const view = await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    mockWithTiming.mockClear();
    await view.rerender(<Chip label="Plaże" selected onToggle={() => {}} />);
    const targets = fastCalls().map(([value]) => value);
    expect(targets).toEqual(expect.arrayContaining([lightTheme.primarySoft, lightTheme.primary]));
    expect(bezier).toHaveBeenCalledWith(...motion.easing.easeOutStrong);
    expect(screen.getByRole('checkbox')).toHaveStyle({ backgroundColor: lightTheme.primarySoft, borderColor: lightTheme.primary });
  });

  const instantCalls = () => mockWithTiming.mock.calls.filter(([, config]) => config?.duration === motion.duration.instant);

  it('press in/out eases the pressed layer over motion.duration.instant, not fast', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    mockWithTiming.mockClear();
    await press(screen.getByRole('checkbox'));
    // The mock re-runs every animated style per render, so unchanged selection colours re-issue fast timings to the same target.
    expect(instantCalls().map(([value]) => value)).toContain(1);
    expect(fastCalls().map(([value]) => value)).not.toContain(1);
    mockWithTiming.mockClear();
    await release(screen.getByRole('checkbox'));
    expect(instantCalls().map(([value]) => value)).toContain(0);
    expect(fastCalls().map(([value]) => value)).not.toContain(0);
  });

  it('press then toggle: the selection colour uses fast', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const view = await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    await press(screen.getByRole('checkbox'));
    await release(screen.getByRole('checkbox'));
    mockWithTiming.mockClear();
    await view.rerender(<Chip label="Plaże" selected onToggle={() => {}} />);
    expect(fastCalls().map(([value]) => value)).toEqual(expect.arrayContaining([lightTheme.primarySoft, lightTheme.primary]));
  });

  it('an external selection change after a press (e.g. clear filters) uses fast', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const view = await render(<Chip label="Plaże" selected onToggle={() => {}} />);
    await press(screen.getByRole('checkbox'));
    await release(screen.getByRole('checkbox'));
    mockWithTiming.mockClear();
    await view.rerender(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    expect(fastCalls().map(([value]) => value)).toEqual(expect.arrayContaining([lightTheme.surfaceSecondary, lightTheme.textSecondary]));
  });

  it('switches colours instantly under reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const view = await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    mockWithTiming.mockClear();
    await view.rerender(<Chip label="Plaże" selected onToggle={() => {}} />);
    expect(fastCalls()).toHaveLength(0);
    expect(screen.getByRole('checkbox')).toHaveStyle({ backgroundColor: lightTheme.primarySoft, borderColor: lightTheme.primary });
  });

  it('animates press scale via Reanimated (motion.press.chip over instant with easeOutStrong), no static jump', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    mockWithTiming.mockClear();
    await press(screen.getByRole('checkbox'));
    expect(instantCalls().map(([value]) => value)).toContain(motion.press.chip);
    expect(bezier).toHaveBeenCalledWith(...motion.easing.easeOutStrong);
    // Static style object on Pressable must not hard-set scale; scale comes from animated style.
    const rawStyles = screen.getByRole('checkbox').props.style as Record<string, unknown>[];
    expect(rawStyles[0]).not.toHaveProperty('transform');
    mockWithTiming.mockClear();
    await release(screen.getByRole('checkbox'));
    expect(instantCalls().map(([value]) => value)).toContain(1);
  });

  it('does not animate press scale when reduced motion is unknown (null) or enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    mockWithTiming.mockClear();
    await press(screen.getByRole('checkbox'));
    expect(instantCalls().map(([value]) => value)).not.toContain(motion.press.chip);
  });
});

// friends-edit step 5: an optional icon sits in the check mark's place while unselected, so toggling never changes the width.
describe('Chip with an icon', () => {
  const iconOf = () => screen.getByTestId('chip-icon', { includeHiddenElements: true });

  it('shows the icon, at the check mark size, while unselected; the check mark replaces it when selected', async () => {
    const view = await render(<Chip label="Plaże" icon={Moon} selected={false} onToggle={() => {}} />);
    expect(iconOf().props.width).toBe(checkSize);
    expect(screen.queryByTestId('chip-check', { includeHiddenElements: true })).toBeNull();
    await view.rerender(<Chip label="Plaże" icon={Moon} selected onToggle={() => {}} />);
    expect(screen.queryByTestId('chip-icon', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('chip-check', { includeHiddenElements: true })).toBeTruthy();
  });

  it('keeps the same horizontal padding selected and unselected, so the chip is as wide either way', async () => {
    const view = await render(<Chip label="Plaże" icon={Moon} selected={false} onToggle={() => {}} />);
    const unselected = flat(screen.getByRole('checkbox'));
    await view.rerender(<Chip label="Plaże" icon={Moon} selected onToggle={() => {}} />);
    const selected = flat(screen.getByRole('checkbox'));
    expect(unselected.paddingLeft).toBe(chip.horizontalPadding);
    expect(unselected.paddingLeft).toBe(selected.paddingLeft);
    expect(unselected.paddingRight).toBe(selected.paddingRight);
    expect(unselected.gap).toBe(selected.gap);
  });

  it('is hidden from screen readers and does not change the accessible name or state', async () => {
    await render(<Chip label="Plaże" icon={Moon} selected={false} onToggle={() => {}} />);
    expect(screen.queryByTestId('chip-icon')).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Plaże' })).not.toBeChecked();
  });

  it('takes its colour from the label: textSecondary, and textTertiary when disabled', async () => {
    const view = await render(<Chip label="Plaże" icon={Moon} selected={false} onToggle={() => {}} />);
    expect(iconOf().props.stroke).toBe(lightTheme.textSecondary);
    await view.rerender(<Chip label="Plaże" icon={Moon} selected={false} disabled onToggle={() => {}} />);
    expect(iconOf().props.stroke).toBe(lightTheme.textTertiary);
  });

  it('without an icon it is exactly as before: no icon, padding keeps the room of the check mark', async () => {
    await render(<Chip label="Plaże" selected={false} onToggle={() => {}} />);
    expect(screen.queryByTestId('chip-icon', { includeHiddenElements: true })).toBeNull();
    expect(flat(screen.getByRole('checkbox')).paddingLeft).toBe(chip.horizontalPadding + (chip.iconSize + chip.iconGap) / 2);
  });

  it('still toggles on press', async () => {
    const onToggle = jest.fn();
    await render(<Chip label="Plaże" icon={Moon} selected={false} onToggle={onToggle} />);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Plaże' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
