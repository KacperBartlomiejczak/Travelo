import { Check } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { selection } from '@/hooks/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { components, focusRing, iconography, layout, motion, radii, semantic, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { usePressScale } from './usePressScale';

type Props = { checked: boolean; onChange: (checked: boolean) => void; label: ReactNode; disabled?: boolean; testID?: string };

const boxSize = iconography.size.md;
const [x1, y1, x2, y2] = motion.easing.easeOutStrong;
const { fast } = motion.duration;
const { enterScale } = motion;

// M4: box colour and check ease over `fast`; reduce motion is instant with no scale. Runs inside useAnimatedStyle (UI thread),
// hence 'worklet'. The first render starts at the target, so nothing plays on mount.
function ease<T extends number | string>(value: T, reduceMotion: boolean) {
  'worklet';
  return reduceMotion ? value : withTiming(value, { duration: fast, easing: Easing.bezier(x1, y1, x2, y2) });
}

// Controlled checkbox with a label that may hold a link. The check mark makes the state visible without colour.
export function Checkbox({ checked, onChange, label, disabled = false, testID }: Props) {
  const theme = useTheme();
  const press = usePressScale();
  const [focused, setFocused] = useState(false);
  const reduceMotion = useReduceMotion() !== false;
  const borderColor = disabled ? theme.border : checked ? theme.primary : theme.border;
  const backgroundColor = disabled ? theme.surfaceSecondary : checked ? theme.primary : theme.surface;
  const boxColors = useAnimatedStyle(() => ({ borderColor: ease(borderColor, reduceMotion), backgroundColor: ease(backgroundColor, reduceMotion) }));
  const checkMotion = useAnimatedStyle(() => ({
    opacity: ease(checked ? 1 : 0, reduceMotion),
    ...(reduceMotion ? {} : { transform: [{ scale: ease(checked ? 1 : enterScale, reduceMotion) }] }),
  }));
  return (
    <Animated.View style={press.style}>
      <Pressable
        testID={testID}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled }}
        disabled={disabled}
        onPress={() => {
          selection();
          onChange(!checked);
        }}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing[3],
          minHeight: layout.touchTarget,
          ...(focused && !disabled
            ? {
                outlineStyle: 'solid' as const,
                outlineWidth: focusRing.width,
                outlineOffset: focusRing.offset,
                outlineColor: semantic[focusRing.color][theme.mode],
              }
            : {}),
        }}
      >
        <Animated.View
          style={[
            {
            width: boxSize,
            height: boxSize,
            borderRadius: radii.xs,
            borderWidth: components.input.borderWidth,
            alignItems: 'center',
            justifyContent: 'center',
            },
            boxColors,
          ]}
        >
          <Animated.View testID="checkbox-check-motion" style={checkMotion}>
            <Check
              testID="checkbox-check"
              size={iconography.size.xs}
              strokeWidth={iconography.strokeWidth}
              color={disabled ? theme.textTertiary : theme.onPrimary}
              aria-hidden
            />
          </Animated.View>
        </Animated.View>
        <View style={{ flex: 1 }}>
          {typeof label === 'string' ? <Text style={[typography.scale.body, { color: disabled ? theme.textTertiary : theme.textPrimary }]}>{label}</Text> : label}
        </View>
      </Pressable>
    </Animated.View>
  );
}
