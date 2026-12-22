import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { AvatarGroup } from '@/components/AvatarGroup';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** "Picked for" + avatars under an AI card (plan-offline step 4c). */
export function PickedFor({ people }: ComponentProps<typeof AvatarGroup>) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (people.length === 0) return null;
  return (
    <View testID="picked-for" style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: tokens.spacing[2] }}>
      {/* The avatar group's label already says it; keep this out of the reading order. */}
      <Text aria-hidden style={[tokens.typography.scale.caption, { color: theme.textSecondary, flexShrink: 1 }]}>
        {t('plan.pickedFor')}
      </Text>
      <AvatarGroup people={people} />
    </View>
  );
}
