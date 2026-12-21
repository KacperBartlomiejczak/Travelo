import type { PlaceDetails, PlaceLocation, TripPlan } from '@/schemas';

import { currentUserEpoch, type LocalStore } from './local-store';
import { TripPlanCallError } from './trip-plan';

/** Opens the SQLite store (`appLocalStore` in the app). */
type OpenStore = () => Promise<LocalStore>;

/** `fromCopy` marks a plan read from the phone because the server could not be reached. */
export type ReadTripPlan = TripPlan & { fromCopy?: true };

/** The copy is a convenience: a failing store (open, read or write) never fails the server call around it. */
async function quietly<T>(task: () => Promise<T>): Promise<T | undefined> {
  try {
    return await task();
  } catch {
    return undefined;
  }
}

// How many plans generation or replan saved per trip: a read that started before the last save must not write over it.
const saves = new Map<string, number>();

/** The plan from the server, keeping a copy on the phone; the copy only when the server cannot be reached. */
export async function readTripPlan(fetch: () => Promise<TripPlan | null>, local: OpenStore, tripId: string): Promise<ReadTripPlan | null> {
  const epoch = currentUserEpoch();
  const savesBefore = saves.get(tripId);
  let plan: TripPlan | null;
  try {
    plan = await fetch();
  } catch (error) {
    if (!(error instanceof TripPlanCallError) || error.kind !== 'offline') throw error;
    const copy = await quietly(async () => (await local()).cachedPlan(tripId));
    if (!copy) throw error;
    return { ...copy, fromCopy: true };
  }
  await quietly(async () => {
    const store = await local();
    if (saves.get(tripId) !== savesBefore) return;
    if (plan) await store.cachePlan(plan, new Date().toISOString(), epoch);
    else await store.forgetPlan(tripId, epoch);
  });
  return plan;
}

/** Copies a plan the server just saved (generation, day replan). `epoch` is captured before the call that returned it. */
export async function keepTripPlan(local: OpenStore, plan: TripPlan, epoch: number): Promise<void> {
  saves.set(plan.tripId, (saves.get(plan.tripId) ?? 0) + 1);
  await quietly(async () => (await local()).cachePlan(plan, new Date().toISOString(), epoch));
}

/**
 * Keeps the coordinates of places that have JUST arrived from the server: their 30 days start now, so never pass places read
 * from SQLite or from a query cache. Only coordinates are stored (Google terms).
 */
export async function keepPlaceLocations(local: OpenStore, places: PlaceDetails[], epoch: number): Promise<void> {
  const arrivedAt = new Date().toISOString();
  await quietly(async () => {
    const store = await local();
    // Also on write: an app kept in memory for weeks never reopens the store.
    await store.purgeExpiredPlaceLocations(arrivedAt);
    const locations = Object.fromEntries(places.flatMap(({ placeId, location }) => (location ? [[placeId, location]] : [])));
    await store.cachePlaceLocations(locations, arrivedAt, epoch);
  });
}

/** The stored coordinates of those places that are still valid; none when the store fails. */
export async function storedPlaceLocations(local: OpenStore, placeIds: string[]): Promise<Record<string, PlaceLocation>> {
  return (await quietly(async () => (await local()).cachedPlaceLocations(placeIds, new Date().toISOString()))) ?? {};
}
