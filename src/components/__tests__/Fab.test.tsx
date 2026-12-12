import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { Fab } from '@/components/Fab';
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

const { fab } = tokens.components;
const { focusRing } = tokens;
const scaleOf = () => {
  const transform = StyleSheet.flatten(screen.getByTestId('fab-motion').props.style).transform as { scale: number }[] | undefined;
  return transform?.find((entry) => 'scale' in entry)?.scale;
};

afterEach(() => jest.restoreAllMocks());

// DESIGN §8.3: 56 dp pill, primary, level 2, a 24 dp Plus.
describe.each([
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const)('Fab (%s)', (_mode, theme, wrapper) => {
  const renderFab = (onPress = jest.fn()) => render(<Fab label="Dodaj wydatek" onPress={onPress} />, { wrapper });

  it('is a labelled button that presses', async () => {
    const onPress = jest.fn();
    await renderFab(onPress);
    await fireEvent.press(screen.getByRole('button', { name: 'Dodaj wydatek' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('uses the FAB tokens', async () => {
    await renderFab();
    const button = screen.getByRole('button', { name: 'Dodaj wydatek' });
    expect(button).toHaveStyle({ width: fab.size, height: fab.size, borderRadius: fab.radius, backgroundColor: theme.primary });
    expect(StyleSheet.flatten(button.props.style)).toMatchObject(theme.elevation.level2);
    const icon = screen.getByTestId('fab-icon', { includeHiddenElements: true });
    expect(icon.props.width).toBe(fab.iconSize);
    expect(icon.props.stroke).toBe(theme.onPrimary);
  });

  it('pressed: primaryPressed; focused: a 2dp info ring', async () => {
    await renderFab();
    const button = screen.getByRole('button', { name: 'Dodaj wydatek' });
    await fireEvent(button, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
    expect(button).toHaveStyle({ backgroundColor: theme.primaryPressed });
    await fireEvent(button, 'focus');
    expect(button).toHaveStyle({
      outlineWidth: focusRing.width,
      outlineOffset: focusRing.offset,
      outlineColor: semantic.info[theme.mode],
    });
  });
});

describe('Fab pressed motion', () => {
  it('scales to the fab press scale', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<Fab label="Dodaj wydatek" onPress={jest.fn()} />);
    mockWithTiming.mockClear();
    await fireEvent(screen.getByRole('button', { name: 'Dodaj wydatek' }), 'pressIn');
    expect(mockWithTiming).toHaveBeenLastCalledWith(tokens.motion.press.fab, expect.objectContaining({ duration: tokens.motion.duration.instant }));
    await fireEvent(screen.getByRole('button', { name: 'Dodaj wydatek' }), 'pressOut');
    expect(mockWithTiming).toHaveBeenLastCalledWith(1, expect.objectContaining({ duration: tokens.motion.duration.instant }));
  });

  it('does not scale when the system asks to reduce motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<Fab label="Dodaj wydatek" onPress={jest.fn()} />);
    await fireEvent(screen.getByRole('button', { name: 'Dodaj wydatek' }), 'pressIn');
    expect(scaleOf()).toBe(1);
  });
});
