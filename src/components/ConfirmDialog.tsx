import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { TextButton } from '@/components/TextButton';
import * as haptics from '@/hooks/haptics';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  /** The confirm action is destructive: it uses the error colour (its label still says what it does). */
  destructive?: boolean;
  /** Extra content between the message and the buttons, e.g. a field. With it the dialog also moves above the keyboard. */
  children?: ReactNode;
  /** The confirm button cannot be pressed yet (e.g. the typed word is not right). Cancel still works. */
  confirmDisabled?: boolean;
  /** The confirm action is running: its button shows a spinner, and the dialog cannot be closed (cancel, scrim and back do nothing). */
  busy?: boolean;
  onConfirm: () => void;
  /** Cancel button, scrim tap and Android back button: the safe choice. Never calls `onConfirm`. */
  onCancel: () => void;
};

const { dialog } = tokens.components;

// Confirm dialog (DESIGN §8.14): centred on a scrim, width viewport − 40dp, at most 420dp, level 4,
// actions in a right-aligned row, the safe cancel first and the confirm action last, 16dp apart so they are never adjacent. The
// caller passes translated strings. Dismissing (scrim, back button) means cancel. It fades over 220 ms (`duration.standard`, 220 ms), or
// appears at once with reduce motion (DESIGN §7.3). Screen readers: the Android Modal is its own window that TalkBack
// announces and traps focus in; on iOS `accessibilityViewIsModal` keeps VoiceOver inside the dialog.
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
  children,
  confirmDisabled = false,
  busy = false,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [opacity] = useState(() => new Animated.Value(0));
  // DESIGN §7.3: no fade when the system asks to reduce motion.
  const reduceMotion = useReduceMotion() === true;

  // The Modal stays mounted after `visible` turns false until the fade-out has finished.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  if (!visible && mounted && reduceMotion) setMounted(false); // with reduce motion there is no fade-out to wait for
  const open = visible || mounted;
  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(visible ? 1 : 0);
      return;
    }
    // JS driver: only opacity moves, and the native driver does not update the rendered style under Jest.
    const fade = Animated.timing(opacity, { toValue: visible ? 1 : 0, duration: tokens.motion.duration.standard, useNativeDriver: false });
    fade.start(({ finished }) => finished && !visible && setMounted(false));
    return () => fade.stop();
  }, [visible, reduceMotion, opacity]);

  const dismiss = busy ? () => {} : onCancel;

  const content = (
    <>
        <View style={{ gap: tokens.spacing[2] }}>
          <Text accessibilityRole="header" style={[tokens.typography.scale.h3, { color: theme.textPrimary }]}>
            {title}
          </Text>
          <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{message}</Text>
        </View>
        {children}
        <View testID="confirm-dialog-actions" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: tokens.spacing[4] }}>
          <TextButton variant="secondary" label={cancelLabel} onPress={onCancel} disabled={busy} />
          {destructive ? (
            <TextButton
              variant="destructive"
              label={confirmLabel}
              onPress={() => {
                haptics.warning();
                onConfirm();
              }}
              disabled={confirmDisabled}
              loading={busy}
            />
          ) : (
            <PrimaryButton size="dialog" label={confirmLabel} onPress={onConfirm} disabled={confirmDisabled} loading={busy} />
          )}
        </View>
    </>
  );

  const dialogView = (
    <Animated.View
      testID="confirm-dialog-container"
      style={{ flex: 1, opacity, justifyContent: 'center', alignItems: 'center', paddingHorizontal: dialog.horizontalMargin }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={dismiss}
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.sheetScrim }]}
      />
      <View
        testID="confirm-dialog"
        accessibilityViewIsModal
        style={{
          width: '100%',
          maxHeight: children ? '100%' : undefined,
          maxWidth: dialog.maxWidth,
          borderRadius: dialog.radius,
          padding: dialog.padding,
          gap: tokens.spacing[6],
          backgroundColor: theme.surfaceElevated,
          ...theme.elevation.level4, // DESIGN §8.14: level 4 (a border in dark mode)
        }}
      >
        {children ? (
          // Bounded by the keyboard-avoiding area: at a large font scale the buttons scroll into reach instead of leaving the screen.
          <ScrollView testID="confirm-dialog-scroll" keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: tokens.spacing[6] }}>
            {content}
          </ScrollView>
        ) : (
          content
        )}
      </View>
    </Animated.View>
  );

  return (
    <Modal testID="confirm-dialog-modal" visible={open} transparent animationType="none" onRequestClose={dismiss} statusBarTranslucent>
      {/* Only a dialog with content (a field) has a keyboard to avoid; `padding` like the bottom sheet (wizard-keyboard D5). */}
      {children ? (
        <KeyboardAvoidingView testID="confirm-dialog-keyboard" behavior="padding" style={{ flex: 1 }}>
          {dialogView}
        </KeyboardAvoidingView>
      ) : (
        dialogView
      )}
    </Modal>
  );
}
