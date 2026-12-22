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

// The trip cities whose search radius holds the place, nearest first.
const holdingCityIds = (location: PlaceLocation, cities: readonly PlanCity[]): string[] =>
  cities
    .map((city) => ({ city, km: distanceKm(city, location) }))
    .filter(({ km }) => km * 1000 <= SEARCH_RADIUS_METERS)
    .sort((a, b) => a.km - b.km)
    .map(({ city }) => city.cityId);

const meanMeters = (to: PlaceLocation, locations: readonly PlaceLocation[]) =>
  Math.round((locations.reduce((sum, location) => sum + distanceKm(to, location), 0) * 1000) / locations.length);

// Candidate indices, ascending, and what they cost.
interface Cover {
  used: number[];
  penalty: number;
  meters: number;
}

// Fewer candidates, then the lower cost, then the earlier listed. The order is total, so the result is unique.
const compareCovers = (a: Cover, b: Cover) => {
  const byCost = a.used.length - b.used.length || a.penalty - b.penalty || a.meters - b.meters;
  const at = a.used.findIndex((c, i) => c !== b.used[i]);
  return byCost || (at < 0 ? 0 : a.used[at]! - b.used[at]!);
};

/**
 * The best set of candidates with one of every place's options (places without options are ignored). Exact, so the order
 * of the places does not matter: dynamic programming over the covered places, at most MAX_TOTAL_REQUIRED_PLACES of them.
 */
function fewestCover(options: readonly number[][], cost: (candidate: number) => Omit<Cover, 'used'>): Set<number> {
  const open = options.filter((o) => o.length > 0);
  const covers = new Map<number, number>(); // candidate -> mask of the places it holds
  open.forEach((o, place) => o.forEach((c) => covers.set(c, (covers.get(c) ?? 0) | (1 << place))));
  const full = (1 << open.length) - 1;
  const best = new Map<number, Cover>([[0, { used: [], penalty: 0, meters: 0 }]]);
  // A step only adds bits, so ascending masks visit every state after all its predecessors.
  for (let mask = 0; mask < full; mask++) {
    const cover = best.get(mask);
    if (!cover) continue;
    // Some candidate has to hold the first uncovered place: branching on it misses no set.
    for (const c of open[open.findIndex((_, place) => !(mask & (1 << place)))]!) {
      const { penalty, meters } = cost(c);
      const next = {
        used: [...cover.used, c].sort((a, b) => a - b),
        penalty: cover.penalty + penalty,
        meters: cover.meters + meters,
      };
      const merged = mask | covers.get(c)!;
      const current = best.get(merged);
      if (!current || compareCovers(next, current) < 0) best.set(merged, next);
    }
  }
  return new Set(best.get(full)!.used);
}

/**
 * A city per place (undefined when none holds it), using as few cities as possible: every city a plan takes needs days
 * of its own. A place held by several of them goes to the nearest.
 */
export function assignRequiredCities(locations: readonly PlaceLocation[], cities: readonly PlanCity[]): (string | undefined)[] {
  const options = locations.map((location) => holdingCityIds(location, cities).map((id) => cities.findIndex((c) => c.cityId === id)));
  const used = fewestCover(options, (c) => ({
    penalty: 0,
    meters: meanMeters(cities[c]!, locations.filter((_, i) => options[i]!.includes(c))),
  }));
  return options.map((o) => {
    const c = o.find((index) => used.has(index));
    return c === undefined ? undefined : cities[c]!.cityId;
  });
}

const holds = (town: GoogleCity, location: PlaceLocation) => distanceKm(town.location, location) * 1000 <= SEARCH_RADIUS_METERS;

/** Whether any of the towns has the place within its search radius. */
export const isHeldByTown = (location: PlaceLocation, towns: readonly GoogleCity[]): boolean =>
  towns.some((town) => holds(town, location));

/**
 * `picked` with the towns that required places need in front, so neither the pick nor the city limit leaves them out.
 * As few towns as possible, picked ones first among equals; places the airport cities hold need none.
 */
export function withRequiredTowns(
  locations: readonly PlaceLocation[],
  towns: readonly GoogleCity[],
  picked: readonly GoogleCity[],
  airportCities: readonly PlanCity[],
): GoogleCity[] {
  const options = locations.map((location) =>
    holdingCityIds(location, airportCities).length > 0 ? [] : towns.flatMap((town, i) => (holds(town, location) ? [i] : [])),
  );
  const used = fewestCover(options, (t) => ({
    penalty: picked.some((p) => p.id === towns[t]!.id) ? 0 : 1,
    meters: meanMeters(towns[t]!.location, locations.filter((_, i) => options[i]!.includes(t))),
  }));
  const needed = towns.filter((_, i) => used.has(i));
  return [...new Map([...needed, ...picked].map((town) => [town.id, town])).values()];
}
