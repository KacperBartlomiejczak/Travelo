import { Menu } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroIconButton } from '@/components/HeroIconButton';
import { tokens } from '@/theme/tokens';

// Opens the side panel from over the hero, pinned 16 dp from the left under the status bar (Main.dc.html, DESIGN §13):
// rendered on both the trip and its loading skeleton before content so screen readers reach navigation first.
const ABOVE_CONTENT = 1;

export function HeroMenuButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: 'absolute', zIndex: ABOVE_CONTENT, top: insets.top + tokens.spacing[2], left: tokens.spacing[4] }}>
      <HeroIconButton icon={Menu} label={t('trips.openList')} onPress={onPress} />
    </View>
  );
}
