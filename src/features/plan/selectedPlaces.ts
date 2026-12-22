import { planPlaceIds } from '@/lib/adjust-scope';
import { waitingPlaces } from '@/lib/plan-waiting-places';
import { MAX_REQUIRED_PLACES, type PlanChangeRequest, type StoredPlanDay } from '@/schemas';

export const MAX_SELECTED = MAX_REQUIRED_PLACES;

/** A place the organizer picked in Discover; kept in memory only, with the name known there. */
export type PlacePick = { placeId: string; name: string; at: number };

export type SelectedPlace = { placeId: string; at: number; name?: string; requestId?: string; requestedBy?: string };

/** Friends' waiting places and the own picks not yet in the plan, oldest first; a place both chose counts as the friend's. */
export function selectedPlaces(requests: readonly PlanChangeRequest[], days: readonly StoredPlanDay[], picks: readonly PlacePick[]): SelectedPlace[] {
  const waiting = waitingPlaces(requests, days).map((w) => ({ ...w, at: Date.parse(requests.find((r) => r.id === w.requestId)!.createdAt) }));
  const taken = new Set([...planPlaceIds(days), ...waiting.map((w) => w.placeId)]);
  return [...waiting, ...picks.filter((p) => !taken.has(p.placeId))].sort((a, b) => a.at - b.at);
}
