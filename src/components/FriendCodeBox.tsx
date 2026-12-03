import { Share2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Share, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { code: string; testID?: string };

const { friendCodeBox, iconButton } = tokens.components;

// Friend-code share box (DESIGN §8.12, D25): label, the code, a ready status line and a share button. Sharing uses the
// system sheet; cancelling or a failure is silent.
export function FriendCodeBox({ code, testID }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  const share = () => {
    Share.share({ message: t('profile.shareMessage', { code }) }).catch(() => {});
  };

  return (
    <View
      testID={testID}
      style={{
        backgroundColor: theme.surfaceSecondary,
        borderRadius: friendCodeBox.radius,
        padding: friendCodeBox.padding,
        flexDirection: 'column',
        gap: tokens.spacing[2],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2] }}>
        <View
          testID="friend-code-text"
          accessible
          accessibilityLabel={t('profile.friendCodeSpoken', { code: code.split('').join(' ') })}
          // Profile.dc.html gives a 2 px gap; the spacing scale has no 2-step.
          style={{ flex: 1, gap: 2 }}
        >
          <Text style={[tokens.typography.scale.label, { color: theme.textSecondary }]}>{t('profile.friendCode')}</Text>
          <Text style={[tokens.typography.component.friendCode, { color: theme.textPrimary }]}>{code}</Text>
        </View>
        {/* alpine.css `.icon-btn` on `surface`, as in the mockup */}
        <View
          testID="friend-code-share-tile"
          style={{
            width: iconButton.size,
            height: iconButton.size,
            borderRadius: iconButton.radius,
            backgroundColor: theme.surface,
            overflow: 'hidden',
          }}
        >
          <IconButton icon={Share2} label={t('profile.shareCode')} onPress={share} />
        </View>
      </View>
      <Text style={[tokens.typography.scale.caption, { color: theme.textSecondary }]}>{t('profile.friendCodeReady')}</Text>
    </View>
  );
}
