import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { aiGradients, radii, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Variant = 'confirmed' | 'next' | 'ai';

type Props = {
  /** confirmed / next = human stops, ai = AI proposal (DESIGN §12 human vs AI contract). */
  variant: Variant;
  /** Omitted = empty time column (AI plan items have no times yet, Part B). */
  time?: string;
  /** Omitted when the content (e.g. an AISuggestionCard) carries its own title. */
  title?: string;
  subtitle?: string;
  children?: ReactNode;
  /** The last row ends the rail. */
  isLast?: boolean;
  /** A rail segment fills the space above the node, so the rail runs on from the row (or heading) above. */
  railAbove?: boolean;
};

const { timeline } = tokens.components;
const signature = aiGradients.signature;

function Node({ variant }: { variant: Variant }) {
  const theme = useTheme();
  if (variant === 'ai') {
    return (
      <View
        testID="timeline-node"
        style={[styles.pill, { width: timeline.aiNodeSize, height: timeline.aiNodeSize, padding: timeline.aiNodeBorder }]}
      >
        <LinearGradient
          testID="timeline-node-ai-ring"
          colors={[...signature.colors]}
          locations={[...signature.locations]}
          start={signature.start}
          end={signature.end}
          style={[StyleSheet.absoluteFill, styles.pill]}
        />
        <View testID="timeline-node-inner" style={[styles.pill, styles.fill, { backgroundColor: theme.surface }]} />
      </View>
    );
  }
  if (variant === 'next') {
    const size = timeline.currentNodeSize;
    const ring = timeline.currentNodeRing;
    // Mockup ring is a box-shadow outside the 12 dp dot, so the ring is padding around it.
    return (
      <View
        testID="timeline-node"
        style={[styles.pill, { width: size + 2 * ring, height: size + 2 * ring, padding: ring, backgroundColor: theme.primarySoft }]}
      >
        <View testID="timeline-node-dot" style={[styles.pill, { width: size, height: size, backgroundColor: theme.primary }]} />
      </View>
    );
  }
  const size = timeline.confirmedNodeSize;
  return <View testID="timeline-node" style={[styles.pill, { width: size, height: size, backgroundColor: theme.primary }]} />;
}

// Timeline row (Components "Timeline nodes", tokens.components.timeline): time column, node on a 2 dp rail, content.
export function TimelineRow({ variant, time, title, subtitle, children, isLast = false, railAbove = false }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={styles.row}>
      {time ? (
        <Text
          maxFontSizeMultiplier={1.4}
          style={[tokens.typography.scale.scheduleTime, { width: timeline.timeColumnWidth, color: theme.textPrimary }]}
        >
          {time}
        </Text>
      ) : (
        <View style={{ width: timeline.timeColumnWidth }} />
      )}
      <View
        testID="timeline-rail-column"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.railColumn, { width: timeline.railColumnWidth, paddingTop: tokens.spacing[1] }]}
      >
        {railAbove && (
          <View
            testID="timeline-rail-above"
            style={[
              styles.railAbove,
              { left: (timeline.railColumnWidth - timeline.railWidth) / 2, width: timeline.railWidth, height: tokens.spacing[1], backgroundColor: theme.border },
            ]}
          />
        )}
        <Node variant={variant} />
        {!isLast && (
          <View testID="timeline-rail" style={[styles.fill, { width: timeline.railWidth, backgroundColor: theme.border }]} />
        )}
      </View>
      <View style={[styles.fill, { gap: tokens.spacing[1], paddingBottom: isLast ? tokens.spacing[0] : tokens.spacing[5] }]}>
        {variant === 'next' && (
          <Text style={[tokens.typography.scale.label, { color: theme.primary }]}>{t('timeline.next')}</Text>
        )}
        {title ? <Text style={[tokens.typography.scale.scheduleTitle, { color: theme.textPrimary }]}>{title}</Text> : null}
        {subtitle ? <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{subtitle}</Text> : null}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radii.pill },
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  railColumn: { alignItems: 'center' },
  railAbove: { position: 'absolute', top: 0 },
});
