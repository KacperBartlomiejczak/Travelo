import { ArrowRight, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressScale } from '@/components/usePressScale';
import { ProBadge } from '@/features/profile/ProBadge';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { components, focusRing, iconography, motion, radii, spacing, typography } = tokens;

export type DayAction = {
  icon: LucideIcon;
  label: string;
  /** When the screen reader needs more than the label, e.g. the day number or "PRO feature". */
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  /** Shows the PRO badge. */
  pro?: boolean;
};

/** The day's actions as one group of full-width rows, drawn like a settings card. Nothing without actions. */
export function DayActions({ actions }: { actions: DayAction[] }) {
  const theme = useTheme();
  if (actions.length === 0) return null;
  return (
    <View testID="day-action-group" style={{ marginTop: spacing[3], borderRadius: components.card.radius, overflow: 'hidden', backgroundColor: theme.surfaceSecondary }}>
      {actions.map((action, i) => (
        <View key={action.label}>
          {i > 0 ? (
            <View
              testID="day-action-divider"
              style={{ height: components.card.borderWidth, marginLeft: components.listRow.horizontalPadding + iconography.size.sm + spacing[3], backgroundColor: theme.divider }}
            />
          ) : null}
          <Row {...action} />
        </View>
      ))}
    </View>
  );
}

function Row({ icon: Icon, label, accessibilityLabel, onPress, disabled = false, pro }: DayAction) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.card);
  return (
    <Animated.View style={motionStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...pressHandlers}
        // Inset: the group clips anything outside the row.
        style={focused ? { outlineWidth: focusRing.width, outlineOffset: -focusRing.width, outlineColor: semantic[focusRing.color][theme.mode] } : undefined}
      >
        {({ pressed }) => (
          <View
            testID="day-action-row"
            style={{
              minHeight: components.listRow.minHeight,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing[3],
              paddingHorizontal: components.listRow.horizontalPadding,
              paddingVertical: spacing[2],
              backgroundColor: pressed ? theme.surfaceTertiary : undefined,
            }}
          >
            <Icon aria-hidden size={iconography.size.sm} strokeWidth={iconography.strokeWidth} color={disabled ? theme.textTertiary : theme.icon} />
            <Text style={[typography.scale.bodyMedium, { flex: 1, color: disabled ? theme.textTertiary : theme.textPrimary }]}>{label}</Text>
            {pro ? (
              // The row's label already says "PRO feature"; keep the badge out of the reading order.
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <ProBadge force />
              </View>
            ) : (
              // The Settings row's arrow: it marks the row as pressable.
              <View
                aria-hidden
                testID="day-action-arrow"
                style={{ width: spacing[8], height: spacing[8], borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface }}
              >
                <ArrowRight aria-hidden size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={disabled ? theme.textTertiary : theme.icon} />
              </View>
            )}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}
