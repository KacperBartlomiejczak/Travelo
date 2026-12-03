import { CircleAlert, Clock3 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import type { SyncStatus } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { TextButton } from './TextButton';

type Props = { status: SyncStatus; onRetry: () => void };

// Whether a change made on the phone has reached the server (DESIGN §2.3): pending = warning with Clock3, failed =
// error with CircleAlert. Icon + words, never colour alone.
export function SyncIndicator({ status, onRetry }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (status === 'synced') return null;

  const failed = status === 'failed';
  const color = tokens.semantic[failed ? 'error' : 'warning'][theme.mode];
  // The pending text is textSecondary for contrast; the icon keeps the warning color. Failed text keeps the error color.
  const textColor = failed ? color : theme.textSecondary;
  const Icon = failed ? CircleAlert : Clock3;
  return (
    <View
      testID="sync-indicator"
      style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: tokens.spacing[2] }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1], flexShrink: 1 }}>
        <Icon
          testID="sync-indicator-icon"
          size={tokens.iconography.size.xs}
          strokeWidth={tokens.iconography.strokeWidth}
          color={color}
          aria-hidden
        />
        <Text style={[tokens.typography.scale.body, { color: textColor, flexShrink: 1 }]}>{t(failed ? 'sync.failed' : 'sync.pending')}</Text>
      </View>
      {failed && <TextButton variant="ghost" label={t('sync.retry')} onPress={onRetry} />}
    </View>
  );
}
