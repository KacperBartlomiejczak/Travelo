import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ButtonSpinner } from './ButtonSpinner';
import { usePressScale } from './usePressScale';

type Props = {
  variant: 'secondary' | 'ghost' | 'destructive';
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  disabled?: boolean;
  /** Work is running: a spinner replaces the icon and the button cannot be pressed again; the colours stay as they are. */
  loading?: boolean;
  /** For screen readers when the visible label needs context, e.g. "Zmień: Budżet". */
  accessibilityLabel?: string;
  /** Aligns the text with the content edge above it; the 48 dp target stays. */
  flushLeft?: boolean;
  /** Side padding of 8 dp instead of 16, for rows that must fit several buttons; the 48 dp height stays. */
  compact?: boolean;
  /** A toggle's state for screen readers; the label stays the same. */
  selected?: boolean;
  /** Marked busy for screen readers without a spinner (something else on the card is saving). */
  busy?: boolean;
};

const { button } = tokens.components;
const { focusRing, spacing, typography } = tokens;

const labelStyle = {
  secondary: typography.scale.bodyMedium,
  ghost: typography.scale.buttonSmall,
  destructive: typography.scale.buttonSmall,
} as const;

// Secondary, ghost and destructive buttons, DESIGN §8.1 (all 48 dp, radius 12): secondary = surfaceSecondary fill with
// textPrimary text and no border, ghost = text only in primary, destructive = solid error fill with the onError label. Pressed adds a 4 % ink overlay.
export function TextButton({ variant, label, onPress, icon: Icon, disabled = false, loading = false, accessibilityLabel, flushLeft = false, compact = false, selected, busy = false }: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale();
  const contentColor = disabled
    ? theme.textTertiary
    : variant === 'destructive'
      ? theme.onError
      : variant === 'secondary'
        ? theme.textPrimary
        : theme.primary;
  const background = disabled
    ? flushLeft
      ? 'transparent'
      : theme.surfaceSecondary
    : variant === 'destructive'
      ? semantic.error[theme.mode]
      : variant === 'secondary'
        ? theme.surfaceSecondary
        : 'transparent';

  return (
    <Animated.View testID="text-button-motion" style={motionStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled, busy: loading || busy, selected }}
        disabled={disabled || loading}
        onPress={onPress}
        {...pressHandlers}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.base,
          {
            minHeight: button.height,
            paddingHorizontal: compact ? spacing[2] : button.horizontalPadding,
            gap: button.iconGap,
            borderRadius: button.radius,
            backgroundColor: background,
          },
          flushLeft && { paddingLeft: spacing[0] },
          focused && {
            outlineStyle: 'solid',
            outlineWidth: focusRing.width,
            outlineOffset: focusRing.offset,
            outlineColor: semantic.info[theme.mode],
          },
        ]}
      >
        {({ pressed }) => (
          <>
            {pressed && !disabled && (
              <View
                testID="text-button-overlay"
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { borderRadius: button.radius, backgroundColor: theme.textPrimary, opacity: button.pressedOverlayOpacity },
                ]}
              />
            )}
            {loading ? (
              <View testID="text-button-spinner-slot" style={styles.iconSlot}>
                <ButtonSpinner testID="text-button-spinner" color={contentColor} />
              </View>
            ) : (
              Icon && (
                <Icon
                  testID="text-button-icon"
                  size={button.leadingIconSize}
                  strokeWidth={tokens.iconography.strokeWidth}
                  color={contentColor}
                  aria-hidden
                />
              )
            )}
            <Text style={[labelStyle[variant], styles.label, { color: contentColor }]}>{label}</Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  // The spinner takes the icon's place, so loading never changes the button's size.
  iconSlot: { width: button.leadingIconSize, height: button.leadingIconSize, alignItems: 'center', justifyContent: 'center' },
  label: { flexShrink: 1, textAlign: 'center' },
});
