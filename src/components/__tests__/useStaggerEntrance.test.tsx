import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import Animated, { Easing } from 'react-native-reanimated';

import { useStaggerEntrance } from '@/components/useStaggerEntrance';
import { tokens } from '@/theme/tokens';

const mockWithTiming = jest.fn((toValue: number, _config?: { duration?: number; easing?: unknown }) => toValue);
const mockWithDelay = jest.fn((_delayMs: number, animation: number) => animation);
const mockCancelAnimation = jest.fn();

jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
  withDelay: (delayMs: number, animation: number) => mockWithDelay(delayMs, animation),
  cancelAnimation: (value: unknown) => mockCancelAnimation(value),
}));

function Probe({ index }: { index: number }) {
  const style = useStaggerEntrance(index);
  return <Animated.View testID={`item-${index}`} style={style} />;
}

const styleOf = (index: number) => StyleSheet.flatten(screen.getByTestId(`item-${index}`).props.style);
const translateYOf = (index: number) => {
  const transform = styleOf(index).transform as { translateY: number }[] | undefined;
  return transform?.find((entry) => 'translateY' in entry)?.translateY;
};

beforeEach(() => {
  mockWithTiming.mockClear();
  mockWithDelay.mockClear();
  mockCancelAnimation.mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe('useStaggerEntrance', () => {
  it('does not trap elements at opacity 0 while reduced motion is still unknown (null)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    await render(<Probe index={0} />);
    expect(styleOf(0).opacity).toBe(1);
    expect(translateYOf(0)).toBe(0);
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(mockWithDelay).not.toHaveBeenCalled();
  });

  it('renders immediately at opacity 1 and translateY 0 when reduced motion is enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<Probe index={2} />);
    await act(async () => {});
    expect(styleOf(2).opacity).toBe(1);
    expect(translateYOf(2)).toBe(0);
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(mockWithDelay).not.toHaveBeenCalled();
  });

  it('animates index 0 over welcomeRevealed.duration with easeOutStrong and no delay', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    await render(<Probe index={0} />);
    await act(async () => {});
    expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOutStrong);
    expect(mockWithTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: tokens.motion.welcomeRevealed.duration }),
    );
    expect(mockWithDelay).not.toHaveBeenCalled();
  });

  it.each([
    [2, 90],
    [3, 120],
    [5, 120],
  ])('delays item %i by welcomeRevealed.delays (%i ms, last value past the end)', async (index, ms) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<Probe index={index} />);
    await act(async () => {});
    expect(mockWithDelay).toHaveBeenCalledWith(ms, 1);
    expect(mockWithTiming).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ duration: tokens.motion.welcomeRevealed.duration }),
    );
  });

  it('plays the entrance only once across rerenders', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const view = await render(<Probe index={1} />);
    await act(async () => {});
    expect(mockWithTiming).toHaveBeenCalledTimes(1);
    await view.rerender(<Probe index={1} />);
    expect(mockWithTiming).toHaveBeenCalledTimes(1);
  });

  it('cancels animation and settles to visible if reduced motion turns on', async () => {
    let listener: ((enabled: boolean) => void) | undefined;
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_event, cb) => {
      listener = cb as (enabled: boolean) => void;
      return { remove: jest.fn() };
    });

    const view = await render(<Probe index={1} />);
    await act(async () => {});
    expect(mockWithTiming).toHaveBeenCalledTimes(1);

    await act(async () => {
      listener?.(true);
    });
    await view.rerender(<Probe index={1} />);
    expect(mockCancelAnimation).toHaveBeenCalled();
    expect(styleOf(1).opacity).toBe(1);
    expect(translateYOf(1)).toBe(0);
  });
});
