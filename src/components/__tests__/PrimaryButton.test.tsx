import { fireEvent, isHiddenFromAccessibility, render, screen } from '@testing-library/react-native';
import { Plus } from 'lucide-react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { PrimaryButton } from '../PrimaryButton';
import { darkTheme, lightTheme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

// Records the timing the press scale animates to (the Reanimated mock turns animations into plain numbers, and the
// press scale never re-renders, so the rendered style cannot show it).
const mockWithTiming = jest.fn((toValue: unknown, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: unknown, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));

const label = 'Utwórz podróż';
const { button } = tokens.components;
const { focusRing } = tokens;
const grant = { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() };

const flat = (element: ReturnType<typeof screen.getByRole>) => StyleSheet.flatten(element.props.style);
const scaleOf = () => {
  const transform = StyleSheet.flatten(screen.getByTestId('primary-button-motion').props.style).transform as
    | { scale: number }[]
    | undefined;
  return transform?.find((entry) => 'scale' in entry)?.scale;
};

afterEach(() => jest.restoreAllMocks());

// Alpine Origin DESIGN §8.1 Primary.
describe.each([
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const)('PrimaryButton (%s)', (_mode, theme, wrapper) => {
  const renderButton = (props: Partial<React.ComponentProps<typeof PrimaryButton>> = {}) =>
    render(<PrimaryButton label={label} onPress={jest.fn()} {...props} />, { wrapper });

  it("size 'dialog' is dialog.actionHeight (48) tall", async () => {
    await render(<PrimaryButton label="Zapisz" size="dialog" onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'Zapisz' })).toHaveStyle({ minHeight: tokens.components.dialog.actionHeight });
  });

  it('reads accessibilityLabel when given, keeping the visible label', async () => {
    await renderButton({ accessibilityLabel: `${label}, funkcja PRO` });
    expect(screen.getByRole('button', { name: `${label}, funkcja PRO` })).toBeOnTheScreen();
    expect(screen.getByText(label)).toBeOnTheScreen();
  });

  it('is a 52dp labelled button in primary with an onPrimary 15/700 label', async () => {
    await renderButton();
    const primary = screen.getByRole('button', { name: label });
    expect(primary).toBeEnabled();
    expect(primary).toHaveStyle({
      backgroundColor: theme.primary,
      minHeight: button.primaryHeight,
      borderRadius: button.radius,
      paddingHorizontal: button.horizontalPadding,
    });
    expect(screen.getByText(label)).toHaveStyle({ ...tokens.typography.scale.button, color: theme.onPrimary });
  });

  it('calls onPress when pressed', async () => {
    const onPress = jest.fn();
    await renderButton({ onPress });
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('uses primaryPressed while pressed', async () => {
    await renderButton();
    const primary = screen.getByRole('button', { name: label });
    await fireEvent(primary, 'responderGrant', grant);
    expect(primary).toHaveStyle({ backgroundColor: theme.primaryPressed });
  });

  it('renders an optional 20dp leading icon, hidden from screen readers', async () => {
    await renderButton({ icon: Plus });
    const icon = screen.getByTestId('primary-button-icon', { includeHiddenElements: true });
    expect(isHiddenFromAccessibility(icon)).toBe(true);
    expect(icon.props.width).toBe(button.leadingIconSize);
    expect(icon.props.stroke).toBe(theme.onPrimary);
  });

  it('disabled: surfaceSecondary and textTertiary instead of opacity, not pressable', async () => {
    const onPress = jest.fn();
    await renderButton({ onPress, disabled: true });
    const primary = screen.getByRole('button', { name: label });
    await fireEvent.press(primary);
    expect(onPress).not.toHaveBeenCalled();
    expect(primary).toBeDisabled();
    expect(flat(primary).backgroundColor).toBe(theme.surfaceSecondary);
    expect(flat(primary).opacity).toBeUndefined();
    expect(screen.getByText(label)).toHaveStyle({ color: theme.textTertiary });
  });

  it('loading: a LoaderCircle in the icon slot, label kept, busy, same size, presses ignored', async () => {
    const onPress = jest.fn();
    await renderButton({ onPress, loading: true });
    const primary = screen.getByRole('button', { name: label });
    await fireEvent.press(primary);
    expect(onPress).not.toHaveBeenCalled();
    expect(primary).toBeBusy();
    expect(primary).toHaveStyle({ backgroundColor: theme.primary, minHeight: button.primaryHeight });
    expect(screen.getByTestId('primary-button-spinner-icon', { includeHiddenElements: true }).props.stroke).toBe(theme.onPrimary);
    expect(screen.getByText(label)).toBeOnTheScreen();
    expect(StyleSheet.flatten(screen.getByTestId('primary-button-spinner-slot').props.style)).toMatchObject({
      width: button.leadingIconSize,
      height: button.leadingIconSize,
    });
  });

  it('focused: a 2dp info ring with a 2dp gap', async () => {
    await renderButton();
    const primary = screen.getByRole('button', { name: label });
    expect(primary).not.toHaveStyle({ outlineWidth: focusRing.width });
    await fireEvent(primary, 'focus');
    expect(primary).toHaveStyle({
      outlineWidth: focusRing.width,
      outlineColor: semantic.info[theme.mode],
      outlineOffset: focusRing.offset,
    });
    await fireEvent(primary, 'blur');
    expect(primary).not.toHaveStyle({ outlineWidth: focusRing.width });
  });
});

describe('PrimaryButton pressed motion', () => {
  it('scales while pressed and back to 1 on release', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<PrimaryButton label={label} onPress={jest.fn()} />);
    const primary = screen.getByRole('button', { name: label });
    expect(scaleOf()).toBe(1);
    mockWithTiming.mockClear();
    await fireEvent(primary, 'pressIn');
    expect(mockWithTiming).toHaveBeenLastCalledWith(tokens.motion.press.button, expect.objectContaining({ duration: tokens.motion.duration.instant }));
    await fireEvent(primary, 'pressOut');
    expect(mockWithTiming).toHaveBeenLastCalledWith(1, expect.objectContaining({ duration: tokens.motion.duration.instant }));
  });

  it('does not scale when the system asks to reduce motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<PrimaryButton label={label} onPress={jest.fn()} />);
    await fireEvent(screen.getByRole('button', { name: label }), 'pressIn');
    expect(scaleOf()).toBe(1);
  });
});
