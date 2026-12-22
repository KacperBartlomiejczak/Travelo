// Places a recalculated plan must contain (plan-offline plan, step 10a). Shared with the Deno Edge Function: import only
// schema files and lib files with explicit .ts extensions.
import type { PlanChangeRequest } from '../schemas/plan-adjust.ts';
import type { GoogleCity, PlaceLocation } from '../schemas/place.ts';
import type { PlanCity, StoredPlanDay, StoredPlanItem } from '../schemas/trip-plan.ts';
import { distanceKm } from './plan-cities.ts';
import { SEARCH_RADIUS_METERS } from './place-types.ts';

/**
 * Items of the current plan that stay in a recalculated one: added from Discover, or brought in by an accepted change.
 * A place a thinning merely kept is on both lists of its request and is not one of them.
 */
export function keptPlanItems(days: readonly StoredPlanDay[], requests: readonly PlanChangeRequest[]): StoredPlanItem[] {
  const accepted = new Set(
    requests.flatMap(({ status, replacement, replacedPlaceIds }) =>
      status === 'accepted' ? replacement.map((i) => i.placeId).filter((id) => !replacedPlaceIds.includes(id)) : [],
    ),
  );
  return days.flatMap((d) => d.items).filter((i) => i.addedBy !== undefined || accepted.has(i.placeId));
}

/** The nearest trip city whose search radius holds the place. */
export function nearestCityId(location: PlaceLocation, cities: readonly PlanCity[]): string | undefined {
  const [nearest] = cities
    .map((city) => ({ city, km: distanceKm(city, location) }))
    .filter(({ km }) => km * 1000 <= SEARCH_RADIUS_METERS)
    .sort((a, b) => a.km - b.km);
  return nearest?.city.cityId;
}

const holds = (town: GoogleCity, location: PlaceLocation) => distanceKm(town.location, location) * 1000 <= SEARCH_RADIUS_METERS;

/** Whether any of the towns has the place within its search radius. */
export const isHeldByTown = (location: PlaceLocation, towns: readonly GoogleCity[]): boolean =>
  towns.some((town) => holds(town, location));

/**
 * `picked` with the towns that required places need in front, so neither the pick nor the city limit leaves them out.
 * A picked town wins over a nearer one; places the airport cities hold need none.
 */
export function withRequiredTowns(
  locations: readonly PlaceLocation[],
  towns: readonly GoogleCity[],
  picked: readonly GoogleCity[],
  airportCities: readonly PlanCity[],
): GoogleCity[] {
  const needed = locations.flatMap((location) => {
    if (nearestCityId(location, airportCities)) return [];
    const holding = towns
      .filter((town) => holds(town, location))
      .sort((a, b) => distanceKm(a.location, location) - distanceKm(b.location, location));
    return holding.find((town) => picked.some((p) => p.id === town.id)) ?? holding[0] ?? [];
  });
  return [...new Map([...needed, ...picked].map((town) => [town.id, town])).values()];
}
