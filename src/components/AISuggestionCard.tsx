import { LinearGradient } from 'expo-linear-gradient';
import { MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { aiGradients, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AIBadge } from './AIBadge';

type Props = {
  title: string;
  reason: string;
  /** Pre-formatted match lines, e.g. `t('plan.match', …)`. */
  matches?: string[];
  onOpenMaps: () => void;
};

const { aiCard } = tokens.components;
const signature = aiGradients.signature;

// AI suggestion card (DESIGN §9, Components "AISuggestionCard"): AI surface, 1 dp signature border, badge and reason
// always shown. Only the Maps action today (D26; Add/Adjust/Dismiss wait for Part B).
export function AISuggestionCard({ title, reason, matches = [], onOpenMaps }: Props) {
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
        <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{reason}</Text>
        {matches.map((line) => (
          <Text key={line} style={[tokens.typography.scale.label, { color: theme.textSecondary }]}>
            {line}
          </Text>
        ))}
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
          <MapPin
            size={tokens.iconography.size.xs}
            strokeWidth={tokens.iconography.strokeWidth}
            color={theme.primary}
            aria-hidden
          />
          <Text style={[tokens.typography.scale.buttonSmall, { color: theme.primary }]}>{t('plan.result.openMaps')}</Text>
        </Pressable>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  action: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
});
