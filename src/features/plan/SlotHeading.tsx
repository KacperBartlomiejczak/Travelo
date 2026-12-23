import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, typography } = tokens;
const { timeline } = tokens.components;

type Props = {
  label: string;
  isFirst: boolean;
  /** The colour behind the heading (screen or sheet): the label wears it to cover the rail at large font sizes. */
  background: string;
  action?: ReactNode;
  status?: ReactNode;
};

/** A part-of-day heading; the timeline rail runs through it, so the day reads as one line. */
export function SlotHeading({ label, isFirst, background, action, status }: Props) {
  const theme = useTheme();
  const hasAction = action !== undefined;
  // Bare label: flex-start keeps its background off the rail; in the row alignItems centres it with the action.
  const text = (
    <Text style={[typography.scale.label, { color: theme.textSecondary, backgroundColor: background }, !hasAction && { alignSelf: 'flex-start' }]}>{label}</Text>
  );
  return (
    <View testID="slot-heading" style={{ paddingTop: isFirst ? spacing[1] : spacing[3], paddingBottom: spacing[2] }}>
      {!isFirst && (
        <View
          testID="slot-heading-rail"
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: timeline.timeColumnWidth + (timeline.railColumnWidth - timeline.railWidth) / 2,
            width: timeline.railWidth,
            backgroundColor: theme.border,
          }}
        />
      )}
      {hasAction ? (
        <View testID="slot-heading-row" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[2] }}>
          {text}
          {action}
        </View>
      ) : (
        text
      )}
      {status ? <View testID="slot-heading-status" style={{ paddingLeft: timeline.timeColumnWidth + timeline.railColumnWidth }}>{status}</View> : null}
    </View>
  );
}
