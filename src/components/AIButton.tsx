import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { aiGradients, brand, neutral, semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ButtonSpinner } from './ButtonSpinner';
import { usePressScale } from './usePressScale';

type Props = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
};

const { aiButton, button } = tokens.components;
const { focusRing, motion } = tokens;
const gradient = aiGradients.button;

// Lucide "sparkles" outline, drawn here because lucide icons cannot take a gradient stroke.
const sparklesPath =
  'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z';

function GradientSparkles() {
  const gradientId = `ai-button-sparkles-${useId()}`;
  return (
    <Svg testID="ai-button-icon" width={button.leadingIconSize} height={button.leadingIconSize} viewBox="0 0 24 24" aria-hidden>
      <Defs>
        <SvgGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
          {gradient.colors.map((color, index) => (
            <Stop key={color} offset={gradient.locations[index]} stopColor={color} />
          ))}
        </SvgGradient>
      </Defs>
      <Path
        d={sparklesPath}
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={tokens.iconography.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// AI call to action, DESIGN §2.6 / §8.1: the signature gradient as a 6 dp frame around an evergreen core (white on the
// gradient's middle stop fails AA), so the white label always sits on a dark solid. Pressed = opacity .88 + scale .985.
export function AIButton({ label, onPress, loading = false, disabled = false, accessibilityLabel }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.ai);
  const text = loading ? t('ai.thinking') : label;
  const labelColor = disabled ? theme.textTertiary : neutral[0];
  // §7: the AI surface pulses 0.88–1 while working; reduce motion (or unknown) drops the loop.
  const reduceMotion = useReduceMotion();
  const pulsing = loading && reduceMotion === false;
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!pulsing) {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withTiming(motion.aiPulseMinOpacity, { duration: motion.duration.aiPulse / 2, easing: Easing.bezier(...motion.easing.easeInOut) }),
      -1,
      true,
    );
    return () => cancelAnimation(pulse);
  }, [pulsing, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View testID="ai-button-motion" style={[motionStyle, pulseStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={loading ? text : (accessibilityLabel ?? label)}
        accessibilityState={{ disabled, busy: loading }}
        disabled={disabled || loading}
        onPress={onPress}
        {...pressHandlers}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          styles.frame,
          { minHeight: aiButton.height, padding: aiButton.padding, borderRadius: aiButton.radius },
          disabled && { backgroundColor: theme.surfaceSecondary },
          pressed && !disabled && { opacity: motion.pressedOpacityAI },
          focused && {
            outlineStyle: 'solid',
            outlineWidth: focusRing.width,
            outlineOffset: focusRing.offset,
            outlineColor: semantic.info[theme.mode],
          },
        ]}
      >
        {!disabled && (
          <LinearGradient
            testID="ai-button-gradient"
            colors={[...gradient.colors]}
            locations={[...gradient.locations]}
            start={gradient.start}
            end={gradient.end}
            style={[StyleSheet.absoluteFill, { borderRadius: aiButton.radius }]}
          />
        )}
        <View
          testID="ai-button-core"
          style={[
            styles.core,
            {
              minHeight: aiButton.innerHeight,
              paddingHorizontal: aiButton.innerHorizontalPadding,
              borderRadius: aiButton.innerRadius,
              gap: button.iconGap,
              backgroundColor: disabled ? theme.surfaceSecondary : brand.evergreen,
            },
          ]}
        >
          {loading ? (
            <ButtonSpinner testID="ai-button-spinner" color={labelColor} duration={tokens.motion.spinnerRotation} />
          ) : (
            !disabled && <GradientSparkles />
          )}
          <Text style={[tokens.typography.component.aiButtonLabel, styles.label, { color: labelColor }]}>{text}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: { alignItems: 'center', justifyContent: 'center' },
  core: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
  label: { flexShrink: 1, textAlign: 'center' },
});
