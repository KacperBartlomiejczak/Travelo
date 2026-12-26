import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';

const [x1, y1, x2, y2] = tokens.motion.easing.easeOutStrong;

type Props = Pick<ViewProps, 'testID' | 'accessibilityRole'> & { style?: StyleProp<ViewStyle>; children: ReactNode };

/** Fades its content in over `fast` when it mounts (opacity only, so everything inside arrives together). Reduced motion: there at once. */
export function Appear({ style, children, ...rest }: Props) {
  const reduceMotion = useReduceMotion() !== false;
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    opacity.set(reduceMotion ? 1 : withTiming(1, { duration: tokens.motion.duration.fast, easing: Easing.bezier(x1, y1, x2, y2) }));
  }, [reduceMotion, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View {...rest} style={[style, fade]}>
      {children}
    </Animated.View>
  );
}
