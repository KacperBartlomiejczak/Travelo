import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { components, focusRing, layout, semantic, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props<T extends string> = {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

const { segmentedControl: segmented } = components;

// alpine.css .seg: 44 dp segments in a 4 dp padded track, selected segment `surface` raised (shadow in light, 1 dp border in dark).
export function SegmentedControl<T extends string>({ label, options, value, onChange }: Props<T>) {
  const theme = useTheme();
  const [focusedValue, setFocusedValue] = useState<T | null>(null);
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        padding: segmented.padding,
        gap: segmented.gap,
        borderRadius: segmented.radius,
        backgroundColor: theme.surfaceSecondary,
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const focused = option.value === focusedValue;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            // 44 dp segment + 2 + 2 = the 48 dp touch target.
            hitSlop={{ top: (layout.touchTarget - segmented.height) / 2, bottom: (layout.touchTarget - segmented.height) / 2 }}
            onPress={() => !selected && onChange(option.value)}
            onFocus={() => setFocusedValue(option.value)}
            onBlur={() => setFocusedValue(null)}
            style={({ pressed }) => ({
              flex: 1,
              height: segmented.height,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: segmented.segmentRadius,
              backgroundColor: selected ? theme.surface : pressed ? theme.surfaceTertiary : undefined,
              ...(selected ? theme.elevation.level1 : {}),
              ...(focused
                ? {
                    outlineStyle: 'solid' as const,
                    outlineWidth: focusRing.width,
                    outlineOffset: focusRing.offset,
                    outlineColor: semantic[focusRing.color][theme.mode],
                  }
                : {}),
            })}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[typography.scale.bodyMedium, { color: selected ? theme.textPrimary : theme.textSecondary }]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
