import { Easing, withTiming } from 'react-native-reanimated';

import { tokens } from '@/theme/tokens';

const [x1, y1, x2, y2] = tokens.motion.easing.easeOutStrong;

/**
 * A colour or opacity that eases to its new value over `fast` (easeOutStrong), or jumps at once under reduced motion.
 * For useAnimatedStyle (UI thread): the first evaluation starts at the target, so nothing plays on mount.
 */
export function easeFast<T extends number | string>(value: T, reduceMotion: boolean) {
  'worklet';
  return reduceMotion ? value : withTiming(value, { duration: tokens.motion.duration.fast, easing: Easing.bezier(x1, y1, x2, y2) });
}
