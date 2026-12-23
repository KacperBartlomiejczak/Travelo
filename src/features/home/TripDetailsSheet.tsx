import { CircleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ScrollView, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { CoverPicker } from '@/components/CoverPicker';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TextField } from '@/components/TextField';
import { useUpdateTripDetails } from '@/hooks/useTrips';
import { useIsOffline } from '@/providers/BudgetSync';
import { TRIP_NAME_MAX_LENGTH, TripDetailsInputSchema, type CoverChoice, type TripSummary } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = { visible: boolean; trip: TripSummary; onClose: () => void; onDismissed?: () => void };

// Changing the name and cover of an existing trip (trip-edit-menu A2, D5, D12): the same form as the wizard's summary
// card, checked with the same schema and messages. Server-first, so offline saving is disabled (D5); the cover is always
// one of the presets or a gallery photo (trip-covers D1).
export function TripDetailsSheet({ visible, trip, onClose, onDismissed }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const update = useUpdateTripDetails();
  const offline = useIsOffline();
  const [name, setName] = useState(trip.name);
  const [coverImageUri, setCoverImageUri] = useState<CoverChoice>(trip.coverImageUri);
  // The name error appears after the first "Zapisz" and then follows every change (as on the wizard's summary).
  const [submitted, setSubmitted] = useState(false);
  const wasVisible = useRef(visible);
  useEffect(() => {
    if (visible && !wasVisible.current) {
      setName(trip.name);
      setCoverImageUri(trip.coverImageUri);
      setSubmitted(false);
      update.reset();
    }
    wasVisible.current = visible;
  }, [visible, trip.name, trip.coverImageUri, update]);

  const result = TripDetailsInputSchema.safeParse({ name, coverImageUri });
  const nameError = submitted && !result.success ? result.error.issues[0].message : undefined;

  function save() {
    setSubmitted(true);
    if (!result.success) {
      AccessibilityInfo.announceForAccessibility(t('newTrip.fixErrors'));
      return;
    }
    update.mutate(
      { tripId: trip.id, input: result.data },
      { onSuccess: onClose, onError: () => AccessibilityInfo.announceForAccessibility(t('tripDetails.saveError')) },
    );
  }

  return (
    <BottomSheet visible={visible} title={t('tripDetails.title')} onClose={onClose} onDismissed={onDismissed}>
      {/* Scrolls when the cover preview and the keyboard do not fit; the save button below stays in reach. */}
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: tokens.spacing[4] }}>
        <TextField
          label={t('newTrip.summary.name')}
          value={name}
          onChangeText={setName}
          maxLength={TRIP_NAME_MAX_LENGTH}
          error={nameError ? t(nameError, { max: TRIP_NAME_MAX_LENGTH }) : undefined}
        />
        <CoverPicker value={coverImageUri} onChange={setCoverImageUri} urls={trip.coverUrls} />
      </ScrollView>
      {update.isError && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[1] }}>
          <CircleAlert
            testID="trip-details-error-icon"
            size={tokens.iconography.size.xs}
            strokeWidth={tokens.iconography.strokeWidth}
            color={semantic.error[theme.mode]}
            aria-hidden
          />
          <Text accessibilityLiveRegion="polite" style={[tokens.typography.scale.caption, { color: semantic.error[theme.mode], flexShrink: 1 }]}>
            {t('tripDetails.saveError')}
          </Text>
        </View>
      )}
      {offline && <Text style={[tokens.typography.scale.caption, { color: theme.textSecondary }]}>{t('tripMenu.offlineHint')}</Text>}
      <PrimaryButton label={t('tripDetails.save')} onPress={save} loading={update.isPending} disabled={offline} />
    </BottomSheet>
  );
}
