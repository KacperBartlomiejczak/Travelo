import { router, Stack } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { IconButton } from '@/components/IconButton';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { TripDraftProvider, useTripDraft } from '@/features/trip-create/TripDraftContext';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

// Asks before leaving the wizard with entered data (D19). Rendered in the layout, so it guards the
// whole wizard route in the root stack, not a single step. The blocked navigation is kept until the
// organizer answers: "Odrzuć" lifts the guard and repeats it (expo-router 58 `repeat`), "Zostań", a tap outside and
// Android back drop it. Another attempt to leave while the dialog is open keeps the first action, so dialogs never stack.
function LeaveGuard() {
  const { t } = useTranslation();
  const { isDirty, isComplete } = useTripDraft();
  const [pendingRepeat, setPendingRepeat] = useState<{ repeat: () => void } | null>(null);
  const [leaving, setLeaving] = useState(false);
  usePreventRemove(isDirty && !isComplete && !leaving, ({ repeat }) => setPendingRepeat((current) => current ?? { repeat }));

  const leave = () => {
    if (!pendingRepeat) return;
    setPendingRepeat(null);
    setLeaving(true);
    pendingRepeat.repeat();
  };

  return (
    <ConfirmDialog
      visible={pendingRepeat !== null}
      destructive
      title={t('newTrip.discard.title')}
      message={t('newTrip.discard.message')}
      confirmLabel={t('newTrip.discard.confirm')}
      cancelLabel={t('newTrip.discard.cancel')}
      onConfirm={leave}
      onCancel={() => setPendingRepeat(null)}
    />
  );
}

export default function NewTripLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  // Same push as the rest of the app; reduced motion only fades (null = not reduced).
  const animation = useReduceMotion() === true ? 'fade' : 'slide_from_right';

  return (
    <TripDraftProvider>
      <LeaveGuard />
      <Stack
        screenOptions={{
          title: t('newTrip.title'),
          headerBackTitle: t('newTrip.back'),
          headerTitleAlign: 'center',
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.textPrimary,
          headerTitleStyle: { ...tokens.typography.scale.h4, color: theme.textPrimary },
          headerShadowVisible: false,
          animation,
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            // First screen of a nested stack has no native back button; an X closes the wizard (mockup 2A).
            // Leaving still goes through LeaveGuard.
            headerLeft: () => <IconButton icon={X} label={t('common.close')} onPress={() => router.back()} />,
          }}
        />
      </Stack>
    </TripDraftProvider>
  );
}
