import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ButtonSpinner } from './ButtonSpinner';
import { usePressScale } from './usePressScale';

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  disabled?: boolean;
  loading?: boolean;
  /** 'dialog' is 48 dp (D23) so dialog actions share one height; default is the 52 dp primary button. */
  size?: 'default' | 'dialog';
  /** For screen readers when the visible label needs context, e.g. "Zamień, funkcja PRO". */
  accessibilityLabel?: string;
};

const { button } = tokens.components;
const { focusRing } = tokens;

// Primary button, DESIGN §8.1: 52 dp, primary fill, primaryPressed while pressed, surfaceSecondary + textTertiary when
// disabled, 2 dp `info` focus ring, loading = LoaderCircle in the icon's place with the label kept.
export function PrimaryButton({ label, onPress, icon: Icon, disabled = false, loading = false, size = 'default', accessibilityLabel }: PrimaryButtonProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale();
  const contentColor = disabled ? theme.textTertiary : theme.onPrimary;

  return (
    <Animated.View testID="primary-button-motion" style={motionStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled, busy: loading }}
        disabled={disabled || loading}
        onPress={onPress}
        {...pressHandlers}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={({ pressed }) => [
          styles.base,
          {
            minHeight: size === 'dialog' ? tokens.components.dialog.actionHeight : button.primaryHeight,
            paddingHorizontal: button.horizontalPadding,
            gap: button.iconGap,
            borderRadius: button.radius,
            backgroundColor: disabled ? theme.surfaceSecondary : pressed ? theme.primaryPressed : theme.primary,
          },
          focused && {
            outlineStyle: 'solid',
            outlineWidth: focusRing.width,
            outlineColor: semantic.info[theme.mode],
            outlineOffset: focusRing.offset,
          },
        ]}
      >
        {loading ? (
          <View testID="primary-button-spinner-slot" style={styles.iconSlot}>
            <ButtonSpinner testID="primary-button-spinner" color={contentColor} />
          </View>
        ) : (
          Icon && (
            <Icon
              testID="primary-button-icon"
              size={button.leadingIconSize}
              strokeWidth={tokens.iconography.strokeWidth}
              color={contentColor}
              aria-hidden
            />
          )
        )}
        <Text style={[tokens.typography.scale.button, styles.label, { color: contentColor }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  // The spinner takes the icon's place, so loading never changes the button's size.
  iconSlot: { width: button.leadingIconSize, height: button.leadingIconSize, alignItems: 'center', justifyContent: 'center' },
  // Lets long labels wrap at large font scales instead of overflowing.
  label: { flexShrink: 1, textAlign: 'center' },
});
