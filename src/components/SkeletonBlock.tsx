import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { width: DimensionValue; height: number; radius?: number; color?: string; testID?: string };

// A placeholder block with the geometry of the content it stands for (DESIGN §8.15). Base `surfaceSecondary`; a
// `surfaceTertiary` highlight fades in and out over it, one pass per `motion.skeletonShimmer` (1400 ms), repeating.
// With reduce motion on it is a static two-tone (`reducedHighlightOpacity`, D22); base tone only until the
// system answers. Hidden from screen readers: the parent says "loading".
// `color` is for a block on a surface that is itself `surfaceSecondary`.
export function SkeletonBlock({ width, height, radius, color, testID }: Props) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const highlight = useSharedValue(0);
  const shimmer = tokens.motion.skeletonShimmer;

  useEffect(() => {
    if (reduceMotion !== false) return;
    const leg = { duration: shimmer / 2, easing: Easing.bezier(...tokens.motion.easing.easeInOut) };
    highlight.value = withRepeat(withSequence(withTiming(1, leg), withTiming(0, leg)), -1);
    return () => {
      cancelAnimation(highlight);
      highlight.value = 0;
    };
  }, [reduceMotion, highlight, shimmer]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: highlight.value }));
  // D22: with reduce motion on, a static two-tone (highlight at a fixed opacity) replaces the shimmer.
  const staticOpacity = reduceMotion === true ? tokens.components.skeleton.reducedHighlightOpacity : undefined;
  const borderRadius = radius ?? tokens.components.skeleton.radius;

  return (
    <View
      testID={testID}
      aria-hidden
      style={{ width, height, borderRadius, overflow: 'hidden', backgroundColor: color ?? theme.surfaceSecondary }}
    >
      <Animated.View
        testID={testID ? `${testID}-highlight` : undefined}
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.surfaceTertiary }, staticOpacity === undefined ? animatedStyle : { opacity: staticOpacity }]}
      />
    </View>
  );
}
