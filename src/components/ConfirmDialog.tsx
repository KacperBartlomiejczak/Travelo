import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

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
const { motion } = tokens;
const [x1, y1, x2, y2] = motion.easing.easeOutStrong;
const DIALOG_ENTER_SCALE = 0.95;
const DIALOG_MAX_HEIGHT = '90%';

// Confirm dialog (DESIGN §8.14): centred on a scrim, width viewport − 40dp, at most 420dp, level 4,
// actions in a right-aligned row, the safe cancel first and the confirm action last, 16dp apart so they are never adjacent. The
// caller passes translated strings. Dismissing (scrim, back button) means cancel. Motion runs on Reanimated (UI thread):
// enters over 220 ms (`duration.standard`) and exits faster over 160 ms (`duration.fast`) with `easeOutStrong` and subtle
// `0.95 -> 1` scale; with reduce motion it fades opacity-only capped at `reducedMaxDuration` (DESIGN §7.3). Screen readers:
// the Android Modal is its own window that TalkBack announces and traps focus in; on iOS `accessibilityViewIsModal` keeps
// VoiceOver inside the dialog.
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
  const progress = useSharedValue(0);
  // DESIGN §7.3: opacity-only fade capped at reducedMaxDuration when reduce motion is enabled or not yet known.
  const reduceMotion = useReduceMotion() !== false;

  // The Modal stays mounted after `visible` turns false until the exit animation has finished.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const open = visible || mounted;

  useEffect(() => {
    if (!open) {
      progress.value = 0;
      return;
    }
    const base = visible ? motion.duration.standard : motion.duration.fast;
    const duration = reduceMotion ? Math.min(base, motion.reducedMaxDuration) : base;
    progress.value = withTiming(
      visible ? 1 : 0,
      { duration, easing: Easing.bezier(x1, y1, x2, y2) },
      (finished) => {
        if (finished && !visible) scheduleOnRN(setMounted, false);
      },
    );
  }, [visible, open, reduceMotion, progress]);

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const dialogAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : DIALOG_ENTER_SCALE + (1 - DIALOG_ENTER_SCALE) * progress.value }],
  }));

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
      style={[{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: dialog.horizontalMargin }, containerAnimatedStyle]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={dismiss}
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.sheetScrim }]}
      />
      <Animated.View
        testID="confirm-dialog"
        accessibilityViewIsModal
        style={[
          {
            width: '100%',
            maxHeight: DIALOG_MAX_HEIGHT,
            maxWidth: dialog.maxWidth,
            borderRadius: dialog.radius,
            padding: dialog.padding,
            backgroundColor: theme.surfaceElevated,
            ...theme.elevation.level4, // DESIGN §8.14: level 4 (a border in dark mode)
          },
          dialogAnimatedStyle,
        ]}
      >
        {/* Bounded by maxHeight: at 1.3x+ Dynamic Type the buttons always scroll into reach instead of clipping off-screen. */}
        <ScrollView showsVerticalScrollIndicator={false} testID="confirm-dialog-scroll" keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: tokens.spacing[6] }}>
          {content}
        </ScrollView>
      </Animated.View>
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
