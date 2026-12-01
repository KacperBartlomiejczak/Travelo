import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { LayoverLabel } from '@/components/LayoverLabel';
import { savedLayoverMinutes } from '@/lib/layovers';
import { isoToLocal } from '@/lib/time';
import type { FlightSegment } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { directionRoute, formatFlightDuration, formatShortDay } from './trip-overview';

const { spacing, typography } = tokens;

type Props = { label: string; segments: FlightSegment[]; onClose: () => void };

// Every leg of one flight direction with the layovers between them. Mounting opens the sheet, like TripDetailsSheet.
export function FlightLegsSheet({ label, segments, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const sorted = [...segments].sort((a, b) => a.order - b.order);
  const route = directionRoute(sorted);
  const title = route ? `${label} · ${formatShortDay(route.departLocal, i18n.language)}` : label;

  return (
    <BottomSheet visible title={title} onClose={onClose}>
      <ScrollView contentContainerStyle={{ gap: spacing[3] }}>
        {sorted.map((segment, i) => {
          const minutes = i > 0 ? savedLayoverMinutes(sorted[i - 1], segment) : null;
          return (
            <Fragment key={segment.id}>
              {minutes !== null && <LayoverLabel minutes={minutes} airportIata={sorted[i - 1].toIata} />}
              <Leg segment={segment} t={t} />
            </Fragment>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

function Leg({ segment, t }: { segment: FlightSegment; t: ReturnType<typeof useTranslation>['t'] }) {
  const theme = useTheme();
  // A one-segment route is exactly this leg: airport-local times, day offset and duration.
  const leg = directionRoute([segment]);
  if (!leg) return null;
  const depart = leg.departLocal.slice(11, 16);
  const arrive = isoToLocal(segment.arriveAt, segment.arriveTz).slice(11, 16);
  const offset = leg.dayOffset === 0 ? '' : leg.dayOffset > 0 ? `+${leg.dayOffset}` : `${leg.dayOffset}`;
  const duration = formatFlightDuration(leg.minutes, t);
  const secondary = [typography.scale.caption, { color: theme.textSecondary, fontVariant: ['tabular-nums' as const] }];
  const a11y = [
    segment.flightNumber,
    t('home.flightLegLabel', { from: leg.from, depart, to: leg.to, arrive: offset ? `${arrive} ${offset}` : arrive }),
    duration,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View testID={`flight-leg-${segment.order}`} accessible accessibilityLabel={a11y} style={{ gap: spacing[1] }}>
      {segment.flightNumber && <Text style={[typography.scale.label, { color: theme.textSecondary }]}>{segment.flightNumber}</Text>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
        <View style={{ alignItems: 'flex-start' }}>
          <Text style={[typography.scale.h3, { color: theme.textPrimary }]}>{leg.from}</Text>
          <Text style={[typography.scale.scheduleTime, { color: theme.textPrimary }]}>{depart}</Text>
        </View>
        <Text style={[secondary, { flex: 1, textAlign: 'center' }]}>{duration}</Text>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[typography.scale.h3, { color: theme.textPrimary }]}>{leg.to}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing[1] }}>
            <Text style={[typography.scale.scheduleTime, { color: theme.textPrimary }]}>{arrive}</Text>
            {offset !== '' && <Text style={secondary}>{offset}</Text>}
          </View>
        </View>
      </View>
    </View>
  );
}
