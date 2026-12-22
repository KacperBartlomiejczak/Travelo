// Places picked in Discover that wait for a recalculation (plan-offline plan, step 10b). Shared with the Deno Edge
// Functions: import only schema files and lib files with explicit .ts extensions.
import type { PlanChangeRequest } from '../schemas/plan-adjust.ts';
import type { StoredPlanDay } from '../schemas/trip-plan.ts';
import { planPlaceIds, turnedDownPlaceIds } from './adjust-scope.ts';

export interface WaitingPlace {
  requestId: string;
  placeId: string;
  /** The user who proposed it. */
  requestedBy: string;
}

/**
 * Accepted place proposals that are not in the plan and were not turned down by a later accepted change, oldest first.
 * A place proposed twice is listed once, as proposed last. Without a plan pass no days.
 */
export function waitingPlaces(requests: readonly PlanChangeRequest[], days: readonly StoredPlanDay[]): WaitingPlace[] {
  const inPlan = new Set(planPlaceIds(days));
  const accepted = requests.filter((r) => r.status === 'accepted').sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const waiting = new Map<string, WaitingPlace>();
  for (const { id, target, requestedBy, createdAt } of accepted) {
    if (target.kind !== 'place' || inPlan.has(target.placeId)) continue;
    const later = accepted.filter((r) => Date.parse(r.createdAt) > Date.parse(createdAt));
    if (turnedDownPlaceIds(later).includes(target.placeId)) continue;
    waiting.delete(target.placeId); // a Map keeps the first position of a key
    waiting.set(target.placeId, { requestId: id, placeId: target.placeId, requestedBy });
  }
  return [...waiting.values()];
}
