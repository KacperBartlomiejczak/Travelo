import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  message: string | null;
  onHide: () => void;
  /** Extra distance above the usual place, for a screen with an action pinned at the bottom (DESIGN §8.13). */
  bottomOffset?: number;
};

const { snackbar } = tokens.components;

// Short confirmation at the bottom of the screen (DESIGN §8.13). It shows while
// `message` is set and calls `onHide` after 3000 ms; the owner clears `message` in `onHide`, and the snackbar then
// fades out (or disappears at once with reduce motion), keeping the last text on screen during the fade.
export function Snackbar({ message, onHide, bottomOffset = 0 }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [opacity] = useState(() => new Animated.Value(0));
  const onHideRef = useRef(onHide);
  useEffect(() => {
    onHideRef.current = onHide;
  }, [onHide]);
  // The text on screen: the current message, kept after it is cleared until the fade-out has finished.
  const [rendered, setRendered] = useState(message);
  if (message !== null && message !== rendered) setRendered(message);
  // DESIGN §7.3: no fade when the system asks to reduce motion.
  const reduceMotion = useReduceMotion() === true;

  const visible = message !== null;
  const gone = !visible && (rendered === null || reduceMotion);
  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(visible ? 1 : 0);
      return;
    }
    // JS driver: only opacity moves, and the native driver does not update the rendered style under Jest.
    const fade = Animated.timing(opacity, { toValue: visible ? 1 : 0, duration: tokens.motion.duration.standard, useNativeDriver: false });
    fade.start(({ finished }) => finished && !visible && setRendered(null));
    return () => fade.stop();
  }, [visible, reduceMotion, opacity]);

  useEffect(() => {
    if (message === null) return;
    AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(() => onHideRef.current(), snackbar.duration);
    return () => clearTimeout(timer);
  }, [message]);

  if (gone) return null;
  return (
    <Animated.View
      testID="snackbar-container"
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: tokens.layout.screenGutter,
        right: tokens.layout.screenGutter,
        bottom: insets.bottom + tokens.spacing[4] + bottomOffset,
        alignItems: 'center',
        opacity,
      }}
    >
      <View
        testID="snackbar"
        accessible
        accessibilityRole="alert"
        style={{
          minHeight: snackbar.minHeight,
          maxWidth: tokens.layout.maxContentWidth,
          paddingHorizontal: snackbar.horizontalPadding,
          paddingVertical: tokens.spacing[3],
          borderRadius: snackbar.radius,
          justifyContent: 'center',
          backgroundColor: theme.snackbarBackground,
        }}
      >
        <Text style={[tokens.typography.scale.bodyMedium, { color: tokens.neutral[0] }]}>{message ?? rendered}</Text>
      </View>
    </Animated.View>
  );
}
