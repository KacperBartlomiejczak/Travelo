import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { TextButton } from '@/components/TextButton';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { visible: boolean; busy: boolean; offline: boolean; saving: boolean; onChange: () => void; onRemove: () => void; onClose: () => void; onDismissed?: () => void };

// The options of the profile photo preview (profile-settings D13): "Zmień zdjęcie" and "Usuń zdjęcie", the second one without a
// confirmation (D4). While a change or a removal is on its way (`busy`: the gallery is open or the call is on its way) the sheet stays and cannot be closed or pressed
// twice; the spinner (`saving`) shows only while the photo is being sent. A Modal of the preview screen, so it never opens on top of another Modal.
export function AvatarSheet({ visible, busy, offline, saving, onChange, onRemove, onClose, onDismissed }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <BottomSheet visible={visible} title={t('avatar.sheetTitle')} onClose={onClose} onDismissed={onDismissed} dismissible={!busy}>
      {saving && (
        <View testID="avatar-busy" accessible accessibilityLabel={t('avatar.working')} accessibilityState={{ busy: true }} style={{ alignItems: 'center' }}>
          <ActivityIndicator color={theme.iconMuted} />
        </View>
      )}
      <View style={{ gap: tokens.spacing[4] }}>
        <TextButton variant="secondary" label={t('avatar.change')} onPress={onChange} disabled={busy || offline} />
        <TextButton variant="destructive" label={t('avatar.remove')} onPress={onRemove} disabled={busy || offline} />
      </View>
    </BottomSheet>
  );
}
