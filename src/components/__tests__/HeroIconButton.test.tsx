import { fireEvent, isHiddenFromAccessibility, render, screen } from '@testing-library/react-native';
import { Menu } from 'lucide-react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { HeroIconButton } from '@/components/HeroIconButton';
import { darkTheme, lightTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const mockWithTiming = jest.fn((toValue: unknown, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: unknown, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));

const label = 'Otwórz listę podróży';
const { iconButton } = tokens.components;

beforeEach(() => mockWithTiming.mockClear());
afterEach(() => jest.restoreAllMocks());

// DESIGN §8.2 floating variant over the trip photo.
describe.each([
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const)('HeroIconButton (%s)', (_mode, theme, wrapper) => {
  const renderButton = (props: Partial<React.ComponentProps<typeof HeroIconButton>> = {}) =>
    render(<HeroIconButton icon={Menu} label={label} onPress={jest.fn()} {...props} />, { wrapper });

  it('is a labelled button that calls onPress', async () => {
    const onPress = jest.fn();
    await renderButton({ onPress });
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is a 48dp surfaceElevated circle with level 2 elevation and no opacity', async () => {
    await renderButton();
    const button = screen.getByRole('button', { name: label });
    expect(button).toHaveStyle({
      width: iconButton.size,
      height: iconButton.size,
      borderRadius: iconButton.floatingRadius,
      backgroundColor: theme.surfaceElevated,
    });
    expect(StyleSheet.flatten(button.props.style)).toMatchObject(theme.elevation.level2);
    expect(StyleSheet.flatten(button.props.style).opacity).toBeUndefined();
  });

  it('draws an icon in the icon color, hidden from screen readers', async () => {
    await renderButton();
    const icon = screen.getByTestId('hero-icon-button-icon', { includeHiddenElements: true });
    expect(isHiddenFromAccessibility(icon)).toBe(true);
    expect(icon.props.stroke).toBe(theme.icon);
  });

  it('disabled (D30): textTertiary icon, marked disabled, not pressable', async () => {
    const onPress = jest.fn();
    await renderButton({ onPress, disabled: true });
    const button = screen.getByRole('button', { name: label });
    expect(button).toBeDisabled();
    expect(screen.getByTestId('hero-icon-button-icon', { includeHiddenElements: true }).props.stroke).toBe(theme.textTertiary);
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('HeroIconButton press motion', () => {
  it('inherits usePressScale(motion.press.chip) from IconButton', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<HeroIconButton icon={Menu} label={label} onPress={jest.fn()} />);
    await fireEvent(screen.getByRole('button', { name: label }), 'pressIn');
    expect(mockWithTiming).toHaveBeenLastCalledWith(
      tokens.motion.press.chip,
      expect.objectContaining({ duration: tokens.motion.duration.instant }),
    );
  });
});
