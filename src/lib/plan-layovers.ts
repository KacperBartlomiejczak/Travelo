// Shared with the Deno Edge Function: no '@/' aliases; the airport list is passed in.
import type { Airport } from '../schemas/airport.ts';
import { LAYOVER_MIN_HOURS, LayoverIdSchema, MAX_PLAN_LAYOVERS, type LayoverId, type PlanTrip } from '../schemas/trip-plan.ts';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
// 3 h of the layover go to transit, immigration and security (D1).
const AFTER_LANDING_MS = HOUR_MS;
const BEFORE_DEPARTURE_MS = 2 * HOUR_MS;

export interface PlanLayover {
  layoverId: LayoverId;
  direction: 'outbound' | 'return';
  airport: Airport;
  /** Sightseeing window, ISO instants. */
  start: string;
  end: string;
}

/** Minutes on the ground between two saved segments, from their stored instants; null when they overlap. */
export function savedLayoverMinutes(previous: { arriveAt: string }, next: { departAt: string }): number | null {
  const minutes = Math.round((Date.parse(next.departAt) - Date.parse(previous.arriveAt)) / MINUTE_MS);
  return minutes > 0 ? minutes : null;
}

/** Layovers long enough for sightseeing: the first MAX_PLAN_LAYOVERS in chronological order. */
export function planLayovers(segments: PlanTrip['segments'], airports: readonly Airport[]): PlanLayover[] {
  const found = (['outbound', 'return'] as const).flatMap((direction) => {
    const legs = segments.filter((s) => s.direction === direction).sort((a, b) => a.order - b.order);
    return legs.slice(1).flatMap((next, i) => {
      const previous = legs[i]!;
      const minutes = savedLayoverMinutes(previous, next);
      const airport = airports.find((a) => a.iata === previous.toIata);
      if (minutes === null || minutes < LAYOVER_MIN_HOURS * 60 || next.fromIata !== previous.toIata || !airport) return [];
      return [
        {
          direction,
          airport,
          start: new Date(Date.parse(previous.arriveAt) + AFTER_LANDING_MS).toISOString(),
          end: new Date(Date.parse(next.departAt) - BEFORE_DEPARTURE_MS).toISOString(),
        },
      ];
    });
  });
  return found
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .slice(0, MAX_PLAN_LAYOVERS)
    .map((layover, i) => ({ layoverId: LayoverIdSchema.options[i]!, ...layover }));
}
