import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressScale } from '@/components/usePressScale';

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
    expect(scaleOf()).toBeLessThan(1);
    expect(scaleOf()).toBeGreaterThan(0.9);
  });

  it('does not scale under reduced motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<Probe scale={0.9} />);
    await press();
    expect(scaleOf()).toBe(1);
  });
});
