import { CircleAlert } from 'lucide-react-native';
import { useEffect } from 'react';
import { AccessibilityInfo, Modal, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { TextButton } from '@/components/TextButton';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  visible: boolean;
  /** What failed. */
  title: string;
  /** Why; may hold several lines. Never blames the user. */
  message: string;
  actionLabel: string;
  onAction: () => void;
  /** With `closeLabel`, adds a second text button; the Android back button prefers it over `onAction`. */
  onClose?: () => void;
  closeLabel?: string;
  testID?: string;
};

// A full-screen error (design-context §10.3, friends-edit D2): what failed, why, and one way forward. Same look as
// FullScreenError, but in a native modal so it can open over any screen. Text scrolls; the buttons stay pinned.
export function ErrorModal({ visible, title, message, actionLabel, onAction, onClose, closeLabel, testID }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { spacing, typography } = tokens;
  const gutter = width < tokens.layout.compactBreakpoint ? tokens.layout.compactGutter : tokens.layout.screenGutter;

  // The modal opens without focus moving; screen readers need it announced.
  useEffect(() => {
    if (visible) AccessibilityInfo.announceForAccessibility(`${title}. ${message}`);
  }, [visible, title, message]);

  return (
    <Modal testID={testID && `${testID}-modal`} visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onClose ?? onAction}>
      <View
        testID={testID}
        accessibilityViewIsModal
        style={{
          flex: 1,
          backgroundColor: theme.background,
          paddingTop: insets.top + spacing[4],
          paddingBottom: insets.bottom + spacing[4],
          paddingHorizontal: gutter,
          gap: spacing[4],
        }}
      >
        <ScrollView
          testID={testID && `${testID}-scroll`}
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: spacing[3], maxWidth: tokens.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}
        >
          <CircleAlert size={tokens.iconography.size.lg} strokeWidth={tokens.iconography.strokeWidth} color={semantic.error[theme.mode]} aria-hidden />
          <Text accessibilityRole="header" style={[typography.scale.h3, { color: theme.textPrimary, textAlign: 'center' }]}>
            {title}
          </Text>
          <Text style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'center' }]}>{message}</Text>
        </ScrollView>
        <View style={{ gap: spacing[2], maxWidth: tokens.layout.maxContentWidth, width: '100%', alignSelf: 'center' }}>
          <PrimaryButton label={actionLabel} onPress={onAction} />
          {onClose && closeLabel && <TextButton variant="ghost" label={closeLabel} onPress={onClose} />}
        </View>
      </View>
    </Modal>
  );
}
