import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePressScale } from '@/components/usePressScale';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { focusRing, motion, semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { dates: string[]; selected: number; onSelect: (index: number) => void };

const { spacing, typography } = tokens;
const { dayPill } = tokens.components;

type DayPillProps = {
  label: string;
  accessibilityLabel: string;
  active: boolean;
  focused: boolean;
  onLayout: (e: LayoutChangeEvent) => void;
  onPress: () => void;
  onFocus: () => void;
  onBlur: () => void;
};

function DayPill({ label, accessibilityLabel, active, focused, onLayout, onPress, onFocus, onBlur }: DayPillProps) {
  const theme = useTheme();
  const { style: motionStyle, ...pressHandlers } = usePressScale(motion.press.chip);
  return (
    <Animated.View style={motionStyle} onLayout={onLayout}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        onFocus={onFocus}
        onBlur={onBlur}
        {...pressHandlers}
        style={{ minHeight: dayPill.hitHeight, justifyContent: 'center' }}
      >
        {({ pressed }) => (
          <View
            style={{
              minHeight: dayPill.height,
              justifyContent: 'center',
              paddingHorizontal: dayPill.horizontalPadding,
              paddingVertical: spacing[1],
              borderRadius: dayPill.radius,
              backgroundColor: active ? theme.primarySoft : pressed ? theme.surfaceTertiary : theme.surfaceSecondary,
              borderWidth: active ? dayPill.selectedBorderWidth : 0,
              borderColor: theme.primary,
              ...(focused && {
                outlineWidth: focusRing.width,
                outlineOffset: focusRing.offset,
                outlineColor: semantic[focusRing.color][theme.mode],
                outlineStyle: 'solid',
              }),
            }}
          >
            <Text
              style={[
                typography.scale.bodyMedium,
                { color: active ? theme.primary : theme.textSecondary, fontVariant: ['tabular-nums'] },
              ]}
            >
              {label}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

// Day pills (PlanAI.dc.html, 4A): "Day n · date" in a 44 dp pill inside a 48 dp hit area; `YYYY-MM-DD` is read as UTC
// so it never shifts a day.
export function PlanDayPicker({ dates, selected, onSelect }: Props) {
  const { t, i18n } = useTranslation();
  const scroll = useRef<ScrollViewInstance>(null);
  const xs = useRef<number[]>([]);
  const [focused, setFocused] = useState<number | null>(null);
  const parse = (date: string) => new Date(`${date}T00:00:00Z`);
  const short = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', day: 'numeric', month: 'short' });
  const full = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', dateStyle: 'full' });

  const reduceMotion = useReduceMotion() !== false;
  const reveal = useCallback(
    (index: number) => scroll.current?.scrollTo({ x: Math.max(0, (xs.current[index] ?? 0) - spacing[4]), animated: !reduceMotion }),
    [reduceMotion],
  );
  useEffect(() => reveal(selected), [reveal, selected]);

  return (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: dayPill.gap }}>
      {dates.map((date, index) => {
        const active = index === selected;
        return (
          <DayPill
            key={`${date}-${index}`}
            label={t('plan.result.dayPill', { n: index + 1, date: short.format(parse(date)) })}
            accessibilityLabel={full.format(parse(date))}
            active={active}
            focused={focused === index}
            onLayout={(e) => {
              xs.current[index] = e.nativeEvent.layout.x;
              if (active) reveal(index);
            }}
            onPress={() => onSelect(index)}
            onFocus={() => setFocused(index)}
            onBlur={() => setFocused(null)}
          />
        );
      })}
    </ScrollView>
  );
}
