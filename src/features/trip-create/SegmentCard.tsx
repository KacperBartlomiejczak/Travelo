import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, type LayoutChangeEvent } from 'react-native';

import { AirportField } from '@/components/AirportField';
import { DateTimeField } from '@/components/DateTimeField';
import { TextButton } from '@/components/TextButton';
import { TextField } from '@/components/TextField';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import type { SegmentDraft } from './draft';

type Field = 'from' | 'to' | 'departAt' | 'arriveAt' | 'flightNumber';
type TimeField = 'departAt' | 'arriveAt';

type Props = {
  /** Shown only when the direction has more than one segment; a single flight is bare fields (mockup 2A). */
  title?: string;
  segment: SegmentDraft;
  onChange: (segment: SegmentDraft) => void;
  /** Translated error per field. */
  errors: Partial<Record<Field, string>>;
  /** Where the departure picker starts when empty (e.g. the previous segment's arrival). */
  suggestedDeparture?: string;
  onRemove?: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  testID?: string;
};

const { cardGap, formFieldGap } = tokens.layout;

// One flight segment (D24, D27) as plain fields separated by formFieldGap, departure and arrival side by side (NewTrip1.dc.html).
export function SegmentCard({ title, segment, onChange, errors, suggestedDeparture, onRemove, onLayout, testID }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [openField, setOpenField] = useState<TimeField | null>(null);
  const set = (patch: Partial<SegmentDraft>) => onChange({ ...segment, ...patch });
  // A ticket that gave a date but no times opens the pickers on that day (same noon default as DateTimeField).
  const ticketDay = segment.suggestedDate ? `${segment.suggestedDate}T12:00` : undefined;
  const ExternalPicker = DateTimeField.Picker;
  const toggleTimeField = (field: TimeField) => (next: boolean) =>
    setOpenField((current) => (next ? field : current === field ? null : current));
  const setTimeField = (field: TimeField, local: string) =>
    set(field === 'departAt' ? { departAt: local } : { arriveAt: local });
  const timeFields: Record<TimeField, { label: string; value: string; suggested: string | undefined; error: string | undefined }> = {
    departAt: {
      label: t('newTrip.flights.departAt'),
      value: segment.departAt,
      suggested: ticketDay ?? suggestedDeparture,
      error: errors.departAt,
    },
    arriveAt: {
      label: t('newTrip.flights.arriveAt'),
      value: segment.arriveAt,
      suggested: segment.departAt || ticketDay,
      error: errors.arriveAt,
    },
  };

  return (
    <View testID={testID} onLayout={onLayout} style={{ gap: formFieldGap }}>
      {title !== undefined && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: tokens.layout.touchTarget }}>
          <Text style={[tokens.typography.scale.bodyMedium, { color: theme.textPrimary }]}>{title}</Text>
          {onRemove && <TextButton variant="ghost" label={t('newTrip.flights.remove')} onPress={onRemove} />}
        </View>
      )}
      <AirportField
        label={t('newTrip.flights.from')}
        iata={segment.fromIata}
        error={errors.from}
        onSelect={(airport) => set({ fromIata: airport?.iata ?? '', departTz: airport?.timezone ?? '' })}
      />
      <AirportField
        label={t('newTrip.flights.to')}
        iata={segment.toIata}
        error={errors.to}
        onSelect={(airport) => set({ toIata: airport?.iata ?? '', arriveTz: airport?.timezone ?? '' })}
      />
      <View testID="segment-times" style={{ flexDirection: 'row', gap: cardGap }}>
        {(['departAt', 'arriveAt'] as const).map((field) => {
          const config = timeFields[field];
          return (
            <View key={field} style={{ flex: 1, minWidth: 0 }}>
              <DateTimeField
                label={config.label}
                value={config.value}
                suggested={config.suggested}
                error={config.error}
                open={ExternalPicker ? openField === field : undefined}
                onOpenChange={ExternalPicker ? toggleTimeField(field) : undefined}
                inlinePicker={!ExternalPicker}
                onChange={(local) => setTimeField(field, local)}
              />
            </View>
          );
        })}
      </View>
      {ExternalPicker && openField !== null && (
        <View
          testID="segment-time-picker"
          accessibilityLabel={timeFields[openField].label}
          style={{
            width: '100%',
            backgroundColor: theme.surfaceSecondary,
            borderRadius: tokens.radii.md,
            padding: tokens.spacing[3],
            gap: tokens.spacing[1],
          }}
        >
          <Text style={[tokens.typography.scale.label, { color: theme.textSecondary }]}>
            {timeFields[openField].label}
          </Text>
          <ExternalPicker
            key={openField}
            value={timeFields[openField].value}
            suggested={timeFields[openField].suggested}
            onChange={(local) => setTimeField(openField, local)}
          />
        </View>
      )}
      <TextField
        label={t('newTrip.flights.flightNumber')}
        optional
        value={segment.flightNumber ?? ''}
        error={errors.flightNumber}
        autoCapitalize="characters"
        autoCorrect={false}
        onChangeText={(flightNumber) => set({ flightNumber })}
      />
    </View>
  );
}
