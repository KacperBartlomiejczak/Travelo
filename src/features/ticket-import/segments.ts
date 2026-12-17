import { findAirport } from '@/lib/airport-search';
import { isoToLocal } from '@/lib/time';
import { SegmentInputSchema, type AddFlightsInput, type FlightSegment, type TicketSegment } from '@/schemas';

export type TimezoneOf = (iata: string) => string | undefined;

/** The IANA zone of an airport from the bundled airport list. */
export const airportTimezone: TimezoneOf = (iata) => findAirport(iata)?.timezone;

type TicketLeg = Pick<TicketSegment, 'fromIata' | 'toIata' | 'flightNumber'> & Partial<Pick<TicketSegment, 'departAt' | 'arriveAt'>>;

/** What a ticket leg fills in a flight form: airports, their zones, the local times (empty when unknown) and the flight number. */
export function ticketLegFields(leg: TicketLeg, timezoneOf: TimezoneOf) {
  return {
    fromIata: leg.fromIata,
    toIata: leg.toIata,
    departTz: timezoneOf(leg.fromIata) ?? '',
    arriveTz: timezoneOf(leg.toIata) ?? '',
    departAt: leg.departAt ?? '',
    arriveAt: leg.arriveAt ?? '',
    flightNumber: leg.flightNumber ?? undefined,
  };
}

/** `ready` is saved; `duplicate` is already in the trip (D5); `incomplete` lacks times or a time zone (D6) — the last two are skipped. */
export type TicketSegmentStatus = 'ready' | 'duplicate' | 'incomplete';

export type ClassifiedSegment = {
  segment: TicketSegment;
  status: TicketSegmentStatus;
  /** Departs before the trip starts or arrives after it ends (D4): still saved, the preview only warns. */
  outsideTripDates: boolean;
  /** Why a leg is `incomplete`: no time zone for one of the airports, or missing / impossible times. */
  reason?: 'unknownAirport' | 'missingTimes';
  /** The leg as the repository takes it; set only for `ready`. */
  input?: AddFlightsInput['segments'][number];
};

type TripDates = { startDate: string; endDate: string };

const dayOf = (local: string) => local.slice(0, 10);

function isDuplicate(segment: TicketSegment & { departAt: string }, existing: readonly FlightSegment[]): boolean {
  return existing.some((leg) => {
    const localDeparture = isoToLocal(leg.departAt, leg.departTz);
    if (segment.flightNumber && leg.flightNumber) {
      return segment.flightNumber.toUpperCase() === leg.flightNumber.toUpperCase() && dayOf(segment.departAt) === dayOf(localDeparture);
    }
    return segment.fromIata === leg.fromIata && segment.toIata === leg.toIata && segment.departAt === localDeparture;
  });
}

/**
 * Sorts the legs of a ticket for the preview of an existing trip (ticket-import-gaps D4–D6). Local times are read in the
 * airports' zones, as printed on the ticket.
 */
export function classifyTicketSegments(
  segments: readonly TicketSegment[],
  existing: readonly FlightSegment[],
  trip: TripDates,
  timezoneOf: TimezoneOf = airportTimezone,
): ClassifiedSegment[] {
  return segments.map((segment) => {
    const { departAt, arriveAt } = segment;
    const outsideTripDates = departAt !== null && arriveAt !== null && (dayOf(departAt) < trip.startDate || dayOf(arriveAt) > trip.endDate);
    const fields = ticketLegFields(segment, timezoneOf);
    if (!fields.departTz || !fields.arriveTz) return { segment, status: 'incomplete', reason: 'unknownAirport', outsideTripDates: false };
    if (departAt === null || arriveAt === null || !SegmentInputSchema.safeParse(fields).success) {
      return { segment, status: 'incomplete', reason: 'missingTimes', outsideTripDates: false };
    }
    if (isDuplicate({ ...segment, departAt }, existing)) return { segment, status: 'duplicate', outsideTripDates };
    return { segment, status: 'ready', outsideTripDates, input: { direction: segment.direction, ...fields } };
  });
}

/** The legs to save: only the `ready` ones; `null` when there is nothing to save. */
export function buildAddFlightsInput(tripId: string, classified: readonly ClassifiedSegment[]): AddFlightsInput | null {
  const segments = classified.flatMap(({ input }) => (input ? [input] : []));
  return segments.length > 0 ? { tripId, segments } : null;
}
