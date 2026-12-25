import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { easeFast } from './ease';

const { brand, components, motion } = tokens;
const { borderWidth, restOpacity } = components.paywall;
// One bright highlight (mint, emerald) with a pine-to-forest tail. A linear ramp has no seam when it turns, and shows one highlight
// per turn (a symmetric one would show two). In dark the forest end would vanish into the surface, so it starts at pine. Brand green
// only: this is not an AI surface (trip-pro D5).
const GRADIENT = {
  light: { colors: [brand.forest, brand.pine, brand.emerald, brand.mint], locations: [0, 0.4, 0.8, 1] },
  dark: { colors: [brand.pine, brand.emerald, brand.mint], locations: [0, 0.6, 1] },
} as const;

type Props = {
  /** True once the panel has arrived and while the paywall is open; the border never turns before or after. */
  turning: boolean;
  /** False dims the gradient to `restOpacity` over the neutral border colour: it keeps turning but stops pulling the eye. */
  emphasized?: boolean;
  radius: number;
  /** The card's own fill, drawn over the gradient. */
  surface: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * A 2 dp border whose brand gradient turns clockwise for ever: a gradient square, as large as the card's diagonal, rotates
 * under the card's rounded frame, and the surface covers all but the border. One shared value on the UI thread, so a turn costs no
 * render; it runs only while `turning` and motion is allowed (still while reduce motion is on or not known yet).
 */
export function SpinningBorder({ turning, emphasized = true, radius, surface, style, children }: Props) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion() !== false;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const turn = useSharedValue(0);

  useEffect(() => {
    if (!turning || reduceMotion) return;
    // From the top again: after a stop midway each lap would otherwise start at the old angle and jump.
    turn.value = 0;
    turn.value = withRepeat(withTiming(1, { duration: motion.paywall.borderTurn, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(turn);
  }, [turning, reduceMotion, turn]);
  const spin = useAnimatedStyle(() => ({
    opacity: easeFast(emphasized ? 1 : restOpacity, reduceMotion),
    transform: [{ rotate: `${turn.value * 360}deg` }],
  }));
  const fill = useAnimatedStyle(() => ({ backgroundColor: easeFast(surface, reduceMotion) }));

  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => setSize({ width: layout.width, height: layout.height });
  const side = Math.ceil(Math.hypot(size.width, size.height));
  const gradient = GRADIENT[theme.mode];

  return (
    <View testID="spinning-border" onLayout={onLayout} style={[{ borderRadius: radius, overflow: 'hidden', padding: borderWidth, backgroundColor: theme.border }, style]}>
      <Animated.View
        testID="spinning-border-spinner"
        aria-hidden
        pointerEvents="none"
        style={[{ position: 'absolute', width: side, height: side, left: (size.width - side) / 2, top: (size.height - side) / 2 }, spin]}
      >
        <LinearGradient
          testID="spinning-border-gradient"
          colors={gradient.colors}
          locations={gradient.locations}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View testID="spinning-border-surface" style={[{ flexGrow: 1, borderRadius: radius - borderWidth }, fill]}>
        {children}
      </Animated.View>
    </View>
  );
}
