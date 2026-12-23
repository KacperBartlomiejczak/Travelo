import { CircleAlert, Copy, TriangleAlert, type LucideIcon } from 'lucide-react-native';
import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PrimaryButton } from '@/components/PrimaryButton';
import { TextButton } from '@/components/TextButton';
import { formatShortDay } from '@/features/home/trip-overview';
import { useAddFlights } from '@/hooks/useAddFlights';
import { useIsOffline } from '@/providers/BudgetSync';
import type { FlightSegment, TicketSegment } from '@/schemas';
import { semantic, tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { buildAddFlightsInput, classifyTicketSegments, type ClassifiedSegment } from './segments';

const { spacing, typography } = tokens;

type Props = {
  visible: boolean;
  trip: { id: string; startDate: string; endDate: string };
  /** The flights already in the trip, to spot duplicates (D5). */
  existing: FlightSegment[];
  segments: TicketSegment[];
  onClose: () => void;
  onDismissed?: () => void;
  /** The legs were saved; the caller confirms it (snackbar). The sheet closes itself right after. */
  onAdded: (count: number) => void;
};

// What the ticket would add to an existing trip, before anything is saved (ticket-import-gaps D1, D4-D6). Duplicates and legs
// without times are listed but skipped; legs outside the trip dates are saved with a warning.
export function TicketPreviewSheet({ visible, trip, existing, segments, onClose, onDismissed, onAdded }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const offline = useIsOffline();
  const add = useAddFlights();
  const classified = useMemo(
    () => classifyTicketSegments(segments, existing, { startDate: trip.startDate, endDate: trip.endDate }),
    [segments, existing, trip.startDate, trip.endDate],
  );
  const input = buildAddFlightsInput(trip.id, classified);

  function save() {
    if (!input) return;
    add.mutate(input, {
      onSuccess: () => {
        onAdded(input.segments.length);
        onClose();
      },
    });
  }

  const sections = (['outbound', 'return'] as const)
    .map((direction) => ({ direction, legs: classified.map((leg, index) => ({ leg, index })).filter(({ leg }) => leg.segment.direction === direction) }))
    .filter((section) => section.legs.length > 0);

  return (
    <BottomSheet visible={visible} title={t('home.flightImport.title')} onClose={onClose} onDismissed={onDismissed} dismissible={!add.isPending}>
      <ScrollView showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }} contentContainerStyle={{ gap: spacing[3] }}>
        {sections.map(({ direction, legs }, sectionIndex) => (
          <Fragment key={direction}>
            {sectionIndex > 0 && <View style={{ height: tokens.components.card.borderWidth, backgroundColor: theme.divider }} />}
            <Text accessibilityRole="header" style={[typography.scale.label, { color: theme.textSecondary }]}>
              {t(direction === 'outbound' ? 'newTrip.flights.outbound' : 'newTrip.flights.return')}
            </Text>
            {legs.map(({ leg, index }) => (
              <Leg key={index} index={index} item={leg} />
            ))}
          </Fragment>
        ))}
      </ScrollView>
      {offline && <OfflineBanner text={t('home.flightImport.offline')} />}
      {/* With nothing left to add, the refreshed trip already holds the legs: the failed save did go through. */}
      {add.isError && input && (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[1] }}>
          <CircleAlert
            testID="ticket-preview-error-icon"
            size={tokens.iconography.size.xs}
            strokeWidth={tokens.iconography.strokeWidth}
            color={semantic.error[theme.mode]}
            aria-hidden
          />
          <Text accessibilityLiveRegion="polite" style={[typography.scale.caption, { color: semantic.error[theme.mode], flexShrink: 1 }]}>
            {t('home.flightImport.error')}
          </Text>
        </View>
      )}
      {input ? (
        <PrimaryButton
          label={add.isError ? t('home.flightImport.retry') : t('home.flightImport.add', { count: input.segments.length })}
          onPress={save}
          loading={add.isPending}
          disabled={offline}
        />
      ) : (
        <>
          <Text style={[typography.scale.caption, { color: theme.textSecondary }]}>{t('home.flightImport.noneNew')}</Text>
          <TextButton variant="secondary" label={t('common.close')} onPress={onClose} />
        </>
      )}
    </BottomSheet>
  );
}

const BADGE = {
  unknownAirport: { key: 'home.flightImport.unknownAirport', icon: CircleAlert, tone: 'warning' },
  duplicate: { key: 'home.flightImport.duplicate', icon: Copy, tone: 'info' },
  incomplete: { key: 'home.flightImport.incomplete', icon: CircleAlert, tone: 'warning' },
  outside: { key: 'home.flightImport.outside', icon: TriangleAlert, tone: 'warning' },
} as const;

function Leg({ index, item }: { index: number; item: ClassifiedSegment }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { segment, status, outsideTripDates } = item;
  const badge =
    status === 'duplicate'
      ? BADGE.duplicate
      : status === 'incomplete'
        ? item.reason === 'unknownAirport'
          ? BADGE.unknownAirport
          : BADGE.incomplete
        : outsideTripDates
          ? BADGE.outside
          : null;
  // A leg that will not be saved reads as secondary text, never faded (contrast stays); the badge says why.
  const skipped = status !== 'ready';
  const main = skipped ? theme.textSecondary : theme.textPrimary;
  const depart = segment.departAt?.slice(11, 16) ?? '—';
  const arrive = segment.arriveAt?.slice(11, 16) ?? '—';
  const day = segment.departAt ?? segment.flightDate;
  const dayLabel = day ? formatShortDay(day, i18n.language) : null;
  const a11y = [
    segment.flightNumber,
    dayLabel,
    t('home.flightLegLabel', { from: segment.fromIata, depart, to: segment.toIata, arrive }),
    badge ? t(badge.key) : null,
  ]
    .filter(Boolean)
    .join(', ');
  const secondary = [typography.scale.caption, { color: theme.textSecondary, fontVariant: ['tabular-nums' as const] }];

  return (
    <View testID={`ticket-leg-${index}`} accessible accessibilityLabel={a11y} style={{ gap: spacing[1] }}>
      <View style={{ flexDirection: 'row', gap: spacing[2] }}>
        {segment.flightNumber && <Text style={[typography.scale.label, { color: theme.textSecondary }]}>{segment.flightNumber}</Text>}
        {dayLabel && <Text style={secondary}>{dayLabel}</Text>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing[3] }}>
        <View style={{ alignItems: 'flex-start' }}>
          <Text style={[typography.scale.h3, { color: main }]}>{segment.fromIata}</Text>
          <Text style={[typography.scale.scheduleTime, { color: main }]}>{depart}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[typography.scale.h3, { color: main }]}>{segment.toIata}</Text>
          <Text style={[typography.scale.scheduleTime, { color: main }]}>{arrive}</Text>
        </View>
      </View>
      {badge && <Badge text={t(badge.key)} icon={badge.icon} tone={badge.tone} />}
    </View>
  );
}

// Icon and text, never colour alone (DESIGN a11y).
function Badge({ text, icon: Icon, tone }: { text: string; icon: LucideIcon; tone: 'info' | 'warning' }) {
  const theme = useTheme();
  const colors = semantic[tone];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        alignSelf: 'flex-start',
        maxWidth: '100%',
        gap: spacing[1],
        paddingHorizontal: spacing[2],
        paddingVertical: spacing[1],
        borderRadius: tokens.radii.sm,
        backgroundColor: colors[`${theme.mode}Container`],
      }}
    >
      <Icon aria-hidden size={tokens.iconography.size.xs} strokeWidth={tokens.iconography.strokeWidth} color={colors[theme.mode]} />
      <Text style={[typography.scale.caption, { color: colors[theme.mode], flexShrink: 1 }]}>{text}</Text>
    </View>
  );
}
