import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { Easing } from 'react-native-reanimated';

import { Checkbox } from '@/components/Checkbox';
import * as haptics from '@/hooks/haptics';
import { darkTheme, lightTheme } from '@/theme/theme';
import { components, focusRing, layout, motion, semantic } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// Records timing configs (the Reanimated mock turns animations into their target values).
const mockWithTiming = jest.fn((toValue: unknown, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: unknown, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));
const fastCalls = () => mockWithTiming.mock.calls.filter(([, config]) => config?.duration === motion.duration.fast);
afterEach(() => jest.restoreAllMocks());

const modes = [
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const;

type Box = { props: { style: object } };
const boxOf = () => StyleSheet.flatten((screen.getByRole('checkbox').children[0] as unknown as Box).props.style);

describe('Checkbox', () => {
  describe.each(modes)('%s mode', (_name, theme, wrapper) => {
    it('unchecked: surface box with a border', async () => {
      await render(<Checkbox checked={false} onChange={() => {}} label="I agree" />, { wrapper });
      expect(boxOf()).toMatchObject({ backgroundColor: theme.surface, borderColor: theme.border, borderWidth: components.input.borderWidth });
    });

    it('checked: primary box with an onPrimary check mark', async () => {
      await render(<Checkbox checked onChange={() => {}} label="I agree" />, { wrapper });
      expect(boxOf()).toMatchObject({ backgroundColor: theme.primary, borderColor: theme.primary });
      expect(screen.getByTestId('checkbox-check', { includeHiddenElements: true }).props.stroke).toBe(theme.onPrimary);
    });

    it('disabled: surfaceSecondary box, textTertiary check and label', async () => {
      await render(<Checkbox checked onChange={() => {}} label="I agree" disabled />, { wrapper });
      expect(boxOf()).toMatchObject({ backgroundColor: theme.surfaceSecondary });
      expect(screen.getByTestId('checkbox-check', { includeHiddenElements: true }).props.stroke).toBe(theme.textTertiary);
      expect(screen.getByText('I agree')).toHaveStyle({ color: theme.textTertiary });
    });

    it('focused: info focus ring', async () => {
      await render(<Checkbox checked={false} onChange={() => {}} label="I agree" />, { wrapper });
      await fireEvent(screen.getByRole('checkbox'), 'focus');
      expect(screen.getByRole('checkbox')).toHaveStyle({ outlineWidth: focusRing.width, outlineColor: semantic.info[theme.mode] });
    });
  });

  it('has a 48dp touch target', async () => {
    await render(<Checkbox checked={false} onChange={() => {}} label="I agree" />);
    expect(screen.getByRole('checkbox')).toHaveStyle({ minHeight: layout.touchTarget });
  });

  it('is a checkbox that reports the opposite value on press', async () => {
    const onChange = jest.fn();
    await render(<Checkbox checked={false} onChange={onChange} label="I agree" />);
    const box = screen.getByRole('checkbox');
    expect(box).not.toBeChecked();
    await fireEvent.press(box);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByText('I agree')).toBeTruthy();
  });

  it('exposes the checked state and shows a check mark', async () => {
    const onChange = jest.fn();
    await render(<Checkbox checked onChange={onChange} label="I agree" />);
    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(screen.getByTestId('checkbox-check', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it('does not press when disabled and exposes it', async () => {
    const onChange = jest.fn();
    await render(<Checkbox checked={false} onChange={onChange} label="I agree" disabled />);
    expect(screen.getByRole('checkbox')).toBeDisabled();
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders a label that can hold a link', async () => {
    await render(<Checkbox checked={false} onChange={() => {}} label={<Text>Accept the <Text>terms</Text></Text>} testID="terms" />);
    expect(screen.getByText('terms')).toBeTruthy();
    expect(screen.getByRole('checkbox')).toBeTruthy();
    expect(screen.getByTestId('terms')).toBeTruthy();
  });
  it('triggers selection haptics when toggled and not when disabled (Step P3-b)', async () => {
    const selection = jest.spyOn(haptics, 'selection');
    const view = await render(<Checkbox checked={false} onChange={() => {}} label="I agree" />);
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(selection).toHaveBeenCalledTimes(1);

    selection.mockClear();
    await view.rerender(<Checkbox checked={false} onChange={() => {}} label="I agree" disabled />);
    await fireEvent.press(screen.getByRole('checkbox'));
    expect(selection).not.toHaveBeenCalled();
  });
});

describe('Checkbox check motion (M4)', () => {
  const checkStyle = () => StyleSheet.flatten(screen.getByTestId('checkbox-check-motion', { includeHiddenElements: true }).props.style);

  it('eases the box colour and fades + scales the check in over motion.duration.fast with easeOutStrong', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    const view = await render(<Checkbox checked={false} onChange={() => {}} label="I agree" />);
    expect(checkStyle()).toMatchObject({ opacity: 0, transform: [{ scale: motion.enterScale }] });
    mockWithTiming.mockClear();
    await view.rerender(<Checkbox checked onChange={() => {}} label="I agree" />);
    expect(fastCalls().map(([value]) => value)).toEqual(expect.arrayContaining([lightTheme.primary, 1]));
    expect(bezier).toHaveBeenCalledWith(...motion.easing.easeOutStrong);
    expect(checkStyle()).toMatchObject({ opacity: 1, transform: [{ scale: 1 }] });
  });

  it('while reduced motion is still unknown: no timing and no scale on the check (R3)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    const view = await render(<Checkbox checked={false} onChange={() => {}} label="I agree" />);
    mockWithTiming.mockClear();
    await view.rerender(<Checkbox checked onChange={() => {}} label="I agree" />);
    expect(fastCalls()).toHaveLength(0);
    expect(checkStyle().opacity).toBe(1);
    expect(checkStyle().transform).toBeUndefined();
  });

  it('under reduced motion: no timing and no scale on the check', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const view = await render(<Checkbox checked={false} onChange={() => {}} label="I agree" />);
    mockWithTiming.mockClear();
    await view.rerender(<Checkbox checked onChange={() => {}} label="I agree" />);
    expect(fastCalls()).toHaveLength(0);
    expect(boxOf()).toMatchObject({ backgroundColor: lightTheme.primary });
    expect(checkStyle().opacity).toBe(1);
    expect(checkStyle().transform).toBeUndefined();
  });
});
