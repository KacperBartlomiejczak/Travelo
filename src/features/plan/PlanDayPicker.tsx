import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';

import { brand, focusRing, semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { dates: string[]; selected: number; onSelect: (index: number) => void };

const { spacing, typography } = tokens;
const { dayPill } = tokens.components;

// Day pills (PlanAI.dc.html, 4A): "Day n · date" in a 44 dp pill inside a 48 dp hit area; `YYYY-MM-DD` is read as UTC
// so it never shifts a day.
export function PlanDayPicker({ dates, selected, onSelect }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const xs = useRef<number[]>([]);
  const [focused, setFocused] = useState<number | null>(null);
  const parse = (date: string) => new Date(`${date}T00:00:00Z`);
  const short = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', day: 'numeric', month: 'short' });
  const full = new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', dateStyle: 'full' });

  const reveal = (index: number) => scroll.current?.scrollTo({ x: Math.max(0, (xs.current[index] ?? 0) - spacing[4]), animated: false });
  useEffect(() => reveal(selected), [selected]);

  return (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: dayPill.gap }}>
      {dates.map((date, index) => {
        const active = index === selected;
        return (
          <Pressable
            key={`${date}-${index}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={full.format(parse(date))}
            onLayout={(e) => {
              xs.current[index] = e.nativeEvent.layout.x;
              if (active) reveal(index);
            }}
            onPress={() => onSelect(index)}
            onFocus={() => setFocused(index)}
            onBlur={() => setFocused(null)}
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
                borderColor: brand.pine,
                ...(focused === index && {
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
                {t('plan.result.dayPill', { n: index + 1, date: short.format(parse(date)) })}
              </Text>
            </View>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
