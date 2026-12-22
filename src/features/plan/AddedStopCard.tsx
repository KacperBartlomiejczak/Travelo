import { ArrowUpRight, MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { Card } from '@/components/Card';
import { IconButton } from '@/components/IconButton';
import { TextButton } from '@/components/TextButton';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, typography, iconography } = tokens;

type Props = {
  title: string;
  address?: string;
  /** "Added by ..." */
  addedBy?: string;
  onOpenMaps?: () => void;
  onOpenWebsite?: () => void;
  action?: ReactNode;
};

/** A place a person chose (DESIGN §12 "Organizer-created stop"): solid surface and border, nothing of the AI look. */
export function AddedStopCard({ title, address, addedBy, onOpenMaps, onOpenWebsite, action }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const caption = [typography.scale.caption, { color: theme.textSecondary, flexShrink: 1 }];
  return (
    <Card testID="added-stop-card">
      <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary }]}>
        {title}
      </Text>
      {address ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
          <MapPin size={iconography.size.xxs} strokeWidth={iconography.strokeWidth} color={theme.textSecondary} aria-hidden />
          <Text style={caption}>{address}</Text>
        </View>
      ) : null}
      {addedBy ? <Text style={caption}>{addedBy}</Text> : null}
      {onOpenMaps || onOpenWebsite || action ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: spacing[1] }}>
          {action}
          {onOpenWebsite ? (
            <TextButton variant="ghost" label={t('plan.result.website')} accessibilityLabel={t('plan.result.websiteLabel', { place: title })} onPress={onOpenWebsite} />
          ) : null}
          {onOpenMaps ? <IconButton icon={ArrowUpRight} label={t('plan.result.openMapsLabel', { place: title })} onPress={onOpenMaps} /> : null}
        </View>
      ) : null}
    </Card>
  );
}
