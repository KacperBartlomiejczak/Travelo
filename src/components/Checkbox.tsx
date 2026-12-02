import { Check } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { components, focusRing, iconography, layout, radii, semantic, spacing, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { usePressScale } from './usePressScale';

type Props = { checked: boolean; onChange: (checked: boolean) => void; label: ReactNode; disabled?: boolean; testID?: string };

const boxSize = iconography.size.md;

// Controlled checkbox with a label that may hold a link. The check mark makes the state visible without colour.
export function Checkbox({ checked, onChange, label, disabled = false, testID }: Props) {
  const theme = useTheme();
  const press = usePressScale();
  const [focused, setFocused] = useState(false);
  return (
    <Animated.View style={press.style}>
      <Pressable
        testID={testID}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled }}
        disabled={disabled}
        onPress={() => onChange(!checked)}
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
        <View
          style={{
            width: boxSize,
            height: boxSize,
            borderRadius: radii.xs,
            borderWidth: components.input.borderWidth,
            borderColor: disabled ? theme.border : checked ? theme.primary : theme.border,
            backgroundColor: disabled ? theme.surfaceSecondary : checked ? theme.primary : theme.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {checked && (
            <Check
              testID="checkbox-check"
              size={iconography.size.xs}
              strokeWidth={iconography.strokeWidth}
              color={disabled ? theme.textTertiary : theme.onPrimary}
              aria-hidden
            />
          )}
        </View>
        <View style={{ flex: 1 }}>
          {typeof label === 'string' ? <Text style={[typography.scale.body, { color: disabled ? theme.textTertiary : theme.textPrimary }]}>{label}</Text> : label}
        </View>
      </Pressable>
    </Animated.View>
  );
}
