import { useEffect, type ReactNode } from 'react';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { tokens } from '@/theme/tokens';

const { spacing, motion } = tokens;
const { cardEnterDuration, cardStagger, maxStaggeredCards } = motion.planGenerated;
const [x1, y1, x2, y2] = motion.easing.easeOutStrong;

// First-reveal stagger shared by the day cards and the layover cards (DESIGN §7.3): easeOutStrong, capped stagger.
type ItemProps = {
  index: number;
  animateInitial: boolean;
  reduceMotion: boolean;
  children: ReactNode;
};

export function PlanResultItem({ index, animateInitial, reduceMotion, children }: ItemProps) {
  const shouldAnimate = animateInitial && !reduceMotion;
  const progress = useSharedValue(shouldAnimate ? 0 : 1);

  useEffect(() => {
    if (reduceMotion || !animateInitial) {
      cancelAnimation(progress);
      progress.set(1);
      return;
    }
    // A finished reveal never replays; one cut short by the cleanup (index changed mid-flight) starts again.
    if (progress.value >= 1) return;
    progress.set(0);
    const timing = withTiming(1, {
      duration: cardEnterDuration,
      easing: Easing.bezier(x1, y1, x2, y2),
    });
    const delayMs = Math.min(index, maxStaggeredCards - 1) * cardStagger;
    progress.set(delayMs > 0 ? withDelay(delayMs, timing) : timing);
    return () => cancelAnimation(progress);
  }, [animateInitial, reduceMotion, progress, index]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * spacing[2] }],
  }));

  return (
    <Animated.View testID={`plan-result-item-${index}`} style={animatedStyle}>
      {children}
    </Animated.View>
  );
}
