import { CircleAlert } from 'lucide-react-native';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TextButton } from '@/components/TextButton';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  message: string;
  retryLabel: string;
  onRetry: () => void;
  testID?: string;
};

// A whole-screen error state (design-context §10.3: CircleAlert, a short explanation, a retry; it never blames the user).
// Same look as the error state of the home screen. Used by the gate when the app cannot start or the profile cannot be read.
export function FullScreenError({ message, retryLabel, onRetry, testID }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { spacing, typography } = tokens;
  const isCompact = width < tokens.layout.compactBreakpoint;

  // The error replaces the splash screen without focus moving; VoiceOver needs it announced.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  return (
    <View
      testID={testID}
      style={[
        styles.screen,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + spacing[4],
          paddingBottom: insets.bottom + spacing[4],
          paddingHorizontal: isCompact ? tokens.layout.compactGutter : tokens.layout.screenGutter,
        },
      ]}
    >
      <View style={[styles.content, { maxWidth: tokens.layout.maxContentWidth, gap: spacing[3] }]}>
        <CircleAlert
          testID="full-screen-error-icon"
          size={tokens.iconography.size.lg}
          strokeWidth={tokens.iconography.strokeWidth}
          color={semantic.error[theme.mode]}
          aria-hidden
        />
        <Text style={[typography.scale.body, styles.message, { color: theme.textPrimary }]}>
          {message}
        </Text>
        <TextButton variant="secondary" label={retryLabel} onPress={onRetry} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, width: '100%', alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  message: { textAlign: 'center' },
});
