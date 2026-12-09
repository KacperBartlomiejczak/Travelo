import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useIsPro } from '@/providers/Purchases';
import { radii, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

// Small "PRO" pill next to the nick (profile-upgrade D4, D7). Solid brand green: gradients are for AI only (alpine D8).
// `force` shows the pill regardless of the account, e.g. on a locked PRO feature (day-replan D5).
export function ProBadge({ force = false }: { force?: boolean }) {
  return force ? <ProPill /> : <GatedProBadge />;
}

function GatedProBadge() {
  return useIsPro() ? <ProPill /> : null;
}

function ProPill() {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View
      testID="pro-badge"
      accessible
      accessibilityLabel={t('profile.proLabel')}
      style={{ borderRadius: radii.pill, backgroundColor: theme.primary, flexShrink: 0 }}
    >
      <Text
        style={[
          tokens.typography.scale.caption,
          { color: theme.onPrimary, paddingHorizontal: tokens.spacing[2], paddingVertical: tokens.spacing[1] },
        ]}
      >
        {t('profile.pro')}
      </Text>
    </View>
  );
}
