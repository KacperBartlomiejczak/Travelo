import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { AIButton } from '@/components/AIButton';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { aiGradients, brand, neutral, semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const { aiButton } = tokens.components;
const { focusRing, motion } = tokens;
const flat = (element: ReturnType<typeof screen.getByRole>) => StyleSheet.flatten(element.props.style);
const scaleOf = () => {
  const transform = StyleSheet.flatten(screen.getByTestId('ai-button-motion').props.style).transform as
    | { scale: number }[]
    | undefined;
  return transform?.find((entry) => 'scale' in entry)?.scale;
};

beforeEach(async () => {
  await i18n.changeLanguage('pl');
});
afterEach(() => jest.restoreAllMocks());

// DESIGN §2.6 aiButton and README `.btn-ai`.
describe.each([
  ['light', lightTheme, undefined],
  ['dark', darkTheme, DarkThemeScope],
] as const)('AIButton (%s)', (_mode, theme, wrapper) => {
  const renderButton = (props: Partial<React.ComponentProps<typeof AIButton>> = {}) =>
    render(<AIButton label="Znajdź miejsca" onPress={jest.fn()} {...props} />, { wrapper });

  it('is a 52dp gradient frame around a 40dp evergreen core with a white aiButtonLabel', async () => {
    const onPress = jest.fn();
    await renderButton({ onPress });
    const button = screen.getByRole('button', { name: 'Znajdź miejsca' });
    expect(button).toHaveStyle({ minHeight: aiButton.height, borderRadius: aiButton.radius, padding: aiButton.padding });
    const gradient = screen.getByTestId('ai-button-gradient');
    expect(gradient.props.colors).toHaveLength(aiGradients.button.colors.length); // processed to numbers by the mock
    expect(gradient.props.locations).toEqual(aiGradients.button.locations);
    expect(screen.getByTestId('ai-button-core')).toHaveStyle({
      minHeight: aiButton.innerHeight,
      borderRadius: aiButton.innerRadius,
      backgroundColor: brand.evergreen,
    });
    expect(screen.getByText('Znajdź miejsca')).toHaveStyle({ ...tokens.typography.component.aiButtonLabel, color: neutral[0] });
    expect(screen.getByTestId('ai-button-icon', { includeHiddenElements: true })).toBeOnTheScreen();
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('pressed: opacity .88', async () => {
    await renderButton();
    const button = screen.getByRole('button', { name: 'Znajdź miejsca' });
    expect(flat(button).opacity).toBeUndefined();
    await fireEvent(button, 'responderGrant', { nativeEvent: { timestamp: Date.now() }, persist: jest.fn() });
    expect(button).toHaveStyle({ opacity: motion.pressedOpacityAI });
  });

  it('loading: spinner and the localized thinking label, gradient kept, busy, not pressable', async () => {
    const onPress = jest.fn();
    await renderButton({ loading: true, onPress });
    const button = screen.getByRole('button', { name: 'Myślę…' });
    expect(button).toBeBusy();
    expect(screen.getByTestId('ai-button-gradient')).toBeOnTheScreen();
    expect(screen.getByTestId('ai-button-spinner', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByText('Znajdź miejsca')).toBeNull();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('disabled: neutral surfaceSecondary and textTertiary, no gradient, not pressable', async () => {
    const onPress = jest.fn();
    await renderButton({ disabled: true, onPress });
    const button = screen.getByRole('button', { name: 'Znajdź miejsca' });
    expect(button).toBeDisabled();
    expect(flat(button).backgroundColor).toBe(theme.surfaceSecondary);
    expect(screen.queryByTestId('ai-button-gradient')).toBeNull();
    expect(screen.getByText('Znajdź miejsca')).toHaveStyle({ color: theme.textTertiary });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('can carry a longer screen-reader label; focused shows a 2dp info ring', async () => {
    await renderButton({ accessibilityLabel: 'Znajdź miejsca, AI' });
    const button = screen.getByRole('button', { name: 'Znajdź miejsca, AI' });
    await fireEvent(button, 'focus');
    expect(button).toHaveStyle({
      outlineWidth: focusRing.width,
      outlineOffset: focusRing.offset,
      outlineColor: semantic.info[theme.mode],
    });
  });
});

describe('AIButton pressed motion', () => {
  it('scales to the ai press scale', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<AIButton label="Znajdź miejsca" onPress={jest.fn()} />);
    await fireEvent(screen.getByRole('button', { name: 'Znajdź miejsca' }), 'pressIn');
    expect(scaleOf()).toBe(motion.press.ai);
  });

  it('does not scale when the system asks to reduce motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<AIButton label="Znajdź miejsca" onPress={jest.fn()} />);
    await fireEvent(screen.getByRole('button', { name: 'Znajdź miejsca' }), 'pressIn');
    expect(scaleOf()).toBe(1);
  });
});
