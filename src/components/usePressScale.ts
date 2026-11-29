import { useState } from 'react';
import { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/sunline/tokens';

const { duration, easing, press } = tokens.motion;

/**
 * Pressed motion of every button (DESIGN §7.2): scale 1 → `scale` over `duration.pressIn`, none when the system asks to
 * reduce motion. `scale` defaults to the shared button scale; Alpine callers pass a value of `tokens.motion.press`
 * (fab, ai, ...). Put `style` on an `Animated.View` around the Pressable and the two handlers on the Pressable.
 */
export function usePressScale(scale: number = press.scale) {
  const [held, setHeld] = useState(false);
  const reduceMotion = useReduceMotion() === true;
  const style = useAnimatedStyle(() => ({
    transform: [
      {
        scale: withTiming(held && !reduceMotion ? scale : 1, {
          duration: duration.pressIn,
          easing: Easing.bezier(...easing.standard),
        }),
      },
    ],
  }));
  return { style, onPressIn: () => setHeld(true), onPressOut: () => setHeld(false) };
}
