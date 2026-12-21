import type { TFunction } from 'i18next';

import { isoToLocal } from '@/lib/time';
import { INTEREST_GROUPS, InterestGroupSchema, type FlightSegment, type InterestGroup, type InterestTag } from '@/schemas';

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export type DirectionRoute = {
  from: string;
  to: string;
  /** Airport-local wall clocks (`2027-07-14T15:25`). */
  departLocal: string;
  arriveLocal: string;
  minutes: number;
  via: string[];
  flightNumbers: string[];
  stops: number;
  /** Calendar days between the local departure and the local arrival ("+1"). */
  dayOffset: number;
};

/** One direction's segments merged into one route (1A, O9): first origin → last destination. Null without segments. */
export function directionRoute(segments: FlightSegment[]): DirectionRoute | null {
  if (segments.length === 0) return null;
  const sorted = [...segments].sort((a, b) => Date.parse(a.departAt) - Date.parse(b.departAt) || a.order - b.order);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const departLocal = isoToLocal(first.departAt, first.departTz);
  const arriveLocal = isoToLocal(last.arriveAt, last.arriveTz);
  return {
    from: first.fromIata,
    to: last.toIata,
    departLocal,
    arriveLocal,
    minutes: Math.round((Date.parse(last.arriveAt) - Date.parse(first.departAt)) / MINUTE_MS),
    via: sorted.slice(1).map((segment) => segment.fromIata),
    flightNumbers: sorted.flatMap((segment) => (segment.flightNumber ? [segment.flightNumber] : [])),
    stops: sorted.length - 1,
    dayOffset: Math.round((Date.parse(arriveLocal.slice(0, 10)) - Date.parse(departLocal.slice(0, 10))) / DAY_MS),
  };
}

/** Interest groups a person has at least one tag in, in display group order. */
export function memberInterestGroups(tags: readonly InterestTag[]): InterestGroup[] {
  return InterestGroupSchema.options.filter((group) => tags.some((tag) => INTEREST_GROUPS[group].includes(tag)));
}

/** How many people have at least one interest in each group; most shared first, ties in group order, empty groups out. */
export function interestGroupCounts(people: readonly (readonly InterestTag[])[]): { group: InterestGroup; count: number }[] {
  return InterestGroupSchema.options
    .map((group) => ({ group, count: people.filter((tags) => tags.some((tag) => INTEREST_GROUPS[group].includes(tag))).length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count);
}

/** "śr., 14 lip" / "Wed, Jul 14" — weekday and date of an airport-local wall clock, never shifted. */
export function formatShortDay(local: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(
    new Date(`${local.slice(0, 10)}T00:00:00Z`),
  );
}

/** Total route duration with zero-padded minutes ("17h 00m" / "14 godz. 00 min", O9). */
export function formatFlightDuration(totalMinutes: number, t: TFunction): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return t('duration.minutes', { minutes });
  return t('duration.hoursMinutes', { hours, minutes: String(minutes).padStart(2, '0') });
}
