import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { InterestChips } from '@/components/InterestChips';
import { PrimaryButton } from '@/components/PrimaryButton';
import type { InterestTag } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  visible: boolean;
  /** The friend's name as typed; empty until there is one. */
  name: string;
  selected: readonly InterestTag[];
  onChange: (selected: InterestTag[]) => void;
  onDone: () => void;
  onClose: () => void;
  onDismissed?: () => void;
};

// What a friend likes (friends-edit D5): at least one interest is required, so there is no Skip and Done stays off at 0.
export function FriendInterestsSheet({ visible, name, selected, onChange, onDone, onClose, onDismissed }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const trimmed = name.trim();
  const none = selected.length === 0;
  return (
    <BottomSheet
      visible={visible}
      title={trimmed ? t('newTrip.friends.interestsSheet.title', { name: trimmed }) : t('newTrip.friends.interestsSheet.titleNoName')}
      onClose={onClose}
      onDismissed={onDismissed}
      footer={
        <PrimaryButton
          label={none ? t('newTrip.friends.interestsSheet.pickOne') : t('newTrip.friends.interestsSheet.done', { count: selected.length })}
          disabled={none}
          onPress={onDone}
        />
      }
    >
      <Text style={[tokens.typography.scale.body, { color: theme.textSecondary, marginBottom: tokens.spacing[4] }]}>
        {t('newTrip.friends.interestsSheet.hint')}
      </Text>
      <InterestChips icons selected={selected} onChange={onChange} />
    </BottomSheet>
  );
}
