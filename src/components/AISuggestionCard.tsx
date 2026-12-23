import { Map as MapIcon, MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AIBadge } from './AIBadge';
import { AICardFrame } from './AICardFrame';
import { IconButton } from './IconButton';
import { TextButton } from './TextButton';

// The 20 dp glyph sits inside a 48 dp target; pull the target out so the glyph lines up with the card's right content edge.
const mapsOutdent = -(tokens.components.iconButton.size - tokens.components.iconButton.iconSize) / 2;

type Props = {
  title: string;
  /** Empty = no reason line. */
  reason: string;
  address?: string;
  /** Pre-formatted match lines shown above the reason (`matchLines`). */
  matches?: string[];
  /** Omitted = no Maps action (e.g. the place is unavailable). */
  onOpenMaps?: () => void;
  /** Official website of the place (Google data); omitted = no button. Not a booking link. */
  onOpenWebsite?: () => void;
  /** One extra action of the caller, first in the action row. */
  action?: ReactNode;
};

// AI suggestion card (DESIGN §8.9, Components "AISuggestionCard"): AI surface, 1 dp signature border, badge and reason
// always shown. Maps and website, plus the caller's action (Adjust); Add/Dismiss wait for Part B.
export function AISuggestionCard({ title, reason, address, matches = [], onOpenMaps, onOpenWebsite, action }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <AICardFrame>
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
      {matches.map((line) => (
        <Text key={line} style={[tokens.typography.scale.bodyMedium, { color: theme.textPrimary, fontVariant: ['tabular-nums'] }]}>
          {line}
        </Text>
      ))}
      {reason ? <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{reason}</Text> : null}
      {onOpenMaps || onOpenWebsite || action ? (
        <View testID="ai-card-actions" style={[styles.row, { alignSelf: 'flex-end', flexWrap: 'wrap', justifyContent: 'flex-end', gap: tokens.spacing[1] }]}>
          {action}
          {onOpenWebsite ? (
            <View testID="ai-card-website" style={{ flexShrink: 1 }}>
              <TextButton
                variant="ghost"
                compact
                label={t('plan.result.website')}
                accessibilityLabel={t('plan.result.websiteLabel', { place: title })}
                onPress={onOpenWebsite}
              />
            </View>
          ) : null}
          {onOpenMaps ? (
            <IconButton
              icon={MapIcon}
              style={{ marginRight: mapsOutdent }}
              iconTestID="ai-card-maps-icon"
              label={t('plan.result.openMapsLabel', { place: title })}
              onPress={onOpenMaps}
            />
          ) : null}
        </View>
      ) : null}
    </AICardFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
