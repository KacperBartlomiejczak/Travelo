import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { input, listRow } = tokens.components;
const { scale } = tokens.typography;

/** The bordered box under a search field that holds its result rows or messages. */
export function FieldListBox({ testID, busy = false, children }: { testID: string; busy?: boolean; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      testID={testID}
      accessibilityState={busy ? { busy: true } : undefined}
      style={{
        borderWidth: input.borderWidth,
        borderColor: theme.border,
        borderRadius: input.radius,
        backgroundColor: theme.surface,
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

type OptionProps = {
  title: string;
  subtitle?: string | null;
  accessibilityLabel: string;
  first: boolean;
  dividerTestID: string;
  onPress: () => void;
};

// One result: a list row (DESIGN §8). Pressed is surfaceSecondary, focused a 2dp inset primary border (paid for by the padding,
// so the text stays put); the divider above starts at the text column.
export function FieldOption({ title, subtitle, accessibilityLabel, first, dividerTestID, onPress }: OptionProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => ({
        minHeight: listRow.minHeight,
        justifyContent: 'center',
        paddingHorizontal: listRow.horizontalPadding - (focused ? input.focusBorderWidth : 0),
        paddingVertical: tokens.spacing[3] - (focused ? input.focusBorderWidth : 0),
        backgroundColor: pressed ? theme.surfaceSecondary : theme.surface,
        ...(focused ? { borderWidth: input.focusBorderWidth, borderColor: theme.primary } : {}),
      })}
    >
      {!first && (
        <View
          testID={dividerTestID}
          style={{
            position: 'absolute',
            top: 0,
            left: listRow.horizontalPadding,
            right: 0,
            height: input.borderWidth,
            backgroundColor: theme.divider,
          }}
        />
      )}
      <Text style={[scale.bodyMedium, { color: theme.textPrimary }]}>{title}</Text>
      {subtitle ? (
        <Text numberOfLines={1} style={[scale.caption, { color: theme.textSecondary }]}>
          {subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
}
