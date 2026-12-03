import { CircleAlert } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { TextButton } from '@/components/TextButton';
import { useDeleteTrip } from '@/hooks/useTrips';
import { useIsOffline } from '@/providers/BudgetSync';
import type { TripSummary } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { visible: boolean; trip: TripSummary; onClose: () => void; onDismissed?: () => void; onDeleted: () => void };

// Confirmation before deleting a trip (trip-edit-menu D7): the name in the title, what goes away, then the destructive
// button (D10) and "Anuluj" below it, full width and 16dp apart so they are never adjacent (D19, §5). Server-first, so
// offline the delete is disabled with the hint (D8).
export function DeleteTripSheet({ visible, trip, onClose, onDismissed, onDeleted }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const remove = useDeleteTrip();
  const offline = useIsOffline();
  const pending = remove.isPending;
  const wasVisible = useRef(visible);
  useEffect(() => {
    if (visible && !wasVisible.current) remove.reset();
    wasVisible.current = visible;
  }, [visible, remove]);

  function confirm() {
    // A successful delete resets the current-trip query, so the home screen goes to its skeleton and this sheet unmounts
    // before the mutation settles. TanStack Query v5 runs the per-call `mutate(vars, { onSuccess })` callbacks only while
    // the component is still subscribed, so they would be dropped; the promise of `mutateAsync` settles either way.
    // No state is set here after that point: the error text comes from the hook, and `onDeleted` belongs to the home screen.
    remove.mutateAsync(trip.id).then(onDeleted, () => AccessibilityInfo.announceForAccessibility(t('deleteTrip.error')));
  }

  return (
    <BottomSheet visible={visible} title={t('deleteTrip.title', { name: trip.name })} onClose={onClose} onDismissed={onDismissed} dismissible={!pending}>
      <Text style={[tokens.typography.scale.body, { color: theme.textSecondary }]}>{t('deleteTrip.body')}</Text>
      {remove.isError && (
        // Announced by the call in `confirm`; a live region as well would read it twice.
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1] }}>
          <CircleAlert
            testID="delete-trip-error-icon"
            size={tokens.iconography.size.xs}
            strokeWidth={tokens.iconography.strokeWidth}
            color={semantic.error[theme.mode]}
            aria-hidden
          />
          <Text style={[tokens.typography.scale.caption, { color: semantic.error[theme.mode], flexShrink: 1 }]}>
            {t('deleteTrip.error')}
          </Text>
        </View>
      )}
      {offline && <Text style={[tokens.typography.scale.caption, { color: theme.textSecondary }]}>{t('tripMenu.offlineHint')}</Text>}
      {/* TextButton has no loading state, so while deleting both buttons are disabled (greyed, not pressable). */}
      <View testID="delete-trip-actions" style={{ gap: tokens.spacing[4] }}>
        <TextButton variant="destructive" label={t('deleteTrip.confirm')} onPress={confirm} disabled={offline || pending} />
        <TextButton variant="secondary" label={t('deleteTrip.cancel')} onPress={onClose} disabled={pending} />
      </View>
    </BottomSheet>
  );
}
