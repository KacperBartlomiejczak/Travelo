import { CircleAlert } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const { spacing, typography, iconography } = tokens;

export function ErrorLine({ message }: { message: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[1] }}>
      <CircleAlert testID="adjust-error-icon" size={iconography.size.xs} strokeWidth={iconography.strokeWidth} color={semantic.error[theme.mode]} aria-hidden />
      <Text accessibilityLiveRegion="polite" style={[typography.scale.caption, { color: semantic.error[theme.mode], flexShrink: 1 }]}>
        {message}
      </Text>
    </View>
  );
}
