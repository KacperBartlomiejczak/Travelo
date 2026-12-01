import { MoreHorizontal } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroIconButton } from '@/components/HeroIconButton';
import { tokens } from '@/theme/tokens';

// Opens the trip's actions from over the hero, mirroring HeroMenuButton 16 dp from the right (Main.dc.html, O9).
// Rendered right after the side panel button so screen readers reach both floating controls before the trip content.
const ABOVE_CONTENT = 1;

export function TripMenuButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: 'absolute', zIndex: ABOVE_CONTENT, top: insets.top + tokens.spacing[2], right: tokens.spacing[4] }}>
      <HeroIconButton icon={MoreHorizontal} label={t('tripMenu.open')} onPress={onPress} />
    </View>
  );
}
