import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Modal, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import * as haptics from '@/hooks/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { motion, spacing, radii, typography, iconography } = tokens;
const CIRCLE = spacing[16];
const DOT = spacing[2];
const TRAVEL = spacing[12]; // how far a dot moves out from the circle's centre
const DOT_COUNT = 8;
const CHECK_PATH = 'M7 12.5l3.5 3.5L17 9'; // in a 24-unit box, like the lucide icons
const CHECK_LENGTH = 15; // a little over the path's length (≈14.2), so a full offset hides it
const easeOutStrong = Easing.bezier(...motion.easing.easeOutStrong);

const AnimatedPath = Animated.createAnimatedComponent(Path);

type Props = { onDone: () => void };

// M10 (P17/P18): the one "delight" moment. After a trip is saved, a check draws into a `primary` circle that pops in,
// small `primary` dots spread out and fade, then `onDone` closes the wizard. Reduce motion (or no answer yet): only a fade.
export function TripCreatedOverlay({ onDone }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReduceMotion() !== false;
  const label = t('newTrip.summary.created');

  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);
  // Announced and timed once per mount, whatever re-renders happen meanwhile.
  const labelRef = useRef(label);
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(labelRef.current);
    haptics.success();
    const timer = setTimeout(() => onDoneRef.current(), motion.tripCreatedHold);
    return () => clearTimeout(timer);
  }, []);

  const fade = useSharedValue(0);
  const pop = useSharedValue(reduceMotion ? 1 : motion.enterScale);
  const draw = useSharedValue(reduceMotion ? 1 : 0);
  const spread = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) {
      fade.value = withTiming(1, { duration: motion.reducedMaxDuration });
      pop.value = 1;
      draw.value = 1;
      return;
    }
    fade.value = withTiming(1, { duration: motion.duration.fast, easing: easeOutStrong });
    pop.value = withTiming(1, { duration: motion.duration.emphasis, easing: easeOutStrong });
    draw.value = withDelay(motion.duration.fast, withTiming(1, { duration: motion.duration.standard, easing: easeOutStrong }));
    spread.value = withDelay(motion.duration.fast, withTiming(1, { duration: motion.duration.slow, easing: easeOutStrong }));
  }, [reduceMotion, fade, pop, draw, spread]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - draw.value) }));

  return (
    // A Modal covers the header too and swallows hardware back / swipe-back, so the wizard cannot be left (and the trip
    // saved twice) before onDone; the plain View inside catches every touch.
    <Modal testID="trip-created-modal" visible transparent animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <Animated.View testID="trip-created-overlay" style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: theme.background }, fadeStyle]}>
        <View style={styles.center}>
          {!reduceMotion && Array.from({ length: DOT_COUNT }, (_, i) => <Dot key={i} angle={(2 * Math.PI * i) / DOT_COUNT} spread={spread} color={theme.primary} />)}
          <Animated.View style={[styles.circle, { backgroundColor: theme.primary }, popStyle]}>
            <Svg width={iconography.size.lg} height={iconography.size.lg} viewBox="0 0 24 24" aria-hidden>
              <AnimatedPath
                d={CHECK_PATH}
                fill="none"
                stroke={theme.onPrimary}
                strokeWidth={iconography.strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={CHECK_LENGTH}
                animatedProps={checkProps}
              />
            </Svg>
          </Animated.View>
        </View>
        <Text accessibilityRole="header" style={[typography.scale.h2, { color: theme.textPrimary, marginTop: spacing[6] }]}>
          {label}
        </Text>
      </Animated.View>
    </Modal>
  );
}

function Dot({ angle, spread, color }: { angle: number; spread: SharedValue<number>; color: string }) {
  const dx = Math.cos(angle) * TRAVEL;
  const dy = Math.sin(angle) * TRAVEL;
  const style = useAnimatedStyle(() => ({
    opacity: 1 - spread.value,
    transform: [{ translateX: dx * spread.value }, { translateY: dy * spread.value }],
  }));
  return <Animated.View testID="trip-created-dot" pointerEvents="none" style={[styles.dot, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: DOT, height: DOT, borderRadius: radii.pill },
});
