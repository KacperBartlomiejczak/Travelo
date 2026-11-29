import { useTranslation } from 'react-i18next';
import { Text, View, type LayoutChangeEvent } from 'react-native';

import { AirportField } from '@/components/AirportField';
import { Card } from '@/components/Card';
import { DateTimeField } from '@/components/DateTimeField';
import { TextButton } from '@/components/TextButton';
import { TextField } from '@/components/TextField';
import { tokens } from '@/theme/sunline/tokens';
import { useTheme } from '@/theme/sunline/useTheme';

import type { SegmentDraft } from './draft';

type Field = 'from' | 'to' | 'departAt' | 'arriveAt' | 'flightNumber';

type Props = {
  title: string;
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

// One flight segment as a card (D24, D27).
export function SegmentCard({ title, segment, onChange, errors, suggestedDeparture, onRemove, onLayout, testID }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const set = (patch: Partial<SegmentDraft>) => onChange({ ...segment, ...patch });
  // A ticket that gave a date but no times opens the pickers on that day (same noon default as DateTimeField).
  const ticketDay = segment.suggestedDate ? `${segment.suggestedDate}T12:00` : undefined;

  return (
    <Card testID={testID} onLayout={onLayout}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: tokens.layout.touchTarget }}>
        <Text style={[tokens.typography.styles.labelLG, { color: theme.text.primary }]}>{title}</Text>
        {onRemove && <TextButton variant="ghost" label={t('newTrip.flights.remove')} onPress={onRemove} />}
      </View>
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
      <DateTimeField
        label={t('newTrip.flights.departAt')}
        value={segment.departAt}
        suggested={ticketDay ?? suggestedDeparture}
        error={errors.departAt}
        onChange={(departAt) => set({ departAt })}
      />
      <DateTimeField
        label={t('newTrip.flights.arriveAt')}
        value={segment.arriveAt}
        suggested={segment.departAt || ticketDay}
        error={errors.arriveAt}
        onChange={(arriveAt) => set({ arriveAt })}
      />
      <TextField
        label={t('newTrip.flights.flightNumber')}
        optional
        value={segment.flightNumber ?? ''}
        error={errors.flightNumber}
        autoCapitalize="characters"
        autoCorrect={false}
        onChangeText={(flightNumber) => set({ flightNumber })}
      />
    </Card>
  );
}
