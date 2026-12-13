import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Modal, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import * as haptics from '@/hooks/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { motion, spacing, radii, typography, iconography } = tokens;
const { fast, standard, slow } = motion.duration;
const CIRCLE = spacing[16];
const RING_RADIUS = (CIRCLE - iconography.strokeWidth) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const CHECK_PATH = 'M7 12.5l3.5 3.5L17 9'; // in a 24-unit box, like the lucide icons
const CHECK_LENGTH = 15; // a little over the path's length (≈14.2), so a full offset hides it
// M12 (P27/P30): ring draws, then the disk fills, then the check draws (with the haptic), then the text drops in.
const FILL_AT = slow;
const CHECK_AT = slow + standard;
const TEXT_AT = slow + 2 * standard;
const easeOutStrong = Easing.bezier(...motion.easing.easeOutStrong);

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type Props = { onDone: () => void };

// M12 (P27–P30): the one "delight" moment after a trip is saved; then `onDone` closes the wizard.
// Reduce motion (or no answer yet): a short fade to the final state, haptic at once.
export function TripCreatedOverlay({ onDone }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  // Decided once at mount, so the haptic and the sequence agree even if the setting answers later.
  const [reduceMotion] = useState(useReduceMotion() !== false);
  const success = semantic.success[theme.mode];
  const label = t('newTrip.summary.created');

  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);
  // Announced, buzzed and timed once per mount, whatever re-renders happen meanwhile.
  const labelRef = useRef(label);
  const reducedAtMount = useRef(reduceMotion); // the effect below runs once; a ref keeps its deps empty
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(labelRef.current);
    if (reducedAtMount.current) haptics.success();
    const buzz = reducedAtMount.current ? undefined : setTimeout(haptics.success, CHECK_AT);
    const timer = setTimeout(() => onDoneRef.current(), motion.tripCreatedHold);
    return () => {
      clearTimeout(buzz);
      clearTimeout(timer);
    };
  }, []);

  const fade = useSharedValue(0);
  const ring = useSharedValue(reduceMotion ? 1 : 0);
  const fill = useSharedValue(reduceMotion ? 1 : 0);
  const draw = useSharedValue(reduceMotion ? 1 : 0);
  const text = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) {
      fade.value = withTiming(1, { duration: motion.reducedMaxDuration });
      ring.value = 1;
      fill.value = 1;
      draw.value = 1;
      text.value = 1;
      return;
    }
    const timing = { duration: standard, easing: easeOutStrong };
    fade.value = withTiming(1, { duration: fast, easing: easeOutStrong });
    ring.value = withTiming(1, { duration: slow, easing: easeOutStrong });
    fill.value = withDelay(FILL_AT, withTiming(1, timing));
    draw.value = withDelay(CHECK_AT, withTiming(1, timing));
    text.value = withDelay(TEXT_AT, withTiming(1, timing));
  }, [reduceMotion, fade, ring, fill, draw, text]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const fillStyle = useAnimatedStyle(() => ({
    opacity: fill.value,
    transform: [{ scale: motion.enterScale + (1 - motion.enterScale) * fill.value }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: text.value,
    transform: [{ translateY: motion.addRowOffset * (text.value - 1) }],
  }));
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: RING_LENGTH * (1 - ring.value) }));
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - draw.value) }));

  return (
    // A Modal covers the header too and swallows hardware back / swipe-back, so the wizard cannot be left (and the trip
    // saved twice) before onDone; the plain View inside catches every touch.
    <Modal testID="trip-created-modal" visible transparent animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <Animated.View testID="trip-created-overlay" style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: theme.background }, fadeStyle]}>
        <View style={styles.circle}>
          <Animated.View testID="trip-created-disk" style={[StyleSheet.absoluteFill, styles.disk, { backgroundColor: success }, fillStyle]} />
          <Svg style={StyleSheet.absoluteFill} width={CIRCLE} height={CIRCLE} aria-hidden>
            <AnimatedCircle
              cx={CIRCLE / 2}
              cy={CIRCLE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke={success}
              strokeWidth={iconography.strokeWidth}
              strokeDasharray={RING_LENGTH}
              animatedProps={ringProps}
            />
          </Svg>
          <Svg width={iconography.size.lg} height={iconography.size.lg} viewBox="0 0 24 24" aria-hidden>
            <AnimatedPath
              d={CHECK_PATH}
              fill="none"
              stroke={theme.onPrimary} // white in light, near-black in dark: both contrast with `success`
              strokeWidth={iconography.strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={CHECK_LENGTH}
              animatedProps={checkProps}
            />
          </Svg>
        </View>
        <Animated.Text accessibilityRole="header" style={[typography.scale.h2, { color: theme.textPrimary, marginTop: spacing[6] }, textStyle]}>
          {label}
        </Animated.Text>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  circle: { width: CIRCLE, height: CIRCLE, alignItems: 'center', justifyContent: 'center' },
  disk: { borderRadius: radii.pill },
});
