import { Plane } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { PrimaryButton } from '@/components/PrimaryButton';
import * as haptics from '@/hooks/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { iconography, motion, radii, spacing, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { proWelcome: at, duration, easing } = motion;
const ART = spacing[16] * 2; // 128 dp
const STROKE = iconography.strokeWidth;
const RING_RADIUS = (ART - STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const START = 135; // degrees clockwise from 12 o'clock: the lower right, where the flight starts and ends, and the plane lands
const LAND_FROM = 0.85; // the share of the flight after which the plane turns upright, as the small badge
const PLANE = iconography.size.md;
const BADGE = PLANE + 2 * spacing[1];
const BADGE_X = ART / 2 + RING_RADIUS * Math.sin((START * Math.PI) / 180);
const BADGE_Y = ART / 2 - RING_RADIUS * Math.cos((START * Math.PI) / 180);
const CROWN_PATH = 'M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z';
const CROWN_BASE = 'M5 21h14'; // both are the lucide Crown, drawn by hand so they can draw themselves
const CROWN_LENGTH = 70; // a little over the outline's length (about 65), so a full offset hides it
const BASE_LENGTH = 15; // a little over 14
// Six short rays round the disk; 45 + 60k keeps them clear of the badge at 135.
const RAY_GAP = spacing[2];
const RAY_LENGTH = spacing[3];
const RAYS_BOX = ART + 2 * (RAY_GAP + RAY_LENGTH);
const RAYS = Array.from({ length: 6 }, (_, index) => {
  const angle = ((45 + 60 * index) * Math.PI) / 180;
  const from = ART / 2 + RAY_GAP;
  const to = from + RAY_LENGTH;
  const center = RAYS_BOX / 2;
  return { x1: center + from * Math.sin(angle), y1: center - from * Math.cos(angle), x2: center + to * Math.sin(angle), y2: center - to * Math.cos(angle) };
});
const bezier = (curve: readonly [number, number, number, number]) => Easing.bezier(...curve);

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedLine = Animated.createAnimatedComponent(Line);

// `visible`: false once the panel that holds it is closing; its content stays mounted while it slides out, so no haptic then.
type Props = { kind: 'trip' | 'subscription'; onDone: () => void; visible?: boolean };

// Solid brand green like ProBadge: gradients are for AI only (alpine D8).
/**
 * Shown once after a subscription starts or PRO is unlocked for one trip. A plane flies one lap round the disk and draws its ring
 * behind it (one progress value, so they never drift apart), the disk fills as the plane lands as the small badge, the crown draws
 * itself with a haptic, rays burst, then the title, text and button rise. Reduce motion (or no answer yet), decided once at mount:
 * the final picture with a short fade and the haptic at once.
 */
export function ProWelcome({ kind, onDone, visible = true }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [reduceMotion] = useState(useReduceMotion() !== false);

  const reducedAtMount = useRef(reduceMotion); // the motion decision is made once at mount; a ref keeps it out of the deps
  // Hiding it before the crown moment cancels the haptic; a welcome that is shown again later would start its timer anew.
  useEffect(() => {
    if (!visible) return;
    if (reducedAtMount.current) haptics.success();
    const buzz = reducedAtMount.current ? undefined : setTimeout(haptics.success, at.crownAt);
    return () => clearTimeout(buzz);
  }, [visible]);

  const final = reduceMotion ? 1 : 0;
  const fade = useSharedValue(reduceMotion ? 0 : 1);
  const flight = useSharedValue(final);
  const fill = useSharedValue(final);
  const draw = useSharedValue(final);
  const rays = useSharedValue(final);
  const title = useSharedValue(final);
  const body = useSharedValue(final);
  const action = useSharedValue(final);
  useEffect(() => {
    const values: SharedValue<number>[] = [fade, flight, fill, draw, rays, title, body, action];
    if (reduceMotion) {
      fade.value = withTiming(1, { duration: motion.reducedMaxDuration });
    } else {
      const strong = bezier(easing.easeOutStrong);
      const reveal = { duration: duration.standard, easing: strong };
      flight.value = withTiming(1, { duration: at.flight, easing: bezier(easing.easeInOut) });
      fill.value = withDelay(at.fillAt, withTiming(1, reveal));
      draw.value = withDelay(at.crownAt, withTiming(1, { duration: duration.emphasis, easing: strong }));
      rays.value = withDelay(at.raysAt, withTiming(1, reveal));
      title.value = withDelay(at.titleAt, withTiming(1, reveal));
      body.value = withDelay(at.bodyAt, withTiming(1, reveal));
      action.value = withDelay(at.buttonAt, withTiming(1, reveal));
    }
    // Closing midway stops everything.
    return () => values.forEach((value) => cancelAnimation(value));
  }, [reduceMotion, fade, flight, fill, draw, rays, title, body, action]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const diskStyle = useAnimatedStyle(() => ({ opacity: fill.value, transform: [{ scale: motion.enterScale + (1 - motion.enterScale) * fill.value }] }));
  // The plane rides the ring at the progress that draws it: clockwise from the lower right, nose along the path, upright on landing.
  const planeStyle = useAnimatedStyle(() => {
    const p = flight.value;
    const phi = ((START + 360 * p) * Math.PI) / 180;
    const land = Math.min(1, Math.max(0, (p - LAND_FROM) / (1 - LAND_FROM)));
    return {
      transform: [{ translateX: RING_RADIUS * Math.sin(phi) }, { translateY: -RING_RADIUS * Math.cos(phi) }, { rotate: `${START + 360 * p + 45 + 180 * land}deg` }],
    };
  });
  const raysStyle = useAnimatedStyle(() => ({ opacity: Math.min(rays.value * 4, (1 - rays.value) / 0.75) }));
  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: RING_LENGTH * (1 - flight.value) }));
  const crownProps = useAnimatedProps(() => ({ strokeDashoffset: CROWN_LENGTH * (1 - draw.value) }));
  const baseProps = useAnimatedProps(() => ({ strokeDashoffset: BASE_LENGTH * (1 - draw.value) }));
  const rayProps = useAnimatedProps(() => ({ strokeDashoffset: RAY_LENGTH * (1 - rays.value) }));
  const rise = (value: SharedValue<number>, offset: number) => {
    'worklet';
    return { opacity: value.value, transform: [{ translateY: offset * (1 - value.value) }] };
  };
  const titleStyle = useAnimatedStyle(() => rise(title, at.rise.title));
  const bodyStyle = useAnimatedStyle(() => rise(body, at.rise.body));
  const actionStyle = useAnimatedStyle(() => rise(action, at.rise.button));

  return (
    <Animated.View testID="pro-welcome-screen" style={[styles.screen, { backgroundColor: theme.background }, fadeStyle]}>
      <ScrollView showsVerticalScrollIndicator={false} testID="pro-welcome-content" alwaysBounceVertical={false} contentContainerStyle={styles.content}>
        <View
          testID="pro-welcome-column"
          style={{
            flexGrow: 1,
            width: '100%',
            maxWidth: tokens.layout.maxContentWidth,
            alignSelf: 'center',
            paddingTop: insets.top + spacing[4],
            paddingHorizontal: width < tokens.layout.compactBreakpoint ? tokens.layout.compactGutter : tokens.layout.screenGutter,
            paddingBottom: insets.bottom + spacing[4],
            gap: spacing[6],
          }}
        >
          <View style={styles.middle}>
            <View testID="pro-welcome-art" aria-hidden style={{ width: ART, height: ART }}>
              <Animated.View testID="pro-welcome-disk" style={[StyleSheet.absoluteFill, { borderRadius: radii.pill, backgroundColor: theme.primary }, diskStyle]} />
              <Svg style={StyleSheet.absoluteFill} width={ART} height={ART}>
                {/* Starts at the plane's start: an SVG circle starts at 3 o'clock, START is clockwise from 12. */}
                <AnimatedCircle
                  cx={ART / 2}
                  cy={ART / 2}
                  r={RING_RADIUS}
                  fill="none"
                  stroke={theme.primary}
                  strokeWidth={STROKE}
                  strokeDasharray={RING_LENGTH}
                  rotation={START - 90}
                  origin={`${ART / 2}, ${ART / 2}`}
                  animatedProps={ringProps}
                />
              </Svg>
              <Animated.View
                testID="pro-welcome-badge"
                style={[
                  { position: 'absolute', left: BADGE_X - BADGE / 2, top: BADGE_Y - BADGE / 2, width: BADGE, height: BADGE, borderRadius: radii.pill, backgroundColor: theme.surface },
                  diskStyle,
                ]}
              />
              <Animated.View
                testID="pro-welcome-plane"
                style={[{ position: 'absolute', left: (ART - PLANE) / 2, top: (ART - PLANE) / 2, width: PLANE, height: PLANE }, planeStyle]}
              >
                <Plane size={PLANE} strokeWidth={STROKE} color={theme.primary} />
              </Animated.View>
              <View style={[StyleSheet.absoluteFill, styles.centered]}>
                <Svg width={spacing[16]} height={spacing[16]} viewBox="0 0 24 24">
                  <AnimatedPath
                    d={CROWN_PATH}
                    fill="none"
                    stroke={theme.onPrimary}
                    strokeWidth={STROKE}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={CROWN_LENGTH}
                    animatedProps={crownProps}
                  />
                  <AnimatedPath
                    d={CROWN_BASE}
                    fill="none"
                    stroke={theme.onPrimary}
                    strokeWidth={STROKE}
                    strokeLinecap="round"
                    strokeDasharray={BASE_LENGTH}
                    animatedProps={baseProps}
                  />
                </Svg>
              </View>
              <Animated.View testID="pro-welcome-rays" pointerEvents="none" style={[{ position: 'absolute', left: (ART - RAYS_BOX) / 2, top: (ART - RAYS_BOX) / 2 }, raysStyle]}>
                <Svg width={RAYS_BOX} height={RAYS_BOX}>
                  {RAYS.map((ray, index) => (
                    <AnimatedLine key={index} {...ray} stroke={theme.primary} strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={RAY_LENGTH} animatedProps={rayProps} />
                  ))}
                </Svg>
              </Animated.View>
            </View>
            <Animated.View testID="pro-welcome-title" style={titleStyle}>
              <Text accessibilityRole="header" style={[tokens.typography.scale.display, styles.text, { color: theme.textPrimary }]}>
                {t(kind === 'trip' ? 'tripPro.successTitle' : 'proWelcome.title')}
              </Text>
            </Animated.View>
            <Animated.View testID="pro-welcome-body" style={bodyStyle}>
              <Text style={[tokens.typography.scale.bodyLarge, styles.text, { color: theme.textSecondary }]}>{t(kind === 'trip' ? 'tripPro.successBody' : 'proWelcome.body')}</Text>
            </Animated.View>
          </View>
          <Animated.View testID="pro-welcome-action" style={actionStyle}>
            <PrimaryButton label={t(kind === 'trip' ? 'tripPro.done' : 'proWelcome.done')} onPress={onDone} />
          </Animated.View>
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'space-between' },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[4] },
  centered: { alignItems: 'center', justifyContent: 'center' },
  text: { textAlign: 'center' },
});
