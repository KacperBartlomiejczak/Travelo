import { fireEvent, render, screen } from '@testing-library/react-native';
import { Minus } from 'lucide-react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { darkTheme, lightTheme } from '@/theme/theme';
import { semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const mockWithTiming = jest.fn((toValue: unknown, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: unknown, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));

const label = 'Zmniejsz';
const { iconButton } = tokens.components;
const { focusRing, motion } = tokens;
const grant = { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() };

beforeEach(() => mockWithTiming.mockClear());
afterEach(() => jest.restoreAllMocks());

// Alpine Origin DESIGN §8.2.
describe.each([
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const)('IconButton (%s)', (_mode, theme, wrapper) => {
  const renderButton = (props: Partial<React.ComponentProps<typeof IconButton>> = {}) =>
    render(<IconButton icon={Minus} label={label} onPress={jest.fn()} {...props} />, { wrapper });

  it('plain (default): a labelled 48dp transparent button, radius 12, that calls onPress', async () => {
    const onPress = jest.fn();
    await renderButton({ onPress });
    const button = screen.getByRole('button', { name: label });
    expect(button).toBeEnabled();
    expect(button).toHaveStyle({
      width: iconButton.size,
      height: iconButton.size,
      borderRadius: iconButton.radius,
      backgroundColor: 'transparent',
    });
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('draws a 20dp icon in the icon color', async () => {
    await renderButton();
    const icon = screen.getByTestId('icon-button-icon', { includeHiddenElements: true });
    expect(icon.props.width).toBe(iconButton.iconSize);
    expect(icon.props.stroke).toBe(theme.icon);
  });

  it('plain: surfaceSecondary while pressed', async () => {
    await renderButton();
    const button = screen.getByRole('button', { name: label });
    await fireEvent(button, 'responderGrant', grant);
    expect(button).toHaveStyle({ backgroundColor: theme.surfaceSecondary });
  });

  it('floating: a 48dp circle on surfaceElevated with level 2 elevation', async () => {
    await renderButton({ variant: 'floating' });
    const button = screen.getByRole('button', { name: label });
    expect(button).toHaveStyle({
      width: iconButton.size,
      height: iconButton.size,
      borderRadius: iconButton.floatingRadius,
      backgroundColor: theme.surfaceElevated,
    });
    expect(StyleSheet.flatten(button.props.style)).toMatchObject(theme.elevation.level2);
  });

  it.each(['plain', 'floating'] as const)('%s disabled: textTertiary icon, no opacity, not pressable', async (variant) => {
    const onPress = jest.fn();
    await renderButton({ variant, disabled: true, onPress });
    const button = screen.getByRole('button', { name: label });
    expect(button).toBeDisabled();
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    expect(StyleSheet.flatten(button.props.style).opacity).toBeUndefined();
    expect(screen.getByTestId('icon-button-icon', { includeHiddenElements: true }).props.stroke).toBe(theme.textTertiary);
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('focused: a 2dp info ring', async () => {
    await renderButton();
    const button = screen.getByRole('button', { name: label });
    expect(button).not.toHaveStyle({ outlineWidth: focusRing.width });
    await fireEvent(button, 'focus');
    expect(button).toHaveStyle({
      outlineWidth: focusRing.width,
      outlineOffset: focusRing.offset,
      outlineColor: semantic.info[theme.mode],
    });
    await fireEvent(button, 'blur');
    expect(button).not.toHaveStyle({ outlineWidth: focusRing.width });
  });

  it('loading (DESIGN §8.2): shows 18dp spinner, hides icon, sets busy + disabled, blocks press', async () => {
    const onPress = jest.fn();
    await renderButton({ loading: true, onPress });
    const button = screen.getByRole('button', { name: label });
    expect(button).toBeDisabled();
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ busy: true, disabled: true }));
    expect(screen.queryByTestId('icon-button-icon', { includeHiddenElements: true })).toBeNull();
    const spinnerIcon = screen.getByTestId('icon-button-spinner-icon', { includeHiddenElements: true });
    expect(spinnerIcon.props.width).toBe(iconButton.spinnerSize);
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('IconButton press motion', () => {
  it('animates scale to motion.press.chip on pressIn and back to 1 on pressOut', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<IconButton icon={Minus} label={label} onPress={jest.fn()} />);
    const button = screen.getByRole('button', { name: label });
    await fireEvent(button, 'pressIn');
    expect(mockWithTiming).toHaveBeenLastCalledWith(
      motion.press.chip,
      expect.objectContaining({ duration: motion.duration.instant }),
    );
    await fireEvent(button, 'pressOut');
    expect(mockWithTiming).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ duration: motion.duration.instant }),
    );
  });
});
