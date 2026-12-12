import { useCallback, useEffect } from 'react';
import { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';

const { duration, easing, press } = tokens.motion;
const [x1, y1, x2, y2] = easing.easeOutStrong;

/**
 * Pressed motion of interactive controls (DESIGN §7.2): scale 1 → `scale` over `duration.instant` on the UI thread
 * without triggering React re-renders, using `easeOutStrong`. Disabled when reduced motion is active or unknown.
 * Put `style` on an `Animated.View` around the Pressable and the two handlers on the Pressable.
 */
export function usePressScale(scale: number = press.button) {
  const reduceMotion = useReduceMotion() !== false;
  const pressScale = useSharedValue(1);

  const onPressIn = useCallback(() => {
    if (reduceMotion) return;
    pressScale.set(
      withTiming(scale, {
        duration: duration.instant,
        easing: Easing.bezier(x1, y1, x2, y2),
      }),
    );
  }, [reduceMotion, pressScale, scale]);

  const onPressOut = useCallback(() => {
    if (reduceMotion) return;
    pressScale.set(
      withTiming(1, {
        duration: duration.instant,
        easing: Easing.bezier(x1, y1, x2, y2),
      }),
    );
  }, [reduceMotion, pressScale]);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(pressScale);
      pressScale.set(1);
    }
  }, [reduceMotion, pressScale]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  return { style, onPressIn, onPressOut };
}
