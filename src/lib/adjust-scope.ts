// Scope, merge and checks of a plan change (plan-offline plan, part 2). Shared with the Deno Edge Function: import only
// schema files and lib files with explicit .ts extensions.
import type { PlanChangeRequest, PlanChangeTarget } from '../schemas/plan-adjust.ts';
import type { StoredPlanDay, StoredPlanItem } from '../schemas/trip-plan.ts';
import { SLOT_ORDER } from './replan-merge.ts';

/** Every target but a place picked in Discover. */
export type ScopeTarget = Exclude<PlanChangeTarget, { kind: 'place' }>;

/** The plan items the target covers. Layover items are never in scope. */
export function scopeItems(days: readonly StoredPlanDay[], target: ScopeTarget): StoredPlanItem[] {
  const items = days.find((d) => d.date === target.date)?.items ?? [];
  if (target.kind === 'day') return items;
  return items.filter((i) => i.slot === target.slot && (target.kind === 'slot' || i.placeId === target.placeId));
}

/** Every place of the plan, layovers included. */
export const planPlaceIds = (days: readonly StoredPlanDay[]): string[] =>
  days.flatMap((d) => [...d.items, ...(d.layovers ?? []).flatMap((l) => l.items)].map((i) => i.placeId));

/** The scope still holds the replaced places and no new place has appeared elsewhere in the plan. */
export function isTargetUnchanged(
  days: readonly StoredPlanDay[],
  { target, replacement, replacedPlaceIds }: PlanChangeRequest & { target: ScopeTarget },
): boolean {
  const scope = new Set(scopeItems(days, target).map((i) => i.placeId));
  if (scope.size !== replacedPlaceIds.length || !replacedPlaceIds.every((id) => scope.has(id))) return false;
  const elsewhere = new Set(planPlaceIds(days).filter((id) => !scope.has(id)));
  return !replacement.some((i) => elsewhere.has(i.placeId));
}

// Only the scope changes: the new items go where the first replaced one was, then slot order as in replan-merge.ts.
export function mergeChange(days: readonly StoredPlanDay[], target: ScopeTarget, replacement: readonly StoredPlanItem[]): StoredPlanDay[] {
  const replaced = new Set(scopeItems(days, target));
  return days.map((d) => {
    if (d.date !== target.date) return d;
    const at = d.items.findIndex((i) => replaced.has(i));
    const items = d.items.filter((i) => !replaced.has(i));
    items.splice(at, 0, ...replacement);
    return { ...d, items: items.sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]) };
  });
}

// What people said no to: replaced places of accepted changes and new places of rejected ones. A place a thinning kept
// is on both lists of its request and was not turned down.
export function turnedDownPlaceIds(requests: readonly PlanChangeRequest[]): string[] {
  return requests.flatMap(({ status, replacement, replacedPlaceIds }) => {
    const proposed = replacement.map((i) => i.placeId);
    if (status === 'accepted') return replacedPlaceIds.filter((id) => !proposed.includes(id));
    if (status === 'rejected') return proposed.filter((id) => !replacedPlaceIds.includes(id));
    return [];
  });
}

/** The kept items in plan order, or null unless at least one and fewer than now are kept. */
export function keptItems(scope: readonly StoredPlanItem[], keep: readonly string[]): StoredPlanItem[] | null {
  const kept = scope.filter((i) => keep.includes(i.placeId));
  return kept.length === keep.length && kept.length < scope.length ? kept : null;
}
