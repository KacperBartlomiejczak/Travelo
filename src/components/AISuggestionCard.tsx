import { LinearGradient } from 'expo-linear-gradient';
import { ExternalLink, MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { aiGradients, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AIBadge } from './AIBadge';

type Props = {
  title: string;
  /** Empty = no reason line. */
  reason: string;
  address?: string;
  /** Pre-formatted match lines, e.g. `t('plan.match', …)`. */
  matches?: string[];
  /** Omitted = no Maps action (e.g. the place is unavailable). */
  onOpenMaps?: () => void;
};

const { aiCard } = tokens.components;
const signature = aiGradients.signature;

// AI suggestion card (DESIGN §8.9, Components "AISuggestionCard"): AI surface, 1 dp signature border, badge and reason
// always shown. Only the Maps action today (D26; Add/Adjust/Dismiss wait for Part B).
export function AISuggestionCard({ title, reason, address, matches = [], onOpenMaps }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const surface = aiGradients.surface[theme.mode];
  return (
    <View style={{ borderRadius: aiCard.radius, padding: aiCard.borderWidth }}>
      <LinearGradient
        testID="ai-card-border"
        colors={[...signature.colors]}
        locations={[...signature.locations]}
        start={signature.start}
        end={signature.end}
        style={[StyleSheet.absoluteFill, { borderRadius: aiCard.radius }]}
      />
      <LinearGradient
        colors={[...surface.colors]}
        locations={[...surface.locations]}
        start={surface.start}
        end={surface.end}
        style={{
          borderRadius: aiCard.radius - aiCard.borderWidth,
          padding: aiCard.padding - aiCard.borderWidth,
          gap: tokens.spacing[2],
        }}
      >
        <AIBadge />
        <Text accessibilityRole="header" style={[tokens.typography.scale.h4, { color: theme.textPrimary }]}>
          {title}
        </Text>
        {address ? (
          <View style={[styles.row, { gap: tokens.spacing[1] }]}>
            <MapPin
              testID="ai-card-address-icon"
              size={tokens.iconography.size.xxs}
              strokeWidth={tokens.iconography.strokeWidth}
              color={theme.textSecondary}
              aria-hidden
            />
            <Text style={[tokens.typography.scale.caption, { color: theme.textSecondary, flexShrink: 1 }]}>{address}</Text>
          </View>
        ) : null}
        {reason ? <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{reason}</Text> : null}
        {matches.map((line) => (
          <Text key={line} style={[tokens.typography.scale.label, { color: theme.textSecondary }]}>
            {line}
          </Text>
        ))}
        {onOpenMaps ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('plan.result.openMapsLabel', { place: title })}
          onPress={onOpenMaps}
          style={({ pressed }) => [
            styles.action,
            { minHeight: tokens.layout.touchTarget, gap: tokens.spacing[2] },
            pressed && { opacity: tokens.motion.pressedOpacityAI },
          ]}
        >
          <ExternalLink
            testID="ai-card-maps-icon"
            size={tokens.iconography.size.xs}
            strokeWidth={tokens.iconography.strokeWidth}
            color={theme.primary}
            aria-hidden
          />
          <Text style={[tokens.typography.scale.buttonSmall, { color: theme.primary, flexShrink: 1 }]}>{t('plan.result.openMaps')}</Text>
        </Pressable>
        ) : null}
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  action: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%' },
});
