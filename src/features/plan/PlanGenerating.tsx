import { LinearGradient } from 'expo-linear-gradient';
import { Sparkles } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AICardFrame } from '@/components/AICardFrame';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { aiGradients, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const MESSAGES = ['plan.generating.finding', 'plan.generating.arranging', 'plan.generating.almost'] as const;
// Copy pacing (how long a line is readable), not motion, so it is not a token. The backend exposes no stage, so the
// messages only change on a timer (§11.3.6: no fake percentages).
const MESSAGE_MS = 4000;
const SEGMENT_SHARE = 0.4;

const { spacing, typography, motion, components, iconography } = tokens;
// One pass of the segment across the track.
const SWEEP_MS = motion.skeletonShimmer;
const { progress } = components;
const signature = aiGradients.signature;

// Generating state of the plan screen (ai-trip-plan D1, DESIGN §2.6/§7.2): AI card with signature gradient bar, no percentages.
export function PlanGenerating({ testID }: { testID?: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReduceMotion() !== false;
  const [step, setStep] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);
  const offset = useSharedValue(0);
  const pulse = useSharedValue(1);
  const segmentWidth = trackWidth * SEGMENT_SHARE;
  const animate = !reduceMotion;

  useEffect(() => {
    if (step >= MESSAGES.length - 1) return;
    const timer = setTimeout(() => setStep(step + 1), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [step]);

  useEffect(() => {
    if (!animate || trackWidth === 0) return;
    offset.value = -segmentWidth;
    offset.value = withRepeat(
      withTiming(trackWidth, { duration: SWEEP_MS, easing: Easing.linear }),
      -1,
    );
    return () => cancelAnimation(offset);
  }, [animate, trackWidth, segmentWidth, offset]);

  useEffect(() => {
    if (!animate) {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withTiming(motion.aiPulseMinOpacity, {
        duration: motion.duration.aiPulse / 2,
        easing: Easing.bezier(...motion.easing.easeInOut),
      }),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [animate, pulse]);

  const segmentStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));
  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const message = t(MESSAGES[step]);

  return (
    <View testID={testID} style={{ flex: 1, justifyContent: 'center' }}>
      <Animated.View style={pulseStyle}>
        <AICardFrame>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing[2] }}>
            <Sparkles
              testID="plan-generating-icon"
              size={iconography.size.sm}
              strokeWidth={iconography.strokeWidth}
              color={signature.colors[0]}
              aria-hidden
            />
            <Text
              accessibilityRole="header"
              style={[typography.scale.h4, { color: theme.textPrimary }]}
            >
              {t('plan.generating.title')}
            </Text>
          </View>
          <Animated.Text
            key={step}
            testID="plan-generating-message"
            entering={reduceMotion ? undefined : FadeIn.duration(motion.duration.standard).easing(Easing.bezier(...motion.easing.easeOutStrong))}
            accessibilityLiveRegion="polite"
            style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'center' }]}
          >
            {message}
          </Animated.Text>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={message}
            accessibilityState={{ busy: true }}
            onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
            style={{
              height: progress.trackHeight,
              borderRadius: progress.radius,
              backgroundColor: theme.surfaceSecondary,
              overflow: 'hidden',
            }}
          >
            {animate ? (
              <Animated.View
                testID="plan-generating-segment"
                style={[
                  { width: segmentWidth, height: '100%', borderRadius: progress.radius, overflow: 'hidden' },
                  segmentStyle,
                ]}
              >
                <LinearGradient
                  testID="plan-generating-bar-gradient"
                  colors={[...signature.colors]}
                  locations={[...signature.locations]}
                  start={signature.start}
                  end={signature.end}
                  style={{ flex: 1 }}
                />
              </Animated.View>
            ) : (
              <View testID="plan-generating-static" style={{ flex: 1, borderRadius: progress.radius, overflow: 'hidden' }}>
                <LinearGradient
                  testID="plan-generating-bar-gradient"
                  colors={[...signature.colors]}
                  locations={[...signature.locations]}
                  start={signature.start}
                  end={signature.end}
                  style={{ flex: 1 }}
                />
              </View>
            )}
          </View>
        </AICardFrame>
      </Animated.View>
    </View>
  );
}
