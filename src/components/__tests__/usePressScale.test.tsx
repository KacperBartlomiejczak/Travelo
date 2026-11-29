import { fireEvent, render, screen } from '@testing-library/react-native';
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

function Probe({ scale }: { scale?: number }) {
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
const press = () => fireEvent(screen.getByLabelText('probe-press'), 'pressIn');

afterEach(() => jest.restoreAllMocks());

describe('usePressScale', () => {
  it('presses in over motion.duration.instant with the DESIGN §7.1 ease-out curve', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const bezier = jest.spyOn(Easing, 'bezier');
    await render(<Probe />);
    await press();
    expect(mockWithTiming).toHaveBeenLastCalledWith(tokens.motion.press.button, expect.objectContaining({ duration: tokens.motion.duration.instant }));
    expect(bezier).toHaveBeenCalledWith(...tokens.motion.easing.easeOut);
  });

  it('scales to the scale argument while pressed and back to 1 on release', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<Probe scale={0.9} />);
    expect(scaleOf()).toBe(1);
    await press();
    expect(scaleOf()).toBe(0.9);
    await fireEvent(screen.getByLabelText('probe-press'), 'pressOut');
    expect(scaleOf()).toBe(1);
  });

  it('keeps the shared default without an argument', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(<Probe />);
    await press();
    expect(scaleOf()).toBe(tokens.motion.press.button);
  });

  it('does not scale under reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<Probe scale={0.9} />);
    await press();
    expect(scaleOf()).toBe(1);
  });
});
