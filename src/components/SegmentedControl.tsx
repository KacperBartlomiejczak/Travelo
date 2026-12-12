import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { selection } from '@/hooks/haptics';
import { components, focusRing, layout, motion, semantic, typography } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { usePressScale } from './usePressScale';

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
      {options.map((option) => (
        <Segment
          key={option.value}
          label={option.label}
          selected={option.value === value}
          focused={option.value === focusedValue}
          onPress={() => {
            if (option.value === value) return;
            selection();
            onChange(option.value);
          }}
          onFocus={() => setFocusedValue(option.value)}
          onBlur={() => setFocusedValue(null)}
        />
      ))}
    </View>
  );
}

type SegmentProps = { label: string; selected: boolean; focused: boolean; onPress: () => void; onFocus: () => void; onBlur: () => void };

function Segment({ label, selected, focused, onPress, onFocus, onBlur }: SegmentProps) {
  const theme = useTheme();
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.chip);
  const slop = (layout.touchTarget - segmented.height) / 2;
  return (
    // The wrapper takes the row's width share; the segment inside keeps its minHeight (no flex, it is a column).
    // RN never extends hitSlop past the parent bounds, so the wrapper is padded out by the slop; the negative margin keeps its layout size.
    <Animated.View testID="segment-motion" style={[{ flex: 1, paddingVertical: slop, marginVertical: -slop }, motionStyle]}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked: selected }}
        aria-checked={selected}
        // 44 dp segment + 2 + 2 = the 48 dp touch target.
        hitSlop={{ top: slop, bottom: slop }}
        onPress={onPress}
        onFocus={onFocus}
        onBlur={onBlur}
        {...pressHandlers}
        style={({ pressed }) => ({
          minHeight: segmented.height,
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
          minimumFontScale={0.85}
          style={[typography.scale.bodyMedium, { color: selected ? theme.textPrimary : theme.textSecondary }]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}
