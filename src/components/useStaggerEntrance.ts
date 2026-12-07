import { useEffect, useRef } from 'react';
import { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';

const { easing, welcomeRevealed } = tokens.motion;
const [x1, y1, x2, y2] = easing.easeOutStrong;
const { duration, delays, offsetY } = welcomeRevealed;

/**
 * Staggered entrance on the UI thread (opacity 0 → 1, translateY offsetY → 0) using `motion.welcomeRevealed` (per-index `delays`, last value past the end) and
 * `easeOutStrong`. Never traps elements at `opacity: 0` while reduced motion is unknown (`null`), and settles
 * immediately to `opacity: 1, translateY: 0` when reduced motion is enabled (`true`).
 */
export function useStaggerEntrance(index: number = 0) {
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(reduceMotion === false ? 0 : 1);
  const played = useRef(false);

  useEffect(() => {
    if (reduceMotion === null) return;
    if (reduceMotion) {
      cancelAnimation(progress);
      progress.set(1);
      played.current = true;
      return;
    }
    if (played.current) return;
    played.current = true;

    progress.set(0);
    const timing = withTiming(1, {
      duration,
      easing: Easing.bezier(x1, y1, x2, y2),
    });
    const delayMs = delays[Math.min(index, delays.length - 1)];
    progress.set(delayMs > 0 ? withDelay(delayMs, timing) : timing);

    return () => {
      cancelAnimation(progress);
    };
  }, [reduceMotion, progress, index]);

  return useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * offsetY }],
  }));
}
