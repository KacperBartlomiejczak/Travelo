import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Pressable, StyleSheet } from 'react-native';
import Animated, { Easing } from 'react-native-reanimated';

import { usePressScale } from '@/components/usePressScale';
import { tokens } from '@/theme/tokens';

// Records the timing config the press scale was built with (the Reanimated mock turns animations into plain numbers).
const mockWithTiming = jest.fn((toValue: number, _config?: { duration?: number; easing?: unknown }) => toValue);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  withTiming: (toValue: number, config?: { duration?: number; easing?: unknown }) => mockWithTiming(toValue, config),
}));

function Probe({ scale, onRender }: { scale?: number; onRender?: () => void }) {
  onRender?.();
  const { style, ...handlers } = usePressScale(scale);
  return (
    <Animated.View testID="probe" style={style}>
      <Pressable accessibilityRole="button" accessibilityLabel="probe-press" {...handlers} />
    </Animated.View>
  );
}

const scaleOf = () => {
  const transform = StyleSheet.flatten(screen.getByTestId('probe').props.style).transform as { scale: number }[] | undefined;
  return transform?.find((entry) => 'scale' in entry)?.scale;
};
const pressIn = () => fireEvent(screen.getByLabelText('probe-press'), 'pressIn');
const pressOut = () => fireEvent(screen.getByLabelText('probe-press'), 'pressOut');

beforeEach(() => mockWithTiming.mockClear());
afterEach(() => jest.restoreAllMocks());

describe('usePressScale', () => {
  it('presses in over motion.duration.instant with easeOutStrong', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    await render(<Probe />);
    await act(async () => {});
    await pressIn();
    expect(mockWithTiming).toHaveBeenLastCalledWith(
      tokens.motion.press.button,
      expect.objectContaining({ duration: tokens.motion.duration.instant }),
    );
    expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOutStrong);
  });

  it('scales to the scale argument while pressed and back to 1 on release', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<Probe scale={0.9} />);
    await act(async () => {});
    expect(scaleOf()).toBe(1);

    await pressIn();
    expect(mockWithTiming).toHaveBeenLastCalledWith(0.9, expect.objectContaining({ duration: tokens.motion.duration.instant }));

    await pressOut();
    expect(mockWithTiming).toHaveBeenLastCalledWith(1, expect.objectContaining({ duration: tokens.motion.duration.instant }));
  });

  it('does not trigger React re-renders on pressIn or pressOut', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const onRender = jest.fn();
    await render(<Probe onRender={onRender} />);
    await act(async () => {});
    const rendersAfterMount = onRender.mock.calls.length;

    await pressIn();
    await pressOut();
    expect(onRender).toHaveBeenCalledTimes(rendersAfterMount);
  });

  it('keeps the shared default without an argument', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<Probe />);
    await act(async () => {});
    await pressIn();
    expect(mockWithTiming).toHaveBeenLastCalledWith(
      tokens.motion.press.button,
      expect.objectContaining({ duration: tokens.motion.duration.instant }),
    );
  });

  it('does not scale under reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<Probe scale={0.9} />);
    await act(async () => {});
    await pressIn();
    await pressOut();
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(scaleOf()).toBe(1);
  });

  it('does not scale while reduced motion preference is still unknown (null)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    await render(<Probe scale={0.9} />);
    await pressIn();
    await pressOut();
    expect(mockWithTiming).not.toHaveBeenCalled();
    expect(scaleOf()).toBe(1);
  });
});
