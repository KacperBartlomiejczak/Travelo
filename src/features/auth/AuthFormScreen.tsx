import { useHeaderHeight } from 'expo-router/react-navigation';
import { CircleAlert } from 'lucide-react-native';
import { useRef, type ReactNode, type RefObject } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineBanner } from '@/components/OfflineBanner';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useScrollFocusedFieldIntoView } from '@/features/trip-create/WizardScreen';
import { useIsOffline } from '@/providers/BudgetSync';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  /** `<testID>` is the frame, `<testID>-scroll` the scrolling part. */
  testID: string;
  title: string;
  hint?: string;
  /** The form fields; they scroll. */
  children: ReactNode;
  /** The buttons (and an error above them), pinned in the thumb zone above the keyboard. */
  footer: ReactNode;
  /** For a screen without a header (profile setup): the content starts below the status bar. */
  topInset?: boolean;
  /** Lets a screen scroll the fields, e.g. to the first one with an error. */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  /** Replaces the default offline banner text, for a screen where the default would promise a later sync. */
  offlineText?: string;
  /** Replaces the safe-area bottom inset under the footer, for a screen hosted above the floating pill. */
  bottomInset?: number;
};

/**
 * Frame of the e-mail and code screens (auth-onboarding step 7): heading and hint, the offline banner (P4), the fields in a
 * scroll view, and the actions pinned at the bottom. Like the wizard, the frame is padded by the keyboard's height on both
 * platforms (with edge-to-edge Android does not resize the window), so the action stays above the keyboard.
 */
export function AuthFormScreen({ testID, title, hint, children, footer, topInset = false, scrollRef, offlineText, bottomInset }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // The frame sits under the stack header; the keyboard's position is measured from the top of the window.
  const headerHeight = useHeaderHeight();
  const { width } = useWindowDimensions();
  const offline = useIsOffline();
  // While open, the keyboard padding already covers the nav bar; adding the inset again doubles the gap.
  const keyboardVisible = useKeyboardVisible();
  const { spacing, typography } = tokens;
  const side = width < tokens.layout.compactBreakpoint ? spacing[4] : spacing[5];
  const ownScrollRef = useRef<ScrollViewInstance>(null);
  const scroll = scrollRef ?? ownScrollRef;
  const keyboardScrollProps = useScrollFocusedFieldIntoView(scroll, spacing[4]);

  return (
    <KeyboardAvoidingView
      testID={testID}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      {/* Without a header the status bar area is a solid, fixed strip, so what scrolls up is hidden behind it and never drawn under the clock (D24). */}
      {topInset && <View testID={`${testID}-top-inset`} style={{ height: insets.top, backgroundColor: theme.background }} />}
      <ScrollView
        showsVerticalScrollIndicator={false}
        ref={scroll}
        testID={`${testID}-scroll`}
        keyboardShouldPersistTaps="handled"
        {...keyboardScrollProps}
        contentContainerStyle={[
          styles.column,
          { maxWidth: tokens.layout.maxContentWidth, paddingHorizontal: side, paddingTop: spacing[4], paddingBottom: spacing[4], gap: spacing[6] },
        ]}
      >
        <View style={{ gap: spacing[2] }}>
          <Text accessibilityRole="header" style={[typography.scale.h2, { color: theme.textPrimary }]}>
            {title}
          </Text>
          {hint && <Text style={[typography.scale.body, { color: theme.textSecondary }]}>{hint}</Text>}
        </View>
        {offline && <OfflineBanner text={offlineText} />}
        {children}
      </ScrollView>
      <View
        testID={`${testID}-footer`}
        style={[
          styles.column,
          { maxWidth: tokens.layout.maxContentWidth, paddingHorizontal: side, paddingTop: spacing[3], paddingBottom: (keyboardVisible ? 0 : (bottomInset ?? insets.bottom)) + spacing[4], gap: spacing[3] },
        ]}
      >
        {footer}
      </View>
    </KeyboardAvoidingView>
  );
}

/**
 * An error above the pinned buttons, with an icon (never colour alone). The screen announces it by itself when it appears, so
 * this is not a live region as well: that would read it twice.
 */
export function FormError({ testID, message }: { testID: string; message: string }) {
  const theme = useTheme();
  return (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1] }}>
      <CircleAlert
        testID={`${testID}-icon`}
        size={tokens.iconography.size.xs}
        strokeWidth={tokens.iconography.strokeWidth}
        color={semantic.error[theme.mode]}
        aria-hidden
      />
      <Text style={[tokens.typography.scale.body, { color: semantic.error[theme.mode], flexShrink: 1 }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { width: '100%', alignSelf: 'center' },
});
