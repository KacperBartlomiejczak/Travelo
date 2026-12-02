import { LoaderCircle } from 'lucide-react-native';
import { useEffect } from 'react';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';

type Props = {
  color: string;
  size?: number;
  testID?: string;
  /** One turn, ms; defaults to `motion.spinnerRotation`. */
  duration?: number;
};

// DESIGN §8.1 loading: a LoaderCircle that turns steadily (the looping rotation stops under reduced motion, §7.3).
export function ButtonSpinner({ color, size = tokens.components.button.spinnerSize, testID, duration = tokens.motion.spinnerRotation }: Props) {
  const reduceMotion = useReduceMotion() !== false;
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(turn);
      turn.value = 0;
      return;
    }
    turn.value = withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false);
  }, [reduceMotion, turn, duration]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  return (
    <Animated.View testID={testID} style={style}>
      <LoaderCircle testID={testID && `${testID}-icon`} size={size} strokeWidth={tokens.iconography.strokeWidth} color={color} />
    </Animated.View>
  );
}
