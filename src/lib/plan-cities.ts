// Shared with the Deno Edge Function: no '@/' aliases; the airport list is passed in.
import type { Airport } from '../schemas/airport.ts';
import type { GoogleCity } from '../schemas/place.ts';
import { MAX_PLAN_CITIES, type PlanCity, type PlanScope } from '../schemas/trip-plan.ts';
import { SEARCH_RADIUS_METERS } from './place-types.ts';

export type { PlanCity };

// Chosen cities stay at least 2 search radii apart so their Nearby Search circles do not overlap.
const MIN_CITY_GAP_KM = (2 * SEARCH_RADIUS_METERS) / 1000;

export const maxPlanCities = (dayCount: number) => Math.min(MAX_PLAN_CITIES, Math.max(3, Math.ceil(dayCount / 4)));

type Point = { latitude: number; longitude: number };

const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

// Great-circle (haversine) distance in km.
function distanceKm(a: Point, b: Point): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

// Returns [] for an unknown destination IATA: callers must treat that as an error.
export function planCandidateCities(input: {
  destination: string;
  scope: PlanScope;
  extraCities: readonly string[];
  arrival?: string;
  departure?: string;
  dayCount: number;
  airports: readonly Airport[];
  nearbyCities: readonly GoogleCity[]; // Google relevance order
}): PlanCity[] {
  const { airports } = input;
  const origin = airports.find((a) => a.iata === input.destination);
  if (!origin) return [];

  const toCity = (a: Airport): PlanCity => ({
    kind: 'airport',
    cityId: a.iata,
    name: a.city,
    distanceKm: Math.round(distanceKm(origin, a)),
    latitude: a.latitude,
    longitude: a.longitude,
  });
  const cityKey = (a: Airport) => `${a.city}|${a.countryCode}`;
  const cap = maxPlanCities(input.dayCount);

  const result: Airport[] = [origin];
  const add = (a: Airport | undefined) => {
    if (a && result.length < cap && !result.some((r) => cityKey(r) === cityKey(a))) result.push(a);
  };
  const places: PlanCity[] = [];

  if (input.dayCount > 1) {
    for (const iata of [input.arrival, input.departure, ...input.extraCities]) {
      add(airports.find((a) => a.iata === iata));
    }
    if (input.scope.kind === 'nearby') {
      const { radiusKm } = input.scope;
      const chosen: Point[] = [...result];
      for (const c of input.nearbyCities) {
        if (chosen.length >= cap) break;
        const d = distanceKm(origin, c.location);
        if (d > radiusKm || chosen.some((p) => distanceKm(p, c.location) < MIN_CITY_GAP_KM)) continue;
        chosen.push(c.location);
        places.push({ kind: 'place', cityId: c.id, name: c.displayName.text, distanceKm: Math.round(d), ...c.location });
      }
    }
  }
  return [...result.map(toCity), ...places];
}
