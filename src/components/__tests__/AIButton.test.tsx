import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { AIButton } from '@/components/AIButton';
import i18n from '@/i18n';
import { darkTheme, lightTheme } from '@/theme/theme';
import { aiGradients, brand, neutral, semantic, tokens } from '@/theme/tokens';
import { DarkThemeScope } from '@/theme/useTheme';

const mockWithTiming = jest.fn((toValue: unknown, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: unknown, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));

const { aiButton } = tokens.components;
const { focusRing, motion } = tokens;
const flat = (element: ReturnType<typeof screen.getByRole>) => StyleSheet.flatten(element.props.style);

beforeEach(async () => {
  mockWithTiming.mockClear();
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
    await act(async () => {});
    await fireEvent(screen.getByRole('button', { name: 'Znajdź miejsca' }), 'pressIn');
    expect(mockWithTiming).toHaveBeenLastCalledWith(
      motion.press.ai,
      expect.objectContaining({ duration: motion.duration.instant }),
    );
  });

  it('does not scale when the system asks to reduce motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<AIButton label="Znajdź miejsca" onPress={jest.fn()} />);
    await act(async () => {});
    await fireEvent(screen.getByRole('button', { name: 'Znajdź miejsca' }), 'pressIn');
    expect(mockWithTiming).not.toHaveBeenCalled();
  });
});

describe('AIButton spinner speed and unique SVG gradient IDs', () => {
  it('rotates the loading spinner at motion.spinnerRotation (800ms), not aiPulse (1400ms)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<AIButton label="Znajdź miejsca" onPress={jest.fn()} loading />);
    await act(async () => {});
    expect(mockWithTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: motion.spinnerRotation }));
  });

  it('gives each AIButton a unique SVG LinearGradient id so two buttons never collide', async () => {
    await render(
      <>
        <AIButton label="Pierwszy" onPress={jest.fn()} />
        <AIButton label="Drugi" onPress={jest.fn()} />
      </>,
    );
    const tree = JSON.stringify(screen.toJSON());
    const ids = new Set(tree.match(/ai-button-sparkles-[^"\\)]+/g) ?? []);
    expect(ids.size).toBe(2);
  });
});

describe('AIButton loading pulse (Step P3-b)', () => {
  it('pulses opacity to aiPulseMinOpacity over half of aiPulse while loading', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<AIButton label="Znajdź miejsca" onPress={jest.fn()} loading />);
    await act(async () => {});
    expect(mockWithTiming).toHaveBeenCalledWith(
      motion.aiPulseMinOpacity,
      expect.objectContaining({ duration: motion.duration.aiPulse / 2 }),
    );
  });

  it('does not pulse when idle or when the system asks to reduce motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const view = await render(<AIButton label="Znajdź miejsca" onPress={jest.fn()} />);
    await act(async () => {});
    expect(mockWithTiming).not.toHaveBeenCalledWith(motion.aiPulseMinOpacity, expect.anything());
    await view.unmount();

    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<AIButton label="Znajdź miejsca" onPress={jest.fn()} loading />);
    await act(async () => {});
    expect(mockWithTiming).not.toHaveBeenCalledWith(motion.aiPulseMinOpacity, expect.anything());
  });
});
