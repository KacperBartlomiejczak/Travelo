import { Easing, LinearTransition, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';

const { motion } = tokens;

// ui-polish-motion M6: rows the user adds or removes fade and rise by addRowOffset; neighbours glide into place.
// Under reduce motion (DESIGN §7.3) there is no translate and no glide, only a short fade. Lists wrap their rows in
// `<LayoutAnimationConfig skipEntering>` so a screen opening with existing rows does not animate them.
export function rowMotion(reduceMotion: boolean) {
  const config = {
    duration: reduceMotion ? motion.reducedMaxDuration : motion.duration.standard,
    easing: Easing.bezier(...motion.easing.easeOutStrong),
  };
  const offset = motion.addRowOffset; // the worklets capture a plain number, not the whole tokens object
  const look = (opacity: number, translateY: number) => {
    'worklet';
    return reduceMotion ? { opacity } : { opacity, transform: [{ translateY }] };
  };
  // exit runs faster than entry, like BottomSheet / ConfirmDialog / Snackbar
  const exitConfig: { duration: number; easing: typeof config.easing } = { ...config, duration: reduceMotion ? motion.reducedMaxDuration : motion.duration.fast };
  const animate = (opacity: number, translateY: number, timing: typeof exitConfig) => {
    'worklet';
    return reduceMotion
      ? { opacity: withTiming(opacity, timing) }
      : { opacity: withTiming(opacity, timing), transform: [{ translateY: withTiming(translateY, timing) }] };
  };
  return {
    entering: () => {
      'worklet';
      return { initialValues: look(0, offset), animations: animate(1, 0, config) };
    },
    exiting: () => {
      'worklet';
      return { initialValues: look(1, 0), animations: animate(0, offset, exitConfig) };
    },
    layout: reduceMotion ? undefined : LinearTransition.duration(motion.duration.standard).easing(config.easing.factory()),
  };
}

export function useRowMotion() {
  return rowMotion(useReduceMotion() !== false); // unknown (null) = no movement
}
