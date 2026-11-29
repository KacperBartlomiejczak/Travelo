import { WifiOff } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { offlineBanner } = tokens.components;

// Persistent compact banner while the phone is offline (DESIGN §10): info container, 20dp WifiOff icon and explicit text.
export function OfflineBanner({ text }: { text?: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const info = tokens.semantic.info;
  const foreground = info[theme.mode];
  return (
    <View
      testID="offline-banner"
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: tokens.spacing[2],
        minHeight: offlineBanner.minHeight,
        paddingHorizontal: offlineBanner.horizontalPadding,
        paddingVertical: offlineBanner.verticalPadding,
        borderRadius: tokens.radii.sm,
        backgroundColor: info[`${theme.mode}Container`],
      }}
    >
      <WifiOff
        testID="offline-banner-icon"
        size={tokens.iconography.size.sm}
        strokeWidth={tokens.iconography.strokeWidth}
        color={foreground}
        aria-hidden
      />
      <Text style={[tokens.typography.scale.body, { color: foreground, flexShrink: 1 }]}>{text ?? t('offline.banner')}</Text>
    </View>
  );
}
