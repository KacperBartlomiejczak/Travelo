import { TicketPlus } from 'lucide-react-native';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { LayoverLabel } from '@/components/LayoverLabel';
import { OfflineBanner } from '@/components/OfflineBanner';
import { TextButton } from '@/components/TextButton';
import { savedLayoverMinutes } from '@/lib/layovers';
import { isoToLocal } from '@/lib/time';
import type { FlightSegment } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { directionRoute, formatFlightDuration, formatShortDay } from './trip-overview';

const { components, spacing, typography } = tokens;

type Props = {
  visible: boolean;
  segments: FlightSegment[];
  onClose: () => void;
  onDismissed?: () => void;
  /** Opens the ticket import (ticket-import-gaps #99). Only the organizer passes it; a linked friend gets no action. */
  onImport?: () => void;
  /** Adding flights needs the server, so the action is disabled with an explanation while offline. */
  offline?: boolean;
};

// Every leg of the trip's flights, one section per direction, with the layovers between legs; the organizer can add more from a ticket.
export function FlightLegsSheet({ visible, segments, onClose, onDismissed, onImport, offline = false }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const sections = (['outbound', 'return'] as const)
    .map((direction) => ({
      direction,
      legs: segments.filter((segment) => segment.direction === direction).sort((a, b) => a.order - b.order),
    }))
    .filter((section) => section.legs.length > 0);

  return (
    <BottomSheet visible={visible} title={t('home.flights')} onClose={onClose} onDismissed={onDismissed}>
      <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }} contentContainerStyle={{ gap: spacing[3] }}>
        {sections.map(({ direction, legs }, index) => (
          <Fragment key={direction}>
            {index > 0 && <View style={{ height: components.card.borderWidth, backgroundColor: theme.divider }} />}
            <Section direction={direction} legs={legs} />
          </Fragment>
        ))}
        {sections.length === 0 && (
          <View style={{ alignItems: 'center', gap: spacing[1], paddingVertical: spacing[2] }}>
            <Text style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'center' }]}>{t('home.flightImport.empty')}</Text>
            {onImport && (
              <Text style={[typography.scale.body, { color: theme.textSecondary, textAlign: 'center' }]}>{t('home.flightImport.emptyHint')}</Text>
            )}
          </View>
        )}
      </ScrollView>
      {onImport && (
        <View style={{ gap: spacing[3] }}>
          {offline && <OfflineBanner text={t('home.flightImport.offline')} />}
          <TextButton
            variant="secondary"
            icon={TicketPlus}
            label={t('home.flightImport.action')}
            accessibilityLabel={t('home.flightImport.actionLabel')}
            disabled={offline}
            onPress={onImport}
          />
        </View>
      )}
    </BottomSheet>
  );
}

function Section({ direction, legs }: { direction: 'outbound' | 'return'; legs: FlightSegment[] }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const route = directionRoute(legs);
  const label = t(direction === 'outbound' ? 'newTrip.flights.outbound' : 'newTrip.flights.return');
  return (
    <>
      <Text accessibilityRole="header" style={[typography.scale.label, { color: theme.textSecondary }]}>
        {route ? `${label} · ${formatShortDay(route.departLocal, i18n.language)}` : label}
      </Text>
      {legs.map((segment, i) => {
        const minutes = i > 0 ? savedLayoverMinutes(legs[i - 1], segment) : null;
        return (
          <Fragment key={segment.id}>
            {minutes !== null && <LayoverLabel minutes={minutes} airportIata={legs[i - 1].toIata} />}
            <Leg segment={segment} t={t} />
          </Fragment>
        );
      })}
    </>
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
    <View testID={`flight-leg-${segment.direction}-${segment.order}`} accessible accessibilityLabel={a11y} style={{ gap: spacing[1] }}>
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
