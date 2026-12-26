import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  message: string | null;
  onHide: () => void;
  /** Extra distance above the usual place, for a screen with an action pinned at the bottom (DESIGN §8.13). */
  bottomOffset?: number;
  /** How long it stays, in ms; defaults to `snackbar.duration`. */
  duration?: number;
  /** Off when the owner already announced the same text, so a screen reader hears it once. */
  announce?: boolean;
  /** A new value restarts the full duration while the same message stays on screen (P16). */
  restartKey?: number;
  /** A text button after the message, e.g. Undo. The owner decides what a press does and when to hide. */
  action?: { label: string; onPress: () => void };
};

const { snackbar } = tokens.components;
const [x1, y1, x2, y2] = tokens.motion.easing.easeOutStrong;

// Short confirmation at the bottom of the screen (DESIGN §8.13). It shows while
// `message` is set and calls `onHide` after 3000 ms; the owner clears `message` in `onHide`, and the snackbar then
// slides down by its own height and fades out (or disappears at once with reduce motion), keeping the last text on
// screen meanwhile.
export function Snackbar({ message, onHide, bottomOffset = 0, duration = snackbar.duration, announce = true, restartKey, action }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = width < tokens.layout.compactBreakpoint ? tokens.layout.compactGutter : tokens.layout.screenGutter;
  const progress = useSharedValue(0); // 0 = hidden below its place, 1 = shown
  const height = useSharedValue(0);
  // The enter waits for the first layout, so it starts exactly one own height below instead of jumping mid-slide.
  const [measured, setMeasured] = useState(false);
  const onHideRef = useRef(onHide);
  useEffect(() => {
    onHideRef.current = onHide;
  }, [onHide]);
  // The text on screen: the current message, kept after it is cleared until the exit has finished.
  const [rendered, setRendered] = useState(message);
  if (message !== null && message !== rendered) setRendered(message);
  // DESIGN §7.3: no slide or fade when the system asks to reduce motion.
  const reduceMotion = useReduceMotion() !== false;

  const visible = message !== null;
  const gone = !visible && (rendered === null || reduceMotion);
  // The exit callback lands a frame later; by then a new message may already be showing (e.g. the 0 → 0 run on mount).
  const visibleRef = useRef(visible);
  useEffect(() => {
    visibleRef.current = visible;
    const clearIfHidden = () => !visibleRef.current && setRendered(null);
    // Hidden with nothing left on screen (e.g. on mount): already at rest, no animation to start.
    if (reduceMotion || gone) {
      progress.value = visible ? 1 : 0;
      return;
    }
    if (visible && !measured) return;
    const timingDuration = visible ? tokens.motion.duration.standard : tokens.motion.duration.fast;
    progress.value = withTiming(
      visible ? 1 : 0,
      { duration: timingDuration, easing: Easing.bezier(x1, y1, x2, y2) },
      (finished) => {
        if (finished && !visible) scheduleOnRN(clearIfHidden);
      },
    );
  }, [visible, reduceMotion, measured, progress, gone]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * height.value }],
  }));

  useEffect(() => {
    if (message === null) return;
    if (announce) AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(() => onHideRef.current(), duration);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new message or restartKey restarts the timer and the announcement
  }, [message, restartKey]);

  if (gone) return null;
  return (
    <Animated.View
      testID="snackbar-container"
      pointerEvents="box-none"
      onLayout={(event) => {
        height.value = event.nativeEvent.layout.height;
        if (event.nativeEvent.layout.height > 0) setMeasured(true);
      }}
      style={[
        {
          position: 'absolute',
          left: gutter,
          right: gutter,
          bottom: insets.bottom + tokens.spacing[4] + bottomOffset,
          alignItems: 'center',
        },
        animatedStyle,
      ]}
    >
      <View
        testID="snackbar"
        // With an action the button must be reachable on its own, so the wrapper is not one element.
        accessible={!action}
        accessibilityRole={action ? undefined : 'alert'}
        style={{
          minHeight: snackbar.minHeight,
          maxWidth: tokens.layout.maxContentWidth,
          paddingHorizontal: snackbar.horizontalPadding,
          paddingVertical: tokens.spacing[3],
          borderRadius: snackbar.radius,
          // As before for a message alone; only an action puts the button beside the text.
          ...(action ? { flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[3] } : { justifyContent: 'center' }),
          backgroundColor: theme.snackbarBackground,
        }}
      >
        <Text style={[tokens.typography.scale.bodyMedium, { color: tokens.neutral[0], ...(action && { flexShrink: 1 }) }]}>{message ?? rendered}</Text>
        {action && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.label}
            hitSlop={{ top: tokens.spacing[1], bottom: tokens.spacing[1], left: tokens.spacing[2], right: tokens.spacing[2] }}
            onPress={action.onPress}
            style={{ minHeight: tokens.layout.touchTarget - 2 * tokens.spacing[1], justifyContent: 'center' }}
          >
            <Text style={[tokens.typography.scale.label, { color: tokens.neutral[0], textDecorationLine: 'underline' }]}>{action.label}</Text>
          </Pressable>
        )}
      </View>
    </Animated.View>
  );
}
