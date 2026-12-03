import { useState } from 'react';
import { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';

const { duration, easing, press } = tokens.motion;
// DESIGN §7.1: press feedback (`instant`, 100 ms) uses ease-out.
const [x1, y1, x2, y2] = easing.easeOut;

/**
 * Pressed motion of every button (DESIGN §7.2): scale 1 → `scale` over `duration.instant`, none when the system asks to
 * reduce motion. `scale` defaults to the shared button scale; Alpine callers pass a value of `tokens.motion.press`
 * (fab, ai, ...). Put `style` on an `Animated.View` around the Pressable and the two handlers on the Pressable.
 */
export function usePressScale(scale: number = press.button) {
  const [held, setHeld] = useState(false);
  const reduceMotion = useReduceMotion() === true;
  const style = useAnimatedStyle(() => ({
    transform: [
      {
        scale: withTiming(held && !reduceMotion ? scale : 1, {
          duration: duration.instant,
          easing: Easing.bezier(x1, y1, x2, y2),
        }),
      },
    ],
  }));
  return { style, onPressIn: () => setHeld(true), onPressOut: () => setHeld(false) };
}
