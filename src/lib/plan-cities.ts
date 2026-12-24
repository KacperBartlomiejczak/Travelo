// Shared with the Deno Edge Function: no '@/' aliases; the airport list is passed in.
import type { Airport } from '../schemas/airport.ts';
import type { GoogleCity } from '../schemas/place.ts';
import { MAX_PLAN_CITIES, type PlanCity, type PlanScope } from '../schemas/trip-plan.ts';
import { SEARCH_RADIUS_METERS } from './place-types.ts';

export type { PlanCity };

// Chosen cities stay at least 2 search radii apart so their Nearby Search circles do not overlap.
const MIN_CITY_GAP_KM = (2 * SEARCH_RADIUS_METERS) / 1000;

// Cities offered to the Gemini pick.
const MAX_PICK_LIST = 60;

export const maxPlanCities = (dayCount: number) => Math.min(MAX_PLAN_CITIES, Math.max(3, Math.ceil(dayCount / 4)));

type Point = { latitude: number; longitude: number };

const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

// Great-circle (haversine) distance in km.
export function distanceKm(a: Point, b: Point): number {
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
  towns?: readonly GoogleCity[]; // picked by people: always kept, for any scope and above the cap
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
  const toPlace = (c: GoogleCity): PlanCity => ({
    kind: 'place',
    cityId: c.id,
    name: c.displayName.text,
    distanceKm: Math.round(distanceKm(origin, c.location)),
    ...c.location,
  });
  const towns = input.towns ?? [];
  const places: PlanCity[] = [];

  if (input.dayCount > 1) {
    for (const iata of [input.arrival, input.departure, ...input.extraCities]) {
      add(airports.find((a) => a.iata === iata));
    }
    if (input.scope.kind === 'nearby') {
      const { radiusKm } = input.scope;
      const chosen: Point[] = [...result, ...towns.map((t) => t.location)];
      for (const c of input.nearbyCities) {
        if (chosen.length >= cap) break;
        const d = distanceKm(origin, c.location);
        if (d > radiusKm || chosen.some((p) => distanceKm(p, c.location) < MIN_CITY_GAP_KM)) continue;
        chosen.push(c.location);
        places.push(toPlace(c));
      }
    }
  }
  return [...result.map(toCity), ...towns.map(toPlace), ...places];
}

export interface CityPickEntry {
  id: string; // short id (C1..Cn) sent to Gemini instead of the Google id
  city: GoogleCity;
  distanceKm: number;
}

// Google cities Gemini chooses from: within the radius and >= 40 km from every airport city of the plan. No gap among
// them (planCandidateCities applies it after the pick). Keeps Google order, capped at MAX_PICK_LIST.
export function cityPickList(input: {
  origin: Point;
  radiusKm: number;
  airportCities: readonly Point[];
  nearbyCities: readonly GoogleCity[];
}): CityPickEntry[] {
  const entries: CityPickEntry[] = [];
  for (const city of input.nearbyCities) {
    const d = distanceKm(input.origin, city.location);
    if (d > input.radiusKm || input.airportCities.some((p) => distanceKm(p, city.location) < MIN_CITY_GAP_KM)) continue;
    entries.push({ id: `C${entries.length + 1}`, city, distanceKm: Math.round(d) });
    if (entries.length === MAX_PICK_LIST) break;
  }
  return entries;
}

// Gemini's ids to cities, in its order; unknown and repeated ids are dropped.
export function pickNearbyCities(entries: readonly CityPickEntry[], cityIds: readonly string[]): GoogleCity[] {
  const byId = new Map(entries.map((e) => [e.id, e.city]));
  return [...new Set(cityIds)].flatMap((id) => byId.get(id) ?? []);
}

const MIN_TOWN_RADIUS_METERS = 2000;

// A town near another plan city would lose its sights to it (both circles overlap), so its circle stops halfway.
export function townSearchRadiusMeters(town: Point, others: readonly Point[]): number {
  const nearest = Math.min(Infinity, ...others.map((o) => distanceKm(town, o) * 1000));
  return Math.max(MIN_TOWN_RADIUS_METERS, Math.min(SEARCH_RADIUS_METERS, nearest / 2));
}

/** The nearest picked town whose search circle holds the point, whichever search found the place. */
export function owningTownId(
  location: Point,
  towns: readonly (Point & { cityId: string; radiusMeters: number })[],
): string | undefined {
  let best: { cityId: string; meters: number } | undefined;
  for (const t of towns) {
    const meters = distanceKm(t, location) * 1000;
    if (meters <= t.radiusMeters && (!best || meters < best.meters)) best = { cityId: t.cityId, meters };
  }
  return best?.cityId;
}
