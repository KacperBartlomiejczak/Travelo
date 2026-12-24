import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { AISuggestionCard } from '@/components/AISuggestionCard';
import { TimelineRow } from '@/components/TimelineRow';
import { findAirport } from '@/lib/airport-search';
import { toLocale } from '@/lib/app-locale';
import { initialOf } from '@/lib/initial-of';
import { placeMapsUrl } from '@/lib/maps-url';
import type { PlanPersonView } from '@/lib/plan-people-view';
import { mentionsPersonId } from '@/lib/plan-validate';
import { isoToLocal } from '@/lib/time';
import type { PlaceDetails, PlaceLocation, PlanPersonRef, StoredLayover } from '@/schemas';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { matchLines } from './matchLines';
import { PickedFor } from './PickedFor';
import { PlanResultItem } from './PlanResultItem';

type Props = {
  layover: StoredLayover;
  places: Record<string, PlaceDetails>;
  locations: Record<string, PlaceLocation>;
  unnamed: boolean;
  cityName: (iata: string) => string;
  resolvePeople: (forPeople: readonly PlanPersonRef[]) => PlanPersonView[];
  /** Stagger index of this block's first card, continuing the day's visual order. */
  startIndex: number;
  animateInitial: boolean;
  reduceMotion: boolean;
  onOpenUrl: (url: string) => void;
};

const { spacing, typography } = tokens;

/** Airport-local wall clock of an instant; falls back to UTC for an airport we do not know. */
export const layoverLocal = (iso: string, iata: string) => isoToLocal(iso, findAirport(iata)?.timezone ?? 'UTC');

// Sightseeing during a layover (plan-extras): header, window in the airport's local time, the same AI cards as trip days,
// and a constant visa/transit note. Cards enter with the same stagger as the day cards (PlanResultItem).
export function PlanLayoverBlock({ layover, places, locations, unnamed, cityName, resolvePeople, startIndex, animateInitial, reduceMotion, onOpenUrl }: Props) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const start = layoverLocal(layover.start, layover.airportIata);
  const end = layoverLocal(layover.end, layover.airportIata);
  const dateOf = (local: string) =>
    new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(`${local.slice(0, 10)}T00:00:00Z`));
  const timeOf = (local: string) =>
    new Intl.DateTimeFormat(i18n.language, { timeZone: 'UTC', hour: toLocale(i18n.language) === 'en' ? 'numeric' : '2-digit', minute: '2-digit' }).format(new Date(`${local}:00Z`));
  const window =
    start.slice(0, 10) === end.slice(0, 10)
      ? t('plan.layover.window', { date: dateOf(start), from: timeOf(start), to: timeOf(end) })
      : t('plan.layover.windowSpan', { startDate: dateOf(start), start: timeOf(start), endDate: dateOf(end), end: timeOf(end) });
  const secondary = { color: theme.textSecondary };

  return (
    <View testID="plan-layover" style={{ gap: spacing[1] }}>
      <Text accessibilityRole="header" style={[typography.scale.h4, { color: theme.textPrimary }]}>
        {t('plan.layover.title', { city: cityName(layover.airportIata) })}
      </Text>
      <Text style={[typography.scale.caption, secondary]}>{window}</Text>
      <Text style={[typography.scale.caption, secondary]}>{t('plan.layover.visaNote')}</Text>
      <View style={{ paddingTop: spacing[2] }}>
        {layover.items.map((item, i) => {
          const place = places[item.placeId];
          const website = place?.websiteUri;
          const maps = placeMapsUrl(item.placeId, place, locations[item.placeId]);
          const people = resolvePeople(item.forPeople).map((p) => ({ ...p, initial: initialOf(p.name) }));
          return (
            <PlanResultItem key={`${item.placeId}-${i}`} index={startIndex + i} animateInitial={animateInitial} reduceMotion={reduceMotion}>
              <TimelineRow variant="ai" isLast={i === layover.items.length - 1} railAbove={i > 0}>
                <AISuggestionCard
                  title={unnamed ? t('plan.result.placeNumber', { n: startIndex + i + 1 }) : (place?.name ?? t('plan.result.unavailable'))}
                  reason={item.reason && !mentionsPersonId(item.reason) ? item.reason : ''}
                  address={place?.address ?? undefined}
                  matches={matchLines(t, item.match)}
                  onOpenMaps={maps ? () => onOpenUrl(maps) : undefined}
                  onOpenWebsite={website ? () => onOpenUrl(website) : undefined}
                />
                <PickedFor people={people} />
              </TimelineRow>
            </PlanResultItem>
          );
        })}
      </View>
    </View>
  );
}
